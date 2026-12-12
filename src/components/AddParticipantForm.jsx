import { useEffect, useState } from 'react'
import Alert from './Alert'
import { searchProfiles } from '../lib/api'
import { translateError } from '../lib/errors'
import { initials } from '../lib/format'

const CODE_LENGTH = 8

export default function AddParticipantForm({
  existingIds = [],
  invitedIds = [],
  onAdd,
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [addingId, setAddingId] = useState(null)

  const existing = new Set(existingIds)
  const invited = new Set(invitedIds)

  useEffect(() => {
    const term = query.trim()

    if (term.length !== CODE_LENGTH) {
      setResults([])
      setHasSearched(false)
      setSearchError('')
      setSearching(false)
      return undefined
    }

    let active = true
    setResults([])
    setHasSearched(false)
    setSearching(true)

    const timer = setTimeout(() => {
      searchProfiles(term)
        .then((found) => {
          if (!active) return
          setResults(found)
          setHasSearched(true)
          setSearchError('')
        })
        .catch((error) => {
          if (!active) return
          setResults([])
          setSearchError(translateError(error, 'No pudimos buscar usuarios.'))
        })
        .finally(() => {
          if (active) setSearching(false)
        })
    }, 350)

    return () => {
      active = false
      clearTimeout(timer)
      setSearching(false)
    }
  }, [query])

  async function handleAdd(profile) {
    setAddingId(profile.id)
    setSearchError('')

    try {
      await onAdd(profile)
      setQuery('')
      setResults([])
      setHasSearched(false)
    } catch (error) {
      setSearchError(translateError(error, 'No pudimos enviar la invitación.'))
    } finally {
      setAddingId(null)
    }
  }

  return (
    <div className="add-participant">
      <label className="field">
        <span className="field-label">Invitar participante</span>
        <input
          type="search"
          value={query}
          onChange={(event) =>
            setQuery(event.target.value.toUpperCase().replace(/\s+/g, ''))
          }
          placeholder="Código de 8 caracteres…"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={CODE_LENGTH}
        />
        <span className="field-hint">
          Pide su código público (lo encontrarás en su cuenta) y escríbelo completo.
        </span>
      </label>

      {searching && <p className="hint">Buscando jugador…</p>}

      {searchError && (
        <Alert variant="error" onClose={() => setSearchError('')}>
          {searchError}
        </Alert>
      )}

      {!searching && hasSearched && results.length === 0 && !searchError && (
        <p className="hint">
          No encontramos a nadie con ese código. Comprueba que esté bien escrito.
        </p>
      )}

      {results.length > 0 && (
        <ul className="search-results">
          {results.map((profile) => {
            const alreadyIn = existing.has(profile.id)
            const alreadyInvited = invited.has(profile.id)
            const adding = addingId === profile.id

            return (
              <li key={profile.id} className="search-result">
                <span className="avatar avatar-sm" aria-hidden="true">
                  {initials(profile.username)}
                </span>
                <span className="search-result-info">
                  <strong>{profile.username}</strong>
                  <span className="search-result-code">Código {profile.code}</span>
                  {alreadyIn && <span className="badge badge-muted">Ya participa</span>}
                  {!alreadyIn && alreadyInvited && (
                    <span className="badge badge-gold">Invitación enviada</span>
                  )}
                </span>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handleAdd(profile)}
                  disabled={alreadyIn || alreadyInvited || addingId !== null}
                >
                  {adding
                    ? 'Invitando…'
                    : alreadyIn
                      ? 'Añadido'
                      : alreadyInvited
                        ? 'Invitado'
                        : 'Invitar'}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
