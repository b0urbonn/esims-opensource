/**
 * Activity Log — persistent local & cloud history of recent actions in SIMS.
 */

const STORAGE_KEY = 'sims_activity_log';
const MAX_ENTRIES = 20;
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

export function loadLocalActivityLog() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? pruneActivityLog(parsed) : [];
  } catch {
    return [];
  }
}

export function saveLocalActivityLog(entries) {
  try {
    const pruned = pruneActivityLog(entries);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pruned));
    return pruned;
  } catch {
    return entries;
  }
}

export function clearLocalActivityLog() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function pruneActivityLog(entries, now = Date.now()) {
  if (!Array.isArray(entries)) return [];
  return entries
    .filter((entry) => {
      if (!entry || typeof entry !== 'object') return false;
      const timestamp = new Date(entry.timestamp).getTime();
      return Number.isFinite(timestamp) && now - timestamp <= MAX_AGE_MS;
    })
    .sort((first, second) => new Date(second.timestamp) - new Date(first.timestamp))
    .slice(0, MAX_ENTRIES);
}

export function getActivityLogExpiryDate(now = Date.now()) {
  return new Date(now - MAX_AGE_MS).toISOString();
}

/**
 * Creates a new log entry and prepends it to the activityLog array in data.
 * Saves to localStorage immediately so actions persist across page reloads.
 * Returns the updated data object (for use inside setData).
 */
export function appendLogEntry(data, action, detail = '') {
  const currentLog = (Array.isArray(data?.activityLog) && data.activityLog.length > 0)
    ? data.activityLog
    : loadLocalActivityLog();
  const log = pruneActivityLog(currentLog);

  const newEntry = {
    id: Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
    action: String(action || 'Action'),
    detail: String(detail || ''),
    timestamp: new Date().toISOString(),
  };

  log.unshift(newEntry);
  const updated = pruneActivityLog(log);
  saveLocalActivityLog(updated);

  return { ...(data || {}), activityLog: updated };
}

export function getActivityLog(data) {
  const fromData = pruneActivityLog(data?.activityLog);
  if (fromData.length > 0) return fromData;
  return loadLocalActivityLog();
}
