import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import EventForm from '../components/EventForm'
import Loader from '../components/Loader'
import { useAuth } from '../context/AuthContext'
import { fetchEvent, updateEvent } from '../lib/api'
import { translateError } from '../lib/errors'

export default function EditEventPage() {
  const { eventId } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()

  const [event, setEvent] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const nextEvent = await fetchEvent(eventId)
      setEvent(nextEvent)
      if (!nextEvent) {
        setLoadError('No encontramos este evento o no tienes acceso a él.')
      }
    } catch (requestError) {
      setLoadError(translateError(requestError, 'No pudimos cargar el evento.'))
    } finally {
      setLoading(false)
    }
  }, [eventId])

  useEffect(() => {
    load()
  }, [load])

  async function handleSubmit(values) {
    setError('')
    setSubmitting(true)

    try {
      await updateEvent(eventId, values)
      navigate(`/events/${eventId}`, { replace: true })
    } catch (requestError) {
      setError(translateError(requestError, 'No pudimos guardar los cambios.'))
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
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

  const isOrganizer = event.organizer_id === user.id

  if (!isOrganizer) {
    return (
      <section className="card empty-state">
        <div className="empty-art" aria-hidden="true">
          🔒
        </div>
        <h1>Solo el organizador puede editar</h1>
        <p>Este evento pertenece a otra persona.</p>
        <Link to={`/events/${event.id}`} className="btn btn-primary">
          Volver al evento
        </Link>
      </section>
    )
  }

  if (event.drawn_at) {
    return (
      <section className="card empty-state">
        <div className="empty-art" aria-hidden="true">
          🔒
        </div>
        <h1>El sorteo ya se realizó</h1>
        <p>
          Después del sorteo el evento queda cerrado y no se pueden cambiar sus datos.
        </p>
        <Link to={`/events/${event.id}`} className="btn btn-primary">
          Volver al evento
        </Link>
      </section>
    )
  }

  return (
    <section className="narrow-page">
      <Link to={`/events/${event.id}`} className="back-link">
        ← Volver al evento
      </Link>

      <header className="page-header">
        <p className="eyebrow">Editar evento</p>
        <h1>{event.name}</h1>
        <p className="page-subtitle">
          Puedes ajustar los datos mientras el sorteo siga pendiente.
        </p>
      </header>

      <EventForm
        initialValues={{
          name: event.name,
          amount: event.suggested_amount,
          currency: event.currency,
          exchangeDate: event.exchange_date,
        }}
        submitLabel="Guardar cambios"
        submittingLabel="Guardando…"
        submitting={submitting}
        error={error}
        onCloseError={() => setError('')}
        onSubmit={handleSubmit}
        cancelTo={`/events/${event.id}`}
        allowPastDate
      />
    </section>
  )
}
