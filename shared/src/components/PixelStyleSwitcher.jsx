import { useEffect, useRef, useState } from 'react';
import { Check, Palette, PixelIcon, PixelAudio, STYLE_OPTIONS, Volume2, VolumeX, usePixelIcons } from '../icons';

export default function PixelStyleSwitcher() {
  const { style, setStyle, soundEnabled, toggleSound } = usePixelIcons();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onMouseDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const currentOption = STYLE_OPTIONS.find((opt) => opt.id === style) || STYLE_OPTIONS[0];

  return (
    <div className="flex items-center gap-1" ref={containerRef}>
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors"
          style={{
            backgroundColor: open ? 'var(--brand-tint)' : 'var(--surface)',
            color: open ? 'var(--brand-ink)' : 'var(--ink)',
            boxShadow: 'var(--shadow-card)',
          }}
          title={`Pixelicons style: ${currentOption.label}`}
          aria-label={`Change icon style (currently ${currentOption.label})`}
          aria-expanded={open}
          aria-haspopup="menu"
        >
          <Palette className="h-4 w-4" style={{ color: 'var(--brand)' }} />
          <span className="hidden xl:inline">{currentOption.label}</span>
        </button>

        {open && (
          <div
            role="menu"
            aria-label="Pixelicons style"
            className="modal-surface animate-dropdown-in absolute right-0 z-50 mt-2 w-[min(16rem,calc(100vw-2rem))] origin-top-right rounded-[16px] p-1.5"
          >
            <div className="flex items-center justify-between px-2.5 py-1.5">
              <span className="eyebrow">Pixelicons Style</span>
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
              >
                5 styles
              </span>
            </div>

            <div className="mt-0.5 space-y-0.5">
              {STYLE_OPTIONS.map((option) => {
                const active = option.id === style;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    onClick={(event) => {
                      setStyle(option.id);
                      PixelAudio.play('ui', event.currentTarget, { force: true });
                      setOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-[12px] px-2.5 py-2 text-left transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--brand-tint)' : 'transparent',
                      color: active ? 'var(--brand-ink)' : 'var(--ink)',
                    }}
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]"
                      style={{
                        backgroundColor: active ? 'var(--surface)' : 'var(--tint-soft)',
                        color: active ? 'var(--brand)' : 'var(--muted)',
                      }}
                    >
                      <PixelIcon name="sparkles" variant={option.id} className="h-4 w-4" sound={false} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold leading-tight">{option.label}</p>
                      <p className="truncate text-[11px]" style={{ color: 'var(--muted)' }}>
                        {option.description}
                      </p>
                    </div>
                    {active && <Check className="h-4 w-4 shrink-0" style={{ color: 'var(--brand)' }} sound={false} />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={(event) => toggleSound(event.currentTarget)}
        aria-pressed={soundEnabled}
        className="flex h-10 w-10 items-center justify-center rounded-full transition-colors"
        style={{
          backgroundColor: soundEnabled ? 'var(--brand-tint)' : 'var(--surface)',
          color: soundEnabled ? 'var(--brand-ink)' : 'var(--muted)',
          boxShadow: 'var(--shadow-card)',
        }}
        title={soundEnabled ? 'Pixelicons spatial sound on (click to mute)' : 'Pixelicons spatial sound muted (click to enable)'}
        aria-label={soundEnabled ? 'Mute icon sound effects' : 'Enable icon sound effects'}
      >
        {soundEnabled ? (
          <Volume2 className="h-4 w-4" sound={false} />
        ) : (
          <VolumeX className="h-4 w-4" sound={false} />
        )}
      </button>
    </div>
  );
}
