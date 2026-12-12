import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { supabase } from '../lib/supabase'
import { fetchIsAdmin, fetchPendingInvitationCount } from '../lib/api'

const AuthContext = createContext(null)

const RECOVERY_KEY = 'zas:recovery'

function markRecovery() {
  try {
    sessionStorage.setItem(RECOVERY_KEY, '1')
  } catch {
    // Sin sessionStorage no pasa nada: el aviso se pierde al recargar.
  }
}

/** Quita de la URL los parámetros de un enlace de Supabase (?code=…). */
function stripAuthParams() {
  try {
    const params = ['code', 'type', 'error', 'error_code', 'error_description']
    const current = new URL(window.location.href)
    if (!params.some((name) => current.searchParams.has(name))) return

    params.forEach((name) => current.searchParams.delete(name))
    window.history.replaceState(
      {},
      document.title,
      `${current.pathname}${current.search}${current.hash}`
    )
  } catch {
    // Si falla, la app sigue funcionando; solo queda la URL con parámetros.
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [initializing, setInitializing] = useState(true)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState('')
  // null = todavía no sabemos si es admin (consulta en curso).
  const [isAdmin, setIsAdmin] = useState(null)
  // Invitaciones pendientes para el badge de la cabecera.
  const [pendingInvitations, setPendingInvitations] = useState(0)
  // true cuando el usuario llega desde un enlace de recuperación de contraseña.
  const [recovery, setRecovery] = useState(() => {
    try {
      return sessionStorage.getItem(RECOVERY_KEY) === '1'
    } catch {
      return false
    }
  })

  // 1. Recuperar la sesión persistida y escuchar cambios de auth.
  useEffect(() => {
    let active = true

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return
        setSession(data?.session ?? null)
        if (data?.session) stripAuthParams()
      })
      .catch((error) => {
        console.error('No se pudo recuperar la sesión:', error)
      })
      .finally(() => {
        if (active) setInitializing(false)
      })

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession)
      setInitializing(false)

      if (event === 'PASSWORD_RECOVERY') {
        markRecovery()
        setRecovery(true)
      }

      if (event === 'SIGNED_OUT') {
        try {
          sessionStorage.removeItem(RECOVERY_KEY)
        } catch {
          // Ignorado.
        }
        setRecovery(false)
      }

      if (event === 'SIGNED_IN' || event === 'PASSWORD_RECOVERY' || event === 'USER_UPDATED') {
        stripAuthParams()
      }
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
        .select('id,username,code,created_at')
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

  // 4. Contar invitaciones pendientes para el aviso de la cabecera.
  const refreshPendingInvitations = useCallback(async () => {
    if (!userId) {
      setPendingInvitations(0)
      return 0
    }

    try {
      const count = await fetchPendingInvitationCount(userId)
      setPendingInvitations(count)
      return count
    } catch (error) {
      console.warn('No se pudieron cargar las invitaciones pendientes:', error?.message)
      setPendingInvitations(0)
      return 0
    }
  }, [userId])

  useEffect(() => {
    if (!userId) {
      setPendingInvitations(0)
      return undefined
    }

    let active = true
    fetchPendingInvitationCount(userId)
      .then((count) => {
        if (active) setPendingInvitations(count)
      })
      .catch((error) => {
        if (!active) return
        console.warn('No se pudieron cargar las invitaciones pendientes:', error?.message)
        setPendingInvitations(0)
      })

    return () => {
      active = false
    }
  }, [userId])

  const signIn = useCallback(async (email, password) => {
    const result = await supabase.auth.signInWithPassword({ email, password })
    if (!result.error) {
      try {
        sessionStorage.removeItem(RECOVERY_KEY)
      } catch {
        // Ignorado.
      }
      setRecovery(false)
    }
    return result
  }, [])

  const signUp = useCallback(async ({ email, password, username }) => {
    const result = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { username },
        // Tras confirmar el correo, Supabase devuelve al usuario a la app
        // publicada (respeta la base de GitHub Pages).
        emailRedirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).href,
      },
    })
    if (!result.error) {
      try {
        sessionStorage.removeItem(RECOVERY_KEY)
      } catch {
        // Ignorado.
      }
      setRecovery(false)
    }
    return result
  }, [])

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut()
    if (!error) {
      setProfile(null)
      setIsAdmin(false)
      setPendingInvitations(0)
      setRecovery(false)
      try {
        sessionStorage.removeItem(RECOVERY_KEY)
      } catch {
        // Ignorado.
      }
    }
    return { error }
  }, [])

  /** Envía el correo de recuperación (enlace mágico para poner otra clave). */
  const sendPasswordReset = useCallback(async (email) => {
    return supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).href,
    })
  }, [])

  /**
   * Cambia la contraseña. En uso normal vuelve a comprobar la contraseña
   * actual antes de cambiarla; en modo recuperación no hace falta (el enlace
   * del correo ya demostró la identidad).
   */
  const changePassword = useCallback(
    async ({ currentPassword, newPassword, skipCurrentPassword = false }) => {
      const email = session?.user?.email
      if (!email) {
        return { error: new Error('Tu sesión ha caducado. Vuelve a iniciar sesión.') }
      }

      if (!skipCurrentPassword) {
        const { error: reauthError } = await supabase.auth.signInWithPassword({
          email,
          password: currentPassword,
        })
        if (reauthError) return { error: reauthError }
      }

      return supabase.auth.updateUser({ password: newPassword })
    },
    [session]
  )

  const finishRecovery = useCallback(() => {
    try {
      sessionStorage.removeItem(RECOVERY_KEY)
    } catch {
      // Ignorado.
    }
    setRecovery(false)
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
      pendingInvitations,
      recovery,
      signIn,
      signUp,
      signOut,
      sendPasswordReset,
      changePassword,
      finishRecovery,
      refreshProfile,
      refreshPendingInvitations,
    }),
    [
      session,
      profile,
      initializing,
      profileLoading,
      profileError,
      isAdmin,
      pendingInvitations,
      recovery,
      signIn,
      signUp,
      signOut,
      sendPasswordReset,
      changePassword,
      finishRecovery,
      refreshProfile,
      refreshPendingInvitations,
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
