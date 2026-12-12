import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import EventForm from '../components/EventForm'
import { useAuth } from '../context/AuthContext'
import { createEvent } from '../lib/api'
import { translateError } from '../lib/errors'

export default function NewEventPage() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(values) {
    setError('')
    setSubmitting(true)

    try {
      const created = await createEvent({
        ...values,
        organizerId: user.id,
      })
      navigate(`/events/${created.id}`, { replace: true })
    } catch (requestError) {
      setError(translateError(requestError, 'No pudimos crear el evento.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="narrow-page">
      <Link to="/" className="back-link">
        ← Volver a mis eventos
      </Link>

      <header className="page-header">
        <p className="eyebrow">Nuevo intercambio</p>
        <h1>Crea tu Juego del Ángel</h1>
        <p className="page-subtitle">
          Tú serás el organizador y entrarás automáticamente como participante.
        </p>
      </header>

      <EventForm
        submitLabel="Crear evento"
        submittingLabel="Creando evento…"
        submitting={submitting}
        error={error}
        onCloseError={() => setError('')}
        onSubmit={handleSubmit}
        cancelTo="/"
      />
    </section>
  )
}
