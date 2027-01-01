import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  FolderOpen,
  History,
  Laptop2,
  Save,
  Upload,
} from '../icons';
import { useData } from '../context/DataContext';
import { exportData, importData } from '../utils/storage';
import {
  createLocalBackup,
  getDesktopAppInfo,
  isDesktopApp,
  listLocalBackups,
  restoreLocalBackup,
  revealBackupsFolder,
  revealDataFolder,
} from '../utils/desktopStorage';
import { useToast } from '../components/Toast';
import ConfirmModal from '../components/ConfirmModal';
import { CountUp, Reveal } from '../components/ui/DesignPrimitives';
import { computerName, isWindows } from '../utils/platform';

function formatBytes(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ImportExport() {
  const {
    data,
    replaceAllData,
    getActiveCourses,
    getActiveSections,
    getActiveStudents,
    lastSyncTime,
  } = useData();
  const { addToast } = useToast();

  const fileRef = useRef(null);
  const desktopMode = isDesktopApp();

  const [pendingImport, setPendingImport] = useState(null);
  const [pendingSnapshotRestore, setPendingSnapshotRestore] = useState(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  // Desktop storage & snapshots state
  const [appInfo, setAppInfo] = useState(null);
  const [snapshots, setSnapshots] = useState([]);
  const [savingSnapshot, setSavingSnapshot] = useState(false);

  const loadDesktopMeta = useCallback(async () => {
    const info = await getDesktopAppInfo();
    setAppInfo(info);
    if (info.isElectron) {
      const list = await listLocalBackups();
      setSnapshots(list || []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const info = await getDesktopAppInfo();
        if (!active) return;
        setAppInfo(info);
        if (info.isElectron) {
          const list = await listLocalBackups();
          if (active) setSnapshots(list || []);
        }
      } catch {
        // Ignore in web preview mode
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSaveSnapshot = async () => {
    setSavingSnapshot(true);
    try {
      const result = await createLocalBackup(data, 'manual');
      if (result?.ok) {
        addToast(`Saved ${computerName} snapshot: ${result.filename}`, 'success');
        await loadDesktopMeta();
      } else {
        addToast(result?.error || 'Could not create snapshot.', 'error');
      }
    } catch (error) {
      addToast(error.message || 'Could not create snapshot.', 'error');
    } finally {
      setSavingSnapshot(false);
    }
  };

  const confirmSnapshotRestore = async () => {
    if (!pendingSnapshotRestore) return;
    try {
      const res = await restoreLocalBackup(pendingSnapshotRestore.filename);
      if (res?.ok && res.data) {
        await replaceAllData(res.data);
        addToast(`Restored snapshot ${pendingSnapshotRestore.filename}.`, 'success');
      }
    } catch (error) {
      addToast(`Restore failed: ${error.message}`, 'error');
    } finally {
      setPendingSnapshotRestore(null);
    }
  };

  const handleExport = () => {
    exportData(data);
    addToast('eSIMS data exported to a JSON file.', 'success');
  };

  const handleImport = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      setPendingImport(await importData(file));
    } catch (error) {
      addToast(error.message, 'error');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const confirmImport = async () => {
    if (!pendingImport) return;
    try {
      await replaceAllData(pendingImport);
      addToast(`Imported ${pendingImport.courses?.length || 0} courses and ${pendingImport.students?.length || 0} students.`, 'success');
    } catch (error) {
      addToast(`Import failed: ${error.message}`, 'error');
    } finally {
      setPendingImport(null);
    }
  };

  const confirmClear = async () => {
    try {
      await replaceAllData({
        academicYears: [],
        semesters: [],
        courses: [],
        sections: [],
        personalSchedules: [],
        students: [],
        attendanceRecords: [],
        writtenAssessments: [],
        performanceActivities: [],
        majorExams: [],
        customAssessments: [],
        activityLog: [],
      });
      addToast('All workspace data cleared.', 'success');
    } catch (error) {
      addToast(`Clear failed: ${error.message}`, 'error');
    } finally {
      setShowClearConfirm(false);
    }
  };

  const activeCoursesCount = getActiveCourses().length;
  const activeSectionsCount = getActiveSections().length;
  const activeStudentsCount = getActiveStudents().length;

  const counts = [
    { label: 'Courses', total: data.courses.length, sub: `${activeCoursesCount} active` },
    { label: 'Sections', total: data.sections.length, sub: `${activeSectionsCount} active` },
    { label: 'Students', total: data.students.length, sub: `${activeStudentsCount} active` },
    {
      label: 'Attendance Logs',
      total: data.attendanceRecords.length,
      sub: `${(data.writtenAssessments?.length || 0) + (data.performanceActivities?.length || 0) + (data.majorExams?.length || 0) + (data.customAssessments?.length || 0)} assessments`,
    },
  ];

  return (
    <div className="workspace-page space-y-6">
      <Reveal className="flex flex-col gap-4 pb-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow" style={{ color: 'var(--brand)' }}>Offline-First Storage &amp; Backups</p>
          <h1 className="mt-2 text-[32px] font-bold tracking-[-0.032em] sm:text-[38px]" style={{ color: 'var(--ink)' }}>
            Import, Export &amp; Backups
          </h1>
          <p className="mt-1.5 max-w-2xl text-[15px]" style={{ color: 'var(--muted)' }}>
            100% local-first and offline on this {computerName}. Every change saves atomically to disk with daily automatic snapshots and portable JSON backups.
          </p>
        </div>
        <span
          className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold self-start sm:self-auto"
          style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}
        >
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--brand)' }} />
          100% Offline · Saved on {computerName}
        </span>
      </Reveal>

      <Reveal delay={40} className="rounded-[20px] p-5 sm:p-6" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="eyebrow">Workspace Snapshot</p>
            <h2 className="mt-1 text-[17px] font-bold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>Records Included in Backup</h2>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-[14px]" style={{ backgroundColor: 'var(--tint-soft)', color: 'var(--muted)' }}>
            <Database className="h-5 w-5" />
          </span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {counts.map((item) => (
            <div key={item.label} className="rounded-[16px] p-4" style={{ backgroundColor: 'var(--tint-soft)' }}>
              <p className="text-[26px] font-bold tracking-[-0.03em] font-mono leading-none" style={{ color: 'var(--ink)' }}>
                <CountUp value={item.total} />
              </p>
              <p className="mt-2 text-xs font-semibold" style={{ color: 'var(--ink)' }}>{item.label}</p>
              <p className="mt-0.5 text-[11px] font-mono" style={{ color: 'var(--muted)' }}>{item.sub}</p>
            </div>
          ))}
        </div>
      </Reveal>

      {/* Local Mac Storage + Portable JSON Backup */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Local Mac Storage & Auto-Snapshots */}
        <Reveal delay={60} className="rounded-[20px] p-5 sm:p-6 flex flex-col justify-between" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
          <div>
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]" style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}>
                <Laptop2 className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-[17px] font-bold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>{isWindows ? 'Windows' : 'macOS'} Local Storage</h2>
                  <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold" style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}>
                    <CheckCircle2 className="h-3 w-3" /> Auto-Saved
                  </span>
                </div>
                <p className="mt-1 text-xs leading-5" style={{ color: 'var(--muted)' }}>
                  Every edit is atomically saved to disk with automatic daily snapshots. Zero internet and zero cloud accounts required.
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-[14px] p-3.5" style={{ backgroundColor: 'var(--tint-soft)' }}>
              <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>Data Location</p>
              <p className="mt-1 break-all font-mono text-[11px]" style={{ color: 'var(--ink)' }}>
                {appInfo?.dataDir || (isWindows ? '%APPDATA%\\eSIMS\\eSIMS-Data' : '~/Library/Application Support/eSIMS/eSIMS-Data')}
              </p>
              {lastSyncTime && (
                <p className="mt-1.5 text-[11px]" style={{ color: 'var(--muted)' }}>
                  Last saved: {lastSyncTime.toLocaleTimeString()}
                </p>
              )}
            </div>

            {desktopMode && (
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSaveSnapshot}
                  disabled={savingSnapshot}
                  className="btn-primary !rounded-full inline-flex items-center gap-2 text-xs"
                >
                  <Save className="h-4 w-4" />
                  {savingSnapshot ? 'Saving...' : 'Save Snapshot Now'}
                </button>
                <button
                  type="button"
                  onClick={() => revealDataFolder()}
                  className="btn-secondary !rounded-full inline-flex items-center gap-2 text-xs"
                >
                  <FolderOpen className="h-4 w-4" /> {isWindows ? 'Open folder' : 'Open in Finder'}
                </button>
              </div>
            )}

            {desktopMode && snapshots.length > 0 && (
              <div className="mt-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--ink)' }}>
                    <History className="h-3.5 w-3.5" style={{ color: 'var(--muted)' }} />
                    Local Snapshots ({snapshots.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => revealBackupsFolder()}
                    className="text-[11px] font-semibold hover:underline"
                    style={{ color: 'var(--brand)' }}
                  >
                    View folder
                  </button>
                </div>
                <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                  {snapshots.slice(0, 8).map((snap) => (
                    <div
                      key={snap.filename}
                      className="flex items-center justify-between gap-2 rounded-[12px] px-3 py-2 text-xs"
                      style={{ backgroundColor: 'var(--tint-soft)' }}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-mono text-[11px] font-semibold" style={{ color: 'var(--ink)' }}>
                          {snap.filename}
                        </p>
                        <p className="text-[10px]" style={{ color: 'var(--muted)' }}>
                          {new Date(snap.modifiedAt).toLocaleString()} · {formatBytes(snap.sizeBytes)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingSnapshotRestore(snap)}
                        className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors hover:bg-[var(--brand-tint)]"
                        style={{ color: 'var(--brand-ink)' }}
                      >
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Reveal>

        {/* JSON Portable Backup */}
        <Reveal delay={80} className="rounded-[20px] p-5 sm:p-6 flex flex-col justify-between" style={{ backgroundColor: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}>
          <div>
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]" style={{ backgroundColor: 'var(--brand-tint)', color: 'var(--brand-ink)' }}>
                <FileJson className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-[17px] font-bold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>JSON Workspace File</h2>
                <p className="mt-1 text-xs leading-5" style={{ color: 'var(--muted)' }}>
                  Export a full portable backup file to transfer between {computerName}s or keep an offline archive, or import an existing eSIMS JSON backup.
                </p>
              </div>
            </div>
            <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
              <button type="button" onClick={handleExport} className="btn-primary !rounded-full inline-flex items-center justify-center gap-2 text-xs">
                <Download className="h-4 w-4" /> Export JSON
              </button>
              <label className="btn-secondary !rounded-full inline-flex cursor-pointer items-center justify-center gap-2 text-xs">
                <Upload className="h-4 w-4" /> Import JSON
                <input ref={fileRef} type="file" accept=".json,application/json" onChange={handleImport} className="sr-only" />
              </label>
            </div>
          </div>
          <p className="mt-5 text-xs leading-5" style={{ color: 'var(--muted)' }}>
            Importing replaces your current local workspace only after confirmation.
          </p>
        </Reveal>
      </div>

      <Reveal delay={140} className="rounded-[20px] p-5 sm:p-6" style={{ backgroundColor: 'var(--danger-tint)' }}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--danger)' }} />
            <div>
              <h2 className="text-base font-bold" style={{ color: 'var(--danger)' }}>Danger Zone</h2>
              <p className="mt-1 text-xs sm:text-sm leading-5 opacity-90" style={{ color: 'var(--danger)' }}>
                Permanently remove all academic years, semesters, courses, sections, students, grades, and attendance records from this {computerName}.
              </p>
            </div>
          </div>
          <button type="button" onClick={() => setShowClearConfirm(true)} className="btn-danger !rounded-full inline-flex shrink-0 items-center gap-2 text-xs self-start sm:self-auto">
            <AlertTriangle className="h-4 w-4" /> Clear all data
          </button>
        </div>
      </Reveal>

      <ConfirmModal
        open={!!pendingImport}
        title="Replace workspace data?"
        message="The imported JSON will replace all current courses, students, grades, and attendance records. This cannot be undone."
        confirmLabel="Replace data"
        danger
        onConfirm={confirmImport}
        onCancel={() => setPendingImport(null)}
      />
      <ConfirmModal
        open={!!pendingSnapshotRestore}
        title={`Restore local ${computerName} snapshot?`}
        message={`Restore workspace from ${pendingSnapshotRestore?.filename || 'this snapshot'}? Current unsaved changes will be replaced.`}
        confirmLabel="Restore snapshot"
        danger
        onConfirm={confirmSnapshotRestore}
        onCancel={() => setPendingSnapshotRestore(null)}
      />
      <ConfirmModal
        open={showClearConfirm}
        title="Clear all workspace data?"
        message="This permanently deletes all academic years, semesters, courses, students, grades, and attendance records."
        confirmLabel="Delete everything"
        danger
        onConfirm={confirmClear}
        onCancel={() => setShowClearConfirm(false)}
      />
    </div>
  );
}
