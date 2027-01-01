import { createContext, useContext } from 'react';
import { PIXEL_STYLES } from './pixelEngine';

export const STYLE_STORAGE_KEY = 'esims_pixelicon_style';

export const STYLE_OPTIONS = [
  { id: 'tonal', label: 'Tonal', description: 'Vibrant two-tone fill' },
  { id: 'duotone', label: 'Duotone', description: 'Soft fill + crisp stroke' },
  { id: 'solid', label: 'Solid', description: 'Bold filled silhouettes' },
  { id: 'outline', label: 'Outline', description: 'Clean 1.5px strokes' },
  { id: 'glass', label: 'Glass', description: 'Optical frosted depth' },
];

export const PixelIconContext = createContext({
  style: 'tonal',
  setStyle: () => {},
  soundEnabled: true,
  setSoundEnabled: () => {},
  toggleSound: () => {},
  styles: PIXEL_STYLES,
});

export function usePixelIcons() {
  return useContext(PixelIconContext);
}
