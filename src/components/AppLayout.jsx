import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { isSupabaseConfigured } from '../lib/supabase'
import { initials } from '../lib/format'
import Alert from './Alert'

export default function AppLayout() {
  const { user, profile, isAdmin, recovery, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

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
                  <span className="user-name">{profile?.username ?? 'Cargando…'}</span>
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
            Falta configurar Supabase. Copia <code>.env.example</code> a <code>.env</code>, rellena{' '}
            <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code> y reinicia el
            servidor.
          </Alert>
        )}
        {recovery && location.pathname !== '/cuenta' && (
          <Alert variant="info">
            Has entrado con un enlace de recuperación.{' '}
            <Link to="/cuenta">Cambia tu contraseña</Link> para terminar.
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
