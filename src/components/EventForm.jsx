import { useState } from 'react'
import { Link } from 'react-router-dom'
import Alert from './Alert'
import { CURRENCIES } from '../lib/currencies'
import { toDateInputValue } from '../lib/format'

/**
 * Formulario compartido para crear y editar eventos.
 * El estado de envío y el error del servidor los controla la página.
 */
export default function EventForm({
  initialValues = {},
  submitLabel = 'Crear evento',
  submittingLabel = 'Guardando…',
  submitting = false,
  error = '',
  onCloseError,
  onSubmit,
  cancelTo = '/',
  allowPastDate = false,
}) {
  const [name, setName] = useState(initialValues.name ?? '')
  const [amount, setAmount] = useState(String(initialValues.amount ?? 20))
  const [currency, setCurrency] = useState(initialValues.currency ?? 'EUR')
  const [date, setDate] = useState(
    initialValues.exchangeDate ?? toDateInputValue(new Date(), 14)
  )
  const [localError, setLocalError] = useState('')

  const today = toDateInputValue()
  const visibleError = localError || error

  async function handleSubmit(event) {
    event.preventDefault()
    setLocalError('')

    const cleanName = name.trim()
    const numericAmount = Number(amount)

    if (cleanName.length < 3) {
      setLocalError('Ponle un nombre al evento (mínimo 3 caracteres).')
      return
    }
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      setLocalError('El monto sugerido debe ser un número mayor o igual que 0.')
      return
    }
    if (!date) {
      setLocalError('Elige la fecha del intercambio.')
      return
    }
    if (!allowPastDate && date < today) {
      setLocalError('La fecha del intercambio no puede estar en el pasado.')
      return
    }

    await onSubmit({
      name: cleanName,
      suggestedAmount: numericAmount,
      currency,
      exchangeDate: date,
    })
  }

  function clearError() {
    setLocalError('')
    onCloseError?.()
  }

  return (
    <form className="card form" onSubmit={handleSubmit} noValidate>
      {visibleError && (
        <Alert variant="error" onClose={clearError}>
          {visibleError}
        </Alert>
      )}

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
          min={allowPastDate ? undefined : today}
          onChange={(event) => setDate(event.target.value)}
          required
        />
      </label>

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? submittingLabel : submitLabel}
        </button>
        <Link to={cancelTo} className="btn btn-ghost">
          Cancelar
        </Link>
      </div>
    </form>
  )
}
