/**
 * Ficha de jugador: opciones cerradas, límites y utilidades de progreso.
 * Los valores deben coincidir con las restricciones de public.player_sheets.
 */
export const PLAYER_SHEET_OPTIONS = {
  snacks: [
    'Chocolate',
    'Papas fritas / piqueos',
    'Galletas',
    'Frutas / frutos secos',
    'Gomitas / caramelos',
    'Algo salado/picante',
    'Nada de snacks',
  ],
  drinks: [
    'Café caliente',
    'Café frío / helado',
    'Infusión / té / mate',
    'Gaseosa',
    'Jugo / refresco',
    'Agua con o sin gas',
    'Algo frío bien dulce',
  ],
  smile_triggers: [
    'Mensajes o notas graciosas',
    'Memes / videos cortos',
    'Música / playlists',
    'Detalles útiles de escritorio',
    'Cosas de papelería / stickers',
    'Retos divertidos',
    'Sorpresas discretas',
  ],
  aesthetic: [
    'Tonos pastel',
    'Colores vivos / neón',
    'Oscuro / minimalista',
    'Tierra / cálido',
    'Clásico / limpio',
    'Me da igual mientras combine',
  ],
  avoid_list: [
    'Muy dulce',
    'Muy picante',
    'Sabores artificiales / mentolados',
    'Bromas pesadas',
    'Que me expongan en público',
    'Cosas con olor fuerte',
    'Adornos que ocupan espacio',
  ],
  preferred_angel_vibe: [
    'Tierno y atento',
    'Equilibrado (un poco de todo)',
    'Juguetón / con bromas sanas',
  ],
}

export const PLAYER_SHEET_MAX = {
  snacks: 3,
  drinks: 2,
  smile_triggers: 3,
  aesthetic: 2,
  avoid_list: 4,
}

export const PLAYER_SHEET_TEXT_LIMITS = {
  specific_craving: 80,
  hidden_gem: 100,
  red_alert: 120,
  fun_clue: 100,
}

/** Regalos sugeridos: texto libre, hasta 3 ideas de 80 caracteres. */
export const PLAYER_SHEET_GIFT_LIMIT = 3
export const PLAYER_SHEET_GIFT_TEXT_LIMIT = 80

export const ARRAY_FIELDS = ['snacks', 'drinks', 'smile_triggers', 'aesthetic', 'avoid_list']

export const COMPLETION_FIELDS = [
  'snacks',
  'drinks',
  'specific_craving',
  'smile_triggers',
  'aesthetic',
  'hidden_gem',
  'suggested_gifts',
  'avoid_list',
  'red_alert',
  'fun_clue',
  'preferred_angel_vibe',
]

export const PLAYER_SHEET_COLUMNS = [
  'user_id',
  'snacks',
  'drinks',
  'specific_craving',
  'smile_triggers',
  'aesthetic',
  'hidden_gem',
  'suggested_gifts',
  'avoid_list',
  'red_alert',
  'fun_clue',
  'preferred_angel_vibe',
  'created_at',
  'updated_at',
].join(',')

export function emptyPlayerSheet() {
  return {
    snacks: [],
    drinks: [],
    specific_craving: '',
    smile_triggers: [],
    aesthetic: [],
    hidden_gem: '',
    suggested_gifts: [],
    avoid_list: [],
    red_alert: '',
    fun_clue: '',
    preferred_angel_vibe: null,
  }
}

export function sanitizePlayerSheet(values = {}) {
  const clean = emptyPlayerSheet()

  for (const field of ARRAY_FIELDS) {
    const allowed = PLAYER_SHEET_OPTIONS[field]
    const max = PLAYER_SHEET_MAX[field]
    const picked = Array.isArray(values[field]) ? values[field] : []
    clean[field] = [...new Set(picked.filter((value) => allowed.includes(value)))].slice(0, max)
  }

  const gifts = Array.isArray(values.suggested_gifts) ? values.suggested_gifts : []
  const seenGifts = new Set()
  clean.suggested_gifts = gifts
    .map((gift) => String(gift ?? '').trim().slice(0, PLAYER_SHEET_GIFT_TEXT_LIMIT))
    .filter((gift) => {
      if (!gift) return false
      const key = gift.toLocaleLowerCase('es')
      if (seenGifts.has(key)) return false
      seenGifts.add(key)
      return true
    })
    .slice(0, PLAYER_SHEET_GIFT_LIMIT)

  for (const [field, max] of Object.entries(PLAYER_SHEET_TEXT_LIMITS)) {
    clean[field] = String(values[field] ?? '').trim().slice(0, max)
  }

  clean.preferred_angel_vibe = PLAYER_SHEET_OPTIONS.preferred_angel_vibe.includes(
    values.preferred_angel_vibe
  )
    ? values.preferred_angel_vibe
    : null

  return clean
}

export function normalizePlayerSheet(row) {
  if (!row) return emptyPlayerSheet()

  return sanitizePlayerSheet({
    ...row,
    specific_craving: row.specific_craving ?? '',
    hidden_gem: row.hidden_gem ?? '',
    red_alert: row.red_alert ?? '',
    fun_clue: row.fun_clue ?? '',
  })
}

export function playerSheetProgress(values) {
  const clean = normalizePlayerSheet(values)
  let filled = 0

  for (const field of COMPLETION_FIELDS) {
    const value = clean[field]
    if (Array.isArray(value) ? value.length > 0 : Boolean(value)) filled += 1
  }

  const total = COMPLETION_FIELDS.length
  return {
    filled,
    total,
    percent: Math.round((filled / total) * 100),
    complete: filled === total,
  }
}
