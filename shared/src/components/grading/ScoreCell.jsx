import { handleScoreKeyDown, handleScoreWheel } from '../../utils/scoreInput';
import { baseOf, buildScore, scoringOf } from '../../utils/scoring';

function NumberBox({ value, max, disabled, onChange, label, width = 'w-20' }) {
  return (
    <input
      type="number"
      min="0"
      max={max}
      step="0.5"
      value={value}
      disabled={disabled}
      onChange={(event) => {
        const typed = event.target.value;
        if (typed !== '' && (Number(typed) < 0 || (max != null && Number(typed) > Number(max)))) return;
        onChange(typed);
      }}
      onWheel={handleScoreWheel}
      onKeyDown={handleScoreKeyDown}
      data-score-input="true"
      aria-label={label}
      placeholder="—"
      className={`score-input-pill ${width} px-2 py-1.5 text-center text-sm font-semibold disabled:cursor-not-allowed`}
      style={{ color: 'var(--ink)' }}
    />
  );
}

/** One student's score on one item: a number, a rubric, or Pass / Fail, plus any bonus. */
export default function ScoreCell({ item, studentId, student, disabled, hidden, onSave }) {
  const kind = scoringOf(item);
  const entry = hidden ? undefined : item.scores?.find((score) => score.studentId === studentId);
  const parts = entry?.parts || {};
  const base = baseOf(entry);
  const save = (changes) => {
    const next = { base, parts: kind === 'rubric' ? parts : undefined, bonus: entry?.bonus, ...changes };
    const { score, detail } = buildScore(item, next);
    onSave(score, detail);
  };
  const shown = (value) => (value === undefined || value === null ? '' : value);

  if (kind === 'passfail') {
    const max = Number(item.maxScore);
    return (
      <div className="flex items-center justify-center gap-1.5">
        {[['Pass', max], ['Fail', 0]].map(([label, value]) => {
          const on = entry?.score === value;
          return (
            <button
              key={label}
              type="button"
              disabled={disabled}
              aria-pressed={on}
              aria-label={`${label}: ${student}`}
              onClick={() => onSave(on ? null : value)}
              className="rounded-full px-3 py-1 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50"
              style={on
                ? { backgroundColor: value ? 'var(--brand-tint)' : 'var(--danger-tint)', color: value ? 'var(--brand-ink)' : 'var(--danger)' }
                : { backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}
            >
              {label}
            </button>
          );
        })}
        {entry?.score != null && entry.score !== 0 && entry.score !== max && <span className="font-mono text-xs">{entry.score}</span>}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-end justify-center gap-2">
      {kind === 'rubric' ? item.rubric.map((criterion) => (
        <label key={criterion.id} className="flex flex-col items-center gap-0.5">
          <span className="max-w-24 truncate text-[10px]" style={{ color: 'var(--muted)' }} title={criterion.name}>{criterion.name} /{criterion.max}</span>
          <NumberBox width="w-16" max={criterion.max} disabled={disabled} value={shown(parts[criterion.id])} label={`${criterion.name}: ${student}`} onChange={(value) => save({ parts: { ...parts, [criterion.id]: value } })} />
        </label>
      )) : (
        <NumberBox max={item.maxScore} disabled={disabled} value={shown(base)} label={`Score: ${student}`} onChange={(value) => save({ base: value })} />
      )}
      {item.allowBonus && (
        <label className="flex flex-col items-center gap-0.5">
          <span className="text-[10px]" style={{ color: 'var(--muted)' }}>Bonus</span>
          <NumberBox width="w-16" disabled={disabled} value={shown(entry?.bonus)} label={`Bonus: ${student}`} onChange={(value) => save({ bonus: value })} />
        </label>
      )}
      {(kind === 'rubric' || entry?.bonus > 0) && (
        <span className="pb-1.5 font-mono text-xs font-bold" style={{ color: 'var(--ink)' }}>= {entry?.score ?? '—'}</span>
      )}
    </div>
  );
}
