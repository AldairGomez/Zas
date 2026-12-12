import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import Alert from '../components/Alert'
import { useAuth } from '../context/AuthContext'
import { translateError } from '../lib/errors'

const USERNAME_RE = /^[A-Za-zÀ-ÖØ-öø-ÿ0-9 .'_-]{2,40}$/

function normalizeUsername(value) {
  return value.trim().replace(/\s+/g, ' ')
}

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

    const cleanUsername = normalizeUsername(username)

    if (!USERNAME_RE.test(cleanUsername) || !/[A-Za-zÀ-ÖØ-öø-ÿ0-9]/.test(cleanUsername)) {
      setError(
        'El nombre debe tener entre 2 y 40 caracteres y puede incluir letras, espacios, números, punto, guion o guion bajo. No necesitas añadir números ni guiones.'
      )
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
            Escribe tu nombre con normalidad. Para que te inviten usarás el código público que se
            genera automáticamente.
          </p>
        </header>

        {error && (
          <Alert variant="error" onClose={() => setError('')}>
            {error}
          </Alert>
        )}

        <form className="form" onSubmit={handleSubmit} noValidate>
          <label className="field">
            <span className="field-label">Nombre visible</span>
            <input
              type="text"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="name"
              placeholder="María García"
              minLength={2}
              maxLength={40}
              required
            />
            <span className="field-hint">
              Puedes usar tu nombre normal; no hace falta añadir números ni guiones. El código
              público se genera al crear la cuenta.
            </span>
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
