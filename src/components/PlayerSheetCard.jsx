import { initials } from '../lib/format'
import {
  normalizePlayerSheet,
  playerSheetProgress,
} from '../lib/playerSheet'

function TagList({ values, empty = 'Sin completar' }) {
  if (!values?.length) return <span className="sheet-empty-inline">{empty}</span>

  return (
    <ul className="sheet-tags">
      {values.map((value) => (
        <li key={value} className="sheet-tag">
          {value}
        </li>
      ))}
    </ul>
  )
}

function Note({ value, tone = '', empty = 'Sin completar' }) {
  if (!value) return <span className="sheet-empty-inline">{empty}</span>
  return <p className={`sheet-note${tone ? ` ${tone}` : ''}`}>{value}</p>
}

/**
 * Tarjeta coleccionable de la ficha. Se usa como vista previa del dueño y
 * como lectura para el Ángel asignado. No muestra correo ni datos de cuenta.
 */
export default function PlayerSheetCard({
  sheet,
  username = '',
  code = '',
  showPrivacyNote = true,
}) {
  const clean = normalizePlayerSheet(sheet)
  const progress = playerSheetProgress(clean)
  const hasData = progress.filled > 0

  return (
    <article className={`sheet-card${hasData ? ' is-filled' : ''}`}>
      <header className="sheet-card-head">
        <span className="avatar avatar-lg" aria-hidden="true">
          {initials(username || 'Jugador')}
        </span>
        <div className="sheet-card-identity">
          <p className="sheet-card-kicker">Ficha de jugador</p>
          <h3>{username || 'Jugador'}</h3>
          <div className="sheet-card-meta">
            {code && (
              <span>
                Código <code>{code}</code>
              </span>
            )}
            <span>
              {progress.filled}/{progress.total} datos
            </span>
          </div>
        </div>
        {clean.preferred_angel_vibe && (
          <span className="badge badge-gold sheet-vibe">{clean.preferred_angel_vibe}</span>
        )}
      </header>

      <div
        className="sheet-card-progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
        aria-label={`Ficha completada al ${progress.percent}%`}
      >
        <div className="sheet-progress-track" aria-hidden="true">
          <span style={{ width: `${progress.percent}%` }} />
        </div>
        <span className="sheet-progress-label">{progress.percent}%</span>
      </div>

      {!hasData ? (
        <div className="sheet-empty-state">
          <span className="sheet-empty-art" aria-hidden="true">
            🎴
          </span>
          <p>
            Esta ficha todavía está en blanco. Cuando haya datos, aquí aparecerán los gustos,
            cuidados y pistas.
          </p>
        </div>
      ) : (
        <div className="sheet-card-body">
          <section className="sheet-section">
            <h4>
              <span aria-hidden="true">🍫</span> Antojos y combustible
            </h4>
            <TagList values={clean.snacks} empty="Sin snacks elegidos" />
            <TagList values={clean.drinks} empty="Sin bebidas elegidas" />
            {clean.specific_craving && (
              <Note value={clean.specific_craving} tone="sheet-note-quote" />
            )}
          </section>

          <section className="sheet-section">
            <h4>
              <span aria-hidden="true">✨</span> Estilo, detalles y buena vibra
            </h4>
            <TagList values={clean.smile_triggers} empty="Sin detalles elegidos" />
            <TagList values={clean.aesthetic} empty="Sin estilos elegidos" />
            {clean.hidden_gem && <Note value={clean.hidden_gem} tone="sheet-note-quote" />}
          </section>

          <section className="sheet-section">
            <h4>
              <span aria-hidden="true">🎁</span> Regalos que le gustaría recibir
            </h4>
            <TagList values={clean.suggested_gifts} empty="Sin sugerencias de regalo" />
          </section>

          <section className="sheet-section sheet-section-care">
            <h4>
              <span aria-hidden="true">⚠️</span> Zona de cuidado
            </h4>
            <TagList values={clean.avoid_list} empty="Sin alertas elegidas" />
            {clean.red_alert ? (
              <p className="sheet-red-alert">
                <strong>Alerta roja:</strong> {clean.red_alert}
              </p>
            ) : (
              <span className="sheet-empty-inline">Sin alerta roja</span>
            )}
          </section>

          <section className="sheet-section sheet-section-clue">
            <h4>
              <span aria-hidden="true">🎲</span> Pista de mortal
            </h4>
            <Note
              value={clean.fun_clue}
              tone="sheet-note-clue"
              empty="Todavía no dejó una pista."
            />
          </section>
        </div>
      )}

      {showPrivacyNote && (
        <p className="sheet-privacy-note">
          <span aria-hidden="true">🔒</span> Solo se comparte con la persona que te tenga como
          Ángel en una partida.
        </p>
      )}
    </article>
  )
}
