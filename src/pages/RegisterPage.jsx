import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import Alert from '../components/Alert'
import { useAuth } from '../context/AuthContext'
import { isUsernameAvailable } from '../lib/api'
import { translateError } from '../lib/errors'

const USERNAME_RE = /^[A-Za-z0-9_.-]{3,24}$/

export default function RegisterPage() {
  const { user, signUp } = useAuth()
  const navigate = useNavigate()

  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  if (user) return <Navigate to="/" replace />

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')

    const cleanUsername = username.trim()

    if (!USERNAME_RE.test(cleanUsername)) {
      setError('El usuario debe tener entre 3 y 24 caracteres: letras, números, punto, guion o guion bajo.')
      return
    }
    if (!email.trim()) {
      setError('Escribe tu correo electrónico.')
      return
    }
    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.')
      return
    }
    if (password !== confirm) {
      setError('Las contraseñas no coinciden.')
      return
    }

    setSubmitting(true)

    try {
      const available = await isUsernameAvailable(cleanUsername)
      if (!available) {
        setError('Ese nombre de usuario ya está en uso. Prueba con otro.')
        return
      }

      const { data, error: authError } = await signUp({
        username: cleanUsername,
        email: email.trim(),
        password,
      })

      if (authError) {
        setError(translateError(authError))
        return
      }

      // Supabase oculta los correos ya registrados devolviendo un usuario sin identidades.
      if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setError('Ya existe una cuenta con ese correo. Inicia sesión o recupera tu contraseña.')
        return
      }

      if (data?.session) {
        navigate('/', { replace: true })
      } else {
        // Confirmación de correo activada: aún no hay sesión.
        setDone(true)
      }
    } catch (requestError) {
      setError(translateError(requestError, 'No pudimos crear tu cuenta. Inténtalo de nuevo.'))
    } finally {
      setSubmitting(false)
    }
  }

  if (done) {
    return (
      <section className="auth-shell">
        <div className="card auth-card auth-card-center">
          <div className="auth-success-icon" aria-hidden="true">
            ✉
          </div>
          <h1>Revisa tu correo</h1>
          <p className="auth-subtitle">
            Te enviamos un enlace de confirmación a <strong>{email.trim()}</strong>. Ábrelo para
            activar tu cuenta y después inicia sesión.
          </p>
          <Link className="btn btn-primary btn-block" to="/login">
            Ir a iniciar sesión
          </Link>
          <p className="auth-footer">
            ¿No llega el correo? Mira en spam o pide al administrador que revise el SMTP de
            Supabase.
          </p>
        </div>
      </section>
    )
  }

  return (
    <section className="auth-shell">
      <div className="card auth-card">
        <header className="auth-header">
          <p className="eyebrow">Únete al juego</p>
          <h1>Crea tu cuenta</h1>
          <p className="auth-subtitle">
            Con tu usuario te encontrarán tus amigos para invitarte a sus intercambios.
          </p>
        </header>

        {error && (
          <Alert variant="error" onClose={() => setError('')}>
            {error}
          </Alert>
        )}

        <form className="form" onSubmit={handleSubmit} noValidate>
          <label className="field">
            <span className="field-label">Nombre de usuario</span>
            <input
              type="text"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              placeholder="maria.garcia"
              minLength={3}
              maxLength={24}
              required
            />
            <span className="field-hint">Así te buscarán tus amigos. Debe ser único.</span>
          </label>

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

          <div className="form-grid">
            <label className="field">
              <span className="field-label">Contraseña</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                placeholder="Mínimo 6 caracteres"
                minLength={6}
                required
              />
            </label>

            <label className="field">
              <span className="field-label">Repite la contraseña</span>
              <input
                type="password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                autoComplete="new-password"
                placeholder="Repite la contraseña"
                minLength={6}
                required
              />
            </label>
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? 'Creando cuenta…' : 'Crear cuenta'}
          </button>
        </form>

        <p className="auth-footer">
          ¿Ya tienes cuenta? <Link to="/login">Inicia sesión</Link>
        </p>
      </div>
    </section>
  )
}
