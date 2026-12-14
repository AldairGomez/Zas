import { useEffect, useMemo, useState } from 'react'
import {
  PLAYER_SHEET_GIFT_LIMIT,
  PLAYER_SHEET_GIFT_TEXT_LIMIT,
  PLAYER_SHEET_MAX,
  PLAYER_SHEET_OPTIONS,
  PLAYER_SHEET_TEXT_LIMITS,
  normalizePlayerSheet,
  playerSheetProgress,
  sanitizePlayerSheet,
} from '../lib/playerSheet'
import PlayerSheetCard from './PlayerSheetCard'

const BLOCKS = [
  {
    id: 'cravings',
    emoji: '🍫',
    title: 'Antojos y combustible',
    lead: 'Lo que siempre alegra tu día.',
    chips: [
      {
        name: 'snacks',
        legend: 'Snacks',
        options: PLAYER_SHEET_OPTIONS.snacks,
        limit: PLAYER_SHEET_MAX.snacks,
      },
      {
        name: 'drinks',
        legend: 'Para beber',
        options: PLAYER_SHEET_OPTIONS.drinks,
        limit: PLAYER_SHEET_MAX.drinks,
      },
    ],
    texts: [
      {
        name: 'specific_craving',
        label: '¿Un antojo puntual que casi siempre acierta?',
        placeholder: 'Ej. Un alfajor, papas con ají, un dulce ácido...',
      },
    ],
  },
  {
    id: 'vibe',
    emoji: '✨',
    title: 'Estilo, detalles y buena vibra',
    lead: 'Pequeños gestos que te alegran el día.',
    chips: [
      {
        name: 'smile_triggers',
        legend: 'Lo que te saca una sonrisa',
        options: PLAYER_SHEET_OPTIONS.smile_triggers,
        limit: PLAYER_SHEET_MAX.smile_triggers,
      },
      {
        name: 'aesthetic',
        legend: 'Tu estilo',
        options: PLAYER_SHEET_OPTIONS.aesthetic,
        limit: PLAYER_SHEET_MAX.aesthetic,
      },
    ],
    texts: [
      {
        name: 'hidden_gem',
        label: '¿Algo que te gusta mucho y no suele aparecer en encuestas típicas?',
        placeholder: 'Ej. Velas aromáticas, calcetines con diseños, puzzles, leer...',
      },
    ],
  },
  {
    id: 'gifts',
    emoji: '🎁',
    title: 'Regalos que te gustaría recibir',
    lead: 'Hasta 3 ideas concretas para que tu Ángel acierte.',
    tone: 'sheet-block-gifts',
    gifts: true,
  },
  {
    id: 'care',
    emoji: '⚠️',
    title: 'Zona de cuidado y alertas rojas',
    lead: 'Para que tu regalo te haga ilusión y no te pille en fuera de juego.',
    tone: 'sheet-block-care',
    chips: [
      {
        name: 'avoid_list',
        legend: 'Prefiero evitar',
        options: PLAYER_SHEET_OPTIONS.avoid_list,
        limit: PLAYER_SHEET_MAX.avoid_list,
        tone: 'chip-group-danger',
      },
    ],
    texts: [
      {
        name: 'red_alert',
        label: 'Alerta roja ⚠️ (Alergias, límites o lo que de plano NO va contigo)',
        placeholder: 'Ej. Alergia al maní, no me gustan las bromas que asustan, nada con coco...',
        tone: 'sheet-text-alert',
      },
    ],
  },
  {
    id: 'clue',
    emoji: '🎲',
    title: 'El toque del juego ("Pista de mortal")',
    lead: 'Un guiño para ayudar a tu Ángel a acertar.',
    tone: 'sheet-block-clue',
    texts: [
      {
        name: 'fun_clue',
        label: 'Un dato curioso, manía o pista divertida sobre ti',
        placeholder: 'Ej. Siempre tengo 5 pestañas abiertas de lo mismo...',
      },
    ],
    vibe: true,
  },
]

const GIFT_PLACEHOLDERS = [
  'Ej. Un libro de misterio',
  'Ej. Una taza bonita',
  'Ej. Algo de papelería',
]

function ChipGroup({ legend, options, limit, values, onChange, tone = '' }) {
  const maxed = values.length >= limit

  function toggle(option) {
    if (values.includes(option)) {
      onChange(values.filter((value) => value !== option))
    } else if (!maxed) {
      onChange([...values, option])
    }
  }

  return (
    <fieldset className={`chip-group${tone ? ` ${tone}` : ''}`}>
      <legend className="sr-only">{legend}</legend>
      <div className="chip-group-head" aria-hidden="true">
        <span className="field-label">{legend}</span>
        <span className={`chip-count${maxed ? ' is-max' : ''}`}>
          {values.length}/{limit}
        </span>
      </div>
      <div className="chip-row">
        {options.map((option) => {
          const selected = values.includes(option)
          const locked = !selected && maxed

          return (
            <button
              key={option}
              type="button"
              className={`chip${selected ? ' is-selected' : ''}${locked ? ' is-locked' : ''}`}
              aria-pressed={selected}
              aria-disabled={locked || undefined}
              title={locked ? `Límite de ${limit} alcanzado` : undefined}
              onClick={() => toggle(option)}
            >
              {selected && (
                <span className="chip-check" aria-hidden="true">
                  ✓
                </span>
              )}
              {option}
            </button>
          )
        })}
      </div>
      {maxed && (
        <p className="chip-hint">
          Llegaste al máximo de {limit}. Toca uno seleccionado para cambiarlo.
        </p>
      )}
    </fieldset>
  )
}

function VibePicker({ value, onChange }) {
  return (
    <fieldset className="chip-group vibe-group">
      <legend className="sr-only">¿Cómo te gustaría que fuera tu Ángel?</legend>
      <div className="chip-group-head" aria-hidden="true">
        <span className="field-label">¿Cómo te gustaría que fuera tu Ángel?</span>
      </div>
      <div className="vibe-row" role="radiogroup" aria-label="Estilo de Ángel preferido">
        {PLAYER_SHEET_OPTIONS.preferred_angel_vibe.map((option) => {
          const selected = value === option
          return (
            <label
              key={option}
              className={`vibe-pill${selected ? ' is-selected' : ''}`}
            >
              <input
                type="radio"
                name="preferred_angel_vibe"
                value={option}
                checked={selected}
                onChange={() => onChange(option)}
              />
              <span>{option}</span>
            </label>
          )
        })}
      </div>
      {value && (
        <button
          type="button"
          className="vibe-clear"
          onClick={() => onChange(null)}
        >
          Quitar elección
        </button>
      )}
    </fieldset>
  )
}

function GiftFields({ values, onChange }) {
  const gifts = Array.from(
    { length: PLAYER_SHEET_GIFT_LIMIT },
    (_, index) => values[index] ?? ''
  )
  const filled = gifts.filter((gift) => gift.trim()).length

  function updateGift(index, value) {
    const next = [...gifts]
    next[index] = value
    onChange(next)
  }

  return (
    <fieldset className="chip-group gift-group">
      <legend className="sr-only">Regalos que te gustaría recibir</legend>
      <div className="chip-group-head" aria-hidden="true">
        <span className="field-label">Hasta 3 ideas de regalo</span>
        <span className={`chip-count${filled >= PLAYER_SHEET_GIFT_LIMIT ? ' is-max' : ''}`}>
          {filled}/{PLAYER_SHEET_GIFT_LIMIT}
        </span>
      </div>
      <div className="gift-fields">
        {gifts.map((gift, index) => {
          const atMax = gift.length >= PLAYER_SHEET_GIFT_TEXT_LIMIT
          return (
            <label key={index} className="field sheet-text-field gift-field">
              <span className="field-label">
                <span className="gift-index" aria-hidden="true">
                  {index + 1}
                </span>
                Regalo {index + 1}
                {index > 0 && <span className="gift-optional">opcional</span>}
              </span>
              <span className="sheet-input-wrap">
                <input
                  type="text"
                  name={`suggested_gifts_${index}`}
                  value={gift}
                  maxLength={PLAYER_SHEET_GIFT_TEXT_LIMIT}
                  placeholder={GIFT_PLACEHOLDERS[index]}
                  onChange={(event) =>
                    updateGift(index, event.target.value.slice(0, PLAYER_SHEET_GIFT_TEXT_LIMIT))
                  }
                />
                <span className={`char-counter${atMax ? ' is-max' : ''}`}>
                  {gift.length}/{PLAYER_SHEET_GIFT_TEXT_LIMIT}
                </span>
              </span>
            </label>
          )
        })}
      </div>
      <p className="chip-hint">
        Son sugerencias para orientar a tu Ángel; puede elegir algo con el mismo espíritu.
      </p>
    </fieldset>
  )
}

function TextField({ name, label, placeholder, value, onChange, tone = '' }) {
  const max = PLAYER_SHEET_TEXT_LIMITS[name]
  const atMax = value.length >= max

  return (
    <label className={`field sheet-text-field${tone ? ` ${tone}` : ''}`}>
      <span className="field-label">{label}</span>
      <span className="sheet-input-wrap">
        <input
          type="text"
          name={name}
          value={value}
          maxLength={max}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value.slice(0, max))}
        />
        <span className={`char-counter${atMax ? ' is-max' : ''}`}>
          {value.length}/{max}
        </span>
      </span>
    </label>
  )
}

export default function PlayerSheetForm({
  initialSheet,
  username = '',
  code = '',
  onSave,
  saving = false,
  saveLabel = 'Guardar mi ficha',
}) {
  const initialClean = useMemo(() => normalizePlayerSheet(initialSheet), [initialSheet])
  const [draft, setDraft] = useState(initialClean)
  const [error, setError] = useState('')

  useEffect(() => {
    setDraft(initialClean)
  }, [initialClean])

  const preview = useMemo(() => sanitizePlayerSheet(draft), [draft])
  const progress = playerSheetProgress(draft)
  const dirty = useMemo(
    () => JSON.stringify(sanitizePlayerSheet(draft)) !== JSON.stringify(initialClean),
    [draft, initialClean]
  )

  function updateField(name, value) {
    setDraft((current) => ({ ...current, [name]: value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (saving) return
    setError('')
    try {
      await onSave(sanitizePlayerSheet(draft))
      setError('')
    } catch (saveError) {
      setError(
        saveError?.message ||
          'No pudimos guardar tu ficha. Revisa tu conexión e inténtalo de nuevo.'
      )
    }
  }

  function handleDiscard() {
    setDraft(initialClean)
    setError('')
  }

  return (
    <form className="sheet-form" onSubmit={handleSubmit} noValidate>
      <div className="sheet-form-main">
        <div className="sheet-progress-card card">
          <div className="sheet-progress-head">
            <div>
              <p className="eyebrow">Tu progreso</p>
              <strong>
                Ficha completada al {progress.percent}% ({progress.filled}/{progress.total})
              </strong>
            </div>
            <span className={`badge ${progress.complete ? 'badge-success' : 'badge-gold'}`}>
              {progress.complete ? 'Completa' : 'En progreso'}
            </span>
          </div>
          <div
            className="sheet-progress-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress.percent}
            aria-label="Progreso de la ficha"
          >
            <span style={{ width: `${progress.percent}%` }} />
          </div>
        </div>

        {BLOCKS.map((block) => (
          <section
            key={block.id}
            className={`card sheet-block${block.tone ? ` ${block.tone}` : ''}`}
          >
            <header className="sheet-block-head">
              <span className="sheet-block-emoji" aria-hidden="true">
                {block.emoji}
              </span>
              <div>
                <h2>{block.title}</h2>
                <p className="sheet-block-lead">{block.lead}</p>
              </div>
            </header>

            {block.chips?.map((chip) => (
              <ChipGroup
                key={chip.name}
                legend={chip.legend}
                options={chip.options}
                limit={chip.limit}
                tone={chip.tone}
                values={draft[chip.name]}
                onChange={(next) => updateField(chip.name, next)}
              />
            ))}

            {block.texts?.map((text) => (
              <TextField
                key={text.name}
                name={text.name}
                label={text.label}
                placeholder={text.placeholder}
                tone={text.tone}
                value={draft[text.name]}
                onChange={(next) => updateField(text.name, next)}
              />
            ))}

            {block.gifts && (
              <GiftFields
                values={draft.suggested_gifts}
                onChange={(next) => updateField('suggested_gifts', next)}
              />
            )}

            {block.vibe && (
              <VibePicker
                value={draft.preferred_angel_vibe}
                onChange={(next) => updateField('preferred_angel_vibe', next)}
              />
            )}
          </section>
        ))}

        <div className="sheet-form-actions sheet-form-actions-mobile">
          <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
            {saving ? 'Guardando…' : saveLabel}
          </button>
          {dirty && (
            <button
              type="button"
              className="btn btn-ghost btn-block"
              onClick={handleDiscard}
              disabled={saving}
            >
              Descartar cambios
            </button>
          )}
        </div>
      </div>

      <aside className="sheet-form-side">
        <div className="sheet-preview-heading">
          <p className="eyebrow">Vista previa</p>
          <h2>Así te verá tu Ángel</h2>
          <p className="hint">
            Solo la persona que te toque como Ángel podrá ver esta tarjeta en una partida.
          </p>
        </div>

        <PlayerSheetCard sheet={preview} username={username} code={code} />

        {error && (
          <p className="sheet-form-error" role="alert">
            {error}
          </p>
        )}

        <div className="sheet-form-actions">
          <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
            {saving ? 'Guardando…' : saveLabel}
          </button>
          {dirty && (
            <button
              type="button"
              className="btn btn-ghost btn-block"
              onClick={handleDiscard}
              disabled={saving}
            >
              Descartar cambios
            </button>
          )}
        </div>
      </aside>
    </form>
  )
}
