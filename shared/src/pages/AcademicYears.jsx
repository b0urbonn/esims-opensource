import { useState } from 'react';
import { useData } from '../context/DataContext';
import {
  Plus, Edit2, Trash2, Archive, ArchiveRestore, ChevronDown, ChevronRight,
  Calendar, BookOpen, Users, Eye, EyeOff, LayoutGrid, List
} from '../icons';
import { useToast } from '../components/Toast';
import ConfirmModal from '../components/ConfirmModal';
import Modal from '../components/Modal';
import { CountUp, EmptyState, Reveal } from '../components/ui/DesignPrimitives';
import { Link } from 'react-router-dom';

export default function AcademicYears() {
  const {
    data, addAcademicYear, updateAcademicYear, deleteAcademicYear,
    archiveAcademicYear, unarchiveAcademicYear,
    addSemester, updateSemester, deleteSemester,
    archiveSemester, unarchiveSemester,
    getActiveSemesters, getActiveCourses, getActiveStudents,
  } = useData();
  const { addToast } = useToast();

  const [showAYForm, setShowAYForm] = useState(false);
  const [editingAY, setEditingAY] = useState(null);
  const [ayForm, setAyForm] = useState({ name: '' });

  const [showSemForm, setShowSemForm] = useState(null); // academicYearId
  const [editingSem, setEditingSem] = useState(null);
  const [semForm, setSemForm] = useState({ name: '', startDate: '', endDate: '' });

  const [expandedAY, setExpandedAY] = useState({});
  const [archivedChoice, setShowArchived] = useState(null);
  const [viewMode, setViewMode] = useState(() => localStorage.getItem('sims-academic-years-view') || 'grid');

  const [confirmAction, setConfirmAction] = useState(null);

  // Helpers
  const academicYears = data.academicYears || [];
  const semesters = data.semesters || [];
  const activeYears = academicYears.filter(a => a.status === 'active');
  const archivedYears = academicYears.filter(a => a.status === 'archived');
  // Nothing active: show the archive instead of an empty page that looks like the data is gone.
  const showArchived = archivedChoice ?? (activeYears.length === 0 && archivedYears.length > 0);
  const displayYears = showArchived ? academicYears : activeYears;

  const toggleExpand = (id) => setExpandedAY(prev => ({ ...prev, [id]: !prev[id] }));

  const changeViewMode = (mode) => {
    setViewMode(mode);
    localStorage.setItem('sims-academic-years-view', mode);
  };

  const getSemesters = (ayId) => semesters.filter(s => s.academicYearId === ayId);
  const getCourses = (semId) => data.courses.filter(c => c.semesterId === semId);
  const getSections = (semId) => {
    const courseIds = getCourses(semId).map(c => c.id);
    return data.sections.filter(s => courseIds.includes(s.courseId));
  };
  const getStudentCount = (semId) => {
    const sectionIds = getSections(semId).map(s => s.id);
    return data.students.filter(s => sectionIds.includes(s.sectionId)).length;
  };

  // ── Academic Year CRUD ───────────────────────────────
  const handleAYSubmit = (e) => {
    e.preventDefault();
    const trimmedName = ayForm.name.trim();
    if (!trimmedName) return;

    // Duplicate name check
    const isDuplicate = academicYears.some(
      a => a.name.trim().toLowerCase() === trimmedName.toLowerCase() && a.id !== editingAY
    );
    if (isDuplicate) {
      addToast('An academic year with this name already exists.', 'error');
      return;
    }

    if (editingAY) {
      updateAcademicYear(editingAY, { name: trimmedName });
      addToast('Academic year updated.', 'success');
    } else {
      const newAY = addAcademicYear({ name: trimmedName });
      addToast('Academic year created.', 'success');
      // Auto-expand newly created AY
      if (newAY?.id) setExpandedAY(prev => ({ ...prev, [newAY.id]: true }));
    }
    setAyForm({ name: '' });
    setShowAYForm(false);
    setEditingAY(null);
  };

  const handleEditAY = (ay) => {
    setAyForm({ name: ay.name });
    setEditingAY(ay.id);
    setShowAYForm(true);
  };

  // ── Semester CRUD ────────────────────────────────────
  const handleSemSubmit = (e, ayId) => {
    e.preventDefault();
    const trimmedName = semForm.name.trim();
    if (!trimmedName) return;

    // Duplicate semester name check within the same AY
    const aySemesters = getSemesters(ayId);
    const isDuplicate = aySemesters.some(
      s => s.name.trim().toLowerCase() === trimmedName.toLowerCase() && s.id !== editingSem
    );
    if (isDuplicate) {
      addToast('A semester with this name already exists in this academic year.', 'error');
      return;
    }

    if (editingSem) {
      updateSemester(editingSem, { name: trimmedName, startDate: semForm.startDate, endDate: semForm.endDate });
      addToast('Semester updated.', 'success');
    } else {
      addSemester({ name: trimmedName, academicYearId: ayId, startDate: semForm.startDate, endDate: semForm.endDate });
      addToast('Semester created.', 'success');
    }
    setSemForm({ name: '', startDate: '', endDate: '' });
    setShowSemForm(null);
    setEditingSem(null);
  };

  const handleEditSem = (sem) => {
    setSemForm({ name: sem.name, startDate: sem.startDate || '', endDate: sem.endDate || '' });
    setEditingSem(sem.id);
    setShowSemForm(sem.academicYearId);
  };

  // ── Confirm actions ──────────────────────────────────
  const executeConfirm = () => {
    if (!confirmAction) return;
    const { type, id } = confirmAction;
    switch (type) {
      case 'deleteAY': deleteAcademicYear(id); addToast('Academic year deleted.', 'success'); break;
      case 'archiveAY': archiveAcademicYear(id); addToast('Academic year archived.', 'success'); break;
      case 'unarchiveAY': unarchiveAcademicYear(id); addToast('Academic year restored.', 'success'); break;
      case 'deleteSem': deleteSemester(id); addToast('Semester deleted.', 'success'); break;
      case 'archiveSem': archiveSemester(id); addToast('Semester archived.', 'success'); break;
      case 'unarchiveSem': unarchiveSemester(id); addToast('Semester restored.', 'success'); break;
    }
    setConfirmAction(null);
  };

  const confirmMessages = {
    deleteAY: 'This will permanently delete this academic year, all its semesters, sections, students, and grade data. This cannot be undone.',
    archiveAY: 'This will archive the academic year and all its semesters. Archived data is read-only but can be restored later.',
    unarchiveAY: 'This will restore the academic year and all its semesters back to active status.',
    deleteSem: 'This will permanently delete this semester and all its sections, students, and grade data. This cannot be undone.',
    archiveSem: 'This will archive this semester. Archived semesters are read-only but can be restored later.',
    unarchiveSem: 'This will restore this semester back to active status.',
  };

  const activeSemCount = getActiveSemesters().length;
  const activeCourseCount = getActiveCourses().length;
  const activeStudentCount = getActiveStudents().length;

  return (
    <div className="workspace-page space-y-6">
      <Reveal className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Academic Calendar</p>
          <h1 className="mt-2 text-[32px] font-bold tracking-[-0.032em] sm:text-[38px]" style={{ color: 'var(--ink)' }}>
            Academic Years
          </h1>
          <p className="mt-1.5 text-[15px]" style={{ color: 'var(--muted)' }}>
            Organize school terms, semester date ranges, and archive completed years cleanly.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center rounded-full p-1"
            style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
            role="group"
            aria-label="Academic year view"
          >
            <button
              type="button"
              onClick={() => changeViewMode('list')}
              className="flex h-8 w-8 items-center justify-center rounded-full transition cursor-pointer"
              style={viewMode === 'list' ? { backgroundColor: 'var(--ink)', color: 'var(--surface)' } : { color: 'var(--muted)' }}
              title="List view"
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => changeViewMode('grid')}
              className="flex h-8 w-8 items-center justify-center rounded-full transition cursor-pointer"
              style={viewMode === 'grid' ? { backgroundColor: 'var(--ink)', color: 'var(--surface)' } : { color: 'var(--muted)' }}
              title="Grid view"
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowArchived(!showArchived)}
            className="btn-secondary !rounded-full flex items-center gap-2 text-xs"
            style={showArchived ? { backgroundColor: 'var(--amber-tint)', color: 'var(--amber)' } : undefined}
          >
            {showArchived ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {showArchived ? 'Hide Archived' : 'Show Archived'}
            {archivedYears.length > 0 && <span className="font-mono">({archivedYears.length})</span>}
          </button>
          <button
            type="button"
            onClick={() => { setShowAYForm(true); setEditingAY(null); setAyForm({ name: '' }); }}
            className="btn-primary !rounded-full flex items-center gap-2 text-xs"
          >
            <Plus className="w-4 h-4" /> Add Academic Year
          </button>
        </div>
      </Reveal>

      {/* Summary KPI Strip */}
      <Reveal delay={40}>
        <div className="grid grid-cols-2 gap-2.5 rounded-[20px] p-2 sm:grid-cols-4" style={{ backgroundColor: 'var(--tint-soft)' }}>
          {[
            { label: 'Active Years', value: activeYears.length, accent: 'var(--brand)' },
            { label: 'Active Semesters', value: activeSemCount },
            { label: 'Active Courses', value: activeCourseCount },
            { label: 'Enrolled Learners', value: activeStudentCount },
          ].map((stat) => (
            <div key={stat.label} className="rounded-[16px] p-4" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
              <p className="eyebrow">{stat.label}</p>
              <p className="font-mono-num mt-2 text-[26px] font-bold leading-none" style={{ color: stat.accent || 'var(--ink)' }}>
                <CountUp value={stat.value} />
              </p>
            </div>
          ))}
        </div>
      </Reveal>

      {/* Academic Year Modal */}
      <Modal
        open={showAYForm}
        onClose={() => { setShowAYForm(false); setEditingAY(null); }}
        title={editingAY ? 'Edit Academic Year' : 'New Academic Year'}
        icon={Calendar}
        size="sm"
      >
        <form onSubmit={handleAYSubmit} className="space-y-4">
          <div>
            <label className="label">Academic Year Name *</label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g., 2025-2026"
              value={ayForm.name}
              onChange={e => setAyForm({ name: e.target.value })}
              required
              autoFocus
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => { setShowAYForm(false); setEditingAY(null); }} className="btn-secondary !rounded-full text-xs">Cancel</button>
            <button type="submit" className="btn-primary !rounded-full text-xs">{editingAY ? 'Save Changes' : 'Create Year'}</button>
          </div>
        </form>
      </Modal>

      {/* Semester Modal */}
      <Modal
        open={Boolean(showSemForm)}
        onClose={() => { setShowSemForm(null); setEditingSem(null); setSemForm({ name: '', startDate: '', endDate: '' }); }}
        title={editingSem ? 'Edit Semester' : 'Add Semester'}
        icon={BookOpen}
        size="md"
      >
        <form onSubmit={(e) => handleSemSubmit(e, showSemForm)} className="space-y-4">
          <div>
            <label className="label">Semester Name *</label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g., 1st Semester"
              value={semForm.name}
              onChange={e => setSemForm(f => ({ ...f, name: e.target.value }))}
              required
              autoFocus
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Start Date</label>
              <input
                type="date"
                className="input-field"
                value={semForm.startDate}
                onChange={e => setSemForm(f => ({ ...f, startDate: e.target.value }))}
              />
            </div>
            <div>
              <label className="label">End Date</label>
              <input
                type="date"
                className="input-field"
                value={semForm.endDate}
                onChange={e => setSemForm(f => ({ ...f, endDate: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => { setShowSemForm(null); setEditingSem(null); setSemForm({ name: '', startDate: '', endDate: '' }); }} className="btn-secondary !rounded-full text-xs">Cancel</button>
            <button type="submit" className="btn-primary !rounded-full text-xs">{editingSem ? 'Save Changes' : 'Add Semester'}</button>
          </div>
        </form>
      </Modal>

      {/* Confirm modal */}
      <ConfirmModal
        open={!!confirmAction}
        title={confirmAction?.type.includes('delete') ? 'Delete Permanently?' : confirmAction?.type.includes('unarchive') ? 'Restore Record?' : 'Archive Record?'}
        message={confirmAction ? confirmMessages[confirmAction.type] : ''}
        confirmLabel={confirmAction?.type.includes('delete') ? 'Delete' : confirmAction?.type.includes('unarchive') ? 'Restore' : 'Archive'}
        danger={confirmAction?.type.includes('delete')}
        onConfirm={executeConfirm}
        onCancel={() => setConfirmAction(null)}
      />

      {/* List */}
      {displayYears.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title={showArchived ? 'No academic years found' : 'No active academic years'}
          description="Create your first academic year to organize semesters, courses, and class schedules."
          ghostGrid
          action={
            <button
              type="button"
              onClick={() => { setShowAYForm(true); setEditingAY(null); setAyForm({ name: '' }); }}
              className="btn-primary !rounded-full text-xs"
            >
              <Plus className="h-4 w-4" />
              <span>Add Academic Year</span>
            </button>
          }
        />
      ) : (
        <div className={viewMode === 'grid' ? 'grid gap-4 lg:grid-cols-2' : 'space-y-4'}>
          {displayYears.map((ay, idx) => {
            const aysSemesters = getSemesters(ay.id);
            const isExpanded = expandedAY[ay.id];
            const isArchived = ay.status === 'archived';
            const totalCourses = aysSemesters.reduce((sum, s) => sum + getCourses(s.id).length, 0);
            const totalSections = aysSemesters.reduce((sum, s) => sum + getSections(s.id).length, 0);
            const totalStudents = aysSemesters.reduce((sum, s) => sum + getStudentCount(s.id), 0);

            return (
              <Reveal
                key={ay.id}
                delay={Math.min(idx * 40, 200)}
                className={`interactive-card p-5 sm:p-6 ${viewMode === 'grid' ? 'h-full' : ''}`}
                style={isArchived ? { opacity: 0.85, boxShadow: '0 0 0 1.5px var(--amber-tint), var(--shadow-card)' } : undefined}
              >
                {/* AY Header */}
                <div className="flex items-start justify-between gap-3">
                  <button type="button" onClick={() => toggleExpand(ay.id)} className="flex items-start gap-3 flex-1 text-left cursor-pointer group">
                    <span
                      className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] transition-colors"
                      style={isArchived
                        ? { backgroundColor: 'var(--amber-tint)', color: 'var(--amber)' }
                        : { backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
                    >
                      {isExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-[20px] font-bold tracking-[-0.02em]" style={{ color: 'var(--ink)' }}>
                          {ay.name}
                        </h2>
                        <span
                          className="px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full"
                          style={isArchived
                            ? { backgroundColor: 'var(--amber-tint)', color: 'var(--amber)' }
                            : { backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
                        >
                          {isArchived ? 'Archived' : 'Active'}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2 mt-2">
                        <span className="badge-mono text-[11px]">{aysSemesters.length} sem</span>
                        <span className="badge-mono text-[11px]">{totalCourses} course{totalCourses !== 1 ? 's' : ''}</span>
                        <span className="badge-mono text-[11px]">{totalSections} sec</span>
                        <span className="badge-mono text-[11px]">{totalStudents} learner{totalStudents !== 1 ? 's' : ''}</span>
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    {!isArchived && (
                      <>
                        <button type="button" onClick={() => handleEditAY(ay)} className="btn-icon-primary h-9 w-9" title="Edit Academic Year">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => setConfirmAction({ type: 'archiveAY', id: ay.id })} className="btn-icon-sm h-9 w-9 min-h-9 min-w-9" title="Archive Academic Year">
                          <Archive className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    {isArchived && (
                      <button type="button" onClick={() => setConfirmAction({ type: 'unarchiveAY', id: ay.id })} className="btn-icon-success h-9 w-9" title="Restore Academic Year">
                        <ArchiveRestore className="w-4 h-4" />
                      </button>
                    )}
                    <button type="button" onClick={() => setConfirmAction({ type: 'deleteAY', id: ay.id })} className="btn-icon-danger h-9 w-9" title="Delete Academic Year">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Expanded semesters */}
                {isExpanded && (
                  <div className="mt-5 space-y-3 pl-4 sm:pl-6" style={{ borderLeft: '2px solid var(--brand-tint)' }}>
                    {aysSemesters.map(sem => {
                      const semCourses = getCourses(sem.id);
                      const semStudents = getStudentCount(sem.id);
                      const semArchived = isArchived || sem.status === 'archived';

                      return (
                        <div
                          key={sem.id}
                          className="rounded-[16px] p-4"
                          style={{ backgroundColor: semArchived ? 'var(--amber-tint)' : 'var(--tint-soft)' }}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-[15px] font-bold" style={{ color: 'var(--ink)' }}>{sem.name}</h3>
                                {semArchived && (
                                  <span className="px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded-full" style={{ backgroundColor: 'var(--surface)', color: 'var(--amber)' }}>
                                    Archived
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap gap-3 text-xs mt-1.5" style={{ color: 'var(--muted)' }}>
                                <span className="flex items-center gap-1 font-mono"><BookOpen className="w-3.5 h-3.5" /> {semCourses.length} courses</span>
                                <span className="flex items-center gap-1 font-mono"><Users className="w-3.5 h-3.5" /> {semStudents} students</span>
                                {sem.startDate && sem.endDate && (
                                  <span className="flex items-center gap-1 font-mono">
                                    <Calendar className="w-3.5 h-3.5" />
                                    {new Date(sem.startDate + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} – {new Date(sem.endDate + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {!semArchived && !isArchived && (
                                <>
                                  <button type="button" onClick={() => handleEditSem(sem)} className="btn-icon-primary h-8 w-8" title="Edit Semester">
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button type="button" onClick={() => setConfirmAction({ type: 'archiveSem', id: sem.id })} className="btn-icon-sm h-8 w-8 min-h-8 min-w-8" title="Archive Semester">
                                    <Archive className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                              {semArchived && !isArchived && (
                                <button type="button" onClick={() => setConfirmAction({ type: 'unarchiveSem', id: sem.id })} className="btn-icon-success h-8 w-8" title="Restore Semester">
                                  <ArchiveRestore className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button type="button" onClick={() => setConfirmAction({ type: 'deleteSem', id: sem.id })} className="btn-icon-danger h-8 w-8" title="Delete Semester">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Courses list */}
                          {semCourses.length > 0 && (
                            <div className="mt-3 space-y-1.5">
                              {semCourses.map(c => {
                                const courseSections = data.sections.filter(s => s.courseId === c.id);
                                const courseStudents = courseSections.reduce((sum, s) => sum + data.students.filter(st => st.sectionId === s.id).length, 0);
                                return (
                                  <Link
                                    key={c.id}
                                    to={`/courses/${c.id}/sections`}
                                    className="flex items-center justify-between gap-2 text-xs rounded-[12px] px-3 py-2 transition group"
                                    style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
                                  >
                                    <span className="truncate" style={{ color: 'var(--ink)' }}>
                                      <span className="font-semibold">{c.name}</span>
                                      <span className="font-mono ml-2 opacity-70" style={{ color: 'var(--muted)' }}>
                                        {courseSections.length} sec · {courseStudents} learners
                                      </span>
                                    </span>
                                    <span className="shrink-0 font-semibold transition-transform group-hover:translate-x-0.5" style={{ color: 'var(--brand)' }}>
                                      Open →
                                    </span>
                                  </Link>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {!isArchived && (
                      <button
                        type="button"
                        onClick={() => { setShowSemForm(ay.id); setEditingSem(null); setSemForm({ name: '', startDate: '', endDate: '' }); }}
                        className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition cursor-pointer"
                        style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Semester
                      </button>
                    )}

                    {aysSemesters.length === 0 && isArchived && (
                      <p className="text-xs px-2 py-1" style={{ color: 'var(--muted)' }}>No semesters recorded in this archived year.</p>
                    )}
                  </div>
                )}
              </Reveal>
            );
          })}
        </div>
      )}
    </div>
  );
}

