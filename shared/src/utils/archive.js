/**
 * Archived = view-only. A course is archived through its semester or academic year, and
 * everything inside it (sections, students, attendance, scores, schedules) is locked.
 */

const find = (data, key, id) => (data?.[key] || []).find((item) => item.id === id);

export function isAcademicYearArchived(data, id) {
  return find(data, 'academicYears', id)?.status === 'archived';
}

export function isSemesterArchived(data, id) {
  const semester = find(data, 'semesters', id);
  if (!semester) return false;
  return semester.status === 'archived' || isAcademicYearArchived(data, semester.academicYearId);
}

export function isCourseArchived(data, id) {
  return isSemesterArchived(data, find(data, 'courses', id)?.semesterId);
}

export function isSectionArchived(data, id) {
  return isCourseArchived(data, find(data, 'sections', id)?.courseId);
}

// Is the record's section archived? Also covers an update that would move it into one.
const inArchivedSection = (key) => (data, [id, updates]) => (
  isSectionArchived(data, find(data, key, id)?.sectionId) || isSectionArchived(data, updates?.sectionId)
);
const intoArchivedSection = (data, [record]) => isSectionArchived(data, record?.sectionId);
const inArchivedSchedule = (data, [id, updates]) => (
  isSemesterArchived(data, find(data, 'personalSchedules', id)?.semesterId)
  || isSemesterArchived(data, updates?.semesterId)
);

// For each data action: would these arguments change something archived?
// Archiving, restoring, and deleting a whole semester or year stay available on purpose.
const WRITE_RULES = {
  updateAcademicYear: (data, [id]) => isAcademicYearArchived(data, id),
  addSemester: (data, [semester]) => isAcademicYearArchived(data, semester?.academicYearId),
  updateSemester: (data, [id]) => isSemesterArchived(data, id),
  addCourse: (data, [course]) => isSemesterArchived(data, course?.semesterId),
  updateCourse: (data, [id, updates]) => isCourseArchived(data, id) || isSemesterArchived(data, updates?.semesterId),
  deleteCourse: (data, [id]) => isCourseArchived(data, id),
  addSection: (data, [section]) => isCourseArchived(data, section?.courseId),
  updateSection: (data, [id]) => isSectionArchived(data, id),
  deleteSection: (data, [id]) => isSectionArchived(data, id),
  addPersonalSchedule: (data, [schedule]) => isSemesterArchived(data, schedule?.semesterId),
  updatePersonalSchedule: inArchivedSchedule,
  deletePersonalSchedule: inArchivedSchedule,
  addStudent: intoArchivedSection,
  updateStudent: inArchivedSection('students'),
  deleteStudent: inArchivedSection('students'),
  addAttendanceRecord: intoArchivedSection,
  batchAddAttendanceRecords: (data, [records]) => (records || []).some((record) => isSectionArchived(data, record.sectionId)),
  updateAttendanceRecord: inArchivedSection('attendanceRecords'),
  deleteAttendanceRecord: inArchivedSection('attendanceRecords'),
  batchUpdateAttendance: inArchivedSection('attendanceRecords'),
  updateAttendanceEntry: inArchivedSection('attendanceRecords'),
  addWrittenAssessment: intoArchivedSection,
  updateWrittenAssessment: inArchivedSection('writtenAssessments'),
  deleteWrittenAssessment: inArchivedSection('writtenAssessments'),
  updateWrittenScore: inArchivedSection('writtenAssessments'),
  addPerformanceActivity: intoArchivedSection,
  updatePerformanceActivity: inArchivedSection('performanceActivities'),
  deletePerformanceActivity: inArchivedSection('performanceActivities'),
  updatePerformanceScore: inArchivedSection('performanceActivities'),
  addMajorExam: intoArchivedSection,
  updateMajorExam: inArchivedSection('majorExams'),
  deleteMajorExam: inArchivedSection('majorExams'),
  updateMajorExamScore: inArchivedSection('majorExams'),
  addCustomAssessment: intoArchivedSection,
  updateCustomAssessment: inArchivedSection('customAssessments'),
  deleteCustomAssessment: inArchivedSection('customAssessments'),
  updateCustomScore: inArchivedSection('customAssessments'),
};

export const GUARDED_ACTIONS = Object.freeze(Object.keys(WRITE_RULES));

/** Wraps the actions so that writes to archived records do nothing and return null. */
export function guardArchivedWrites(actions, getData, onBlocked) {
  return Object.fromEntries(Object.entries(actions).map(([name, action]) => [name, (...args) => {
    if (WRITE_RULES[name](getData(), args)) {
      onBlocked();
      return null;
    }
    return action(...args);
  }]));
}

const RESTORE_CHECKS = {
  semester: (data, snapshot) => isAcademicYearArchived(data, snapshot.semesters?.[0]?.academicYearId),
  course: (data, snapshot) => isSemesterArchived(data, snapshot.courses?.[0]?.semesterId),
  section: (data, snapshot) => isCourseArchived(data, snapshot.sections?.[0]?.courseId),
  personalSchedule: (data, snapshot) => isSemesterArchived(data, snapshot.personalSchedules?.[0]?.semesterId),
  student: (data, snapshot) => isSectionArchived(data, snapshot.students?.[0]?.sectionId),
  attendance: (data, snapshot) => isSectionArchived(data, snapshot.attendanceRecords?.[0]?.sectionId),
  written: (data, snapshot) => isSectionArchived(data, snapshot.writtenAssessments?.[0]?.sectionId),
  activity: (data, snapshot) => isSectionArchived(data, snapshot.performanceActivities?.[0]?.sectionId),
  majorExam: (data, snapshot) => isSectionArchived(data, snapshot.majorExams?.[0]?.sectionId),
  customAssessment: (data, snapshot) => isSectionArchived(data, snapshot.customAssessments?.[0]?.sectionId),
};

/** Would restoring this Recycle Bin entry add records inside something archived? */
export function isRestoreIntoArchived(data, entry) {
  return Boolean(RESTORE_CHECKS[entry?.entityType]?.(data, entry.snapshot || {}));
}
