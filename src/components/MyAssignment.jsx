import { formatAmount } from '../lib/format'

export default function MyAssignment({ assignment, drawn, isParticipant, event }) {
  if (!isParticipant) return null

  const giftee = assignment?.giftee

  return (
    <section className={`assignment-card${giftee ? ' is-revealed' : ''}`} aria-live="polite">
      <div className="assignment-sparkle" aria-hidden="true">
        ✦
      </div>
      <p className="eyebrow">Tu amigo invisible</p>

      {giftee ? (
        <>
          <p className="assignment-name">{giftee.username}</p>
          {giftee.code && (
            <p className="assignment-code">
              Código público: <code>{giftee.code}</code>
            </p>
          )}
          <p className="assignment-note">
            Te toca regalar a <strong>{giftee.username}</strong> en «{event.name}». Presupuesto
            orientativo: {formatAmount(event.suggested_amount, event.currency)}.
          </p>
          <p className="secret-note">
            Solo tú puedes ver tu asignación; administración puede consultar las parejas para
            gestionar el evento.
          </p>
        </>
      ) : drawn ? (
        <p className="assignment-pending">
          No encontramos tu asignación en este evento. Si crees que es un error, habla con quien lo
          organiza.
        </p>
      ) : (
        <p className="assignment-pending">
          El sorteo aún no se ha realizado. Cuando el organizador lo haga, aquí aparecerá la persona
          a la que te toca regalar. 🎁
        </p>
      )}
    </section>
  )
}
