import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Alert from '../components/Alert'
import Loader from '../components/Loader'
import PlayerSheetCard from '../components/PlayerSheetCard'
import { useAuth } from '../context/AuthContext'
import { fetchPlayerSheet } from '../lib/api'
import { translateError } from '../lib/errors'
import { formatDate, initials } from '../lib/format'
import { playerSheetProgress } from '../lib/playerSheet'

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

  const [sheet, setSheet] = useState(null)
  const [sheetLoading, setSheetLoading] = useState(true)
  const [sheetError, setSheetError] = useState('')

  const username = profile?.username ?? ''
  const progress = playerSheetProgress(sheet)

  useEffect(() => {
    if (!user?.id) {
      setSheetLoading(false)
      return undefined
    }

    let active = true
    setSheetLoading(true)
    setSheetError('')

    fetchPlayerSheet(user.id)
      .then((data) => {
        if (active) setSheet(data)
      })
      .catch((requestError) => {
        if (active) setSheetError(translateError(requestError, 'No pudimos cargar tu ficha.'))
      })
      .finally(() => {
        if (active) setSheetLoading(false)
      })

    return () => {
      active = false
    }
  }, [user?.id])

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
          Revisa tus datos, ajusta tu ficha de jugador y cambia tu contraseña cuando lo necesites.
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

      <section className="card account-sheet">
        <div className="section-head">
          <h2>Mi Ficha de Mortal</h2>
          <span className={`badge ${progress.complete ? 'badge-success' : 'badge-gold'}`}>
            {sheetLoading ? 'Cargando…' : progress.complete ? 'Completa' : `${progress.percent}%`}
          </span>
        </div>

        <div className="account-sheet-grid">
          <div className="account-sheet-summary">
            <p className="hint">
              Tus gustos, regalos sugeridos, disgustos y pistas se guardan en tu perfil y se
              reutilizan en todos tus eventos. Solo quien te toque como Ángel podrá verlos.
            </p>

            <div className="sheet-progress-head">
              <strong>
                {sheetLoading
                  ? 'Calculando tu avance…'
                  : `Ficha completada al ${progress.percent}% (${progress.filled}/${progress.total})`}
              </strong>
            </div>
            <div
              className="sheet-progress-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={sheetLoading ? 0 : progress.percent}
              aria-label="Progreso de la ficha"
            >
              <span style={{ width: `${sheetLoading ? 0 : progress.percent}%` }} />
            </div>

            <div className="account-sheet-actions">
              <Link to="/ficha" className="btn btn-primary">
                {progress.filled > 0 ? 'Editar mi ficha' : 'Completar mi ficha'}
              </Link>
              <span className="field-hint">
                {progress.complete
                  ? '¡Lista! Tu Ángel tendrá pistas muy claras.'
                  : 'Puedes completarla o editarla cuando quieras.'}
              </span>
            </div>

            {sheetError && <p className="hint">{sheetError}</p>}
          </div>

          <div className="account-sheet-preview">
            <p className="eyebrow">Así te verá tu Ángel</p>
            {sheetLoading ? (
              <div className="page-loader">
                <Loader label="Preparando tu tarjeta…" />
              </div>
            ) : (
              <PlayerSheetCard
                sheet={sheet}
                username={username}
                code={profile?.code ?? ''}
                showPrivacyNote={false}
              />
            )}
          </div>
        </div>
      </section>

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
