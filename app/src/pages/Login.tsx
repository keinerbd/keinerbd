import { useState, type FormEvent } from 'react'
import { supabase, supabaseConfigured } from '../lib/supabase'
import { Button, ErrorBox, Field, Input } from '../components/ui'

export default function Login() {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null); setMsg('')
    const res = mode === 'in'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password })
    setBusy(false)
    if (res.error) setError(res.error)
    else if (mode === 'up' && !res.data.session) setMsg('Revisa tu correo para confirmar la cuenta.')
  }

  return (
    <main className="min-h-screen grid place-items-center p-4">
      <form onSubmit={onSubmit} aria-labelledby="login-h" className="w-full max-w-sm rounded border border-slate-300 p-6 bg-white">
        <h1 id="login-h" className="text-xl font-semibold mb-4">{mode === 'in' ? 'Iniciar sesión' : 'Crear cuenta'}</h1>
        {!supabaseConfigured && (
          <p role="alert" className="mb-4 rounded bg-amber-50 border border-amber-600 p-3 text-sm">
            Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY (ver .env.example).
          </p>
        )}
        <ErrorBox error={error} />
        <Field id="email" label="Correo" required>
          <Input id="email" name="email" type="email" required autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field id="password" label="Contraseña" required hint="Mínimo 8 caracteres.">
          <Input id="password" name="password" type="password" required minLength={8}
            autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            aria-describedby="password-hint" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" className="w-full" disabled={busy}>{mode === 'in' ? 'Entrar' : 'Registrarme'}</Button>
        <p role="status" className="mt-3 text-sm text-green-800">{msg}</p>
        <button type="button" className="mt-2 text-sm text-blue-800 underline" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
          {mode === 'in' ? '¿No tienes cuenta? Regístrate' : 'Ya tengo cuenta'}
        </button>
      </form>
    </main>
  )
}
