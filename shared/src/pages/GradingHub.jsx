import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpDown,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Filter,
  LayoutGrid,
  List,
  Search,
  Settings2,
} from '../icons';
import { useData } from '../context/DataContext';
import { computeFinalGrade } from '../utils/gradeComputation';
import { EmptyState, Reveal, SegmentedProgress } from '../components/ui/DesignPrimitives';

export default function GradingHub() {
  const { data, getActiveSections, getActiveStudents, getGradeSettingsForCourse, gradingCategories } = useData();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('course');
  const [viewMode, setViewMode] = useState(() => localStorage.getItem('esims-grading-view') || 'grid');
  const activeStudents = getActiveStudents();
  const activeSections = getActiveSections();
  const allArchived = data.courses.length > 0 && activeSections.length === 0 && data.sections.length > 0;

  const sectionRows = useMemo(() => activeSections.map((section) => {
    const course = data.courses.find((item) => item.id === section.courseId);
    const gradeSettings = getGradeSettingsForCourse(course?.id);
    const students = activeStudents.filter((student) => student.sectionId === section.id);
    const writtenAssessments = data.writtenAssessments.filter((record) => record.sectionId === section.id);
    const performanceActivities = data.performanceActivities.filter((record) => record.sectionId === section.id);
    const attendanceRecords = data.attendanceRecords.filter((record) => record.sectionId === section.id);
    const majorExams = data.majorExams.filter((record) => record.sectionId === section.id);
    const customAssessments = (data.customAssessments || []).filter((record) => record.sectionId === section.id);
    const assessmentCount = writtenAssessments.length + performanceActivities.length + attendanceRecords.length + majorExams.length + customAssessments.length;
    const complete = students.reduce((count, student) => {
      const grade = computeFinalGrade(student.id, { writtenAssessments, performanceActivities, attendanceRecords, majorExams, customAssessments }, gradeSettings);
      return count + (grade.isComplete ? 1 : 0);
    }, 0);
    const progress = students.length ? Math.round((complete / students.length) * 100) : 0;
    return { ...section, course, students, assessmentCount, complete, progress };
  }), [activeSections, activeStudents, data, getGradeSettingsForCourse]);

  const visibleSections = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return sectionRows
      .filter((section) => {
        const matchesQuery = !normalizedQuery || [section.name, section.course?.name, section.course?.code].filter(Boolean).join(' ').toLowerCase().includes(normalizedQuery);
        const matchesStatus = statusFilter === 'all'
          || (statusFilter === 'needs' && section.progress < 100)
          || (statusFilter === 'ready' && section.progress === 100 && section.students.length > 0);
        return matchesQuery && matchesStatus;
      })
      .sort((a, b) => {
        if (sortBy === 'progress') return a.progress - b.progress;
        if (sortBy === 'students') return b.students.length - a.students.length;
        return `${a.course?.name || ''} ${a.name}`.localeCompare(`${b.course?.name || ''} ${b.name}`);
      });
  }, [query, sectionRows, sortBy, statusFilter]);

  const changeViewMode = (mode) => {
    setViewMode(mode);
    localStorage.setItem('esims-grading-view', mode);
  };

  return (
    <div className="workspace-page">
      <Reveal delay={0} immediate as="header" className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Teach &amp; grade</p>
          <h1 className="mt-2 text-[34px] font-bold tracking-[-0.032em] sm:text-[40px]" style={{ color: 'var(--ink)' }}>
            Grading hub
          </h1>
          <p className="mt-2 max-w-2xl text-[15px] leading-[1.55]" style={{ color: 'var(--muted)' }}>
            Choose a section to record assessments, track completion, or finalize grades. Active model uses{' '}
            <span className="font-mono-num font-semibold" style={{ color: 'var(--ink)' }}>
              {gradingCategories.length}
            </span>{' '}
            {gradingCategories.length === 1 ? 'category' : 'categories'}.
          </p>
        </div>
        <Link to="/grading-settings" className="btn-secondary self-start lg:self-auto">
          <Settings2 className="h-4 w-4" />
          <span>Edit grading model</span>
        </Link>
      </Reveal>

      {/* Rounded-full Search & Filter Toolbar */}
      <Reveal delay={60} immediate>
        <section
          className="rounded-[20px] p-2.5"
          style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
            <label className="relative block min-w-0 flex-1">
              <span className="sr-only">Search sections</span>
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="h-11 w-full rounded-full border-0 pl-11 pr-4 text-[14px] outline-none transition-shadow focus:ring-2"
                style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}
                placeholder="Search by section, course, or code"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2 xl:justify-end">
              <label
                className="relative flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold"
                style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}
              >
                <Filter className="h-3.5 w-3.5" style={{ color: 'var(--muted)' }} />
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className="appearance-none border-0 bg-transparent pr-4 text-[12px] font-semibold outline-none"
                  aria-label="Filter sections"
                >
                  <option value="all">All sections</option>
                  <option value="needs">Needs attention</option>
                  <option value="ready">Ready to review</option>
                </select>
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }}>⌄</span>
              </label>

              <label
                className="relative flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold"
                style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}
              >
                <ArrowUpDown className="h-3.5 w-3.5" style={{ color: 'var(--muted)' }} />
                <select
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value)}
                  className="appearance-none border-0 bg-transparent pr-4 text-[12px] font-semibold outline-none"
                  aria-label="Sort sections"
                >
                  <option value="course">Sort: Course</option>
                  <option value="progress">Sort: Progress</option>
                  <option value="students">Sort: Students</option>
                </select>
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }}>⌄</span>
              </label>

              <div
                className="flex items-center rounded-full p-1"
                style={{ backgroundColor: 'var(--tint-soft)' }}
                role="group"
                aria-label="Grading view"
              >
                <button
                  type="button"
                  onClick={() => changeViewMode('grid')}
                  className="flex h-8 w-8 items-center justify-center rounded-full transition-colors"
                  style={{
                    backgroundColor: viewMode === 'grid' ? 'var(--surface)' : 'transparent',
                    color: viewMode === 'grid' ? 'var(--brand)' : 'var(--muted)',
                    boxShadow: viewMode === 'grid' ? 'var(--shadow-card)' : 'none',
                  }}
                  title="Box view"
                  aria-label="Box view"
                  aria-pressed={viewMode === 'grid'}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => changeViewMode('list')}
                  className="flex h-8 w-8 items-center justify-center rounded-full transition-colors"
                  style={{
                    backgroundColor: viewMode === 'list' ? 'var(--surface)' : 'transparent',
                    color: viewMode === 'list' ? 'var(--brand)' : 'var(--muted)',
                    boxShadow: viewMode === 'list' ? 'var(--shadow-card)' : 'none',
                  }}
                  title="List view"
                  aria-label="List view"
                  aria-pressed={viewMode === 'list'}
                >
                  <List className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </Reveal>

      {visibleSections.length > 0 ? (
        <section className={viewMode === 'grid' ? 'grid gap-4 md:grid-cols-2 xl:grid-cols-3' : 'space-y-2.5'}>
          {visibleSections.map((section, index) => {
            const isReady = section.progress === 100 && section.students.length > 0;
            const startsCourse = index === 0 || visibleSections[index - 1].course?.id !== section.course?.id;

            if (viewMode === 'list') {
              return (
                <div key={section.id} className="contents">
                  {startsCourse && (
                    <div className="col-span-full flex items-center gap-2 pt-3 pb-1">
                      <BookOpen className="h-4 w-4" style={{ color: 'var(--brand)' }} />
                      <h2 className="text-[15px] font-bold tracking-tight" style={{ color: 'var(--ink)' }}>
                        {section.course?.name || 'Untitled course'}
                      </h2>
                    </div>
                  )}
                  <Reveal delay={Math.min(index * 50, 300)}>
                    <Link
                      to={`/grading/${section.id}`}
                      className="group flex flex-col gap-4 rounded-[20px] p-4 transition-shadow duration-150 hover:shadow-lg md:flex-row md:items-center"
                      style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3.5">
                        <span
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]"
                          style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand)' }}
                        >
                          <ClipboardList className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <p className="eyebrow" style={{ color: 'var(--brand)' }}>{section.course?.code || 'Section'}</p>
                          <h3 className="truncate text-[16px] font-bold" style={{ color: 'var(--ink)' }}>
                            {section.name}
                          </h3>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-5 text-[13px] md:w-[340px]">
                        <div>
                          <p className="eyebrow">Students</p>
                          <p className="font-mono-num mt-0.5 font-bold" style={{ color: 'var(--ink)' }}>{section.students.length}</p>
                        </div>
                        <div>
                          <p className="eyebrow">Records</p>
                          <p className="font-mono-num mt-0.5 font-bold" style={{ color: 'var(--ink)' }}>{section.assessmentCount}</p>
                        </div>
                        <div>
                          <p className="eyebrow">Progress</p>
                          <p className="font-mono-num mt-0.5 font-bold" style={{ color: 'var(--ink)' }}>{section.progress}%</p>
                        </div>
                      </div>
                      <span
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold"
                        style={{
                          backgroundColor: isReady ? 'var(--brand-tint)' : 'var(--amber-tint)',
                          color: isReady ? 'var(--brand-ink)' : '#9A5B08',
                        }}
                      >
                        {isReady ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ClipboardList className="h-3.5 w-3.5" />}
                        {isReady ? 'Ready' : section.students.length === 0 ? 'Add students' : 'In progress'}
                      </span>
                      <ChevronRight className="hidden h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1 md:block" style={{ color: 'var(--muted)' }} />
                    </Link>
                  </Reveal>
                </div>
              );
            }

            return (
              <div key={section.id} className="contents">
                {startsCourse && (
                  <div className="col-span-full flex items-center gap-2 pt-2">
                    <BookOpen className="h-4 w-4" style={{ color: 'var(--brand)' }} />
                    <h2 className="text-[16px] font-bold tracking-tight" style={{ color: 'var(--ink)' }}>
                      {section.course?.name || 'Untitled course'}
                    </h2>
                  </div>
                )}
                <Reveal delay={Math.min(index * 55, 330)}>
                  <Link
                    to={`/grading/${section.id}`}
                    className="group flex h-full flex-col justify-between rounded-[20px] p-5 transition-shadow duration-150 hover:shadow-lg"
                    style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]"
                          style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand)' }}
                        >
                          <ClipboardList className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <p className="eyebrow" style={{ color: 'var(--brand)' }}>{section.course?.code || 'Section'}</p>
                          <h3 className="mt-0.5 truncate text-[17px] font-bold" style={{ color: 'var(--ink)' }}>
                            {section.name}
                          </h3>
                        </div>
                      </div>
                      <ChevronRight className="mt-1 h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" style={{ color: 'var(--muted)' }} />
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-2.5 rounded-[14px] p-3" style={{ backgroundColor: 'var(--tint-soft)' }}>
                      <div>
                        <p className="eyebrow">Students</p>
                        <p className="font-mono-num mt-0.5 text-[16px] font-bold" style={{ color: 'var(--ink)' }}>{section.students.length}</p>
                      </div>
                      <div>
                        <p className="eyebrow">Records</p>
                        <p className="font-mono-num mt-0.5 text-[16px] font-bold" style={{ color: 'var(--ink)' }}>{section.assessmentCount}</p>
                      </div>
                    </div>

                    <div className="mt-4">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: isReady ? 'var(--brand-tint)' : 'var(--amber-tint)',
                            color: isReady ? 'var(--brand-ink)' : '#9A5B08',
                          }}
                        >
                          {isReady ? <CheckCircle2 className="h-3 w-3" /> : <ClipboardList className="h-3 w-3" />}
                          {isReady ? 'Ready to review' : section.students.length === 0 ? 'Add students' : 'In progress'}
                        </span>
                        <span className="font-mono-num text-[12px] font-semibold" style={{ color: 'var(--muted)' }}>
                          {section.progress}%
                        </span>
                      </div>
                      <SegmentedProgress
                        value={section.progress}
                        segments={10}
                        tone={isReady ? 'brand' : 'amber'}
                        label={`${section.name} grading progress`}
                      />
                    </div>
                  </Link>
                </Reveal>
              </div>
            );
          })}
        </section>
      ) : (
        <section className="workspace-panel">
          <EmptyState
            icon={sectionRows.length === 0 ? BookOpen : Search}
            title={allArchived ? 'Your classes are archived' : sectionRows.length === 0 ? 'No sections yet' : 'No matching sections'}
            description={allArchived ? 'Their grades are still here, view only. Open Courses to see them.' : sectionRows.length === 0 ? 'Create a course and add a section before you start recording grades.' : 'Try a different search query or clear your current status filter.'}
            ghostGrid
            action={
              sectionRows.length === 0 ? (
                <Link to="/courses" className="btn-primary btn-arrow-slide">
                  <BookOpen className="h-4 w-4" />
                  <span>{allArchived ? 'View archived courses' : 'Go to courses'}</span>
                  <ArrowRight className="btn-arrow-icon h-4 w-4" />
                </Link>
              ) : (
                <button type="button" onClick={() => { setQuery(''); setStatusFilter('all'); }} className="btn-secondary">
                  Clear filters
                </button>
              )
            }
          />
        </section>
      )}
    </div>
  );
}
