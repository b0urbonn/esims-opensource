import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { getActivityLog } from '../utils/activityLog';
import { loadAccessLog } from '../utils/accessLog';
import ConfirmModal from '../components/ConfirmModal';
import { EmptyState, Reveal } from '../components/ui/DesignPrimitives';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  CalendarCheck,
  History,
  Laptop2,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserRound,
} from '../icons';

const eventIcon = (action) => {
  const lower = String(action || '').toLowerCase();
  if (lower.includes('attendance')) return CalendarCheck;
  if (lower.includes('grade') || lower.includes('score')) return CheckCircle2;
  if (lower.includes('delete') || lower.includes('remove') || lower.includes('clear')) return Trash2;
  if (lower.includes('login') || lower.includes('sign') || lower.includes('connect')) return ShieldCheck;
  if (lower.includes('import') || lower.includes('restore') || lower.includes('export')) return RefreshCw;
  return History;
};

const eventColor = (action) => {
  const lower = String(action || '').toLowerCase();
  if (lower.includes('attendance')) return 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400';
  if (lower.includes('grade') || lower.includes('score')) return 'bg-teal-50 text-teal-600 dark:bg-teal-950/40 dark:text-teal-400';
  if (lower.includes('delete') || lower.includes('remove') || lower.includes('clear')) return 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400';
  if (lower.includes('create') || lower.includes('add')) return 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400';
  return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
};

function formatTimestamp(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (isNaN(date.getTime())) return '—';
  const diff = Date.now() - date.getTime();
  if (diff < 60000) return 'Just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function deviceLabel(userAgent = '') {
  if (userAgent.includes('Windows')) return 'Windows PC';
  if (userAgent.includes('Mac')) return 'Mac';
  if (userAgent.includes('Android')) return 'Android';
  if (userAgent.includes('iPhone')) return 'iPhone';
  return 'Other device';
}

export default function ActivityLog() {
  const { data, clearLog } = useData();
  const [searchParams, setSearchParams] = useSearchParams();

  // Read initial tab from URL query param if present (?tab=local or ?tab=actions)
  const tabParam = searchParams.get('tab');
  const initialTab = tabParam === 'local' || tabParam === 'actions' || tabParam === 'recent' ? 'local' : 'access';

  const [activeTab, setActiveTab] = useState(initialTab);
  const [filter, setFilter] = useState('');
  const [accessLogs, setAccessLogs] = useState(() => loadAccessLog().slice(0, 50));
  const [refreshing, setRefreshing] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showAllActions, setShowAllActions] = useState(false);

  // Keep full log before filtering so older matching actions are never hidden by an early slice
  const allLocalLog = useMemo(() => getActivityLog(data), [data]);

  const fetchAccessLogs = () => {
    setRefreshing(true);
    setAccessLogs(loadAccessLog().slice(0, 50));
    setTimeout(() => setRefreshing(false), 300);
  };

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    setSearchParams(tabId === 'local' ? { tab: 'actions' } : {});
    if (tabId === 'access') fetchAccessLogs();
  };

  const filteredLocalAll = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return allLocalLog;
    return allLocalLog.filter((entry) =>
      `${entry?.action || ''} ${entry?.detail || ''}`.toLowerCase().includes(q)
    );
  }, [allLocalLog, filter]);

  const filteredLocal = showAllActions ? filteredLocalAll : filteredLocalAll.slice(0, 50);

  return (
    <div className="workspace-page space-y-6">
      <ConfirmModal
        open={showClearConfirm}
        title="Clear recent actions?"
        message="This will permanently clear your recorded workspace action history. Access logs are not affected."
        confirmLabel="Clear history"
        danger
        onConfirm={() => {
          clearLog();
          setShowClearConfirm(false);
        }}
        onCancel={() => setShowClearConfirm(false)}
      />

      <Reveal className="flex flex-col gap-4 pb-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Audit &amp; Security</p>
          <h1 className="mt-2 text-[32px] font-bold tracking-[-0.032em] sm:text-[38px]" style={{ color: 'var(--ink)' }}>
            Activity Log
          </h1>
          <p className="mt-1.5 text-[15px]" style={{ color: 'var(--muted)' }}>
            Review account sign-in activity and recent actions across your workspace.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {activeTab === 'access' && (
            <button
              type="button"
              onClick={fetchAccessLogs}
              disabled={refreshing}
              className="btn-secondary !rounded-full inline-flex items-center gap-2 text-xs self-start sm:self-auto"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
            </button>
          )}
          {activeTab === 'local' && allLocalLog.length > 0 && (
            <button
              type="button"
              onClick={() => setShowClearConfirm(true)}
              className="btn-secondary !rounded-full inline-flex items-center gap-2 text-xs"
              style={{ color: 'var(--danger)' }}
              title="Clear all recent actions"
            >
              <Trash2 className="h-4 w-4" /> Clear History
            </button>
          )}
        </div>
      </Reveal>

      <div
        className="inline-flex rounded-full p-1"
        style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
        role="tablist"
        aria-label="Activity views"
      >
        {[
          ['access', 'Access log'],
          ['local', 'Recent actions'],
        ].map(([id, label]) => {
          const isSelected = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => handleTabChange(id)}
              className="rounded-full px-4 py-2 text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5"
              style={isSelected
                ? { backgroundColor: 'var(--ink)', color: 'var(--surface)' }
                : { color: 'var(--muted)' }}
            >
              {label}
              {id === 'local' && allLocalLog.length > 0 && (
                <span
                  className="px-1.5 py-0.5 font-mono text-[10px] rounded-full"
                  style={isSelected
                    ? { backgroundColor: 'rgba(255,255,255,0.2)', color: 'var(--surface)' }
                    : { backgroundColor: 'var(--tint-soft)', color: 'var(--ink)' }}
                >
                  {allLocalLog.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === 'access' && (
        <Reveal
          delay={40}
          className="rounded-[20px] overflow-hidden"
          style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-start gap-3 p-4" style={{ backgroundColor: 'var(--amber-tint)', borderBottom: '1px solid var(--line)' }}>
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--amber)' }} />
            <p className="text-xs sm:text-sm leading-6" style={{ color: 'var(--amber)' }}>
              A new sign-in can invalidate sessions on other devices. Use this log to verify account activity.
            </p>
          </div>
          {accessLogs.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={ShieldCheck}
                title="No access events yet"
                description="Sign-in events for your account will appear here automatically."
              />
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
              {accessLogs.map((log) => (
                <div key={log.id} className="grid gap-4 px-5 py-4 transition md:grid-cols-[1.4fr_1fr_auto] md:items-center" style={{ borderColor: 'var(--line)' }}>
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px]"
                      style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
                    >
                      <UserRound className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold" style={{ color: 'var(--ink)' }}>{log.account || 'Current account'}</p>
                      <p className="mt-0.5 text-xs capitalize" style={{ color: 'var(--muted)' }}>{(log.action || 'access').replaceAll('_', ' ')}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs sm:text-sm" style={{ color: 'var(--muted)' }}>
                    <Laptop2 className="h-4 w-4" />
                    <span>{deviceLabel(log.device)}</span>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-xs md:justify-end" style={{ color: 'var(--muted)' }}>
                    <Clock3 className="h-3.5 w-3.5" />
                    {formatTimestamp(log.timestamp)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Reveal>
      )}

      {activeTab === 'local' && (
        <Reveal
          delay={40}
          className="rounded-[20px] overflow-hidden"
          style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between" style={{ borderBottom: '1px solid var(--line)' }}>
            <div className="relative max-w-md flex-1">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
              <input
                type="search"
                className="input-field !rounded-full pl-10"
                placeholder="Search across all recorded actions..."
                aria-label="Search recent actions"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              />
            </div>
            <div className="text-xs font-mono" style={{ color: 'var(--muted)' }}>
              Showing <strong style={{ color: 'var(--ink)' }}>{filteredLocal.length}</strong> of <strong style={{ color: 'var(--ink)' }}>{filteredLocalAll.length}</strong> matching
              {filter.trim() && ` (${allLocalLog.length} total)`}
            </div>
          </div>

          {filteredLocal.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={History}
                title={filter.trim() ? 'No matching actions' : 'No recent actions yet'}
                description={filter.trim() ? 'Try clearing or broadening your search term.' : 'Actions like adding courses, grading, and recording attendance will appear here automatically.'}
                action={filter.trim() ? (
                  <button type="button" onClick={() => setFilter('')} className="btn-secondary !rounded-full text-xs">
                    Reset search
                  </button>
                ) : null}
              />
            </div>
          ) : (
            <>
              <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                {filteredLocal.map((entry, idx) => {
                  const Icon = eventIcon(entry?.action);
                  const colorClass = eventColor(entry?.action);
                  const detail = entry?.detail ? String(entry.detail) : '';
                  return (
                    <div key={entry?.id || `${entry?.timestamp || 'entry'}-${idx}`} className="flex items-start gap-3.5 px-5 py-4 transition" style={{ borderColor: 'var(--line)' }}>
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] ${colorClass}`}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>{entry?.action || 'Action'}</p>
                        {detail && (
                          <p className="mt-0.5 line-clamp-2 text-xs" style={{ color: 'var(--muted)' }} title={detail}>
                            {detail}
                          </p>
                        )}
                      </div>
                      <span className="whitespace-nowrap pt-0.5 font-mono text-xs flex items-center gap-1" style={{ color: 'var(--muted)' }}>
                        <Clock3 className="h-3 w-3" />
                        {formatTimestamp(entry?.timestamp)}
                      </span>
                    </div>
                  );
                })}
              </div>
              {filteredLocalAll.length > 50 && (
                <div className="p-3 text-center" style={{ borderTop: '1px solid var(--line)' }}>
                  <button
                    type="button"
                    onClick={() => setShowAllActions((v) => !v)}
                    className="btn-secondary !rounded-full text-xs"
                  >
                    {showAllActions ? 'Show latest 50' : `Show all ${filteredLocalAll.length} actions`}
                  </button>
                </div>
              )}
            </>
          )}
        </Reveal>
      )}
    </div>
  );
}
