import { useEffect, useRef, useState } from 'react';

/**
 * Blur + fade + rise viewport reveal (550ms cubic-bezier(.22,1,.36,1), staggered 70ms).
 * Respects prefers-reduced-motion automatically.
 */
export function Reveal({ children, delay = 0, className = '', style, as = 'div', immediate = false }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(immediate);

  useEffect(() => {
    if (immediate) return undefined;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      const raf = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(raf);
    }

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const rect = node.getBoundingClientRect();
    const alreadyNearViewport = rect.top < (window.innerHeight || 900) + 120;

    if (prefersReduced || alreadyNearViewport) {
      const raf = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(raf);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting || entry.intersectionRatio > 0)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0, rootMargin: '120px 0px 120px 0px' }
    );
    observer.observe(node);

    // Failsafe: never allow tall dynamic tables or late-mounted blocks to stay hidden
    const failsafe = setTimeout(() => {
      setVisible(true);
      observer.disconnect();
    }, 450 + Math.min(delay, 300));

    return () => {
      clearTimeout(failsafe);
      observer.disconnect();
    };
  }, [immediate, delay]);

  const Tag = as;
  const mergedStyle = delay ? { ...style, transitionDelay: `${delay}ms` } : style;
  return (
    <Tag
      ref={ref}
      className={`reveal ${visible ? 'in' : ''} ${className}`.trim()}
      style={mergedStyle}
    >
      {children}
    </Tag>
  );
}

/**
 * Segmented Progress Bar (8–10 pill segments, h-1, gap 3px).
 * Replaces plain continuous bars as eSIMS's signature progress motif.
 */
export function SegmentedProgress({
  value = 0,
  segments = 10,
  tone = 'brand',
  onSolid = false,
  className = '',
  label,
}) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  const filledCount = Math.round((clamped / 100) * segments);

  const filledStyle = onSolid
    ? { backgroundColor: '#ffffff' }
    : tone === 'amber'
      ? { backgroundColor: 'var(--amber)' }
      : tone === 'danger'
        ? { backgroundColor: 'var(--danger)' }
        : { backgroundColor: 'var(--brand)' };

  const trackStyle = onSolid
    ? { backgroundColor: 'rgba(255, 255, 255, 0.24)' }
    : { backgroundColor: 'var(--tint)' };

  return (
    <div
      className={`flex items-center gap-[3px] ${className}`.trim()}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label || `Progress: ${Math.round(clamped)}%`}
    >
      {Array.from({ length: segments }).map((_, index) => {
        const isFilled = index < filledCount;
        return (
          <span
            key={index}
            className="h-1 flex-1 rounded-full transition-colors duration-300"
            style={isFilled ? filledStyle : trackStyle}
          />
        );
      })}
    </div>
  );
}

/**
 * Designed Empty State — 56px tint circle + tight 17px title + 14px muted guidance + ONE CTA.
 * Supports optional ghost skeleton grid backdrop for list/table empty states.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action = null,
  ghostGrid = false,
  className = '',
}) {
  return (
    <div className={`relative overflow-hidden rounded-[20px] px-6 py-12 text-center ${className}`.trim()}>
      {ghostGrid && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 grid grid-cols-3 gap-3 p-4 opacity-35 [mask-image:radial-gradient(ellipse_at_center,transparent_22%,black_90%)]"
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="rounded-[16px] p-3" style={{ backgroundColor: 'var(--tint-soft)' }}>
              <div className="h-3 w-1/2 rounded-full" style={{ backgroundColor: 'var(--tint)' }} />
              <div className="mt-2 h-2 w-4/5 rounded-full" style={{ backgroundColor: 'var(--tint)' }} />
              <div className="mt-3 flex gap-1">
                <div className="h-1 flex-1 rounded-full" style={{ backgroundColor: 'var(--tint)' }} />
                <div className="h-1 flex-1 rounded-full" style={{ backgroundColor: 'var(--tint)' }} />
                <div className="h-1 flex-1 rounded-full" style={{ backgroundColor: 'var(--tint)' }} />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="relative z-10 flex flex-col items-center">
        {Icon && (
          <div
            className="mb-4 flex h-14 w-14 items-center justify-center rounded-full"
            style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand)' }}
          >
            <Icon className="h-6 w-6" />
          </div>
        )}
        <h3 className="text-[17px] font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
          {title}
        </h3>
        {description && (
          <p className="mt-1.5 max-w-sm text-[14px] leading-relaxed" style={{ color: 'var(--muted)' }}>
            {description}
          </p>
        )}
        {action && <div className="mt-5">{action}</div>}
      </div>
    </div>
  );
}

/**
 * Overlapping Avatar Stack + "+N" social proof chip (28px circles with crisp ring).
 */
export function AvatarStack({ names = [], totalCount, max = 4, onSolid = false }) {
  const shown = names.slice(0, max);
  const total = typeof totalCount === 'number' ? totalCount : names.length;
  const remaining = Math.max(0, total - shown.length);

  if (shown.length === 0 && remaining === 0) return null;

  const palette = onSolid
    ? ['bg-[#15803D] text-white', 'bg-[#0F5132] text-emerald-50', 'bg-[#166534] text-white', 'bg-[#0B3B22] text-emerald-100']
    : ['bg-[#DFF5E6] text-[#076E34]', 'bg-[#E9EDE9] text-[#101613]', 'bg-[#FEF4DF] text-[#9A5B08]', 'bg-[#DFF5E6] text-[#076E34]'];

  return (
    <div className="flex items-center">
      <div className="flex -space-x-2">
        {shown.map((name, idx) => {
          const initials = String(name || 'S')
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part[0]?.toUpperCase() || '')
            .join('');
          return (
            <span
              key={`${name}-${idx}`}
              title={name}
              className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold ring-2 ${
                onSolid ? 'ring-[#0C4A2B]' : 'ring-[var(--surface)]'
              } ${palette[idx % palette.length]}`}
            >
              {initials || 'S'}
            </span>
          );
        })}
        {remaining > 0 && (
          <span
            className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-[10px] font-mono-num font-semibold ring-2 ${
              onSolid
                ? 'bg-[#082919] text-emerald-100 ring-[#0C4A2B]'
                : 'bg-[var(--tint)] text-[var(--ink)] ring-[var(--surface)]'
            }`}
          >
            +{remaining}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Smooth 600ms numeric count-up for hero & stat numbers (respects reduced motion).
 */
export function CountUp({ value, suffix = '', decimals = 0, className = '' }) {
  const numericTarget = Number(value) || 0;
  const [display, setDisplay] = useState(numericTarget);

  useEffect(() => {
    const prefersReduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || numericTarget === 0) {
      const raf = requestAnimationFrame(() => setDisplay(numericTarget));
      return () => cancelAnimationFrame(raf);
    }

    let frameId;
    const duration = 600;
    const start = performance.now();

    const tick = (now) => {
      const elapsed = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      setDisplay(numericTarget * eased);
      if (elapsed < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        setDisplay(numericTarget);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [numericTarget]);

  const formatted = decimals > 0 ? display.toFixed(decimals) : Math.round(display).toLocaleString();
  return <span className={`font-mono-num ${className}`.trim()}>{formatted}{suffix}</span>;
}

/**
 * Designed Skeleton Loader — tint bars radius 8, soft pulse 1.4s, reserved heights for zero CLS.
 */
export function WorkspaceSkeleton({ rows = 3 }) {
  return (
    <div className="workspace-page" aria-busy="true" aria-label="Loading workspace data">
      <div className="space-y-3">
        <div className="skeleton-bar h-3 w-32" />
        <div className="skeleton-bar h-10 w-72 max-w-full" />
        <div className="skeleton-bar h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-3 rounded-[20px] p-2 sm:grid-cols-3" style={{ backgroundColor: 'var(--tint-soft)' }}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-[16px] p-5" style={{ backgroundColor: 'var(--surface)' }}>
            <div className="skeleton-bar h-3 w-24" />
            <div className="skeleton-bar mt-3 h-8 w-20" />
            <div className="skeleton-bar mt-3 h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="workspace-panel space-y-3">
            <div className="skeleton-bar h-4 w-40" />
            <div className="skeleton-bar h-32 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
