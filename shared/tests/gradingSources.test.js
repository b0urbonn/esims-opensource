import test from 'node:test';
import assert from 'node:assert/strict';
import { assignSources } from '../src/utils/gradingSources.js';
import { normalizeGradingCategories } from '../src/utils/gradeComputation.js';

const part = (id, name, weight, type = 'score') => ({ id, name, weight, type });

test('splitting a category keeps its quizzes in the quiz part', () => {
  const original = [{ id: 'written', name: 'Written', source: 'written', type: 'score', weight: 30 }];
  const [written] = assignSources([{ ...original[0], subcategories: [part('r', 'Recitation', 10), part('q', 'Quiz', 20)] }], original);
  assert.deepEqual(written.subcategories.map((sub) => sub.source), ['custom', 'written']);
});

test('without a matching name the first part takes over the existing scores', () => {
  const original = [{ id: 'c1', name: 'Output', source: 'custom', type: 'score', weight: 30 }];
  const [output] = assignSources([{ ...original[0], subcategories: [part('a', 'Poster', 10), part('b', 'Report', 20)] }], original);
  assert.equal(output.subcategories[0].id, 'c1');
});

test('new names connect to records once, and attendance can be a part', () => {
  const [first] = assignSources([{ id: 'x', name: 'Class standing', weight: '30', subcategories: [part('1', 'Quiz', '5'), part('2', 'Long quiz', '10'), part('3', 'Attendance', '15', 'attendance')] }]);
  assert.deepEqual(first.subcategories.map((sub) => [sub.source, sub.weight]), [['written', 5], ['custom', 10], ['attendance', 15]]);
});

test('renaming an existing part does not move its scores', () => {
  const original = [{ id: 'w', name: 'Written', source: 'custom', type: 'score', weight: 30, subcategories: [{ ...part('q', 'Quiz', 30), source: 'written' }] }];
  const [written] = assignSources([{ ...original[0], subcategories: [{ ...original[0].subcategories[0], name: 'Short tests' }] }], original);
  assert.equal(written.subcategories[0].source, 'written');
});

test('adding a part to a split category does not share the scores of another part', () => {
  const original = [{ id: 'c1', name: 'Output', source: 'custom', type: 'score', weight: 30, subcategories: [{ ...part('c1', 'Poster', 10), source: 'custom' }] }];
  const [output] = assignSources([{ ...original[0], subcategories: [original[0].subcategories[0], part('b', 'Report', 20)] }], original);
  assert.deepEqual(output.subcategories.map((sub) => sub.id), ['c1', 'b']);
  // Already saved with the same id: the second part gets its own.
  const [fixed] = normalizeGradingCategories([{ id: 'c1', name: 'Output', weight: 30, subcategories: [part('c1', 'Poster', 10), part('c1', 'Report', 20)] }]);
  assert.deepEqual(fixed.subcategories.map((sub) => sub.id), ['c1', 'c1-2']);
});
