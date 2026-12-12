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
      // PKCE evita que los tokens viajen en el hash de la URL, lo que se lleva
      // mucho mejor con HashRouter en GitHub Pages.
      flowType: 'pkce',
    },
  }
)
