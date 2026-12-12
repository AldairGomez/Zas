import { useCallback, useEffect, useMemo, useState } from 'react'
import Alert from '../components/Alert'
import EventCard from '../components/EventCard'
import Loader from '../components/Loader'
import { useAuth } from '../context/AuthContext'
import { fetchAllEvents } from '../lib/api'
import { translateError } from '../lib/errors'

export default function AdminPage() {
  const { user } = useAuth()

  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      setError('')
      setEvents(await fetchAllEvents())
    } catch (requestError) {
      setError(translateError(requestError, 'No pudimos cargar los eventos.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const pending = useMemo(() => events.filter((event) => !event.drawn_at), [events])
  const drawn = useMemo(() => events.filter((event) => event.drawn_at), [events])

  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Administración</p>
        <div className="page-title-row">
          <h1>Eventos de la plataforma</h1>
        </div>
        <p className="page-subtitle">
          {events.length === 0
            ? 'Todavía no hay eventos creados.'
            : `${events.length} ${events.length === 1 ? 'evento' : 'eventos'} · ${
                pending.length
              } sin sortear.`}
        </p>
      </header>

      <Alert variant="info">
        Como administrador puedes abrir cualquier evento, consultar sus parejas y ajustarlas
        manualmente antes o después del sorteo. Si el evento ya estaba sorteado, se conserva la
        fecha original y los participantes ven los cambios.
      </Alert>

      {error && (
        <Alert variant="error" onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {loading ? (
        <div className="page-loader">
          <Loader label="Cargando eventos…" />
        </div>
      ) : events.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-art" aria-hidden="true">
            🗂️
          </div>
          <h2>Sin eventos</h2>
          <p>Cuando alguien cree un evento aparecerá aquí.</p>
        </div>
      ) : (
        <div className="dashboard-sections">
          {pending.length > 0 && (
            <section className="event-section">
              <div className="section-head">
                <h2>Sorteo pendiente</h2>
                <span className="badge badge-gold">{pending.length}</span>
              </div>
              <div className="event-grid">
                {pending.map((event) => (
                  <EventCard key={event.id} event={event} currentUserId={user?.id} />
                ))}
              </div>
            </section>
          )}

          {drawn.length > 0 && (
            <section className="event-section">
              <div className="section-head">
                <h2>Ya sorteados</h2>
                <span className="badge badge-muted">{drawn.length}</span>
              </div>
              <div className="event-grid">
                {drawn.map((event) => (
                  <EventCard key={event.id} event={event} currentUserId={user?.id} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </>
  )
}
