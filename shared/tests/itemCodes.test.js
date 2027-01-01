import test from 'node:test';
import assert from 'node:assert/strict';
import { itemCode, itemCodes } from '../src/utils/itemCodes.js';

test('shortens item titles to codes', () => {
  assert.deepEqual(
    ['Quiz 1', 'quiz 12', 'Lab Activity 3', 'Midterm Exam', 'Final Exam', 'Midterm', 'Quiz#2', '2'].map(itemCode),
    ['Q1', 'Q12', 'LA3', 'ME', 'FE', 'MID', 'Q2', '2'],
  );
});

test('keeps repeated codes apart', () => {
  const codes = itemCodes([{ id: 'a', title: 'Quiz 1' }, { id: 'b', title: 'Question 1' }]);
  assert.deepEqual([...codes.values()], ['Q1', 'Q1b']);
});
