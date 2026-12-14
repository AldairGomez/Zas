import { useRef, useState } from 'react'
import Modal from './Modal'
import PlayerSheetCard from './PlayerSheetCard'
import { fetchPlayerSheet } from '../lib/api'
import { translateError } from '../lib/errors'
import { initials } from '../lib/format'

/** Consulta discreta de las fichas de los participantes de un evento. */
export default function AdminSheets({ participants }) {
  const [active, setActive] = useState(null)
  const [sheet, setSheet] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const requestRef = useRef(0)

  function openSheet(participant) {
    const requestId = requestRef.current + 1
    requestRef.current = requestId

    setActive(participant)
    setSheet(null)
    setError('')
    setLoading(true)

    fetchPlayerSheet(participant.user_id)
      .then((data) => {
        if (requestId === requestRef.current) setSheet(data)
      })
      .catch((requestError) => {
        if (requestId === requestRef.current) {
          setError(translateError(requestError, 'No pudimos abrir la ficha.'))
        }
      })
      .finally(() => {
        if (requestId === requestRef.current) setLoading(false)
      })
  }

  function closeSheet() {
    requestRef.current += 1
    setActive(null)
    setSheet(null)
    setError('')
    setLoading(false)
  }

  if (!participants?.length) return null

  return (
    <section className="card admin-sheets">
      <div className="section-head">
        <h2>Fichas</h2>
        <span className="badge badge-muted">{participants.length}</span>
      </div>

      <ul className="admin-sheet-people">
        {participants.map((participant) => {
          const username = participant.profile?.username ?? 'Usuario'
          return (
            <li key={participant.user_id}>
              <button
                type="button"
                className="admin-sheet-person"
                onClick={() => openSheet(participant)}
              >
                <span className="avatar avatar-sm" aria-hidden="true">
                  {initials(username)}
                </span>
                <span className="admin-sheet-person-name">{username}</span>
                <span className="admin-sheet-person-action">Ficha</span>
              </button>
            </li>
          )
        })}
      </ul>

      {active && (
        <Modal
          eyebrow="Ficha de jugador"
          title={active.profile?.username ?? 'Usuario'}
          onClose={closeSheet}
        >
          {loading ? (
            <p className="hint">Cargando ficha…</p>
          ) : error ? (
            <p className="hint">{error}</p>
          ) : sheet ? (
            <PlayerSheetCard
              sheet={sheet}
              username={active.profile?.username ?? ''}
              code={active.profile?.code ?? ''}
              showPrivacyNote={false}
            />
          ) : (
            <p className="hint">Esta ficha todavía está en blanco.</p>
          )}
        </Modal>
      )}
    </section>
  )
}
