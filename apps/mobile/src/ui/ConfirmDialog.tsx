import { AlertTriangle } from 'lucide-react';
import { useEffect } from 'react';

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  changes: readonly string[];
  confirmLabel: string;
  cancelLabel?: string;
  confirmDisabled?: boolean;
  confirmTestId?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmDialog({
  open,
  title,
  changes,
  confirmLabel,
  cancelLabel = 'Cancel',
  confirmDisabled = false,
  confirmTestId = 'confirm-dialog-confirm',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      data-testid="confirm-dialog"
      onClick={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div className="sheet-panel">
        <div className="row-wrap" style={{ color: 'var(--danger)' }}>
          <AlertTriangle size={24} strokeWidth={1.75} aria-hidden="true" />
          <h2 id="confirm-dialog-title" style={{ color: 'var(--danger)' }}>{title}</h2>
        </div>
        <p className="muted">Review what will happen permanently:</p>
        <ul className="stack-sm" style={{ margin: 0, paddingLeft: '1.25rem' }}>
          {changes.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn--secondary" onClick={onCancel} data-testid="confirm-dialog-cancel">
            {cancelLabel}
          </button>
          <button
            type="button"
            className="btn btn--danger"
            disabled={confirmDisabled}
            onClick={onConfirm}
            data-testid={confirmTestId}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
