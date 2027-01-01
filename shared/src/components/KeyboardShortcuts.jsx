import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Keyboard, X } from '../icons';

const shortcuts = [
  { keys: ['Ctrl', 'K'], desc: 'Open search', action: 'search' },
  { keys: ['Ctrl', 'Z'], desc: 'Undo last change', action: 'undo' },
  { keys: ['Ctrl', 'Shift', 'Z'], desc: 'Redo last change', action: 'redo' },
  { keys: ['?'], desc: 'Show keyboard shortcuts', action: 'help' },
  { keys: ['G', 'D'], desc: 'Go to Dashboard', action: 'nav', path: '/dashboard' },
  { keys: ['G', 'A'], desc: 'Go to Academic Years', action: 'nav', path: '/academic-years' },
  { keys: ['G', 'C'], desc: 'Go to Courses', action: 'nav', path: '/courses' },
  { keys: ['G', 'S'], desc: 'Go to Students', action: 'nav', path: '/students' },
  { keys: ['G', 'R'], desc: 'Go to Grading', action: 'nav', path: '/grading' },
  { keys: ['G', 'G'], desc: 'Go to Student Grades', action: 'nav', path: '/student-grades' },
  { keys: ['G', 'E'], desc: 'Go to Class Record', action: 'nav', path: '/class-record' },
  { keys: ['G', 'M'], desc: 'Go to My Schedule', action: 'nav', path: '/my-schedule' },
  { keys: ['G', 'I'], desc: 'Go to Import/Export', action: 'nav', path: '/import-export' },
  { keys: ['G', 'L'], desc: 'Go to Activity Log', action: 'nav', path: '/activity-log' },
];

export default function KeyboardShortcuts() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const [pendingG, setPendingG] = useState(false);

  useEffect(() => {
    let gTimer = null;

    const handler = (e) => {
      // Don't trigger in inputs/textareas
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable) return;

      if (e.key === '?' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setOpen(o => !o);
        return;
      }

      if (e.key === 'Escape' && open) {
        setOpen(false);
        return;
      }

      // G-prefixed navigation shortcuts
      if (e.key.toLowerCase() === 'g' && !e.ctrlKey && !e.metaKey && !pendingG) {
        setPendingG(true);
        gTimer = setTimeout(() => setPendingG(false), 800);
        return;
      }

      if (pendingG) {
        setPendingG(false);
        clearTimeout(gTimer);
        const second = e.key.toLowerCase();
        const shortcut = shortcuts.find(s => s.action === 'nav' && s.keys[1]?.toLowerCase() === second);
        if (shortcut) {
          e.preventDefault();
          navigate(shortcut.path);
          setOpen(false);
        }
      }
    };

    window.addEventListener('keydown', handler);
    return () => {
      window.removeEventListener('keydown', handler);
      clearTimeout(gTimer);
    };
  }, [pendingG, open, navigate]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[115] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
    >
      <div
        className="modal-backdrop fixed inset-0 animate-backdrop-in"
        onClick={() => setOpen(false)}
      />
      <div
        className="modal-surface relative z-10 w-full max-w-lg overflow-hidden rounded-[20px] animate-scale-in"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid var(--line)' }}>
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-[12px]" style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}>
              <Keyboard className="w-4 h-4" />
            </span>
            <div>
              <p className="eyebrow" style={{ color: 'var(--brand)' }}>Quick Navigation</p>
              <h3 className="text-[17px] font-bold tracking-[-0.02em]" style={{ color: 'var(--ink)' }}>Keyboard Shortcuts</h3>
            </div>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="btn-icon-sm h-8 w-8 min-h-8 min-w-8 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-4 max-h-[60vh] overflow-y-auto space-y-5">
          <div>
            <p className="eyebrow mb-2">General</p>
            <div className="space-y-1.5">
              {shortcuts.filter(s => s.action !== 'nav').map(s => (
                <ShortcutRow key={s.desc} keys={s.keys} desc={s.desc} />
              ))}
            </div>
          </div>
          <div>
            <p className="eyebrow mb-2">Navigation (press G then a letter)</p>
            <div className="space-y-1.5">
              {shortcuts.filter(s => s.action === 'nav').map(s => (
                <ShortcutRow key={s.desc} keys={s.keys} desc={s.desc} />
              ))}
            </div>
          </div>
        </div>

        <div className="px-6 py-3 text-xs text-center" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--muted)', borderTop: '1px solid var(--line)' }}>
          Press <kbd className="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold" style={{ backgroundColor: 'var(--surface)', color: 'var(--ink)' }}>?</kbd> anytime to toggle this guide
        </div>
      </div>
    </div>,
    document.body
  );
}

function ShortcutRow({ keys, desc }) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-sm font-medium" style={{ color: 'var(--ink)' }}>{desc}</span>
      <div className="flex items-center gap-1">
        {keys.map((k, i) => (
          <span key={i}>
            {i > 0 && <span className="mx-1 text-[11px]" style={{ color: 'var(--muted)' }}>then</span>}
            <kbd
              className="px-2 py-1 text-xs font-mono font-bold rounded-[8px] min-w-[28px] text-center inline-block"
              style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)', boxShadow: '0 1px 0 var(--line)' }}
            >
              {k}
            </kbd>
          </span>
        ))}
      </div>
    </div>
  );
}

