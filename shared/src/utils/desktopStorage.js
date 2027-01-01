import { createEmptyData, loadData as loadLocalStorageData, saveData as saveLocalStorageData } from './storage';

const LOCAL_WORKSPACE_ACCOUNT = 'local-desktop-user';

export function isDesktopApp() {
  return typeof window !== 'undefined' && Boolean(window.esimsDesktop?.isElectron);
}

export function getDesktopBridge() {
  return isDesktopApp() ? window.esimsDesktop : null;
}

export async function getDesktopAppInfo() {
  const bridge = getDesktopBridge();
  if (!bridge) {
    return {
      isElectron: false,
      version: '1.7.0',
      name: 'eSIMS',
      platform: 'web',
      dataDir: 'Browser localStorage',
    };
  }
  const info = await bridge.getAppInfo();
  return { isElectron: true, ...info };
}

export async function loadLocalWorkspace(accountId = LOCAL_WORKSPACE_ACCOUNT) {
  const bridge = getDesktopBridge();
  let corruptedPath = null;
  if (bridge) {
    try {
      const result = await bridge.loadWorkspace();
      corruptedPath = result?.corruptedPath || null;
      if (result?.exists && result.data) {
        const merged = { ...createEmptyData(), ...result.data };
        // Mirror to localStorage for synchronous helpers
        saveLocalStorageData(merged, accountId);
        return {
          exists: true,
          data: merged,
          updatedAt: result.updatedAt || null,
          source: 'disk',
          dataDir: result.dataDir,
          corruptedPath,
        };
      }
    } catch (err) {
      console.error('[eSIMS Desktop] Failed to load workspace from disk:', err);
    }
  }

  // Fallback to browser localStorage (also migrates any pre-existing localStorage data to disk)
  const fallbackData = loadLocalStorageData(accountId, true);
  const hasAnyRecords =
    (fallbackData.academicYears?.length || 0) > 0 ||
    (fallbackData.courses?.length || 0) > 0 ||
    (fallbackData.students?.length || 0) > 0;

  return {
    exists: hasAnyRecords,
    data: fallbackData,
    updatedAt: null,
    source: 'localStorage',
    dataDir: null,
    corruptedPath,
  };
}

export async function saveLocalWorkspace(data, accountId = LOCAL_WORKSPACE_ACCOUNT) {
  if (!data || typeof data !== 'object') return { ok: false };

  // Always keep localStorage mirror updated
  try {
    saveLocalStorageData(data, accountId);
  } catch (err) {
    console.warn('[eSIMS Desktop] localStorage mirror warning:', err);
  }

  const bridge = getDesktopBridge();
  if (bridge) {
    return bridge.saveWorkspace(data);
  }

  return { ok: true, updatedAt: new Date().toISOString() };
}

export async function loadDiskRecycleBin() {
  const bridge = getDesktopBridge();
  if (!bridge?.loadRecycleBin) return null;
  try {
    const items = await bridge.loadRecycleBin();
    return Array.isArray(items) ? items : [];
  } catch (err) {
    console.warn('[eSIMS Desktop] Failed to load recycle bin from disk:', err);
    return null;
  }
}

export async function saveDiskRecycleBin(items) {
  const bridge = getDesktopBridge();
  if (!bridge?.saveRecycleBin) return { ok: false };
  try {
    return await bridge.saveRecycleBin(Array.isArray(items) ? items : []);
  } catch (err) {
    console.warn('[eSIMS Desktop] Failed to save recycle bin to disk:', err);
    return { ok: false };
  }
}

export async function createLocalBackup(data, label = 'manual') {
  const bridge = getDesktopBridge();
  if (!bridge) {
    return { ok: false, error: 'Snapshot folders are only available in the macOS app.' };
  }
  return bridge.createBackup(data, label);
}

export async function listLocalBackups() {
  const bridge = getDesktopBridge();
  if (!bridge) return [];
  return bridge.listBackups();
}

export async function restoreLocalBackup(filename) {
  const bridge = getDesktopBridge();
  if (!bridge) {
    throw new Error('Snapshot restore is only available in the macOS app.');
  }
  return bridge.restoreBackup(filename);
}

export async function revealDataFolder() {
  const bridge = getDesktopBridge();
  if (!bridge) return { ok: false };
  return bridge.revealDataFolder();
}

export async function revealBackupsFolder() {
  const bridge = getDesktopBridge();
  if (!bridge) return { ok: false };
  return bridge.revealBackupsFolder();
}

export async function openExternalUrl(url) {
  const bridge = getDesktopBridge();
  if (bridge) {
    return bridge.openExternal(url);
  }
  window.open(url, '_blank', 'noopener,noreferrer');
  return { ok: true };
}
