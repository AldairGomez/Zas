import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { supabase } from '../lib/supabase'
import { fetchIsAdmin } from '../lib/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [initializing, setInitializing] = useState(true)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState('')
  // null = todavía no sabemos si es admin (consulta en curso).
  const [isAdmin, setIsAdmin] = useState(null)

  // 1. Recuperar la sesión persistida y escuchar cambios de auth.
  useEffect(() => {
    let active = true

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setSession(data?.session ?? null)
      })
      .catch((error) => {
        console.error('No se pudo recuperar la sesión:', error)
      })
      .finally(() => {
        if (active) setInitializing(false)
      })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setInitializing(false)
    })

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  // 2. Cargar (o crear) el perfil público del usuario autenticado.
  const loadProfile = useCallback(async (userId) => {
    setProfileLoading(true)
    setProfileError('')

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id,username,created_at')
        .eq('id', userId)
        .maybeSingle()

      if (error) throw error

      if (data) {
        setProfile(data)
        return data
      }

      // El trigger crea el perfil al registrarse; esto cubre cuentas antiguas
      // o creadas manualmente desde el panel de Supabase.
      const { data: ensured, error: ensureError } = await supabase.rpc('ensure_profile')
      if (ensureError) throw ensureError

      setProfile(ensured ?? null)
      return ensured ?? null
    } catch (error) {
      console.error('No se pudo cargar el perfil:', error)
      setProfileError(error.message ?? 'No se pudo cargar el perfil.')
      setProfile(null)
      return null
    } finally {
      setProfileLoading(false)
    }
  }, [])

  const userId = session?.user?.id ?? null

  useEffect(() => {
    if (!userId) {
      setProfile(null)
      setProfileError('')
      setIsAdmin(null)
      return
    }
    loadProfile(userId)
  }, [userId, loadProfile])

  // 3. Comprobar si el usuario es administrador global. Si la función SQL aún
  //    no existe (esquema sin actualizar), se degrada a "no admin" sin romper.
  useEffect(() => {
    if (!userId) {
      setIsAdmin(false)
      return
    }

    let active = true
    setIsAdmin(null)

    fetchIsAdmin()
      .then((value) => {
        if (active) setIsAdmin(value)
      })
      .catch((error) => {
        if (!active) return
        console.warn('No se pudo comprobar el rol de administrador:', error?.message)
        setIsAdmin(false)
      })

    return () => {
      active = false
    }
  }, [userId])

  const signIn = useCallback(async (email, password) => {
    return supabase.auth.signInWithPassword({ email, password })
  }, [])

  const signUp = useCallback(async ({ email, password, username }) => {
    return supabase.auth.signUp({
      email,
      password,
      options: {
        data: { username },
        // Tras confirmar el correo, Supabase devuelve al usuario a la app
        // publicada (respeta la base de GitHub Pages).
        emailRedirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).href,
      },
    })
  }, [])

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut()
    if (!error) {
      setProfile(null)
      setIsAdmin(false)
    }
    return { error }
  }, [])

  const refreshProfile = useCallback(async () => {
    if (!userId) return null
    return loadProfile(userId)
  }, [userId, loadProfile])

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      displayName: profile?.username ?? session?.user?.email ?? '',
      initializing,
      profileLoading,
      profileError,
      isAdmin,
      signIn,
      signUp,
      signOut,
      refreshProfile,
    }),
    [
      session,
      profile,
      initializing,
      profileLoading,
      profileError,
      isAdmin,
      signIn,
      signUp,
      signOut,
      refreshProfile,
    ]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  }
  return context
}
