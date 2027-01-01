/* Pixelicons — quiet physical-modeling spatial foley (Web Audio API).
 * Every sound is synthesized on real-material acoustics (brass, glass, wood,
 * stone, plastic, paper, water, rubber) and spatially panned to the icon's
 * position on screen.
 * Source: https://pixelicons.vercel.app (MIT License)
 */

const STORAGE_KEY = 'px-sound';

let ctx = null;
let master = null;
let noiseBuf = null;
let lastPlayMs = 0;

function readInitialEnabled() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) !== 'off' : true;
  } catch {
    return true;
  }
}

let enabled = readInitialEnabled();

function ensure() {
  if (typeof window === 'undefined') return null;
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.65;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      master.connect(comp).connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  } catch {
    return null;
  }
}

function bus(pan, depth) {
  const g = ctx.createGain();
  g.gain.value = 1 - depth * 0.28;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 18500 - depth * 9500;
  g.connect(lp);
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-0.92, Math.min(0.92, pan));
    lp.connect(p).connect(master);
  } else {
    lp.connect(master);
  }
  return g;
}

function tone(out, { type = 'sine', f = 440, f2, t = 0, d = 0.2, g = 0.16, a = 0.003 }) {
  const now = ctx.currentTime + t;
  const o = ctx.createOscillator();
  const v = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, now);
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), now + d);
  v.gain.setValueAtTime(0.0001, now);
  v.gain.exponentialRampToValueAtTime(g, now + a);
  v.gain.exponentialRampToValueAtTime(0.0001, now + d);
  o.connect(v).connect(out);
  o.start(now);
  o.stop(now + d + 0.04);
}

function noise(out, { t = 0, d = 0.08, g = 0.18, type = 'bandpass', f = 1400, f2, q = 1.6, a = 0.003 }) {
  const now = ctx.currentTime + t;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const fl = ctx.createBiquadFilter();
  fl.type = type;
  fl.Q.value = q;
  fl.frequency.setValueAtTime(f, now);
  if (f2) fl.frequency.exponentialRampToValueAtTime(Math.max(40, f2), now + d);
  const v = ctx.createGain();
  v.gain.setValueAtTime(0.0001, now);
  v.gain.exponentialRampToValueAtTime(g, now + a);
  v.gain.exponentialRampToValueAtTime(0.0001, now + d);
  s.connect(fl).connect(v).connect(out);
  s.start(now, Math.random() * 0.4);
  s.stop(now + d + 0.04);
}

const SOUNDS = {
  heartbeat: (o) => {
    tone(o, { f: 96, f2: 46, d: 0.14, g: 0.45, a: 0.008 });
    noise(o, { d: 0.04, g: 0.08, type: 'lowpass', f: 320 });
    tone(o, { f: 84, f2: 42, t: 0.21, d: 0.17, g: 0.34, a: 0.008 });
  },
  bell: (o) => {
    tone(o, { f: 1175, d: 1.15, g: 0.15 });
    tone(o, { f: 2358, d: 0.65, g: 0.05 });
    tone(o, { f: 3136, d: 0.38, g: 0.028 });
    tone(o, { type: 'triangle', f: 587, d: 0.9, g: 0.04 });
    noise(o, { d: 0.014, g: 0.14, f: 4200, q: 3 });
    tone(o, { f: 1175, t: 0.26, d: 0.85, g: 0.07 });
  },
  shutter: (o) => {
    noise(o, { d: 0.022, g: 0.36, f: 2800, q: 2.2 });
    tone(o, { type: 'triangle', f: 920, f2: 340, d: 0.025, g: 0.12 });
    noise(o, { t: 0.075, d: 0.042, g: 0.28, f: 1700, q: 1.8 });
  },
  stone: (o) => {
    tone(o, { type: 'triangle', f: 240, f2: 110, d: 0.09, g: 0.28 });
    noise(o, { d: 0.032, g: 0.24, f: 950, q: 2.5 });
    tone(o, { f: 510, f2: 390, t: 0.01, d: 0.05, g: 0.08 });
  },
  launch: (o) => {
    tone(o, { f: 280, f2: 680, d: 0.11, g: 0.18 });
    noise(o, { t: 0.05, d: 0.55, g: 0.22, f: 420, f2: 2800, q: 1.1 });
  },
  woodTap: (o) => {
    tone(o, { type: 'triangle', f: 520, f2: 320, d: 0.055, g: 0.24 });
    tone(o, { f: 1080, f2: 860, d: 0.03, g: 0.09 });
    noise(o, { d: 0.018, g: 0.16, f: 2100, q: 3 });
  },
  bubble: (o) => {
    tone(o, { f: 340, f2: 960, d: 0.085, g: 0.18, a: 0.005 });
    tone(o, { f: 460, f2: 1180, t: 0.12, d: 0.075, g: 0.11, a: 0.005 });
  },
  patMetal: (o) => {
    noise(o, { d: 0.04, g: 0.2, f: 1100, q: 1.4 });
    tone(o, { f: 1960, d: 0.28, g: 0.06, t: 0.04 });
    tone(o, { f: 2940, d: 0.18, g: 0.03, t: 0.04 });
  },
  metal: (o) => {
    noise(o, { d: 0.02, g: 0.22, f: 4600, q: 4 });
    tone(o, { f: 2240, d: 0.32, g: 0.07 });
    tone(o, { f: 3480, d: 0.22, g: 0.038 });
    tone(o, { f: 2680, t: 0.14, d: 0.26, g: 0.045 });
  },
  metalCoin: (o) => {
    tone(o, { f: 2093, d: 0.45, g: 0.085 });
    tone(o, { f: 2637, t: 0.07, d: 0.52, g: 0.085 });
    tone(o, { f: 5274, t: 0.07, d: 0.22, g: 0.025 });
    noise(o, { d: 0.015, g: 0.15, f: 5200, q: 4 });
  },
  lidTap: (o) => {
    tone(o, { type: 'triangle', f: 380, f2: 240, d: 0.065, g: 0.22 });
    noise(o, { d: 0.028, g: 0.16, f: 1900, q: 2.2 });
    tone(o, { type: 'triangle', f: 290, f2: 180, t: 0.58, d: 0.08, g: 0.26 });
    noise(o, { t: 0.58, d: 0.036, g: 0.2, f: 1450, q: 2 });
  },
  popWood: (o) => {
    tone(o, { f: 260, f2: 590, d: 0.07, g: 0.16 });
    tone(o, { type: 'triangle', f: 480, f2: 320, t: 0.09, d: 0.06, g: 0.16 });
    noise(o, { t: 0.12, d: 0.28, g: 0.09, f: 850, f2: 400, q: 1 });
  },
  glass: (o) => {
    tone(o, { f: 1976, d: 0.65, g: 0.09 });
    tone(o, { f: 2960, t: 0.02, d: 0.48, g: 0.05 });
    tone(o, { f: 3951, t: 0.04, d: 0.35, g: 0.028 });
  },
  glassMelody: (o) => {
    [[1046, 0], [1319, 0.11], [1568, 0.22]].forEach(([f, t]) => {
      tone(o, { f, t, d: 0.5, g: 0.085 });
      tone(o, { f: f * 2, t, d: 0.24, g: 0.022 });
    });
  },
  cardboard: (o) => {
    noise(o, { d: 0.045, g: 0.26, f: 780, q: 1.5 });
    tone(o, { type: 'triangle', f: 195, f2: 115, d: 0.07, g: 0.22 });
    noise(o, { t: 0.34, d: 0.04, g: 0.16, f: 620, q: 1.4 });
  },
  plastic: (o) => {
    tone(o, { type: 'triangle', f: 860, f2: 420, d: 0.032, g: 0.17 });
    noise(o, { d: 0.016, g: 0.18, f: 3100, q: 3.2 });
  },
  plasticPop: (o) => {
    tone(o, { f: 320, f2: 780, d: 0.075, g: 0.16 });
    noise(o, { t: 0.03, d: 0.02, g: 0.15, f: 2900, q: 2.8 });
  },
  plasticGlass: (o) => {
    tone(o, { type: 'triangle', f: 780, f2: 460, d: 0.035, g: 0.14 });
    tone(o, { f: 2217, t: 0.04, d: 0.38, g: 0.065 });
  },
  metalGlass: (o) => {
    noise(o, { d: 0.016, g: 0.18, f: 3800, q: 3.5 });
    tone(o, { f: 1760, t: 0.03, d: 0.55, g: 0.08 });
    tone(o, { f: 3520, t: 0.05, d: 0.3, g: 0.03 });
  },
  tick: (o) => {
    noise(o, { d: 0.012, g: 0.28, f: 3600, q: 4 });
    tone(o, { f: 1680, d: 0.018, g: 0.08 });
    noise(o, { t: 0.22, d: 0.012, g: 0.22, f: 3100, q: 4 });
  },
  flick: (o) => {
    noise(o, { d: 0.085, g: 0.16, f: 1600, f2: 3200, q: 1.8 });
    tone(o, { f: 420, f2: 680, d: 0.06, g: 0.08 });
  },
  wheelRattle: (o) => {
    [0, 0.09, 0.18, 0.29].forEach((t, i) => {
      noise(o, { t, d: 0.024, g: 0.15 - i * 0.02, f: 1400 + i * 240, q: 2.5 });
      tone(o, { type: 'triangle', f: 260 + i * 30, f2: 180, t, d: 0.03, g: 0.09 });
    });
  },
  tap: (o) => {
    tone(o, { type: 'triangle', f: 640, f2: 360, d: 0.042, g: 0.18 });
    noise(o, { d: 0.018, g: 0.15, f: 2200, q: 2.5 });
  },
  tapClick: (o) => {
    tone(o, { type: 'triangle', f: 580, f2: 310, d: 0.04, g: 0.18 });
    noise(o, { t: 0.12, d: 0.018, g: 0.22, f: 3400, q: 3.5 });
  },
  dockClick: (o) => {
    tone(o, { f: 520, f2: 240, d: 0.07, g: 0.18 });
    noise(o, { t: 0.26, d: 0.022, g: 0.24, f: 2400, q: 3 });
    tone(o, { type: 'triangle', f: 320, f2: 190, t: 0.26, d: 0.055, g: 0.18 });
  },
  pop: (o) => {
    tone(o, { f: 290, f2: 720, d: 0.08, g: 0.2, a: 0.004 });
  },
  whooshPop: (o) => {
    noise(o, { d: 0.24, g: 0.16, f: 700, f2: 2600, q: 1.4 });
    tone(o, { f: 340, f2: 840, t: 0.03, d: 0.08, g: 0.13 });
  },
  confetti: (o) => {
    tone(o, { f: 240, f2: 680, d: 0.075, g: 0.22 });
    [0.05, 0.11, 0.17, 0.24].forEach((t, i) => {
      noise(o, { t, d: 0.022, g: 0.14, f: 2200 + i * 650, q: 3.5 });
    });
  },
  rubber: (o) => {
    tone(o, { f: 210, f2: 430, d: 0.14, g: 0.18, a: 0.01 });
    tone(o, { f: 390, f2: 260, t: 0.14, d: 0.16, g: 0.12 });
  },
  woodCrackle: (o) => {
    noise(o, { d: 0.45, g: 0.07, type: 'lowpass', f: 650 });
    [0.02, 0.12, 0.21, 0.34, 0.45].forEach((t) => {
      noise(o, { t, d: 0.014, g: 0.2, f: 1800 + Math.random() * 2400, q: 3 });
    });
  },
  patClick: (o) => {
    noise(o, { d: 0.03, g: 0.16, f: 1200, q: 1.8 });
    noise(o, { t: 0.14, d: 0.015, g: 0.2, f: 3200, q: 3.5 });
  },
  patWood: (o) => {
    noise(o, { d: 0.035, g: 0.18, f: 1050, q: 1.6 });
    tone(o, { type: 'triangle', f: 420, f2: 250, t: 0.04, d: 0.06, g: 0.2 });
  },
  water: (o) => {
    tone(o, { f: 380, f2: 1140, d: 0.11, g: 0.18, a: 0.005 });
    tone(o, { f: 620, f2: 1480, t: 0.13, d: 0.08, g: 0.09, a: 0.004 });
  },
  rain: (o) => {
    [0, 0.09, 0.18, 0.28, 0.41, 0.54].forEach((t, i) => {
      tone(o, { f: 520 + i * 90, f2: 1200 + i * 110, t, d: 0.055, g: 0.08 });
      noise(o, { t, d: 0.02, g: 0.1, f: 2800 + i * 350, q: 4 });
    });
  },
  lockClick: (o) => {
    noise(o, { d: 0.016, g: 0.28, f: 3600, q: 3.5 });
    tone(o, { f: 2100, d: 0.08, g: 0.06 });
    noise(o, { t: 0.56, d: 0.022, g: 0.3, f: 2400, q: 3.2 });
    tone(o, { f: 1580, t: 0.56, d: 0.09, g: 0.06 });
  },
  blip: (o) => {
    tone(o, { f: 880, d: 0.04, g: 0.09 });
    tone(o, { f: 1175, t: 0.06, d: 0.05, g: 0.08 });
    noise(o, { d: 0.014, g: 0.14, f: 3000, q: 3 });
  },
  zap: (o) => {
    noise(o, { d: 0.06, g: 0.25, type: 'highpass', f: 2400 });
    tone(o, { type: 'triangle', f: 1480, f2: 220, d: 0.14, g: 0.14 });
  },
  woodWater: (o) => {
    tone(o, { type: 'triangle', f: 460, f2: 290, d: 0.055, g: 0.18 });
    tone(o, { f: 420, f2: 1080, t: 0.09, d: 0.09, g: 0.13 });
  },
  ui: (o) => {
    noise(o, { d: 0.012, g: 0.14, f: 3200, q: 3 });
    tone(o, { f: 1120, d: 0.025, g: 0.05 });
  },
};

/** Play a named spatial sound panned to an element or { pan, depth }, throttled to prevent multi-icon double-triggers. */
function play(name, where, { force = false } = {}) {
  if (!enabled || !SOUNDS[name]) return;
  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (!force && nowMs - lastPlayMs < 45) return;
  if (!ensure()) return;
  lastPlayMs = nowMs;

  let pan = 0;
  let depth = 0;
  if (where && typeof where.pan === 'number') {
    pan = where.pan;
    depth = where.depth || 0;
  } else if (where && typeof where.getBoundingClientRect === 'function') {
    const r = where.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    pan = ((cx / Math.max(1, vw)) * 2 - 1) * 0.85;
    depth = Math.max(0, Math.min(1, cy / Math.max(1, vh))) * 0.45;
  }
  try {
    SOUNDS[name](bus(pan, depth));
  } catch {
    // Ignore transient Web Audio scheduling errors.
  }
}

function setEnabled(on) {
  enabled = Boolean(on);
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // Ignore private-browsing storage errors.
  }
  if (enabled) ensure();
  if (typeof document !== 'undefined') {
    document.dispatchEvent(new CustomEvent('px-sound', { detail: enabled }));
  }
}

export const PixelAudio = {
  play,
  setEnabled,
  get enabled() {
    return enabled;
  },
  unlock: ensure,
  names: Object.keys(SOUNDS),
};
