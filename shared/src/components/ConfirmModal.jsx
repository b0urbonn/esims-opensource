import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Info } from '../icons';

export default function ConfirmModal({
  open,
  title = 'Confirm Action',
  message = 'Are you sure?',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') onCancel?.();
    };
    document.addEventListener('keydown', handleKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onCancel]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
    >
      <div
        className="modal-backdrop fixed inset-0 animate-backdrop-in"
        onClick={onCancel}
      />

      <div
        className="modal-surface relative z-10 w-full max-w-[390px] rounded-[20px] p-6 text-center animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
          style={{
            backgroundColor: danger ? 'var(--danger-tint)' : 'var(--brand-tint)',
            color: danger ? 'var(--danger)' : 'var(--brand)',
          }}
        >
          {danger ? <AlertTriangle className="h-5 w-5" /> : <Info className="h-5 w-5" />}
        </div>

        <h3 className="mt-4 text-[18px] font-bold tracking-tight" style={{ color: 'var(--ink)' }}>
          {title}
        </h3>
        <p className="mt-1.5 text-[13px] leading-relaxed" style={{ color: 'var(--muted)' }}>
          {message}
        </p>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button type="button" onClick={onCancel} className="btn-secondary flex-1 cursor-pointer">
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`flex-1 cursor-pointer ${danger ? 'btn-danger' : 'btn-primary'}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
