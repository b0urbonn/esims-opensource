import { useCallback, useEffect, useMemo, useState } from 'react';
import { PIXEL_STYLES } from './pixelEngine';
import { PixelAudio } from './pixelAudio';
import { PixelIconContext, STYLE_STORAGE_KEY } from './pixelContext';

function readInitialStyle(fallback = 'tonal') {
  try {
    const saved = localStorage.getItem(STYLE_STORAGE_KEY);
    if (saved && PIXEL_STYLES.includes(saved)) return saved;
  } catch {
    // Storage may be unavailable in private browsing contexts.
  }
  return PIXEL_STYLES.includes(fallback) ? fallback : 'tonal';
}

export function PixelIconProvider({ children, defaultStyle = 'tonal' }) {
  const [style, setStyleState] = useState(() => readInitialStyle(defaultStyle));
  const [soundEnabled, setSoundEnabledState] = useState(() => PixelAudio.enabled);

  useEffect(() => {
    const onSoundEvent = (event) => {
      setSoundEnabledState(Boolean(event.detail));
    };
    document.addEventListener('px-sound', onSoundEvent);
    return () => document.removeEventListener('px-sound', onSoundEvent);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.pixelStyle = style;
  }, [style]);

  const setStyle = useCallback((next) => {
    if (!PIXEL_STYLES.includes(next)) return;
    setStyleState(next);
    try {
      localStorage.setItem(STYLE_STORAGE_KEY, next);
    } catch {
      // Ignore storage failures.
    }
  }, []);

  const setSoundEnabled = useCallback((next) => {
    const value = Boolean(next);
    setSoundEnabledState(value);
    PixelAudio.setEnabled(value);
  }, []);

  const toggleSound = useCallback((anchorEl) => {
    const next = !PixelAudio.enabled;
    setSoundEnabledState(next);
    PixelAudio.setEnabled(next);
    if (next) {
      PixelAudio.play('glassMelody', anchorEl, { force: true });
    }
  }, []);

  const value = useMemo(
    () => ({
      style,
      setStyle,
      soundEnabled,
      setSoundEnabled,
      toggleSound,
      styles: PIXEL_STYLES,
    }),
    [style, setStyle, soundEnabled, setSoundEnabled, toggleSound]
  );

  return <PixelIconContext.Provider value={value}>{children}</PixelIconContext.Provider>;
}
