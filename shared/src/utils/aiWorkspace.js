import { computeFinalGrade, computeRating, computeStudentRanks, resolveStudentRemark } from './gradeComputation';

// Appended to the on-device model's instructions. Keep it short: its context is small.
export const WORKSPACE_GUIDE = `Ratings run from 1.00 (best) to 5.00; 3.00 or lower passes.
The class summary below is current and exact: answer from it when it is enough.
For names in a class use readClass; for one student use readStudent; for anything else (schedules, activity log, recycle bin, grading setup) use searchRecords.`;

const round = (value, places = 2) => (
  typeof value === 'number' && Number.isFinite(value) ? Number(value.toFixed(places)) : null
);

function scheduleText(schedule) {
  try {
    const value = typeof schedule === 'string' ? JSON.parse(schedule) : schedule;
    return Object.entries(value || {})
      .filter(([, times]) => times?.length)
      .map(([day, times]) => `${day} ${[...times].sort()[0]}`)
      .join('/');
  } catch {
    return '';
  }
}

function groupBySection(records) {
  const groups = new Map();
  (records || []).forEach((record) => {
    const list = groups.get(record.sectionId);
    if (list) list.push(record);
    else groups.set(record.sectionId, [record]);
  });
  return groups;
}

function scoreRows(assessments, studentId) {
  return assessments.map((assessment) => {
    const entry = (assessment.scores || []).find((item) => item.studentId === studentId);
    return {
      title: assessment.title || assessment.name || 'Untitled',
      score: entry?.score ?? null,
      maxScore: assessment.maxScore ?? null,
      ...(assessment.optional && { optional: true }),
    };
  });
}

function attendanceFor(records, studentId) {
  const counts = { present: 0, excused: 0, absent: 0, noClass: 0 };
  records.forEach((record) => {
    const status = record.records?.[studentId]
      || record.entries?.find((entry) => entry.studentId === studentId)?.status
      || (record.status === 'no_class' ? 'no_class' : null);
    if (status === 'present') counts.present += 1;
    else if (status === 'excuse') counts.excused += 1;
    else if (status === 'absent') counts.absent += 1;
    else if (status === 'no_class') counts.noClass += 1;
  });
  const effectiveDays = Math.max(0, records.length - counts.noClass);
  return {
    ...counts,
    totalDays: records.length,
    attendanceRate: effectiveDays > 0
      ? round(((counts.present + counts.excused * 0.5) / effectiveDays) * 100, 1)
      : null,
  };
}

/**
 * Snapshot of the entire workspace for the on-device model: every raw collection plus
 * computed per-student grades and per-section summaries. Only sent to Apple Intelligence.
 */
export function buildAIWorkspace({ data, recycleBin = [], getGradeSettingsForSection, isSectionArchived }) {
  const collections = {};
  Object.entries(data || {}).forEach(([key, value]) => {
    if (Array.isArray(value)) collections[key] = value;
  });

  const sections = new Map((data?.sections || []).map((item) => [item.id, item]));
  const students = new Map((data?.students || []).map((item) => [item.id, item]));
  const courses = new Map((data?.courses || []).map((item) => [item.id, item]));
  const semesters = new Map((data?.semesters || []).map((item) => [item.id, item]));
  const academicYears = new Map((data?.academicYears || []).map((item) => [item.id, item]));
  const written = groupBySection(data?.writtenAssessments);
  const activities = groupBySection(data?.performanceActivities);
  const exams = groupBySection(data?.majorExams);
  const custom = groupBySection(data?.customAssessments);
  const attendance = groupBySection(data?.attendanceRecords);

  const studentGrades = (data?.students || []).map((student) => {
    const section = sections.get(student.sectionId);
    const course = courses.get(section?.courseId);
    const sectionWritten = written.get(student.sectionId) || [];
    const sectionActivities = activities.get(student.sectionId) || [];
    const sectionExams = exams.get(student.sectionId) || [];
    const sectionCustom = custom.get(student.sectionId) || [];
    const sectionAttendance = attendance.get(student.sectionId) || [];

    const row = {
      studentId: student.id,
      studentNumber: student.studentNumber || null,
      name: `${student.lastName || ''}, ${student.firstName || ''}`.trim(),
      sectionId: student.sectionId || null,
      sectionName: section?.name || null,
      courseName: course?.name || null,
      archived: Boolean(section && isSectionArchived?.(section.id)),
      remarkSetting: student.remark || 'active',
      attendance: attendanceFor(sectionAttendance, student.id),
      written: scoreRows(sectionWritten, student.id),
      activities: scoreRows(sectionActivities, student.id),
      majorExams: scoreRows(sectionExams, student.id),
      custom: scoreRows(sectionCustom, student.id),
    };

    try {
      const result = computeFinalGrade(student.id, {
        writtenAssessments: sectionWritten,
        performanceActivities: sectionActivities,
        attendanceRecords: sectionAttendance,
        majorExams: sectionExams,
        customAssessments: sectionCustom,
      }, getGradeSettingsForSection?.(student.sectionId));
      const remark = resolveStudentRemark(student, result);
      return {
        ...row,
        status: remark.code,
        statusReason: remark.reason,
        gradePoint: round(result.gradePoint),
        percentage: round(result.percentage),
        categories: (result.components?.categories || []).map((category) => ({
          name: category.name,
          weight: category.weight,
          weightedScore: round(category.weightedScore),
          rating: round(category.rating),
        })),
        missingItems: result.missingItems || [],
      };
    } catch {
      return { ...row, status: 'UNKNOWN', statusReason: 'Grade could not be computed' };
    }
  });

  const overallRanks = computeStudentRanks(
    studentGrades
      .filter((row) => !row.archived)
      .map((row) => ({ student: { id: row.studentId, remark: row.remarkSetting }, percentage: row.percentage ?? null }))
  );
  const sectionRanks = new Map();
  groupBySection(studentGrades).forEach((rows, sectionId) => {
    sectionRanks.set(sectionId, computeStudentRanks(
      rows.map((row) => ({ student: { id: row.studentId, remark: row.remarkSetting }, percentage: row.percentage ?? null }))
    ));
  });
  studentGrades.forEach((row) => {
    row.overallRank = overallRanks.get(row.studentId) ?? null;
    row.sectionRank = sectionRanks.get(row.sectionId)?.get(row.studentId) ?? null;
  });

  const sectionSummaries = (data?.sections || []).map((section) => {
    const course = courses.get(section.courseId);
    const semester = semesters.get(course?.semesterId);
    const rows = studentGrades.filter((row) => row.sectionId === section.id);
    const graded = rows.filter((row) => row.gradePoint != null);
    const countStatus = (code) => rows.filter((row) => row.status === code).length;
    return {
      sectionId: section.id,
      sectionName: section.name,
      courseName: course?.name || null,
      semesterName: semester?.name || null,
      academicYearName: academicYears.get(semester?.academicYearId)?.name || null,
      archived: Boolean(isSectionArchived?.(section.id)),
      students: rows.length,
      graded: graded.length,
      averageGradePoint: graded.length
        ? round(graded.reduce((sum, row) => sum + row.gradePoint, 0) / graded.length)
        : null,
      passed: countStatus('PASSED'),
      failed: countStatus('FAILED'),
      incomplete: countStatus('INC'),
      dropped: countStatus('DRP') + countStatus('UD'),
    };
  });

  const attendanceLog = [];
  (data?.attendanceRecords || []).forEach((record) => {
    const sectionName = sections.get(record.sectionId)?.name || null;
    if (record.status === 'no_class') {
      attendanceLog.push({ date: record.date, sectionName, studentName: null, status: 'no_class' });
      return;
    }
    const statuses = { ...Object.fromEntries((record.entries || []).map((entry) => [entry.studentId, entry.status])), ...(record.records || {}) };
    Object.entries(statuses).forEach(([studentId, status]) => {
      const student = students.get(studentId);
      attendanceLog.push({
        date: record.date,
        sectionName,
        studentId,
        studentName: student ? `${student.lastName || ''}, ${student.firstName || ''}`.trim() : null,
        status,
      });
    });
  });

  const assessmentScores = [];
  [
    ['written', data?.writtenAssessments],
    ['activity', data?.performanceActivities],
    ['majorExam', data?.majorExams],
    ['custom', data?.customAssessments],
  ].forEach(([type, assessments]) => {
    (assessments || []).forEach((assessment) => {
      const sectionName = sections.get(assessment.sectionId)?.name || null;
      (assessment.scores || []).forEach((entry) => {
        const student = students.get(entry.studentId);
        const score = entry.score ?? null;
        const maxScore = assessment.maxScore ?? null;
        const rating = computeRating(score, maxScore);
        assessmentScores.push({
          assessmentTitle: assessment.title || assessment.name || 'Untitled',
          type,
          sectionName,
          studentId: entry.studentId,
          studentName: student ? `${student.lastName || ''}, ${student.firstName || ''}`.trim() : null,
          score,
          maxScore,
          percentage: score != null && maxScore ? round((score / maxScore) * 100, 1) : null,
          rating,
          result: rating == null ? 'not graded' : rating <= 3 ? 'passing' : 'failing',
        });
      });
    });
  });

  const label = (student) => `${student.lastName || ''}, ${student.firstName || ''}`.trim();
  const titleOf = (item) => item.title || item.name || 'Untitled';
  const itemsFor = (sectionId) => [written, activities, exams, custom].flatMap((group) => group.get(sectionId) || []);

  const sectionSheets = sectionSummaries.map((summary) => {
    const section = sections.get(summary.sectionId);
    const rows = studentGrades
      .filter((row) => row.sectionId === summary.sectionId)
      .sort((x, y) => x.name.localeCompare(y.name));
    const items = itemsFor(summary.sectionId).map((item) => `${titleOf(item)} /${item.maxScore}`);
    const absences = rows
      .filter((row) => row.attendance.absent > 0)
      .sort((x, y) => y.attendance.absent - x.attendance.absent)
      .slice(0, 3)
      .map((row) => `${row.name} (${row.attendance.absent})`);
    const top = rows
      .filter((row) => row.gradePoint != null && row.status === 'PASSED')
      .sort((x, y) => x.gradePoint - y.gradePoint)
      .slice(0, 3)
      .map((row) => `${row.name} (${row.gradePoint.toFixed(2)})`);
    const missing = rows
      .filter((row) => row.missingItems?.length && row.status !== 'DRP' && row.status !== 'UD')
      .map((row) => {
        const blank = [...row.written, ...row.activities, ...row.majorExams, ...row.custom]
          .filter((item) => item.score == null && !item.optional)
          .map((item) => item.title);
        return blank.length ? `${row.name} (${blank.join(', ')})` : null;
      })
      .filter(Boolean);
    const heading = [
      `${summary.sectionName} (${summary.courseName || 'no course'})${summary.archived ? ' [archived, view only]' : ''}`,
      scheduleText(section?.schedule),
      section?.room,
    ].filter(Boolean).join(', ');
    const counts = `${summary.students} students, ${summary.passed} passed, ${summary.failed} failed, ${summary.incomplete} incomplete, ${summary.dropped} dropped`;
    return {
      sectionId: summary.sectionId,
      sectionName: summary.sectionName,
      archived: summary.archived,
      summary: [
        `${heading}: ${counts}${summary.averageGradePoint != null ? `, average ${summary.averageGradePoint.toFixed(2)}` : ''}.`,
        top.length ? `  Top: ${top.join('; ')}.` : '',
        absences.length ? `  Most absences: ${absences.join('; ')}.` : '',
        `  Students with missing scores: ${missing.length ? `${missing.slice(0, 8).join('; ')}${missing.length > 8 ? ` and ${missing.length - 8} more` : ''}` : 'none'}.`,
        items.length ? `  Scored items (titles only): ${items.slice(-8).join(', ')}.` : '',
      ].filter(Boolean).join('\n'),
      text: [
        `${heading}: ${counts}.`,
        items.length ? `Items: ${items.join(', ')}.` : 'No scored items yet.',
        'Student | rating status | absences | missing',
        ...rows.map((row) => `${row.name} | ${row.gradePoint != null ? row.gradePoint.toFixed(2) : '-'} ${row.status} | ${row.attendance.absent} | ${(row.missingItems || []).length || ''}`),
      ].join('\n'),
    };
  });

  const studentSheets = studentGrades.map((row) => {
    const scores = [...row.written, ...row.activities, ...row.majorExams, ...row.custom]
      .map((item) => `${item.title} ${item.score ?? 'missing'}/${item.maxScore}`);
    const { present, excused, absent } = row.attendance;
    return {
      name: row.name,
      studentNumber: row.studentNumber,
      sectionName: row.sectionName,
      text: `${row.name} (${row.studentNumber || 'no number'}), ${row.sectionName || 'no section'}. Rating ${row.gradePoint != null ? row.gradePoint.toFixed(2) : 'none'} ${row.status}. Attendance: ${present} present, ${excused} excused, ${absent} absent. Scores: ${scores.join('; ') || 'none'}.`,
    };
  });

  // Students carry only a section id; add the names the model searches by.
  collections.students = (data?.students || []).map((student) => {
    const section = sections.get(student.sectionId);
    return { ...student, name: label(student), sectionName: section?.name || null, courseName: courses.get(section?.courseId)?.name || null };
  });
  // Settings stored as single objects are readable too.
  Object.entries(data || {}).forEach(([key, value]) => {
    if (value && typeof value === 'object' && !Array.isArray(value)) collections[key] = [value];
  });

  return {
    ...collections,
    studentGrades,
    assessmentScores,
    attendanceLog,
    sectionSummaries,
    sectionSheets,
    studentSheets,
    recycleBin,
  };
}

/** Short per-class summary placed in the instructions, so common questions need no tool call. */
export function buildOverview(workspace, currentSectionId = null, limit = 2600) {
  const sheets = workspace?.sectionSheets || [];
  // The class on screen goes first: the model favours what it reads first.
  const active = sheets
    .filter((sheet) => !sheet.archived)
    .sort((x, y) => Number(y.sectionId === currentSectionId) - Number(x.sectionId === currentSectionId));
  const archived = sheets.filter((sheet) => sheet.archived).map((sheet) => sheet.sectionName);
  let text = active.map((sheet) => sheet.summary).join('\n');
  // Many classes: keep only each class's first line so the request still fits on-device.
  if (text.length > limit) text = active.map((sheet) => sheet.summary.split('\n')[0]).join('\n').slice(0, limit);
  return [
    text ? `Class summary:\n${text}` : 'There are no active classes yet.',
    archived.length ? `Archived classes: ${archived.join(', ')}.` : '',
  ].filter(Boolean).join('\n');
}
