import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Alert from '../components/Alert'
import Loader from '../components/Loader'
import PlayerSheetForm from '../components/PlayerSheetForm'
import { useAuth } from '../context/AuthContext'
import { fetchPlayerSheet, savePlayerSheet } from '../lib/api'
import { translateError } from '../lib/errors'
import { playerSheetProgress } from '../lib/playerSheet'

export default function PlayerSheetPage() {
  const { user, profile } = useAuth()

  const [sheet, setSheet] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    setLoadError('')

    try {
      setSheet(await fetchPlayerSheet(user.id))
    } catch (error) {
      setLoadError(translateError(error, 'No pudimos cargar tu ficha.'))
    } finally {
      setLoading(false)
    }
  }, [user?.id])

  useEffect(() => {
    setSheet(null)
    setNotice('')
    load()
  }, [load])

  async function handleSave(values) {
    if (!user?.id) return
    setSaving(true)
    setNotice('')

    try {
      const saved = await savePlayerSheet(user.id, values)
      setSheet(saved)
      setNotice('Tu ficha quedó guardada. La reutilizarás en todos tus eventos.')
    } catch (error) {
      throw new Error(translateError(error, 'No pudimos guardar tu ficha.'))
    } finally {
      setSaving(false)
    }
  }

  const progress = playerSheetProgress(sheet)

  return (
    <>
      <Link to="/cuenta" className="back-link">
        ← Volver a mi perfil
      </Link>

      <header className="page-header">
        <p className="eyebrow">Mi ficha de jugador</p>
        <div className="page-title-row">
          <h1>Gustos, regalos, disgustos y pistas</h1>
          <span className={`badge ${progress.complete ? 'badge-success' : 'badge-gold'}`}>
            {progress.complete ? 'Completa' : `${progress.percent}%`}
          </span>
        </div>
        <p className="page-subtitle">
          Complétala a tu ritmo una sola vez y se reutilizará en todos los eventos en los que
          participes. Tu Ángel la verá cuando el sorteo te asigne, y nadie más.        </p>
      </header>

      {notice && (
        <Alert variant="success" onClose={() => setNotice('')}>
          {notice}
        </Alert>
      )}

      {loadError && (
        <Alert variant="error" onClose={() => setLoadError('')}>
          {loadError}
        </Alert>
      )}

      {loading ? (
        <div className="page-loader">
          <Loader label="Cargando tu ficha…" />
        </div>
      ) : loadError ? (
        <div className="card empty-state">
          <div className="empty-art" aria-hidden="true">
            🎴
          </div>
          <h2>No pudimos abrir tu ficha</h2>
          <p>Revisa tu conexión y vuelve a intentarlo. No se ha perdido nada.</p>
          <button type="button" className="btn btn-primary" onClick={load}>
            Reintentar
          </button>
        </div>
      ) : (
        <PlayerSheetForm
          initialSheet={sheet}
          username={profile?.username ?? ''}
          code={profile?.code ?? ''}
          onSave={handleSave}
          saving={saving}
          saveLabel={sheet ? 'Guardar cambios' : 'Guardar mi ficha'}
        />
      )}
    </>
  )
}
