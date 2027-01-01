import { useState, useMemo } from 'react';
import { useData } from '../../context/DataContext';
import { Plus, Trash2, Calendar, Wand2, AlertCircle } from '../../icons';
import { formatDate } from '../../utils/helpers';
import { localToday } from '../../utils/agentActions';
import { EmptyState } from '../ui/DesignPrimitives';

/* ── Schedule parser ──────────────────────────────────────── */
function parseScheduleObj(v) {
  if (!v) return {};
  if (typeof v === 'object' && !Array.isArray(v)) return v;
  try { const p = JSON.parse(v); return typeof p === 'object' && !Array.isArray(p) ? p : {}; }
  catch { return {}; }
}

/* Map schedule day abbreviations to JS Date.getDay() */
const DAY_MAP = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/**
 * Generate all dates within [startDate, endDate] that fall on the schedule days.
 */
function generateDatesFromSchedule(schedObj, startDate, endDate) {
  const scheduleDays = new Set(
    Object.keys(schedObj).map(d => DAY_MAP[d]).filter(d => d !== undefined)
  );
  if (!scheduleDays.size || !startDate || !endDate) return [];

  const dates = [];
  const start = new Date(startDate + 'T00:00:00');
  const end = new Date(endDate + 'T00:00:00');
  const current = new Date(start);

  while (current <= end) {
    if (scheduleDays.has(current.getDay())) {
      const y = current.getFullYear();
      const m = String(current.getMonth() + 1).padStart(2, '0');
      const d = String(current.getDate()).padStart(2, '0');
      dates.push(`${y}-${m}-${d}`);
    }
    current.setDate(current.getDate() + 1);
  }
  return dates;
}

/* ── Status config ────────────────────────────────────────── */
const STATUS_CONFIG = {
  present:  { label: 'P', color: 'bg-green-100 text-green-700 border-green-300 dark:bg-green-900/40 dark:text-green-400 dark:border-green-700' },
  excuse:   { label: 'E', color: 'bg-yellow-100 text-yellow-700 border-yellow-300 dark:bg-yellow-900/40 dark:text-yellow-400 dark:border-yellow-700' },
  absent:   { label: 'A', color: 'bg-red-100 text-red-700 border-red-300 dark:bg-red-900/40 dark:text-red-400 dark:border-red-700' },
  no_class: { label: 'NC', color: 'bg-gray-100 text-gray-500 border-gray-300 dark:bg-gray-700 dark:text-gray-400 dark:border-gray-600' },
};

export default function AttendanceTab({ sectionId, students, records, readOnly, weight = 5, classPerformanceWeight = 30, partOf }) {
  const { data, addAttendanceRecord, batchAddAttendanceRecords, deleteAttendanceRecord, batchUpdateAttendance, updateAttendanceEntry, updateStudent } = useData();
  const [showForm, setShowForm] = useState(false);
  const [newDate, setNewDate] = useState('');
  const [generating, setGenerating] = useState(false);

  // Deduplicate and merge records by date so duplicate columns are NEVER displayed
  const sortedRecords = useMemo(() => {
    const map = new Map();
    for (const rec of records) {
      if (!rec.date) continue;
      if (!map.has(rec.date)) {
        map.set(rec.date, rec);
      } else {
        const existing = map.get(rec.date);
        const mergedRecords = { ...(rec.records || {}), ...(existing.records || {}) };
        const entriesMap = new Map((rec.entries || []).map(e => [e.studentId, e.status]));
        (existing.entries || []).forEach(e => entriesMap.set(e.studentId, e.status));
        Object.entries(mergedRecords).forEach(([sId, stat]) => entriesMap.set(sId, stat));
        const mergedEntries = Array.from(entriesMap.entries()).map(([studentId, status]) => ({ studentId, status }));
        map.set(rec.date, { ...existing, records: mergedRecords, entries: mergedEntries });
      }
    }
    return Array.from(map.values()).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  }, [records]);

  // Get section → course → semester to find schedule + date range
  const section = data.sections.find(s => s.id === sectionId);
  const course = section ? data.courses.find(c => c.id === section.courseId) : null;
  const semester = course ? (data.semesters || []).find(s => s.id === course.semesterId) : null;
  const schedObj = parseScheduleObj(section?.schedule);
  const hasSchedule = Object.keys(schedObj).length > 0;
  const hasSemDates = !!(semester?.startDate && semester?.endDate);

  const semesterEnd = semester?.endDate || '';
  const ended = Boolean(semesterEnd && localToday() > semesterEnd);
  const lateRecords = semesterEnd ? records.filter((r) => r.date > semesterEnd) : [];

  const handleRemoveLateDates = () => {
    if (!confirm(`Remove ${lateRecords.length} attendance date(s) after ${formatDate(semesterEnd)}? Marks saved on those dates are removed too.`)) return;
    lateRecords.forEach((r) => deleteAttendanceRecord(r.id));
  };

  // Existing record dates for quick lookup
  const existingDates = useMemo(() => new Set(records.map(r => r.date)), [records]);

  const handleAddDate = (e) => {
    e.preventDefault();
    if (!newDate) return;
    if (semesterEnd && newDate > semesterEnd) {
      alert(`The semester ended on ${formatDate(semesterEnd)}. Attendance cannot go past that date.`);
      return;
    }
    if (existingDates.has(newDate)) {
      alert('Attendance for this date already exists.');
      return;
    }
    const rec = addAttendanceRecord({ sectionId, date: newDate, entries: [] });
    setNewDate('');
    setShowForm(false);
  };

  const handleGenerateFromSchedule = () => {
    if (!hasSchedule || !hasSemDates) return;
    const allDates = generateDatesFromSchedule(schedObj, semester.startDate, semester.endDate);
    const newDates = allDates.filter(d => !existingDates.has(d));

    if (newDates.length === 0) {
      alert('All attendance dates from the schedule have already been created.');
      return;
    }

    if (!confirm(`This will create ${newDates.length} attendance date(s) based on the section schedule within the semester period (${formatDate(semester.startDate)} – ${formatDate(semester.endDate)}). Continue?`)) {
      return;
    }

    setGenerating(true);
    if (batchAddAttendanceRecords) {
      batchAddAttendanceRecords(newDates.map(date => ({ sectionId, date, entries: [], records: {} })));
    } else {
      for (const date of newDates) {
        addAttendanceRecord({ sectionId, date, entries: [] });
      }
    }
    setGenerating(false);
  };

  const handleDeleteDate = (id, date) => {
    if (confirm('Delete this attendance record?')) {
      const toDelete = records.filter(r => r.id === id || (date && r.date === date));
      toDelete.forEach(r => deleteAttendanceRecord(r.id));
    }
  };

  const handleRemoveAllDates = () => {
    if (records.length === 0) return;
    if (!confirm(`Remove all ${records.length} attendance date(s)? This cannot be undone.`)) return;
    for (const rec of records) {
      deleteAttendanceRecord(rec.id);
    }
  };

  /** Mark an entire date column with a status (skip dropped / UD students) */
  const handleSetAllForDate = (recordId, status) => {
    const eligible = students.filter(s => !['dropped', 'unofficially_dropped'].includes(s.remark));
    const updatesMap = {};
    eligible.forEach(student => {
      updatesMap[student.id] = status;
    });

    if (batchUpdateAttendance) {
      batchUpdateAttendance(recordId, updatesMap);
    } else {
      eligible.forEach(student => {
        updateAttendanceEntry(recordId, student.id, status);
      });
    }

    // Check consecutive absences for all students when marking a column as absent
    if (status === 'absent') {
      eligible.forEach(student => {
        checkConsecutiveAbsences(student.id, recordId, status);
      });
    }
  };

  /** Check if a student has 5 consecutive absences and auto-mark as unofficially dropped */
  const checkConsecutiveAbsences = (studentId, changedRecordId, newStatus) => {
    const student = students.find(s => s.id === studentId);
    if (!student || ['dropped', 'unofficially_dropped'].includes(student.remark)) return;

    // Build attendance timeline with the pending change applied
    const sorted = [...records]
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

    let consecutive = 0;
    let dropDate = null;
    for (const rec of sorted) {
      // Use the pending status for the changed record
      const status = rec.id === changedRecordId
        ? newStatus
        : (rec.records?.[studentId] || rec.entries?.find(e => e.studentId === studentId)?.status || '');

      // Skip no_class days and unset entries
      if (status === 'no_class' || !status) continue;

      if (status === 'absent') {
        consecutive++;
        if (consecutive >= 5) {
          dropDate = rec.date;
          break;
        }
      } else {
        consecutive = 0;
      }
    }

    if (dropDate) {
      updateStudent(studentId, { remark: 'unofficially_dropped', dropDate });
      alert(`${student.lastName}, ${student.firstName} has been automatically marked as Unofficially Dropped due to 5 consecutive absences (as of ${dropDate}). Past records are retained; future records are locked.`);
    }
  };

  /** Wrapper that updates attendance then checks for consecutive absences */
  const handleAttendanceChange = (recordId, studentId, status) => {
    updateAttendanceEntry(recordId, studentId, status);
    if (status === 'absent') {
      checkConsecutiveAbsences(studentId, recordId, status);
    }
  };

  const getStatus = (record, studentId) => {
    return record?.records?.[studentId] || record?.entries?.find(e => e.studentId === studentId)?.status || '';
  };

  const getAttendanceSummary = (studentId) => {
    let present = 0, excuse = 0, absent = 0, noClass = 0, unset = 0;
    sortedRecords.forEach(rec => {
      const s = getStatus(rec, studentId);
      if (!s) unset++;
      else if (s === 'present') present++;
      else if (s === 'excuse') excuse++;
      else if (s === 'no_class') noClass++;
      else absent++;
    });
    return { present, excuse, absent, noClass, unset, total: sortedRecords.length };
  };

  // Check if a date is a "no class" day (all students marked no_class)
  const isNoClassDay = (record) => {
    if (!students.length) return false;
    return students.every(st => getStatus(record, st.id) === 'no_class');
  };

  return (
    <div className="space-y-4">
      <div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[20px] p-4 sm:p-5"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
      >
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Session Log · {weight}% weight</p>
          <h3 className="mt-1 text-[18px] font-bold tracking-[-0.02em]" style={{ color: 'var(--ink)' }}>Attendance Records</h3>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--muted)' }}>
            Present = 100% · Excused = 50% · Absent = 0% · Part of {partOf || `Class Performance (${classPerformanceWeight}%)`}
          </p>
        </div>
        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            {records.length > 0 && (
              <button
                type="button"
                onClick={handleRemoveAllDates}
                className="btn-secondary !rounded-full flex items-center gap-1.5 text-xs"
                style={{ color: 'var(--danger)' }}
                title="Remove all attendance dates"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Remove All</span>
              </button>
            )}
            {hasSchedule && hasSemDates && (
              <button
                type="button"
                onClick={handleGenerateFromSchedule}
                disabled={generating}
                className="btn-secondary !rounded-full flex items-center gap-1.5 text-xs"
                title={`Generate attendance dates from section schedule (${formatDate(semester.startDate)} – ${formatDate(semester.endDate)})`}
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Generate from Schedule</span>
                <span className="sm:hidden">Generate</span>
              </button>
            )}
            <button type="button" onClick={() => setShowForm(true)} className="btn-primary !rounded-full flex items-center gap-1.5 text-xs">
              <Plus className="w-4 h-4" /> Add Date
            </button>
          </div>
        )}
      </div>

      {/* Info banner when schedule/dates are missing */}
      {!readOnly && (!hasSchedule || !hasSemDates) && (
        <div
          className="flex items-start gap-3 p-4 rounded-[16px] text-xs sm:text-sm"
          style={{ backgroundColor: 'var(--amber-tint)', color: 'var(--amber)' }}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            {!hasSchedule && !hasSemDates && (
              <p>Set a <strong>schedule on this section</strong> and <strong>semester date range</strong> to auto-generate attendance dates.</p>
            )}
            {!hasSchedule && hasSemDates && (
              <p>Set a <strong>schedule on this section</strong> to auto-generate attendance dates from the semester period.</p>
            )}
            {hasSchedule && !hasSemDates && (
              <p>Set a <strong>semester date range</strong> (in Academic Years) to auto-generate attendance dates from the section schedule.</p>
            )}
          </div>
        </div>
      )}

      {showForm && (
        <div className="rounded-[20px] p-5" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
          <form onSubmit={handleAddDate} className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[200px]">
              <label className="label">Attendance Date</label>
              <input type="date" className="input-field" max={semesterEnd || undefined} value={newDate} onChange={e => setNewDate(e.target.value)} required autoFocus />
            </div>
            <button type="submit" className="btn-primary !rounded-full text-xs">Add Date</button>
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary !rounded-full text-xs">Cancel</button>
          </form>
        </div>
      )}

      {ended && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] px-4 py-3 text-xs" role="note" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}>
          <span>
            <strong>Semester ended {formatDate(semesterEnd)}.</strong> No new class dates after it; you can still correct earlier marks.
            {lateRecords.length > 0 && ` ${lateRecords.length} saved date(s) are later than that.`}
          </span>
          {!readOnly && lateRecords.length > 0 && (
            <button type="button" onClick={handleRemoveLateDates} className="btn-secondary !rounded-full text-xs">Remove later dates</button>
          )}
        </div>
      )}

      {sortedRecords.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="No attendance sessions yet"
          description="Add a class date manually or auto-generate all class meetings from this section's weekly schedule."
          action={!readOnly ? (
            <div className="flex flex-wrap justify-center gap-2">
              {hasSchedule && hasSemDates && (
                <button type="button" onClick={handleGenerateFromSchedule} className="btn-brand !rounded-full text-xs">
                  <Wand2 className="w-4 h-4" /> Generate from Schedule
                </button>
              )}
              <button type="button" onClick={() => setShowForm(true)} className="btn-primary !rounded-full text-xs">
                <Plus className="w-4 h-4" /> Add First Date
              </button>
            </div>
          ) : null}
        />
      ) : (
        <div
          className="rounded-[20px] overflow-x-auto"
          style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
        >
          <table className="w-full">
            <thead>
              <tr style={{ backgroundColor: 'var(--tint-soft)', borderBottom: '1px solid var(--line)' }}>
                <th className="table-header sticky left-0 z-10 min-w-[210px]" style={{ backgroundColor: 'var(--tint-soft)' }}>Student</th>
                {sortedRecords.map(rec => {
                  const noClassDay = isNoClassDay(rec);
                  return (
                    <th
                      key={rec.id}
                      className="table-header text-center min-w-[116px]"
                      style={noClassDay ? { opacity: 0.65 } : undefined}
                    >
                      <div className="flex flex-col items-center gap-1.5">
                        <span className={`font-mono text-[11px] font-bold ${noClassDay ? 'line-through' : ''}`} style={{ color: noClassDay ? 'var(--muted)' : 'var(--ink)' }}>
                          {formatDate(rec.date)}
                        </span>
                        {!readOnly && (
                          <div className="flex items-center gap-1 justify-center">
                            <button
                              type="button"
                              onClick={() => handleSetAllForDate(rec.id, 'present')}
                              className="text-[9px] px-1.5 py-0.5 rounded-full font-bold transition hover:opacity-80 cursor-pointer"
                              style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
                              title="Mark all Present"
                            >P</button>
                            <button
                              type="button"
                              onClick={() => handleSetAllForDate(rec.id, 'excuse')}
                              className="text-[9px] px-1.5 py-0.5 rounded-full font-bold transition hover:opacity-80 cursor-pointer"
                              style={{ backgroundColor: 'var(--amber-tint)', color: 'var(--amber)' }}
                              title="Mark all Excused"
                            >E</button>
                            <button
                              type="button"
                              onClick={() => handleSetAllForDate(rec.id, 'absent')}
                              className="text-[9px] px-1.5 py-0.5 rounded-full font-bold transition hover:opacity-80 cursor-pointer"
                              style={{ backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }}
                              title="Mark all Absent"
                            >A</button>
                            <button
                              type="button"
                              onClick={() => handleSetAllForDate(rec.id, 'no_class')}
                              className="text-[9px] px-1.5 py-0.5 rounded-full font-bold transition hover:opacity-80 cursor-pointer"
                              style={{ backgroundColor: 'var(--surface)', color: 'var(--muted)' }}
                              title="Mark as No Class"
                            >NC</button>
                            <button type="button" onClick={() => handleDeleteDate(rec.id, rec.date)} className="p-0.5 transition cursor-pointer" style={{ color: 'var(--danger)' }} title="Delete attendance date">
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    </th>
                  );
                })}
                <th className="table-header text-center min-w-[46px]">P</th>
                <th className="table-header text-center min-w-[46px]">E</th>
                <th className="table-header text-center min-w-[46px]">A</th>
                <th className="table-header text-center min-w-[46px]">NC</th>
                <th className="table-header text-center min-w-[70px]" title="Attendance Percentage (Present=1, Excuse=0.5, NC excluded)">Att %</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--line)' }}>
              {students.map(student => {
                const summary = getAttendanceSummary(student.id);
                const isDropped = ['dropped', 'unofficially_dropped'].includes(student.remark);
                const validDays = summary.present + summary.excuse + summary.absent;
                const attPct = validDays > 0 ? Math.round(((summary.present + summary.excuse * 0.5) / validDays) * 1000) / 10 : null;
                return (
                  <tr key={student.id} style={{ borderColor: 'var(--line)' }}>
                    <td className="table-cell font-semibold sticky left-0 z-10" style={{ backgroundColor: 'var(--surface)', color: 'var(--ink)' }}>
                      {student.lastName}, {student.firstName}
                      {isDropped && (
                        <span className="ml-1.5 text-[10px] px-2 py-0.5 rounded-full font-bold" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}>
                          {student.remark === 'dropped' ? 'DROPPED' : 'UD'}
                        </span>
                      )}
                    </td>
                    {sortedRecords.map(rec => {
                      const status = getStatus(rec, student.id);
                      const noClassDay = isNoClassDay(rec);
                      const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.present;
                      return (
                        <td key={rec.id} className={`table-cell text-center ${isDropped ? 'opacity-55' : ''}`} style={noClassDay ? { backgroundColor: 'var(--tint-soft)' } : undefined}>
                          {noClassDay ? (
                            <span className="font-mono text-xs font-semibold" style={{ color: 'var(--muted)' }}>NC</span>
                          ) : (
                            <select
                              className={`text-xs border rounded-full px-2 py-1 font-mono font-bold w-[56px] cursor-pointer ${status ? cfg.color : 'bg-transparent text-slate-400 border-slate-300 dark:border-slate-700'}`}
                              value={status}
                              onChange={e => handleAttendanceChange(rec.id, student.id, e.target.value)}
                              disabled={readOnly || isDropped}
                            >
                              <option value="" disabled>—</option>
                              <option value="present">P</option>
                              <option value="excuse">E</option>
                              <option value="absent">A</option>
                            </select>
                          )}
                        </td>
                      );
                    })}
                    <td className="table-cell text-center font-mono font-bold" style={{ color: 'var(--brand)' }}>{summary.present}</td>
                    <td className="table-cell text-center font-mono font-bold" style={{ color: 'var(--amber)' }}>{summary.excuse}</td>
                    <td className="table-cell text-center font-mono font-bold" style={{ color: 'var(--danger)' }}>{summary.absent}</td>
                    <td className="table-cell text-center font-mono" style={{ color: 'var(--muted)' }}>{summary.noClass}</td>
                    <td className="table-cell text-center">
                      {attPct != null ? (
                        <span
                          className="inline-block rounded-full px-2.5 py-0.5 font-mono text-xs font-bold"
                          style={attPct >= 75
                            ? { backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }
                            : { backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }}
                        >
                          {attPct}%
                        </span>
                      ) : (
                        <span className="font-mono text-xs" style={{ color: 'var(--muted)' }}>—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Summary stats */}
      {sortedRecords.length > 0 && (
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="badge-mono">
            {sortedRecords.length} session{sortedRecords.length !== 1 ? 's' : ''} logged
          </span>
          {hasSemDates && hasSchedule && (
            <span className="rounded-full px-3 py-1 font-mono font-semibold" style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}>
              Term: {formatDate(semester.startDate)} – {formatDate(semester.endDate)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
