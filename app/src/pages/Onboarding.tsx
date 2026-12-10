import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { formatoDvValido, formatoRucValido } from '../lib/ruc'
import { Button, ErrorBox, Field, Input, Select } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'

const schema = z.object({
  razon_social: z.string().trim().min(2, 'Ingresa la razón social'),
  ruc: z.string().trim().refine(formatoRucValido, 'RUC con formato inválido'),
  dv: z.string().trim().refine(formatoDvValido, 'DV debe ser 1 o 2 dígitos'),
  tipo_persona: z.enum(['juridica', 'natural']),
})
type Values = z.infer<typeof schema>

export default function Onboarding() {
  const qc = useQueryClient()
  const { session } = useAuth()
  const [error, setError] = useState<unknown>(null)
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { tipo_persona: 'juridica' },
    mode: 'onBlur',
  })

  async function onSubmit(v: Values) {
    setError(null)
    const { data, error } = await supabase.rpc('create_organization', {
      p_ruc: v.ruc, p_dv: v.dv, p_razon_social: v.razon_social, p_tipo_persona: v.tipo_persona,
    })
    if (error) return setError(error)
    localStorage.setItem('orgId', data as string)
    await qc.invalidateQueries({ queryKey: ['memberships', session?.user.id] })
  }

  return (
    <main className="min-h-screen grid place-items-center p-4">
      <form onSubmit={handleSubmit(onSubmit)} noValidate aria-labelledby="ob-h" className="w-full max-w-md rounded border border-slate-300 p-6 bg-white">
        <h1 id="ob-h" className="text-xl font-semibold mb-1">Registrar contribuyente</h1>
        <p className="text-sm text-slate-600 mb-4">Crea el primer contribuyente para empezar.</p>
        <ErrorBox error={error} />
        <Field id="razon_social" label="Razón social" required error={errors.razon_social?.message}>
          <Input id="razon_social" invalid={!!errors.razon_social} aria-describedby="razon_social-err" {...register('razon_social')} />
        </Field>
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <Field id="ruc" label="RUC" required error={errors.ruc?.message}>
            <Input id="ruc" autoCapitalize="none" autoCorrect="off" spellCheck={false} invalid={!!errors.ruc} aria-describedby="ruc-err" {...register('ruc')} />
          </Field>
          <Field id="dv" label="DV" required error={errors.dv?.message}>
            <Input id="dv" inputMode="numeric" invalid={!!errors.dv} aria-describedby="dv-err" {...register('dv')} />
          </Field>
        </div>
        <Field id="tipo_persona" label="Tipo de persona" required>
          <Select id="tipo_persona" {...register('tipo_persona')}>
            <option value="juridica">Jurídica</option>
            <option value="natural">Natural</option>
          </Select>
        </Field>
        <Button type="submit" disabled={isSubmitting} className="w-full">Crear contribuyente</Button>
      </form>
    </main>
  )
}
