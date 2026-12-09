import { AlertTriangle } from 'lucide-react';

export function AlertBanner({
  severity = 'alert',
  title,
  message,
  actionLabel,
  onAction,
  dismissLabel,
  onDismiss,
}) {
  const variantClass =
    severity === 'warn' ? 'alert-banner--warn' : 'alert-banner--alert';

  return (
    <section
      className={`alert-banner ${variantClass}`}
      role="alert"
      aria-live="polite"
    >
      <div className="alert-banner-lead">
        <AlertTriangle
          size={16}
          strokeWidth={2}
          className="alert-banner-icon"
          aria-hidden="true"
        />
        <div>
          <h2 className="alert-banner-title">{title}</h2>
          <p className="alert-banner-message">{message}</p>
        </div>
      </div>

      {(onAction || onDismiss) && (
        <div className="alert-banner-actions">
          {onAction && actionLabel && (
            <button
              type="button"
              className="alert-action-btn"
              onClick={onAction}
            >
              {actionLabel}
            </button>
          )}
          {onDismiss && dismissLabel && (
            <button
              type="button"
              className="alert-action-btn"
              onClick={onDismiss}
            >
              {dismissLabel}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
