import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeImportedProfile, normalizeRemark, parseFullName } from '../src/utils/studentImport.js';

test('two-word first names stay whole', () => {
  assert.deepEqual(parseFullName('Dela Cruz, Juan Carlos'), { lastName: 'Dela Cruz', firstName: 'Juan Carlos', middleName: '' });
  assert.equal(parseFullName('Santos, Maria L.').middleName, 'L');
  assert.equal(parseFullName('Reyes, Jose Jr.').firstName, 'Jose Jr.');
});

test('blank columns keep saved details', () => {
  const merged = mergeImportedProfile(
    { lastName: 'McDonald', email: 'a@example.test', contact: '1' },
    { lastName: 'Mcdonald', email: '', contact: '2' },
  );
  assert.deepEqual(merged, { lastName: 'McDonald', email: 'a@example.test', contact: '2' });
});

test('remarks are read case-insensitively', () => {
  assert.equal(normalizeRemark('Dropped'), 'dropped');
  assert.equal(normalizeRemark('UD'), 'unofficially_dropped');
  assert.equal(normalizeRemark('???', 'incomplete'), 'incomplete');
});
