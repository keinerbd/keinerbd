import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useOrg } from '../contexts/OrgContext'
import { Button, ErrorBox, Field, Input } from '../components/ui'

const schema = z.object({
  anio: z.coerce.number().int().min(2000, 'Año inválido').max(2100, 'Año inválido'),
  fecha_limite: z.string().optional(),
})
type Values = z.input<typeof schema>

export default function FiscalYears() {
  const { org, years, canEdit } = useOrg()
  const qc = useQueryClient()
  const [error, setError] = useState<unknown>(null)
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: zodResolver(schema), mode: 'onBlur',
  })

  async function onSubmit(v: Values) {
    setError(null)
    const parsed = schema.parse(v)
    const { error } = await supabase.from('fiscal_years').insert({
      org_id: org!.id, anio: parsed.anio, fecha_limite: parsed.fecha_limite || null,
    })
    if (error) return setError(error.code === '23505' ? new Error('Ese año ya existe para este contribuyente.') : error)
    reset()
    await qc.invalidateQueries({ queryKey: ['fiscal_years', org!.id] })
  }

  return (
    <section aria-labelledby="fy-h">
      <h1 id="fy-h" className="text-2xl font-semibold mb-4">Años fiscales</h1>
      <ErrorBox error={error} />
      <table className="w-full text-left mb-6">
        <caption className="sr-only">Años fiscales del contribuyente</caption>
        <thead><tr className="border-b"><th scope="col" className="py-2">Año</th><th scope="col">Estado</th><th scope="col">Fecha límite</th></tr></thead>
        <tbody>
          {years.map((y) => (
            <tr key={y.id} className="border-b"><td className="py-2">{y.anio}</td><td>{y.estado}</td><td>{y.fecha_limite ?? '—'}</td></tr>
          ))}
          {years.length === 0 && <tr><td colSpan={3} className="py-3 text-slate-600">Aún no hay años fiscales.</td></tr>}
        </tbody>
      </table>
      {canEdit && (
        <form onSubmit={handleSubmit(onSubmit)} noValidate aria-labelledby="fy-new" className="max-w-sm">
          <h2 id="fy-new" className="font-semibold mb-2">Abrir año fiscal</h2>
          <Field id="anio" label="Año" required error={errors.anio?.message}>
            <Input id="anio" inputMode="numeric" placeholder="2026" invalid={!!errors.anio} aria-describedby="anio-err" {...register('anio')} />
          </Field>
          <Field id="fecha_limite" label="Fecha límite de presentación" hint="Confirma el plazo vigente con la DGI.">
            <Input id="fecha_limite" type="date" aria-describedby="fecha_limite-hint" {...register('fecha_limite')} />
          </Field>
          <Button type="submit" disabled={isSubmitting}>Abrir año</Button>
        </form>
      )}
    </section>
  )
}
