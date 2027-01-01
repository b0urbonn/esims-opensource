import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Edit2, Info, MapPin, Plus, Trash2, Calendar, ArrowRight, Users } from '../icons';
import { useData } from '../context/DataContext';
import SchedulePicker, { formatScheduleDisplay, getScheduleSlots } from '../components/SchedulePicker';
import Modal from '../components/Modal';
import ConfirmModal from '../components/ConfirmModal';
import { useToast } from '../components/Toast';
import { EmptyState, Reveal } from '../components/ui/DesignPrimitives';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_FULL = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };

function generateTimeSlots() {
  const slots = [];
  for (let hour = 6; hour <= 19; hour += 1) {
    slots.push(`${String(hour).padStart(2, '0')}:00`);
    if (hour < 19) slots.push(`${String(hour).padStart(2, '0')}:30`);
  }
  return slots;
}

const TIME_SLOTS = generateTimeSlots();

function fmt12(time) {
  const [hour, minute] = time.split(':').map(Number);
  const period = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
}

function addMins(time, mins) {
  const [hour, minute] = time.split(':').map(Number);
  const total = hour * 60 + minute + mins;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function parseScheduleObj(value) {
  if (!value) return {};
  if (typeof value === 'object' && !Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

const COLORS = [
  { bg: 'bg-blue-500 dark:bg-blue-600', text: 'text-white', label: 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300' },
  { bg: 'bg-emerald-500 dark:bg-emerald-600', text: 'text-white', label: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300' },
  { bg: 'bg-violet-500 dark:bg-violet-600', text: 'text-white', label: 'bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300' },
  { bg: 'bg-amber-500 dark:bg-amber-600', text: 'text-white', label: 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300' },
  { bg: 'bg-rose-500 dark:bg-rose-600', text: 'text-white', label: 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300' },
  { bg: 'bg-cyan-500 dark:bg-cyan-600', text: 'text-white', label: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/50 dark:text-cyan-300' },
  { bg: 'bg-orange-500 dark:bg-orange-600', text: 'text-white', label: 'bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-300' },
  { bg: 'bg-pink-500 dark:bg-pink-600', text: 'text-white', label: 'bg-pink-100 text-pink-700 dark:bg-pink-900/50 dark:text-pink-300' },
  { bg: 'bg-teal-500 dark:bg-teal-600', text: 'text-white', label: 'bg-teal-100 text-teal-700 dark:bg-teal-900/50 dark:text-teal-300' },
  { bg: 'bg-indigo-500 dark:bg-indigo-600', text: 'text-white', label: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300' },
];

const PERSONAL_COLOR = { bg: 'bg-slate-700 dark:bg-slate-600', text: 'text-white', label: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200' };
const EMPTY_PERSONAL_FORM = { title: '', location: '', notes: '', schedule: '{}' };

function SelectedSchedulePanel({ entry, title, scheduleText, onEditSection, onEditPersonal, onRemove }) {
  return (
    <section className="hero-ink min-h-[540px] rounded-[24px] p-6 flex flex-col justify-between" aria-live="polite">
      <div>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow text-emerald-400">Selected Time Block</p>
            <h2 className="mt-1.5 text-[22px] font-bold tracking-[-0.02em] text-white leading-snug">{title}</h2>
          </div>
          <span className={`mt-1 h-3.5 w-3.5 shrink-0 rounded-full ring-4 ring-white/10 ${entry.color.bg}`} aria-hidden="true" />
        </div>

        <div className="mt-5 rounded-[16px] bg-white/[0.06] p-4 border border-white/10">
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-300/80">Weekly Slots</p>
          <p className="mt-1.5 text-sm leading-6 text-slate-200">{scheduleText || 'No time selected'}</p>
        </div>

        <div className="mt-4 grid gap-2.5">
          {entry.kind === 'section' ? (
            <>
              <div className="flex items-center justify-between rounded-[14px] bg-white/[0.05] px-4 py-3 text-sm">
                <span className="text-slate-400 flex items-center gap-2"><Users className="h-4 w-4 text-emerald-400" /> Enrolled</span>
                <span className="font-mono font-bold text-white">{entry.studentCount} learners</span>
              </div>
              <div className="flex items-center justify-between rounded-[14px] bg-white/[0.05] px-4 py-3 text-sm">
                <span className="text-slate-400 flex items-center gap-2"><MapPin className="h-4 w-4 text-emerald-400" /> Room</span>
                <span className="font-semibold text-white">{entry.room || 'Unassigned'}</span>
              </div>
            </>
          ) : (
            <>
              {entry.location && (
                <div className="flex items-center justify-between rounded-[14px] bg-white/[0.05] px-4 py-3 text-sm">
                  <span className="text-slate-400 flex items-center gap-2"><MapPin className="h-4 w-4 text-emerald-400" /> Location</span>
                  <span className="font-semibold text-white">{entry.location}</span>
                </div>
              )}
              {entry.notes && (
                <div className="rounded-[14px] bg-white/[0.05] px-4 py-3 text-xs leading-relaxed text-slate-300">
                  {entry.notes}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <div className="mt-6 space-y-2.5 pt-4 border-t border-white/10">
        {entry.kind === 'section' ? (
          <>
            <Link
              to={`/grading/${entry.id}`}
              className="btn-brand !rounded-full w-full inline-flex items-center justify-center gap-2 text-xs"
            >
              <span>Open Class Grading</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <button
              type="button"
              className="w-full rounded-full py-2.5 px-4 text-xs font-semibold bg-white/10 hover:bg-white/15 text-white transition inline-flex items-center justify-center gap-2 cursor-pointer"
              onClick={onEditSection}
            >
              <Edit2 className="h-3.5 w-3.5" aria-hidden="true" /> Edit section schedule
            </button>
          </>
        ) : (
          <div className="flex flex-col gap-2">
            <button type="button" className="btn-brand !rounded-full w-full inline-flex items-center justify-center gap-2 text-xs" onClick={onEditPersonal}>
              <Edit2 className="h-3.5 w-3.5" aria-hidden="true" /> Edit schedule
            </button>
            <button type="button" className="w-full rounded-full py-2.5 px-4 text-xs font-semibold bg-red-500/20 hover:bg-red-500/30 text-red-200 transition inline-flex items-center justify-center gap-2 cursor-pointer" onClick={onRemove}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove block
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

function EmptySelectionPanel({ todayDay, todayBlocks, onSelectEntry }) {
  return (
    <aside
      className="flex min-h-[540px] flex-col justify-between rounded-[24px] p-6"
      style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="eyebrow" style={{ color: 'var(--brand)' }}>Today&apos;s Agenda</p>
            <h2 className="mt-1 text-[20px] font-bold tracking-[-0.02em]" style={{ color: 'var(--ink)' }}>
              {DAY_FULL[todayDay]}
            </h2>
          </div>
          <span className="badge-mono text-[11px]">{todayBlocks.length} block{todayBlocks.length !== 1 ? 's' : ''}</span>
        </div>

        {todayBlocks.length > 0 ? (
          <div className="mt-4 space-y-2">
            {todayBlocks.map((block) => (
              <button
                key={block.id}
                type="button"
                onClick={() => onSelectEntry(block.id)}
                className="w-full text-left rounded-[16px] p-3.5 transition flex items-center justify-between gap-3 cursor-pointer"
                style={{ backgroundColor: 'var(--tint-soft)' }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className={`h-8 w-1.5 shrink-0 rounded-full ${block.color.bg}`} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold" style={{ color: 'var(--ink)' }}>
                      {block.kind === 'personal' ? block.title : block.courseName}
                    </p>
                    <p className="truncate text-xs mt-0.5" style={{ color: 'var(--muted)' }}>
                      {block.kind === 'personal' ? (block.location || 'Personal block') : `${block.sectionName}${block.room ? ` · ${block.room}` : ''}`}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0" style={{ color: 'var(--muted)' }} />
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-6 rounded-[18px] p-6 text-center" style={{ backgroundColor: 'var(--tint-soft)' }}>
            <CalendarClock className="mx-auto h-8 w-8" style={{ color: 'var(--brand)' }} aria-hidden="true" />
            <p className="mt-3 text-sm font-bold" style={{ color: 'var(--ink)' }}>Clear schedule today</p>
            <p className="mt-1 text-xs leading-5" style={{ color: 'var(--muted)' }}>
              Click any block on the weekly grid to inspect class details, rooms, or edit time slots.
            </p>
          </div>
        )}
      </div>

      <p className="mt-6 pt-4 text-[11px] text-center" style={{ borderTop: '1px solid var(--line)', color: 'var(--muted)' }}>
        Tip: Click any colored block on the grid to view quick grading links or edit slots.
      </p>
    </aside>
  );
}

function ScheduleDetailModalContent({ entry, title, scheduleText, onEditSection, onEditPersonal, onRemove }) {
  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow text-teal-600 dark:text-teal-400">Selected schedule</p>
          <h2 className="mt-1 text-xl font-bold text-slate-950 dark:text-white">{title}</h2>
        </div>
        <span className={`h-3 w-3 shrink-0 rounded-full ${entry.color.bg}`} aria-hidden="true" />
      </div>
      <p className="text-sm leading-6 text-slate-600 dark:text-slate-300"><span className="font-semibold text-slate-900 dark:text-white">Time:</span> {scheduleText || 'No time selected'}</p>
      <div className="space-y-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
        {entry.kind === 'section' ? (
          <><p><span className="text-slate-400 dark:text-slate-500">Students:</span> {entry.studentCount}</p><p><span className="text-slate-400 dark:text-slate-500">Room:</span> {entry.room || 'Not assigned'}</p><p><span className="text-slate-400 dark:text-slate-500">Type:</span> Course section</p></>
        ) : (
          <><p><span className="text-slate-400 dark:text-slate-500">Type:</span> Other schedule</p>{entry.location && <p className="flex items-center gap-1.5"><MapPin className="h-4 w-4 text-teal-600" aria-hidden="true" />{entry.location}</p>}{entry.notes && <p className="text-slate-500 dark:text-slate-400">{entry.notes}</p>}</>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {entry.kind === 'section' ? <button type="button" className="btn-primary inline-flex items-center gap-2" onClick={onEditSection}><Edit2 className="h-4 w-4" aria-hidden="true" /> Edit section schedule</button> : <><button type="button" className="btn-primary inline-flex items-center gap-2" onClick={onEditPersonal}><Edit2 className="h-4 w-4" aria-hidden="true" /> Edit schedule</button><button type="button" className="btn-danger inline-flex items-center gap-2" onClick={onRemove}><Trash2 className="h-4 w-4" aria-hidden="true" /> Remove</button></>}
      </div>
    </div>
  );
}

export default function MySchedule() {
  const { data, updateSection, addPersonalSchedule, updatePersonalSchedule, deletePersonalSchedule, isSectionArchived } = useData();
  const { addToast } = useToast();
  const [selectedSemId, setSelectedSemId] = useState('');
  const [selectedEntryId, setSelectedEntryId] = useState(null);
  const [sectionScheduleModal, setSectionScheduleModal] = useState(null);
  const [sectionSchedule, setSectionSchedule] = useState('{}');
  const [sectionScheduleRoom, setSectionScheduleRoom] = useState('');
  const [personalModal, setPersonalModal] = useState(null);
  const [personalForm, setPersonalForm] = useState(EMPTY_PERSONAL_FORM);
  const [deletePersonalId, setDeletePersonalId] = useState(null);

  const academicYears = useMemo(() => (data.academicYears || []).filter((year) => year.status !== 'archived'), [data.academicYears]);
  const activeAcademicYearIds = useMemo(() => new Set(academicYears.map((year) => year.id)), [academicYears]);
  const activeSemesters = useMemo(
    () => (data.semesters || []).filter((semester) => (
      semester.status !== 'archived' && (!semester.academicYearId || activeAcademicYearIds.has(semester.academicYearId))
    )),
    [data.semesters, activeAcademicYearIds]
  );
  const semId = activeSemesters.some((semester) => semester.id === selectedSemId)
    ? selectedSemId
    : (activeSemesters[0]?.id || '');
  const selectedSem = activeSemesters.find((semester) => semester.id === semId);
  const selectedAY = selectedSem ? academicYears.find((year) => year.id === selectedSem.academicYearId) : null;
  const semCourses = useMemo(() => (semId ? data.courses.filter((course) => course.semesterId === semId) : []), [data.courses, semId]);

  const sectionEntries = useMemo(() => {
    const entries = [];
    let colorIndex = 0;
    for (const course of semCourses) {
      for (const section of data.sections.filter((item) => item.courseId === course.id && !isSectionArchived(item.id))) {
        const schedObj = parseScheduleObj(section.schedule);
        entries.push({ id: section.id, kind: 'section', courseName: course.name, sectionName: section.name, room: section.room, schedObj, hasSchedule: Object.keys(schedObj).length > 0, studentCount: data.students.filter((student) => student.sectionId === section.id).length, color: COLORS[colorIndex % COLORS.length] });
        colorIndex += 1;
      }
    }
    return entries;
  }, [data.sections, data.students, isSectionArchived, semCourses]);

  const personalEntries = useMemo(() => (semId ? (data.personalSchedules || [])
    .filter((schedule) => schedule.semesterId === semId)
    .map((schedule) => {
      const schedObj = parseScheduleObj(schedule.schedule);
      return { id: `personal-${schedule.id}`, personalId: schedule.id, kind: 'personal', title: schedule.title, location: schedule.location, notes: schedule.notes, schedObj, hasSchedule: Object.keys(schedObj).length > 0, color: PERSONAL_COLOR };
    }) : []), [data.personalSchedules, semId]);

  const allEntries = useMemo(() => [...sectionEntries, ...personalEntries], [personalEntries, sectionEntries]);
  const calendarEntries = useMemo(() => allEntries.filter((entry) => entry.hasSchedule), [allEntries]);
  const selectedEntry = allEntries.find((entry) => entry.id === selectedEntryId) || null;
  const getOccupiedSchedule = (excludedId, requestedRoom = '') => {
    const slots = new Set();
    const labels = {};
    for (const entry of allEntries) {
      if (entry.id === excludedId || !entry.hasSchedule) continue;
      const entryRoom = String(entry.room || entry.location || '').trim().toLowerCase();
      const normalizedRoom = String(requestedRoom || '').trim().toLowerCase();
      if (normalizedRoom && entryRoom && normalizedRoom !== entryRoom) continue;
      const label = entry.kind === 'personal' ? `${entry.title}${entry.location ? ` (${entry.location})` : ''}` : `${entry.courseName} - ${entry.sectionName}${entry.room ? ` (${entry.room})` : ''}`;
      for (const slot of getScheduleSlots(entry.schedObj)) {
        slots.add(slot);
        labels[slot] = label;
      }
    }
    return { slots, labels };
  };
  const sectionOccupiedSchedule = useMemo(
    () => getOccupiedSchedule(sectionScheduleModal?.id, sectionScheduleRoom),
    [allEntries, sectionScheduleModal?.id, sectionScheduleRoom]
  );
  const personalOccupiedSchedule = useMemo(
    () => getOccupiedSchedule(personalModal?.id ? `personal-${personalModal.id}` : null),
    [allEntries, personalModal?.id]
  );
  const cellMap = useMemo(() => {
    const map = {};
    for (const entry of calendarEntries) {
      for (const [day, times] of Object.entries(entry.schedObj)) {
        if (!Array.isArray(times)) continue;
        for (const time of times) {
          const key = `${day}-${time}`;
          if (!map[key]) map[key] = [];
          map[key].push(entry);
        }
      }
    }
    return map;
  }, [calendarEntries]);

  const { minT, maxT } = useMemo(() => {
    let min = TIME_SLOTS.length;
    let max = 0;
    for (const key of Object.keys(cellMap)) {
      const index = TIME_SLOTS.indexOf(key.slice(key.indexOf('-') + 1));
      if (index !== -1) { min = Math.min(min, index); max = Math.max(max, index); }
    }
    return { minT: Math.max(0, min - 1), maxT: Math.min(TIME_SLOTS.length - 1, max + 1) };
  }, [cellMap]);
  const visibleSlots = Object.keys(cellMap).length > 0 ? TIME_SLOTS.slice(minT, maxT + 1) : TIME_SLOTS.slice(0, 13);
  const totalSlots = useMemo(() => {
    const keys = new Set();
    for (const entry of calendarEntries) for (const [day, times] of Object.entries(entry.schedObj)) if (Array.isArray(times)) times.forEach((time) => keys.add(`${day}-${time}`));
    return keys.size;
  }, [calendarEntries]);
  const totalHours = (totalSlots * 30 / 60).toFixed(1);
  const dayStats = useMemo(() => Object.fromEntries(DAYS.map((day) => [day, TIME_SLOTS.reduce((count, time) => count + (cellMap[`${day}-${time}`]?.length ? 1 : 0), 0)])), [cellMap]);

  const openSectionScheduleEditor = (entry) => {
    const section = data.sections.find((item) => item.id === entry.id);
    if (!section) return;
    setSectionScheduleModal({ id: section.id, title: `${entry.courseName} - ${entry.sectionName}` });
    setSectionScheduleRoom(section.room || '');
    setSectionSchedule(typeof section.schedule === 'string' ? section.schedule : JSON.stringify(section.schedule || {}));
  };
  const saveSectionSchedule = (event) => {
    event.preventDefault();
    if (!sectionScheduleModal) return;
    const conflict = [...getScheduleSlots(sectionSchedule)].some(slot => sectionOccupiedSchedule.slots.has(slot));
    if (conflict) {
      addToast('That time block is already occupied by another schedule.', 'warning');
      return;
    }
    updateSection(sectionScheduleModal.id, { schedule: sectionSchedule, room: sectionScheduleRoom.trim() });
    setSectionScheduleModal(null);
    addToast('Section schedule updated.', 'success');
  };
  const openPersonalScheduleEditor = (entry = null) => {
    if (!semId) { addToast('Create an active semester before adding a schedule.', 'warning'); return; }
    if (entry) {
      const schedule = (data.personalSchedules || []).find((item) => item.id === entry.personalId);
      setPersonalModal({ id: entry.personalId });
      setPersonalForm({ title: schedule?.title || '', location: schedule?.location || '', notes: schedule?.notes || '', schedule: typeof schedule?.schedule === 'string' ? schedule.schedule : JSON.stringify(schedule?.schedule || {}) });
      return;
    }
    setPersonalModal({ id: null });
    setPersonalForm({ ...EMPTY_PERSONAL_FORM });
  };
  const savePersonalSchedule = (event) => {
    event.preventDefault();
    if (!personalForm.title.trim()) return;
    if (Object.keys(parseScheduleObj(personalForm.schedule)).length === 0) { addToast('Select at least one day and time for this schedule.', 'warning'); return; }
    const conflict = [...getScheduleSlots(personalForm.schedule)].some(slot => personalOccupiedSchedule.slots.has(slot));
    if (conflict) { addToast('That time block is already occupied by another schedule.', 'warning'); return; }
    const payload = { ...personalForm, title: personalForm.title.trim(), semesterId: semId };
    if (personalModal?.id) { updatePersonalSchedule(personalModal.id, payload); addToast('Schedule updated.', 'success'); } else { addPersonalSchedule(payload); addToast('Schedule added.', 'success'); }
    setPersonalModal(null);
  };
  const confirmDeletePersonalSchedule = () => {
    if (!deletePersonalId) return;
    deletePersonalSchedule(deletePersonalId);
    setDeletePersonalId(null);
    setSelectedEntryId(null);
    addToast('Schedule removed.', 'success');
  };
  const handleSemesterChange = (event) => { setSelectedSemId(event.target.value); setSelectedEntryId(null); };

  const selectedScheduleText = selectedEntry ? formatScheduleDisplay(selectedEntry.schedObj) : '';
  const selectedTitle = selectedEntry?.kind === 'personal' ? selectedEntry.title : selectedEntry ? `${selectedEntry.courseName} - ${selectedEntry.sectionName}` : '';
  const todayDay = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date().getDay()];
  const todayBlocks = useMemo(
    () => calendarEntries.filter((entry) => Array.isArray(entry.schedObj?.[todayDay]) && entry.schedObj[todayDay].length > 0),
    [calendarEntries, todayDay]
  );

  return (
    <div className="workspace-page">
      <Reveal delay={0} immediate className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Weekly planner</p>
          <h1 className="mt-2 flex items-center gap-2.5 text-[34px] font-bold tracking-[-0.032em] sm:text-[40px]" style={{ color: 'var(--ink)' }}>
            <span>My Schedule</span>
          </h1>
          <p className="mt-1.5 text-[15px]" style={{ color: 'var(--muted)' }}>
            Select any time block to inspect or update your weekly teaching plan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="schedule-semester" className="sr-only">Semester</label>
          <select
            id="schedule-semester"
            className="select-field w-auto min-w-[210px] rounded-full"
            value={semId}
            onChange={handleSemesterChange}
          >
            {activeSemesters.length === 0 && <option value="">No active semesters</option>}
            {academicYears.map((year) => {
              const semesters = activeSemesters.filter((semester) => semester.academicYearId === year.id);
              if (!semesters.length) return null;
              return (
                <optgroup key={year.id} label={year.name}>
                  {semesters.map((semester) => <option key={semester.id} value={semester.id}>{semester.name}</option>)}
                </optgroup>
              );
            })}
          </select>
          <button
            type="button"
            className="btn-primary inline-flex items-center gap-2"
            onClick={() => openPersonalScheduleEditor()}
            disabled={!semId}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add schedule</span>
          </button>
        </div>
      </Reveal>

      {allEntries.length > 0 && (
        <Reveal delay={60} immediate>
          <div className="grid grid-cols-2 gap-2.5 rounded-[20px] p-2 sm:grid-cols-4" style={{ backgroundColor: 'var(--tint-soft)' }}>
            {[
              { label: 'Courses', value: semCourses.length },
              { label: 'Sections', value: sectionEntries.length },
              { label: 'Other schedules', value: personalEntries.length },
              { label: 'Hours / week', value: `${totalHours}h` },
            ].map((stat) => (
              <div key={stat.label} className="rounded-[16px] p-3.5 text-center" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
                <p className="font-mono-num text-[22px] font-bold leading-none" style={{ color: 'var(--ink)' }}>{stat.value}</p>
                <p className="eyebrow mt-1.5">{stat.label}</p>
              </div>
            ))}
          </div>
        </Reveal>
      )}

      <Modal open={!!sectionScheduleModal} onClose={() => setSectionScheduleModal(null)} title={`Edit section schedule${sectionScheduleModal ? ` - ${sectionScheduleModal.title}` : ''}`} size="lg"><form onSubmit={saveSectionSchedule} className="space-y-4"><p className="text-sm text-slate-500 dark:text-slate-400">This changes the fixed schedule for this course section everywhere it appears.</p><SchedulePicker value={sectionSchedule} occupiedSlots={sectionOccupiedSchedule.slots} occupiedLabels={sectionOccupiedSchedule.labels} onConflict={() => addToast('That time block is already occupied by another schedule.', 'warning')} onChange={setSectionSchedule} /><div className="flex justify-end gap-3 pt-2"><button type="button" className="btn-secondary" onClick={() => setSectionScheduleModal(null)}>Cancel</button><button type="submit" className="btn-primary">Save section schedule</button></div></form></Modal>
      <Modal open={!!personalModal} onClose={() => setPersonalModal(null)} title={personalModal?.id ? 'Edit schedule' : 'Add other schedule'} size="lg"><form onSubmit={savePersonalSchedule} className="space-y-4"><div><label htmlFor="personal-title" className="label">Title *</label><input id="personal-title" className="input-field" placeholder="e.g., Faculty meeting" value={personalForm.title} onChange={(event) => setPersonalForm((form) => ({ ...form, title: event.target.value }))} required /></div><div className="grid gap-4 sm:grid-cols-2"><div><label htmlFor="personal-location" className="label">Location</label><input id="personal-location" className="input-field" placeholder="Room or building" value={personalForm.location} onChange={(event) => setPersonalForm((form) => ({ ...form, location: event.target.value }))} /></div><div><label htmlFor="personal-notes" className="label">Notes</label><input id="personal-notes" className="input-field" placeholder="Optional details" value={personalForm.notes} onChange={(event) => setPersonalForm((form) => ({ ...form, notes: event.target.value }))} /></div></div><div><p className="label">Time and days *</p><SchedulePicker value={personalForm.schedule} occupiedSlots={personalOccupiedSchedule.slots} occupiedLabels={personalOccupiedSchedule.labels} onConflict={() => addToast('That time block is already occupied by another schedule.', 'warning')} onChange={(schedule) => setPersonalForm((form) => ({ ...form, schedule }))} /></div><div className="flex justify-end gap-3 pt-2"><button type="button" className="btn-secondary" onClick={() => setPersonalModal(null)}>Cancel</button><button type="submit" className="btn-primary">{personalModal?.id ? 'Save changes' : 'Add schedule'}</button></div></form></Modal>
      <ConfirmModal open={!!deletePersonalId} title="Remove schedule" message="Remove this schedule from your weekly calendar?" confirmLabel="Remove" danger onConfirm={confirmDeletePersonalSchedule} onCancel={() => setDeletePersonalId(null)} />
      <Modal open={!!selectedEntry} onClose={() => setSelectedEntryId(null)} title={selectedTitle || 'Schedule details'} size="md">
        {selectedEntry && <ScheduleDetailModalContent entry={selectedEntry} title={selectedTitle} scheduleText={selectedScheduleText} onEditSection={() => { setSelectedEntryId(null); openSectionScheduleEditor(selectedEntry); }} onEditPersonal={() => { setSelectedEntryId(null); openPersonalScheduleEditor(selectedEntry); }} onRemove={() => { setSelectedEntryId(null); setDeletePersonalId(selectedEntry.personalId); }} />}
      </Modal>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(300px,0.42fr)]">
        <div className="min-w-0">
          {activeSemesters.length === 0 ? (
            <div className="workspace-panel">
              <EmptyState
                icon={Info}
                title="No active semesters"
                description="Create or restore an academic year and semester to build your weekly schedule."
                ghostGrid
                action={
                  <Link to="/academic-years" className="btn-primary">
                    <Calendar className="h-4 w-4" />
                    <span>Open Academic Years</span>
                  </Link>
                }
              />
            </div>
          ) : calendarEntries.length === 0 ? (
            <div className="workspace-panel">
              <EmptyState
                icon={CalendarClock}
                title={`No scheduled blocks for ${selectedSem?.name || 'this semester'}${selectedAY ? ` (${selectedAY.name})` : ''}`}
                description="Add a personal schedule block or assign class times inside a course section to fill your week."
                ghostGrid
                action={
                  <button type="button" onClick={() => openPersonalScheduleEditor()} className="btn-primary">
                    <Plus className="h-4 w-4" />
                    <span>Add schedule</span>
                  </button>
                }
              />
            </div>
          ) : (
            <div className="h-[620px] min-h-[520px] overflow-hidden rounded-[20px]" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
              <div className="h-full overflow-auto">
                <table className="w-full min-w-[760px] border-separate border-spacing-1" style={{ tableLayout: 'fixed' }}>
                  <thead>
                    <tr>
                      <th className="sticky left-0 z-20 w-20 p-2.5 text-right text-[11px] font-semibold uppercase tracking-[0.09em]" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}>Time</th>
                      {DAYS.map((day) => {
                        const isToday = day === todayDay;
                        return (
                          <th
                            key={day}
                            className="min-w-[100px] p-2.5 text-center rounded-t-[10px]"
                            style={{ backgroundColor: isToday ? 'var(--brand-tint)' : 'var(--tint-soft)' }}
                          >
                            <div className="flex items-center justify-center gap-1 text-[12px] font-bold" style={{ color: isToday ? 'var(--brand-ink)' : 'var(--ink)' }}>
                              <span>{DAY_FULL[day]}</span>
                              {isToday && <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--brand)' }} />}
                            </div>
                            {dayStats[day] > 0 && (
                              <div className="font-mono-num mt-0.5 text-[10px]" style={{ color: isToday ? 'var(--brand-ink)' : 'var(--muted)' }}>
                                {(dayStats[day] * 0.5).toFixed(1)}h
                              </div>
                            )}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleSlots.map((time) => {
                      const isHour = time.endsWith(':00');
                      return (
                        <tr key={time}>
                          <td className="font-mono-num sticky left-0 z-10 p-2 text-right text-[11px] leading-none" style={{ backgroundColor: isHour ? 'var(--tint-soft)' : 'var(--surface)', color: isHour ? 'var(--ink)' : 'var(--muted)', fontWeight: isHour ? 600 : 400 }}>{isHour ? fmt12(time) : ''}</td>
                          {DAYS.map((day) => {
                            const entries = cellMap[`${day}-${time}`] || [];
                            const entry = entries[0];
                            const hasEntries = entries.length > 0;
                            const conflict = entries.length > 1;
                            const previous = cellMap[`${day}-${addMins(time, -30)}`] || [];
                            const entryLabel = entry?.kind === 'personal' ? entry.title : entry?.courseName;
                            const entrySubLabel = entry?.kind === 'personal' ? entry.location : entry?.sectionName;
                            const isSelected = entry?.id === selectedEntryId;
                            return (
                              <td
                                key={day}
                                onClick={() => entry && setSelectedEntryId(entry.id)}
                                className={`relative h-9 cursor-pointer transition ${hasEntries ? `${entry.color.bg} ${entry.color.text} ${isSelected ? 'brightness-125' : 'hover:brightness-110'}` : 'hover:bg-[var(--tint-soft)]'}`}
                                style={!hasEntries ? { backgroundColor: 'var(--surface)', borderTop: '1px solid var(--line)', borderLeft: '1px solid var(--line)' } : undefined}
                                title={hasEntries ? `${entries.map((item) => item.kind === 'personal' ? item.title : `${item.courseName} - ${item.sectionName}`).join(' & ')}\n${DAY_FULL[day]} ${fmt12(time)} - ${fmt12(addMins(time, 30))}` : `${DAY_FULL[day]} ${fmt12(time)}`}
                              >
                                <div className="absolute inset-0" style={{ minHeight: 36 }}>
                                  {hasEntries && !previous.some((item) => item.id === entry.id) && (
                                    <div className="overflow-hidden px-1.5 pt-1">
                                      <div className="truncate text-[10px] font-bold leading-tight">{entryLabel}</div>
                                      <div className="truncate text-[9px] opacity-85">{entrySubLabel}</div>
                                    </div>
                                  )}
                                  {conflict && <div className="absolute right-1 top-1 h-2 w-2 rounded-full bg-red-500" title="Schedule conflict" />}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {calendarEntries.length > 0 && (
            <section className="mt-5 rounded-[20px] p-5 sm:p-6" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="eyebrow" style={{ color: 'var(--brand)' }}>Quick Inspector</p>
                  <h2 className="mt-1 text-[18px] font-bold tracking-[-0.02em]" style={{ color: 'var(--ink)' }}>Schedule Legend</h2>
                </div>
                <span className="text-xs" style={{ color: 'var(--muted)' }}>Click any block to inspect</span>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {calendarEntries.map((entry) => (
                  <button
                    type="button"
                    key={entry.id}
                    aria-pressed={selectedEntryId === entry.id}
                    onClick={() => setSelectedEntryId(entry.id)}
                    className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-left text-xs font-semibold transition cursor-pointer ${entry.color.label} ${selectedEntryId === entry.id ? 'scale-[1.03] ring-2 ring-current' : 'hover:opacity-90'}`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${entry.color.bg}`} />
                    {entry.kind === 'personal' ? entry.title : `${entry.courseName} — ${entry.sectionName}`}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        <div className="lg:sticky lg:top-24">
          {selectedEntry ? (
            <SelectedSchedulePanel
              entry={selectedEntry}
              title={selectedTitle}
              scheduleText={selectedScheduleText}
              onEditSection={() => openSectionScheduleEditor(selectedEntry)}
              onEditPersonal={() => openPersonalScheduleEditor(selectedEntry)}
              onRemove={() => setDeletePersonalId(selectedEntry.personalId)}
            />
          ) : (
            <EmptySelectionPanel todayDay={todayDay} todayBlocks={todayBlocks} onSelectEntry={setSelectedEntryId} />
          )}
        </div>
      </div>
    </div>
  );
}