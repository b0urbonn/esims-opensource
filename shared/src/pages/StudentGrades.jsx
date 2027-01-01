import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { Search, GraduationCap, Eye, Users, ChevronRight, X, BookOpen, CalendarCheck, CheckCircle2, Clock3, ArrowRight } from '../icons';
import { computeFinalGrade, resolveStudentRemark, getRemarkToneStyle } from '../utils/gradeComputation';
import { EmptyState, Reveal, SegmentedProgress } from '../components/ui/DesignPrimitives';

export default function StudentGrades() {
  const { data, getActiveStudents, getActiveSections, getActiveCourses, getGradeSettingsForCourse } = useData();
  const [selectedCourse, setSelectedCourse] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [search, setSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [browseAll, setBrowseAll] = useState(false);

  const activeCourses = getActiveCourses();
  const activeStudents = getActiveStudents();
  const activeSections = getActiveSections();

  const validCourseId = activeCourses.some((c) => c.id === selectedCourse) ? selectedCourse : '';
  const visibleSections = useMemo(
    () => (validCourseId ? activeSections.filter((s) => s.courseId === validCourseId) : activeSections),
    [activeSections, validCourseId]
  );
  const validSectionId = visibleSections.some((s) => s.id === selectedSection) ? selectedSection : '';

  const matchingStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeStudents
      .filter((s) => {
        if (validSectionId) return s.sectionId === validSectionId;
        if (validCourseId) return visibleSections.some((sec) => sec.id === s.sectionId);
        return true;
      })
      .filter((s) => {
        if (!q) return true;
        return `${s.firstName || ''} ${s.lastName || ''} ${s.studentNumber || ''}`.toLowerCase().includes(q);
      })
      .sort((a, b) => (a.lastName || '').localeCompare(b.lastName || ''));
  }, [activeStudents, search, validCourseId, validSectionId, visibleSections]);

  const showResults = Boolean(search.trim() || validSectionId || validCourseId || browseAll);

  const getStudentInfo = (student) => {
    const section = activeSections.find((s) => s.id === student.sectionId) || data.sections.find((s) => s.id === student.sectionId);
    const course = section ? (activeCourses.find((c) => c.id === section.courseId) || data.courses.find((c) => c.id === section.courseId)) : null;
    const gradeSettings = getGradeSettingsForCourse(course?.id);

    const sectionWritten = data.writtenAssessments.filter((w) => w.sectionId === student.sectionId);
    const sectionActivities = data.performanceActivities.filter((p) => p.sectionId === student.sectionId);
    const sectionAttendance = data.attendanceRecords.filter((a) => a.sectionId === student.sectionId);
    const sectionExams = data.majorExams.filter((m) => m.sectionId === student.sectionId);

    const grade = computeFinalGrade(student.id, {
      writtenAssessments: sectionWritten,
      performanceActivities: sectionActivities,
      attendanceRecords: sectionAttendance,
      majorExams: sectionExams,
      customAssessments: (data.customAssessments || []).filter((a) => a.sectionId === student.sectionId),
    }, gradeSettings);

    const attendance = sectionAttendance.reduce((summary, record) => {
      const status = record.records?.[student.id] || record.entries?.find((entry) => entry.studentId === student.id)?.status;
      if (status === 'present') summary.present += 1;
      if (status === 'excuse') summary.excuse += 1;
      if (status === 'absent') summary.absent += 1;
      return summary;
    }, { present: 0, excuse: 0, absent: 0 });
    const resolved = resolveStudentRemark(student, grade);
    return { section, course, grade, resolved, attendance, categoryResults: grade.components.categories || [] };
  };

  const selectedStudent = activeStudents.find((student) => student.id === selectedStudentId);
  const selectedInfo = selectedStudent ? getStudentInfo(selectedStudent) : null;

  const hasFilters = Boolean(search || validCourseId || validSectionId || browseAll);

  const clearAll = () => {
    setSearch('');
    setSelectedCourse('');
    setSelectedSection('');
    setSelectedStudentId('');
    setBrowseAll(false);
  };

  return (
    <div className="workspace-page">
      <Reveal delay={0} immediate className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Reports</p>
          <h1 className="mt-2 text-[34px] font-bold tracking-[-0.032em] sm:text-[40px]" style={{ color: 'var(--ink)' }}>
            Student grades
          </h1>
          <p className="mt-1.5 max-w-xl text-[15px]" style={{ color: 'var(--muted)' }}>
            Search by learner name or pick a course and section to inspect live grade breakdowns.
          </p>
        </div>
        <span
          className="font-mono-num inline-flex items-center gap-1.5 self-start rounded-full px-3.5 py-1.5 text-[12px] font-semibold sm:self-auto"
          style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
        >
          <Users className="h-3.5 w-3.5" />
          {activeStudents.length} learner{activeStudents.length === 1 ? '' : 's'}
        </span>
      </Reveal>

      {/* Aligned Search & Filter Grid */}
      <Reveal delay={60} immediate>
        <section
          className="rounded-[16px] p-3"
          style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)', border: '1px solid var(--line)' }}
        >
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-12">
            <label className="relative block sm:col-span-2 lg:col-span-5">
              <span className="sr-only">Search students by name or student number</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
              <input
                type="text"
                className="input-field h-9 pl-8 pr-3 text-xs"
                placeholder="Search by name or student number..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setSelectedStudentId(''); }}
              />
            </label>

            <select
              className="select-field h-9 text-xs font-medium lg:col-span-3"
              aria-label="Filter by course"
              value={validCourseId}
              onChange={(e) => { setSelectedCourse(e.target.value); setSelectedSection(''); setSelectedStudentId(''); }}
            >
              <option value="">All Courses</option>
              {activeCourses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>

            <div className="flex items-center gap-2 lg:col-span-4">
              <select
                className="select-field h-9 flex-1 text-xs font-medium"
                aria-label="Filter by section"
                value={validSectionId}
                onChange={(e) => { setSelectedSection(e.target.value); setSelectedStudentId(''); }}
              >
                <option value="">All Sections</option>
                {visibleSections.map((s) => {
                  const course = activeCourses.find((c) => c.id === s.courseId);
                  return <option key={s.id} value={s.id}>{s.name}{course ? ` · ${course.code || course.name}` : ''}</option>;
                })}
              </select>

              {hasFilters && (
                <button
                  type="button"
                  onClick={clearAll}
                  className="inline-flex h-9 shrink-0 items-center justify-center rounded-[10px] px-2.5 text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }}
                  title="Reset filters"
                  aria-label="Reset filters"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </section>
      </Reveal>

      {!selectedStudent ? (
        <Reveal delay={110}>
          {!showResults ? (
            <div className="workspace-panel">
              <EmptyState
                icon={Search}
                title="Find a learner's grade report"
                description="Type a name or student number above, pick a section, or browse everyone in your active classes."
                ghostGrid
                action={
                  activeStudents.length > 0 ? (
                    <button type="button" onClick={() => setBrowseAll(true)} className="btn-primary btn-arrow-slide">
                      <Users className="h-4 w-4" />
                      <span>Browse all {activeStudents.length} learners</span>
                      <ArrowRight className="btn-arrow-icon h-4 w-4" />
                    </button>
                  ) : null
                }
              />
            </div>
          ) : matchingStudents.length === 0 ? (
            <div className="workspace-panel">
              <EmptyState
                icon={Users}
                title="No matching learner"
                description="Try a different name, student number, or clear your current section filter."
                action={<button type="button" onClick={clearAll} className="btn-secondary">Clear filters</button>}
              />
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {matchingStudents.map((student) => {
                const sec = activeSections.find((s) => s.id === student.sectionId);
                return (
                  <button
                    key={student.id}
                    type="button"
                    onClick={() => setSelectedStudentId(student.id)}
                    className="group flex items-center justify-between gap-3 rounded-[16px] p-4 text-left transition-shadow hover:shadow-md"
                    style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
                  >
                    <div className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold" style={{ color: 'var(--ink)' }}>
                        {student.lastName}, {student.firstName}
                      </span>
                      <span className="mt-1 flex items-center gap-2 text-[12px]" style={{ color: 'var(--muted)' }}>
                        <span className="font-mono-num">{student.studentNumber || 'No ID'}</span>
                        {sec && (
                          <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}>
                            {sec.name}
                          </span>
                        )}
                      </span>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" style={{ color: 'var(--muted)' }} />
                  </button>
                );
              })}
            </div>
          )}
        </Reveal>
      ) : (
        <div className="space-y-5">
          <Reveal delay={0} immediate className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="eyebrow" style={{ color: 'var(--brand)' }}>Learner grade report</p>
              <h2 className="mt-1 text-[28px] font-bold tracking-tight" style={{ color: 'var(--ink)' }}>
                {selectedStudent.lastName}, {selectedStudent.firstName}
              </h2>
              <p className="font-mono-num mt-0.5 text-[13px]" style={{ color: 'var(--muted)' }}>
                ID {selectedStudent.studentNumber || '—'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setSelectedStudentId('')} className="btn-secondary">
                <X className="h-4 w-4" />
                <span>Choose another</span>
              </button>
              <Link to={`/student-grades/${selectedStudent.id}`} className="btn-primary btn-arrow-slide">
                <Eye className="h-4 w-4" />
                <span>Full printable report</span>
                <ArrowRight className="btn-arrow-icon h-4 w-4" />
              </Link>
            </div>
          </Reveal>

          <Reveal delay={60} immediate className="grid gap-4 md:grid-cols-[1.35fr_1fr]">
            <div className="workspace-panel flex items-center gap-4">
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px]"
                style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand)' }}
              >
                <BookOpen className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <p className="eyebrow">Course and section</p>
                <p className="mt-1 truncate text-[18px] font-bold" style={{ color: 'var(--ink)' }}>
                  {selectedInfo.course?.name || 'Course not assigned'}
                </p>
                <p className="text-[13px]" style={{ color: 'var(--muted)' }}>
                  Section {selectedInfo.section?.name || '—'}
                </p>
              </div>
            </div>

            <div className="workspace-panel flex items-center justify-between gap-4">
              <div>
                <p className="eyebrow">Final grade point</p>
                <p
                  className="font-mono-num mt-1 text-[38px] font-bold leading-none"
                  style={{
                    color: selectedInfo.resolved.code === 'PASSED'
                      ? 'var(--brand)'
                      : selectedInfo.resolved.code === 'FAILED'
                        ? 'var(--danger)'
                        : selectedInfo.resolved.code === 'INC'
                          ? 'var(--amber-ink)'
                          : selectedInfo.resolved.code === 'UD'
                            ? 'var(--orange-ink)'
                            : 'var(--muted)',
                  }}
                >
                  {selectedInfo.grade.gradePoint != null ? selectedInfo.grade.gradePoint.toFixed(2) : '—'}
                </p>
                {selectedInfo.resolved.code === 'INC' && (
                  <p className="mt-1.5 text-xs" style={{ color: 'var(--muted)' }}>
                    {selectedInfo.resolved.reason}
                  </p>
                )}
              </div>
              <span
                className="shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-bold"
                style={getRemarkToneStyle(selectedInfo.resolved.tone)}
                title={selectedInfo.resolved.reason}
              >
                {selectedInfo.resolved.shortLabel}
              </span>
            </div>
          </Reveal>

          <Reveal delay={110} immediate>
            <div className="grid gap-3 rounded-[20px] p-2 sm:grid-cols-3" style={{ backgroundColor: 'var(--tint-soft)' }}>
              {[
                { label: 'Present', value: selectedInfo.attendance.present, icon: CalendarCheck, tone: 'var(--brand)' },
                { label: 'Excused', value: selectedInfo.attendance.excuse, icon: Clock3, tone: 'var(--amber)' },
                { label: 'Absent', value: selectedInfo.attendance.absent, icon: CheckCircle2, tone: 'var(--danger)' },
              ].map((stat) => {
                const StatIcon = stat.icon;
                return (
                  <div key={stat.label} className="rounded-[16px] p-4" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
                    <div className="flex items-center gap-2">
                      <StatIcon className="h-4 w-4" style={{ color: stat.tone }} />
                      <span className="eyebrow">{stat.label}</span>
                    </div>
                    <p className="font-mono-num mt-2 text-[28px] font-bold leading-none" style={{ color: 'var(--ink)' }}>
                      {stat.value}
                    </p>
                  </div>
                );
              })}
            </div>
          </Reveal>

          <Reveal delay={160}>
            <div className="workspace-panel">
              <div className="workspace-panel-heading">
                <div>
                  <p className="eyebrow" style={{ color: 'var(--brand)' }}>Breakdown</p>
                  <h3 className="mt-1 text-[19px] font-bold" style={{ color: 'var(--ink)' }}>
                    Category performance
                  </h3>
                </div>
                <GraduationCap className="h-5 w-5" style={{ color: 'var(--brand)' }} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {selectedInfo.categoryResults.map((category) => (
                  <div key={category.id} className="rounded-[16px] p-4" style={{ backgroundColor: 'var(--tint-soft)' }}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[14px] font-semibold" style={{ color: 'var(--ink)' }}>{category.name}</p>
                      <span className="font-mono-num rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ backgroundColor: 'var(--surface)', color: 'var(--muted)' }}>
                        {category.weight}%
                      </span>
                    </div>
                    <p className="font-mono-num mt-2 text-[26px] font-bold leading-none" style={{ color: 'var(--brand-ink)' }}>
                      {category.percentageScore != null ? `${category.percentageScore.toFixed(1)}%` : '—'}
                    </p>
                    <SegmentedProgress
                      value={category.percentageScore ?? 0}
                      segments={8}
                      className="mt-3"
                      label={`${category.name} score`}
                    />
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
        </div>
      )}
    </div>
  );
}
