import { useEffect, useRef } from 'react';

const SEGMENTS = 14;
const ITERATIONS = 14;

const BARCODE_BARS = [
  2, 1, 1, 3, 1, 2, 1, 1, 2, 2, 1, 3, 1, 1, 2, 1,
  3, 1, 1, 2, 1, 2, 3, 1, 1, 2, 1, 1, 3, 2, 1, 2,
];

/**
 * Interactive hanging Access Card (@glint-ui/badge-strap Verlet rope physics).
 * Clean white PVC access card hanging from a matte dark woven lanyard + silver clasp,
 * with bottom black barcode strip. Grab, drag, fling, or nudge with arrow keys.
 */
export function BadgeStrap({
  brand = 'eSIMS',
  passLabel = 'ACCESS CARD',
  name = 'Faculty Member',
  badgeId = 'ES-000042',
  roleLabel = 'Faculty',
  metricLeftLabel = 'STUDENTS',
  metricLeftValue = '0',
  metricRightLabel = 'ACTIVE',
  metricRightValue = '0 days',
  domain = 'esims.app',
  verified = true,
  children,
  strapColor = '#1c1d20',
  ropeLength = 78,
  badgeWidth = 248,
  gravity = 1,
  className = '',
}) {
  const rootRef = useRef(null);
  const canvasRef = useRef(null);
  const badgeRef = useRef(null);
  const cfg = useRef({ strapColor, gravity });

  useEffect(() => {
    cfg.current = { strapColor, gravity };
  }, [strapColor, gravity]);

  const badgeHeight = Math.round(badgeWidth * 1.44);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const badge = badgeRef.current;
    if (!root || !canvas || !badge) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const seg = ropeLength / SEGMENTS;
    let w = root.clientWidth || 300;
    let h = root.clientHeight || 480;
    const anchor = () => ({ x: w / 2, y: -10 });

    const a0 = anchor();
    const phi = reduced ? 0 : 0.32;
    const sx = Math.sin(phi);
    const sy = Math.cos(phi);
    const pts = Array.from({ length: SEGMENTS + 1 }, (_, i) => {
      const x = a0.x + sx * seg * i;
      const y = a0.y + sy * seg * i;
      return { x, y, px: x, py: y };
    });
    const clip = pts[SEGMENTS];
    const tx = clip.x + sx * badgeHeight;
    const ty = clip.y + sy * badgeHeight;
    const tail = { x: tx, y: ty, px: tx, py: ty };

    let grab = null;
    let raf = 0;
    let visible = true;
    let last = performance.now();
    let acc = 0;

    const dist = (a, b, len, wa, wb) => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const diff = (d - len) / d / (wa + wb);
      a.x += dx * diff * wa;
      a.y += dy * diff * wa;
      b.x -= dx * diff * wb;
      b.y -= dy * diff * wb;
    };

    const step = (dt) => {
      const g = 2200 * cfg.current.gravity * dt * dt;
      for (const p of [...pts, tail]) {
        const vx = (p.x - p.px) * 0.985;
        const vy = (p.y - p.py) * 0.985;
        p.px = p.x;
        p.py = p.y;
        p.x += vx;
        p.y += vy + g;
      }
      const a = anchor();
      for (let k = 0; k < ITERATIONS; k++) {
        pts[0].x = a.x;
        pts[0].y = a.y;
        for (let i = 0; i < SEGMENTS; i++) {
          dist(pts[i], pts[i + 1], seg, i === 0 ? 0 : 1, i + 1 === SEGMENTS ? 0.35 : 1);
        }
        dist(clip, tail, badgeHeight, 1, 1);
        if (grab) {
          const f = grab.f;
          const cx = grab.x - (clip.x + (tail.x - clip.x) * f);
          const cy = grab.y - (clip.y + (tail.y - clip.y) * f);
          const s = (1 - f) * (1 - f) + f * f;
          clip.x += (cx * (1 - f)) / s;
          clip.y += (cy * (1 - f)) / s;
          tail.x += (cx * f) / s;
          tail.y += (cy * f) / s;
        }
      }
      pts[0].x = a.x;
      pts[0].y = a.y;
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const trace = () => {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < SEGMENTS; i++) {
          const mx = (pts[i].x + pts[i + 1].x) / 2;
          const my = (pts[i].y + pts[i + 1].y) / 2;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
        }
        ctx.lineTo(clip.x, clip.y);
      };

      // Wide matte dark woven ribbon lanyard (like a real nylon strap)
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'round';
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.22)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;
      trace();
      ctx.strokeStyle = cfg.current.strapColor;
      ctx.lineWidth = 26;
      ctx.stroke();
      ctx.restore();

      // Subtle nylon rib weave texture
      trace();
      ctx.strokeStyle = 'rgba(255,255,255,.07)';
      ctx.lineWidth = 22;
      ctx.setLineDash([1.5, 2.5]);
      ctx.stroke();

      // Clean subtle side sheen lines
      trace();
      ctx.strokeStyle = 'rgba(0,0,0,.35)';
      ctx.lineWidth = 14;
      ctx.setLineDash([]);
      ctx.stroke();

      trace();
      ctx.strokeStyle = 'rgba(255,255,255,.08)';
      ctx.lineWidth = 12;
      ctx.setLineDash([2, 3]);
      ctx.stroke();
      ctx.setLineDash([]);

      const ang = Math.atan2(tail.x - clip.x, tail.y - clip.y);
      const vx = clip.x - clip.px;
      const flip = Math.max(-32, Math.min(32, vx * 2.2));
      badge.style.transform = `translate3d(${clip.x - badgeWidth / 2}px, ${clip.y + 14}px, 0) rotate(${-ang}rad) rotateY(${flip}deg)`;
    };

    const frame = (now) => {
      acc += Math.min(0.05, (now - last) / 1000);
      last = now;
      const dt = 1 / 120;
      while (acc >= dt) {
        step(dt);
        acc -= dt;
      }
      draw();
      raf = visible ? requestAnimationFrame(frame) : 0;
    };

    const start = () => {
      if (raf || !visible) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const prevW = w;
      w = root.clientWidth || 300;
      h = root.clientHeight || 480;
      const dx = (w - prevW) / 2;
      if (Math.abs(dx) > 0.5) {
        for (const p of [...pts, tail]) {
          p.x += dx;
          p.px += dx;
        }
      }
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    };

    const local = (e) => {
      const r = root.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    const onDown = (e) => {
      badge.setPointerCapture(e.pointerId);
      const p = local(e);
      const ax = tail.x - clip.x;
      const ay = tail.y - clip.y;
      const denom = ax * ax + ay * ay || 1;
      const f = Math.max(0.05, Math.min(0.95, ((p.x - clip.x) * ax + (p.y - clip.y) * ay) / denom));
      grab = { f, ...p };
    };

    const onMove = (e) => {
      if (grab) Object.assign(grab, local(e));
    };

    const onUp = () => {
      grab = null;
    };

    const onKey = (e) => {
      const push = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
        Enter: [1, -0.4],
        ' ': [-1, -0.4],
      };
      const d = push[e.key];
      if (!d) return;
      e.preventDefault();
      for (const p of [tail, clip]) {
        p.px -= d[0] * 14;
        p.py -= d[1] * 14;
      }
    };

    const ro = new ResizeObserver(resize);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
    });
    ro.observe(root);
    io.observe(root);

    badge.addEventListener('pointerdown', onDown);
    badge.addEventListener('pointermove', onMove);
    badge.addEventListener('pointerup', onUp);
    badge.addEventListener('pointercancel', onUp);
    badge.addEventListener('keydown', onKey);

    resize();
    start();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      badge.removeEventListener('pointerdown', onDown);
      badge.removeEventListener('pointermove', onMove);
      badge.removeEventListener('pointerup', onUp);
      badge.removeEventListener('pointercancel', onUp);
      badge.removeEventListener('keydown', onKey);
    };
  }, [ropeLength, badgeWidth, badgeHeight]);

  return (
    <div
      ref={rootRef}
      className={`relative h-full w-full overflow-visible ${className}`.trim()}
      style={{ perspective: 900 }}
    >
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
      <button
        ref={badgeRef}
        type="button"
        aria-label={`${name} Access Card. Drag to swing, or press the arrow keys.`}
        className="absolute left-0 top-0 cursor-grab touch-none select-none rounded-[18px] text-left outline-none will-change-transform focus-visible:ring-2 focus-visible:ring-[var(--brand)] focus-visible:ring-offset-4 active:cursor-grabbing"
        style={{ width: badgeWidth, height: badgeHeight, transformOrigin: '50% -14px' }}
      >
        {/* Metallic Ribbon Clamp + Silver Oval Ring hooking into card punch slot */}
        <span aria-hidden className="pointer-events-none absolute -top-[22px] left-1/2 z-20 flex -translate-x-1/2 flex-col items-center">
          <span className="h-[16px] w-[32px] rounded-[5px] border border-zinc-400/70 bg-gradient-to-b from-zinc-400 via-zinc-500 to-zinc-700 shadow-sm" />
          <span className="-mt-1 h-[27px] w-[18px] rounded-full border-[3px] border-zinc-400 bg-transparent shadow-sm" />
        </span>

        {/* Crisp Minimalist White PVC Access Card */}
        <span
          className="relative flex size-full flex-col overflow-hidden rounded-[18px]"
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--line)',
            boxShadow: '0 24px 52px -18px rgba(10, 18, 14, 0.22), 0 6px 18px -6px rgba(10, 18, 14, 0.08)',
          }}
        >
          {children ?? (
            <>
              {/* Ultra-faint minimalist dot texture */}
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 opacity-[0.38]"
                style={{
                  backgroundImage:
                    'radial-gradient(color-mix(in srgb, var(--ink) 12%, transparent) 0.9px, transparent 0.9px)',
                  backgroundSize: '12px 12px',
                }}
              />

              {/* Centered Top Punch-Hole Slot */}
              <span
                aria-hidden
                className="relative z-10 mx-auto mt-3 block h-[9px] w-11 rounded-full"
                style={{
                  backgroundColor: 'var(--canvas)',
                  border: '1px solid var(--line)',
                  boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.08)',
                }}
              />

              {/* Brand Wordmark + Wide-Tracked ACCESS CARD Subtitle */}
              <span className="relative z-10 block px-5 pt-5">
                <span
                  className="block text-[26px] font-black leading-none tracking-[-0.04em]"
                  style={{ color: 'var(--ink)' }}
                >
                  {brand}
                </span>
                <span
                  className="mt-1.5 block font-mono text-[8.5px] font-medium uppercase tracking-[0.34em]"
                  style={{ color: 'var(--muted)' }}
                >
                  {passLabel}
                </span>
              </span>

              {/* Holder Name + Inline Verified Check */}
              <span className="relative z-10 mt-6 flex items-start gap-1.5 px-5">
                <span
                  className="line-clamp-2 break-words text-[15px] font-semibold leading-snug tracking-[-0.015em]"
                  style={{ color: 'var(--ink)' }}
                >
                  {name}
                </span>
                {verified && (
                  <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0" fill="none" aria-hidden="true">
                    <path
                      d="M10 1.5l2.1 1.4 2.5-.2.9 2.3 2.1 1.4-.5 2.5.9 2.3-1.8 1.8-.3 2.5-2.5.5-1.7 1.8-2.3-.9-2.3.9-1.7-1.8-2.5-.5-.3-2.5-1.8-1.8.9-2.3-.5-2.5 2.1-1.4.9-2.3 2.5.2L10 1.5z"
                      fill="#0AA64F"
                    />
                    <path
                      d="M7 10.2l2 2 4-4.2"
                      stroke="#ffffff"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </span>

              {/* Clean 2×2 Credential Spec Grid */}
              <span className="relative z-10 mt-5 grid grid-cols-2 gap-x-4 gap-y-3.5 px-5">
                <span className="min-w-0">
                  <span className="block font-mono text-[8px] font-medium uppercase tracking-[0.14em]" style={{ color: 'var(--muted)' }}>
                    Faculty ID
                  </span>
                  <span className="mt-0.5 block break-all font-mono text-[12px] font-bold leading-tight" style={{ color: 'var(--ink)' }}>
                    {badgeId}
                  </span>
                </span>

                <span className="min-w-0">
                  <span className="block font-mono text-[8px] font-medium uppercase tracking-[0.14em]" style={{ color: 'var(--muted)' }}>
                    Role
                  </span>
                  <span className="mt-0.5 block break-words text-[12px] font-bold leading-tight" style={{ color: 'var(--ink)' }}>
                    {roleLabel}
                  </span>
                </span>

                <span className="min-w-0">
                  <span className="block font-mono text-[8px] font-medium uppercase tracking-[0.14em]" style={{ color: 'var(--muted)' }}>
                    {metricLeftLabel}
                  </span>
                  <span className="mt-0.5 block font-mono text-[12px] font-bold leading-tight" style={{ color: 'var(--ink)' }}>
                    {metricLeftValue}
                  </span>
                </span>

                <span className="min-w-0">
                  <span className="block font-mono text-[8px] font-medium uppercase tracking-[0.14em]" style={{ color: 'var(--muted)' }}>
                    {metricRightLabel}
                  </span>
                  <span className="mt-0.5 block font-mono text-[12px] font-bold leading-tight" style={{ color: 'var(--ink)' }}>
                    {metricRightValue}
                  </span>
                </span>
              </span>

              {/* Solid Ink-Black Bottom Barcode Strip */}
              <span
                aria-hidden
                className="relative z-10 mt-auto flex items-center justify-between gap-3 bg-[#0AA64F] px-4 py-3 text-white"
              >
                <span className="flex h-6 items-stretch gap-[2px]">
                  {BARCODE_BARS.map((w, i) => (
                    <span
                      key={i}
                      className="h-full bg-white/95"
                      style={{ width: w }}
                    />
                  ))}
                </span>

                <span className="shrink-0 text-right leading-tight">
                  <span className="block text-[9.5px] font-semibold tracking-tight text-white">
                    {domain}
                  </span>
                  <span className="mt-0.5 block font-mono text-[7.5px] text-white/60">
                    {badgeId}
                  </span>
                </span>
              </span>
            </>
          )}
        </span>
      </button>
    </div>
  );
}

export default BadgeStrap;
