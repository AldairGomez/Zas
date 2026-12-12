const ICONS = {
  error: '!',
  success: '✓',
  info: 'i',
  warning: '!',
}

export default function Alert({ variant = 'error', children, onClose }) {
  if (!children) return null

  return (
    <div
      className={`alert alert-${variant}`}
      role={variant === 'error' ? 'alert' : 'status'}
    >
      <span className="alert-icon" aria-hidden="true">
        {ICONS[variant] ?? ICONS.info}
      </span>
      <div className="alert-body">{children}</div>
      {onClose && (
        <button type="button" className="alert-close" onClick={onClose} aria-label="Cerrar aviso">
          ×
        </button>
      )}
    </div>
  )
}
