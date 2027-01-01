// Starts a packaged eSIMS on made-up data, walks its screens and prints a PDF class record.
//   node scripts/smoke-test.mjs <path to the eSIMS executable>
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const exe = path.resolve(process.argv[2]);
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'esims-smoke-'));
const shots = path.resolve('smoke-screens');
fs.mkdirSync(shots, { recursive: true });
fs.mkdirSync(path.join(userData, 'eSIMS-Data'));

const students = ['Cruz', 'Reyes', 'Santos'].map((lastName, i) => ({ id: `s${i}`, sectionId: 'sec1', studentNumber: `2026-000${i}`, lastName, firstName: 'Sample' }));
const item = (id, title, maxScore) => [{ id, sectionId: 'sec1', title, date: '2026-11-02', maxScore, scores: students.map((s, i) => ({ studentId: s.id, score: maxScore - i })) }];
const data = {
  academicYears: [{ id: 'ay', name: '2026-2027', status: 'active' }],
  semesters: [{ id: 'sem', academicYearId: 'ay', name: '1st Semester', status: 'active' }],
  courses: [{ id: 'c1', semesterId: 'sem', name: 'Sample Course', gradingSystemId: 'default' }],
  sections: [{ id: 'sec1', courseId: 'c1', name: 'Section A', room: 'Lab 1', schedule: '' }],
  students,
  attendanceRecords: [{ id: 'att', sectionId: 'sec1', date: '2026-11-02', records: { s0: 'present', s1: 'present', s2: 'absent' } }],
  writtenAssessments: item('w1', 'Quiz 1', 20),
  performanceActivities: item('p1', 'Activity 1', 50),
  majorExams: item('m1', 'Midterm', 100),
};
fs.writeFileSync(path.join(userData, 'eSIMS-Data', 'workspace.json'), JSON.stringify({ _format: 'eSIMS-macos-workspace', _version: 1, data }));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const port = 9555;
const app = spawn(exe, [`--user-data-dir=${userData}`, `--remote-debugging-port=${port}`], { stdio: 'inherit' });
const problems = [];
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) problems.push(what);
};

try {
  let page;
  for (let i = 0; i < 120 && !page; i += 1) {
    await sleep(500);
    page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((list) => list.find((t) => t.type === 'page')).catch(() => null);
  }
  if (!page) throw new Error('The app window did not open.');

  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve) => { socket.onopen = resolve; });
  const pending = new Map();
  const errors = [];
  let id = 0;
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id) pending.get(message.id)?.(message);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') errors.push(message.params.args.map((a) => a.value ?? a.description).join(' '));
  };
  const send = (method, params = {}) => new Promise((resolve) => { pending.set(++id, resolve); socket.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => {
    const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (reply.result.exceptionDetails) throw new Error(reply.result.exceptionDetails.exception?.description);
    return reply.result.result.value;
  };
  await send('Runtime.enable');
  await evaluate("localStorage.setItem('esims-onboarding-complete:global', 'true'); location.reload()");
  await sleep(3000);

  const go = async (route) => {
    await evaluate(`history.pushState({}, '', '${route}'); dispatchEvent(new PopStateEvent('popstate'))`);
    await sleep(1000);
  };
  const screenshot = async (name) => {
    const reply = await send('Page.captureScreenshot', {});
    fs.writeFileSync(path.join(shots, `${name}.png`), Buffer.from(reply.result.data, 'base64'));
  };
  const click = (label) => evaluate(`(() => { const b = [...document.querySelectorAll('button')].filter((x) => x.textContent.trim() === '${label}' && !x.disabled).at(-1); b?.click(); return Boolean(b); })()`);

  const platform = await evaluate('window.esimsDesktop.platform');
  for (const route of ['/dashboard', '/academic-years', '/courses', '/courses/c1/sections', '/sections/sec1/students', '/students', '/students/s0', '/grading', '/grading/sec1', '/grading-settings', '/classroom-tools/sec1', '/student-grades', '/student-grades/s0', '/class-record', '/student-analytics', '/leaderboard', '/section-comparison', '/my-schedule', '/import-export', '/activity-log', '/recycle-bin', '/profile']) {
    await go(route);
    // An unknown address redirects to the dashboard, so the address must still be the one asked for.
    const [at, length] = await evaluate('[location.pathname, document.body.innerText.length]');
    check(at === route && length > 300, `screen ${route}${at === route ? '' : ` (went to ${at})`}`);
    if (['/dashboard', '/grading/sec1', '/import-export'].includes(route)) await screenshot(route.split('/')[1]);
  }

  await go('/dashboard');
  const assistant = await evaluate(`Boolean(document.querySelector('[title="AI Assistant (Apple Intelligence)"]'))`);
  check(assistant === (platform !== 'win32'), `assistant button ${platform === 'win32' ? 'hidden' : 'shown'} on ${platform}`);
  check(await evaluate(`document.body.innerText.includes('Saved on ${platform === 'win32' ? 'PC' : 'Mac'}')`), 'wording matches the computer');

  const saved = await evaluate(`(async () => {
    const desktop = window.esimsDesktop;
    const workspace = await desktop.loadWorkspace();
    const first = await desktop.saveWorkspace(workspace.data);
    const second = await desktop.saveWorkspace(workspace.data);
    const backup = await desktop.createBackup(workspace.data, 'smoke');
    return first.ok && second.ok && backup.ok && (await desktop.loadWorkspace()).data.students.length;
  })()`);
  check(saved === 3, 'saving over the workspace file and making a backup');

  await go('/class-record');
  await evaluate(`(() => { const s = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.value === 'sec1')); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, 'sec1'); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(1200);
  await screenshot('class-record');
  check(await click('PDF / Print'), 'print dialog opens');
  await sleep(500);
  check(await click('Preview'), 'preview button');
  await sleep(6000);
  const pdf = await evaluate(`(async () => {
    const frame = document.querySelector('iframe[title="Class record PDF"]');
    if (!frame) return null;
    const bytes = new Uint8Array(await (await fetch(frame.src.split('#')[0])).arrayBuffer());
    let text = '';
    bytes.forEach((b) => { text += String.fromCharCode(b); });
    return btoa(text);
  })()`);
  const buffer = pdf ? Buffer.from(pdf, 'base64') : Buffer.alloc(0);
  check(buffer.subarray(0, 4).toString() === '%PDF', `class record PDF (${buffer.length} bytes)`);
  if (buffer.length) fs.writeFileSync(path.join(shots, 'class-record.pdf'), buffer);
  await screenshot('preview');

  check(errors.length === 0, `no errors in the app${errors.length ? `: ${errors.slice(0, 3).join(' | ').slice(0, 400)}` : ''}`);
  socket.close();
} catch (error) {
  check(false, error.message);
} finally {
  app.kill();
}
process.exit(problems.length ? 1 : 0);
