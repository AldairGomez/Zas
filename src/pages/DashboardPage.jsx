import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Alert from '../components/Alert'
import EventCard from '../components/EventCard'
import Loader from '../components/Loader'
import { useAuth } from '../context/AuthContext'
import { fetchMyEvents } from '../lib/api'
import { translateError } from '../lib/errors'

export default function DashboardPage() {
  const { user, profile } = useAuth()

  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      setError('')
      setEvents(await fetchMyEvents())
    } catch (requestError) {
      setError(translateError(requestError, 'No pudimos cargar tus eventos.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // Un administrador puede ver todos los eventos por RLS; en su tablero solo
  // mostramos aquellos en los que realmente participa.
  const myEvents = useMemo(
    () =>
      events.filter(
        (event) =>
          event.organizer_id === user.id ||
          event.participants?.some((participant) => participant.user_id === user.id)
      ),
    [events, user.id]
  )

  const organized = myEvents.filter((event) => event.organizer_id === user.id)
  const invited = myEvents.filter((event) => event.organizer_id !== user.id)
  const pending = myEvents.filter((event) => !event.drawn_at).length

  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Tu tablero</p>
        <div className="page-title-row">
          <h1>Hola, {profile?.username ?? 'jugador'}</h1>
          <Link to="/events/new" className="btn btn-primary">
            + Crear evento
          </Link>
        </div>
        <p className="page-subtitle">
          {myEvents.length === 0
            ? 'Organiza tu primer intercambio y deja que el sorteo haga su magia.'
            : `${myEvents.length} ${myEvents.length === 1 ? 'evento' : 'eventos'} en total · ${pending} ${
                pending === 1 ? 'sorteo pendiente' : 'sorteos pendientes'
              }.`}
        </p>
      </header>

      {error && (
        <Alert variant="error" onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {loading ? (
        <div className="page-loader">
          <Loader label="Cargando tus eventos…" />
        </div>
      ) : myEvents.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-art" aria-hidden="true">
            🎁
          </div>
          <h2>Tu primer intercambio empieza aquí</h2>
          <p>
            Crea un evento con su fecha y presupuesto, invita a tu gente y ejecuta el sorteo
            secreto cuando estén todos.
          </p>
          <Link to="/events/new" className="btn btn-primary">
            Crear mi primer evento
          </Link>
        </div>
      ) : (
        <div className="dashboard-sections">
          {organized.length > 0 && (
            <section className="event-section">
              <div className="section-head">
                <h2>Organizas</h2>
                <span className="badge badge-muted">{organized.length}</span>
              </div>
              <div className="event-grid">
                {organized.map((event) => (
                  <EventCard key={event.id} event={event} currentUserId={user.id} />
                ))}
              </div>
            </section>
          )}

          {invited.length > 0 && (
            <section className="event-section">
              <div className="section-head">
                <h2>Participas</h2>
                <span className="badge badge-muted">{invited.length}</span>
              </div>
              <div className="event-grid">
                {invited.map((event) => (
                  <EventCard key={event.id} event={event} currentUserId={user.id} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </>
  )
}
