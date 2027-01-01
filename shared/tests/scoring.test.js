import test from 'node:test';
import assert from 'node:assert/strict';
import { baseOf, buildScore, displayScore, scoringForm, scoringPayload, withScore, keepPasses } from '../src/utils/scoring.js';
import { computeFinalGrade } from '../src/utils/gradeComputation.js';

const rubric = { scoring: 'rubric', maxScore: 15, rubric: [{ id: 'c', name: 'Content', max: 10 }, { id: 'd', name: 'Delivery', max: 5 }] };

test('a rubric has a score only once every criterion is filled', () => {
  assert.equal(buildScore(rubric, { parts: { c: '8' } }).score, null);
  assert.deepEqual(buildScore(rubric, { parts: { c: '8', d: '4' } }), { score: 12, detail: { parts: { c: '8', d: '4' } } });
});

test('bonus makes up lost points but never passes the highest score', () => {
  const item = { maxScore: 20, allowBonus: true };
  assert.deepEqual(buildScore(item, { base: '14', bonus: '3' }), { score: 17, detail: { bonus: 3, base: 14 } });
  assert.equal(buildScore(item, { base: 19, bonus: 5 }).score, 20);
  assert.equal(buildScore(item, { base: '', bonus: 2 }).score, null);
  assert.deepEqual(buildScore(item, { base: 14, bonus: '' }), { score: 14, detail: {} });
  assert.equal(baseOf({ score: 17, base: 14, bonus: 3 }), 14);
});

test('a plain new score drops the old bonus and rubric marks', () => {
  assert.deepEqual(withScore({ studentId: 's', score: 17, base: 14, bonus: 3, parts: {} }, 9), { studentId: 's', score: 9 });
});

test('the form is saved only when complete, and pass/fail shows as P or F', () => {
  assert.equal(scoringPayload({ scoring: 'rubric', rubric: [{ id: 'c', name: '', max: 5 }] }), null);
  assert.equal(scoringPayload({ scoring: 'rubric', rubric: rubric.rubric }).maxScore, 15);
  assert.deepEqual(scoringPayload({ maxScore: '20' }), { scoring: 'points', rubric: undefined, allowBonus: false, optional: false, maxScore: 20 });
  assert.equal(scoringPayload({ maxScore: 5, required: false }).optional, true);
  assert.equal(scoringPayload({ scoring: 'passfail', maxScore: '10', allowBonus: true }).allowBonus, false);
  assert.equal(scoringForm(rubric).scoring, 'rubric');
  const pass = { scoring: 'passfail', maxScore: 10 };
  assert.deepEqual([displayScore(pass, 10), displayScore(pass, 0), displayScore(rubric, 10)], ['P', 'F', 10]);
});

test('a blank item that is not required does not make the student INC', () => {
  const categories = [{ id: 'w', name: 'Written', source: 'written', weight: 100, type: 'score' }];
  const done = { id: 'q1', title: 'Quiz 1', maxScore: 10, scores: [{ studentId: 's', score: 8 }] };
  const extra = { id: 'q2', title: 'Seatwork', maxScore: 10, scores: [] };
  const grade = (second) => computeFinalGrade('s', { writtenAssessments: [done, second] }, { categories });

  assert.equal(grade(extra).status, 'INC');
  const skipped = grade({ ...extra, optional: true });
  assert.deepEqual([skipped.status, skipped.missingCount, skipped.totalAssessments, skipped.gradePoint], ['PASSED', 0, 1, grade(done).gradePoint]);
  // With a score it counts like any other.
  assert.equal(grade({ ...extra, optional: true, scores: [{ studentId: 's', score: 2 }] }).percentage, 50);
});

test('a part with only not-required items and no score is left out, not counted as zero', () => {
  const item = (id, score, optional) => ({ id, title: id, maxScore: 10, optional, scores: score == null ? [] : [{ studentId: 's', score }] });
  const part = (id, source, weight) => ({ id, name: id, source, weight, type: 'score' });
  const data = { writtenAssessments: [item('q', 8)], performanceActivities: [item('a', 8)], majorExams: [item('extra', null, true)] };

  const inParts = computeFinalGrade('s', data, { categories: [
    part('Written', 'written', 60),
    { id: 'p', name: 'Performance', weight: 40, type: 'score', subcategories: [part('Activities', 'activities', 30), part('Oral', 'majorExams', 10)] },
  ] });
  assert.deepEqual([inParts.status, inParts.percentage, inParts.components.categories[1].weightedScore], ['PASSED', 80, 32]);

  const wholeCategory = computeFinalGrade('s', data, { categories: [part('Written', 'written', 50), part('Activities', 'activities', 20), part('Oral', 'majorExams', 30)] });
  assert.deepEqual([wholeCategory.status, wholeCategory.percentage], ['PASSED', 80]);

  // A required blank item in that part still means INC.
  const required = computeFinalGrade('s', { ...data, majorExams: [item('extra', null, false)] }, { categories: [part('Written', 'written', 70), part('Oral', 'majorExams', 30)] });
  assert.equal(required.status, 'INC');
});

test('changing the maximum of a pass or fail item keeps the passes', () => {
  const item = { maxScore: 10, scoring: 'passfail', scores: [{ studentId: 'a', score: 10 }, { studentId: 'b', score: 0 }] };
  assert.deepEqual(keepPasses(item, { maxScore: 20 }).scores.map((entry) => entry.score), [20, 0]);
  assert.equal(keepPasses({ ...item, scoring: 'points' }, { maxScore: 20 }).scores, undefined);
});
