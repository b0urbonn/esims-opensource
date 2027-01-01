import { AlertCircle, ArrowDown, ArrowUp, Plus, Trash2 } from '../icons';
import { SegmentedProgress } from './ui/DesignPrimitives';
import { assignSources } from '../utils/gradingSources';
import { generateId } from '../utils/helpers';

const SOURCE_NOTES = {
  written: 'Quizzes already entered count here.',
  activities: 'Activities already entered count here.',
  majorExams: 'Major exam scores already entered count here.',
  attendance: 'Counted from the class attendance.',
};

const round = (value) => Math.round(value * 100) / 100;

function Percent({ value, onChange, label }) {
  return (
    <div className="relative w-24 shrink-0">
      <input type="number" min="0" max="100" step="0.01" className="input-field min-h-10 py-2 pr-7 text-right font-mono" value={value} onChange={(event) => onChange(event.target.value)} aria-label={label} placeholder="0" />
      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm" style={{ color: 'var(--muted)' }}>%</span>
    </div>
  );
}

function CountedFrom({ value, onChange, label }) {
  return (
    <select className="input-field min-h-10 w-36 shrink-0 py-2" value={value} onChange={(event) => onChange(event.target.value)} aria-label={label}>
      <option value="score">Scores</option>
      <option value="attendance">Attendance</option>
    </select>
  );
}

/**
 * Grading criteria in two steps: name the main categories and their share of 100%,
 * then split each share into parts such as Quiz and Attendance.
 */
export default function GradingCriteriaSteps({ step, draft, setDraft, original, templates, templateId, onTemplate }) {
  const total = round(draft.reduce((sum, category) => sum + (Number(category.weight) || 0), 0));
  const update = (id, changes) => setDraft((current) => current.map((category) => (category.id === id ? { ...category, ...changes } : category)));
  const setParts = (id, change) => setDraft((current) => current.map((category) => {
    if (category.id !== id) return category;
    const parts = change(category.subcategories || []);
    return { ...category, subcategories: parts.length ? parts : undefined };
  }));
  const move = (index, by) => setDraft((current) => {
    const next = [...current];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    return next;
  });

  if (step === 1) {
    return (
      <section className="rounded-[18px] p-4" style={{ backgroundColor: 'var(--tint-soft)' }}>
        <p className="eyebrow">Step 1 of 2</p>
        <h2 className="mt-1 text-base font-bold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>Main categories</h2>
        <p className="mt-0.5 text-xs leading-5" style={{ color: 'var(--muted)' }}>Give each one a percent and a name, for example 30% Written Works. Together they make 100%. You split them in the next step.</p>

        {templates && (
          <div className="mt-4" role="group" aria-label="Start from">
            <p className="label">Start from</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {templates.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTemplate(item)}
                  aria-pressed={item.id === templateId}
                  className="rounded-[12px] border-2 p-2.5 text-left"
                  style={{ backgroundColor: 'var(--surface)', borderColor: item.id === templateId ? 'var(--brand, #4ba35b)' : 'transparent' }}
                >
                  <span className="block text-xs font-bold" style={{ color: 'var(--ink)' }}>{item.name}</span>
                  <span className="block text-[11px] leading-4" style={{ color: 'var(--muted)' }}>{item.summary}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 space-y-2">
          {draft.map((category, index) => (
            <div key={category.id} className="flex items-center gap-2 rounded-[14px] p-2.5" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
              <Percent value={category.weight} onChange={(weight) => update(category.id, { weight })} label={`Percent for ${category.name || `category ${index + 1}`}`} />
              <input className="input-field min-h-10 min-w-0 flex-1 py-2 font-medium" value={category.name} onChange={(event) => update(category.id, { name: event.target.value })} placeholder="Category name" aria-label="Category name" />
              <button type="button" onClick={() => move(index, -1)} disabled={index === 0} className="h-8 w-8 shrink-0 rounded-lg disabled:opacity-25 cursor-pointer" style={{ color: 'var(--muted)' }} aria-label="Move up"><ArrowUp className="mx-auto h-4 w-4" /></button>
              <button type="button" onClick={() => move(index, 1)} disabled={index === draft.length - 1} className="h-8 w-8 shrink-0 rounded-lg disabled:opacity-25 cursor-pointer" style={{ color: 'var(--muted)' }} aria-label="Move down"><ArrowDown className="mx-auto h-4 w-4" /></button>
              <button type="button" onClick={() => setDraft((current) => current.filter((item) => item.id !== category.id))} className="btn-icon-danger h-9 min-h-9 w-9 min-w-9" aria-label={`Remove ${category.name || 'category'}`}><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>

        <button type="button" onClick={() => setDraft((current) => [...current, { id: generateId(), name: '', weight: '', type: 'score', color: 'indigo' }])} className="btn-secondary !rounded-full mt-3 inline-flex items-center gap-1.5 text-xs">
          <Plus className="h-4 w-4" /> Add category
        </button>

        <div className="mt-4 rounded-[14px] px-4 py-3 text-sm space-y-2" style={total === 100 ? { backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' } : { backgroundColor: 'var(--amber-tint)', color: 'var(--amber)' }}>
          <div className="flex items-center justify-between">
            <span className="font-semibold">{total === 100 ? 'Adds up to 100%' : total < 100 ? `${round(100 - total)}% still to give` : `${round(total - 100)}% too much`}</span>
            <span className="flex items-center gap-1.5 font-mono font-bold">{total !== 100 && <AlertCircle className="h-4 w-4" />}{total}% / 100%</span>
          </div>
          <SegmentedProgress value={Math.min(100, Math.max(0, total))} segments={20} tone={total === 100 ? 'brand' : 'amber'} height={6} />
        </div>
      </section>
    );
  }

  // What each part will read once saved, so existing scores are never a surprise.
  const resolved = assignSources(draft, original);

  return (
    <section className="rounded-[18px] p-4" style={{ backgroundColor: 'var(--tint-soft)' }}>
      <p className="eyebrow">Step 2 of 2</p>
      <h2 className="mt-1 text-base font-bold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>Split each category</h2>
      <p className="mt-0.5 text-xs leading-5" style={{ color: 'var(--muted)' }}>Add parts such as Quiz 5% or Recitation 10% until they equal the category. No parts means scores go straight into the category.</p>

      <div className="mt-4 space-y-3">
        {draft.map((category, index) => {
          const parts = category.subcategories || [];
          const whole = Number(category.weight) || 0;
          const used = round(parts.reduce((sum, part) => sum + (Number(part.weight) || 0), 0));
          return (
            <div key={category.id} className="rounded-[14px] p-3.5" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>{category.name} — {whole}%</h3>
                {parts.length > 0 && (
                  <span className="text-xs font-semibold" style={{ color: used === whole ? 'var(--brand-ink)' : 'var(--amber)' }}>
                    {used === whole ? `✓ Parts equal ${whole}%` : used < whole ? `${used}% of ${whole}% · ${round(whole - used)}% left` : `${round(used - whole)}% too much`}
                  </span>
                )}
              </div>

              {parts.length === 0 ? (
                <div className="mt-2 flex items-center gap-2 text-xs" style={{ color: 'var(--muted)' }}>
                  <span>Not split. Counted from</span>
                  <CountedFrom value={category.type || 'score'} onChange={(type) => update(category.id, { type })} label={`Counted from, ${category.name}`} />
                </div>
              ) : (
                <div className="mt-3 space-y-2 pl-3" style={{ borderLeft: '2px solid var(--brand-tint)' }}>
                  {parts.map((part, partIndex) => {
                    const source = resolved[index]?.subcategories?.[partIndex]?.source;
                    const change = (changes) => setParts(category.id, (list) => list.map((item) => (item.id === part.id ? { ...item, ...changes } : item)));
                    return (
                      <div key={part.id}>
                        <div className="flex items-center gap-2">
                          <input autoFocus={!part.name} className="input-field min-h-10 min-w-0 flex-1 py-2" value={part.name} onChange={(event) => change({ name: event.target.value })} placeholder="Part name, e.g. Quiz" aria-label={`Part name in ${category.name}`} />
                          <CountedFrom value={part.type || 'score'} onChange={(type) => change({ type })} label={`Counted from, ${part.name || 'part'}`} />
                          <Percent value={part.weight} onChange={(weight) => change({ weight })} label={`Percent for ${part.name || 'part'}`} />
                          <button type="button" onClick={() => setParts(category.id, (list) => list.filter((item) => item.id !== part.id))} className="btn-icon-danger h-9 min-h-9 w-9 min-w-9" aria-label={`Remove ${part.name || 'part'}`}><Trash2 className="h-4 w-4" /></button>
                        </div>
                        {SOURCE_NOTES[source] && <p className="mt-1 text-[11px]" style={{ color: 'var(--muted)' }}>{SOURCE_NOTES[source]}</p>}
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => setParts(category.id, (list) => [...list, { id: generateId(), name: '', weight: '', type: !list.length && category.type === 'attendance' ? 'attendance' : 'score' }])}
                className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold cursor-pointer"
                style={{ color: 'var(--brand)' }}
              >
                <Plus className="h-3.5 w-3.5" /> Add part inside {category.name}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
