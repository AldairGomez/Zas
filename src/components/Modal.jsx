import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'

/**
 * Diálogo sencillo y accesible. Bloquea el fondo mientras está abierto,
 * cierra con Escape o con un clic fuera y devuelve el foco al cerrarse.
 */
export default function Modal({ title, eyebrow = '', children, footer, onClose }) {
  const titleId = useId()
  const closeRef = useRef(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow

    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()

    function handleKeyDown(event) {
      if (event.key === 'Escape') onCloseRef.current?.()
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      if (previousFocus instanceof HTMLElement) previousFocus.focus()
    }
  }, [])

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current?.()
      }}
    >
      <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <button
          ref={closeRef}
          type="button"
          className="modal-close"
          aria-label="Cerrar"
          onClick={() => onCloseRef.current?.()}
        >
          ×
        </button>

        <header className="modal-head">
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h2 id={titleId}>{title}</h2>
        </header>

        <div className="modal-body">{children}</div>

        {footer && <footer className="modal-actions">{footer}</footer>}
      </div>
    </div>,
    document.body
  )
}
