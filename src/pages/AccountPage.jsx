import { useState } from 'react'
import Alert from '../components/Alert'
import { useAuth } from '../context/AuthContext'
import { translateError } from '../lib/errors'
import { formatDate, initials } from '../lib/format'

const MIN_PASSWORD = 6

export default function AccountPage() {
  const { user, profile, recovery, changePassword, finishRecovery } = useAuth()

  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [copyMessage, setCopyMessage] = useState('')

  const username = profile?.username ?? ''

  async function handleCopyCode() {
    if (!profile?.code) return

    try {
      await navigator.clipboard.writeText(profile.code)
      setCopyMessage('Código copiado.')
    } catch {
      setCopyMessage('No pudimos copiarlo; selecciona el código manualmente.')
    }

    window.setTimeout(() => setCopyMessage(''), 2500)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')

    if (!recovery && !current) {
      setError('Escribe tu contraseña actual.')
      return
    }
    if (next.length < MIN_PASSWORD) {
      setError(`La nueva contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`)
      return
    }
    if (next !== confirm) {
      setError('La nueva contraseña y su confirmación no coinciden.')
      return
    }
    if (!recovery && next === current) {
      setError('La nueva contraseña debe ser distinta de la actual.')
      return
    }

    setSubmitting(true)
    const { error: changeError } = await changePassword({
      currentPassword: current,
      newPassword: next,
      skipCurrentPassword: recovery,
    })
    setSubmitting(false)

    if (changeError) {
      setError(translateError(changeError, 'No pudimos cambiar la contraseña.'))
      return
    }

    finishRecovery()
    setCurrent('')
    setNext('')
    setConfirm('')
    setNotice('Contraseña actualizada. La usarás la próxima vez que inicies sesión.')
  }

  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Tu cuenta</p>
        <h1>{username || 'Mi cuenta'}</h1>
        <p className="page-subtitle">
          Revisa tus datos y cambia tu contraseña cuando lo necesites.
        </p>
      </header>

      {recovery && (
        <Alert variant="info">
          Has entrado con un enlace de recuperación. Establece una contraseña nueva para terminar.
        </Alert>
      )}
      {notice && (
        <Alert variant="success" onClose={() => setNotice('')}>
          {notice}
        </Alert>
      )}

      <div className="detail-grid">
        <section className="card">
          <div className="section-head">
            <h2>Perfil</h2>
          </div>

          <div className="account-profile">
            <span className="avatar avatar-lg" aria-hidden="true">
              {initials(username || user?.email || '?')}
            </span>
            <div className="account-profile-info">
              <strong>{username || 'Sin nombre visible'}</strong>
              <span>{user?.email}</span>
              {profile?.created_at && (
                <span className="participant-sub">En Zas! desde {formatDate(profile.created_at)}</span>
              )}
            </div>
          </div>

          <div className="account-code">
            <span className="field-label">Tu código público</span>
            <div className="code-box">
              <code>{profile?.code ?? '—'}</code>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={handleCopyCode}
                disabled={!profile?.code}
              >
                Copiar
              </button>
            </div>
            {copyMessage && <span className="field-hint">{copyMessage}</span>}
            <span className="field-hint">
              Compártelo con quien organice un evento para que pueda invitarte sin confusiones.
            </span>
          </div>

          <p className="hint">
            Tu nombre visible es el que ven los demás participantes y puede repetirse. El código
            público es el que te identifica para las invitaciones. El correo solo se usa para
            iniciar sesión y nunca se muestra en los eventos.
          </p>
        </section>

        <section className="card">
          <div className="section-head">
            <h2>Contraseña</h2>
            <span className="badge badge-muted">
              {recovery ? 'Recuperación' : 'Cambiar'}
            </span>
          </div>

          {recovery && (
            <p className="hint">
              No necesitas la contraseña anterior: el enlace del correo ya confirmó tu identidad.
            </p>
          )}

          {error && (
            <Alert variant="error" onClose={() => setError('')}>
              {error}
            </Alert>
          )}

          <form className="form" onSubmit={handleSubmit} noValidate>
            {!recovery && (
              <label className="field">
                <span className="field-label">Contraseña actual</span>
                <input
                  type="password"
                  value={current}
                  onChange={(event) => setCurrent(event.target.value)}
                  autoComplete="current-password"
                  placeholder="Tu contraseña actual"
                  required
                />
              </label>
            )}

            <label className="field">
              <span className="field-label">Nueva contraseña</span>
              <input
                type="password"
                value={next}
                onChange={(event) => setNext(event.target.value)}
                autoComplete="new-password"
                placeholder={`Mínimo ${MIN_PASSWORD} caracteres`}
                minLength={MIN_PASSWORD}
                required
              />
            </label>

            <label className="field">
              <span className="field-label">Repite la nueva contraseña</span>
              <input
                type="password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                autoComplete="new-password"
                placeholder="Repite la contraseña"
                minLength={MIN_PASSWORD}
                required
              />
            </label>

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? 'Guardando…' : 'Guardar contraseña'}
            </button>
          </form>
        </section>
      </div>
    </>
  )
}
