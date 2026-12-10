import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useOrg } from '../contexts/OrgContext'
import type { ThirdParty } from '../lib/types'
import { formatoDvValido } from '../lib/ruc'
import { Button, ErrorBox, Field, Input, Select } from '../components/ui'

const PAGE = 25

const schema = z.object({
  tipo_id: z.enum(['ruc', 'cedula', 'pasaporte', 'extranjero']),
  identificacion: z.string().trim().min(3, 'Identificación requerida'),
  dv: z.string().trim().refine((v) => v === '' || formatoDvValido(v), 'DV debe ser 1 o 2 dígitos'),
  nombre: z.string().trim().min(2, 'Nombre requerido'),
  residente: z.boolean(),
  pais: z.string().trim().optional(),
  email: z.string().trim().refine((v) => v === '' || z.email().safeParse(v).success, 'Correo inválido').optional(),
})
type Values = z.infer<typeof schema>

export default function ThirdParties() {
  const { org, canEdit } = useOrg()
  const qc = useQueryClient()
  const [page, setPage] = useState(0)
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<ThirdParty | null>(null)
  const [error, setError] = useState<unknown>(null)
  const orgId = org!.id

  const list = useQuery({
    queryKey: ['third_parties', orgId, page, q],
    queryFn: async () => {
      let req = supabase.from('third_parties').select('*', { count: 'exact' }).eq('org_id', orgId)
        .order('nombre').range(page * PAGE, page * PAGE + PAGE - 1)
      if (q.trim()) {
        const t = q.trim().replace(/[%,()]/g, '')
        req = req.or(`nombre.ilike.%${t}%,identificacion.ilike.%${t}%`)
      }
      const { data, error, count } = await req
      if (error) throw error
      return { rows: (data ?? []) as ThirdParty[], count: count ?? 0 }
    },
  })

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: zodResolver(schema), mode: 'onBlur',
    defaultValues: { tipo_id: 'ruc', residente: true, dv: '', pais: '', email: '' },
  })

  const save = useMutation({
    mutationFn: async (v: Values) => {
      const row = { ...v, dv: v.dv || null, pais: v.pais || null, email: v.email || null, org_id: orgId }
      const res = editing
        ? await supabase.from('third_parties').update(row).eq('id', editing.id).eq('org_id', orgId)
        : await supabase.from('third_parties').insert(row)
      if (res.error) throw res.error.code === '23505' ? new Error('Ya existe un tercero con esa identificación.') : res.error
    },
    onSuccess: async () => {
      setEditing(null); setError(null)
      reset({ tipo_id: 'ruc', residente: true, dv: '', pais: '', email: '', identificacion: '', nombre: '' })
      await qc.invalidateQueries({ queryKey: ['third_parties', orgId] })
    },
    onError: setError,
  })

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('third_parties').delete().eq('id', id).eq('org_id', orgId)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['third_parties', orgId] }),
    onError: setError,
  })

  function startEdit(t: ThirdParty) {
    setEditing(t)
    reset({ tipo_id: t.tipo_id, identificacion: t.identificacion, dv: t.dv ?? '', nombre: t.nombre,
      residente: t.residente, pais: t.pais ?? '', email: t.email ?? '' })
  }

  const total = list.data?.count ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE))

  return (
    <section aria-labelledby="tp-h">
      <h1 id="tp-h" className="text-2xl font-semibold mb-4">Terceros</h1>
      <ErrorBox error={error ?? list.error} />

      <search className="mb-4">
        <form onSubmit={(e) => { e.preventDefault(); setPage(0) }}>
          <label htmlFor="q" className="block text-sm font-medium mb-1">Buscar por nombre o identificación</label>
          <Input id="q" type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(0) }} className="w-full max-w-sm" />
        </form>
      </search>

      <table className="w-full text-left mb-3">
        <caption className="sr-only">Terceros</caption>
        <thead><tr className="border-b">
          <th scope="col" className="py-2">Nombre</th><th scope="col">Tipo</th><th scope="col">Identificación</th><th scope="col">Residente</th><th scope="col"><span className="sr-only">Acciones</span></th>
        </tr></thead>
        <tbody>
          {list.data?.rows.map((t) => (
            <tr key={t.id} className="border-b">
              <td className="py-2">{t.nombre}</td><td>{t.tipo_id}</td>
              <td>{t.identificacion}{t.dv ? `-${t.dv}` : ''}</td><td>{t.residente ? 'Sí' : 'No'}</td>
              <td className="whitespace-nowrap">
                {canEdit && <>
                  <Button variant="secondary" onClick={() => startEdit(t)} aria-label={`Editar ${t.nombre}`}>Editar</Button>{' '}
                  <Button variant="danger" onClick={() => { if (confirm(`¿Eliminar a ${t.nombre}?`)) del.mutate(t.id) }} aria-label={`Eliminar ${t.nombre}`}>Eliminar</Button>
                </>}
              </td>
            </tr>
          ))}
          {list.data?.rows.length === 0 && <tr><td colSpan={5} className="py-3 text-slate-600">Sin resultados.</td></tr>}
        </tbody>
      </table>
      <nav aria-label="Paginación" className="flex items-center gap-3 mb-8">
        <Button variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</Button>
        <span>Página {page + 1} de {pages} ({total} terceros)</span>
        <Button variant="secondary" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Siguiente</Button>
      </nav>

      {canEdit && (
        <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate aria-labelledby="tp-form-h" className="max-w-md">
          <h2 id="tp-form-h" className="font-semibold mb-2">{editing ? 'Editar tercero' : 'Nuevo tercero'}</h2>
          <Field id="tipo_id" label="Tipo de identificación" required>
            <Select id="tipo_id" {...register('tipo_id')}>
              <option value="ruc">RUC</option><option value="cedula">Cédula</option>
              <option value="pasaporte">Pasaporte</option><option value="extranjero">Extranjero</option>
            </Select>
          </Field>
          <div className="grid grid-cols-[1fr_6rem] gap-3">
            <Field id="identificacion" label="Identificación" required error={errors.identificacion?.message}>
              <Input id="identificacion" autoCapitalize="none" autoCorrect="off" spellCheck={false} invalid={!!errors.identificacion} aria-describedby="identificacion-err" {...register('identificacion')} />
            </Field>
            <Field id="dv" label="DV" error={errors.dv?.message}>
              <Input id="dv" inputMode="numeric" invalid={!!errors.dv} aria-describedby="dv-err" {...register('dv')} />
            </Field>
          </div>
          <Field id="nombre" label="Nombre / razón social" required error={errors.nombre?.message}>
            <Input id="nombre" invalid={!!errors.nombre} aria-describedby="nombre-err" {...register('nombre')} />
          </Field>
          <div className="mb-4 flex items-center gap-2">
            <input id="residente" type="checkbox" className="size-5" {...register('residente')} />
            <label htmlFor="residente">Residente en Panamá</label>
          </div>
          <Field id="pais" label="País"><Input id="pais" autoComplete="country-name" {...register('pais')} /></Field>
          <Field id="email" label="Correo" error={errors.email?.message}>
            <Input id="email" type="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} invalid={!!errors.email} aria-describedby="email-err" {...register('email')} />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" disabled={isSubmitting || save.isPending}>{editing ? 'Guardar cambios' : 'Agregar tercero'}</Button>
            {editing && <Button variant="secondary" onClick={() => { setEditing(null); reset() }}>Cancelar</Button>}
          </div>
        </form>
      )}
    </section>
  )
}
