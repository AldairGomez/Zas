import { useEffect, useState } from 'react'
import Alert from './Alert'
import { searchProfiles } from '../lib/api'
import { translateError } from '../lib/errors'
import { initials } from '../lib/format'

export default function AddParticipantForm({ existingIds = [], onAdd }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [addingId, setAddingId] = useState(null)

  const existing = new Set(existingIds)

  useEffect(() => {
    const term = query.trim()

    if (term.length < 2) {
      setResults([])
      setHasSearched(false)
      setSearchError('')
      setSearching(false)
      return undefined
    }

    let active = true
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
      setSearchError(translateError(error, 'No pudimos agregar al participante.'))
    } finally {
      setAddingId(null)
    }
  }

  return (
    <div className="add-participant">
      <label className="field">
        <span className="field-label">Añadir participante</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Busca por username o email…"
          autoComplete="off"
        />
        <span className="field-hint">Escribe al menos 2 caracteres.</span>
      </label>

      {searching && <p className="hint">Buscando jugadores…</p>}

      {searchError && (
        <Alert variant="error" onClose={() => setSearchError('')}>
          {searchError}
        </Alert>
      )}

      {!searching && hasSearched && results.length === 0 && !searchError && (
        <p className="hint">No encontramos usuarios con esa búsqueda. Comprueba el username.</p>
      )}

      {results.length > 0 && (
        <ul className="search-results">
          {results.map((profile) => {
            const alreadyIn = existing.has(profile.id)
            const adding = addingId === profile.id

            return (
              <li key={profile.id} className="search-result">
                <span className="avatar avatar-sm" aria-hidden="true">
                  {initials(profile.username)}
                </span>
                <span className="search-result-info">
                  <strong>{profile.username}</strong>
                  {alreadyIn && <span className="badge badge-muted">Ya participa</span>}
                </span>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handleAdd(profile)}
                  disabled={alreadyIn || addingId !== null}
                >
                  {adding ? 'Añadiendo…' : alreadyIn ? 'Añadido' : 'Agregar'}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
