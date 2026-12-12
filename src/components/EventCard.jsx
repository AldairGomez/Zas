import { Link } from 'react-router-dom'
import { formatAmount, formatDate } from '../lib/format'

export default function EventCard({ event, currentUserId }) {
  const isOrganizer = event.organizer_id === currentUserId
  const participantCount = event.participants?.length ?? 0

  return (
    <Link to={`/events/${event.id}`} className="card event-card">
      <div className="event-card-top">
        <span className={`badge ${event.drawn_at ? 'badge-success' : 'badge-gold'}`}>
          {event.drawn_at ? 'Sorteo realizado' : 'Sorteo pendiente'}
        </span>
        {isOrganizer && <span className="badge badge-outline">Organizador</span>}
      </div>

      <h3>{event.name}</h3>

      <ul className="event-meta-list">
        <li>
          <span aria-hidden="true">📅</span> {formatDate(event.exchange_date)}
        </li>
        <li>
          <span aria-hidden="true">🎁</span>{' '}
          {formatAmount(event.suggested_amount, event.currency)}
        </li>
        <li>
          <span aria-hidden="true">👥</span> {participantCount}{' '}
          {participantCount === 1 ? 'participante' : 'participantes'}
        </li>
      </ul>

      <span className="event-card-link">
        Ver evento <span aria-hidden="true">→</span>
      </span>
    </Link>
  )
}
