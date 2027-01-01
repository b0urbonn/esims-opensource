import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPlan, asksForChange, claimsAChange, planActions, statedMaxScore } from '../src/utils/agentActions.js';

const workspace = () => ({
  courses: [{ id: 'c', name: 'Data Mining' }, { id: 'old', name: 'Old Course' }],
  sections: [{ id: 'a', courseId: 'c', name: 'BSIS 3A' }, { id: 'z', courseId: 'old', name: 'BSIS 2A' }],
  students: [
    { id: 's1', sectionId: 'a', firstName: 'Juan Carlos', lastName: 'Dela Cruz' },
    { id: 's2', sectionId: 'a', firstName: 'Vince', lastName: 'Dela Cruz' },
    { id: 's3', sectionId: 'a', firstName: 'Ana', lastName: 'Reyes' },
    { id: 's4', sectionId: 'a', firstName: 'Ben', lastName: 'Santos', remark: 'dropped' },
  ],
  writtenAssessments: [{ id: 'q1', sectionId: 'a', title: 'Quiz 1', maxScore: 20, scores: [{ studentId: 's3', score: 11 }] }],
  performanceActivities: [],
  majorExams: [],
  customAssessments: [],
  attendanceRecords: [],
});

const plan = (actions, request = '', data = workspace()) => planActions(actions, {
  data,
  request,
  today: '2027-01-01',
  isSectionArchived: (id) => id === 'z',
  getCategories: () => [
    { id: 'written', name: 'Quiz', source: 'written' },
    { id: 'attendance', name: 'Attendance', source: 'attendance', type: 'attendance' },
    { id: 'majorExams', name: 'Major Exams', source: 'majorExams' },
  ],
});

function fakeApi() {
  const calls = [];
  const api = new Proxy({}, {
    get: (_, name) => (...args) => {
      calls.push([name, ...args]);
      return name.startsWith('add') ? { id: `made-${calls.length}` } : undefined;
    },
  });
  return { api, calls };
}

test('marks everyone present except the named absentee, skipping dropped students', () => {
  const steps = plan([{ type: 'markAttendance', section: 'bsis3a', everyoneElse: 'present', absent: 'Ana Reyes' }]);
  const { api, calls } = fakeApi();
  assert.equal(applyPlan(steps, api)[0].done, true);
  assert.equal(calls[0][0], 'addAttendanceRecord');
  assert.deepEqual(calls[0][1].records, { s1: 'present', s2: 'present', s3: 'absent' });
  assert.equal(calls[0][1].date, '2027-01-01');
});

test('an unclear name is reported instead of guessed', () => {
  const [step] = plan([{ type: 'markAttendance', section: 'BSIS 3A', absent: 'Dela Cruz' }]);
  assert.match(step.problems.join(' '), /could be/);
  assert.equal(step.run, null);
});

test('archived classes are never changed', () => {
  const [step] = plan([{ type: 'addStudents', section: 'BSIS 2A', students: 'New Person' }]);
  assert.match(step.problems[0], /archived/);
  assert.equal(step.run, undefined);
});

test('the score limit the teacher typed beats the model', () => {
  const steps = plan([{ type: 'addAssessment', section: 'BSIS 3A', category: 'Major Exam', title: 'Midterm', maxScore: '100' }], 'Add a 50 point midterm');
  const { api, calls } = fakeApi();
  applyPlan(steps, api);
  assert.equal(calls[0][0], 'addMajorExam');
  assert.equal(calls[0][1].maxScore, 50);
  assert.equal(statedMaxScore('quiz 6 out of 20'), 20);
  assert.equal(statedMaxScore('Quiz 6'), null);
});

test('scores can go into an item created by the same request', () => {
  const steps = plan([
    { type: 'recordScores', section: 'BSIS 3A', assessment: 'Quiz 2', scores: 'Reyes, Ana=9; Vince Dela Cruz=10' },
    { type: 'addAssessment', section: 'BSIS 3A', category: 'Quiz', title: 'Quiz 2', maxScore: '10' },
  ]);
  const { api, calls } = fakeApi();
  assert.deepEqual(applyPlan(steps, api).map((step) => step.done), [true, true]);
  assert.equal(calls[1][0], 'updateWrittenAssessment');
  assert.equal(calls[1][1], 'made-1');
  assert.deepEqual(calls[1][2].scores, [{ studentId: 's3', score: 9 }, { studentId: 's2', score: 10 }]);
});

test('scores above the maximum are refused and old scores are shown', () => {
  const [step] = plan([{ type: 'recordScores', section: 'BSIS 3A', assessment: 'quiz 1', scores: 'Ana Reyes=15; Vince Dela Cruz=25' }]);
  assert.match(step.details[0], /15\/20 \(was 11\)/);
  assert.match(step.problems[0], /higher than the maximum/);
});

test('new students keep surname particles and duplicates are skipped', () => {
  const steps = plan([{ type: 'addStudents', section: 'BSIS 3A', students: 'Maria Dela Rosa | Ana Reyes; Cruz, Leo | 2027-001' }]);
  const { api, calls } = fakeApi();
  applyPlan(steps, api);
  assert.deepEqual(calls.map(([, student]) => [student.lastName, student.firstName, student.studentNumber]), [['Dela Rosa', 'Maria', ''], ['Cruz', 'Leo', '2027-001']]);
  assert.match(steps[0].notes[0], /already in BSIS 3A/);
});

test('a blocked write is not reported as done', () => {
  const steps = plan([{ type: 'addStudents', section: 'BSIS 3A', students: 'Leo Cruz' }]);
  assert.equal(applyPlan(steps, { addStudent: () => null })[0].done, false);
});

test('spots replies that claim a change was made', () => {
  assert.equal(claimsAChange('I’ve marked everyone present.'), true);
  assert.equal(claimsAChange('Quiz 6 has been added.'), true);
  assert.equal(claimsAChange('BSIS 3A has 28 students.'), false);
});

test('tells orders apart from questions and writing requests', () => {
  assert.equal(asksForChange('Add a 15 point quiz called Quiz 6'), true);
  assert.equal(asksForChange('Record Ana Reyes 9 for Quiz 1'), true);
  assert.equal(asksForChange('Add Leo Cruz to BSIS 3A', ['BSIS 3A']), true);
  assert.equal(asksForChange('Who did I mark absent?'), false);
  assert.equal(asksForChange('Make a 10-item quiz on photosynthesis'), false);
  assert.equal(asksForChange('Write a kind message to a student'), false);
});

test('one change per student for the same item or date keeps every student', () => {
  const steps = plan([
    { type: 'recordScores', section: 'BSIS 3A', assessment: 'Quiz 1', scores: 'Ana Reyes 18' },
    { type: 'recordScores', section: 'BSIS 3A', assessment: 'quiz', scores: 'Vince Dela Cruz 15' },
    { type: 'markAttendance', section: 'BSIS 3A', present: 'Ana Reyes' },
    { type: 'markAttendance', section: 'bsis3a', absent: 'Vince Dela Cruz' },
  ]);
  const { api, calls } = fakeApi();
  assert.equal(applyPlan(steps, api).length, 2);
  assert.deepEqual(calls.map(([name]) => name), ['addAttendanceRecord', 'updateWrittenAssessment']);
  assert.deepEqual(calls[0][1].records, { s3: 'present', s2: 'absent' });
  assert.deepEqual(calls[1][2].scores.map((entry) => [entry.studentId, entry.score]), [['s3', 18], ['s2', 15]]);
});
