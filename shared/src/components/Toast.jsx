import { createContext, useContext, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, CheckCircle2, AlertTriangle, Info, XCircle } from '../icons';

const ToastContext = createContext();

const ICONS = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

const TONE_STYLES = {
  success: { bg: 'var(--brand-tint)', color: 'var(--brand)' },
  error: { bg: 'var(--danger-tint)', color: 'var(--danger)' },
  warning: { bg: 'var(--amber-tint)', color: 'var(--amber)' },
  info: { bg: 'var(--tint-soft)', color: 'var(--ink)' },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = 'info', duration = 4000) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    if (duration > 0) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    }
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      {typeof document !== 'undefined' && createPortal(
        <div
          className="pointer-events-none fixed left-4 right-4 top-4 z-[200] flex max-w-sm flex-col gap-2.5 sm:left-auto"
          aria-live="polite"
        >
          {toasts.map((toast) => {
            const Icon = ICONS[toast.type] || Info;
            const tone = TONE_STYLES[toast.type] || TONE_STYLES.info;
            return (
              <div
                key={toast.id}
                role={toast.type === 'error' ? 'alert' : 'status'}
                className="modal-surface pointer-events-auto flex items-center gap-3 rounded-[14px] p-3 animate-slide-in"
              >
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                  style={{ backgroundColor: tone.bg, color: tone.color }}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <p className="flex-1 text-[13px] font-medium leading-snug">{toast.message}</p>
                <button
                  type="button"
                  onClick={() => removeToast(toast.id)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[var(--tint-soft)] cursor-pointer"
                  style={{ color: 'var(--muted)' }}
                  aria-label="Dismiss notification"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>,
        document.body
      )}
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
