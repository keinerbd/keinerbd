import type { ComponentProps, ReactNode } from 'react'
import { forwardRef } from 'react'

export function Field({
  id, label, error, hint, required, children,
}: { id: string; label: string; error?: string; hint?: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 mb-4">
      <label htmlFor={id} className="text-sm font-medium text-slate-800">
        {label} {required && <span aria-hidden="true">*</span>}
      </label>
      {children}
      {hint && <span id={`${id}-hint`} className="text-xs text-slate-600">{hint}</span>}
      {error && <span id={`${id}-err`} role="alert" className="text-sm text-red-700">⚠ {error}</span>}
    </div>
  )
}

export const Input = forwardRef<HTMLInputElement, ComponentProps<'input'> & { invalid?: boolean }>(
  ({ invalid, className = '', ...p }, ref) => (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={`min-h-11 rounded border px-3 py-2 text-base ${invalid ? 'border-red-700' : 'border-slate-500'} ${className}`}
      {...p}
    />
  ),
)
Input.displayName = 'Input'

export const Select = forwardRef<HTMLSelectElement, ComponentProps<'select'>>(
  ({ className = '', ...p }, ref) => (
    <select ref={ref} className={`min-h-11 rounded border border-slate-500 px-3 py-2 text-base bg-white ${className}`} {...p} />
  ),
)
Select.displayName = 'Select'

export function Button({
  variant = 'primary', className = '', type = 'button', ...p
}: ComponentProps<'button'> & { variant?: 'primary' | 'secondary' | 'danger' }) {
  const styles = {
    primary: 'bg-blue-700 text-white hover:bg-blue-800',
    secondary: 'bg-white text-slate-900 border border-slate-500 hover:bg-slate-100',
    danger: 'bg-red-700 text-white hover:bg-red-800',
  }[variant]
  return <button type={type} className={`min-h-11 rounded px-4 py-2 font-medium disabled:opacity-60 ${styles} ${className}`} {...p} />
}

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null
  const msg = error instanceof Error ? error.message : (error as { message?: string })?.message ?? 'Error desconocido'
  return <p role="alert" className="rounded border border-red-700 bg-red-50 p-3 text-red-800 mb-4">⚠ {msg}</p>
}
