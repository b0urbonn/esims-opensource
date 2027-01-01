const ACCESS_LOG_KEY = 'sims_access_history';
const MAX_ACCESS_ENTRIES = 20;

export function loadAccessLog() {
  try {
    const parsed = JSON.parse(localStorage.getItem(ACCESS_LOG_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.slice(0, MAX_ACCESS_ENTRIES) : [];
  } catch {
    return [];
  }
}

export function recordAccessEvent({ account, action = 'SIGN_IN' }) {
  const current = loadAccessLog();
  const now = Date.now();
  const recentDuplicate = current[0]
    && current[0].account === account
    && current[0].action === action
    && now - new Date(current[0].timestamp).getTime() < 30000;

  if (recentDuplicate) return current;

  const next = [{
    id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    account,
    action,
    device: navigator.userAgent,
    timestamp: new Date(now).toISOString(),
  }, ...current].slice(0, MAX_ACCESS_ENTRIES);

  localStorage.setItem(ACCESS_LOG_KEY, JSON.stringify(next));
  return next;
}