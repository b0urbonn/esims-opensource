import test from 'node:test';
import assert from 'node:assert/strict';
import { GUARDED_ACTIONS, guardArchivedWrites, isRestoreIntoArchived } from '../src/utils/archive.js';

const workspace = (status) => ({
  academicYears: [{ id: 'ay', status: 'active' }],
  semesters: [{ id: 'sem', academicYearId: 'ay', status }],
  courses: [{ id: 'c', semesterId: 'sem' }],
  sections: [{ id: 'sec', courseId: 'c' }],
  students: [{ id: 'st', sectionId: 'sec' }],
});

function run(status, name, args) {
  let blocked = false;
  const actions = guardArchivedWrites({ [name]: () => 'done' }, () => workspace(status), () => { blocked = true; });
  return { result: actions[name](...args), blocked };
}

test('writes inside an archived semester are refused', () => {
  for (const [name, args] of [
    ['updateStudent', ['st', { remark: 'dropped' }]],
    ['addStudent', [{ sectionId: 'sec' }]],
    ['updateSection', ['sec', {}]],
    ['deleteCourse', ['c']],
    ['addCourse', [{ semesterId: 'sem' }]],
  ]) {
    assert.deepEqual(run('archived', name, args), { result: null, blocked: true }, name);
    assert.deepEqual(run('active', name, args), { result: 'done', blocked: false }, name);
  }
});

test('deleting or restoring the archived semester itself is still possible', () => {
  assert.ok(!GUARDED_ACTIONS.includes('deleteSemester'));
  assert.ok(!GUARDED_ACTIONS.includes('unarchiveSemester'));
});

test('recycle bin cannot restore into an archived section', () => {
  const entry = { entityType: 'student', snapshot: { students: [{ id: 'old', sectionId: 'sec' }] } };
  assert.equal(isRestoreIntoArchived(workspace('archived'), entry), true);
  assert.equal(isRestoreIntoArchived(workspace('active'), entry), false);
});
