import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import AddParticipantForm from '../components/AddParticipantForm'
import AdminPairing from '../components/AdminPairing'
import AdminSheets from '../components/AdminSheets'
import Alert from '../components/Alert'
import Loader from '../components/Loader'
import MyAssignment from '../components/MyAssignment'
import PlayerSheetCard from '../components/PlayerSheetCard'
import { useAuth } from '../context/AuthContext'
import {
  cancelInvitation,
  deleteEvent,
  fetchEvent,
  fetchEventAssignments,
  fetchEventInvitations,
  fetchPlayerSheet,
  inviteParticipant,
  leaveEvent,
  removeParticipant,
  runDraw,
} from '../lib/api'
import { translateError } from '../lib/errors'
import { formatAmount, formatDate, formatDateTime, initials } from '../lib/format'

export default function EventDetailPage() {
  const { eventId } = useParams()
  const { user, isAdmin } = useAuth()
  const navigate = useNavigate()

  const [event, setEvent] = useState(null)
  const [assignment, setAssignment] = useState(null)
  const [assignments, setAssignments] = useState([])
  const [invitations, setInvitations] = useState([])
  const [gifteeSheet, setGifteeSheet] = useState(null)
  const [gifteeSheetLoading, setGifteeSheetLoading] = useState(false)
  const [gifteeSheetError, setGifteeSheetError] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmingDraw, setConfirmingDraw] = useState(false)
  const [drawing, setDrawing] = useState(false)
  const [pendingRemove, setPendingRemove] = useState(null)
  const [pendingInviteCancel, setPendingInviteCancel] = useState(null)
  const [confirmingLeave, setConfirmingLeave] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const requestRef = useRef(0)

  const load = useCallback(
    async ({ initial = false } = {}) => {
      const requestId = requestRef.current + 1
      requestRef.current = requestId

      if (initial) setLoading(true)

      try {
        const [nextEvent, nextAssignments, nextInvitations] = await Promise.all([
          fetchEvent(eventId),
          fetchEventAssignments(eventId),
          fetchEventInvitations(eventId),
        ])

        if (requestId !== requestRef.current) return

        setEvent(nextEvent)
        setAssignments(nextAssignments)
        setAssignment(
          nextAssignments.find((item) => item.angel_id === user?.id) ?? null
        )
        setInvitations(nextInvitations)
        setLoadError(
          nextEvent ? '' : 'No encontramos este evento o no tienes acceso a él.'
        )
      } catch (error) {
        if (requestId !== requestRef.current) return
        setLoadError(translateError(error, 'No pudimos cargar el evento.'))
      } finally {
        if (requestId === requestRef.current) setLoading(false)
      }
    },
    [eventId, user?.id]
  )

  useEffect(() => {
    setEvent(null)
    setAssignment(null)
    setAssignments([])
    setInvitations([])
    setGifteeSheet(null)
    setGifteeSheetLoading(false)
    setGifteeSheetError('')
    setConfirmingDraw(false)
    setActionError('')
    setNotice('')
    setPendingRemove(null)
    setPendingInviteCancel(null)
    setConfirmingLeave(false)
    setConfirmingDelete(false)
    load({ initial: true })
  }, [load])

  const participants = useMemo(() => {
    const list = event?.participants ?? []
    return [...list].sort((a, b) =>
      (a.profile?.username ?? '').localeCompare(b.profile?.username ?? '', 'es', {
        sensitivity: 'base',
      })
    )
  }, [event])

  const isOrganizer = Boolean(event && event.organizer_id === user.id)
  const isParticipant = participants.some((participant) => participant.user_id === user.id)
  const isDrawn = Boolean(event?.drawn_at)
  const canManage = isOrganizer && !isDrawn
  const isAdminViewer = Boolean(isAdmin) && !isOrganizer && !isParticipant
  const canSeeInvitations = isOrganizer || Boolean(isAdmin)
  const invitedIds = invitations.map((invitation) => invitation.invitee_id)
  const giftee = assignment?.giftee ?? null

  // La ficha de la persona asignada solo se consulta tras el sorteo. La RLS
  // devuelve la fila únicamente si esta persona es realmente su Ángel.
  useEffect(() => {
    if (!isDrawn || !giftee?.id) {
      setGifteeSheet(null)
      setGifteeSheetError('')
      setGifteeSheetLoading(false)
      return undefined
    }

    let active = true
    setGifteeSheet(null)
    setGifteeSheetError('')
    setGifteeSheetLoading(true)

    fetchPlayerSheet(giftee.id)
      .then((data) => {
        if (active) setGifteeSheet(data)
      })
      .catch((requestError) => {
        if (active) {
          setGifteeSheetError(
            translateError(requestError, 'No pudimos abrir la ficha de tu persona asignada.')
          )
        }
      })
      .finally(() => {
        if (active) setGifteeSheetLoading(false)
      })

    return () => {
      active = false
    }
  }, [isDrawn, giftee?.id])

  async function handleInviteParticipant(profile) {
    setActionError('')
    setNotice('')
    await inviteParticipant(eventId, profile.id)
    await load()
    setNotice(
      `Invitación enviada a ${profile.username}. La verá en su bandeja de notificaciones.`
    )
  }

  async function handleCancelInvitation(invitation) {
    setPendingInviteCancel(null)
    setActionError('')
    setNotice('')

    try {
      await cancelInvitation(invitation.id)
      await load()
      setNotice(
        `Invitación a ${invitation.invitee?.username ?? 'ese usuario'} cancelada.`
      )
    } catch (error) {
      setActionError(translateError(error, 'No pudimos cancelar la invitación.'))
    }
  }

  async function handleRemoveParticipant(participant) {
    setPendingRemove(null)
    setActionError('')
    setNotice('')

    try {
      await removeParticipant(eventId, participant.user_id)
      await load()
      setNotice(`${participant.profile?.username ?? 'El usuario'} ya no participa en el evento.`)
    } catch (error) {
      setActionError(translateError(error, 'No pudimos quitar al participante.'))
    }
  }

  async function handleDraw() {
    setDrawing(true)
    setActionError('')
    setNotice('')

    try {
      const total = await runDraw(eventId)
      await load()
      setConfirmingDraw(false)
      setNotice(`¡Sorteo realizado! ${total} participantes ya tienen su amigo invisible.`)
    } catch (error) {
      setActionError(translateError(error, 'No pudimos realizar el sorteo.'))
    } finally {
      setDrawing(false)
    }
  }

  async function handleAdminSaved(total) {
    const wasDrawn = isDrawn
    setActionError('')
    setNotice('')
    await load()
    setNotice(
      wasDrawn
        ? `Parejas actualizadas: ${total} participantes ya tienen su amigo invisible. Se conserva la fecha del sorteo.`
        : `Emparejamiento guardado: ${total} participantes ya tienen su amigo invisible. El sorteo quedó cerrado.`
    )
  }

  async function handleLeaveEvent() {
    setLeaving(true)
    setActionError('')
    setNotice('')

    try {
      await leaveEvent(eventId)
      navigate('/', { replace: true })
    } catch (error) {
      setActionError(translateError(error, 'No pudimos sacarte del evento.'))
      setConfirmingLeave(false)
    } finally {
      setLeaving(false)
    }
  }

  async function handleDeleteEvent() {
    setDeleting(true)
    setActionError('')
    setNotice('')

    try {
      await deleteEvent(eventId)
      navigate('/', { replace: true })
    } catch (error) {
      setActionError(translateError(error, 'No pudimos eliminar el evento.'))
      setConfirmingDelete(false)
    } finally {
      setDeleting(false)
    }
  }

  if (loading && !event) {
    return (
      <div className="page-loader">
        <Loader label="Cargando el evento…" />
      </div>
    )
  }

  if (!event) {
    return (
      <section className="card empty-state">
        <div className="empty-art" aria-hidden="true">
          🕵️
        </div>
        <h1>Evento no disponible</h1>
        <p>{loadError || 'No encontramos este evento o no tienes acceso a él.'}</p>
        <Link to="/" className="btn btn-primary">
          Volver a mis eventos
        </Link>
      </section>
    )
  }

  return (
    <>
      <Link to={isAdminViewer ? '/admin' : '/'} className="back-link">
        ← {isAdminViewer ? 'Volver al panel de administración' : 'Volver a mis eventos'}
      </Link>

      <header className="page-header">
        <p className="eyebrow">
          {isOrganizer
            ? 'Organizas este evento'
            : isParticipant
              ? 'Participas en este evento'
              : 'Vista de administración'}
        </p>
        <div className="page-title-row">
          <h1>{event.name}</h1>
          <span className={`badge ${isDrawn ? 'badge-success' : 'badge-gold'}`}>
            {isDrawn ? 'Sorteo realizado' : 'Sorteo pendiente'}
          </span>
        </div>
        <ul className="meta-row">
          <li className="meta-pill">📅 {formatDate(event.exchange_date)}</li>
          <li className="meta-pill">
            🎁 {formatAmount(event.suggested_amount, event.currency)}
          </li>
          <li className="meta-pill">
            👥 {participants.length}{' '}
            {participants.length === 1 ? 'participante' : 'participantes'}
          </li>
          <li className="meta-pill">Organiza {event.organizer?.username ?? '—'}</li>
        </ul>
      </header>

      {(isOrganizer || (isParticipant && !isOrganizer && !isDrawn)) && (
        <div className="page-actions">
          {isOrganizer && !isDrawn && (
            <Link to={`/events/${event.id}/edit`} className="btn btn-ghost btn-sm">
              Editar evento
            </Link>
          )}
          {isOrganizer && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                setActionError('')
                setNotice('')
                setConfirmingDelete(true)
              }}
            >
              Eliminar evento
            </button>
          )}
          {isParticipant && !isOrganizer && !isDrawn && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setActionError('')
                setNotice('')
                setConfirmingLeave(true)
              }}
            >
              Salir del evento
            </button>
          )}
        </div>
      )}

      {confirmingDelete && (
        <div className="confirm-box">
          <p>
            Se eliminará el evento «{event.name}» con sus participantes e invitaciones.
            {isDrawn && ' También se borrarán las asignaciones del sorteo.'} Esta acción no se
            puede deshacer.
          </p>
          <div className="confirm-actions">
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={handleDeleteEvent}
              disabled={deleting}
            >
              {deleting ? 'Eliminando…' : 'Sí, eliminar evento'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setConfirmingDelete(false)}
              disabled={deleting}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {confirmingLeave && (
        <div className="confirm-box">
          <p>
            Si sales del evento dejarás de verlo y no entrarás en el sorteo. Podrás volver a
            participar si el organizador te invita de nuevo.
          </p>
          <div className="confirm-actions">
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={handleLeaveEvent}
              disabled={leaving}
            >
              {leaving ? 'Saliendo…' : 'Sí, salir del evento'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setConfirmingLeave(false)}
              disabled={leaving}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {loadError && (
        <Alert variant="error" onClose={() => setLoadError('')}>
          {loadError}
        </Alert>
      )}
      {actionError && (
        <Alert variant="error" onClose={() => setActionError('')}>
          {actionError}
        </Alert>
      )}
      {notice && (
        <Alert variant="success" onClose={() => setNotice('')}>
          {notice}
        </Alert>
      )}

      {isParticipant && (
        <MyAssignment
          assignment={assignment}
          drawn={isDrawn}
          isParticipant={isParticipant}
          event={event}
        />
      )}

      {isDrawn && giftee && (
        <section className="card giftee-sheet">
          <div className="section-head">
            <div>
              <p className="eyebrow">Pistas para tu regalo</p>
              <h2>La ficha de {giftee.username}</h2>
            </div>
            <span className="badge badge-gold">Solo lectura</span>
          </div>

          {gifteeSheetLoading ? (
            <div className="page-loader">
              <Loader label="Abriendo su ficha…" />
            </div>
          ) : gifteeSheetError ? (
            <p className="hint">{gifteeSheetError}</p>
          ) : gifteeSheet ? (
            <>
              <p className="hint giftee-sheet-lead">
                Solo tú puedes ver esta ficha en este evento. Úsala para elegir un regalo que le
                encaje de verdad.
              </p>
              <PlayerSheetCard
                sheet={gifteeSheet}
                username={giftee.username}
                code={giftee.code ?? ''}
                showPrivacyNote={false}
              />
            </>
          ) : (
            <p className="hint">
              {giftee.username} todavía no completó su ficha. Cuando lo haga, aparecerá aquí;
              mientras tanto, guíate por el presupuesto y tu instinto.
            </p>
          )}
        </section>
      )}

      <div className="detail-grid">
        <section className="card">
          <div className="section-head">
            <h2>Participantes</h2>
            <span className="badge badge-muted">{participants.length}</span>
          </div>

          <ul className="participant-list">
            {participants.map((participant) => {
              const username = participant.profile?.username ?? 'Usuario'
              const isMe = participant.user_id === user.id
              const isEventOrganizer = participant.user_id === event.organizer_id

              return (
                <li key={participant.user_id} className="participant-row">
                  <span className="avatar" aria-hidden="true">
                    {initials(username)}
                  </span>

                  <div className="participant-info">
                    <span className="participant-name">
                      {username}
                      {isMe && <span className="you-tag">tú</span>}
                    </span>
                    <span className="participant-sub">
                      {isEventOrganizer && 'Organiza el evento · '}
                      Código: {participant.profile?.code ?? '—'}
                    </span>
                  </div>

                  {canManage &&
                    !isEventOrganizer &&
                    (pendingRemove === participant.user_id ? (
                      <span className="inline-confirm">
                        <button
                          type="button"
                          className="btn btn-danger btn-xs"
                          onClick={() => handleRemoveParticipant(participant)}
                        >
                          Quitar
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => setPendingRemove(null)}
                        >
                          No
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => setPendingRemove(participant.user_id)}
                      >
                        Quitar
                      </button>
                    ))}
                </li>
              )
            })}
          </ul>

          {canSeeInvitations && invitations.length > 0 && (
            <div className="pending-invites">
              <div className="section-head">
                <h3>Invitaciones pendientes</h3>
                <span className="badge badge-gold">{invitations.length}</span>
              </div>
              <ul className="participant-list">
                {invitations.map((invitation) => {
                  const username = invitation.invitee?.username ?? 'Usuario'
                  return (
                    <li key={invitation.id} className="participant-row">
                      <span className="avatar" aria-hidden="true">
                        {initials(username)}
                      </span>
                      <div className="participant-info">
                        <span className="participant-name">{username}</span>
                        <span className="participant-sub">
                          Esperando respuesta · Código: {invitation.invitee?.code ?? '—'}
                        </span>
                      </div>
                      {canManage &&
                        (pendingInviteCancel === invitation.id ? (
                          <span className="inline-confirm">
                            <button
                              type="button"
                              className="btn btn-danger btn-xs"
                              onClick={() => handleCancelInvitation(invitation)}
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              onClick={() => setPendingInviteCancel(null)}
                            >
                              No
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs"
                            onClick={() => setPendingInviteCancel(invitation.id)}
                          >
                            Cancelar
                          </button>
                        ))}
                    </li>
                  )
                })}
              </ul>
            </div>
          )}

          {canManage ? (
            <AddParticipantForm
              existingIds={participants.map((participant) => participant.user_id)}
              invitedIds={invitedIds}
              onAdd={handleInviteParticipant}
            />
          ) : (
            isOrganizer &&
            isDrawn && (
              <p className="hint">
                El sorteo ya se realizó: la lista está cerrada. Solo puedes consultar la persona
                que te tocó a ti.
              </p>
            )
          )}
        </section>

        <section className="card draw-card">
          <div className="section-head">
            <h2>Sorteo</h2>
            <span className={`badge ${isDrawn ? 'badge-success' : 'badge-muted'}`}>
              {isDrawn ? 'Realizado' : 'Pendiente'}
            </span>
          </div>

          {isDrawn ? (
            <p className="draw-status">
              Sorteo realizado el {formatDateTime(event.drawn_at)}. El organizador ya no puede
              repetirlo ni editar el evento; cada participante ve únicamente su propia asignación.
              {isAdmin && ' Como administrador puedes consultar y ajustar las parejas más abajo.'}
            </p>
          ) : (
            <>
              <p className="draw-status">
                Cuando todos estén dentro, ejecuta el sorteo. Cada persona regalará a otra distinta
                y nadie se sacará a sí mismo.
              </p>

              {!isOrganizer ? (
                <p className="hint">Solo quien organiza el evento puede ejecutar el sorteo.</p>
              ) : (
                <>
                  {participants.length < 2 && (
                    <p className="hint">Añade al menos 2 participantes para poder sortear.</p>
                  )}

                  {invitations.length > 0 && (
                    <p className="hint">
                      Hay invitaciones pendientes: si ejecutas el sorteo ahora, quedarán
                      rechazadas.
                    </p>
                  )}

                  {confirmingDraw ? (
                    <div className="confirm-box">
                      <p>
                        Se asignará un amigo invisible a cada participante. Después del sorteo el
                        organizador ya no podrá repetirlo ni editar el evento. ¿Continuar?
                      </p>
                      <div className="confirm-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={handleDraw}
                          disabled={drawing}
                        >
                          {drawing ? 'Sorteando…' : 'Sí, sortear'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setConfirmingDraw(false)}
                          disabled={drawing}
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-block"
                      onClick={() => {
                        setActionError('')
                        setNotice('')
                        setConfirmingDraw(true)
                      }}
                      disabled={participants.length < 2}
                    >
                      Realizar sorteo
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </section>
      </div>

      {isAdmin && (
        <AdminPairing
          event={event}
          participants={participants}
          assignments={assignments}
          onSaved={handleAdminSaved}
        />
      )}

      {isAdmin && <AdminSheets participants={participants} />}
    </>
  )
}
