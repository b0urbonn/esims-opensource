import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFinalGrade, computeRating, computeStudentRanks } from '../src/utils/gradeComputation.js';

const assessment = (score, maxScore = 10) => ({ maxScore, scores: [{ studentId: 'a', score }] });
const perfect = {
  writtenAssessments: [assessment(10)],
  performanceActivities: [assessment(10)],
  majorExams: [assessment(10)],
  attendanceRecords: [{ records: { a: 'present' } }],
  customAssessments: [],
};

test('rating runs from 1.0 (full marks) to 5.0 (zero)', () => {
  assert.equal(computeRating(100, 100), 1);
  assert.equal(computeRating(50, 100), 3);
  assert.equal(computeRating(0, 100), 5);
});

test('full marks pass with a complete record', () => {
  const grade = computeFinalGrade('a', perfect);
  assert.equal(grade.percentage, 100);
  assert.equal(grade.status, 'PASSED');
});

test('a missing score is INC, not zero', () => {
  const grade = computeFinalGrade('a', { ...perfect, majorExams: [assessment(null)] });
  assert.equal(grade.status, 'INC');
  assert.equal(grade.missingCount, 1);
});

test('component ratings ignore weight padding from custom categories', () => {
  const categories = [
    { id: 'written', source: 'written', weight: 30 },
    { id: 'extra', source: 'custom', weight: 20 },
    { id: 'majorExams', source: 'majorExams', weight: 50 },
  ];
  const grade = computeFinalGrade('a', perfect, { written: 50, majorExams: 50, categories });
  assert.equal(grade.components.writtenRating, 1);
});

test('tied students share a rank', () => {
  const ranks = computeStudentRanks([90, 90, 80].map((percentage, i) => ({ student: { id: i }, percentage })));
  assert.deepEqual([...ranks.values()], [1, 1, 3]);
});
