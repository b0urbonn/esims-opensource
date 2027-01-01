import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFinalGrade, DEFAULT_GRADING_CATEGORIES, normalizeGradingCategories, upgradeDefaultCategories } from '../src/utils/gradeComputation.js';
import { GRADING_TEMPLATES } from '../src/utils/gradingTemplates.js';
import { assignSources } from '../src/utils/gradingSources.js';
import { isAfterSemester } from '../src/utils/semesterDates.js';
import { planActions } from '../src/utils/agentActions.js';

const flat = [
  { id: 'written', name: 'Written Assessments', source: 'written', weight: 30 },
  { id: 'activities', name: 'Performance Activities', source: 'activities', weight: 25 },
  { id: 'attendance', name: 'Attendance', type: 'attendance', source: 'attendance', weight: 5 },
  { id: 'majorExams', name: 'Major Examinations', source: 'majorExams', weight: 40 },
];
const item = (studentScores) => ({ maxScore: 50, scores: studentScores });

test('regrouping the untouched default as 30-30-40 changes no grade', () => {
  const ids = Array.from({ length: 300 }, (_, i) => `s${i}`);
  // A spread of scores, some left blank.
  const scores = (seed) => ids.map((studentId, i) => ({ studentId, score: (i * seed) % 11 === 0 ? null : (i * seed) % 51 }));
  const data = {
    writtenAssessments: [item(scores(7)), item(scores(13))],
    performanceActivities: [item(scores(17))],
    majorExams: [item(scores(19))],
    attendanceRecords: [1, 2, 3].map((day) => ({ entries: ids.map((studentId, i) => ({ studentId, status: (i + day) % 5 ? 'present' : 'absent' })) })),
    customAssessments: [],
  };
  const before = { categories: normalizeGradingCategories(flat) };
  const after = { categories: normalizeGradingCategories(upgradeDefaultCategories(flat)) };
  assert.deepEqual(after.categories.map((c) => c.weight), [30, 30, 40]);
  for (const id of ids) {
    const a = computeFinalGrade(id, data, before);
    const b = computeFinalGrade(id, data, after);
    assert.deepEqual([b.gradePoint, b.status], [a.gradePoint, a.status], id);
  }
});

test('a default the teacher changed is left alone', () => {
  const edited = flat.map((c, i) => (i === 0 ? { ...c, weight: 25 } : i === 1 ? { ...c, weight: 30 } : c));
  assert.equal(upgradeDefaultCategories(edited), edited);
  const renamed = flat.map((c, i) => (i === 0 ? { ...c, name: 'Quiz' } : c));
  assert.equal(upgradeDefaultCategories(renamed), renamed);
});

test('every template adds up to 100 and keeps its record sources', () => {
  for (const template of GRADING_TEMPLATES.filter((t) => t.categories.length)) {
    assert.equal(template.categories.reduce((sum, c) => sum + c.weight, 0), 100, template.name);
    for (const category of template.categories.filter((c) => c.subcategories)) {
      assert.equal(category.subcategories.reduce((sum, s) => sum + s.weight, 0), category.weight, template.name);
    }
    const saved = assignSources(template.categories, template.categories);
    const sources = (list) => list.flatMap((c) => c.subcategories || [c]).map((c) => c.source);
    assert.deepEqual(sources(saved), sources(template.categories), template.name);
  }
  assert.equal(GRADING_TEMPLATES[0].categories, DEFAULT_GRADING_CATEGORIES);
});

test('no attendance is added after the semester ends', () => {
  const data = {
    semesters: [{ id: 'm', endDate: '2026-12-18' }],
    courses: [{ id: 'c', semesterId: 'm' }],
    sections: [{ id: 'x', courseId: 'c', name: 'BSIS 3A' }],
    students: [{ id: 's', sectionId: 'x', firstName: 'Ana', lastName: 'Cruz' }],
    attendanceRecords: [],
  };
  assert.equal(isAfterSemester(data, 'x', '2026-12-18'), false);
  assert.equal(isAfterSemester(data, 'x', '2026-12-19'), true);
  assert.equal(isAfterSemester({ ...data, semesters: [{ id: 'm' }] }, 'x', '2030-01-01'), false);
  const plans = planActions([{ type: 'markAttendance', section: 'BSIS 3A', everyoneElse: 'present' }], { data, today: '2027-01-01', request: 'mark everyone present today', currentSectionId: 'x', getGradeSettings: () => ({ categories: [] }) });
  assert.match(JSON.stringify(plans), /semester ended on 2026-12-18/i);
});
