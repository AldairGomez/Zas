import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Loader from './Loader'

/**
 * Deja pasar solo a administradores globales. Va dentro de ProtectedRoute,
 * así que la sesión ya está garantizada.
 */
export default function AdminRoute({ children }) {
  const { isAdmin } = useAuth()

  if (isAdmin === null) {
    return (
      <div className="page-loader">
        <Loader label="Comprobando permisos…" />
      </div>
    )
  }

  if (!isAdmin) {
    return <Navigate to="/" replace />
  }

  return children
}
