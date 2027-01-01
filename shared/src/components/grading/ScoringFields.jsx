import { Plus, Trash2 } from '../../icons';
import { generateId } from '../../utils/helpers';
import { rubricTotal } from '../../utils/scoring';

const OPTIONS = [
  ['points', 'Points', 'Type the score'],
  ['rubric', 'Rubric', 'Points per criterion'],
  ['passfail', 'Pass / Fail', 'Pass gets full points'],
];

/** "How is it scored?" in the add and edit forms of every score tab. */
export default function ScoringFields({ form, setForm, hasScores }) {
  const scoring = form.scoring || 'points';
  const rubric = form.rubric || [];
  // The highest score of a rubric is always the sum of its criteria.
  const setRubric = (next) => setForm((current) => ({ ...current, rubric: next, maxScore: String(rubricTotal(next) || '') }));
  const pick = (value) => {
    if (value === 'rubric') setRubric(rubric.length ? rubric : [{ id: generateId(), name: '', max: '' }]);
    setForm((current) => ({ ...current, scoring: value }));
  };

  return (
    <fieldset className="space-y-2 sm:col-span-3">
      <legend className="label">How is it scored?</legend>
      <div className="flex flex-wrap gap-2">
        {OPTIONS.map(([value, name, note]) => (
          <button
            key={value}
            type="button"
            disabled={hasScores && value !== scoring}
            aria-pressed={value === scoring}
            onClick={() => pick(value)}
            className="rounded-[12px] border-2 px-3 py-1.5 text-left disabled:opacity-40"
            style={{ borderColor: value === scoring ? 'var(--brand)' : 'var(--line)' }}
          >
            <span className="block text-xs font-bold" style={{ color: 'var(--ink)' }}>{name}</span>
            <span className="block text-[11px]" style={{ color: 'var(--muted)' }}>{note}</span>
          </button>
        ))}
      </div>

      {scoring === 'rubric' && (
        <div className="space-y-1.5">
          {rubric.map((criterion, index) => (
            <div key={criterion.id} className="flex items-center gap-2">
              <input className="input-field flex-1" placeholder="Criterion, e.g. Content" aria-label={`Criterion ${index + 1}`} value={criterion.name} disabled={hasScores} onChange={(event) => setRubric(rubric.map((item) => (item.id === criterion.id ? { ...item, name: event.target.value } : item)))} />
              <input type="number" min="1" className="input-field w-24 font-mono" placeholder="Points" aria-label={`Points for criterion ${index + 1}`} value={criterion.max} disabled={hasScores} onChange={(event) => setRubric(rubric.map((item) => (item.id === criterion.id ? { ...item, max: event.target.value } : item)))} />
              <button type="button" disabled={hasScores || rubric.length < 2} onClick={() => setRubric(rubric.filter((item) => item.id !== criterion.id))} aria-label={`Remove criterion ${index + 1}`} className="p-2 disabled:opacity-30" style={{ color: 'var(--muted)' }}><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
          {!hasScores && (
            <button type="button" onClick={() => setRubric([...rubric, { id: generateId(), name: '', max: '' }])} className="btn-secondary !rounded-full text-xs"><Plus className="h-3.5 w-3.5" /> Add criterion</button>
          )}
        </div>
      )}

      <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--ink)' }}>
        <input type="checkbox" checked={form.required !== false} onChange={(event) => setForm((current) => ({ ...current, required: event.target.checked }))} />
        Required (a blank score makes the student INC)
      </label>

      {scoring !== 'passfail' && (
        <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--ink)' }}>
          <input type="checkbox" checked={Boolean(form.allowBonus)} onChange={(event) => setForm((current) => ({ ...current, allowBonus: event.target.checked }))} />
          Allow bonus points (they make up lost points, up to the highest score)
        </label>
      )}
      {hasScores && <p className="text-[11px]" style={{ color: 'var(--muted)' }}>This item already has scores, so the way it is scored stays.</p>}
    </fieldset>
  );
}
