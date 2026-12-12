import { useEffect, useMemo, useState } from 'react'
import Alert from './Alert'
import { adminSetPairs } from '../lib/api'
import { translateError } from '../lib/errors'
import { initials } from '../lib/format'

/**
 * Emparejamiento manual para administradores.
 * Solo se muestra si el evento aún no se ha sorteado; la función SQL
 * admin_set_pairs vuelve a comprobarlo en el servidor.
 */
export default function AdminPairing({ event, participants, onSaved }) {
  const [pairs, setPairs] = useState({})
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)

  const participantIds = participants.map((participant) => participant.user_id).join(',')

  useEffect(() => {
    setPairs({})
    setError('')
    setConfirming(false)
    setSaving(false)
  }, [event?.id, event?.drawn_at, participantIds])

  const chosenGiftees = useMemo(
    () => new Set(Object.values(pairs).filter(Boolean)),
    [pairs]
  )

  const missing = participants.some((participant) => !pairs[participant.user_id])
  const duplicated = chosenGiftees.size !== Object.values(pairs).filter(Boolean).length
  const selfPair = participants.some(
    (participant) => pairs[participant.user_id] === participant.user_id
  )
  const ready = participants.length >= 2 && !missing && !duplicated && !selfPair

  function updatePair(angelId, gifteeId) {
    setPairs((current) => ({ ...current, [angelId]: gifteeId }))
    setConfirming(false)
    setError('')
  }

  function handleSuggest() {
    const suggested = {}
    participants.forEach((participant, index) => {
      suggested[participant.user_id] =
        participants[(index + 1) % participants.length].user_id
    })
    setPairs(suggested)
    setConfirming(false)
    setError('')
  }

  function handleClear() {
    setPairs({})
    setConfirming(false)
    setError('')
  }

  async function handleSave() {
    setSaving(true)
    setError('')

    try {
      const payload = participants.map((participant) => ({
        angel_id: participant.user_id,
        giftee_id: pairs[participant.user_id],
      }))
      const total = await adminSetPairs(event.id, payload)
      setConfirming(false)
      onSaved?.(total)
    } catch (requestError) {
      setError(translateError(requestError, 'No pudimos guardar el emparejamiento.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="card admin-pairing">
      <div className="section-head">
        <h2>Emparejamiento manual</h2>
        <span className="badge badge-outline">Solo administración</span>
      </div>

      <p className="hint">
        Elige quién regala a quién. Al guardar se cierra el sorteo y las parejas ya no se podrán
        modificar. El resto de participantes seguirá viendo únicamente su propia asignación.
      </p>

      {participants.length < 2 ? (
        <p className="hint">
          Necesitas al menos 2 participantes para poder emparejar.
        </p>
      ) : (
        <>
          <ul className="pairing-list">
            {participants.map((participant) => {
              const username = participant.profile?.username ?? 'Usuario'
              const selected = pairs[participant.user_id] ?? ''
              const usedByOthers = new Set(chosenGiftees)
              usedByOthers.delete(selected)

              return (
                <li key={participant.user_id} className="pairing-row">
                  <span className="avatar" aria-hidden="true">
                    {initials(username)}
                  </span>
                  <span className="pairing-name">{username}</span>
                  <span className="pairing-arrow" aria-hidden="true">
                    →
                  </span>
                  <label className="pairing-select">
                    <span className="sr-only">Regala a</span>
                    <select
                      value={selected}
                      onChange={(changeEvent) =>
                        updatePair(participant.user_id, changeEvent.target.value)
                      }
                    >
                      <option value="">Elegir persona…</option>
                      {participants
                        .filter((option) => option.user_id !== participant.user_id)
                        .map((option) => (
                          <option
                            key={option.user_id}
                            value={option.user_id}
                            disabled={usedByOthers.has(option.user_id)}
                          >
                            {option.profile?.username ?? 'Usuario'}
                          </option>
                        ))}
                    </select>
                  </label>
                </li>
              )
            })}
          </ul>

          {error && (
            <Alert variant="error" onClose={() => setError('')}>
              {error}
            </Alert>
          )}

          {confirming ? (
            <div className="confirm-box">
              <p>
                Se guardarán {participants.length} parejas y el sorteo quedará cerrado. Después
                nadie podrá cambiarlas. ¿Continuar?
              </p>
              <div className="confirm-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleSave}
                  disabled={saving}
                >
                  {saving ? 'Guardando…' : 'Sí, cerrar sorteo'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setConfirming(false)}
                  disabled={saving}
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <div className="pairing-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setConfirming(true)}
                disabled={!ready}
              >
                Guardar emparejamiento
              </button>
              <button type="button" className="btn btn-ghost" onClick={handleSuggest}>
                Sugerir reparto
              </button>
              <button type="button" className="btn btn-ghost" onClick={handleClear}>
                Limpiar
              </button>
            </div>
          )}

          {!ready && (missing || duplicated || selfPair) && (
            <p className="hint">
              {selfPair
                ? 'Nadie puede regalarse a sí mismo.'
                : duplicated
                  ? 'Cada persona solo puede recibir un regalo.'
                  : 'Asigna una persona a cada participante.'}
            </p>
          )}
        </>
      )}
    </section>
  )
}
