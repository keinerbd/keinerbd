# Informe Anual DGI Panamá — Fase 1 (base)

Stack: React + Vite + TypeScript + Tailwind, Supabase (Auth, Postgres con RLS), Cloudflare Pages.
Especificación completa: `../SPEC_APP_INFORME_ANUAL_DGI_PANAMA.md`.

## Alcance de la fase 1
Auth (email/contraseña), multi-tenant con roles (owner/accountant/viewer), alta de contribuyente,
años fiscales, CRUD de terceros con búsqueda y paginación en servidor, auditoría por triggers.

## Puesta en marcha
1. Crear un proyecto en Supabase y aplicar `supabase/migrations/0001_init.sql`
   (SQL Editor o `supabase db push`).
2. `cp .env.example .env` y completar `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
3. `npm install && npm run dev`.
4. Comandos: `npm run typecheck`, `npm test`, `npm run build`.

## Cloudflare Pages
- Build command: `npm run build` — Output directory: `dist` — Root directory: `app`.
- Variables (Settings → Environment variables): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- `public/_redirects` ya resuelve el enrutado de la SPA.
- La `service_role` NO se usa en esta fase; si se agrega después, solo como secret de Pages Functions.

## Pendientes conocidos
- El algoritmo oficial del DV del RUC no está implementado (`src/lib/ruc.ts` devuelve `null`): confirmar la regla con la DGI.
- No hay pruebas automatizadas de RLS aún (criterio de aceptación de la spec): requieren una instancia Supabase.
- La migración no se ha ejecutado contra una base real; revisarla en un proyecto de prueba antes de usarla.
