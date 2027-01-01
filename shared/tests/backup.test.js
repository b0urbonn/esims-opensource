import test from 'node:test';
import assert from 'node:assert/strict';
import { exportData } from '../src/utils/storage.js';

test('backups keep every course and section field', async () => {
  let blob;
  globalThis.localStorage = { getItem: () => null };
  globalThis.document = { createElement: () => ({ click() {} }), body: { appendChild() {}, removeChild() {} } };
  URL.createObjectURL = (value) => { blob = value; return 'blob:x'; };
  URL.revokeObjectURL = () => {};
  exportData({ courses: [{ id: 'c', code: 'IT201' }], sections: [{ id: 's', gradingLocked: true }] });
  const saved = JSON.parse(await blob.text());
  assert.equal(saved.courses[0].code, 'IT201');
  assert.equal(saved.sections[0].gradingLocked, true);
});
