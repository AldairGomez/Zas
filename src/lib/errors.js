const KNOWN_MESSAGES = [
  [/invalid login credentials/i, 'Correo o contraseña incorrectos.'],
  [/email not confirmed/i, 'Debes confirmar tu correo antes de entrar. Revisa tu bandeja de entrada.'],
  [/user already registered/i, 'Ya existe una cuenta con ese correo electrónico.'],
  [/password should be at least/i, 'La contraseña debe tener al menos 6 caracteres.'],
  [/invalid email/i, 'El correo electrónico no tiene un formato válido.'],
  [/email rate limit exceeded|over_email_send_rate_limit/i, 'Se han enviado demasiados correos. Espera unos minutos y vuelve a intentarlo.'],
  [/new password should be different|should be different from the old password|same password/i, 'La nueva contraseña debe ser distinta de la actual.'],
  [/token has expired|invalid or has expired|otp_expired|link is invalid/i, 'El enlace ha caducado o ya se usó. Solicita uno nuevo.'],
  [/auth session missing|session.*not found/i, 'Tu sesión ha caducado. Vuelve a iniciar sesión.'],
  [/signups not allowed/i, 'El registro está deshabilitado temporalmente.'],
  [/jwt expired|invalid jwt|refresh token/i, 'Tu sesión ha caducado. Vuelve a iniciar sesión.'],
  [/failed to fetch|networkerror|load failed/i, 'No pudimos conectar con el servidor. Revisa tu conexión.'],
  [/permission denied/i, 'No tienes permiso para realizar esta acción.'],
]

const CODE_MESSAGES = {
  23505: 'Ese registro ya existe.',
  23503: 'El registro está vinculado a otro elemento y no se puede completar la operación.',
  42501: 'No tienes permiso para realizar esta acción.',
  PGRST116: 'No se encontró el recurso solicitado.',
}

/**
 * Convierte errores de Supabase/Postgres en mensajes legibles en español.
 * Los errores lanzados por nuestras funciones SQL ya vienen redactados en
 * español, así que se respetan tal cual.
 */
export function translateError(error, fallback = 'Algo salió mal. Inténtalo de nuevo.') {
  if (!error) return fallback

  if (CODE_MESSAGES[error.code]) return CODE_MESSAGES[error.code]

  const raw = typeof error === 'string' ? error : error.message || ''
  if (!raw) return fallback

  const known = KNOWN_MESSAGES.find(([pattern]) => pattern.test(raw))
  if (known) return known[1]

  // Mensajes propios (ya en español) o errores desconocidos: mostramos el texto.
  return raw
}
