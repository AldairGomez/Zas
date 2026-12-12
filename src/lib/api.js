import { supabase } from './supabase'

/**
 * Columnas del evento que comparten todas las consultas.
 * Los "hints" (!nombre_de_constraint) indican a PostgREST qué relación usar.
 */
const EVENT_FIELDS = [
  'id',
  'name',
  'suggested_amount',
  'currency',
  'exchange_date',
  'drawn_at',
  'created_at',
  'organizer_id',
  'organizer:profiles!events_organizer_id_fkey(id,username)',
].join(',')

/**
 * Consulta base del listado. Qué eventos llegan lo decide RLS:
 * - un usuario normal ve los suyos (organiza o participa);
 * - un administrador ve todos (política events_select_members).
 */
async function queryEventList() {
  const { data, error } = await supabase
    .from('events')
    .select(`${EVENT_FIELDS},participants:event_participants(user_id)`)
    .order('exchange_date', { ascending: true })

  if (error) throw error
  return data ?? []
}

export async function fetchMyEvents() {
  return queryEventList()
}

/** Pensado para el panel de administración: la RLS le deja ver todos. */
export async function fetchAllEvents() {
  return queryEventList()
}

export async function fetchEvent(eventId) {
  const { data, error } = await supabase
    .from('events')
    .select(
      `${EVENT_FIELDS},participants:event_participants(user_id,joined_at,profile:profiles!event_participants_user_id_fkey(id,username))`
    )
    .eq('id', eventId)
    .maybeSingle()

  if (error) throw error
  return data
}

/**
 * Devuelve la asignación del usuario autenticado en ese evento (o null).
 * La política RLS "assignments_select_own" garantiza que solo llega
 * la fila en la que el usuario es el ángel.
 */
export async function fetchMyAssignment(eventId) {
  const { data, error } = await supabase
    .from('assignments')
    .select('event_id,created_at,giftee:profiles!assignments_giftee_id_fkey(id,username)')
    .eq('event_id', eventId)
    .maybeSingle()

  if (error) throw error
  return data
}

export async function createEvent({ name, suggestedAmount, currency, exchangeDate, organizerId }) {
  // Generamos el id en el cliente para no depender de INSERT ... RETURNING,
  // que vuelve a aplicar la política de SELECT sobre la fila recién creada.
  const id = crypto.randomUUID()

  const { error } = await supabase.from('events').insert({
    id,
    name,
    suggested_amount: suggestedAmount,
    currency,
    exchange_date: exchangeDate,
    organizer_id: organizerId,
  })

  if (error) throw error
  return { id }
}

export async function addParticipant(eventId, userId) {
  const { error } = await supabase
    .from('event_participants')
    .insert({ event_id: eventId, user_id: userId })

  if (error) {
    if (error.code === '23505') {
      throw new Error('Ese usuario ya participa en el evento.')
    }
    throw error
  }
}

export async function removeParticipant(eventId, userId) {
  const { error } = await supabase
    .from('event_participants')
    .delete()
    .eq('event_id', eventId)
    .eq('user_id', userId)

  if (error) throw error
}

export async function runDraw(eventId) {
  const { data, error } = await supabase.rpc('run_draw', { p_event: eventId })
  if (error) throw error
  return Number(data) || 0
}

/** ¿El usuario actual es administrador global? (RPC is_admin) */
export async function fetchIsAdmin() {
  const { data, error } = await supabase.rpc('is_admin')
  if (error) throw error
  return Boolean(data)
}

/**
 * Emparejamiento manual (solo admin y solo antes del sorteo).
 * `pairs` es un array [{ angel_id, giftee_id }] con todos los participantes.
 * La función SQL valida el reparto completo y cierra el sorteo.
 */
export async function adminSetPairs(eventId, pairs) {
  const { data, error } = await supabase.rpc('admin_set_pairs', {
    p_event: eventId,
    p_pairs: pairs,
  })
  if (error) throw error
  return Number(data) || 0
}

export async function searchProfiles(query) {
  const term = query.trim()
  if (term.length < 2) return []

  const { data, error } = await supabase.rpc('search_profiles', { p_query: term })
  if (error) throw error
  return data ?? []
}

export async function isUsernameAvailable(username) {
  const { data, error } = await supabase.rpc('username_available', {
    p_username: username,
  })
  if (error) throw error
  return Boolean(data)
}
