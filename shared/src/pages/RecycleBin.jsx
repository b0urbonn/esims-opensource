import { useMemo, useState } from 'react';
import { useData } from '../context/DataContext';
import ConfirmModal from '../components/ConfirmModal';
import { EmptyState } from '../components/ui/DesignPrimitives';
import {
  ENTITY_META,
  TRASH_RETENTION_DAYS,
  formatDaysRemaining,
  getDaysRemaining,
} from '../utils/recycleBin';
import {
  ArchiveRestore,
  BookOpen,
  Calendar,
  CalendarClock,
  ClipboardList,
  Clock,
  Search,
  Trash2,
  Users,
  X,
} from '../icons';

const TYPE_ICONS = {
  academicYear: Calendar,
  semester: Calendar,
  course: BookOpen,
  section: ClipboardList,
  student: Users,
  personalSchedule: CalendarClock,
  attendance: CalendarClock,
  written: ClipboardList,
  activity: ClipboardList,
  majorExam: ClipboardList,
  customAssessment: ClipboardList,
};

function formatDeletedAt(iso) {
  if (!iso) return 'Just now';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Recently';
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function RecycleBin() {
  const {
    recycleBin,
    restoreTrashItem,
    restoreAllTrash,
    permanentlyDeleteTrashItem,
    emptyTrash,
  } = useData();

  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [restoringId, setRestoringId] = useState(null);
  const [restoringAll, setRestoringAll] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState(null); // { type: 'single', item } | { type: 'empty' }

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (recycleBin || []).filter((item) => {
      const meta = ENTITY_META[item.entityType] || { label: 'Item', group: 'other' };
      if (groupFilter !== 'all' && meta.group !== groupFilter) return false;
      if (q) {
        const hay = `${item.title || ''} ${item.subtitle || ''} ${meta.label}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [recycleBin, search, groupFilter]);

  const handleRestore = async (id) => {
    setRestoringId(id);
    try {
      await restoreTrashItem(id);
    } finally {
      setRestoringId(null);
    }
  };

  const handleRestoreAll = async () => {
    setRestoringAll(true);
    try {
      await restoreAllTrash();
    } finally {
      setRestoringAll(false);
    }
  };

  const handleConfirmDelete = () => {
    if (!confirmTarget) return;
    if (confirmTarget.type === 'empty') {
      emptyTrash();
    } else if (confirmTarget.item) {
      permanentlyDeleteTrashItem(confirmTarget.item.id);
    }
    setConfirmTarget(null);
  };

  return (
    <div className="workspace-page space-y-5 pb-10 animate-fade-in">
      {/* Compact Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Recovery · {TRASH_RETENTION_DAYS}-Day Retention</p>
          <h1 className="mt-1.5 text-[28px] font-bold tracking-[-0.03em] sm:text-[34px]" style={{ color: 'var(--ink)' }}>
            Recycle Bin
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
            Deleted items stay recoverable for {TRASH_RETENTION_DAYS} days before automatic removal.
          </p>
        </div>

        {recycleBin.length > 0 && (
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={handleRestoreAll}
              disabled={restoringAll}
              className="btn-secondary h-8 px-3 text-xs cursor-pointer"
            >
              <ArchiveRestore className="h-3.5 w-3.5" />
              <span>{restoringAll ? 'Restoring...' : `Restore All (${recycleBin.length})`}</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmTarget({ type: 'empty' })}
              className="btn-danger h-8 px-3 text-xs cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Empty Bin</span>
            </button>
          </div>
        )}
      </div>

      {/* Compact Filter Bar */}
      {recycleBin.length > 0 && (
        <section
          className="rounded-[16px] p-3"
          style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-center">
            <label className="relative block sm:col-span-6">
              <span className="sr-only">Search deleted items</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search deleted students, courses, assessments..."
                className="input-field h-9 pl-8 pr-8 text-xs"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                  style={{ color: 'var(--muted)' }}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </label>

            <select
              aria-label="Filter by category"
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="select-field h-9 text-xs font-medium sm:col-span-3"
            >
              <option value="all">All Categories</option>
              <option value="academic">Academic &amp; Classes</option>
              <option value="student">Students</option>
              <option value="grading">Grading &amp; Attendance</option>
              <option value="schedule">Schedules</option>
            </select>

            <div className="flex items-center justify-end gap-1.5 px-1 text-xs sm:col-span-3" style={{ color: 'var(--muted)' }}>
              <Clock className="h-3.5 w-3.5" />
              <span className="font-mono">
                {filteredItems.length} of {recycleBin.length} item{recycleBin.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Trashed Items List */}
      {recycleBin.length === 0 ? (
        <div className="workspace-panel">
          <EmptyState
            icon={Trash2}
            title="Recycle Bin is empty"
            description={`Anything you delete from courses, sections, students, schedules, or grading will appear here for ${TRASH_RETENTION_DAYS} days so you can restore it anytime.`}
            ghostGrid
          />
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="workspace-panel">
          <EmptyState
            icon={Search}
            title="No matching deleted items"
            description="Try a different search keyword or category filter."
            action={
              <button
                type="button"
                onClick={() => { setSearch(''); setGroupFilter('all'); }}
                className="btn-secondary h-8 px-3 text-xs cursor-pointer"
              >
                Reset Filters
              </button>
            }
          />
        </div>
      ) : (
        <section
          className="overflow-hidden rounded-[18px]"
          style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
            {filteredItems.map((item) => {
              const meta = ENTITY_META[item.entityType] || { label: 'Record' };
              const ItemIcon = TYPE_ICONS[item.entityType] || Trash2;
              const daysLeft = getDaysRemaining(item);
              const expiryStyle =
                daysLeft <= 2
                  ? { backgroundColor: 'var(--danger-tint)', color: 'var(--danger)' }
                  : daysLeft <= 7
                    ? { backgroundColor: 'var(--amber-tint)', color: 'var(--amber)' }
                    : { backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' };

              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--tint-soft)] sm:flex-row sm:items-center sm:justify-between"
                  style={{ borderColor: 'var(--line)' }}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span
                      className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]"
                      style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}
                    >
                      <ItemIcon className="h-4 w-4" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                          {item.title}
                        </p>
                        <span
                          className="rounded-md px-2 py-0.5 text-[10px] font-semibold"
                          style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
                        >
                          {meta.label}
                        </span>
                      </div>

                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs" style={{ color: 'var(--muted)' }}>
                        {item.subtitle && <span className="truncate">{item.subtitle}</span>}
                        <span>· Deleted {formatDeletedAt(item.deletedAt)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                    <span
                      className="rounded-md px-2 py-1 font-mono text-[11px] font-semibold"
                      style={expiryStyle}
                      title={`Auto-deletes on ${new Date(item.expiresAt).toLocaleDateString()}`}
                    >
                      {formatDaysRemaining(daysLeft)}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleRestore(item.id)}
                      disabled={restoringId === item.id || restoringAll}
                      className="btn-primary h-8 px-3 text-xs cursor-pointer"
                    >
                      <ArchiveRestore className="h-3.5 w-3.5" />
                      <span>{restoringId === item.id ? 'Restoring...' : 'Restore'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmTarget({ type: 'single', item })}
                      className="btn-icon-danger h-8 w-8 cursor-pointer"
                      title="Delete permanently"
                      aria-label={`Permanently delete ${item.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <ConfirmModal
        open={Boolean(confirmTarget)}
        danger
        title={confirmTarget?.type === 'empty' ? 'Empty Recycle Bin?' : 'Delete permanently?'}
        message={
          confirmTarget?.type === 'empty'
            ? `This permanently deletes all ${recycleBin.length} item${recycleBin.length === 1 ? '' : 's'} in your Recycle Bin. This cannot be undone.`
            : `"${confirmTarget?.item?.title || 'This item'}" will be permanently removed and cannot be restored.`
        }
        confirmLabel={confirmTarget?.type === 'empty' ? 'Empty Bin' : 'Delete Forever'}
        cancelLabel="Cancel"
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
