const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

export function formatDate(value) {
  if (!value) return ''

  let date
  if (DATE_ONLY.test(value)) {
    const [year, month, day] = value.split('-').map(Number)
    date = new Date(year, month - 1, day)
  } else {
    date = new Date(value)
  }

  if (Number.isNaN(date.getTime())) return ''

  return date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export function formatDateTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatAmount(amount, currency = 'EUR') {
  const value = Number(amount) || 0
  try {
    return new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(value)
  } catch {
    return `${value.toFixed(2)} ${currency}`
  }
}

/** Fecha local en formato yyyy-mm-dd (válido para <input type="date">). */
export function toDateInputValue(date = new Date(), daysAhead = 0) {
  const next = new Date(date)
  next.setDate(next.getDate() + daysAhead)
  const pad = (n) => String(n).padStart(2, '0')
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`
}

export function initials(text = '') {
  const cleaned = String(text).replace(/[@._-]+/g, ' ').trim()
  if (!cleaned) return '?'
  const parts = cleaned.split(/\s+/).slice(0, 2)
  return parts.map((part) => part.charAt(0).toUpperCase()).join('')
}
