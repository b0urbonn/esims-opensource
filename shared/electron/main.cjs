const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, ipcMain, Menu, net, protocol, shell } = require('electron');
const { createDesktopStorage } = require('./storage.cjs');

const APP_SCHEME = 'app';
const APP_HOST = 'esims';
const DIST_DIR = path.join(__dirname, '..', 'dist');
const START_URL = process.env.ELECTRON_START_URL || '';

function resolveAppleAIHelperPath() {
  const candidates = app.isPackaged
    ? [
        path.join(process.resourcesPath, 'bin', 'esims-apple-ai'),
        path.join(__dirname, 'bin', 'esims-apple-ai'),
      ]
    : [
        path.join(__dirname, '..', '..', 'esims-mac', 'bin', 'esims-apple-ai'),
        path.join(process.resourcesPath || '', 'bin', 'esims-apple-ai'),
      ];
  return candidates.find((p) => p && fs.existsSync(p)) || null;
}

function runAppleAIHelper(mode, inputPayload = null, timeoutMs = 45000) {
  return new Promise((resolve) => {
    if (process.platform !== 'darwin') {
      resolve({
        available: false,
        ok: false,
        provider: 'apple-intelligence',
        model: 'Apple Intelligence (On-Device)',
        reason: 'Apple Intelligence is only available on macOS.',
        error: 'Apple Intelligence is only available on macOS.',
      });
      return;
    }

    const helperPath = resolveAppleAIHelperPath();
    if (!helperPath) {
      resolve({
        available: false,
        ok: false,
        provider: 'apple-intelligence',
        model: 'Apple Intelligence (On-Device)',
        reason: 'Apple Intelligence helper binary is not bundled in this build.',
        error: 'Apple Intelligence helper binary is not bundled in this build.',
      });
      return;
    }

    let settled = false;
    let stdout = '';
    let stderr = '';

    const child = spawn(helperPath, [mode], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
      resolve({
        available: false,
        ok: false,
        provider: 'apple-intelligence',
        model: 'Apple Intelligence (On-Device)',
        reason: 'Apple Intelligence timed out.',
        error: 'Apple Intelligence request timed out. Please try a shorter prompt.',
      });
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        available: false,
        ok: false,
        provider: 'apple-intelligence',
        model: 'Apple Intelligence (On-Device)',
        reason: err.message || 'Unable to launch Apple Intelligence helper.',
        error: err.message || 'Unable to launch Apple Intelligence helper.',
      });
    });

    child.on('close', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const trimmed = stdout.trim();
      try {
        const parsed = JSON.parse(trimmed);
        resolve(parsed);
      } catch {
        const fallbackErr = stderr.trim() || trimmed || 'Invalid response from Apple Intelligence helper.';
        resolve({
          available: false,
          ok: false,
          provider: 'apple-intelligence',
          model: 'Apple Intelligence (On-Device)',
          reason: fallbackErr,
          error: fallbackErr,
        });
      }
    });

    if (inputPayload !== null) {
      // The helper may exit before reading stdin; ignore the resulting EPIPE.
      child.stdin.on('error', () => {});
      child.stdin.write(JSON.stringify(inputPayload));
    }
    child.stdin.end();
  });
}

// Register custom app:// protocol as privileged before app.whenReady()
// Gives stable origin (app://esims) for localStorage, clean absolute paths (/esims-icon.png),
// and SPA BrowserRouter fallback without binding a local network port.
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

let mainWindow = null;
let storage = null;

function isSafeExternalUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl));
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

function registerStaticProtocol() {
  protocol.handle(APP_SCHEME, (request) => {
    const url = new URL(request.url);
    let pathname = decodeURIComponent(url.pathname || '/');
    if (pathname === '/' || pathname === '') {
      pathname = '/index.html';
    }

    const resolved = path.normalize(path.join(DIST_DIR, pathname));
    const safeInsideDist = resolved.startsWith(path.normalize(DIST_DIR));

    const targetFile = safeInsideDist && fs.existsSync(resolved) && fs.statSync(resolved).isFile()
      ? resolved
      : path.join(DIST_DIR, 'index.html');

    return net.fetch(pathToFileURL(targetFile).toString());
  });
}

function buildApplicationMenu() {
  const isMac = process.platform === 'darwin';
  const sendAction = (action) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('esims:menu-action', action);
    }
  };

  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about', label: 'About eSIMS' },
              { type: 'separator' },
              {
                label: 'Open Data Folder in Finder',
                accelerator: 'CmdOrCtrl+Shift+D',
                click: () => storage && shell.openPath(storage.dataDir),
              },
              {
                label: 'Create Local Backup Snapshot',
                accelerator: 'CmdOrCtrl+Shift+B',
                click: () => sendAction('create-backup'),
              },
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit' },
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'Create Backup Snapshot',
          click: () => sendAction('create-backup'),
        },
        {
          label: 'Import, Export & Backups',
          click: () => sendAction('open-import-export'),
        },
        { type: 'separator' },
        {
          label: isMac ? 'Reveal Data Folder in Finder' : 'Open Data Folder',
          click: () => storage && shell.openPath(storage.dataDir),
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        ...(isMac ? [{ type: 'separator' }, { role: 'front' }] : [{ role: 'close' }]),
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Creator Portfolio (b0urbonn.github.io)',
          click: () => shell.openExternal('https://b0urbonn.github.io'),
        },
        {
          label: 'Report a Problem',
          click: () => shell.openExternal('https://github.com/b0urbonn/esims-opensource/issues'),
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function registerIpcHandlers() {
  ipcMain.handle('esims:get-app-info', () => ({
    version: app.getVersion(),
    name: app.getName(),
    platform: process.platform,
    arch: process.arch,
    dataDir: storage.dataDir,
    backupsDir: storage.backupsDir,
    workspacePath: storage.workspacePath,
  }));

  ipcMain.handle('esims:load-workspace', () => storage.loadWorkspace());
  ipcMain.handle('esims:save-workspace', (_event, data) => storage.saveWorkspace(data));
  ipcMain.handle('esims:create-backup', (_event, { data, label } = {}) =>
    storage.createManualBackup(data, label)
  );
  ipcMain.handle('esims:list-backups', () => storage.listBackups());
  ipcMain.handle('esims:restore-backup', (_event, filename) => storage.restoreBackup(filename));
  ipcMain.handle('esims:load-recycle-bin', () => storage.loadRecycleBin());
  ipcMain.handle('esims:save-recycle-bin', (_event, items) => storage.saveRecycleBin(items));

  ipcMain.handle('esims:reveal-data-folder', async () => {
    await shell.openPath(storage.dataDir);
    return { ok: true, path: storage.dataDir };
  });

  ipcMain.handle('esims:reveal-backups-folder', async () => {
    await shell.openPath(storage.backupsDir);
    return { ok: true, path: storage.backupsDir };
  });

  ipcMain.handle('esims:ai-status', async () => {
    return runAppleAIHelper('--check', null, 8000);
  });

  ipcMain.handle('esims:ai-generate', async (_event, payload = {}) => {
    const instructions = typeof payload?.instructions === 'string' ? payload.instructions : '';
    const prompt = typeof payload?.prompt === 'string' ? payload.prompt : '';
    const context = typeof payload?.context === 'string' ? payload.context : '';
    const temperature = Number.isFinite(payload?.temperature)
      ? Math.min(2, Math.max(0, payload.temperature))
      : null;
    const maxResponseTokens = Number.isInteger(payload?.maxResponseTokens) && payload.maxResponseTokens > 0
      ? Math.min(8192, payload.maxResponseTokens)
      : null;
    const rawWorkspace = payload?.workspace;
    const workspace = rawWorkspace && typeof rawWorkspace === 'object' && !Array.isArray(rawWorkspace)
      ? Object.fromEntries(Object.entries(rawWorkspace).filter(([, records]) => Array.isArray(records)))
      : null;
    return runAppleAIHelper('--generate', { instructions, prompt, workspace, context, temperature, maxResponseTokens }, 120000);
  });

  // The page as it would print, as PDF bytes, so it can be previewed first.
  ipcMain.handle('esims:print-to-pdf', (event) => event.sender.printToPDF({ printBackground: true, preferCSSPageSize: true }));

  ipcMain.handle('esims:open-external', async (_event, url) => {
    if (!isSafeExternalUrl(url)) {
      throw new Error('Blocked unsupported external URL.');
    }
    await shell.openExternal(url);
    return { ok: true };
  });
}

function createMainWindow() {
  const isMac = process.platform === 'darwin';
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'eSIMS',
    backgroundColor: '#F3F5F3',
    show: false,
    ...(isMac
      ? {
          titleBarStyle: 'hiddenInset',
          trafficLightPosition: { x: 16, y: 18 },
        }
      : { autoHideMenuBar: true }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      // Chromium's PDF viewer, used by the print preview.
      plugins: true,
    },
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  // Open target="_blank" or external links in default macOS browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const targetUrl = START_URL || `${APP_SCHEME}://${APP_HOST}/dashboard`;
  win.loadURL(targetUrl);

  win.on('closed', () => {
    mainWindow = null;
  });

  mainWindow = win;
}

// Single-instance lock so reopening the app focuses the existing window
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    app.setName('eSIMS');
    // Groups the window with its Start menu shortcut on the Windows taskbar.
    if (process.platform === 'win32') app.setAppUserModelId('io.github.b0urbonn.esims');

    storage = createDesktopStorage(app.getPath('userData'));
    if (!START_URL) {
      registerStaticProtocol();
    }
    registerIpcHandlers();
    buildApplicationMenu();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
