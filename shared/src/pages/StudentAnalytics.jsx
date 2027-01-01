import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  CartesianGrid,
} from 'recharts';
import { useData } from '../context/DataContext';
import {
  computeFinalGrade,
  computeAttendancePercentage,
  resolveStudentRemark,
  getRemarkToneStyle,
} from '../utils/gradeComputation';
import {
  AlertTriangle,
  CheckCircle,
  Search,
  X,
  ArrowRight,
  Users,
  Download,
  ArrowUpDown,
  BarChart3,
  Clock,
  FileText,
  RefreshCw,
} from '../icons';
import { CountUp, EmptyState, SegmentedProgress, WorkspaceSkeleton } from '../components/ui/DesignPrimitives';
import { useToast } from '../components/Toast';

function getStanding(item, gradeThreshold) {
  const { resolved, grade, missingOutputs } = item;
  if (resolved.code === 'DRP') {
    return { key: 'dropped', label: 'Dropped', tone: 'muted' };
  }
  if (resolved.code === 'UD') {
    return { key: 'ud', label: 'Unoff. Dropped', tone: 'orange' };
  }
  if (resolved.code === 'INC') {
    // Nothing missing but still INC means a part of the grade has no item at all yet: say which.
    const [empty, ...others] = grade.ungradedCategories || [];
    const emptyName = empty?.match(/\(([^()]*)\)$/)?.[1] || empty;
    let label = 'Incomplete';
    if (missingOutputs > 0) label = `INC (${missingOutputs} missing)`;
    else if (emptyName) label = `INC · no ${emptyName} yet${others.length ? ` +${others.length}` : ''}`;
    return { key: 'incomplete', label, tone: 'amber' };
  }
  if (resolved.code === 'FAILED') {
    return { key: 'failing', label: 'Failed', tone: 'danger' };
  }
  if (grade.gradePoint != null && grade.gradePoint > gradeThreshold) {
    return { key: 'watchlist', label: 'At Risk', tone: 'amber' };
  }
  return { key: 'passed', label: 'Passed', tone: 'brand' };
}

export default function StudentAnalytics() {
  const {
    data,
    serverDataLoaded,
    syncStatus,
    refreshData,
    getActiveCourses,
    getActiveSections,
    getGradeSettingsForCourse,
  } = useData();
  const { addToast } = useToast();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [selectedCourse, setSelectedCourse] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [gradeThreshold, setGradeThreshold] = useState(3.0);
  const [statusFilter, setStatusFilter] = useState('all');
  const [quickFocus, setQuickFocus] = useState('all'); // all | at_risk | missing | low_attendance
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('name'); // name | grade | attendance | missing | completion
  const [sortDir, setSortDir] = useState('asc');

  const activeCourses = getActiveCourses();
  const activeSections = getActiveSections();
  const activeSectionIds = useMemo(() => new Set(activeSections.map((s) => s.id)), [activeSections]);

  // Include all students in active sections so dropped/UD filters work cleanly
  const enrolledActiveSectionStudents = useMemo(
    () => (data.students || []).filter((s) => activeSectionIds.has(s.sectionId)),
    [activeSectionIds, data.students]
  );

  const validCourseId = activeCourses.some((c) => c.id === selectedCourse) ? selectedCourse : '';
  const visibleSections = useMemo(
    () => (validCourseId ? activeSections.filter((s) => s.courseId === validCourseId) : activeSections),
    [activeSections, validCourseId]
  );
  const validSectionId = visibleSections.some((s) => s.id === selectedSection) ? selectedSection : '';

  const analyticsData = useMemo(() => {
    return enrolledActiveSectionStudents.map((student) => {
      const section = activeSections.find((s) => s.id === student.sectionId);
      const course = section ? (data.courses || []).find((c) => c.id === section.courseId) : null;
      const gradeSettings = getGradeSettingsForCourse(course?.id);

      const sectionWritten = (data.writtenAssessments || []).filter((w) => w.sectionId === student.sectionId);
      const sectionActivities = (data.performanceActivities || []).filter((p) => p.sectionId === student.sectionId);
      const sectionExams = (data.majorExams || []).filter((m) => m.sectionId === student.sectionId);
      const sectionAttendance = (data.attendanceRecords || []).filter((a) => a.sectionId === student.sectionId);
      const sectionCustom = (data.customAssessments || []).filter((a) => a.sectionId === student.sectionId);

      const gradeResult = computeFinalGrade(student.id, {
        writtenAssessments: sectionWritten,
        performanceActivities: sectionActivities,
        attendanceRecords: sectionAttendance,
        majorExams: sectionExams,
        customAssessments: sectionCustom,
      }, gradeSettings);

      const resolved = resolveStudentRemark(student, gradeResult);
      const missingItems = gradeResult.missingItems || [];
      const totalOutputs = gradeResult.totalAssessments || 0;
      const missingOutputs = gradeResult.missingCount || 0;
      const completionRate = totalOutputs > 0
        ? Math.round(((totalOutputs - missingOutputs) / totalOutputs) * 100)
        : null;

      // Compute attendance % cleanly
      const rawAttendance = sectionAttendance.length > 0
        ? computeAttendancePercentage(student.id, sectionAttendance)
        : null;
      const attendanceRate = rawAttendance != null ? Math.round(rawAttendance * 10) / 10 : null;

      return {
        student,
        section,
        course,
        grade: gradeResult,
        resolved,
        missingOutputs,
        missingItems,
        totalOutputs,
        completionRate,
        attendanceRate,
        isDropped: resolved.isDropped,
      };
    });
  }, [enrolledActiveSectionStudents, activeSections, data, getGradeSettingsForCourse]);

  // Step 1: Filter by course, section, status, and search
  const baseScopedData = useMemo(() => {
    const q = search.trim().toLowerCase();
    return analyticsData.filter((item) => {
      if (validSectionId && item.section?.id !== validSectionId) return false;
      if (validCourseId && !validSectionId && item.course?.id !== validCourseId) return false;
      if (q) {
        const hay = `${item.student.firstName || ''} ${item.student.lastName || ''} ${item.student.studentNumber || ''} ${item.section?.name || ''} ${item.course?.name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (statusFilter === 'all') return !item.isDropped;
      if (statusFilter === 'everyone') return true;
      if (statusFilter === 'dropped') return item.resolved.code === 'DRP';
      if (statusFilter === 'unofficially_dropped') return item.resolved.code === 'UD';
      if (statusFilter === 'incomplete') return item.resolved.code === 'INC';
      if (statusFilter === 'failed') return item.resolved.code === 'FAILED';
      if (statusFilter === 'passed') return item.resolved.code === 'PASSED';
      return true;
    });
  }, [analyticsData, search, statusFilter, validCourseId, validSectionId]);

  // Step 2: Compute KPI buckets over baseScopedData so quick-focus badges stay accurate
  const atRiskList = useMemo(
    () => baseScopedData.filter((item) => !item.isDropped && item.grade.gradePoint != null && (item.grade.gradePoint > gradeThreshold || item.grade.gradePoint > 3.0)),
    [baseScopedData, gradeThreshold]
  );

  const missingOutputsList = useMemo(
    () => baseScopedData.filter((item) => !item.isDropped && item.missingOutputs > 0),
    [baseScopedData]
  );

  const lowAttendanceList = useMemo(
    () => baseScopedData.filter((item) => !item.isDropped && item.attendanceRate != null && item.attendanceRate < 80),
    [baseScopedData]
  );

  // Step 3: Apply quick-focus pill + sort
  const filteredData = useMemo(() => {
    let rows = baseScopedData;
    if (quickFocus === 'at_risk') rows = atRiskList;
    else if (quickFocus === 'missing') rows = missingOutputsList;
    else if (quickFocus === 'low_attendance') rows = lowAttendanceList;

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      if (sortBy === 'grade') {
        if (a.grade.gradePoint == null && b.grade.gradePoint == null) return 0;
        if (a.grade.gradePoint == null) return 1;
        if (b.grade.gradePoint == null) return -1;
        return (a.grade.gradePoint - b.grade.gradePoint) * dir;
      }
      if (sortBy === 'attendance') {
        if (a.attendanceRate == null && b.attendanceRate == null) return 0;
        if (a.attendanceRate == null) return 1;
        if (b.attendanceRate == null) return -1;
        return (a.attendanceRate - b.attendanceRate) * dir;
      }
      if (sortBy === 'missing') {
        return (a.missingOutputs - b.missingOutputs) * dir;
      }
      if (sortBy === 'completion') {
        const ac = a.completionRate ?? -1;
        const bc = b.completionRate ?? -1;
        return (ac - bc) * dir;
      }
      return (a.student.lastName || '').localeCompare(b.student.lastName || '') * dir;
    });
  }, [baseScopedData, quickFocus, atRiskList, missingOutputsList, lowAttendanceList, sortBy, sortDir]);

  // Aggregate metrics (excluding null completion sections so 0-assessment classes don't skew %)
  const withCompletion = baseScopedData.filter((item) => item.completionRate != null && !item.isDropped);
  const avgCompletion = withCompletion.length > 0
    ? Math.round(withCompletion.reduce((sum, item) => sum + item.completionRate, 0) / withCompletion.length)
    : null;

  const completedGrades = baseScopedData.filter((item) => !item.isDropped && item.resolved.isComplete);
  const incGradesCount = baseScopedData.filter((item) => item.resolved.code === 'INC').length;
  const passRate = completedGrades.length > 0
    ? Math.round((completedGrades.filter((item) => item.resolved.code === 'PASSED').length / completedGrades.length) * 100)
    : null;

  // Grade Distribution Chart Data
  const distributionData = useMemo(() => {
    const buckets = [
      { label: '1.0–1.5', sub: 'Honors', count: 0, color: '#0AA64F' },
      { label: '1.51–2.0', sub: 'High', count: 0, color: '#22C55E' },
      { label: '2.01–2.5', sub: 'Good', count: 0, color: '#65A30D' },
      { label: '2.51–3.0', sub: 'Pass', count: 0, color: '#D97706' },
      { label: '3.01–5.0', sub: 'Failed', count: 0, color: '#DC2626' },
      { label: 'INC', sub: 'Incomplete', count: 0, color: '#F59E0B' },
    ];
    baseScopedData.filter((i) => !i.isDropped).forEach((item) => {
      const gp = item.grade.gradePoint;
      if (!item.resolved.isComplete || gp == null) buckets[5].count += 1;
      else if (gp <= 1.5) buckets[0].count += 1;
      else if (gp <= 2.0) buckets[1].count += 1;
      else if (gp <= 2.5) buckets[2].count += 1;
      else if (gp <= 3.0) buckets[3].count += 1;
      else buckets[4].count += 1;
    });
    return buckets;
  }, [baseScopedData]);

  // Section Health Breakdown (clickable to filter!)
  const sectionHealth = useMemo(() => {
    return visibleSections.map((sec) => {
      const secRows = analyticsData.filter((item) => item.section?.id === sec.id && !item.isDropped);
      const completed = secRows.filter((i) => i.resolved.isComplete);
      const passed = completed.filter((i) => i.resolved.code === 'PASSED').length;
      const incCount = secRows.filter((i) => i.resolved.code === 'INC').length;
      const risk = secRows.filter((i) => i.grade.gradePoint != null && (i.grade.gradePoint > gradeThreshold || i.grade.gradePoint > 3.0)).length;
      const compRows = secRows.filter((i) => i.completionRate != null);
      const avgComp = compRows.length > 0
        ? Math.round(compRows.reduce((sum, i) => sum + i.completionRate, 0) / compRows.length)
        : null;
      const course = activeCourses.find((c) => c.id === sec.courseId);
      return {
        section: sec,
        course,
        total: secRows.length,
        graded: completed.length,
        incCount,
        passPct: completed.length > 0 ? Math.round((passed / completed.length) * 100) : null,
        avgComp,
        risk,
      };
    }).filter((s) => s.total > 0);
  }, [visibleSections, analyticsData, gradeThreshold, activeCourses]);

  const toggleSort = (field) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'missing' || field === 'grade' ? 'desc' : 'asc');
    }
  };

  const hasFilters = Boolean(search.trim() || validCourseId || validSectionId || statusFilter !== 'all' || gradeThreshold !== 3.0 || quickFocus !== 'all');

  const clearFilters = () => {
    setSearch('');
    setSelectedCourse('');
    setSelectedSection('');
    setStatusFilter('all');
    setGradeThreshold(3.0);
    setQuickFocus('all');
  };

  const handleExportCSV = () => {
    if (filteredData.length === 0) return;
    const headers = ['Student No.', 'Last Name', 'First Name', 'Course', 'Section', 'Grade GP', 'Standing', 'Remark', 'Attendance %', 'Missing Outputs', 'Total Outputs', 'Completion %'];
    const rows = filteredData.map((item) => {
      const standing = getStanding(item, gradeThreshold);
      return [
        item.student.studentNumber || '',
        item.student.lastName || '',
        item.student.firstName || '',
        item.course?.name || '',
        item.section?.name || '',
        item.grade.gradePoint != null ? item.grade.gradePoint.toFixed(2) : '',
        standing.label,
        item.resolved.shortLabel,
        item.attendanceRate != null ? `${item.attendanceRate}%` : '',
        item.missingOutputs,
        item.totalOutputs,
        item.completionRate != null ? `${item.completionRate}%` : '',
      ];
    });
    const csv = [headers, ...rows].map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const now = new Date();
    const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    link.download = `student_analytics_${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addToast(`Exported ${filteredData.length} learner analytics rows to CSV.`, 'success');
  };

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      const ok = await refreshData();
      if (ok) addToast('Analytics synced with latest records.', 'success');
    } finally {
      setIsRefreshing(false);
    }
  };

  if (!serverDataLoaded) {
    return <WorkspaceSkeleton rows={2} />;
  }

  return (
    <div className="workspace-page space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Performance Intelligence</p>
          <h1 className="mt-1.5 text-[28px] font-bold tracking-[-0.03em] sm:text-[34px]" style={{ color: 'var(--ink)' }}>
            Student Analytics
          </h1>
          <p className="mt-1 max-w-2xl text-sm" style={{ color: 'var(--muted)' }}>
            Track grade distributions, attendance patterns, and missing outputs across all active sections.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing || syncStatus === 'syncing'}
            className="btn-secondary h-9 px-3 text-xs cursor-pointer"
            title="Sync latest data"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${(isRefreshing || syncStatus === 'syncing') ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={filteredData.length === 0}
            className="btn-primary h-9 px-3.5 text-xs cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV ({filteredData.length})</span>
          </button>
        </div>
      </div>

      {/* Aligned Compact Search & Filter Grid */}
      <section
        className="rounded-[18px] p-3.5 space-y-3"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)', border: '1px solid var(--line)' }}
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-12">
          <label className="relative block sm:col-span-2 lg:col-span-4">
            <span className="sr-only">Search students</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search learner, ID, or section..."
              className="input-field h-9 pl-8 pr-8 text-xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                style={{ color: 'var(--muted)' }}
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </label>

          <select
            aria-label="Filter by course"
            value={validCourseId}
            onChange={(e) => { setSelectedCourse(e.target.value); setSelectedSection(''); }}
            className="select-field h-9 text-xs font-medium lg:col-span-2"
          >
            <option value="">All Courses</option>
            {activeCourses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>

          <select
            aria-label="Filter by section"
            value={validSectionId}
            onChange={(e) => setSelectedSection(e.target.value)}
            className="select-field h-9 text-xs font-medium lg:col-span-2"
          >
            <option value="">All Sections</option>
            {visibleSections.map((section) => {
              const course = activeCourses.find((c) => c.id === section.courseId);
              return (
                <option key={section.id} value={section.id}>
                  {section.name}{course ? ` · ${course.code || course.name}` : ''}
                </option>
              );
            })}
          </select>

          <select
            aria-label="At-risk threshold"
            value={gradeThreshold}
            onChange={(e) => setGradeThreshold(parseFloat(e.target.value))}
            className="select-field h-9 text-xs font-medium lg:col-span-2"
          >
            <option value={2.0}>Watch &gt; 2.0</option>
            <option value={2.5}>Watch &gt; 2.5</option>
            <option value={3.0}>Failing &gt; 3.0</option>
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="select-field h-9 text-xs font-medium lg:col-span-2"
          >
            <option value="all">Active Roster</option>
            <option value="everyone">Include Dropped</option>
            <option value="passed">Passed Only</option>
            <option value="failed">Failed Only</option>
            <option value="incomplete">Incomplete (INC)</option>
            <option value="dropped">Dropped (DRP)</option>
            <option value="unofficially_dropped">Unoff. Dropped (UD)</option>
          </select>
        </div>

        {/* Quick-Focus Lens Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5" style={{ borderTop: '1px solid var(--line)' }}>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="eyebrow mr-1">Focus:</span>
            {[
              { id: 'all', label: 'All', count: baseScopedData.length, tone: 'ink' },
              { id: 'at_risk', label: `At Risk (>${gradeThreshold.toFixed(1)})`, count: atRiskList.length, tone: 'danger' },
              { id: 'missing', label: 'Missing Work', count: missingOutputsList.length, tone: 'amber' },
              { id: 'low_attendance', label: 'Attendance < 80%', count: lowAttendanceList.length, tone: 'amber' },
            ].map((pill) => {
              const active = quickFocus === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setQuickFocus(pill.id)}
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition cursor-pointer"
                  style={active
                    ? { backgroundColor: 'var(--ink)', color: 'var(--surface)' }
                    : { backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}
                >
                  <span>{pill.label}</span>
                  <span
                    className="font-mono text-[10px] font-bold px-1.5 py-0.25 rounded-md"
                    style={active
                      ? { backgroundColor: 'rgba(255,255,255,0.2)', color: 'var(--surface)' }
                      : pill.tone === 'danger' && pill.count > 0
                        ? { backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }
                        : pill.tone === 'amber' && pill.count > 0
                          ? { backgroundColor: 'var(--amber-tint)', color: 'var(--amber)' }
                          : { backgroundColor: 'var(--surface)', color: 'var(--ink)' }}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }}
            >
              <X className="h-3 w-3" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>
      </section>

      {/* Tinted 4-Col Stat Strip */}
      <div className="grid gap-2.5 rounded-[18px] p-2 sm:grid-cols-2 xl:grid-cols-4" style={{ backgroundColor: 'var(--tint-soft)' }}>
        <div className="rounded-[14px] p-4" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
          <div className="flex items-center justify-between">
            <p className="eyebrow">Passing Rate</p>
            <span className="font-mono text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>
              {completedGrades.length > 0 ? `${completedGrades.length} complete` : `${incGradesCount} INC`}
            </span>
          </div>
          <p className="mt-1.5 font-mono text-[28px] font-bold leading-none" style={{ color: passRate != null && passRate >= 75 ? 'var(--brand)' : 'var(--ink)' }}>
            {passRate != null ? <CountUp value={passRate} suffix="%" /> : '—'}
          </p>
          <SegmentedProgress value={passRate ?? 0} segments={10} tone={passRate != null && passRate < 75 ? 'amber' : 'brand'} className="mt-2.5" label="Passing rate" />
        </div>

        <div className="rounded-[14px] p-4" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
          <div className="flex items-center justify-between">
            <p className="eyebrow">At Risk (&gt;{gradeThreshold.toFixed(1)})</p>
            <AlertTriangle className="h-4 w-4" style={{ color: atRiskList.length > 0 ? 'var(--danger)' : 'var(--muted)' }} />
          </div>
          <p className="mt-1.5 font-mono text-[28px] font-bold leading-none" style={{ color: atRiskList.length > 0 ? 'var(--danger)' : 'var(--ink)' }}>
            <CountUp value={atRiskList.length} />
          </p>
          <p className="mt-1.5 text-xs" style={{ color: 'var(--muted)' }}>
            {atRiskList.length > 0 ? 'Learners needing intervention' : 'No learners flagged'}
          </p>
        </div>

        <div className="rounded-[14px] p-4" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
          <div className="flex items-center justify-between">
            <p className="eyebrow">Missing Outputs</p>
            <FileText className="h-4 w-4" style={{ color: missingOutputsList.length > 0 ? 'var(--amber)' : 'var(--muted)' }} />
          </div>
          <p className="mt-1.5 font-mono text-[28px] font-bold leading-none" style={{ color: missingOutputsList.length > 0 ? 'var(--amber)' : 'var(--ink)' }}>
            <CountUp value={missingOutputsList.length} />
          </p>
          <p className="mt-1.5 text-xs" style={{ color: 'var(--muted)' }}>
            {missingOutputsList.length > 0 ? 'Learners with unsubmitted work' : 'All outputs submitted'}
          </p>
        </div>

        <div className="rounded-[14px] p-4" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
          <div className="flex items-center justify-between">
            <p className="eyebrow">Avg Completion</p>
            <Clock className="h-4 w-4" style={{ color: 'var(--brand)' }} />
          </div>
          <p className="mt-1.5 font-mono text-[28px] font-bold leading-none" style={{ color: 'var(--ink)' }}>
            {avgCompletion != null ? <CountUp value={avgCompletion} suffix="%" /> : '—'}
          </p>
          <SegmentedProgress value={avgCompletion ?? 0} segments={10} className="mt-2.5" label="Average completion rate" />
        </div>
      </div>

      {/* Visual Analytics Charts Row (Always Rendered Immediately) */}
      {baseScopedData.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Grade Distribution Chart */}
          <div
            className="lg:col-span-7 rounded-[18px] p-4 sm:p-5"
            style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)', border: '1px solid var(--line)' }}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <p className="eyebrow" style={{ color: 'var(--brand)' }}>Score Distribution</p>
                <h2 className="mt-0.5 text-[16px] font-bold tracking-[-0.02em]" style={{ color: 'var(--ink)' }}>
                  Grade Point Breakdown
                </h2>
              </div>
              <BarChart3 className="h-4 w-4" style={{ color: 'var(--muted)' }} />
            </div>
            <div className="w-full min-w-0">
              <ResponsiveContainer width="100%" height={205} minWidth={0}>
                <BarChart data={distributionData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: 'var(--tint-soft)' }}
                    contentStyle={{
                      backgroundColor: 'var(--surface)',
                      border: '1px solid var(--line)',
                      borderRadius: '12px',
                      boxShadow: 'var(--shadow-float)',
                      fontSize: '12px',
                      color: 'var(--ink)',
                    }}
                    formatter={(value, _name, entry) => [`${value} learner${value === 1 ? '' : 's'}`, `${entry.payload.label} (${entry.payload.sub})`]}
                  />
                  <Bar dataKey="count" radius={[8, 8, 3, 3]} maxBarSize={40}>
                    {distributionData.map((entry) => (
                      <Cell key={entry.label} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Clickable Section Health Radar */}
          <div
            className="lg:col-span-5 rounded-[18px] p-4 sm:p-5 flex flex-col"
            style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)', border: '1px solid var(--line)' }}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <p className="eyebrow" style={{ color: 'var(--brand)' }}>By Section</p>
                <h2 className="mt-0.5 text-[16px] font-bold tracking-[-0.02em]" style={{ color: 'var(--ink)' }}>
                  Section Health Pulse
                </h2>
              </div>
              <span className="badge-mono text-[11px]">{sectionHealth.length} active</span>
            </div>

            {sectionHealth.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs" style={{ color: 'var(--muted)' }}>
                No active sections with enrolled learners.
              </div>
            ) : (
              <div className="space-y-2 overflow-y-auto max-h-[210px] pr-1">
                {sectionHealth.map((s) => {
                  const isSelected = validSectionId === s.section.id;
                  return (
                    <button
                      key={s.section.id}
                      type="button"
                      onClick={() => setSelectedSection(isSelected ? '' : s.section.id)}
                      className="w-full text-left rounded-[12px] p-2.5 transition cursor-pointer"
                      style={{
                        backgroundColor: isSelected ? 'var(--brand-tint)' : 'var(--tint-soft)',
                        boxShadow: isSelected ? '0 0 0 1.5px var(--brand)' : 'none',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate" style={{ color: 'var(--ink)' }}>
                            {s.section.name}
                            {s.course && <span className="font-normal ml-1.5 opacity-75" style={{ color: 'var(--muted)' }}>· {s.course.name}</span>}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px]">
                          {s.risk > 0 && (
                            <span className="px-1.5 py-0.5 rounded-md font-bold" style={{ backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }}>
                              {s.risk} risk
                            </span>
                          )}
                          <span className="font-bold" style={{ color: s.passPct == null ? 'var(--amber-ink)' : s.passPct < 75 ? 'var(--amber-ink)' : 'var(--brand-ink)' }}>
                            {s.passPct != null ? `${s.passPct}% pass` : `${s.incCount} INC`}
                          </span>
                        </div>
                      </div>
                      <div className="mt-1.5">
                        <SegmentedProgress
                          value={s.avgComp ?? 0}
                          segments={12}
                          tone={s.avgComp != null && s.avgComp >= 75 ? 'brand' : 'amber'}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sortable Analytics Table (Always Visible Immediately) */}
      <div>
        {filteredData.length === 0 ? (
          <div className="workspace-panel">
            <EmptyState
              icon={Users}
              title="No learners match this view"
              description="Adjust your course, section, focus lens, or search filter to inspect learner metrics."
              ghostGrid
              action={hasFilters ? <button type="button" onClick={clearFilters} className="btn-secondary h-8 px-3 text-xs cursor-pointer">Clear all filters</button> : null}
            />
          </div>
        ) : (
          <div className="overflow-hidden rounded-[18px]" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)', border: '1px solid var(--line)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5" style={{ borderBottom: '1px solid var(--line)' }}>
              <p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
                Showing <strong className="font-mono" style={{ color: 'var(--ink)' }}>{filteredData.length}</strong> learner{filteredData.length === 1 ? '' : 's'}
                {quickFocus !== 'all' && <span className="ml-1">in focus lens</span>}
              </p>
              <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                Click column headers to sort
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full border-separate border-spacing-0">
                <thead>
                  <tr style={{ backgroundColor: 'var(--tint-soft)' }}>
                    <th className="table-header">
                      <button type="button" onClick={() => toggleSort('name')} className="inline-flex items-center gap-1 cursor-pointer">
                        <span>Learner</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="table-header">Section</th>
                    <th className="table-header">
                      <button type="button" onClick={() => toggleSort('grade')} className="inline-flex items-center gap-1 cursor-pointer">
                        <span>Grade</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="table-header">Standing</th>
                    <th className="table-header">
                      <button type="button" onClick={() => toggleSort('attendance')} className="inline-flex items-center gap-1 cursor-pointer">
                        <span>Attendance</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="table-header">Remark</th>
                    <th className="table-header">
                      <button type="button" onClick={() => toggleSort('missing')} className="inline-flex items-center gap-1 cursor-pointer">
                        <span>Missing</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="table-header min-w-[160px]">
                      <button type="button" onClick={() => toggleSort('completion')} className="inline-flex items-center gap-1 cursor-pointer">
                        <span>Completion</span>
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="table-header text-right">Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--line)' }}>
                  {filteredData.map((item) => {
                    const { student, section, course, grade, resolved, missingOutputs, missingItems, totalOutputs, completionRate, attendanceRate } = item;
                    const standing = getStanding(item, gradeThreshold);
                    const standingStyle = getRemarkToneStyle(standing.tone);

                    return (
                      <tr key={student.id} className="table-row-hover" style={{ borderColor: 'var(--line)' }}>
                        <td className="table-cell">
                          <Link to={`/student-grades/${student.id}`} className="font-semibold hover:underline" style={{ color: 'var(--ink)' }}>
                            {student.lastName}, {student.firstName}
                          </Link>
                          <p className="font-mono-num text-[11px]" style={{ color: 'var(--muted)' }}>
                            {student.studentNumber || 'No ID'}
                          </p>
                        </td>
                        <td className="table-cell">
                          <span className="font-medium text-sm" style={{ color: 'var(--ink)' }}>{section?.name || '—'}</span>
                          <p className="text-[11px] truncate max-w-[160px]" style={{ color: 'var(--muted)' }}>{course?.name || ''}</p>
                        </td>
                        <td
                          className="table-cell font-mono-num font-bold"
                          title={resolved.reason}
                          style={{
                            color: grade.gradePoint == null
                              ? 'var(--muted)'
                              : resolved.code === 'INC'
                                ? 'var(--amber-ink)'
                                : resolved.code === 'FAILED'
                                  ? 'var(--danger)'
                                  : resolved.code === 'UD'
                                    ? 'var(--orange-ink)'
                                    : resolved.code === 'DRP'
                                      ? 'var(--muted)'
                                      : grade.gradePoint > gradeThreshold
                                        ? 'var(--amber-ink)'
                                        : 'var(--brand)',
                          }}
                        >
                          {grade.gradePoint != null ? grade.gradePoint.toFixed(2) : '—'}
                        </td>
                        <td className="table-cell">
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                            style={standingStyle}
                            title={resolved.reason}
                          >
                            {(standing.tone === 'danger' || standing.tone === 'amber' || standing.tone === 'orange') && <AlertTriangle className="h-3 w-3" />}
                            {standing.tone === 'brand' && <CheckCircle className="h-3 w-3" />}
                            {standing.label}
                          </span>
                        </td>
                        <td className="table-cell font-mono text-xs">
                          {attendanceRate != null ? (
                            <span
                              className="inline-block rounded-full px-2.5 py-0.5 font-bold"
                              style={attendanceRate >= 80
                                ? { backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }
                                : { backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }}
                            >
                              {attendanceRate}%
                            </span>
                          ) : (
                            <span style={{ color: 'var(--muted)' }}>—</span>
                          )}
                        </td>
                        <td className="table-cell">
                          <span
                            className="inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                            style={getRemarkToneStyle(resolved.tone)}
                            title={resolved.reason}
                          >
                            {resolved.shortLabel}
                          </span>
                        </td>
                        <td className="table-cell font-mono-num" title={missingItems.length > 0 ? `Missing: ${missingItems.join(', ')}` : 'All recorded'}>
                          {totalOutputs > 0 ? (
                            <>
                              <span style={{ color: missingOutputs > 0 ? 'var(--amber)' : 'var(--brand)', fontWeight: 700 }}>
                                {missingOutputs}
                              </span>
                              <span style={{ color: 'var(--muted)' }}> / {totalOutputs}</span>
                            </>
                          ) : (
                            <span style={{ color: 'var(--muted)' }}>—</span>
                          )}
                        </td>
                        <td className="table-cell">
                          {completionRate != null ? (
                            <div className="flex items-center gap-2.5">
                              <SegmentedProgress
                                value={completionRate}
                                segments={8}
                                tone={completionRate >= 80 ? 'brand' : completionRate >= 50 ? 'amber' : 'danger'}
                                className="w-24"
                              />
                              <span className="font-mono-num text-[12px] font-semibold" style={{ color: 'var(--muted)' }}>
                                {completionRate}%
                              </span>
                            </div>
                          ) : (
                            <span className="font-mono text-xs" style={{ color: 'var(--muted)' }}>No items</span>
                          )}
                        </td>
                        <td className="table-cell text-right">
                          <Link
                            to={`/student-grades/${student.id}`}
                            className="btn-icon-sm inline-flex"
                            title={`Open ${student.firstName}'s report`}
                          >
                            <ArrowRight className="h-4 w-4" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
