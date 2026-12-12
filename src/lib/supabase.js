import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const isSupabaseConfigured = Boolean(url && anonKey)

if (!isSupabaseConfigured) {
  console.warn(
    '[Supabase] Faltan VITE_SUPABASE_URL y/o VITE_SUPABASE_ANON_KEY. ' +
      'Copia .env.example a .env, rellena las credenciales y reinicia el servidor.'
  )
}

// ---------------------------------------------------------------------------
// Persistencia de la sesión
//   · "Mantener la sesión iniciada" activo  → localStorage (sobrevive al
//     cierre del navegador y a reinicios del equipo).
//   · Desactivado                            → sessionStorage (se borra al
//     cerrar la pestaña).
// Los verificadores PKCE se guardan siempre en localStorage: los enlaces de
// confirmación y recuperación suelen abrirse en otra pestaña y necesitan
// encontrarlos.
// ---------------------------------------------------------------------------
const REMEMBER_KEY = 'zas:remember'
const PKCE_MARKER = 'code-verifier'

export function isSessionRemembered() {
  try {
    return window.localStorage.getItem(REMEMBER_KEY) !== 'off'
  } catch {
    return true
  }
}

export function setSessionRemembered(remember) {
  try {
    window.localStorage.setItem(REMEMBER_KEY, remember ? 'on' : 'off')
  } catch {
    // Navegador con almacenamiento bloqueado: la sesión vivirá solo en memoria.
  }
}

const authStorage = {
  getItem(key) {
    try {
      if (key.includes(PKCE_MARKER)) return window.localStorage.getItem(key)
      const remember = isSessionRemembered()
      const preferred = remember ? window.localStorage : window.sessionStorage
      const fallback = remember ? window.sessionStorage : window.localStorage
      return preferred.getItem(key) ?? fallback.getItem(key)
    } catch {
      return null
    }
  },
  setItem(key, value) {
    try {
      if (key.includes(PKCE_MARKER)) {
        window.localStorage.setItem(key, value)
        return
      }
      const remember = isSessionRemembered()
      const target = remember ? window.localStorage : window.sessionStorage
      const other = remember ? window.sessionStorage : window.localStorage
      target.setItem(key, value)
      other.removeItem(key)
    } catch {
      // Sin almacenamiento: supabase-js mantiene la sesión en memoria.
    }
  },
  removeItem(key) {
    try {
      window.localStorage.removeItem(key)
      window.sessionStorage.removeItem(key)
    } catch {
      // Nada que hacer.
    }
  },
}

/**
 * La anon key es pública: la seguridad depende de las políticas RLS.
 * Jamás uses aquí la service_role key.
 */
export const supabase = createClient(
  url || 'https://placeholder.supabase.co',
  anonKey || 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: authStorage,
      // PKCE evita que los tokens viajen en el hash de la URL, lo que se lleva
      // mucho mejor con HashRouter en GitHub Pages.
      flowType: 'pkce',
    },
  }
)
