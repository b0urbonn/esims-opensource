import { useState } from 'react';
import { useData } from '../context/DataContext';
import { Link } from 'react-router-dom';
import { Plus, Edit2, Trash2, FolderOpen, ChevronRight, LayoutGrid, List, ArrowRight, Search, SlidersHorizontal, X } from '../icons';
import { useToast } from '../components/Toast';
import ConfirmModal from '../components/ConfirmModal';
import Modal from '../components/Modal';
import { CountUp, EmptyState, Reveal } from '../components/ui/DesignPrimitives';

export default function Courses() {
  const { data, addCourse, updateCourse, deleteCourse, gradingSystems, getActiveCourses, getActiveSections, getActiveStudents, isCourseArchived } = useData();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', semesterId: '', gradingSystemId: 'default' });
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('');
  const [viewMode, setViewMode] = useState(() => localStorage.getItem('sims-courses-view') || 'grid');
  const { addToast } = useToast();
  const [statusChoice, setStatusChoice] = useState(null);

  // With nothing active, open on the archive so archived courses never look like they vanished.
  const archivedCourses = data.courses.filter((course) => isCourseArchived(course.id));
  const viewingArchived = archivedCourses.length > 0
    && (statusChoice ? statusChoice === 'archived' : getActiveCourses().length === 0);

  const changeViewMode = (mode) => {
    setViewMode(mode);
    localStorage.setItem('sims-courses-view', mode);
  };

  // Build semester options grouped by academic year (active only)
  const academicYears = (data.academicYears || []).filter(ay => ay.status !== 'archived');
  const activeAcademicYearIds = new Set(academicYears.map(ay => ay.id));
  const activeSemesters = (data.semesters || []).filter(s => s.status !== 'archived' && (!s.academicYearId || activeAcademicYearIds.has(s.academicYearId)));

  // Helper: get semester display label for a course
  const getSemesterLabel = (course) => {
    if (course.semester) return course.semester;
    const sem = (data.semesters || []).find(s => s.id === course.semesterId);
    if (!sem) return '';
    const ay = (data.academicYears || []).find(a => a.id === sem.academicYearId);
    return `${sem.name} ${ay ? '(' + ay.name + ')' : ''}`;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const sem = (data.semesters || []).find(s => s.id === form.semesterId);
    const ay = sem ? (data.academicYears || []).find(a => a.id === sem.academicYearId) : null;
    const semesterLabel = sem ? `${sem.name}${ay ? ' (' + ay.name + ')' : ''}` : '';
    if (editingId) {
      updateCourse(editingId, { ...form, semester: semesterLabel });
      addToast('Course updated successfully.', 'success');
    } else {
      addCourse({ ...form, semester: semesterLabel });
      addToast('Course created successfully.', 'success');
    }
    resetForm();
  };

  const handleEdit = (course) => {
    setForm({ name: course.name, description: course.description || '', semesterId: course.semesterId || '', gradingSystemId: course.gradingSystemId || 'default' });
    setEditingId(course.id);
    setShowForm(true);
  };

  const handleDelete = (id) => {
    setConfirmDelete(id);
  };

  const confirmDeleteCourse = () => {
    if (confirmDelete) {
      deleteCourse(confirmDelete);
      addToast('Course deleted.', 'success');
    }
    setConfirmDelete(null);
  };

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm({ name: '', description: '', semesterId: '', gradingSystemId: 'default' });
  };

  const openAddForm = () => {
    setForm({ name: '', description: '', semesterId: '', gradingSystemId: 'default' });
    setEditingId(null);
    setShowForm(true);
  };

  return (
    <div className="workspace-page">
      <Reveal delay={0} immediate className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Plan</p>
          <h1 className="mt-2 text-[34px] font-bold tracking-[-0.032em] sm:text-[40px]" style={{ color: 'var(--ink)' }}>
            Courses
          </h1>
          <p className="mt-1.5 text-[15px]" style={{ color: 'var(--muted)' }}>
            Manage your courses, grading models, and active sections.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="flex items-center rounded-full p-1"
            style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
            role="group"
            aria-label="Course view"
          >
            <button
              type="button"
              onClick={() => changeViewMode('list')}
              className="flex h-9 w-9 items-center justify-center rounded-full transition-colors"
              style={{
                backgroundColor: viewMode === 'list' ? 'var(--brand-tint)' : 'transparent',
                color: viewMode === 'list' ? 'var(--brand-ink)' : 'var(--muted)',
              }}
              title="List view"
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => changeViewMode('grid')}
              className="flex h-9 w-9 items-center justify-center rounded-full transition-colors"
              style={{
                backgroundColor: viewMode === 'grid' ? 'var(--brand-tint)' : 'transparent',
                color: viewMode === 'grid' ? 'var(--brand-ink)' : 'var(--muted)',
              }}
              title="Grid view"
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
          <button onClick={openAddForm} className="btn-primary btn-arrow-slide">
            <Plus className="h-4 w-4" />
            <span>Add Course</span>
            <ArrowRight className="btn-arrow-icon h-4 w-4" />
          </button>
        </div>
      </Reveal>

      {/* Add/Edit Course Modal */}
      <Modal
        open={showForm}
        onClose={resetForm}
        title={editingId ? 'Edit Course' : 'Add New Course'}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Course Name *</label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g., CS101 - Introduction to Programming"
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              required
              autoFocus
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Description</label>
            <textarea
              className="input-field"
              rows={2}
              placeholder="Optional course description"
              value={form.description}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Academic Year / Semester</label>
            <select
              className="input-field"
              value={form.semesterId}
              onChange={e => setForm(f => ({ ...f, semesterId: e.target.value }))}
            >
              <option value="">— Select Semester —</option>
              {academicYears.map(ay => {
                const aySemesters = activeSemesters.filter(s => s.academicYearId === ay.id);
                if (aySemesters.length === 0) return null;
                return (
                  <optgroup key={ay.id} label={ay.name}>
                    {aySemesters.map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
            {academicYears.length === 0 && (
              <p className="text-xs text-amber-600 mt-1">
                No active academic years. <Link to="/academic-years" className="underline font-medium">Create one first →</Link>
              </p>
            )}
            {academicYears.length > 0 && activeSemesters.length === 0 && (
              <p className="text-xs text-amber-600 mt-1">
                No active semesters found. <Link to="/academic-years" className="underline font-medium">Add semesters to your academic year →</Link>
              </p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Grading System</label>
            <select
              className="input-field"
              value={form.gradingSystemId}
              onChange={e => setForm(f => ({ ...f, gradingSystemId: e.target.value }))}
            >
              <option value="default">Default grading system</option>
              {(gradingSystems || []).map(system => (
                <option key={system.id} value={system.id}>{system.name}</option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-400">This grading system will be used by the course&apos;s sections.</p>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={resetForm} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">{editingId ? 'Update' : 'Create'} Course</button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={!!confirmDelete}
        title="Delete Course"
        message={`This will delete the course${(data.sections.filter(s => s.courseId === confirmDelete).length > 0) ? `, ${data.sections.filter(s => s.courseId === confirmDelete).length} section(s), and all associated student data` : ''}. This cannot be undone.`}
        confirmLabel="Delete"
        danger
        onConfirm={confirmDeleteCourse}
        onCancel={() => setConfirmDelete(null)}
      />

      {/* Summary KPI Strip + Filter Toolbar */}
      {(() => {
        const activeCourses = getActiveCourses();
        const listedCourses = viewingArchived ? archivedCourses : activeCourses;
        const activeSectionsCount = getActiveSections().length;
        const activeStudentsCount = getActiveStudents().length;
        const q = searchQuery.trim().toLowerCase();
        const visibleCourses = listedCourses.filter((c) => {
          if (!viewingArchived && semesterFilter && c.semesterId !== semesterFilter) return false;
          if (!q) return true;
          return `${c.name || ''} ${c.description || ''} ${getSemesterLabel(c)}`.toLowerCase().includes(q);
        });
        const hasFilters = Boolean(q || (!viewingArchived && semesterFilter));

        return (
          <>
            {archivedCourses.length > 0 && (
              <div className="flex items-center gap-1 self-start rounded-full p-1 w-fit" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }} role="group" aria-label="Course status">
                {[['active', 'Active', activeCourses.length], ['archived', 'Archived', archivedCourses.length]].map(([key, label, count]) => {
                  const selected = (key === 'archived') === viewingArchived;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setStatusChoice(key)}
                      className="rounded-full px-4 py-1.5 text-xs font-semibold cursor-pointer"
                      style={{ backgroundColor: selected ? 'var(--brand-tint)' : 'transparent', color: selected ? 'var(--brand-ink)' : 'var(--muted)' }}
                      aria-pressed={selected}
                    >
                      {label} <span className="font-mono-num">({count})</span>
                    </button>
                  );
                })}
              </div>
            )}
            {listedCourses.length > 0 && (
              <Reveal delay={40} immediate className="space-y-4">
                {!viewingArchived && <div className="grid grid-cols-2 gap-2.5 rounded-[20px] p-2 sm:grid-cols-4" style={{ backgroundColor: 'var(--tint-soft)' }}>
                  {[
                    { label: 'Active Courses', value: activeCourses.length, accent: 'var(--brand)' },
                    { label: 'Active Sections', value: activeSectionsCount },
                    { label: 'Enrolled Learners', value: activeStudentsCount },
                    { label: 'Grading Systems', value: (gradingSystems || []).length },
                  ].map((stat) => (
                    <div key={stat.label} className="rounded-[16px] p-4" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
                      <p className="eyebrow">{stat.label}</p>
                      <p className="font-mono-num mt-2 text-[26px] font-bold leading-none" style={{ color: stat.accent || 'var(--ink)' }}>
                        <CountUp value={stat.value} />
                      </p>
                    </div>
                  ))}
                </div>}

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
                    <input
                      type="text"
                      className="input-field !rounded-full pl-10 w-full"
                      placeholder="Search courses by name, code, or semester..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    {searchQuery && (
                      <button type="button" onClick={() => setSearchQuery('')} className="absolute right-3.5 top-1/2 -translate-y-1/2 cursor-pointer" style={{ color: 'var(--muted)' }} aria-label="Clear search">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {!viewingArchived && activeSemesters.length > 1 && (
                    <select
                      className="select-field !rounded-full w-auto min-w-[200px]"
                      value={semesterFilter}
                      onChange={(e) => setSemesterFilter(e.target.value)}
                      aria-label="Filter by semester"
                    >
                      <option value="">All active semesters</option>
                      {activeSemesters.map((s) => {
                        const ay = (data.academicYears || []).find((a) => a.id === s.academicYearId);
                        return (
                          <option key={s.id} value={s.id}>
                            {s.name}{ay ? ` (${ay.name})` : ''}
                          </option>
                        );
                      })}
                    </select>
                  )}
                  {hasFilters && (
                    <button
                      type="button"
                      onClick={() => { setSearchQuery(''); setSemesterFilter(''); }}
                      className="btn-secondary !rounded-full text-xs"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </Reveal>
            )}

            {visibleCourses.length === 0 ? (
              <div className="workspace-panel">
                <EmptyState
                  icon={FolderOpen}
                  title={hasFilters ? 'No matching courses' : data.courses.length === 0 ? 'No courses yet' : 'No active courses'}
                  description={hasFilters ? 'Try clearing your search or semester filter.' : data.courses.length === 0 ? 'Add your first course to organize sections, attendance, and assessments.' : 'All existing courses belong to archived academic years.'}
                  ghostGrid
                  action={
                    hasFilters ? (
                      <button type="button" onClick={() => { setSearchQuery(''); setSemesterFilter(''); }} className="btn-secondary !rounded-full text-xs">
                        Clear filters
                      </button>
                    ) : (
                      <button type="button" onClick={openAddForm} className="btn-primary !rounded-full btn-arrow-slide text-xs">
                        <Plus className="h-4 w-4" />
                        <span>Add Course</span>
                        <ArrowRight className="btn-arrow-icon h-4 w-4" />
                      </button>
                    )
                  }
                />
              </div>
            ) : (
              <div className={viewMode === 'grid' ? 'grid gap-4 md:grid-cols-2 xl:grid-cols-3' : 'grid gap-3'}>
                {visibleCourses.map((course, idx) => {
                  const sections = data.sections.filter(s => s.courseId === course.id);
                  const totalStudents = sections.reduce((sum, sec) =>
                    sum + data.students.filter(st => st.sectionId === sec.id).length, 0
                  );
                  const semLabel = getSemesterLabel(course);
                  const assignedSystem = (gradingSystems || []).find((sys) => sys.id === (course.gradingSystemId || 'default'));
                  return (
                    <Reveal key={course.id} delay={Math.min(idx * 45, 270)}>
                      <div className={`interactive-card p-5 group ${viewMode === 'grid' ? 'flex h-full flex-col justify-between' : ''}`}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            <span
                              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]"
                              style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand)' }}
                            >
                              <FolderOpen className="h-5 w-5" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <h3 className="truncate text-[17px] font-bold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>
                                {course.name}
                              </h3>
                              {viewingArchived && (
                                <span className="mt-1 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider" style={{ backgroundColor: 'var(--amber-tint)', color: 'var(--amber)' }}>
                                  Archived · view only
                                </span>
                              )}
                              {course.description && (
                                <p className="mt-0.5 line-clamp-1 text-[13px]" style={{ color: 'var(--muted)' }}>
                                  {course.description}
                                </p>
                              )}
                              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span className="font-mono-num rounded-full px-2.5 py-0.5 font-semibold" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}>
                                  {sections.length} section{sections.length !== 1 ? 's' : ''}
                                </span>
                                <span className="font-mono-num rounded-full px-2.5 py-0.5 font-semibold" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}>
                                  {totalStudents} learner{totalStudents !== 1 ? 's' : ''}
                                </span>
                                {semLabel && (
                                  <span className="rounded-full px-2.5 py-0.5 font-semibold" style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}>
                                    {semLabel}
                                  </span>
                                )}
                              </div>
                              <div className="mt-2 flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--muted)' }}>
                                <SlidersHorizontal className="h-3 w-3 shrink-0" style={{ color: course.gradingSystemId ? 'var(--brand)' : 'var(--amber)' }} />
                                <span className="truncate">
                                  {assignedSystem ? assignedSystem.name : 'Default grading system'}
                                </span>
                              </div>
                            </div>
                          </div>
                          {!viewingArchived && <div className="flex shrink-0 items-center gap-1">
                            <button onClick={() => handleEdit(course)} className="btn-icon-primary" title="Edit course">
                              <Edit2 className="h-4 w-4" />
                            </button>
                            <button onClick={() => handleDelete(course.id)} className="btn-icon-danger" title="Delete course">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>}
                        </div>
                        <div className="mt-4 pt-3" style={{ borderTop: '1px solid var(--line)' }}>
                          <Link
                            to={`/courses/${course.id}/sections`}
                            className="btn-arrow-slide flex items-center justify-between text-[13px] font-semibold"
                            style={{ color: 'var(--brand)' }}
                          >
                            <span>{viewingArchived ? 'View' : 'Manage'} sections &amp; rosters</span>
                            <ChevronRight className="btn-arrow-icon h-4 w-4" />
                          </Link>
                        </div>
                      </div>
                    </Reveal>
                  );
                })}
              </div>
            )}
          </>
        );
      })()}
    </div>
  );
}

