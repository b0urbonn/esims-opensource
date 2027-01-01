// Turns the changes the on-device model asked for into checked, reviewable steps.
// The model only supplies names as text. Everything here is matched against the real records,
// and nothing is written until the teacher presses Apply.

import { isAfterSemester, semesterEndOf } from './semesterDates.js';
import { withScore } from './scoring.js';

const DROPPED = new Set(['dropped', 'unofficially_dropped']);

const KINDS = [
  { source: 'written', list: 'writtenAssessments', add: 'addWrittenAssessment', update: 'updateWrittenAssessment', words: /quiz|written|seatwork|assignment/i },
  { source: 'activities', list: 'performanceActivities', add: 'addPerformanceActivity', update: 'updatePerformanceActivity', words: /activit|performance|lab|project|recitation/i },
  { source: 'majorExams', list: 'majorExams', add: 'addMajorExam', update: 'updateMajorExam', words: /exam|midterm|final|prelim|major/i },
  { source: 'custom', list: 'customAssessments', add: 'addCustomAssessment', update: 'updateCustomAssessment', words: null },
];

const words = (text) => String(text || '')
  .normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const squash = (text) => words(text).join('');
const fullName = (student) => `${student.lastName || ''}, ${student.firstName || ''}`.trim();
const splitList = (text) => String(text || '').split(/[;|\n]+/).map((item) => item.trim()).filter(Boolean);
const titleOf = (item) => item.title || item.name || 'Untitled';

const isDate = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text || '') && !Number.isNaN(Date.parse(text));

export function localToday(now = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// The model sometimes gets numbers wrong, so a score limit the teacher typed wins.
export function statedMaxScore(request) {
  const text = String(request || '');
  const found = [
    ...text.matchAll(/(\d+(?:\.\d+)?)[\s-]*(?:points?|pts|items?|puntos)\b/gi),
    ...text.matchAll(/\b(?:out of|over|max(?:imum)? score(?: of)?)\s+(\d+(?:\.\d+)?)/gi),
  ].map((match) => Number(match[1]));
  return new Set(found).size === 1 ? found[0] : null;
}

function findSection(query, ctx) {
  const { data, isSectionArchived, currentSectionId } = ctx;
  const sections = data.sections || [];
  const courseName = (section) => (data.courses || []).find((course) => course.id === section.courseId)?.name || '';
  const wanted = squash(query);
  let matches = wanted ? sections.filter((section) => squash(section.name) === wanted) : sections.filter((section) => section.id === currentSectionId);
  if (!matches.length && wanted) {
    matches = sections.filter((section) => wanted.includes(squash(section.name)) || squash(`${courseName(section)} ${section.name}`).includes(wanted));
  }
  const open = matches.filter((section) => !isSectionArchived?.(section.id));
  if (!matches.length) return { problem: query ? `I can't find a section called "${query}".` : 'Which section? Say its name, for example BSIS 3A.' };
  if (!open.length) return { problem: `${matches[0].name} is archived, so it is view only.` };
  if (open.length > 1) {
    const named = open.filter((section) => squash(ctx.request).includes(squash(courseName(section))));
    if (named.length === 1) return { section: named[0] };
    return { problem: `There is more than one ${open[0].name} (${open.map(courseName).join(', ')}). Say which course.` };
  }
  return { section: open[0] };
}

function findStudent(query, students) {
  const wanted = words(query);
  if (!wanted.length) return { problem: `"${query}" is not a name.` };
  const number = String(query).trim().toLowerCase();
  const byNumber = students.filter((student) => String(student.studentNumber || '').toLowerCase() === number);
  if (byNumber.length === 1) return { student: byNumber[0] };
  const key = [...wanted].sort().join(' ');
  let matches = students.filter((student) => words(`${student.firstName} ${student.lastName}`).sort().join(' ') === key);
  if (!matches.length) {
    matches = students.filter((student) => {
      const have = words(`${student.firstName} ${student.middleName || ''} ${student.lastName}`);
      return wanted.every((word) => have.includes(word));
    });
  }
  if (matches.length === 1) return { student: matches[0] };
  if (!matches.length) return { problem: `No student called "${query}" in this section.` };
  return { problem: `"${query}" could be ${matches.map(fullName).join(' or ')}. Use the full name.` };
}

// "Cruz, Juan" is one name; "Juan, Maria" is two. Try the whole text first.
function findStudents(text, students, problems) {
  return splitList(text).flatMap((chunk) => {
    const whole = findStudent(chunk, students);
    if (whole.student) return [whole.student];
    const parts = chunk.split(',').map((part) => part.trim()).filter(Boolean);
    const found = parts.map((part) => findStudent(part, students).student).filter(Boolean);
    if (parts.length > 1 && found.length === parts.length) return found;
    problems.push(whole.problem);
    return [];
  });
}

const more = (lines, limit = 8) => (lines.length > limit ? [...lines.slice(0, limit), `and ${lines.length - limit} more`] : lines);

function planAttendance(action, ctx, section) {
  const problems = [];
  const notes = [];
  const students = (ctx.data.students || []).filter((student) => student.sectionId === section.id);
  const date = attendanceDate(action, ctx);
  const record = (ctx.data.attendanceRecords || []).find((item) => item.sectionId === section.id && item.date === date);
  const statuses = new Map();
  const rest = { present: 'present', absent: 'absent', excused: 'excuse', excuse: 'excuse' }[String(action.everyoneElse || '').toLowerCase()];
  if (rest) students.filter((student) => !DROPPED.has(student.remark)).forEach((student) => statuses.set(student.id, rest));
  [['present', 'present'], ['excused', 'excuse'], ['absent', 'absent']].forEach(([field, status]) => {
    findStudents(action[field], students, problems).forEach((student) => statuses.set(student.id, status));
  });
  if (!record && isAfterSemester(ctx.data, section.id, date)) return { title: `Attendance · ${section.name}`, details: [], notes, problems: [`The semester ended on ${semesterEndOf(ctx.data, section.id)}, so there is no class to mark on ${date}.`] };
  if (record?.status === 'no_class') return { title: `Attendance · ${section.name}`, details: [], notes, problems: [`${date} is marked "No class". Change that on the attendance page first.`] };

  const before = { ...Object.fromEntries((record?.entries || []).map((entry) => [entry.studentId, entry.status])), ...(record?.records || {}) };
  const changed = [...statuses].filter(([id, status]) => before[id] && before[id] !== status).length;
  if (changed) notes.push(`This changes ${changed} mark${changed === 1 ? '' : 's'} already saved for that date.`);

  const named = (status) => students.filter((student) => statuses.get(student.id) === status).map(fullName);
  const details = [`Date: ${date}`];
  if (named('present').length) details.push(`Present: ${named('present').length}`);
  if (named('absent').length) details.push(`Absent: ${more(named('absent')).join('; ')}`);
  if (named('excuse').length) details.push(`Excused: ${more(named('excuse')).join('; ')}`);
  if (!statuses.size && !problems.length) problems.push('I could not tell who to mark. Say who is present, absent or excused.');

  return {
    title: `Attendance · ${section.name}`,
    details: statuses.size ? details : [],
    notes,
    problems,
    run: statuses.size ? (api) => {
      const records = { ...before, ...Object.fromEntries(statuses) };
      const entries = Object.entries(records).map(([studentId, status]) => ({ studentId, status }));
      return record
        ? api.updateAttendanceRecord(record.id, { records, entries }) !== null
        : api.addAttendanceRecord({ sectionId: section.id, date, records, entries }) !== null;
    } : null,
  };
}

function gradingChoices(categories) {
  return (categories || [])
    .flatMap((category) => (category.subcategories?.length ? category.subcategories : [category]))
    .filter((category) => category.type !== 'attendance' && category.source !== 'attendance');
}

function findCategory(action, categories) {
  const choices = gradingChoices(categories);
  const singular = (text) => squash(text).replace(/(zes|s)$/, '');
  for (const query of [action.category, action.title]) {
    if (!query) continue;
    const exact = choices.filter((category) => singular(category.name) === singular(query));
    if (exact.length === 1) return { category: exact[0] };
    const partial = choices.filter((category) => squash(category.name).includes(singular(query)) || squash(query).includes(singular(category.name)));
    if (partial.length === 1) return { category: partial[0] };
    const kind = KINDS.find((item) => item.words?.test(query));
    const bySource = kind ? choices.filter((category) => category.source === kind.source) : [];
    if (bySource.length === 1) return { category: bySource[0] };
  }
  return { problem: `Which grading category? This class has: ${choices.map((category) => category.name).join(', ') || 'none'}.` };
}

function planAssessment(action, ctx, section, key) {
  const title = String(action.title || '').trim();
  const heading = `New item · ${section.name}`;
  const problems = [];
  const notes = [];
  const found = findCategory(action, ctx.getCategories(section.id));
  if (found.problem) problems.push(found.problem);
  if (!title) problems.push('What should it be called?');
  if (title && ctx.items.some((item) => item.sectionId === section.id && squash(item.title) === squash(title))) {
    problems.push(`${section.name} already has "${title}".`);
  }
  let maxScore = Number.parseFloat(action.maxScore);
  const stated = statedMaxScore(ctx.request);
  if (stated && ctx.assessmentCount === 1 && stated !== maxScore) maxScore = stated;
  if (!(maxScore > 0)) problems.push('How many points is it?');
  if (problems.length) return { title: heading, details: [], notes, problems };

  const { category } = found;
  const kind = KINDS.find((item) => item.source === category.source) || KINDS.at(-1);
  const date = isDate(action.date) ? action.date : ctx.today;
  ctx.items.push({ sectionId: section.id, title, maxScore, kind, ref: key, scores: [] });

  return {
    title: heading,
    details: [`${title} (${category.name})`, `Highest score: ${maxScore}`, `Date: ${date}`],
    notes,
    problems,
    run: (api, refs) => {
      const payload = kind.source === 'custom'
        ? { name: title, date, maxScore, sectionId: section.id, categoryId: category.id, scores: [] }
        : { title, date, maxScore, sectionId: section.id, scores: [] };
      const created = api[kind.add](payload);
      if (!created) return false;
      refs[key] = created.id;
      return true;
    },
  };
}

function planScores(action, ctx, section) {
  const problems = [];
  const notes = [];
  const heading = `Scores · ${section.name}`;
  const inSection = ctx.items.filter((item) => item.sectionId === section.id);
  const wanted = squash(action.assessment);
  let matches = inSection.filter((item) => squash(item.title) === wanted);
  if (!matches.length && wanted) matches = inSection.filter((item) => squash(item.title).includes(wanted));
  if (matches.length !== 1) {
    const problem = matches.length
      ? `"${action.assessment}" could be ${matches.map((item) => item.title).join(' or ')}.`
      : `${section.name} has no "${action.assessment || 'item'}". Add it first.`;
    return { title: heading, details: [], notes, problems: [problem] };
  }
  const item = matches[0];
  if (item.locked) return { title: heading, details: [], notes, problems: [`${item.title} is locked. Unlock it on the grading page first.`] };

  const students = (ctx.data.students || []).filter((student) => student.sectionId === section.id);
  const scores = new Map();
  const details = [];
  splitList(action.scores).forEach((pair) => {
    const match = pair.match(/^(.*?)\s*(?:=|:|\s)\s*(\d+(?:\.\d+)?)(?:\s*\/\s*\d+)?$/);
    if (!match) {
      problems.push(`I could not read a score from "${pair}".`);
      return;
    }
    const [, name, value] = match;
    const found = findStudents(name, students, problems);
    if (found.length !== 1) return;
    const score = Number(value);
    if (score > item.maxScore) {
      problems.push(`${fullName(found[0])}: ${score} is higher than the maximum of ${item.maxScore}.`);
      return;
    }
    const old = item.scores.find((entry) => entry.studentId === found[0].id)?.score;
    scores.set(found[0].id, score);
    details.push(`${fullName(found[0])}: ${score}/${item.maxScore}${old != null && old !== score ? ` (was ${old})` : ''}`);
  });
  if (!scores.size && !problems.length) problems.push('Which students and what scores?');

  return {
    title: `${item.title} · ${section.name}`,
    details: more(details, 12),
    notes,
    problems,
    run: scores.size ? (api, refs) => {
      const id = item.id || refs[item.ref];
      if (!id) return false;
      const merged = item.scores.map((entry) => (scores.has(entry.studentId) ? withScore(entry, scores.get(entry.studentId)) : entry));
      const known = new Set(item.scores.map((entry) => entry.studentId));
      scores.forEach((score, studentId) => { if (!known.has(studentId)) merged.push({ studentId, score }); });
      return api[item.kind.update](id, { scores: merged }) !== null;
    } : null,
  };
}

function parseNewStudents(text) {
  const people = [];
  splitList(text).forEach((chunk) => {
    if (/^[\d-]+$/.test(chunk) && people.length) {
      people.at(-1).studentNumber = chunk;
      return;
    }
    const number = chunk.match(/\(?\b(\d[\d-]{3,})\)?\s*$/)?.[1] || '';
    const name = chunk.replace(/\(?\b\d[\d-]{3,}\)?\s*$/, '').trim();
    let lastName;
    let firstName;
    if (name.includes(',')) {
      [lastName, firstName] = name.split(',').map((part) => part.trim());
    } else {
      const parts = name.split(/\s+/);
      // Filipino surnames such as "Dela Cruz" or "De los Santos" keep their particle.
      let start = parts.findIndex((part, index) => index > 0 && /^(de|del|dela|delos|san|santa|sta\.?)$/i.test(part));
      if (start < 0) start = parts.length - 1;
      firstName = parts.slice(0, start).join(' ');
      lastName = parts.slice(start).join(' ');
    }
    people.push({ firstName: firstName || '', lastName: lastName || '', studentNumber: number, raw: chunk });
  });
  return people;
}

function planStudents(action, ctx, section) {
  const problems = [];
  const notes = [];
  const existing = (ctx.data.students || []).filter((student) => student.sectionId === section.id);
  const taken = new Set(existing.map((student) => squash(fullName(student))));
  const fresh = parseNewStudents(action.students).filter((person) => {
    if (!person.firstName || !person.lastName) {
      problems.push(`"${person.raw}" needs both a first and a last name.`);
      return false;
    }
    const key = squash(`${person.lastName} ${person.firstName}`);
    if (taken.has(key)) {
      notes.push(`${person.lastName}, ${person.firstName} is already in ${section.name}, so they are skipped.`);
      return false;
    }
    taken.add(key);
    return true;
  });
  if (!fresh.length && !problems.length && !notes.length) problems.push('Who should be added?');
  ctx.data = {
    ...ctx.data,
    students: [...(ctx.data.students || []), ...fresh.map((person, index) => ({ id: `new-${section.id}-${index}`, sectionId: section.id, ...person }))],
  };

  return {
    title: `Add students · ${section.name}`,
    details: more(fresh.map((person) => `${person.lastName}, ${person.firstName}${person.studentNumber ? ` (${person.studentNumber})` : ''}`), 12),
    notes,
    problems,
    run: fresh.length ? (api) => fresh.every(({ firstName, lastName, studentNumber }) => (
      api.addStudent({ sectionId: section.id, firstName, lastName, middleName: '', studentNumber, gender: '', email: '', contact: '', address: '' }) !== null
    )) : null,
  };
}

const PLANNERS = {
  markAttendance: planAttendance,
  addAssessment: planAssessment,
  recordScores: planScores,
  addStudents: planStudents,
};

// New items and students come first so later steps in the same request can refer to them.
const ORDER = ['addStudents', 'addAssessment', 'markAttendance', 'recordScores'];

const attendanceDate = (action, ctx) => (
  !/\b(today|ngayon)\b/i.test(ctx.request || '') && isDate(action.date) ? action.date : ctx.today
);

// The model often prepares one change per student. Each plan starts from what is saved now, so two for
// the same date or item would overwrite each other: join them into one.
function joinRepeats(actions, ctx) {
  const joined = [];
  const byKey = new Map();
  actions.forEach((action) => {
    const section = findSection(action.section, ctx).section;
    let key = null;
    if (section && action.type === 'markAttendance') key = `attendance:${section.id}:${attendanceDate(action, ctx)}`;
    if (section && action.type === 'recordScores') {
      const wanted = squash(action.assessment);
      const inSection = ctx.items.filter((item) => item.sectionId === section.id);
      const exact = inSection.filter((item) => squash(item.title) === wanted);
      const matches = exact.length || !wanted ? exact : inSection.filter((item) => squash(item.title).includes(wanted));
      key = `scores:${section.id}:${matches.length === 1 ? squash(matches[0].title) : wanted}`;
    }
    const earlier = key && byKey.get(key);
    if (!earlier) {
      const copy = { ...action };
      joined.push(copy);
      if (key) byKey.set(key, copy);
      return;
    }
    ['present', 'absent', 'excused', 'scores'].forEach((field) => {
      if (action[field]) earlier[field] = [earlier[field], action[field]].filter(Boolean).join('; ');
    });
    if (!earlier.everyoneElse) earlier.everyoneElse = action.everyoneElse;
  });
  return joined;
}

export function planActions(actions, context) {
  const { data } = context;
  const ctx = {
    ...context,
    today: context.today || localToday(),
    assessmentCount: (actions || []).filter((action) => action.type === 'addAssessment').length,
    items: KINDS.flatMap((kind) => (data[kind.list] || []).map((item) => ({
      id: item.id, sectionId: item.sectionId, title: titleOf(item), maxScore: Number(item.maxScore), locked: item.locked, scores: item.scores || [], kind,
    }))),
  };
  return joinRepeats((actions || []).filter((action) => PLANNERS[action.type]), ctx)
    .sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type))
    .map((action, index) => {
      const found = findSection(action.section, ctx);
      if (found.problem) return { title: 'Needs more detail', details: [], notes: [], problems: [found.problem] };
      return PLANNERS[action.type](action, ctx, found.section, `step-${index}`);
    });
}

// Runs every step that can run. `api` is the app's own data functions, so undo and
// the view-only rule for archived classes work exactly as they do by hand.
export function applyPlan(steps, api) {
  const refs = {};
  return steps.map((step) => ({ ...step, done: step.run ? Boolean(step.run(api, refs)) : false }));
}

// The small model often says it saved something when it did not.
export function claimsAChange(text) {
  return /\b(i(?:'|’)?ve|i have|i)\s+(added|marked|recorded|created|updated|saved|deleted|removed)\b|\b(has|have) been (added|marked|recorded|created|updated|saved|deleted|removed)\b|\b(na-?(idagdag|dagdag|mark|record|save|lagay)\s?na)\b/i.test(String(text || ''));
}

// Whether a message is an order to change the records, as opposed to a question or a writing request.
export function asksForChange(text, sectionNames = []) {
  const message = String(text || '').trim();
  if (/\?\s*$/.test(message) || /^(who|what|how|when|where|why|which|sino|ano|ilan|kailan|bakit|paano)\b/i.test(message)) return false;
  if (/\b(record|mark|enter|input|markahan|i-?record|i-?mark)\b/i.test(message)) return true;
  if (!/\b(add|create|put|set|take|idagdag|ilagay|i-?add|mag-?add|i-?lagay)\b/i.test(message)) return false;
  return /\b(present|absent|excused|attendance|scores?|students?|points?|pts)\b/i.test(message)
    || sectionNames.some((name) => squash(message).includes(squash(name)));
}
