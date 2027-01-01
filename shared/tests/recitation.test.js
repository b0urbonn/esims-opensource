import test from 'node:test';
import assert from 'node:assert/strict';
import { addRecitationPoints, findTally, preferredTarget, recitationTargets } from '../src/utils/recitation.js';

const categories = [
  { id: 'cp', name: 'Class Participation', source: 'custom', weight: 30, subcategories: [
    { id: 'rec', name: 'Recitation', source: 'custom', type: 'score', weight: 25 },
    { id: 'att', name: 'Attendance', source: 'attendance', type: 'attendance', weight: 5 },
  ] },
  { id: 'activities', name: 'Performance', source: 'activities', type: 'score', weight: 30 },
];

function fakeStore() {
  const data = { customAssessments: [], performanceActivities: [] };
  const api = {
    addCustomAssessment: (item) => { data.customAssessments.push({ id: 'a1', ...item }); return data.customAssessments[0]; },
    updateCustomAssessment: (id, changes) => { Object.assign(data.customAssessments.find((item) => item.id === id), changes); },
  };
  return { data, api };
}

test('points start everyone at 0, add up, and stay within the highest score', () => {
  const { data, api } = fakeStore();
  const part = preferredTarget(recitationTargets(categories), data, 's1');
  assert.equal(part.id, 'rec');
  const give = (studentId, delta) => addRecitationPoints(api, data, { sectionId: 's1', part, studentId, delta, max: 10, roster: [{ id: 'ana' }, { id: 'ben' }], date: '2026-11-03' });

  assert.deepEqual(give('ana', 2), { score: 2, max: 10 });
  assert.deepEqual(give('ana', 5), { score: 7, max: 10 });
  assert.deepEqual(give('ana', 5), { score: 10, max: 10 });
  assert.deepEqual(give('ben', -1), { score: 0, max: 10 });
  assert.equal(data.customAssessments.length, 1);
  assert.deepEqual(findTally(data, 's1', part).scores.map((s) => [s.studentId, s.score]).sort(), [['ana', 10], ['ben', 0]]);

  data.customAssessments[0].locked = true;
  assert.match(give('ben', 1).error, /locked/);
});

test('without a recitation part the points go to performance activities', () => {
  const targets = recitationTargets([{ id: 'w', name: 'Written', source: 'written', weight: 30 }, categories[1]]);
  assert.equal(preferredTarget(targets, {}, 's1').id, 'activities');
});
