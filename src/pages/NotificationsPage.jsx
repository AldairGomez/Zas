import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Alert from '../components/Alert'
import Loader from '../components/Loader'
import { useAuth } from '../context/AuthContext'
import { fetchMyInvitations, respondInvitation } from '../lib/api'
import { translateError } from '../lib/errors'
import { formatAmount, formatDate } from '../lib/format'

const STATUS_LABELS = {
  pending: 'Pendiente',
  accepted: 'Aceptada',
  rejected: 'Rechazada',
}

const STATUS_BADGES = {
  pending: 'badge-gold',
  accepted: 'badge-success',
  rejected: 'badge-muted',
}

export default function NotificationsPage() {
  const { refreshPendingInvitations } = useAuth()

  const [invitations, setInvitations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [actionId, setActionId] = useState(null)

  const load = useCallback(async () => {
    try {
      setError('')
      setInvitations(await fetchMyInvitations())
    } catch (requestError) {
      setError(translateError(requestError, 'No pudimos cargar tus avisos.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function handleRefresh() {
    await load()
    await refreshPendingInvitations()
  }

  async function handleRespond(invitation, accept) {
    setActionId(invitation.id)
    setError('')
    setNotice('')

    try {
      await respondInvitation(invitation.id, accept)
      await load()
      await refreshPendingInvitations()
      setNotice(
        accept
          ? `Te has unido a «${invitation.event_name}».`
          : `Has rechazado la invitación a «${invitation.event_name}».`
      )
    } catch (requestError) {
      setError(translateError(requestError, 'No pudimos responder la invitación.'))
    } finally {
      setActionId(null)
    }
  }

  const pending = invitations.filter((invitation) => invitation.status === 'pending')

  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Tu bandeja</p>
        <div className="page-title-row">
          <h1>Notificaciones</h1>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleRefresh}>
            Actualizar
          </button>
        </div>
        <p className="page-subtitle">
          Acepta o rechaza las invitaciones para participar en un Juego del Ángel.
        </p>
      </header>

      {notice && (
        <Alert variant="success" onClose={() => setNotice('')}>
          {notice}
        </Alert>
      )}
      {error && (
        <Alert variant="error" onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {loading ? (
        <div className="page-loader">
          <Loader label="Cargando tus avisos…" />
        </div>
      ) : invitations.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-art" aria-hidden="true">
            🔔
          </div>
          <h2>No tienes avisos</h2>
          <p>
            Cuando alguien te invite a un evento, aparecerá aquí para que puedas aceptar o
            rechazar la invitación.
          </p>
        </div>
      ) : (
        <>
          {pending.length === 0 && (
            <Alert variant="info">No tienes invitaciones pendientes.</Alert>
          )}

          <div className="notification-list">
            {invitations.map((invitation) => {
              const isPending = invitation.status === 'pending'
              const busy = actionId === invitation.id
              const drawn = Boolean(invitation.drawn_at)

              return (
                <article className="card notification-card" key={invitation.id}>
                  <div className="section-head">
                    <div>
                      <h2>{invitation.event_name}</h2>
                      <p className="hint">
                        Invitación de {invitation.inviter_username} · Organiza{' '}
                        {invitation.organizer_username}
                      </p>
                    </div>
                    <span className={`badge ${STATUS_BADGES[invitation.status] ?? 'badge-muted'}`}>
                      {STATUS_LABELS[invitation.status] ?? invitation.status}
                    </span>
                  </div>

                  <ul className="meta-row">
                    <li className="meta-pill">📅 {formatDate(invitation.exchange_date)}</li>
                    <li className="meta-pill">
                      🎁 {formatAmount(invitation.suggested_amount, invitation.currency)}
                    </li>
                    <li className="meta-pill">
                      🕒 {formatDate(invitation.created_at)}
                    </li>
                  </ul>

                  {isPending ? (
                    drawn ? (
                      <p className="hint">
                        El sorteo ya se realizó, así que esta invitación ya no se puede aceptar.
                      </p>
                    ) : (
                      <div className="notification-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleRespond(invitation, true)}
                          disabled={busy}
                        >
                          {busy ? 'Guardando…' : 'Aceptar invitación'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleRespond(invitation, false)}
                          disabled={busy}
                        >
                          Rechazar
                        </button>
                      </div>
                    )
                  ) : invitation.status === 'accepted' ? (
                    invitation.is_participant ? (
                      <div className="notification-actions">
                        <Link to={`/events/${invitation.event_id}`} className="btn btn-primary btn-sm">
                          Ver evento
                        </Link>
                      </div>
                    ) : (
                      <p className="hint">Ya no participas en este evento.</p>
                    )
                  ) : (
                    <p className="hint">Has rechazado esta invitación.</p>
                  )}
                </article>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}
