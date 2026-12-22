import { useState, type FormEvent } from 'react'

import { useAuth } from '@/app/auth/useAuth'
import { ThemeSelector } from '@/app/theme/ThemeSelector'
import { BrandMark, Icon } from '@/components/ui/icons'
import { Button, Callout, Field, TextInput } from '@/components/ui/primitives'
import { authError, type AuthError } from '@/domain/services/auth'

/** Inicio de sesion con correo y contrasena. Sin registro ni recuperacion. */
export function LoginPage({ onBack }: { onBack: () => void }) {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<AuthError | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return

    setSubmitting(true)
    setError(null)
    try {
      const result = await signIn(email, password)
      if (!result.ok) setError(result.error)
    } catch {
      setError(authError('AUTH-CONFIG'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="bg-canvas map-grid flex min-h-full flex-col px-4 py-6 sm:px-8 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" onClick={onBack} className="-ml-2 px-2">
          <Icon name="arrowLeft" size={16} />
          Volver al inicio
        </Button>
        <ThemeSelector />
      </div>

      <main className="flex flex-1 items-center justify-center py-8 sm:py-12">
        <div className="border-border-subtle bg-surface w-full max-w-[400px] rounded-xl border p-10 shadow-sm">
          <div className="flex items-center justify-center gap-2">
            <BrandMark size={32} />
            <span className="text-ink text-2xl font-semibold tracking-tight">Geocoder</span>
          </div>

          <div className="mt-6 text-center">
            <h1 className="text-ink text-2xl font-semibold tracking-tight">Iniciar sesión</h1>
            <p className="text-ink-muted mt-1.5 text-sm">Ingresa con tu cuenta corporativa</p>
          </div>

          {error ? (
            <div className="mt-6">
              <Callout tone="danger">
                <p>{error.message}</p>
                <p className="mt-1 text-xs">
                  Código: <span className="font-mono">{error.code}</span>
                </p>
              </Callout>
            </div>
          ) : null}

          <form className="mt-6 flex flex-col gap-4" onSubmit={handleSubmit}>
            <Field label="Correo electrónico">
              <TextInput
                type="email"
                name="email"
                autoComplete="email"
                required
                className="h-11"
                placeholder="correo@empresa.com"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value)
                }}
              />
            </Field>

            <Field label="Contraseña" htmlFor="login-password">
              <div className="relative">
                <TextInput
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="current-password"
                  required
                  className="h-11 pr-11"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value)
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setShowPassword((visible) => !visible)
                  }}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  aria-pressed={showPassword}
                  className="text-ink-muted hover:text-ink absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg"
                >
                  <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
                </button>
              </div>
            </Field>

            <Button
              type="submit"
              variant="primary"
              className="mt-2 h-11 w-full"
              disabled={submitting}
            >
              {submitting ? 'Entrando...' : 'Entrar'}
            </Button>
          </form>

          <p className="text-ink-muted mt-6 text-center text-xs">
            ¿No tienes acceso? Solicita una cuenta a tu administrador.
          </p>
        </div>
      </main>
    </div>
  )
}
