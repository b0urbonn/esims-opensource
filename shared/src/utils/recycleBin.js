/**
 * 30-Day Recycle Bin storage utility for eSIMS.
 * Persists deleted records (with full cascade snapshots) per user for 30 days
 * and automatically purges expired items.
 */

export const TRASH_RETENTION_DAYS = 30;
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const MAX_TRASH_ITEMS = 120;

export const ENTITY_META = {
  academicYear: { label: 'Academic Year', group: 'academic' },
  semester: { label: 'Semester', group: 'academic' },
  course: { label: 'Course', group: 'academic' },
  section: { label: 'Section', group: 'academic' },
  student: { label: 'Student', group: 'student' },
  personalSchedule: { label: 'Schedule', group: 'schedule' },
  attendance: { label: 'Attendance', group: 'grading' },
  written: { label: 'Written Assessment', group: 'grading' },
  activity: { label: 'Performance Activity', group: 'grading' },
  majorExam: { label: 'Major Exam', group: 'grading' },
  customAssessment: { label: 'Custom Assessment', group: 'grading' },
};

function getStorageKey(userId) {
  return `sims_recycle_bin_${userId || 'local'}`;
}

export function pruneRecycleBin(items, now = Date.now()) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => {
      if (!item || typeof item !== 'object' || !item.id) return false;
      const deletedMs = new Date(item.deletedAt).getTime();
      const expiresMs = item.expiresAt
        ? new Date(item.expiresAt).getTime()
        : deletedMs + TRASH_RETENTION_MS;
      return Number.isFinite(expiresMs) && expiresMs > now;
    })
    .sort((a, b) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime())
    .slice(0, MAX_TRASH_ITEMS);
}

export function loadRecycleBin(userId) {
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const pruned = pruneRecycleBin(parsed);
    if (Array.isArray(parsed) && pruned.length !== parsed.length) {
      localStorage.setItem(getStorageKey(userId), JSON.stringify(pruned));
    }
    return pruned;
  } catch {
    return [];
  }
}

export function saveRecycleBin(userId, items) {
  const pruned = pruneRecycleBin(items);
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(pruned));
    return pruned;
  } catch {
    // If localStorage quota is tight, trim oldest items and retry
    try {
      const trimmed = pruned.slice(0, Math.max(10, Math.floor(pruned.length / 2)));
      localStorage.setItem(getStorageKey(userId), JSON.stringify(trimmed));
      return trimmed;
    } catch {
      return pruned;
    }
  }
}

export function createTrashEntry({ entityType, entityId, title, subtitle = '', snapshot }) {
  const now = Date.now();
  return {
    id: `trash_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    entityType,
    entityId,
    title: String(title || 'Untitled item'),
    subtitle: String(subtitle || ''),
    deletedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + TRASH_RETENTION_MS).toISOString(),
    snapshot,
  };
}

export function getDaysRemaining(item, now = Date.now()) {
  if (!item) return 0;
  const deletedMs = new Date(item.deletedAt).getTime();
  const expiresMs = item.expiresAt
    ? new Date(item.expiresAt).getTime()
    : deletedMs + TRASH_RETENTION_MS;
  const remainingMs = Math.max(0, expiresMs - now);
  return Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
}

export function formatDaysRemaining(days) {
  if (days <= 0) return 'Expires today';
  if (days === 1) return '1 day left';
  return `${days} days left`;
}
