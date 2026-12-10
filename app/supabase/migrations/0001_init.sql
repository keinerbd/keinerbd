-- Fase 1: multi-tenant, años fiscales, terceros, auditoría. RLS en todas las tablas.

create extension if not exists pgcrypto;

create type public.org_role as enum ('owner', 'accountant', 'viewer');
create type public.persona_tipo as enum ('juridica', 'natural');
create type public.fiscal_year_estado as enum ('abierto', 'validado', 'presentado', 'cerrado');
create type public.tercero_tipo_id as enum ('ruc', 'cedula', 'pasaporte', 'extranjero');

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------- Tablas ----------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  ruc text not null,
  dv text not null,
  razon_social text not null,
  tipo_persona public.persona_tipo not null default 'juridica',
  moneda text not null default 'USD',
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.org_role not null default 'viewer',
  created_at timestamptz not null default now(),
  unique (org_id, user_id)
);
create index on public.memberships (user_id);

create table public.fiscal_years (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  anio int not null check (anio between 2000 and 2100),
  estado public.fiscal_year_estado not null default 'abierto',
  fecha_limite date,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  unique (org_id, anio)
);

create table public.third_parties (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  tipo_id public.tercero_tipo_id not null,
  identificacion text not null,
  dv text,
  nombre text not null,
  residente boolean not null default true,
  pais text,
  email text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  unique (org_id, tipo_id, identificacion)
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  org_id uuid,
  tabla text not null,
  registro_id uuid,
  accion text not null,
  antes jsonb,
  despues jsonb,
  user_id uuid default auth.uid(),
  fecha timestamptz not null default now()
);
create index on public.audit_log (org_id, fecha desc);

create trigger trg_org_updated before update on public.organizations for each row execute function public.set_updated_at();
create trigger trg_fy_updated before update on public.fiscal_years for each row execute function public.set_updated_at();
create trigger trg_tp_updated before update on public.third_parties for each row execute function public.set_updated_at();

-- ---------- Helpers de acceso (security definer: evitan recursión en RLS) ----------
create or replace function public.is_member(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships m where m.org_id = p_org and m.user_id = auth.uid());
$$;

create or replace function public.can_edit(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships m
                 where m.org_id = p_org and m.user_id = auth.uid() and m.role in ('owner', 'accountant'));
$$;

create or replace function public.is_owner(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships m
                 where m.org_id = p_org and m.user_id = auth.uid() and m.role = 'owner');
$$;

-- ---------- Auditoría ----------
create or replace function public.audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_org uuid;
  v_id uuid;
begin
  if tg_op = 'DELETE' then
    v_org := (to_jsonb(old) ->> 'org_id')::uuid;
    v_id := (to_jsonb(old) ->> 'id')::uuid;
    insert into public.audit_log (org_id, tabla, registro_id, accion, antes)
    values (v_org, tg_table_name, v_id, tg_op, to_jsonb(old));
    return old;
  elsif tg_op = 'UPDATE' then
    v_org := (to_jsonb(new) ->> 'org_id')::uuid;
    v_id := (to_jsonb(new) ->> 'id')::uuid;
    insert into public.audit_log (org_id, tabla, registro_id, accion, antes, despues)
    values (v_org, tg_table_name, v_id, tg_op, to_jsonb(old), to_jsonb(new));
    return new;
  else
    v_org := (to_jsonb(new) ->> 'org_id')::uuid;
    v_id := (to_jsonb(new) ->> 'id')::uuid;
    insert into public.audit_log (org_id, tabla, registro_id, accion, despues)
    values (v_org, tg_table_name, v_id, tg_op, to_jsonb(new));
    return new;
  end if;
end $$;

create trigger trg_audit_fy after insert or update or delete on public.fiscal_years
  for each row execute function public.audit_trigger();
create trigger trg_audit_tp after insert or update or delete on public.third_parties
  for each row execute function public.audit_trigger();

-- ---------- RLS ----------
alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.fiscal_years enable row level security;
alter table public.third_parties enable row level security;
alter table public.audit_log enable row level security;

-- organizations: lectura para miembros; edición para owner; alta solo por RPC create_organization
create policy org_select on public.organizations for select using (public.is_member(id));
create policy org_update on public.organizations for update using (public.is_owner(id)) with check (public.is_owner(id));

-- memberships: cada miembro ve la membresía de su org; solo owner la administra
create policy mem_select on public.memberships for select using (public.is_member(org_id));
create policy mem_insert on public.memberships for insert with check (public.is_owner(org_id));
create policy mem_update on public.memberships for update using (public.is_owner(org_id)) with check (public.is_owner(org_id));
create policy mem_delete on public.memberships for delete using (public.is_owner(org_id));

-- fiscal_years
create policy fy_select on public.fiscal_years for select using (public.is_member(org_id));
create policy fy_insert on public.fiscal_years for insert with check (public.can_edit(org_id));
create policy fy_update on public.fiscal_years for update using (public.can_edit(org_id)) with check (public.can_edit(org_id));
create policy fy_delete on public.fiscal_years for delete using (public.is_owner(org_id));

-- third_parties
create policy tp_select on public.third_parties for select using (public.is_member(org_id));
create policy tp_insert on public.third_parties for insert with check (public.can_edit(org_id));
create policy tp_update on public.third_parties for update using (public.can_edit(org_id)) with check (public.can_edit(org_id));
create policy tp_delete on public.third_parties for delete using (public.can_edit(org_id));

-- audit_log: solo lectura para miembros; las escrituras las hace el trigger (security definer)
create policy audit_select on public.audit_log for select using (org_id is not null and public.is_member(org_id));

-- ---------- RPC: crear organización + membresía owner (atómico) ----------
create or replace function public.create_organization(
  p_ruc text, p_dv text, p_razon_social text, p_tipo_persona public.persona_tipo default 'juridica'
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'No autenticado' using errcode = '28000';
  end if;
  insert into public.organizations (ruc, dv, razon_social, tipo_persona)
  values (trim(p_ruc), trim(p_dv), trim(p_razon_social), p_tipo_persona)
  returning id into v_id;
  insert into public.memberships (org_id, user_id, role) values (v_id, auth.uid(), 'owner');
  return v_id;
end $$;

revoke all on function public.create_organization(text, text, text, public.persona_tipo) from public, anon;
grant execute on function public.create_organization(text, text, text, public.persona_tipo) to authenticated;
revoke all on function public.is_member(uuid), public.can_edit(uuid), public.is_owner(uuid) from public, anon;
grant execute on function public.is_member(uuid), public.can_edit(uuid), public.is_owner(uuid) to authenticated;
