import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { ArrowLeft, Calendar, FileText, Activity, Award, BarChart3, Archive, Search, X, CalendarDays, Dices, FilterX, Users, ChevronLeft, ChevronRight, CheckCircle2, Clock, SlidersHorizontal } from '../icons';
import AttendanceTab from '../components/grading/AttendanceTab';
import WrittenAssessmentsTab from '../components/grading/WrittenAssessmentsTab';
import ActivitiesTab from '../components/grading/ActivitiesTab';
import MajorExamsTab from '../components/grading/MajorExamsTab';
import CustomAssessmentsTab from '../components/grading/CustomAssessmentsTab';
import GradeSheetTab from '../components/grading/GradeSheetTab';
import MissingScores from '../components/grading/MissingScores';
import { EmptyState, Reveal, SegmentedProgress } from '../components/ui/DesignPrimitives';
import { computeFinalGrade } from '../utils/gradeComputation';

const getCategoryIcon = (category) => {
  if (category.source === 'attendance') return Calendar;
  if (category.source === 'written') return FileText;
  if (category.source === 'majorExams') return Award;
  return Activity;
};

const getTabs = (categories) => [
  ...categories.map((category) => ({
    id: category.id,
    label: `${category.name} (${category.weight}%)`,
    shortLabel: category.name,
    icon: getCategoryIcon(category),
  })),
  { id: 'grades', label: 'Grade Sheet', shortLabel: 'Grades', icon: BarChart3 },
];

const TAB_STORAGE_KEY = 'grading-section-active-tab';

export default function GradingSection() {
  const { sectionId } = useParams();
  const { data, isSectionArchived, getGradeSettingsForSection } = useData();
  const [activeTab, setActiveTab] = useState(() => {
    try { return sessionStorage.getItem(`${TAB_STORAGE_KEY}-${sectionId}`) || 'attendance'; }
    catch { return 'attendance'; }
  });
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');
  const [targetAssessmentId, setTargetAssessmentId] = useState(null);
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState(null);
  const tabBarRef = useRef(null);
  const searchRef = useRef(null);

  const section = data.sections.find(s => s.id === sectionId);
  const course = section ? data.courses.find(c => c.id === section.courseId) : null;
  const gradeSettings = getGradeSettingsForSection(sectionId);
  const gradingCategories = useMemo(() => gradeSettings.categories || [], [gradeSettings.categories]);
  const tabs = useMemo(() => getTabs(gradingCategories), [gradingCategories]);

  useEffect(() => {
    if (!tabs.some((tab) => tab.id === activeTab)) {
      setActiveTab(tabs[0]?.id || 'grades');
    }
  }, [activeTab, tabs]);

  const students = data.students
    .filter(s => s.sectionId === sectionId)
    .sort((a, b) => a.lastName.localeCompare(b.lastName));

  const archived = isSectionArchived(sectionId);

  const sectionAttendance = data.attendanceRecords.filter(a => a.sectionId === sectionId);
  const sectionWritten = data.writtenAssessments.filter(w => w.sectionId === sectionId);
  const sectionActivities = data.performanceActivities.filter(p => p.sectionId === sectionId);
  const sectionExams = data.majorExams.filter(m => m.sectionId === sectionId);
  const sectionCustomAssessments = (data.customAssessments || []).filter(a => a.sectionId === sectionId);

  // Tab badge counts (including subcategory assessments!)
  const tabCounts = useMemo(() => {
    const counts = { grades: null };
    const countOf = (part) => {
      if (part.source === 'attendance') return sectionAttendance.length;
      if (part.source === 'written') return sectionWritten.length;
      if (part.source === 'activities') return sectionActivities.length;
      if (part.source === 'majorExams') return sectionExams.length;
      return sectionCustomAssessments.filter((assessment) => assessment.categoryId === part.id).length;
    };
    gradingCategories.forEach((category) => {
      const parts = category.subcategories?.length ? category.subcategories : [category];
      counts[category.id] = parts.reduce((sum, part) => sum + countOf(part), 0);
    });
    return counts;
  }, [gradingCategories, sectionAttendance.length, sectionWritten.length, sectionActivities.length, sectionExams.length, sectionCustomAssessments]);

  // Persist active tab
  const handleTabChange = useCallback((tabId) => {
    setActiveTab(tabId);
    try { sessionStorage.setItem(`${TAB_STORAGE_KEY}-${sectionId}`, tabId); } catch { /* ignore storage errors */ }
  }, [sectionId]);

  // Keyboard navigation: arrow keys for tabs, Ctrl+F for search
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Don't intercept when typing in input/select/textarea
      const tag = e.target.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
        // Allow Escape to blur from search
        if (e.key === 'Escape') e.target.blur();
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const currentIdx = tabs.findIndex(t => t.id === activeTab);
        const nextIdx = e.key === 'ArrowLeft'
          ? (currentIdx - 1 + tabs.length) % tabs.length
          : (currentIdx + 1) % tabs.length;
        handleTabChange(tabs[nextIdx].id);
      }

      // '/' to focus search
      if (e.key === '/' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab, handleTabChange, tabs]);

  // Extract available months from all records (including custom/subcategory assessments)
  const availableMonths = useMemo(() => {
    const dateSet = new Set();
    [...sectionAttendance, ...sectionWritten, ...sectionActivities, ...sectionExams, ...sectionCustomAssessments].forEach(r => {
      if (r.date) dateSet.add(r.date.slice(0, 7)); // YYYY-MM
    });
    return [...dateSet].sort();
  }, [sectionAttendance, sectionWritten, sectionActivities, sectionExams, sectionCustomAssessments]);

  // Memoized month pill counts across ALL record types
  const monthCounts = useMemo(() => {
    const counts = {};
    const allRecords = [...sectionAttendance, ...sectionWritten, ...sectionActivities, ...sectionExams, ...sectionCustomAssessments];
    allRecords.forEach(r => {
      if (r.date) {
        const ym = r.date.slice(0, 7);
        counts[ym] = (counts[ym] || 0) + 1;
      }
    });
    return counts;
  }, [sectionAttendance, sectionWritten, sectionActivities, sectionExams, sectionCustomAssessments]);

  // Month-filtered records
  const filteredAttendance = useMemo(
    () => monthFilter === 'all' ? sectionAttendance : sectionAttendance.filter(r => r.date && r.date.startsWith(monthFilter)),
    [sectionAttendance, monthFilter]
  );
  const filteredWritten = useMemo(
    () => monthFilter === 'all' ? sectionWritten : sectionWritten.filter(r => r.date && r.date.startsWith(monthFilter)),
    [sectionWritten, monthFilter]
  );
  const filteredActivities = useMemo(
    () => monthFilter === 'all' ? sectionActivities : sectionActivities.filter(r => r.date && r.date.startsWith(monthFilter)),
    [sectionActivities, monthFilter]
  );
  const filteredExams = useMemo(
    () => monthFilter === 'all' ? sectionExams : sectionExams.filter(r => r.date && r.date.startsWith(monthFilter)),
    [sectionExams, monthFilter]
  );
  const filteredCustomAssessments = useMemo(
    () => monthFilter === 'all' ? sectionCustomAssessments : sectionCustomAssessments.filter(r => r.date && r.date.startsWith(monthFilter)),
    [sectionCustomAssessments, monthFilter]
  );

  const filteredStudents = useMemo(() => {
    if (!search.trim()) return students;
    const q = search.toLowerCase();
    return students.filter(s =>
      `${s.lastName} ${s.firstName} ${s.middleName || ''} ${s.studentNumber || ''}`.toLowerCase().includes(q)
    );
  }, [students, search]);

  // Grading progress: how many active students have all activities & categories graded
  const gradingProgress = useMemo(() => {
    const activeRoster = students.filter((s) => !['dropped', 'unofficially_dropped'].includes(s.remark));
    if (!activeRoster.length) return null;
    let complete = 0;
    activeRoster.forEach(s => {
      const g = computeFinalGrade(s.id, {
        writtenAssessments: sectionWritten,
        performanceActivities: sectionActivities,
        attendanceRecords: sectionAttendance,
        majorExams: sectionExams,
        customAssessments: sectionCustomAssessments,
      }, gradeSettings);
      if (g.isComplete) complete++;
    });
    return { complete, total: activeRoster.length, pct: Math.round((complete / activeRoster.length) * 100) };
  }, [students, sectionWritten, sectionActivities, sectionAttendance, sectionExams, sectionCustomAssessments, gradeSettings]);

  const hasActiveFilters = search.trim() || monthFilter !== 'all';

  const clearAllFilters = () => {
    setSearch('');
    setMonthFilter('all');
  };

  // Navigate to a specific tab + assessment from MissingScores panel
  const handleMissingNavigate = useCallback((tabId, assessmentId, studentName) => {
    setMonthFilter('all');          // Clear month filter so all assessments are visible
    setSearch(studentName);          // Filter to the specific student
    setTargetAssessmentId(assessmentId); // Tell the tab to auto-select this assessment
    handleTabChange(tabId);          // Switch to the right tab
    // Scroll to the tab bar area
    tabBarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [handleTabChange]);

  const activeCategory = gradingCategories.find((category) => category.id === activeTab);

  if (!section) {
    return (
      <div className="workspace-page">
        <EmptyState
          icon={BarChart3}
          title="Section not found"
          description="This section may have been deleted or the link is no longer valid."
          action={
            <Link to="/grading" className="btn-primary !rounded-full inline-flex items-center gap-2 text-xs">
              <ArrowLeft className="w-4 h-4" /> Back to Grading
            </Link>
          }
        />
      </div>
    );
  }

  if (!archived && !course?.gradingSystemId) {
    return (
      <div className="workspace-page mx-auto max-w-2xl py-8">
        <Reveal
          className="rounded-[24px] p-8 text-center"
          style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
        >
          <div
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-[18px]"
            style={{ backgroundColor: 'var(--amber-tint)', color: 'var(--amber)' }}
          >
            <SlidersHorizontal className="h-7 w-7" />
          </div>
          <p className="eyebrow mt-5" style={{ color: 'var(--amber)' }}>Grading setup required</p>
          <h1 className="mt-2 text-[26px] font-bold tracking-[-0.028em]" style={{ color: 'var(--ink)' }}>
            Assign a grading system first
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-6" style={{ color: 'var(--muted)' }}>
            <strong style={{ color: 'var(--ink)' }}>{course?.name || 'This course'}</strong> does not have a grading system assigned yet. Choose one before recording attendance, assessments, or grades for this class.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <Link to="/grading-settings" className="btn-primary !rounded-full inline-flex items-center gap-2 text-xs">
              <SlidersHorizontal className="h-4 w-4" /> Choose grading system
            </Link>
            <Link to="/grading" className="btn-secondary !rounded-full text-xs">
              Back to grading
            </Link>
          </div>
        </Reveal>
      </div>
    );
  }

  return (
    <div className="workspace-page space-y-6">
      {/* Header */}
      <Reveal className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Link
            to={archived ? '/academic-years' : '/grading'}
            className="inline-flex items-center gap-1.5 text-xs font-semibold mb-2.5 group transition-colors"
            style={{ color: 'var(--muted)' }}
          >
            <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
            {archived ? 'Back to Academic Years' : 'Back to Grading Hub'}
          </Link>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-[30px] font-bold tracking-[-0.032em] sm:text-[36px]" style={{ color: 'var(--ink)' }}>
              {section.name}
            </h1>
            {archived && (
              <span
                className="px-3 py-1 text-[11px] font-semibold rounded-full inline-flex items-center gap-1.5"
                style={{ backgroundColor: 'var(--amber-tint)', color: 'var(--amber)' }}
              >
                <Archive className="w-3.5 h-3.5" /> ARCHIVED — READ ONLY
              </span>
            )}
          </div>
          <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
            {course?.name} {course?.semester ? `· ${course.semester}` : ''} ·{' '}
            <span className="font-mono font-semibold" style={{ color: 'var(--ink)' }}>{students.length}</span>{' '}
            student{students.length !== 1 ? 's' : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {gradingProgress && gradingProgress.total > 0 && (
            <div
              className="rounded-[16px] px-4 py-2.5 min-w-[200px]"
              style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
            >
              <div className="flex items-center justify-between gap-3 text-xs mb-1.5">
                <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--ink)' }}>
                  {gradingProgress.pct === 100
                    ? <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--brand)' }} />
                    : <Clock className="w-3.5 h-3.5" style={{ color: 'var(--muted)' }} />}
                  Grading Progress
                </span>
                <span className="font-mono font-bold" style={{ color: gradingProgress.pct === 100 ? 'var(--brand)' : 'var(--ink)' }}>
                  {gradingProgress.complete}/{gradingProgress.total} ({gradingProgress.pct}%)
                </span>
              </div>
              <SegmentedProgress
                value={gradingProgress.pct}
                segments={12}
                tone={gradingProgress.pct === 100 ? 'brand' : 'ink'}
                height={6}
              />
            </div>
          )}

          {!archived && students.length > 0 && (
            <Link
              to={`/classroom-tools/${sectionId}`}
              className="btn-primary !rounded-full inline-flex items-center gap-2 text-xs px-4 py-2.5"
            >
              <Dices className="w-4 h-4 shrink-0" />
              <span>Classroom Tools</span>
            </Link>
          )}
        </div>
      </Reveal>

      {students.length === 0 ? (
        <EmptyState
          icon={Users}
          title={archived ? 'No students were enrolled' : 'No students in this section yet'}
          description={archived ? 'This archived section has no recorded student roster.' : 'Enroll students in this section before recording attendance, assessments, or grades.'}
          action={!archived ? (
            <Link to={`/sections/${sectionId}/students`} className="btn-primary !rounded-full inline-flex items-center gap-2 text-xs">
              Add Students
            </Link>
          ) : null}
        />
      ) : (
        <>
          {/* Tab Navigation with keyboard hint */}
          <div className="space-y-1.5">
            <div
              ref={tabBarRef}
              className="flex overflow-x-auto gap-1 rounded-[18px] p-1.5"
              style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
              role="tablist"
            >
              {tabs.map((tab) => {
                const count = tabCounts[tab.id];
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => handleTabChange(tab.id)}
                    className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer"
                    style={isSelected
                      ? { backgroundColor: 'var(--ink)', color: 'var(--surface)' }
                      : { color: 'var(--muted)' }}
                  >
                    <tab.icon className="w-4 h-4" />
                    <span className="hidden sm:inline">{tab.label}</span>
                    <span className="sm:hidden">{tab.shortLabel}</span>
                    {count != null && count > 0 && (
                      <span
                        className="ml-0.5 px-1.5 py-0.5 rounded-full font-mono text-[10px] font-bold leading-none"
                        style={isSelected
                          ? { backgroundColor: 'rgba(255,255,255,0.2)', color: 'var(--surface)' }
                          : { backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] pl-1 hidden md:block" style={{ color: 'var(--muted)' }}>
              Tip: Use <kbd className="px-1.5 py-0.5 rounded font-mono text-[10px]" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}>←</kbd> <kbd className="px-1.5 py-0.5 rounded font-mono text-[10px]" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}>→</kbd> to switch tabs, <kbd className="px-1.5 py-0.5 rounded font-mono text-[10px]" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}>/</kbd> to search learners
            </p>
          </div>

          {/* Search & Month Filter */}
          <div className="space-y-2.5">
            <div className="flex gap-2 items-center">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
                <input
                  ref={searchRef}
                  type="text"
                  placeholder="Search student by name or number... ( / )"
                  aria-label="Search students by name or number"
                  className="input-field !rounded-full pl-10 w-full"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
                {search && (
                  <button type="button" onClick={() => setSearch('')} className="absolute right-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} aria-label="Clear student search">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {/* Clear all filters */}
              {hasActiveFilters && (
                <button
                  onClick={clearAllFilters}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  style={{ backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }}
                  title="Clear search and month filter"
                >
                  <FilterX className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Clear Filters</span>
                </button>
              )}
            </div>

            {/* Filtered indicator */}
            {search.trim() && (
              <p className="text-xs pl-1" style={{ color: 'var(--muted)' }}>
                Showing <strong className="font-mono" style={{ color: 'var(--ink)' }}>{filteredStudents.length}</strong> of <strong className="font-mono" style={{ color: 'var(--ink)' }}>{students.length}</strong> student{students.length !== 1 ? 's' : ''}
                {filteredStudents.length === 0 && <span className="ml-1" style={{ color: 'var(--amber)' }}>— no matches found</span>}
              </p>
            )}

            {/* Month Filter Pills */}
            {availableMonths.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <CalendarDays className="w-4 h-4 shrink-0 mr-0.5" style={{ color: 'var(--muted)' }} />
                <button
                  onClick={() => setMonthFilter('all')}
                  className="px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer"
                  style={monthFilter === 'all'
                    ? { backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }
                    : { backgroundColor: 'var(--surface)', color: 'var(--muted)', boxShadow: 'var(--shadow-card)' }}
                >
                  All months
                </button>
                {availableMonths.map(ym => {
                  const [y, m] = ym.split('-');
                  const label = new Date(Number(y), Number(m) - 1).toLocaleString('default', { month: 'short', year: 'numeric' });
                  const count = monthCounts[ym] || 0;
                  const active = monthFilter === ym;
                  return (
                    <button
                      key={ym}
                      onClick={() => setMonthFilter(ym)}
                      className="px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer"
                      style={active
                        ? { backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }
                        : { backgroundColor: 'var(--surface)', color: 'var(--muted)', boxShadow: 'var(--shadow-card)' }}
                    >
                      {label} <span className="font-mono opacity-80">({count})</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Tab Content */}
          {(() => {
            const parts = activeCategory?.subcategories || [];
            const part = parts.find((item) => item.id === selectedSubcategoryId) || parts[0];
            // A split category shows one part at a time; otherwise the category is its own part.
            const leaf = part || activeCategory;
            return (
            <>
              {part && (
                <div className="flex items-center gap-2 pb-2 mb-4 flex-wrap" style={{ borderBottom: '1px solid var(--line)' }}>
                  <span className="eyebrow mr-1">Inside {activeCategory.name} ({activeCategory.weight}%)</span>
                  {parts.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => setSelectedSubcategoryId(item.id)}
                      aria-pressed={item.id === part.id}
                      className="px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer"
                      style={item.id === part.id
                        ? { backgroundColor: 'var(--brand)', color: '#FFFFFF' }
                        : { backgroundColor: 'var(--surface)', color: 'var(--muted)', boxShadow: 'var(--shadow-card)' }}
                    >
                      {item.name} <span className="font-mono opacity-85">({item.weight}%)</span>
                    </button>
                  ))}
                </div>
              )}
              {leaf?.source === 'attendance' && (
                <AttendanceTab sectionId={sectionId} students={filteredStudents} records={filteredAttendance} readOnly={archived} weight={leaf.weight} classPerformanceWeight={gradeSettings.activities + gradeSettings.attendance} partOf={part ? `${activeCategory.name} (${activeCategory.weight}%)` : null} />
              )}
              {leaf?.source === 'written' && (
                <WrittenAssessmentsTab sectionId={sectionId} courseId={section.courseId} students={filteredStudents} assessments={filteredWritten} readOnly={archived} targetId={targetAssessmentId} onTargetConsumed={() => setTargetAssessmentId(null)} weight={leaf.weight} />
              )}
              {leaf?.source === 'activities' && (
                <ActivitiesTab sectionId={sectionId} courseId={section.courseId} students={filteredStudents} activities={filteredActivities} readOnly={archived} targetId={targetAssessmentId} onTargetConsumed={() => setTargetAssessmentId(null)} weight={leaf.weight} attendanceWeight={gradeSettings.attendance} />
              )}
              {leaf?.source === 'majorExams' && (
                <MajorExamsTab sectionId={sectionId} courseId={section.courseId} students={filteredStudents} exams={filteredExams} readOnly={archived} targetId={targetAssessmentId} onTargetConsumed={() => setTargetAssessmentId(null)} weight={leaf.weight} />
              )}
              {leaf && !['attendance', 'written', 'activities', 'majorExams'].includes(leaf.source) && (
                <CustomAssessmentsTab
                  key={leaf.id}
                  categoryId={leaf.id}
                  categoryName={part ? `${activeCategory.name} — ${part.name}` : leaf.name}
                  weight={leaf.weight}
                  sectionId={sectionId}
                  students={filteredStudents}
                  assessments={filteredCustomAssessments.filter((assessment) => assessment.categoryId === leaf.id)}
                  readOnly={archived}
                />
              )}
            </>
            );
          })()}
          {activeTab === 'grades' && (
            <GradeSheetTab
              sectionId={sectionId}
              students={filteredStudents}
              allStudents={students}
              writtenAssessments={sectionWritten}
              performanceActivities={sectionActivities}
              attendanceRecords={sectionAttendance}
              majorExams={sectionExams}
              customAssessments={sectionCustomAssessments}
              gradingCategories={gradingCategories}
              gradeSettings={gradeSettings}
              readOnly={archived}
            />
          )}

          {/* Missing Scores Panel */}
          {!archived && (
            <MissingScores
              students={students}
              writtenAssessments={sectionWritten}
              performanceActivities={sectionActivities}
              majorExams={sectionExams}
              customAssessments={sectionCustomAssessments}
              gradingCategories={gradingCategories}
              onNavigate={handleMissingNavigate}
            />
          )}

        </>
      )}
    </div>
  );
}

