import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { computeFinalGrade, resolveStudentRemark, getRemarkToneStyle } from '../utils/gradeComputation';
import { Users, Search, ArrowRight, X, FolderOpen } from '../icons';
import DataTable from '../components/DataTable';
import { CountUp, EmptyState, Reveal } from '../components/ui/DesignPrimitives';

export default function AllStudents() {
  const { data, getActiveCourses, getActiveSections, getGradeSettingsForCourse } = useData();
  const [search, setSearch] = useState('');
  const [selectedCourse, setSelectedCourse] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [selectedRemark, setSelectedRemark] = useState('all');

  const activeCourses = getActiveCourses();
  const activeSections = getActiveSections();
  const allArchived = data.courses.length > 0 && activeCourses.length === 0;
  const activeSectionIds = useMemo(() => new Set(activeSections.map((section) => section.id)), [activeSections]);
  const enrolledStudents = useMemo(
    () => data.students.filter((student) => activeSectionIds.has(student.sectionId)),
    [activeSectionIds, data.students]
  );

  const validCourseId = activeCourses.some((c) => c.id === selectedCourse) ? selectedCourse : '';
  const filteredSections = useMemo(
    () => (validCourseId ? activeSections.filter((s) => s.courseId === validCourseId) : activeSections),
    [activeSections, validCourseId]
  );
  const validSectionId = filteredSections.some((s) => s.id === selectedSection) ? selectedSection : '';

  const resolvedByStudentId = useMemo(() => {
    const map = new Map();
    const sectionMap = new Map(activeSections.map((section) => [section.id, section]));
    enrolledStudents.forEach((student) => {
      const section = sectionMap.get(student.sectionId);
      const gradeSettings = getGradeSettingsForCourse(section?.courseId);
      const grade = computeFinalGrade(student.id, {
        writtenAssessments: (data.writtenAssessments || []).filter((w) => w.sectionId === student.sectionId),
        performanceActivities: (data.performanceActivities || []).filter((p) => p.sectionId === student.sectionId),
        attendanceRecords: (data.attendanceRecords || []).filter((a) => a.sectionId === student.sectionId),
        majorExams: (data.majorExams || []).filter((m) => m.sectionId === student.sectionId),
        customAssessments: (data.customAssessments || []).filter((c) => c.sectionId === student.sectionId),
      }, gradeSettings);
      map.set(student.id, resolveStudentRemark(student, grade));
    });
    return map;
  }, [activeSections, data, enrolledStudents, getGradeSettingsForCourse]);

  const scopedStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrolledStudents
      .filter((s) => {
        if (validSectionId) return s.sectionId === validSectionId;
        if (validCourseId) return filteredSections.some((sec) => sec.id === s.sectionId);
        return true;
      })
      .filter((s) => {
        if (selectedRemark === 'all') return true;
        const resolved = resolvedByStudentId.get(s.id);
        return resolved?.key === selectedRemark;
      })
      .filter((s) => {
        if (!q) return true;
        return `${s.firstName || ''} ${s.lastName || ''} ${s.studentNumber || ''} ${s.email || ''}`.toLowerCase().includes(q);
      });
  }, [enrolledStudents, filteredSections, resolvedByStudentId, search, selectedRemark, validCourseId, validSectionId]);

  const filteredStudents = useMemo(() => (
    Array.from(
      scopedStudents.reduce((groups, student) => {
        const identity = student.studentNumber?.trim().toLowerCase() || `record:${student.id}`;
        const existing = groups.get(identity);
        if (existing) {
          existing.enrollments.push(student);
        } else {
          groups.set(identity, { ...student, groupKey: identity, enrollments: [student] });
        }
        return groups;
      }, new Map()).values()
    ).sort((a, b) => (a.lastName || '').localeCompare(b.lastName || ''))
  ), [scopedStudents]);

  const getStudentSection = (student) => {
    const section = activeSections.find((s) => s.id === student.sectionId) || data.sections.find((s) => s.id === student.sectionId);
    const course = section ? (activeCourses.find((c) => c.id === section.courseId) || data.courses.find((c) => c.id === section.courseId)) : null;
    return { section, course };
  };

  const coursesSections = useMemo(() => activeCourses.map((course) => ({
    ...course,
    sections: activeSections.filter((s) => s.courseId === course.id).map((sec) => ({
      ...sec,
      studentCount: enrolledStudents.filter((st) => st.sectionId === sec.id).length,
    })),
  })), [activeCourses, activeSections, enrolledStudents]);

  const hasFilters = Boolean(search.trim() || validCourseId || validSectionId || selectedRemark !== 'all');

  const clearFilters = () => {
    setSearch('');
    setSelectedCourse('');
    setSelectedSection('');
    setSelectedRemark('all');
  };

  const columns = [
    {
      key: 'index',
      header: '#',
      width: '48px',
      render: (_, idx) => <span className="font-mono-num text-[12px]" style={{ color: 'var(--muted)' }}>{String(idx + 1).padStart(2, '0')}</span>,
    },
    {
      key: 'studentNumber',
      header: 'Student No.',
      render: (row) => <span className="font-mono-num text-[13px]" style={{ color: 'var(--muted)' }}>{row.studentNumber || '—'}</span>,
    },
    {
      key: 'name',
      header: 'Learner',
      render: (row) => (
        <span className="font-semibold" style={{ color: 'var(--ink)' }}>
          {row.lastName}, {row.firstName} {row.middleName ? `${row.middleName.charAt(0)}.` : ''}
        </span>
      ),
    },
    {
      key: 'gender',
      header: 'Gender',
      render: (row) => <span style={{ color: 'var(--muted)' }}>{row.gender || '—'}</span>,
    },
    {
      key: 'courseSection',
      header: 'Courses / Sections',
      render: (row) => (
        <div className="space-y-1 text-[12px]">
          {row.enrollments.map((enrollment) => {
            const { section, course } = getStudentSection(enrollment);
            return (
              <div key={enrollment.id} className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium" style={{ color: 'var(--ink)' }}>{course?.name || '—'}</span>
                <span className="rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}>
                  {section?.name || '—'}
                </span>
              </div>
            );
          })}
        </div>
      ),
    },
    {
      key: 'remark',
      header: 'Status',
      render: (row) => (
        <div className="flex flex-col items-start gap-1">
          {row.enrollments.map((enrollment) => {
            const resolved = resolvedByStudentId.get(enrollment.id) || resolveStudentRemark(enrollment, null);
            return (
              <span
                key={enrollment.id}
                className="inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                style={getRemarkToneStyle(resolved.tone)}
                title={resolved.reason}
              >
                {resolved.shortLabel}
              </span>
            );
          })}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      cellClassName: 'text-right',
      render: (row) => (
        <div className="flex justify-end gap-2">
          <Link
            to={`/students/${row.id}`}
            className="rounded-full px-2.5 py-1 text-[12px] font-semibold transition-colors hover:bg-[var(--tint-soft)]"
            style={{ color: 'var(--ink)' }}
          >
            Profile
          </Link>
          <Link
            to={`/student-grades/${row.id}`}
            className="rounded-full px-2.5 py-1 text-[12px] font-semibold transition-colors"
            style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
          >
            Grades
          </Link>
        </div>
      ),
    },
  ];

  return (
    <div className="workspace-page">
      <Reveal delay={0} immediate className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Directory</p>
          <h1 className="mt-2 text-[34px] font-bold tracking-[-0.032em] sm:text-[40px]" style={{ color: 'var(--ink)' }}>
            Students
          </h1>
          <p className="mt-1.5 text-[15px]" style={{ color: 'var(--muted)' }}>
            Browse all enrolled learners across active courses or open a section roster directly.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="font-mono-num inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-semibold"
            style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
          >
            <Users className="h-3.5 w-3.5" />
            {filteredStudents.length} learner{filteredStudents.length === 1 ? '' : 's'}
          </span>
        </div>
      </Reveal>

      {/* Learner Directory KPI Strip */}
      {enrolledStudents.length > 0 && (() => {
        let passed = 0;
        let incomplete = 0;
        let flagged = 0;
        enrolledStudents.forEach((student) => {
          const resolved = resolvedByStudentId.get(student.id);
          if (resolved?.code === 'PASSED') passed += 1;
          else if (resolved?.code === 'INC') incomplete += 1;
          else if (resolved?.code === 'FAILED' || resolved?.isDropped) flagged += 1;
        });
        return (
          <Reveal delay={35} immediate>
            <div className="grid grid-cols-2 gap-2.5 rounded-[20px] p-2 sm:grid-cols-4" style={{ backgroundColor: 'var(--tint-soft)' }}>
              {[
                { label: 'Active Enrollments', value: enrolledStudents.length },
                { label: 'Passed', value: passed, accent: 'var(--brand)' },
                { label: 'Incomplete (INC)', value: incomplete, accent: incomplete > 0 ? 'var(--amber-ink)' : 'var(--muted)' },
                { label: 'Failed / Dropped', value: flagged, accent: flagged > 0 ? 'var(--danger)' : 'var(--muted)' },
              ].map((stat) => (
                <div key={stat.label} className="rounded-[16px] p-3.5" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
                  <p className="eyebrow">{stat.label}</p>
                  <p className="font-mono-num mt-1.5 text-[24px] font-bold leading-none" style={{ color: stat.accent || 'var(--ink)' }}>
                    <CountUp value={stat.value} />
                  </p>
                </div>
              ))}
            </div>
          </Reveal>
        );
      })()}

      {/* Active Section Quick Links */}
      {coursesSections.some((c) => c.sections.length > 0) && (
        <Reveal delay={60} immediate>
          <section className="workspace-panel">
            <div className="mb-3 flex items-center justify-between">
              <p className="eyebrow">Manage roster by section</p>
              <span className="font-mono-num text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
                {activeSections.length} active section{activeSections.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {coursesSections.flatMap((course) =>
                course.sections.map((section) => (
                  <Link
                    key={section.id}
                    to={`/sections/${section.id}/students`}
                    className="group flex items-center justify-between gap-2 rounded-[14px] p-3 transition-colors hover:bg-[var(--brand-tint)]"
                    style={{ backgroundColor: 'var(--tint-soft)' }}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold" style={{ color: 'var(--ink)' }}>
                        {section.name}
                      </p>
                      <p className="truncate text-[11px]" style={{ color: 'var(--muted)' }}>
                        {course.name}
                      </p>
                    </div>
                    <span
                      className="font-mono-num inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                      style={{ backgroundColor: 'var(--surface)', color: 'var(--ink)' }}
                    >
                      <Users className="h-3 w-3" style={{ color: 'var(--brand)' }} />
                      {section.studentCount}
                    </span>
                  </Link>
                ))
              )}
            </div>
          </section>
        </Reveal>
      )}

      {/* Search & Filter Toolbar */}
      {enrolledStudents.length > 0 && (
        <Reveal delay={110} immediate>
          <section
            className="rounded-[16px] p-3"
            style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)', border: '1px solid var(--line)' }}
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-12">
              <label className="relative block sm:col-span-2 lg:col-span-5">
                <span className="sr-only">Search students</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
                <input
                  type="text"
                  className="input-field h-9 pl-8 pr-3 text-xs"
                  placeholder="Search by name, student number, or email..."
                  aria-label="Search students"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>

              <select
                aria-label="Filter by course"
                className="select-field h-9 text-xs font-medium lg:col-span-3"
                value={validCourseId}
                onChange={(e) => { setSelectedCourse(e.target.value); setSelectedSection(''); }}
              >
                <option value="">All Courses</option>
                {activeCourses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>

              <select
                aria-label="Filter by section"
                className="select-field h-9 text-xs font-medium lg:col-span-2"
                value={validSectionId}
                onChange={(e) => setSelectedSection(e.target.value)}
              >
                <option value="">All Sections</option>
                {filteredSections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>

              <div className="flex items-center gap-2 lg:col-span-2">
                <select
                  aria-label="Filter by status"
                  className="select-field h-9 flex-1 text-xs font-medium"
                  value={selectedRemark}
                  onChange={(e) => setSelectedRemark(e.target.value)}
                >
                  <option value="all">All Statuses</option>
                  <option value="passed">Passed</option>
                  <option value="failed">Failed</option>
                  <option value="incomplete">Incomplete (INC)</option>
                  <option value="unofficially_dropped">Unoff. Dropped (UD)</option>
                  <option value="dropped">Dropped (DRP)</option>
                </select>

                {hasFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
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
      )}

      {/* Results Table or Designed Empty State */}
      <Reveal delay={150}>
        {filteredStudents.length === 0 ? (
          <div className="workspace-panel">
            <EmptyState
              icon={enrolledStudents.length === 0 ? FolderOpen : Users}
              title={allArchived ? 'Your classes are archived' : enrolledStudents.length === 0 ? 'No enrolled learners yet' : 'No learners match your filters'}
              description={allArchived ? 'Their rosters are still here, view only. Open Courses to see them.' : enrolledStudents.length === 0 ? 'Open a course section to add or import your class roster.' : 'Try clearing a filter or searching with a different name or ID.'}
              ghostGrid
              action={
                enrolledStudents.length === 0 ? (
                  <Link to="/courses" className="btn-primary btn-arrow-slide">
                    <FolderOpen className="h-4 w-4" />
                    <span>{allArchived ? 'View archived courses' : 'Go to courses'}</span>
                    <ArrowRight className="btn-arrow-icon h-4 w-4" />
                  </Link>
                ) : (
                  <button type="button" onClick={clearFilters} className="btn-secondary">
                    Clear filters
                  </button>
                )
              }
            />
          </div>
        ) : (
          <DataTable columns={columns} data={filteredStudents} defaultPageSize={25} rowKey="groupKey" />
        )}
      </Reveal>
    </div>
  );
}
