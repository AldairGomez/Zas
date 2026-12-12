import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import AddParticipantForm from '../components/AddParticipantForm'
import AdminPairing from '../components/AdminPairing'
import Alert from '../components/Alert'
import Loader from '../components/Loader'
import MyAssignment from '../components/MyAssignment'
import { useAuth } from '../context/AuthContext'
import {
  addParticipant,
  fetchEvent,
  fetchMyAssignment,
  removeParticipant,
  runDraw,
} from '../lib/api'
import { translateError } from '../lib/errors'
import { formatAmount, formatDate, formatDateTime, initials } from '../lib/format'

export default function EventDetailPage() {
  const { eventId } = useParams()
  const { user, isAdmin } = useAuth()

  const [event, setEvent] = useState(null)
  const [assignment, setAssignment] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmingDraw, setConfirmingDraw] = useState(false)
  const [drawing, setDrawing] = useState(false)
  const [pendingRemove, setPendingRemove] = useState(null)

  const requestRef = useRef(0)

  const load = useCallback(
    async ({ initial = false } = {}) => {
      const requestId = requestRef.current + 1
      requestRef.current = requestId

      if (initial) setLoading(true)

      try {
        const [nextEvent, nextAssignment] = await Promise.all([
          fetchEvent(eventId),
          fetchMyAssignment(eventId),
        ])

        if (requestId !== requestRef.current) return

        setEvent(nextEvent)
        setAssignment(nextAssignment)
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
    [eventId]
  )

  useEffect(() => {
    setEvent(null)
    setAssignment(null)
    setConfirmingDraw(false)
    setActionError('')
    setNotice('')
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

  async function handleAddParticipant(profile) {
    setActionError('')
    setNotice('')
    await addParticipant(eventId, profile.id)
    await load()
    setNotice(`${profile.username} se ha unido al evento.`)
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
    setActionError('')
    setNotice('')
    await load()
    setNotice(
      `Emparejamiento guardado: ${total} participantes ya tienen su amigo invisible. El sorteo quedó cerrado.`
    )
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
                    {isEventOrganizer && (
                      <span className="participant-sub">Organiza el evento</span>
                    )}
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

          {canManage ? (
            <AddParticipantForm
              existingIds={participants.map((participant) => participant.user_id)}
              onAdd={handleAddParticipant}
            />
          ) : (
            isOrganizer && (
              <p className="hint">
                El sorteo ya se realizó: la lista está cerrada. Puedes volver a sortear si
                necesitas cambiar algo.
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
              Sorteo realizado el {formatDateTime(event.drawn_at)}. Cada participante puede ver su
              asignación desde su propia cuenta.
            </p>
          ) : (
            <p className="draw-status">
              Cuando todos estén dentro, ejecuta el sorteo. Cada persona regalará a otra distinta y
              nadie se sacará a sí mismo.
            </p>
          )}

          {!isOrganizer ? (
            <p className="hint">Solo quien organiza el evento puede ejecutar el sorteo.</p>
          ) : (
            <>
              {!isDrawn && participants.length < 2 && (
                <p className="hint">Añade al menos 2 participantes para poder sortear.</p>
              )}

              {confirmingDraw ? (
                <div className="confirm-box">
                  <p>
                    {isDrawn
                      ? 'Se borrarán las asignaciones actuales y se generarán unas nuevas. ¿Continuar?'
                      : 'Se asignará un amigo invisible a cada participante. Podrás volver a sortear si lo necesitas.'}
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
                  {isDrawn ? 'Volver a sortear' : 'Realizar sorteo'}
                </button>
              )}

              <p className="secret-note">
                Ni siquiera el organizador puede ver la lista completa: cada persona solo ve su
                propia asignación.
              </p>
            </>
          )}
        </section>
      </div>

      {isAdmin && !isDrawn && (
        <AdminPairing event={event} participants={participants} onSaved={handleAdminSaved} />
      )}
    </>
  )
}
