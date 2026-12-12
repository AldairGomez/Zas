import { useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { isSupabaseConfigured } from '../lib/supabase'
import { initials } from '../lib/format'
import Alert from './Alert'

export default function AppLayout() {
  const {
    user,
    profile,
    profileError,
    profileLoading,
    isAdmin,
    pendingInvitations,
    recovery,
    refreshProfile,
    signOut,
  } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  // Un enlace de recuperación debe llevar directamente al formulario.
  useEffect(() => {
    if (recovery && user && location.pathname !== '/cuenta') {
      navigate('/cuenta', { replace: true })
    }
  }, [recovery, user, location.pathname, navigate])

  async function handleSignOut() {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>

      <header className="topbar">
        <div className="container topbar-inner">
          <Link to="/" className="brand" aria-label="Zas!">
            <span className="brand-mark" aria-hidden="true">
              ✦
            </span>
            <span className="brand-text">Zas!</span>
          </Link>

          <nav className="topbar-nav" aria-label="Navegación principal">
            {user ? (
              <>
                <NavLink to="/notificaciones" className="btn btn-ghost btn-sm">
                  Avisos
                  {pendingInvitations > 0 && (
                    <span className="nav-badge" aria-label={`${pendingInvitations} pendientes`}>
                      {pendingInvitations}
                    </span>
                  )}
                </NavLink>
                <NavLink to="/cuenta" className="btn btn-ghost btn-sm">
                  Cuenta
                </NavLink>
                {isAdmin && (
                  <NavLink to="/admin" className="btn btn-ghost btn-sm">
                    Admin
                  </NavLink>
                )}
                <span className="user-chip" title={user.email ?? ''}>
                  <span className="avatar" aria-hidden="true">
                    {initials(profile?.username || user.email)}
                  </span>
                  <span className="user-name">
                    {profile?.username ??
                      (profileError ? 'Perfil no disponible' : 'Cargando…')}
                  </span>
                </span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={handleSignOut}>
                  Cerrar sesión
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className="btn btn-ghost btn-sm">
                  Entrar
                </NavLink>
                <NavLink to="/register" className="btn btn-primary btn-sm">
                  Crear cuenta
                </NavLink>
              </>
            )}
          </nav>
        </div>
      </header>

      <main id="contenido" className="container main-content">
        {!isSupabaseConfigured && (
          <Alert variant="error">
            Falta configurar Supabase. Crea un archivo <code>.env</code> en la raíz con{' '}
            <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code> y reinicia el
            servidor.
          </Alert>
        )}
        {user && profileError && (
          <Alert variant="error">
            No pudimos cargar tu perfil: {profileError}{' '}
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={refreshProfile}
              disabled={profileLoading}
            >
              {profileLoading ? 'Reintentando…' : 'Reintentar'}
            </button>
          </Alert>
        )}
        <Outlet />
      </main>

      <footer className="app-footer">
        <div className="container">
          <span>Zas! · Juego del Ángel</span>
          <span aria-hidden="true">·</span>
          <span>Reparte ilusión, guarda el secreto ✨</span>
        </div>
      </footer>
    </div>
  )
}
