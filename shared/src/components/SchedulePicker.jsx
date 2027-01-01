import { useState, useRef, useCallback, useEffect, useMemo } from 'react';

/* ── Constants ────────────────────────────────────────────── */
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_FULL = {
  Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday',
  Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday',
};

/** Build 30-min slots from 6:00 → 19:00 (6 AM – 7 PM) */
function generateTimeSlots() {
  const slots = [];
  for (let h = 6; h <= 19; h++) {
    slots.push(`${String(h).padStart(2, '0')}:00`);
    if (h < 19) slots.push(`${String(h).padStart(2, '0')}:30`);
  }
  return slots;
}
const TIME_SLOTS = generateTimeSlots(); // 27 entries

/* ── Time helpers ─────────────────────────────────────────── */
function fmt12(t) {
  const [h, m] = t.split(':').map(Number);
  const ap = h >= 12 ? 'PM' : 'AM';
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${String(m).padStart(2, '0')} ${ap}`;
}

function addMins(t, mins) {
  const [h, m] = t.split(':').map(Number);
  const tot = h * 60 + m + mins;
  return `${String(Math.floor(tot / 60)).padStart(2, '0')}:${String(tot % 60).padStart(2, '0')}`;
}

/* ── Parse / serialize ────────────────────────────────────── */
function parseSchedule(v) {
  if (!v) return {};
  if (typeof v === 'object' && !Array.isArray(v)) return v;
  try {
    const p = JSON.parse(v);
    if (typeof p === 'object' && !Array.isArray(p)) return p;
  } catch { /* not json */ }
  return {};
}

export function getScheduleSlots(value) {
  const obj = parseSchedule(value);
  const s = new Set();
  for (const [day, times] of Object.entries(obj)) {
    if (Array.isArray(times)) times.forEach(t => s.add(`${day}-${t}`));
  }
  return s;
}

function toObj(set) {
  const o = {};
  for (const key of set) {
    const idx = key.indexOf('-');
    const day = key.slice(0, idx);
    const time = key.slice(idx + 1);
    if (!o[day]) o[day] = [];
    o[day].push(time);
  }
  for (const d of Object.keys(o)) {
    o[d].sort();
    if (!o[d].length) delete o[d];
  }
  return o;
}

/* ── Public: human-readable schedule string ───────────────── */
export function formatScheduleDisplay(schedule) {
  if (!schedule) return '';
  let obj;
  if (typeof schedule === 'string') {
    try {
      obj = JSON.parse(schedule);
      if (typeof obj !== 'object' || Array.isArray(obj)) return schedule;
    } catch { return schedule; }           // plain-text fallback
  } else {
    obj = schedule;
  }
  if (!Object.keys(obj).length) return '';

  // Build contiguous ranges per day
  const dayRanges = {};
  for (const [day, times] of Object.entries(obj)) {
    if (!Array.isArray(times) || !times.length) continue;
    const sorted = [...times].sort();
    const ranges = [];
    let rStart = sorted[0], rLast = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] === addMins(rLast, 30)) { rLast = sorted[i]; }
      else { ranges.push([rStart, addMins(rLast, 30)]); rStart = sorted[i]; rLast = sorted[i]; }
    }
    ranges.push([rStart, addMins(rLast, 30)]);
    dayRanges[day] = ranges;
  }

  // Group days with identical ranges
  const groups = {};
  for (const [day, ranges] of Object.entries(dayRanges)) {
    const k = JSON.stringify(ranges);
    if (!groups[k]) groups[k] = [];
    groups[k].push(day);
  }

  const parts = [];
  for (const [k, days] of Object.entries(groups)) {
    const ranges = JSON.parse(k);
    const sorted = days.sort((a, b) => DAYS.indexOf(a) - DAYS.indexOf(b));
    const timeStr = ranges.map(([s, e]) => `${fmt12(s)} – ${fmt12(e)}`).join(', ');
    parts.push(`${sorted.join(', ')} ${timeStr}`);
  }
  return parts.join(' · ');
}

/* ── Component ────────────────────────────────────────────── */
export default function SchedulePicker({ value, onChange, occupiedSlots = new Set(), occupiedLabels = {}, onConflict }) {
  const schedObj = useMemo(() => parseSchedule(value), [value]);
  const selected = useMemo(() => getScheduleSlots(schedObj), [schedObj]);

  const [dragging, setDragging] = useState(false);
  const [dragMode, setDragMode] = useState('add');
  const dragStartRef = useRef(null);
  const [dragEnd, setDragEnd] = useState(null);
  const [preview, setPreview] = useState(new Set());

  /* keys */
  const key = (d, t) => `${DAYS[d]}-${TIME_SLOTS[t]}`;

  /* rectangle of cells between two corners */
  const rect = useCallback((a, b) => {
    if (!a || !b) return new Set();
    const [d0, d1] = [Math.min(a.d, b.d), Math.max(a.d, b.d)];
    const [t0, t1] = [Math.min(a.t, b.t), Math.max(a.t, b.t)];
    const s = new Set();
    for (let d = d0; d <= d1; d++)
      for (let t = t0; t <= t1; t++) s.add(key(d, t));
    return s;
  }, []);

  /* mouse handlers */
  const onDown = (d, t) => {
    const k = key(d, t);
    if (occupiedSlots.has(k) && !selected.has(k)) return;
    const mode = selected.has(k) ? 'remove' : 'add';
    setDragging(true);
    setDragMode(mode);
    dragStartRef.current = { d, t };
    setDragEnd({ d, t });
    setPreview(rect({ d, t }, { d, t }));
  };

  const onEnter = (d, t) => {
    if (!dragging) return;
    setDragEnd({ d, t });
    setPreview(rect(dragStartRef.current, { d, t }));
  };

  const commit = useCallback(() => {
    if (!dragging) return;
    const conflicts = dragMode === 'add'
      ? [...preview].filter(c => occupiedSlots.has(c) && !selected.has(c))
      : [];
    if (conflicts.length > 0) {
      onConflict?.(conflicts);
      setDragging(false);
      dragStartRef.current = null;
      setDragEnd(null);
      setPreview(new Set());
      return;
    }
    const next = new Set(selected);
    for (const c of preview) {
      if (dragMode === 'add') next.add(c); else next.delete(c);
    }
    onChange(JSON.stringify(toObj(next)));
    setDragging(false);
    dragStartRef.current = null;
    setDragEnd(null);
    setPreview(new Set());
  }, [dragging, selected, preview, dragMode, onChange, occupiedSlots, onConflict]);

  /* global mouseup so drag ends even outside grid */
  useEffect(() => {
    const up = () => { if (dragging) commit(); };
    window.addEventListener('mouseup', up);
    return () => window.removeEventListener('mouseup', up);
  }, [dragging, commit]);

  /* cell visual state */
  const cellSel = (d, t) => {
    const k2 = key(d, t);
    const was = selected.has(k2);
    if (!dragging) return was;
    const inP = preview.has(k2);
    return dragMode === 'add' ? was || inP : was && !inP;
  };

  /* clear */
  const clearAll = () => onChange(JSON.stringify({}));

  /* summary text */
  const summary = useMemo(() => formatScheduleDisplay(schedObj), [schedObj]);

  return (
    <div className="select-none space-y-2">
      {/* toolbar */}
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500 dark:text-slate-400">Click &amp; drag to select time slots</p>
        {Object.keys(schedObj).length > 0 && (
          <button type="button" onClick={clearAll} className="text-xs text-red-500 hover:text-red-700 dark:text-red-400">
            Clear All
          </button>
        )}
      </div>

      {/* grid */}
      <div className="overflow-x-auto rounded-[16px]" style={{ border: '1px solid var(--line)' }}>
        <table className="w-full border-collapse" style={{ minWidth: 420 }}>
          <thead>
            <tr style={{ backgroundColor: 'var(--tint-soft)' }}>
              <th className="sticky left-0 z-10 w-14 text-[10px] font-semibold uppercase p-1.5" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--muted)', borderBottom: '1px solid var(--line)', borderRight: '1px solid var(--line)' }}>
                Time
              </th>
              {DAYS.map(d => (
                <th key={d} className="text-center text-xs font-bold p-1.5 min-w-[48px]" style={{ color: 'var(--ink)', borderBottom: '1px solid var(--line)' }}>
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TIME_SLOTS.map((time, tIdx) => {
              const isHour = time.endsWith(':00');
              return (
                <tr key={time}>
                  <td
                    className="sticky left-0 z-10 font-mono text-right pr-1.5 text-[10px] leading-none whitespace-nowrap"
                    style={{
                      height: 22,
                      backgroundColor: isHour ? 'var(--tint-soft)' : 'var(--surface)',
                      color: isHour ? 'var(--ink)' : 'var(--muted)',
                      borderRight: '1px solid var(--line)',
                      borderTop: isHour ? '1px solid var(--line)' : undefined,
                    }}
                  >
                    {isHour ? fmt12(time) : ''}
                  </td>
                  {DAYS.map((day, dIdx) => {
                    const sel = cellSel(dIdx, tIdx);
                    const slotKey = key(dIdx, tIdx);
                    const occupied = occupiedSlots.has(slotKey) && !selected.has(slotKey);
                    return (
                      <td
                        key={day}
                        className={`${occupied ? 'cursor-not-allowed bg-red-100 dark:bg-red-950/40' : 'cursor-pointer'} transition-colors duration-75 border-r border-b
                          ${isHour ? 'border-t border-t-slate-200 dark:border-t-slate-700' : ''}
                          ${occupied
                            ? 'border-red-200 dark:border-red-900'
                            : sel
                            ? 'bg-[#0AA64F] dark:bg-[#22C55E] border-[#077D3C] dark:border-[#16A34A]'
                            : `border-slate-100 dark:border-slate-800 ${isHour ? 'bg-white dark:bg-[#131916]' : 'bg-white dark:bg-[#131916]/80'} hover:bg-[#DFF5E6] dark:hover:bg-[#0AA64F]/25`
                          }
                        `}
                        style={{ height: 22 }}
                        title={occupied
                          ? `${DAY_FULL[day]} ${fmt12(time)} – ${fmt12(addMins(time, 30))} (Occupied${occupiedLabels[slotKey] ? `: ${occupiedLabels[slotKey]}` : ''})`
                          : `${DAY_FULL[day]} ${fmt12(time)} – ${fmt12(addMins(time, 30))}`}
                        onMouseDown={e => { e.preventDefault(); onDown(dIdx, tIdx); }}
                        onMouseEnter={() => onEnter(dIdx, tIdx)}
                      />
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Summary */}
      {summary && (
        <div className="text-xs rounded-[12px] px-3.5 py-2.5" style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}>
          <span className="font-bold">Schedule: </span>{summary}
        </div>
      )}
    </div>
  );
}

/* ── Read-only mini schedule grid ─────────────────────────── */
function parseScheduleObj(v) {
  if (!v) return {};
  if (typeof v === 'object' && !Array.isArray(v)) return v;
  try { const p = JSON.parse(v); return typeof p === 'object' && !Array.isArray(p) ? p : {}; }
  catch { return {}; }
}

export function ScheduleReadonlyGrid({ schedule }) {
  const obj = parseScheduleObj(schedule);
  const selected = new Set();
  for (const [day, times] of Object.entries(obj)) {
    if (Array.isArray(times)) times.forEach(t => selected.add(`${day}-${t}`));
  }

  if (!selected.size) return null;

  // Find the min/max time indices to trim the grid
  let minT = TIME_SLOTS.length, maxT = 0;
  for (const key of selected) {
    const time = key.slice(key.indexOf('-') + 1);
    const idx = TIME_SLOTS.indexOf(time);
    if (idx !== -1) { minT = Math.min(minT, idx); maxT = Math.max(maxT, idx); }
  }
  minT = Math.max(0, minT - 1);
  maxT = Math.min(TIME_SLOTS.length - 1, maxT + 1);
  const visibleSlots = TIME_SLOTS.slice(minT, maxT + 1);

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
      <table className="w-full border-collapse" style={{ minWidth: 360 }}>
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-r border-slate-200 dark:border-slate-700 w-14 text-[10px] text-slate-500 dark:text-slate-400 font-normal p-1">
              Time
            </th>
            {DAYS.map(d => (
              <th key={d} className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-center text-[10px] font-semibold text-slate-600 dark:text-slate-300 p-1 min-w-[40px]">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visibleSlots.map((time) => {
            const isHour = time.endsWith(':00');
            return (
              <tr key={time}>
                <td
                  className={`sticky left-0 z-10 border-r text-right pr-1 text-[9px] leading-none whitespace-nowrap
                    ${isHour
                      ? 'border-t border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-medium'
                      : 'border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 text-slate-400 dark:text-slate-500'}
                  `}
                  style={{ height: 16 }}
                >
                  {isHour ? fmt12(time) : ''}
                </td>
                {DAYS.map(day => {
                  const sel = selected.has(`${day}-${time}`);
                  return (
                    <td
                      key={day}
                      className={`border-r border-b
                        ${isHour ? 'border-t border-t-gray-200 dark:border-t-gray-600' : ''}
                        ${sel
                          ? 'bg-[#0AA64F] dark:bg-[#22C55E]'
                          : 'bg-white dark:bg-[#131916]/80'}
                      `}
                      style={{ height: 16 }}
                    />
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

