import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import Alert from '../components/Alert'
import { useAuth } from '../context/AuthContext'
import { translateError } from '../lib/errors'

export default function ForgotPasswordPage() {
  const { user, sendPasswordReset } = useAuth()

  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  if (user) return <Navigate to="/cuenta" replace />

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')

    if (!email.trim()) {
      setError('Escribe el correo de tu cuenta.')
      return
    }

    setSubmitting(true)
    const { error: resetError } = await sendPasswordReset(email)
    setSubmitting(false)

    if (resetError) {
      setError(translateError(resetError, 'No pudimos enviar el correo. Inténtalo de nuevo.'))
      return
    }

    setSent(true)
  }

  if (sent) {
    return (
      <section className="auth-shell">
        <div className="card auth-card auth-card-center">
          <div className="auth-success-icon" aria-hidden="true">
            ✉
          </div>
          <h1>Revisa tu correo</h1>
          <p className="auth-subtitle">
            Si existe una cuenta con <strong>{email.trim()}</strong>, te enviamos un enlace para
            establecer una contraseña nueva. Caduca en 1 hora.
          </p>
          <Link className="btn btn-primary btn-block" to="/login">
            Volver a iniciar sesión
          </Link>
          <p className="auth-footer">
            ¿No llega? Revisa spam o vuelve a intentarlo en unos minutos.
          </p>
        </div>
      </section>
    )
  }

  return (
    <section className="auth-shell">
      <div className="card auth-card">
        <header className="auth-header">
          <p className="eyebrow">Recuperar acceso</p>
          <h1>¿Olvidaste tu contraseña?</h1>
          <p className="auth-subtitle">
            Escribe el correo de tu cuenta y te enviaremos un enlace para crear una nueva.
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

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? 'Enviando…' : 'Enviar enlace'}
          </button>
        </form>

        <p className="auth-footer">
          <Link to="/login">Volver a iniciar sesión</Link>
        </p>
      </div>
    </section>
  )
}
