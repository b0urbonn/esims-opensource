// Points given during class are kept as one scored item, "Recitation", per section, so they show up
// in grading and the class record like any other score.
import { leafCategories } from './gradeComputation.js';

const LISTS = {
  written: ['writtenAssessments', 'addWrittenAssessment', 'updateWrittenAssessment'],
  activities: ['performanceActivities', 'addPerformanceActivity', 'updatePerformanceActivity'],
  majorExams: ['majorExams', 'addMajorExam', 'updateMajorExam'],
  custom: ['customAssessments', 'addCustomAssessment', 'updateCustomAssessment'],
};
const listsFor = (part) => LISTS[part.source] || LISTS.custom;

export const recitationTargets = (categories) => leafCategories(categories)
  .filter((part) => part.type !== 'attendance' && part.source !== 'attendance');

export function findTally(data, sectionId, part) {
  if (!part) return undefined;
  const [list] = listsFor(part);
  return (data[list] || []).find((item) => item.sectionId === sectionId
    && (list !== 'customAssessments' || item.categoryId === part.id)
    && (item.recitation || String(item.title || item.name || '').trim().toLowerCase() === 'recitation'));
}

// Where the points go unless the teacher picks: where they already are, then a part named for it.
export const preferredTarget = (targets, data, sectionId) => targets.find((part) => findTally(data, sectionId, part))
  || targets.find((part) => /recit|participat|oral/i.test(part.name))
  || targets.find((part) => part.source === 'activities')
  || targets[0];

export const pointsOf = (tally, studentId) => Number(tally?.scores?.find((entry) => entry.studentId === studentId)?.score) || 0;

/** Adds (or takes back) points. Returns the student's new total, or why nothing was saved. */
export function addRecitationPoints(api, data, { sectionId, part, studentId, delta, max, roster, date }) {
  const [, add, update] = listsFor(part);
  const tally = findTally(data, sectionId, part);
  if (tally?.locked) return { error: 'The Recitation item is locked. Unlock it on the grading page first.' };
  const highest = Number(tally ? tally.maxScore : max);
  if (!(highest > 0)) return { error: 'Set the highest recitation score first.' };
  const next = Math.min(highest, Math.max(0, pointsOf(tally, studentId) + delta));

  let saved;
  if (!tally) {
    // Everyone starts at 0, so those who have not recited are not left as "missing".
    const scores = roster.map((student) => ({ studentId: student.id, score: student.id === studentId ? next : 0 }));
    const label = listsFor(part)[0] === 'customAssessments' ? { name: 'Recitation', categoryId: part.id } : { title: 'Recitation' };
    saved = api[add]({ ...label, date, maxScore: highest, sectionId, scores, recitation: true });
  } else {
    const others = (tally.scores || []).filter((entry) => entry.studentId !== studentId);
    saved = api[update](tally.id, { scores: [...others, { studentId, score: next }] });
  }
  return saved === null ? { error: 'Points could not be saved for this class.' } : { score: next, max: highest };
}
