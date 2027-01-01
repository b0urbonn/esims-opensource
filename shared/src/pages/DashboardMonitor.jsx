import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarClock,
  Check,
  CircleAlert,
  CircleX,
  CheckCircle2,
  ClipboardList,
  Clock3,
  GraduationCap,
  LineChart as LineChartIcon,
  Medal,
  ShieldAlert,
  TrendingDown,
  Users,
} from '../icons';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useData } from '../context/DataContext';
import { isAfterSemester } from '../utils/semesterDates';
import { computeFinalGrade } from '../utils/gradeComputation';
import Modal from '../components/Modal';
import { useToast } from '../components/Toast';
import {
  AvatarStack,
  CountUp,
  EmptyState,
  Reveal,
  SegmentedProgress,
  WorkspaceSkeleton,
} from '../components/ui/DesignPrimitives';

const chartTooltipStyle = {
  backgroundColor: '#101613',
  border: 'none',
  borderRadius: '14px',
  color: '#f2f6f3',
  fontSize: 12,
  padding: '10px 14px',
  boxShadow: '0 12px 32px rgba(16, 22, 19, 0.25)',
};

const getAttendanceStatus = (record, studentId) => (
  record?.entries?.find((entry) => entry.studentId === studentId)?.status
  || record?.records?.[studentId]
  || ''
);

const formatDate = (value) => {
  if (!value) return 'No date';
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(`${value}T00:00:00`));
};

const DAY_KEYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const parseSchedule = (value) => {
  if (!value) return {};
  if (typeof value === 'object' && !Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

const formatTime = (time) => {
  const [hour, minute] = time.split(':').map(Number);
  const period = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
  return `${displayHour}:${String(minute).padStart(2, '0')} ${period}`;
};

const addHalfHour = (time) => {
  const [hour, minute] = time.split(':').map(Number);
  const total = hour * 60 + minute + 30;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

const groupScheduleTimes = (times) => {
  const sorted = [...new Set(times)].sort();
  const groups = [];
  sorted.forEach((time) => {
    const current = groups.at(-1);
    if (current && time === addHalfHour(current.at(-1))) current.push(time);
    else groups.push([time]);
  });
  return groups;
};

const getLocalDate = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

function PanelHeading({ eyebrow, title, icon: Icon, action }) {
  return (
    <div className="workspace-panel-heading">
      <div>
        <p className="eyebrow" style={{ color: 'var(--brand)' }}>{eyebrow}</p>
        <h2 className="mt-1 flex items-center gap-2 text-[19px] font-bold tracking-tight" style={{ color: 'var(--ink)' }}>
          {Icon && <Icon className="h-5 w-5 shrink-0" style={{ color: 'var(--brand)' }} />}
          <span>{title}</span>
        </h2>
      </div>
      {action}
    </div>
  );
}

export default function DashboardMonitor() {
  const { data, serverDataLoaded, getActiveSections, getActiveStudents, getGradeSettingsForCourse, addAttendanceRecord, updateAttendanceEntry } = useData();
  const { addToast } = useToast();
  const activeSections = getActiveSections();
  const activeStudents = getActiveStudents();
  const today = getLocalDate();
  const [attendanceSession, setAttendanceSession] = useState(null);
  const [leaderboardCourseId, setLeaderboardCourseId] = useState('');
  const [leaderboardSectionId, setLeaderboardSectionId] = useState('');
  const [leaderboardLimit, setLeaderboardLimit] = useState('10');
  const [chartCourseId, setChartCourseId] = useState('');
  const [chartSectionId, setChartSectionId] = useState('');

  const chartCourses = useMemo(() => data.courses
    .filter((course) => activeSections.some((section) => section.courseId === course.id))
    .sort((first, second) => first.name.localeCompare(second.name)), [activeSections, data.courses]);

  const chartSections = useMemo(() => activeSections
    .filter((section) => !chartCourseId || section.courseId === chartCourseId)
    .sort((first, second) => first.name.localeCompare(second.name)), [activeSections, chartCourseId]);

  const leaderboardSections = useMemo(() => activeSections
    .filter((section) => !leaderboardCourseId || section.courseId === leaderboardCourseId)
    .sort((first, second) => first.name.localeCompare(second.name)), [activeSections, leaderboardCourseId]);

  const leaderboardControls = (
    <div className="flex flex-wrap items-center gap-1.5">
      <select
        aria-label="Leaderboard course"
        value={leaderboardCourseId}
        onChange={(event) => { setLeaderboardCourseId(event.target.value); setLeaderboardSectionId(''); }}
        className="h-8 w-[116px] rounded-full border-0 px-3 text-[11px] font-semibold outline-none"
        style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}
      >
        <option value="">All courses</option>
        {chartCourses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
      </select>
      <select
        aria-label="Leaderboard section"
        value={leaderboardSectionId}
        onChange={(event) => setLeaderboardSectionId(event.target.value)}
        className="h-8 w-[104px] rounded-full border-0 px-3 text-[11px] font-semibold outline-none"
        style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}
      >
        <option value="">All sections</option>
        {leaderboardSections.map((section) => <option key={section.id} value={section.id}>{section.name}</option>)}
      </select>
      <select
        aria-label="Leaderboard size"
        value={leaderboardLimit}
        onChange={(event) => setLeaderboardLimit(event.target.value)}
        className="h-8 w-[76px] rounded-full border-0 px-3 text-[11px] font-semibold outline-none"
        style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}
      >
        <option value="10">Top 10</option>
        <option value="20">Top 20</option>
      </select>
    </div>
  );

  const chartScopeControls = (
    <div className="flex flex-wrap items-center gap-1.5">
      <select
        aria-label="Chart course"
        value={chartCourseId}
        onChange={(event) => { setChartCourseId(event.target.value); setChartSectionId(''); }}
        className="h-8 w-[116px] rounded-full border-0 px-3 text-[11px] font-semibold outline-none"
        style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}
      >
        <option value="">All courses</option>
        {chartCourses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
      </select>
      <select
        aria-label="Chart section"
        value={chartSectionId}
        onChange={(event) => setChartSectionId(event.target.value)}
        className="h-8 w-[104px] rounded-full border-0 px-3 text-[11px] font-semibold outline-none"
        style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}
      >
        <option value="">All sections</option>
        {chartSections.map((section) => <option key={section.id} value={section.id}>{section.name}</option>)}
      </select>
    </div>
  );

  const scheduleSnapshot = useMemo(() => {
    const now = new Date();
    const todayKey = DAY_KEYS[now.getDay()];
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    // A class whose semester has ended no longer meets, so it is not offered for attendance.
    const meeting = activeSections.filter((section) => !isAfterSemester(data, section.id, today));
    const entries = meeting.flatMap((section) => {
      const course = data.courses.find((item) => item.id === section.courseId);
      const schedule = parseSchedule(section.schedule);
      const sectionStudents = activeStudents.filter((student) => student.sectionId === section.id);
      return groupScheduleTimes(schedule[todayKey] || []).map((timeRange) => {
        const start = timeRange[0];
        const end = addHalfHour(timeRange.at(-1));
        const [hour, minute] = start.split(':').map(Number);
        const startMinutes = hour * 60 + minute;
        const [endHour, endMinute] = end.split(':').map(Number);
        const endMinutes = endHour * 60 + endMinute;
        return {
          id: `${section.id}-${start}`,
          sectionId: section.id,
          courseId: course?.id,
          courseName: course?.name || 'Untitled course',
          sectionName: section.name,
          room: section.room || '',
          studentNames: sectionStudents.map((s) => `${s.firstName || ''} ${s.lastName || ''}`.trim()),
          studentCount: sectionStudents.length,
          start,
          end,
          startMinutes,
          isCurrent: nowMinutes >= startMinutes && nowMinutes < endMinutes,
          isUpcoming: startMinutes > nowMinutes,
          isPast: nowMinutes >= endMinutes,
          hasGradingSystem: Boolean(course?.gradingSystemId),
        };
      });
    }).sort((first, second) => first.startMinutes - second.startMinutes);
    const current = entries.find((entry) => entry.isCurrent);
    const next = entries.find((entry) => entry.isUpcoming);
    return { todayKey, entries, current, next };
  }, [activeSections, activeStudents, data, today]);

  const openAttendance = (entry) => {
    const students = data.students
      .filter((student) => student.sectionId === entry.sectionId && !['dropped', 'unofficially_dropped'].includes(student.remark))
      .sort((first, second) => `${first.lastName} ${first.firstName}`.localeCompare(`${second.lastName} ${second.firstName}`));
    if (students.length === 0) {
      addToast('There are no active students in this class.', 'info');
      return;
    }
    const existingRecord = data.attendanceRecords.find((record) => record.sectionId === entry.sectionId && record.date === today);
    const record = existingRecord || addAttendanceRecord({ sectionId: entry.sectionId, date: today, entries: [] });
    const firstPendingIndex = students.findIndex((student) => !getAttendanceStatus(record, student.id));
    if (firstPendingIndex === -1) {
      addToast('Attendance is already complete for this class today.', 'info');
      return;
    }
    setAttendanceSession({ entry, recordId: record.id, students, index: firstPendingIndex });
  };

  const markAttendance = (status) => {
    if (!attendanceSession) return;
    const student = attendanceSession.students[attendanceSession.index];
    updateAttendanceEntry(attendanceSession.recordId, student.id, status);
    const nextIndex = attendanceSession.index + 1;
    if (nextIndex >= attendanceSession.students.length) {
      setAttendanceSession(null);
      addToast(`Attendance completed for ${attendanceSession.entry.sectionName}.`, 'success');
      return;
    }
    setAttendanceSession((current) => ({ ...current, index: nextIndex }));
  };

  const studentMetrics = useMemo(() => {
    const sectionMap = new Map(activeSections.map((section) => [section.id, section]));
    const courseMap = new Map(data.courses.map((course) => [course.id, course]));

    return activeStudents.map((student) => {
      const section = sectionMap.get(student.sectionId);
      const course = section ? courseMap.get(section.courseId) : null;
      const gradeSettings = getGradeSettingsForCourse(course?.id);
      const writtenAssessments = data.writtenAssessments.filter((item) => item.sectionId === student.sectionId);
      const performanceActivities = data.performanceActivities.filter((item) => item.sectionId === student.sectionId);
      const attendanceRecords = data.attendanceRecords.filter((item) => item.sectionId === student.sectionId);
      const majorExams = data.majorExams.filter((item) => item.sectionId === student.sectionId);
      const customAssessments = (data.customAssessments || []).filter((item) => item.sectionId === student.sectionId);
      const assessments = [...writtenAssessments, ...performanceActivities, ...majorExams, ...customAssessments];
      const grade = computeFinalGrade(student.id, {
        writtenAssessments,
        performanceActivities,
        attendanceRecords,
        majorExams,
        customAssessments,
      }, gradeSettings);

      let missingScores = 0;
      assessments.forEach((assessment) => {
        if (!assessment.optional && !assessment.scores?.some((score) => score.studentId === student.id && score.score != null)) {
          missingScores += 1;
        }
      });

      let attendancePoints = 0;
      let attendanceDays = 0;
      let attendanceMissing = 0;
      attendanceRecords.forEach((record) => {
        const status = getAttendanceStatus(record, student.id);
        if (status === 'no_class' || record.status === 'no_class') return;
        attendanceDays += 1;
        if (status === 'present') attendancePoints += 1;
        else if (status === 'excuse') attendancePoints += 0.5;
        else if (!status) attendanceMissing += 1;
      });

      const attendanceRate = attendanceDays > 0 ? Math.round((attendancePoints / attendanceDays) * 100) : null;
      const gradePoint = grade.gradePoint;
      const riskReasons = [];
      if (gradePoint == null) riskReasons.push('No final grade');
      else if (gradePoint > 3) riskReasons.push('Failing grade');
      else if (gradePoint > 2.5) riskReasons.push('Grade needs support');
      if (missingScores > 0) riskReasons.push(`${missingScores} missing score${missingScores === 1 ? '' : 's'}`);
      if (attendanceRate != null && attendanceRate < 80) riskReasons.push(`${attendanceRate}% attendance`);
      if (attendanceMissing > 0) riskReasons.push('Unmarked attendance');

      const riskScore = (gradePoint == null ? 4 : gradePoint > 3 ? 5 : gradePoint > 2.5 ? 3 : 0)
        + (missingScores > 0 ? 2 : 0)
        + (attendanceRate != null && attendanceRate < 80 ? 2 : 0)
        + (attendanceMissing > 0 ? 1 : 0);

      return {
        student,
        section,
        course,
        grade,
        gradePoint,
        percentage: grade.percentage,
        missingScores,
        attendanceRate,
        attendanceMissing,
        completionRate: assessments.length > 0 ? Math.round(((assessments.length - missingScores) / assessments.length) * 100) : 0,
        riskScore,
        riskReasons: riskReasons.length > 0 ? riskReasons : ['On track'],
      };
    });
  }, [activeSections, activeStudents, data, getGradeSettingsForCourse]);

  const topStudents = useMemo(() => studentMetrics
    .filter((item) => item.gradePoint != null)
    .filter((item) => !leaderboardCourseId || item.course?.id === leaderboardCourseId)
    .filter((item) => !leaderboardSectionId || item.section?.id === leaderboardSectionId)
    .sort((a, b) => a.gradePoint - b.gradePoint)
    .slice(0, Number(leaderboardLimit)), [leaderboardCourseId, leaderboardLimit, leaderboardSectionId, studentMetrics]);

  const studentsBehind = useMemo(() => studentMetrics
    .filter((item) => item.riskScore > 0)
    .sort((a, b) => b.riskScore - a.riskScore || (b.gradePoint || 0) - (a.gradePoint || 0))
    .slice(0, 8), [studentMetrics]);

  const assessmentTrend = useMemo(() => {
    const activeIds = new Set(activeStudents.map((student) => student.id));
    const byDate = new Map();
    [...data.writtenAssessments, ...data.performanceActivities, ...data.majorExams, ...(data.customAssessments || [])]
      .filter((assessment) => assessment.date && assessment.date <= today)
      .filter((assessment) => {
        const section = activeSections.find((item) => item.id === assessment.sectionId);
        return (!chartCourseId || section?.courseId === chartCourseId)
          && (!chartSectionId || assessment.sectionId === chartSectionId);
      })
      .forEach((assessment) => {
        const scores = (assessment.scores || []).filter((score) => activeIds.has(score.studentId) && score.score != null && Number(assessment.maxScore) > 0);
        if (scores.length === 0) return;
        const current = byDate.get(assessment.date) || { total: 0, submissions: 0 };
        scores.forEach((score) => {
          current.total += (Number(score.score) / Number(assessment.maxScore)) * 100;
          current.submissions += 1;
        });
        byDate.set(assessment.date, current);
      });

    return [...byDate.entries()].sort(([first], [second]) => first.localeCompare(second)).map(([date, values]) => ({
      date,
      label: formatDate(date),
      average: Math.round((values.total / values.submissions) * 10) / 10,
      submissions: values.submissions,
    }));
  }, [activeSections, activeStudents, chartCourseId, chartSectionId, data, today]);

  const attendanceTrend = useMemo(() => {
    const activeIds = new Set(activeStudents.map((student) => student.id));
    return data.attendanceRecords
      .filter((record) => record.date && record.date <= today && record.entries?.length)
      .filter((record) => {
        const section = activeSections.find((item) => item.id === record.sectionId);
        return (!chartCourseId || section?.courseId === chartCourseId)
          && (!chartSectionId || record.sectionId === chartSectionId);
      })
      .map((record) => {
        let present = 0;
        let excused = 0;
        let absent = 0;
        record.entries.filter((entry) => activeIds.has(entry.studentId)).forEach((entry) => {
          if (entry.status === 'present') present += 1;
          else if (entry.status === 'excuse') excused += 1;
          else if (entry.status === 'absent') absent += 1;
        });
        const recorded = present + excused + absent;
        return {
          date: record.date,
          label: formatDate(record.date),
          rate: recorded > 0 ? Math.round(((present + (excused * 0.5)) / recorded) * 100) : null,
          present,
          absent,
          recorded,
        };
      })
      .filter((record) => record.rate != null)
      .sort((first, second) => first.date.localeCompare(second.date));
  }, [activeSections, activeStudents, chartCourseId, chartSectionId, data.attendanceRecords, today]);

  const sectionHealth = useMemo(() => activeSections.map((section) => {
    const rows = studentMetrics.filter((item) => item.section?.id === section.id);
    const course = data.courses.find((item) => item.id === section.courseId);
    const completeCount = rows.filter((item) => item.grade?.isComplete).length;
    const withGradeRows = rows.filter((item) => item.gradePoint != null);
    const average = withGradeRows.reduce((sum, item) => sum + item.gradePoint, 0);
    return {
      id: section.id,
      name: section.name,
      courseName: course?.name || 'Untitled course',
      studentCount: rows.length,
      progress: rows.length > 0 ? Math.round((completeCount / rows.length) * 100) : 0,
      average: withGradeRows.length > 0 ? Math.round((average / withGradeRows.length) * 100) / 100 : null,
      attention: rows.filter((item) => item.riskScore > 0).length,
    };
  }).sort((first, second) => first.progress - second.progress), [activeSections, data.courses, studentMetrics]);

  const avgCompletion = useMemo(() => {
    if (sectionHealth.length === 0) return 0;
    return Math.round(sectionHealth.reduce((sum, s) => sum + s.progress, 0) / sectionHealth.length);
  }, [sectionHealth]);

  const monitoringSignals = useMemo(() => {
    const signals = [];
    if (studentsBehind.length > 0) {
      signals.push({ tone: 'red', icon: ShieldAlert, text: `${studentsBehind[0].student.lastName}, ${studentsBehind[0].student.firstName} is the most urgent follow-up: ${studentsBehind[0].riskReasons.slice(0, 2).join(' and ').toLowerCase()}.` });
    }
    if (attendanceTrend.length >= 2 && attendanceTrend.at(-1).rate < attendanceTrend.at(-2).rate) {
      signals.push({ tone: 'amber', icon: TrendingDown, text: `Attendance dipped to ${attendanceTrend.at(-1).rate}% on ${attendanceTrend.at(-1).label}. Check the affected section before the next class.` });
    }
    const unfinishedSection = sectionHealth.find((section) => section.progress < 100);
    if (unfinishedSection) {
      signals.push({ tone: 'brand', icon: Clock3, text: `${unfinishedSection.courseName} / ${unfinishedSection.name} has the most unfinished grade records.` });
    }
    if (signals.length === 0) {
      signals.push({ tone: 'brand', icon: CheckCircle2, text: 'No urgent signals yet. New grading and attendance activity will appear here.' });
    }
    return signals;
  }, [attendanceTrend, sectionHealth, studentsBehind]);

  const featuredClass = scheduleSnapshot.current || scheduleSnapshot.next;

  if (!serverDataLoaded) {
    return <WorkspaceSkeleton rows={2} />;
  }

  return (
    <div className="workspace-page">
      {/* Interactive Roll-Call Attendance Modal */}
      <Modal open={Boolean(attendanceSession)} title="Check attendance" onClose={() => setAttendanceSession(null)} size="md" icon={CalendarClock}>
        {attendanceSession && (() => {
          const student = attendanceSession.students[attendanceSession.index];
          const progressPct = Math.round(((attendanceSession.index + 1) / attendanceSession.students.length) * 100);
          return (
            <div className="space-y-5">
              <div>
                <div className="mb-2 flex items-center justify-between text-[12px]">
                  <span className="eyebrow" style={{ color: 'var(--brand)' }}>{attendanceSession.entry.courseName}</span>
                  <span className="font-mono-num font-semibold" style={{ color: 'var(--muted)' }}>
                    {attendanceSession.index + 1} / {attendanceSession.students.length}
                  </span>
                </div>
                <SegmentedProgress value={progressPct} segments={Math.min(10, attendanceSession.students.length)} />
              </div>

              <div className="rounded-[20px] py-6 text-center" style={{ backgroundColor: 'var(--tint-soft)' }}>
                <p className="eyebrow">{attendanceSession.entry.sectionName} · {today}</p>
                <h2 className="mt-2 text-[26px] font-bold tracking-tight" style={{ color: 'var(--ink)' }}>
                  {student.lastName}, {student.firstName}
                </h2>
                <p className="mt-1 text-[13px]" style={{ color: 'var(--muted)' }}>
                  Select today&apos;s attendance status.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => markAttendance('present')}
                  className="flex flex-col items-center gap-2 rounded-[16px] px-3 py-4 text-[14px] font-semibold transition-transform active:scale-[0.97]"
                  style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
                >
                  <Check className="h-5 w-5" />
                  Present
                </button>
                <button
                  type="button"
                  onClick={() => markAttendance('absent')}
                  className="flex flex-col items-center gap-2 rounded-[16px] px-3 py-4 text-[14px] font-semibold transition-transform active:scale-[0.97]"
                  style={{ backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }}
                >
                  <CircleX className="h-5 w-5" />
                  Absent
                </button>
                <button
                  type="button"
                  onClick={() => markAttendance('excuse')}
                  className="flex flex-col items-center gap-2 rounded-[16px] px-3 py-4 text-[14px] font-semibold transition-transform active:scale-[0.97]"
                  style={{ backgroundColor: 'var(--amber-tint)', color: '#9A5B08' }}
                >
                  <CircleAlert className="h-5 w-5" />
                  Excused
                </button>
              </div>
              <p className="text-center text-[12px]" style={{ color: 'var(--muted)' }}>
                Each selection saves immediately to today&apos;s attendance record.
              </p>
            </div>
          );
        })()}
      </Modal>

      {/* Editorial Header + Single Dominant CTA */}
      <Reveal delay={0} immediate as="header" className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Monitoring dashboard</p>
          <h1 className="mt-2 text-[34px] font-bold tracking-[-0.032em] sm:text-[42px]" style={{ color: 'var(--ink)' }}>
            Know who needs you next.
          </h1>
          <p className="mt-2 max-w-2xl text-[15px] leading-[1.55]" style={{ color: 'var(--muted)' }}>
            Follow class momentum, spot missing work, and recognize learners moving ahead.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/student-analytics" className="btn-secondary">
            <BarChart3 className="h-4 w-4" />
            <span>Student analytics</span>
          </Link>
          <Link to="/grading" className="btn-primary btn-arrow-slide">
            <ClipboardList className="h-4 w-4" />
            <span>Open grading</span>
            <ArrowRight className="btn-arrow-icon h-4 w-4" />
          </Link>
        </div>
      </Reveal>

      {/* Tinted 3-Column Stat Strip */}
      <Reveal delay={60} immediate>
        <section className="grid gap-3 rounded-[20px] p-2 sm:grid-cols-3" style={{ backgroundColor: 'var(--tint-soft)' }}>
          <div className="rounded-[16px] p-4 sm:p-5" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
            <p className="eyebrow">Active sections</p>
            <p className="mt-2 text-[32px] font-bold leading-none tracking-tight" style={{ color: 'var(--ink)' }}>
              <CountUp value={activeSections.length} />
            </p>
            <p className="mt-2 text-[13px]" style={{ color: 'var(--muted)' }}>
              Across {chartCourses.length} active course{chartCourses.length === 1 ? '' : 's'}
            </p>
          </div>
          <div className="rounded-[16px] p-4 sm:p-5" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
            <p className="eyebrow">Active learners</p>
            <p className="mt-2 text-[32px] font-bold leading-none tracking-tight" style={{ color: 'var(--ink)' }}>
              <CountUp value={activeStudents.length} />
            </p>
            <p className="mt-2 text-[13px]" style={{ color: 'var(--muted)' }}>
              {studentsBehind.length > 0 ? `${studentsBehind.length} needing follow-up` : 'All learners on track'}
            </p>
          </div>
          <div className="rounded-[16px] p-4 sm:p-5" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
            <div className="flex items-center justify-between">
              <p className="eyebrow">Grade completion</p>
              <span className="font-mono-num text-[12px] font-semibold" style={{ color: 'var(--brand)' }}>
                {avgCompletion}%
              </span>
            </div>
            <p className="mt-2 text-[32px] font-bold leading-none tracking-tight" style={{ color: 'var(--ink)' }}>
              <CountUp value={avgCompletion} suffix="%" />
            </p>
            <SegmentedProgress value={avgCompletion} segments={10} className="mt-3" label="Overall grading completion" />
          </div>
        </section>
      </Reveal>

      {/* Hero Daily Card — Solid Brand Emerald Card with Avatar Stack & Inner Black CTA */}
      <Reveal delay={120} immediate>
        {featuredClass ? (
          <section className="workspace-hero">
            <div className="relative z-10 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/18 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.09em] text-white backdrop-blur-sm">
                  <CalendarClock className="h-3.5 w-3.5" />
                  {scheduleSnapshot.current ? 'Class in progress' : 'Up next today'}
                </span>
                <span className="font-mono-num rounded-full bg-black/25 px-3 py-1 text-[11px] font-semibold text-emerald-100">
                  {formatTime(featuredClass.start)} – {formatTime(featuredClass.end)}
                </span>
                {featuredClass.room && (
                  <span className="rounded-full bg-white/14 px-3 py-1 text-[11px] font-medium text-emerald-50">
                    {featuredClass.room}
                  </span>
                )}
              </div>

              <h2
                className="mt-4 truncate text-[28px] font-bold leading-[1.1] tracking-[-0.03em] text-white sm:text-[32px]"
                style={{ fontFamily: "'Inter Tight', sans-serif", color: '#ffffff' }}
              >
                {featuredClass.courseName}
              </h2>
              <p className="mt-1 text-[15px] text-emerald-100/90">
                {featuredClass.sectionName} · {scheduleSnapshot.entries.length} scheduled class{scheduleSnapshot.entries.length === 1 ? '' : 'es'} on {scheduleSnapshot.todayKey}
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-4">
                <AvatarStack names={featuredClass.studentNames} totalCount={featuredClass.studentCount} max={4} onSolid />
                <span className="text-[13px] font-medium text-emerald-50/90">
                  {featuredClass.studentCount} active learner{featuredClass.studentCount === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            <div className="relative z-10 mt-6 flex flex-col gap-2 sm:flex-row lg:mt-0 lg:flex-col lg:min-w-[220px]">
              {scheduleSnapshot.current ? (
                scheduleSnapshot.current.hasGradingSystem ? (
                  <button type="button" onClick={() => openAttendance(scheduleSnapshot.current)} className="btn-hero-primary btn-arrow-slide w-full">
                    <CalendarClock className="h-4 w-4" />
                    <span>Check attendance</span>
                    <ArrowRight className="btn-arrow-icon h-4 w-4" />
                  </button>
                ) : (
                  <Link to="/grading-settings" className="btn-hero-primary btn-arrow-slide w-full">
                    <CalendarClock className="h-4 w-4" />
                    <span>Assign grading system</span>
                    <ArrowRight className="btn-arrow-icon h-4 w-4" />
                  </Link>
                )
              ) : (
                <Link to={`/grading/${featuredClass.sectionId}`} className="btn-hero-primary btn-arrow-slide w-full">
                  <ClipboardList className="h-4 w-4" />
                  <span>Open class</span>
                  <ArrowRight className="btn-arrow-icon h-4 w-4" />
                </Link>
              )}
              <Link to="/my-schedule" className="btn-hero-secondary w-full">
                <span>View full schedule</span>
              </Link>
            </div>
          </section>
        ) : (
          <section className="workspace-panel">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3.5">
                <span
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px]"
                  style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand)' }}
                >
                  <CalendarClock className="h-5 w-5" />
                </span>
                <div>
                  <p className="eyebrow" style={{ color: 'var(--brand)' }}>Today · {scheduleSnapshot.todayKey}</p>
                  <h2 className="mt-0.5 text-[18px] font-bold" style={{ color: 'var(--ink)' }}>
                    No classes scheduled today
                  </h2>
                  <p className="text-[13px]" style={{ color: 'var(--muted)' }}>
                    Use this time to update grades or plan upcoming sessions.
                  </p>
                </div>
              </div>
              <Link to="/my-schedule" className="btn-secondary shrink-0">
                <CalendarClock className="h-4 w-4" />
                <span>Open schedule</span>
              </Link>
            </div>
          </section>
        )}

        {scheduleSnapshot.entries.length > 0 && (
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {scheduleSnapshot.entries.map((entry) => (
              <Link
                key={entry.id}
                to={`/grading/${entry.sectionId}`}
                className="flex items-center justify-between gap-3 rounded-[16px] px-4 py-3 transition-shadow hover:shadow-md"
                style={{
                  backgroundColor: entry.isCurrent ? 'var(--brand-tint)' : 'var(--surface)',
                  boxShadow: 'var(--shadow-card)',
                  opacity: entry.isPast ? 0.65 : 1,
                }}
              >
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-semibold" style={{ color: entry.isCurrent ? 'var(--brand-ink)' : 'var(--ink)' }}>
                    {entry.courseName}
                  </span>
                  <span className="mt-0.5 block truncate text-[12px]" style={{ color: 'var(--muted)' }}>
                    {entry.sectionName} · {entry.isCurrent ? 'In progress' : entry.isPast ? 'Completed' : 'Upcoming'}
                  </span>
                </span>
                <span className="font-mono-num shrink-0 text-[12px] font-semibold" style={{ color: entry.isCurrent ? 'var(--brand-ink)' : 'var(--muted)' }}>
                  {formatTime(entry.start)}
                </span>
              </Link>
            ))}
          </div>
        )}
      </Reveal>

      {/* Row 1: Class Performance Trend + Signals Rail */}
      <div className="grid gap-5 xl:grid-cols-[1.35fr_0.65fr]">
        <Reveal delay={70}>
          <section className="workspace-panel h-full">
            <PanelHeading eyebrow="Momentum" title="Class performance trend" icon={LineChartIcon} action={chartScopeControls} />
            {assessmentTrend.length > 0 ? (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={assessmentTrend} margin={{ top: 12, right: 12, left: -18, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} tickFormatter={(value) => `${value}%`} />
                    <Tooltip contentStyle={chartTooltipStyle} formatter={(value, name) => [`${value}%`, name === 'average' ? 'Average score' : '']} />
                    <Line type="monotone" dataKey="average" stroke="#0AA64F" strokeWidth={3} dot={{ r: 3.5, fill: '#0AA64F', strokeWidth: 0 }} activeDot={{ r: 6 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={ClipboardList}
                title="Your performance line starts with the first score"
                description="Add dated assessments and scores to track whether your classes are gaining momentum."
                action={<Link to="/grading" className="btn-secondary">Open grading</Link>}
              />
            )}
          </section>
        </Reveal>

        <Reveal delay={140}>
          <section className="workspace-panel flex h-full flex-col">
            <PanelHeading eyebrow="Signals" title="What deserves attention" icon={ShieldAlert} />
            <div className="flex-1 space-y-2.5">
              {monitoringSignals.map((signal, index) => {
                const SignalIcon = signal.icon;
                return (
                  <div
                    key={`${signal.tone}-${index}`}
                    className="flex gap-3 rounded-[16px] p-3.5"
                    style={{
                      backgroundColor:
                        signal.tone === 'red'
                          ? 'var(--danger-tint)'
                          : signal.tone === 'amber'
                            ? 'var(--amber-tint)'
                            : 'var(--brand-tint)',
                    }}
                  >
                    <SignalIcon
                      className="mt-0.5 h-4 w-4 shrink-0"
                      style={{
                        color:
                          signal.tone === 'red'
                            ? 'var(--danger)'
                            : signal.tone === 'amber'
                              ? '#B45309'
                              : 'var(--brand)',
                      }}
                    />
                    <p className="text-[13px] leading-[1.55]" style={{ color: 'var(--ink)' }}>
                      {signal.text}
                    </p>
                  </div>
                );
              })}
            </div>
            <p className="mt-4 pt-3 text-[12px] leading-5" style={{ borderTop: '1px solid var(--line)', color: 'var(--muted)' }}>
              Signals combine grade status, missing scores, attendance, and grading progress.
            </p>
          </section>
        </Reveal>
      </div>

      {/* Row 2: Attendance Pulse + Segmented Section Health */}
      <div className="grid gap-5 xl:grid-cols-2">
        <Reveal delay={70}>
          <section className="workspace-panel h-full">
            <PanelHeading eyebrow="Attendance" title="Attendance pulse" icon={Users} action={chartScopeControls} />
            {attendanceTrend.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={attendanceTrend} margin={{ top: 12, right: 12, left: -18, bottom: 4 }}>
                    <defs>
                      <linearGradient id="attendanceFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0AA64F" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#0AA64F" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} tickFormatter={(value) => `${value}%`} />
                    <Tooltip contentStyle={chartTooltipStyle} formatter={(value) => [`${value}%`, 'Attendance']} />
                    <Area type="monotone" dataKey="rate" stroke="#0AA64F" strokeWidth={2.5} fill="url(#attendanceFill)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={Users}
                title="Attendance pulse is waiting for records"
                description="Mark attendance on class dates to uncover presence patterns over time."
              />
            )}
          </section>
        </Reveal>

        <Reveal delay={140}>
          <section className="workspace-panel h-full">
            <PanelHeading
              eyebrow="Class health"
              title="Grading progress by section"
              icon={BarChart3}
              action={
                <Link to="/grading" className="btn-arrow-slide inline-flex items-center gap-1 text-[13px] font-semibold" style={{ color: 'var(--brand)' }}>
                  <span>Open grading</span>
                  <ArrowRight className="btn-arrow-icon h-3.5 w-3.5" />
                </Link>
              }
            />
            {sectionHealth.length > 0 ? (
              <div className="space-y-3">
                {sectionHealth.slice(0, 6).map((section) => (
                  <Link
                    key={section.id}
                    to={`/grading/${section.id}`}
                    className="block rounded-[14px] p-3 transition-colors hover:bg-[var(--tint-soft)]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold" style={{ color: 'var(--ink)' }}>
                          {section.name}
                        </p>
                        <p className="truncate text-[12px]" style={{ color: 'var(--muted)' }}>
                          {section.courseName} · {section.studentCount} learners
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <span
                          className="font-mono-num inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: section.progress === 100 ? 'var(--brand-tint)' : 'var(--tint-soft)',
                            color: section.progress === 100 ? 'var(--brand-ink)' : 'var(--ink)',
                          }}
                        >
                          {section.progress}%
                        </span>
                      </div>
                    </div>
                    <SegmentedProgress
                      value={section.progress}
                      segments={10}
                      tone={section.progress === 100 ? 'brand' : section.progress < 40 ? 'amber' : 'brand'}
                      className="mt-2.5"
                    />
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={GraduationCap}
                title="Your section health map is empty"
                description="Create a course and add a section to start monitoring grading completion."
                action={<Link to="/courses" className="btn-primary">Create a course</Link>}
              />
            )}
          </section>
        </Reveal>
      </div>

      {/* Row 3: Ranked Feed Rows — Top Students + Students Falling Behind */}
      <div className="grid gap-5 xl:grid-cols-2">
        <Reveal delay={70}>
          <section className="workspace-panel h-full">
            <PanelHeading
              eyebrow="Leaderboard"
              title={`Top ${leaderboardLimit} learners`}
              icon={Medal}
              action={
                <div className="flex flex-wrap items-center gap-2">
                  {leaderboardControls}
                  <Link to="/leaderboard" className="text-[12px] font-semibold hover:underline" style={{ color: 'var(--brand)' }}>
                    Full board
                  </Link>
                </div>
              }
            />
            {topStudents.length > 0 ? (
              <div className="space-y-1">
                {topStudents.map((item, index) => (
                  <Link
                    key={item.student.id}
                    to={`/student-grades/${item.student.id}`}
                    className="group flex items-center gap-3 rounded-[14px] px-2.5 py-2.5 transition-colors hover:bg-[var(--tint-soft)]"
                  >
                    <span
                      className="font-mono-num w-6 shrink-0 text-center text-[12px] font-semibold"
                      style={{ color: index < 3 ? 'var(--brand)' : 'var(--muted)' }}
                    >
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold" style={{ color: 'var(--ink)' }}>
                        {item.student.lastName}, {item.student.firstName}
                      </span>
                      <span className="block truncate text-[12px]" style={{ color: 'var(--muted)' }}>
                        {item.course?.name || 'No course'} · {item.section?.name || 'No section'}
                      </span>
                    </span>
                    <span
                      className="font-mono-num shrink-0 rounded-full px-3 py-1 text-[13px] font-bold"
                      style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
                    >
                      {item.gradePoint.toFixed(2)}
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Medal}
                title="Top rankings appear after scores are recorded"
                description="Learners with computed grades will be ranked here automatically."
              />
            )}
          </section>
        </Reveal>

        <Reveal delay={140}>
          <section className="workspace-panel h-full">
            <PanelHeading
              eyebrow="Intervention"
              title="Learners needing support"
              icon={TrendingDown}
              action={
                <Link to="/student-analytics" className="btn-arrow-slide inline-flex items-center gap-1 text-[13px] font-semibold" style={{ color: 'var(--brand)' }}>
                  <span>Open analytics</span>
                  <ArrowRight className="btn-arrow-icon h-3.5 w-3.5" />
                </Link>
              }
            />
            {studentsBehind.length > 0 ? (
              <div className="space-y-1.5">
                {studentsBehind.map((item) => (
                  <Link
                    key={item.student.id}
                    to={`/student-grades/${item.student.id}`}
                    className="flex items-center gap-3 rounded-[14px] px-2.5 py-2.5 transition-colors hover:bg-[var(--tint-soft)]"
                  >
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px]"
                      style={{
                        backgroundColor: item.riskScore >= 5 ? 'var(--danger-tint)' : 'var(--amber-tint)',
                        color: item.riskScore >= 5 ? 'var(--danger)' : '#B45309',
                      }}
                    >
                      <AlertTriangle className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold" style={{ color: 'var(--ink)' }}>
                        {item.student.lastName}, {item.student.firstName}
                      </span>
                      <span className="block truncate text-[12px]" style={{ color: 'var(--muted)' }}>
                        {item.riskReasons.join(' · ')}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span
                        className="font-mono-num block text-[14px] font-bold"
                        style={{ color: item.gradePoint != null && item.gradePoint <= 3 ? '#B45309' : 'var(--danger)' }}
                      >
                        {item.gradePoint != null ? item.gradePoint.toFixed(2) : 'N/A'}
                      </span>
                      <span className="font-mono-num text-[11px]" style={{ color: 'var(--muted)' }}>
                        {item.completionRate}% done
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={CheckCircle2}
                title="No learners are falling behind"
                description="Keep recording scores and attendance to maintain a clear queue."
              />
            )}
          </section>
        </Reveal>
      </div>

      {/* Monitoring Queue Table */}
      <Reveal delay={70}>
        <section className="workspace-panel">
          <PanelHeading
            eyebrow="Monitoring queue"
            title="Every learner who needs a check-in"
            icon={ShieldAlert}
            action={<span className="text-[12px] font-medium" style={{ color: 'var(--muted)' }}>Sorted by urgency</span>}
          />
          {studentsBehind.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px]">
                <thead>
                  <tr>
                    <th className="table-header rounded-l-[12px]">Student</th>
                    <th className="table-header">Section</th>
                    <th className="table-header">Grade point</th>
                    <th className="table-header">Attendance</th>
                    <th className="table-header">Missing work</th>
                    <th className="table-header rounded-r-[12px] text-right">Review</th>
                  </tr>
                </thead>
                <tbody>
                  {studentsBehind.map((item) => (
                    <tr key={item.student.id} className="table-row-hover group">
                      <td className="table-cell">
                        <span className="font-semibold" style={{ color: 'var(--ink)' }}>
                          {item.student.lastName}, {item.student.firstName}
                        </span>
                        <span className="mt-0.5 block text-[12px]" style={{ color: 'var(--muted)' }}>
                          {item.riskReasons.join(' · ')}
                        </span>
                      </td>
                      <td className="table-cell">{item.section?.name || 'No section'}</td>
                      <td className="table-cell font-mono-num font-semibold">{item.gradePoint != null ? item.gradePoint.toFixed(2) : 'N/A'}</td>
                      <td className="table-cell font-mono-num">{item.attendanceRate != null ? `${item.attendanceRate}%` : 'No records'}</td>
                      <td className="table-cell font-mono-num">{item.missingScores || 'None'}</td>
                      <td className="table-cell text-right">
                        <Link
                          to={`/student-grades/${item.student.id}`}
                          className="btn-icon-sm inline-flex"
                          title={`Review ${item.student.firstName} ${item.student.lastName}`}
                        >
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-inline">
              <CheckCircle2 className="h-5 w-5" style={{ color: 'var(--brand)' }} />
              <span>Your monitoring queue is clear.</span>
            </div>
          )}
        </section>
      </Reveal>

      {data.courses.length === 0 && (
        <Reveal delay={70}>
          <section className="workspace-panel">
            <EmptyState
              icon={GraduationCap}
              title="Start your monitoring workspace"
              description="Create your first course and section so eSIMS can track class performance and attendance."
              ghostGrid
              action={
                <Link to="/courses" className="btn-primary btn-arrow-slide">
                  <GraduationCap className="h-4 w-4" />
                  <span>Create a course</span>
                  <ArrowRight className="btn-arrow-icon h-4 w-4" />
                </Link>
              }
            />
          </section>
        </Reveal>
      )}
    </div>
  );
}
