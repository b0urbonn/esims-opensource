import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from '../icons';

const sizeClasses = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '3xl': 'max-w-3xl',
    '4xl': 'max-w-4xl',
    full: 'max-w-[95vw]',
};

export default function Modal({
    open,
    onClose,
    title,
    children,
    size = 'md',
    showCloseButton = true,
    closeOnOverlay = true,
    closeOnEscape = true,
    footer,
    icon: Icon,
}) {
    const modalRef = useRef(null);
    const previousFocusRef = useRef(null);
    const onCloseRef = useRef(onClose);
    const titleId = useId();

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    // Keep keyboard focus inside the dialog and return it to the trigger on close.
    useEffect(() => {
        if (!open) return;

        previousFocusRef.current = document.activeElement;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && closeOnEscape) {
                e.preventDefault();
                onCloseRef.current();
                return;
            }

            if (e.key !== 'Tab' || !modalRef.current) return;

            const focusable = modalRef.current.querySelectorAll(
                'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
            );
            if (focusable.length === 0) {
                e.preventDefault();
                return;
            }

            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            if (previousFocusRef.current instanceof HTMLElement && document.contains(previousFocusRef.current)) {
                previousFocusRef.current.focus();
            }
        };
    }, [open, closeOnEscape]);

    // Lock body scroll when open
    useEffect(() => {
        if (open) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
        return () => { document.body.style.overflow = ''; };
    }, [open]);

    // Focus the first useful control when the dialog opens.
    useEffect(() => {
        if (open && modalRef.current) {
            const firstFocusable = modalRef.current.querySelector(
                'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
            );
            (firstFocusable || modalRef.current).focus();
        }
    }, [open]);

    if (!open) return null;

    return createPortal((
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
        >
            {/* Full-Viewport Backdrop */}
            <div
                className="modal-backdrop fixed inset-0 animate-backdrop-in"
                onClick={closeOnOverlay ? onClose : undefined}
            />

            {/* Modal Panel */}
            <div
                ref={modalRef}
                tabIndex={-1}
                className={`modal-surface relative z-10 flex max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] min-h-0 w-full flex-col rounded-[18px] sm:rounded-[20px] outline-none animate-scale-in ${sizeClasses[size] || sizeClasses.md}`}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                {(title || showCloseButton) && (
                    <div
                        className="flex shrink-0 items-center justify-between px-4 py-3.5 sm:px-5 sm:py-4"
                        style={{ borderBottom: '1px solid var(--line)' }}
                    >
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                            {Icon && (
                                <div
                                    className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-[10px]"
                                    style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand)' }}
                                >
                                    <Icon className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                                </div>
                            )}
                            {title && (
                                <h2 id={titleId} className="truncate text-[15px] sm:text-[17px] font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
                                    {title}
                                </h2>
                            )}
                        </div>
                        {showCloseButton && (
                            <button
                                onClick={onClose}
                                className="flex h-8 w-8 -mr-1 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[var(--tint-soft)] cursor-pointer"
                                style={{ color: 'var(--muted)' }}
                                aria-label="Close"
                                title="Close dialog"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        )}
                    </div>
                )}

                {/* Body - scrollable */}
                <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4">
                    {children}
                </div>

                {/* Footer */}
                {footer && (
                    <div
                        className="shrink-0 rounded-b-[18px] sm:rounded-b-[20px] px-4 py-3 sm:px-5 sm:py-3.5"
                        style={{ borderTop: '1px solid var(--line)', backgroundColor: 'var(--tint-soft)' }}
                    >
                        {footer}
                    </div>
                )}
            </div>
        </div>
    ), document.body);
}

