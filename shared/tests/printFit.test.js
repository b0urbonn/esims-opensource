import test from 'node:test';
import assert from 'node:assert/strict';
import { fitScale } from '../src/utils/printFit.js';

test('a sheet always fits the width, and one page when that costs little', () => {
  assert.equal(fitScale(1000, 600), 1);
  assert.equal(fitScale(1475, 600), 0.8);
  assert.equal(fitScale(1000, 906.25), 0.8);
  // Far too long for one page: keep the text readable and let it run to a second page.
  assert.equal(fitScale(1000, 1500), 1);
});
