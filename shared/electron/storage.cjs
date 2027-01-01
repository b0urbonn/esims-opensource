const fs = require('node:fs');
const path = require('node:path');

const MAX_BACKUPS = 20;

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function atomicWriteJson(filePath, payload) {
  ensureDir(path.dirname(filePath));
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  const serialized = JSON.stringify(payload, null, 2);
  const fd = fs.openSync(tempPath, 'w');
  try {
    fs.writeFileSync(fd, serialized, 'utf8');
    fs.fsyncSync(fd); // Make sure the bytes are on disk before replacing the old file.
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tempPath, filePath);
}

function safeReadJson(filePath, fallback = null) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return fallback;
    return JSON.parse(raw);
  } catch (err) {
    console.error(`[eSIMS Desktop Storage] Failed to read ${filePath}:`, err.message);
    return fallback;
  }
}

function createDesktopStorage(userDataDir) {
  const dataDir = path.join(userDataDir, 'eSIMS-Data');
  const backupsDir = path.join(dataDir, 'backups');
  const workspacePath = path.join(dataDir, 'workspace.json');
  const settingsPath = path.join(dataDir, 'settings.json');
  const recycleBinPath = path.join(dataDir, 'recycle-bin.json');

  ensureDir(dataDir);
  ensureDir(backupsDir);

  let corruptedPath = null;
  let saveBlocked = false;

  // A damaged workspace file must never be overwritten by the next auto-save: set it aside first.
  function quarantineWorkspace() {
    const target = path.join(dataDir, `workspace.corrupt-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    try {
      fs.renameSync(workspacePath, target);
      corruptedPath = target;
    } catch (err) {
      saveBlocked = true;
      throw new Error(`The workspace file is unreadable and could not be set aside: ${err.message}`);
    }
  }

  function loadWorkspace() {
    const record = safeReadJson(workspacePath, null);
    if (!record || typeof record !== 'object') {
      if (fs.existsSync(workspacePath)) quarantineWorkspace();
      return { exists: false, data: null, updatedAt: null, dataDir, corruptedPath };
    }
    return {
      exists: true,
      data: record.data || record,
      updatedAt: record.updatedAt || null,
      dataDir,
      corruptedPath,
    };
  }

  function saveWorkspace(data) {
    if (!data || typeof data !== 'object') {
      throw new Error('Invalid workspace payload.');
    }
    if (saveBlocked) {
      throw new Error('Saving is paused so the unreadable workspace file is not overwritten.');
    }
    const updatedAt = new Date().toISOString();
    // Snapshot the state from before today's first change, so a bad edit stays recoverable.
    const previous = safeReadJson(workspacePath, null);
    maybeCreateDailyBackup(previous?.data || data);
    atomicWriteJson(workspacePath, {
      _format: 'eSIMS-macos-workspace',
      _version: 1,
      updatedAt,
      data,
    });
    return { ok: true, updatedAt, workspacePath };
  }

  function pruneBackups() {
    try {
      const files = fs
        .readdirSync(backupsDir)
        .filter((name) => name.endsWith('.json'))
        .map((name) => {
          const full = path.join(backupsDir, name);
          const stat = fs.statSync(full);
          return { name, full, mtimeMs: stat.mtimeMs };
        })
        .sort((a, b) => b.mtimeMs - a.mtimeMs);

      // Automatic and manual snapshots rotate separately so daily ones never evict manual ones.
      const auto = files.filter((file) => file.name.includes('-auto-'));
      const manual = files.filter((file) => !file.name.includes('-auto-'));
      for (const stale of [...auto.slice(MAX_BACKUPS), ...manual.slice(MAX_BACKUPS)]) {
        fs.rmSync(stale.full, { force: true });
      }
    } catch (err) {
      console.warn('[eSIMS Desktop Storage] Backup prune warning:', err.message);
    }
  }

  function maybeCreateDailyBackup(data) {
    try {
      const today = new Date().toISOString().slice(0, 10);
      const dailyName = `esims-auto-${today}.json`;
      const dailyPath = path.join(backupsDir, dailyName);
      if (fs.existsSync(dailyPath)) return;
      atomicWriteJson(dailyPath, {
        _format: 'eSIMS-workspace-backup',
        _version: 2,
        createdAt: new Date().toISOString(),
        kind: 'auto-daily',
        ...data,
      });
      pruneBackups();
    } catch (err) {
      console.warn('[eSIMS Desktop Storage] Daily backup warning:', err.message);
    }
  }

  function createManualBackup(data, label = 'manual') {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const safeLabel = String(label || 'manual').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'manual';
    const filename = `esims-${safeLabel}-${stamp}.json`;
    const fullPath = path.join(backupsDir, filename);
    atomicWriteJson(fullPath, {
      _format: 'eSIMS-workspace-backup',
      _version: 2,
      createdAt: new Date().toISOString(),
      kind: safeLabel,
      ...data,
    });
    pruneBackups();
    return { ok: true, filename, fullPath };
  }

  function listBackups() {
    ensureDir(backupsDir);
    return fs
      .readdirSync(backupsDir)
      .filter((name) => name.endsWith('.json'))
      .map((name) => {
        const full = path.join(backupsDir, name);
        const stat = fs.statSync(full);
        return {
          filename: name,
          sizeBytes: stat.size,
          modifiedAt: stat.mtime.toISOString(),
          kind: name.includes('-auto-') ? 'auto' : 'manual',
        };
      })
      .sort((a, b) => (a.modifiedAt < b.modifiedAt ? 1 : -1));
  }

  function restoreBackup(filename) {
    const safeName = path.basename(String(filename || ''));
    if (!safeName || !safeName.endsWith('.json')) {
      throw new Error('Invalid backup filename.');
    }
    const targetPath = path.join(backupsDir, safeName);
    if (!fs.existsSync(targetPath)) {
      throw new Error('Backup snapshot was not found.');
    }
    const parsed = safeReadJson(targetPath, null);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Backup snapshot is unreadable or corrupted.');
    }
    return { ok: true, filename: safeName, data: parsed.data || parsed };
  }

  function loadSettings() {
    const current = safeReadJson(settingsPath, {});
    return current && typeof current === 'object' ? current : {};
  }

  function saveSettings(partial) {
    const merged = { ...loadSettings(), ...(partial || {}), updatedAt: new Date().toISOString() };
    atomicWriteJson(settingsPath, merged);
    return merged;
  }

  function loadRecycleBin() {
    const items = safeReadJson(recycleBinPath, []);
    return Array.isArray(items) ? items : [];
  }

  function saveRecycleBin(items) {
    atomicWriteJson(recycleBinPath, Array.isArray(items) ? items : []);
    return { ok: true };
  }

  return {
    dataDir,
    backupsDir,
    workspacePath,
    loadWorkspace,
    saveWorkspace,
    createManualBackup,
    listBackups,
    restoreBackup,
    loadSettings,
    saveSettings,
    loadRecycleBin,
    saveRecycleBin,
  };
}

module.exports = { createDesktopStorage };
