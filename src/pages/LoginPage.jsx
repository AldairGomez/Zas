import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import Alert from '../components/Alert'
import { useAuth } from '../context/AuthContext'
import { translateError } from '../lib/errors'
import { isSessionRemembered, setSessionRemembered } from '../lib/supabase'

export default function LoginPage() {
  const { user, signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(() => isSessionRemembered())
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (user) return <Navigate to="/" replace />

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')

    if (!email.trim() || !password) {
      setError('Escribe tu correo y tu contraseña.')
      return
    }

    setSubmitting(true)
    // Debe fijarse antes del signIn: decide dónde guarda supabase-js la sesión.
    setSessionRemembered(remember)
    const { error: authError } = await signIn(email.trim(), password)
    setSubmitting(false)

    if (authError) {
      setError(translateError(authError))
      return
    }

    const destination = location.state?.from?.pathname ?? '/'
    navigate(destination, { replace: true })
  }

  return (
    <section className="auth-shell">
      <div className="card auth-card">
        <header className="auth-header">
          <p className="eyebrow">Bienvenido de nuevo</p>
          <h1>Entra al juego</h1>
          <p className="auth-subtitle">
            Organiza intercambios de regalos sin que nadie descubra a su amigo invisible.
          </p>
        </header>

        {error && (
          <Alert variant="error" onClose={() => setError('')}>
            {error}
          </Alert>
        )}

        <form className="form" onSubmit={handleSubmit} noValidate>
          <label className="field">
            <span className="field-label">Correo electrónico</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              placeholder="tu@correo.com"
              required
            />
          </label>

          <label className="field">
            <span className="field-label">Contraseña</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              placeholder="••••••••"
              required
            />
          </label>

          <div className="field-row field-row-between">
            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={remember}
                onChange={(event) => setRemember(event.target.checked)}
              />
              <span>Mantener la sesión iniciada</span>
            </label>
            <Link to="/recuperar" className="field-link">
              ¿Olvidaste tu contraseña?
            </Link>
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? 'Entrando…' : 'Entrar'}
          </button>
        </form>

        <p className="auth-footer">
          ¿Aún no tienes cuenta? <Link to="/register">Créala gratis</Link>
        </p>
      </div>
    </section>
  )
}
