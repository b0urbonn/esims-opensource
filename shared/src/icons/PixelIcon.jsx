import { forwardRef, useEffect, useId, useMemo, useRef } from 'react';
import { PIXEL_ICONS } from './pixelData';
import { animateSvg, renderIconInner } from './pixelEngine';
import { PixelAudio } from './pixelAudio';
import { usePixelIcons } from './pixelContext';

const INTERACTIVE_SELECTOR = 'button, a, [role="button"], [role="menuitem"], [role="tab"], summary, label';

function mergeRefs(localRef, forwardedRef) {
  return (node) => {
    localRef.current = node;
    if (typeof forwardedRef === 'function') {
      forwardedRef(node);
    } else if (forwardedRef) {
      forwardedRef.current = node;
    }
  };
}

export const PixelIcon = forwardRef(function PixelIcon(
  {
    name,
    variant,
    size,
    color,
    className = '',
    style: inlineStyle,
    animate = true,
    sound = true,
    'aria-hidden': ariaHidden = true,
    ...rest
  },
  forwardedRef
) {
  const { style: contextStyle, soundEnabled } = usePixelIcons();
  const activeStyle = variant || contextStyle || 'tonal';
  const icon = PIXEL_ICONS[name];
  const rawId = useId();
  const idPrefix = useMemo(() => `px${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`, [rawId]);
  const svgRef = useRef(null);

  const isSpinning = typeof className === 'string' && className.includes('animate-spin');

  const innerHtml = useMemo(
    () => (icon ? renderIconInner(icon, activeStyle, idPrefix) : ''),
    [icon, activeStyle, idPrefix]
  );

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !icon || (!animate && !sound)) return undefined;

    const host = svg.closest(INTERACTIVE_SELECTOR) || svg;

    const onPointerEnter = (event) => {
      if (!animate || isSpinning) return;
      if (event.pointerType && event.pointerType !== 'mouse') return;
      animateSvg(svg, icon);
    };

    const onClick = () => {
      if (animate && !isSpinning) {
        animateSvg(svg, icon);
      }
      if (sound && soundEnabled && icon.sound) {
        PixelAudio.play(icon.sound, svg);
      }
    };

    host.addEventListener('pointerenter', onPointerEnter);
    host.addEventListener('click', onClick);

    return () => {
      host.removeEventListener('pointerenter', onPointerEnter);
      host.removeEventListener('click', onClick);
    };
  }, [icon, animate, sound, soundEnabled, isSpinning]);

  if (!icon) return null;

  const sizeStyle = size
    ? { width: typeof size === 'number' ? `${size}px` : size, height: typeof size === 'number' ? `${size}px` : size }
    : undefined;

  const mergedStyle =
    sizeStyle || color || inlineStyle
      ? {
          ...sizeStyle,
          ...(color ? { color } : undefined),
          ...inlineStyle,
        }
      : undefined;

  const styleClass =
    activeStyle === 'tonal'
      ? 'px-icon px-tonal'
      : activeStyle === 'glass'
        ? 'px-icon px-glass'
        : `px-icon px-${activeStyle}`;

  return (
    <svg
      ref={mergeRefs(svgRef, forwardedRef)}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden={ariaHidden}
      data-px-icon={icon.id}
      data-px-style={activeStyle}
      className={className ? `${styleClass} ${className}` : styleClass}
      style={mergedStyle}
      {...rest}
      dangerouslySetInnerHTML={{ __html: innerHtml }}
    />
  );
});
