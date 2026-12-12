import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <section className="card empty-state">
      <div className="empty-art" aria-hidden="true">
        🧭
      </div>
      <h1>Aquí no hay nada</h1>
      <p>La página que buscas no existe o cambió de sitio.</p>
      <Link to="/" className="btn btn-primary">
        Volver al inicio
      </Link>
    </section>
  )
}
