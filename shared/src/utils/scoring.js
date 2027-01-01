// The ways one item can be scored. Whatever the way, the saved entry keeps a plain `score`, so
// grades, the class record and exports need no special cases.

export const scoringOf = (item) => {
  if (item?.scoring === 'passfail') return 'passfail';
  return item?.scoring === 'rubric' && item.rubric?.length ? 'rubric' : 'points';
};

const filled = (value) => value !== undefined && value !== null && value !== '';
export const rubricTotal = (rubric) => (rubric || []).reduce((sum, criterion) => sum + (Number(criterion.max) || 0), 0);

/** A score entry with a new score. Anything that explained the old score is dropped. */
export function withScore(entry, score, detail) {
  const rest = { ...entry };
  delete rest.base;
  delete rest.bonus;
  delete rest.parts;
  return { ...rest, score, ...detail };
}

/** What the teacher typed before any bonus. */
export const baseOf = (entry) => (entry?.base !== undefined ? entry.base : entry?.score ?? null);

/**
 * Turns the typed values into what gets saved. A rubric has no score until every criterion is in,
 * and a bonus can make up lost points but never goes past the item's highest score.
 */
export function buildScore(item, { base, parts, bonus }) {
  let earned = filled(base) ? Number(base) : null;
  if (scoringOf(item) === 'rubric') {
    const values = item.rubric.map((criterion) => parts?.[criterion.id]);
    earned = values.every(filled) ? values.reduce((sum, value) => sum + Number(value), 0) : null;
  }
  const extra = Number(bonus) > 0 ? Number(bonus) : 0;
  const score = earned == null ? null : Math.min(Number(item.maxScore), earned + extra);
  return { score, detail: { ...(parts && { parts }), ...(extra && { bonus: extra, base: earned }) } };
}

/** The scoring fields of the add / edit form for an existing item. */
export const scoringForm = (item) => ({
  scoring: scoringOf(item),
  rubric: item?.rubric ? item.rubric.map((criterion) => ({ ...criterion })) : [],
  allowBonus: Boolean(item?.allowBonus),
  required: !item?.optional,
});

/** What to save from the form, or null when it is incomplete. */
export function scoringPayload(form) {
  const scoring = form.scoring || 'points';
  const rubric = scoring === 'rubric'
    ? (form.rubric || []).map((criterion) => ({ ...criterion, name: criterion.name.trim(), max: Number(criterion.max) }))
    : undefined;
  if (rubric && (!rubric.length || rubric.some((criterion) => !criterion.name || !(criterion.max > 0)))) return null;
  const maxScore = rubric ? rubricTotal(rubric) : Number(form.maxScore);
  if (!(maxScore > 0)) return null;
  return { scoring, rubric, allowBonus: scoring !== 'passfail' && Boolean(form.allowBonus), optional: form.required === false, maxScore };
}

/** A pass is stored as the full mark, so a new maximum has to take earlier passes with it. */
export function keepPasses(item, changes) {
  const next = Number(changes.maxScore);
  if (!item || changes.scores || !(next > 0) || next === Number(item.maxScore)) return changes;
  if (scoringOf(item) !== 'passfail' || (changes.scoring || 'passfail') !== 'passfail') return changes;
  return { ...changes, scores: (item.scores || []).map((entry) => (entry.score === Number(item.maxScore) ? { ...entry, score: next } : entry)) };
}

/** "P" or "F" for a pass/fail item, otherwise the number. */
export function displayScore(item, score) {
  if (score == null || scoringOf(item) !== 'passfail') return score;
  if (score === Number(item.maxScore)) return 'P';
  return score === 0 ? 'F' : score;
}
