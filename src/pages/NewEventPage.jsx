import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Alert from '../components/Alert'
import { useAuth } from '../context/AuthContext'
import { createEvent } from '../lib/api'
import { translateError } from '../lib/errors'
import { toDateInputValue } from '../lib/format'

const CURRENCIES = [
  { value: 'EUR', label: 'Euro (€)' },
  { value: 'USD', label: 'Dólar estadounidense ($)' },
  { value: 'MXN', label: 'Peso mexicano ($)' },
  { value: 'COP', label: 'Peso colombiano ($)' },
  { value: 'ARS', label: 'Peso argentino ($)' },
  { value: 'CLP', label: 'Peso chileno ($)' },
  { value: 'PEN', label: 'Sol peruano (S/)' },
  { value: 'GBP', label: 'Libra esterlina (£)' },
]

export default function NewEventPage() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [amount, setAmount] = useState('20')
  const [currency, setCurrency] = useState('EUR')
  const [date, setDate] = useState(() => toDateInputValue(new Date(), 14))
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const today = toDateInputValue()

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')

    const cleanName = name.trim()
    const numericAmount = Number(amount)

    if (cleanName.length < 3) {
      setError('Ponle un nombre al evento (mínimo 3 caracteres).')
      return
    }
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      setError('El monto sugerido debe ser un número mayor o igual que 0.')
      return
    }
    if (!date) {
      setError('Elige la fecha del intercambio.')
      return
    }
    if (date < today) {
      setError('La fecha del intercambio no puede estar en el pasado.')
      return
    }

    setSubmitting(true)
    try {
      const created = await createEvent({
        name: cleanName,
        suggestedAmount: numericAmount,
        currency,
        exchangeDate: date,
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

      {error && (
        <Alert variant="error" onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      <form className="card form" onSubmit={handleSubmit} noValidate>
        <label className="field">
          <span className="field-label">Nombre del evento</span>
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Amigo invisible de Navidad"
            maxLength={120}
            required
          />
          <span className="field-hint">Un nombre que todos reconozcan.</span>
        </label>

        <div className="form-grid">
          <label className="field">
            <span className="field-label">Monto sugerido</span>
            <input
              type="number"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              min="0"
              step="0.01"
              inputMode="decimal"
              required
            />
            <span className="field-hint">Orientativo, cada uno puede ajustarlo.</span>
          </label>

          <label className="field">
            <span className="field-label">Moneda</span>
            <select value={currency} onChange={(event) => setCurrency(event.target.value)}>
              {CURRENCIES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field">
          <span className="field-label">Fecha del intercambio</span>
          <input
            type="date"
            value={date}
            min={today}
            onChange={(event) => setDate(event.target.value)}
            required
          />
        </label>

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Creando evento…' : 'Crear evento'}
          </button>
          <Link to="/" className="btn btn-ghost">
            Cancelar
          </Link>
        </div>
      </form>
    </section>
  )
}
