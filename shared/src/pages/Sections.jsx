import { useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { Plus, Edit2, Trash2, Users, ChevronRight, ArrowLeft, ChevronDown, ChevronUp, Clock } from '../icons';
import { useToast } from '../components/Toast';
import ConfirmModal from '../components/ConfirmModal';
import Modal from '../components/Modal';
import SchedulePicker, { formatScheduleDisplay, getScheduleSlots, ScheduleReadonlyGrid } from '../components/SchedulePicker';
import { EmptyState, Reveal } from '../components/ui/DesignPrimitives';

export default function Sections() {
  const { courseId } = useParams();
  const { data, addSection, updateSection, deleteSection, isSectionArchived: checkArchived, isCourseArchived } = useData();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ name: '', room: '', schedule: '' });
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const { addToast } = useToast();

  const course = data.courses.find(c => c.id === courseId);
  // A section shares its course's archived state, so an archived course lists all of its sections view-only
  const sections = data.sections.filter(s => s.courseId === courseId);
  const archived = isCourseArchived(courseId);

  // Helper: get semester display name from the course
  const getSemesterLabel = () => {
    if (!course) return '';
    if (course.semester) return course.semester;
    const sem = (data.semesters || []).find(s => s.id === course.semesterId);
    if (!sem) return '';
    const ay = (data.academicYears || []).find(a => a.id === sem.academicYearId);
    return `${sem.name} ${ay ? '(' + ay.name + ')' : ''}`;
  };

  const semLabel = getSemesterLabel();
  const occupiedSchedule = useMemo(() => {
    const slots = new Set();
    const labels = {};
    if (!course) return { slots, labels };
    const courseSemesterId = course?.semesterId || course?.semester || '';
    const semesterSections = data.sections.filter(section => {
      if (section.id === editingId || checkArchived(section.id)) return false;
      const sectionCourse = data.courses.find(item => item.id === section.courseId);
      return courseSemesterId
        ? sectionCourse?.semesterId === courseSemesterId
        : section.courseId === courseId;
    });
    const requestedRoom = form.room.trim().toLowerCase();
    const entries = [
      ...semesterSections.map(section => ({ schedule: section.schedule, room: section.room, label: section.name })),
      ...(data.personalSchedules || [])
        .filter(schedule => courseSemesterId && schedule.semesterId === courseSemesterId)
        .map(schedule => ({ schedule: schedule.schedule, room: schedule.location, label: schedule.title })),
    ];
    const roomMatches = entries.filter(entry => {
      const entryRoom = String(entry.room || '').trim().toLowerCase();
      return !requestedRoom || !entryRoom || requestedRoom === entryRoom;
    });
    for (const entry of roomMatches) {
      for (const slot of getScheduleSlots(entry.schedule)) {
        slots.add(slot);
        labels[slot] = entry.label;
      }
    }
    return { slots, labels };
  }, [checkArchived, course, courseId, data.courses, data.personalSchedules, data.sections, editingId, form.room]);

  if (!course) {
    return (
      <div className="workspace-page">
        <EmptyState
          icon={Users}
          title="Course not found"
          description="This course may have been deleted or moved. Return to Courses to pick an active subject."
          action={
            <Link to="/courses" className="btn-primary !rounded-full inline-flex items-center gap-2 text-xs">
              <ArrowLeft className="w-4 h-4" /> Back to Courses
            </Link>
          }
        />
      </div>
    );
  }

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const conflict = [...getScheduleSlots(form.schedule)].some(slot => occupiedSchedule.slots.has(slot));
    if (conflict) {
      addToast('That time block is already occupied by another schedule.', 'warning');
      return;
    }
    if (editingId) {
      updateSection(editingId, form);
      addToast('Section updated.', 'success');
    } else {
      addSection({ ...form, courseId });
      addToast('Section created.', 'success');
    }
    resetForm();
  };

  const handleEdit = (section) => {
    setForm({ name: section.name, room: section.room || '', schedule: section.schedule || '' });
    setEditingId(section.id);
    setShowForm(true);
  };

  const handleDelete = (id) => {
    setConfirmDelete(id);
  };

  const confirmDeleteSection = () => {
    if (confirmDelete) {
      deleteSection(confirmDelete);
      addToast('Section deleted.', 'success');
    }
    setConfirmDelete(null);
  };

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm({ name: '', room: '', schedule: '' });
  };

  const openAddForm = () => {
    setForm({ name: '', room: '', schedule: '' });
    setEditingId(null);
    setShowForm(true);
  };

  const showScheduleConflict = () => {
    addToast('That time block is already occupied by another schedule.', 'warning');
  };

  return (
    <div className="workspace-page space-y-6">
      <Reveal>
        <Link to={archived ? '/academic-years' : '/courses'} className="inline-flex items-center gap-1.5 text-xs font-semibold mb-2.5 transition-colors" style={{ color: 'var(--muted)' }}>
          <ArrowLeft className="w-3.5 h-3.5" /> {archived ? 'Back to Academic Years' : 'Back to Courses'}
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow" style={{ color: 'var(--brand)' }}>Class Sections</p>
            <h1 className="mt-1.5 text-[30px] font-bold tracking-[-0.032em] sm:text-[36px]" style={{ color: 'var(--ink)' }}>{course.name}</h1>
            <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
              {archived ? 'Archived — view only' : 'Manage active sections, rooms, and schedules'}{semLabel ? ` · ${semLabel}` : ''}
            </p>
          </div>
          {archived ? (
            <span className="px-3 py-1 text-[11px] font-semibold rounded-full self-start sm:self-auto" style={{ backgroundColor: 'var(--amber-tint)', color: 'var(--amber)' }}>
              ARCHIVED — READ ONLY
            </span>
          ) : (
            <button onClick={openAddForm} className="btn-primary !rounded-full flex items-center gap-2 text-xs">
              <Plus className="w-4 h-4" /> Add Section
            </button>
          )}
        </div>
      </Reveal>

      {/* Add/Edit Section Modal */}
      <Modal
        open={showForm && !archived}
        onClose={resetForm}
        title={editingId ? 'Edit Section' : 'Add New Section'}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Section Name *</label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g., Section A, Block 1"
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              required
              autoFocus
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Room</label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g., Room 201"
              value={form.room}
              onChange={e => setForm(f => ({ ...f, room: e.target.value }))}
            />
            <p className="mt-1 text-xs text-slate-400">The same room cannot be used by overlapping schedules.</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Schedule</label>
            <SchedulePicker
              value={form.schedule}
              occupiedSlots={occupiedSchedule.slots}
              occupiedLabels={occupiedSchedule.labels}
              onConflict={showScheduleConflict}
              onChange={val => setForm(f => ({ ...f, schedule: val }))}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={resetForm} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">{editingId ? 'Update' : 'Create'} Section</button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={!!confirmDelete}
        title="Delete Section"
        message={`This will delete the section${(data.students.filter(s => s.sectionId === confirmDelete).length > 0) ? ` and ${data.students.filter(s => s.sectionId === confirmDelete).length} student(s) with all associated records` : ''}. This cannot be undone.`}
        confirmLabel="Delete"
        danger
        onConfirm={confirmDeleteSection}
        onCancel={() => setConfirmDelete(null)}
      />

      {/* Section List */}
      {sections.length === 0 ? (
        <EmptyState
          icon={Users}
          title={archived ? 'No sections were created' : 'No sections yet'}
          description={archived ? 'This archived course has no sections.' : 'Create your first section with room and weekly time blocks to start enrolling learners.'}
          action={!archived &&
            <button onClick={openAddForm} className="btn-primary !rounded-full inline-flex items-center gap-2 text-xs">
              <Plus className="w-4 h-4" /> Add Section
            </button>
          }
        />
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2">
          {sections.map((section, idx) => {
            const studentCount = data.students.filter(s => s.sectionId === section.id).length;
            const schedText = formatScheduleDisplay(section.schedule);
            const isExpanded = expandedId === section.id;
            return (
              <Reveal
                key={section.id}
                delay={Math.min(idx * 40, 240)}
                className="rounded-[20px] p-5 transition-all"
                style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-[17px] font-bold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>{section.name}</h3>
                      {section.room && (
                        <span className="badge-mono text-[10px]">{section.room}</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-3 mt-2 text-xs" style={{ color: 'var(--muted)' }}>
                      {schedText && (
                        <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {schedText}</span>
                      )}
                      <span className="flex items-center gap-1 font-mono font-semibold" style={{ color: 'var(--ink)' }}>
                        <Users className="w-3.5 h-3.5" style={{ color: 'var(--brand)' }} /> {studentCount} student{studentCount !== 1 ? 's' : ''}
                      </span>
                    </div>
                  </div>
                  {!archived && <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => handleEdit(section)} className="btn-icon-primary h-8 w-8" title="Edit section">
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => handleDelete(section.id)} className="btn-icon-danger h-8 w-8" title="Delete section">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>}
                </div>

                {/* Expandable schedule grid */}
                {schedText && (
                  <div className="mt-3 pt-2.5" style={{ borderTop: '1px solid var(--line)' }}>
                    <button
                      onClick={() => setExpandedId(prev => prev === section.id ? null : section.id)}
                      className="flex items-center gap-1 text-xs font-semibold cursor-pointer"
                      style={{ color: 'var(--brand)' }}
                    >
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      {isExpanded ? 'Hide Schedule' : 'View Schedule'}
                    </button>
                    {isExpanded && (
                      <div className="mt-2">
                        <ScheduleReadonlyGrid schedule={section.schedule} />
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-4 pt-3 flex items-center gap-4" style={{ borderTop: '1px solid var(--line)' }}>
                  <Link
                    to={`/sections/${section.id}/students`}
                    className="inline-flex items-center gap-1 text-xs font-semibold transition"
                    style={{ color: 'var(--ink)' }}
                  >
                    {archived ? 'View Roster' : 'Manage Roster'} <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    to={`/grading/${section.id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold transition"
                    style={{ color: 'var(--brand)' }}
                  >
                    {archived ? 'View Grades' : 'Open Grading'} <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </Reveal>
            );
          })}
        </div>
      )}
    </div>
  );
}

