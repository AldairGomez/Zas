import { supabase } from './supabase'
import { PLAYER_SHEET_COLUMNS, sanitizePlayerSheet } from './playerSheet'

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
      `${EVENT_FIELDS},participants:event_participants(user_id,joined_at,profile:profiles!event_participants_user_id_fkey(id,username,code))`
    )
    .eq('id', eventId)
    .maybeSingle()

  if (error) throw error
  return data
}

/**
 * Invitaciones pendientes de un evento. RLS deja verlas al organizador que
 * las envió y a los administradores.
 */
export async function fetchEventInvitations(eventId) {
  const { data, error } = await supabase
    .from('event_invitations')
    .select(
      'id,status,created_at,invitee_id,invitee:profiles!event_invitations_invitee_id_fkey(id,username,code)'
    )
    .eq('event_id', eventId)
    .eq('status', 'pending')
    .order('created_at', { ascending: true })

  if (error) throw error
  return data ?? []
}

/** Bandeja de avisos: invitaciones recibidas por el usuario autenticado. */
export async function fetchMyInvitations() {
  const { data, error } = await supabase.rpc('my_invitations')
  if (error) throw error
  return data ?? []
}

/** Número de invitaciones pendientes para el badge de la cabecera. */
export async function fetchPendingInvitationCount(userId) {
  const { count, error } = await supabase
    .from('event_invitations')
    .select('id', { count: 'exact', head: true })
    .eq('invitee_id', userId)
    .eq('status', 'pending')

  if (error) throw error
  return count ?? 0
}

/**
 * Ficha de jugador. La RLS decide qué filas llegan:
 * · el dueño ve y edita la suya;
 * · quien tenga asignada a esa persona como regalada puede leerla.
 * Si no existe o no hay permiso, PostgREST devuelve null.
 */
export async function fetchPlayerSheet(userId) {
  const { data, error } = await supabase
    .from('player_sheets')
    .select(PLAYER_SHEET_COLUMNS)
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw error
  return data
}

/**
 * Crea o actualiza la ficha del propio usuario autenticado. No usamos
 * `upsert`: PostgREST incluiría `user_id` en el SET y los permisos por
 * columna lo bloquean a propósito. La lectura previa distingue los dos casos
 * y, si otra pestaña creó la fila mientras tanto, reintentamos como update.
 */
export async function savePlayerSheet(userId, values) {
  const clean = sanitizePlayerSheet(values)

  const { data: existing, error: lookupError } = await supabase
    .from('player_sheets')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle()

  if (lookupError) throw lookupError

  if (existing) {
    const { data, error } = await supabase
      .from('player_sheets')
      .update(clean)
      .eq('user_id', userId)
      .select(PLAYER_SHEET_COLUMNS)
      .single()

    if (error) throw error
    return data
  }

  const { data, error } = await supabase
    .from('player_sheets')
    .insert({ user_id: userId, ...clean })
    .select(PLAYER_SHEET_COLUMNS)
    .single()

  if (!error) return data

  if (error.code === '23505') {
    const { data: retried, error: retryError } = await supabase
      .from('player_sheets')
      .update(clean)
      .eq('user_id', userId)
      .select(PLAYER_SHEET_COLUMNS)
      .single()

    if (retryError) throw retryError
    return retried
  }

  throw error
}

/**
 * Asignaciones del evento. La RLS devuelve solo la fila del usuario; un
 * administrador recibe todas para poder consultarlas y corregirlas.
 */
export async function fetchEventAssignments(eventId) {
  const { data, error } = await supabase
    .from('assignments')
    .select(
      'event_id,created_at,angel_id,giftee_id,giftee:profiles!assignments_giftee_id_fkey(id,username,code)'
    )
    .eq('event_id', eventId)

  if (error) throw error
  return data ?? []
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

export async function updateEvent(
  eventId,
  { name, suggestedAmount, currency, exchangeDate }
) {
  const { data, error } = await supabase
    .from('events')
    .update({
      name,
      suggested_amount: suggestedAmount,
      currency,
      exchange_date: exchangeDate,
    })
    .eq('id', eventId)
    .is('drawn_at', null)
    .select('id')

  if (error) throw error
  if (!data?.length) {
    throw new Error('El evento ya fue sorteado o no tienes permiso para editarlo.')
  }
}

export async function deleteEvent(eventId) {
  const { data, error } = await supabase
    .from('events')
    .delete()
    .eq('id', eventId)
    .select('id')

  if (error) throw error
  if (!data?.length) {
    throw new Error('No pudimos eliminar el evento o no tienes permiso para hacerlo.')
  }
}

/** Envía una invitación; el usuario la acepta o rechaza desde su bandeja. */
export async function inviteParticipant(eventId, userId) {
  const { data, error } = await supabase.rpc('invite_participant', {
    p_event: eventId,
    p_user: userId,
  })

  if (error) throw error
  return data
}

export async function respondInvitation(invitationId, accept) {
  const { data, error } = await supabase.rpc('respond_invitation', {
    p_invitation: invitationId,
    p_accept: accept,
  })

  if (error) throw error
  return data
}

export async function cancelInvitation(invitationId) {
  const { data, error } = await supabase
    .from('event_invitations')
    .delete()
    .eq('id', invitationId)
    .select('id')

  if (error) throw error
  if (!data?.length) {
    throw new Error('No pudimos cancelar la invitación.')
  }
}

export async function removeParticipant(eventId, userId) {
  const { error } = await supabase.rpc('remove_participant', {
    p_event: eventId,
    p_user: userId,
  })

  if (error) throw error
}

export async function leaveEvent(eventId) {
  const { error } = await supabase.rpc('leave_event', { p_event: eventId })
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
 * Emparejamiento manual (solo admin, antes o después del sorteo).
 * `pairs` es un array [{ angel_id, giftee_id }] con todos los participantes.
 * La función SQL valida el reparto completo; si el sorteo ya existía,
 * reemplaza las parejas y conserva su fecha original.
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
  if (term.length !== 8) return []

  const { data, error } = await supabase.rpc('search_profiles', { p_query: term })
  if (error) throw error
  return data ?? []
}
