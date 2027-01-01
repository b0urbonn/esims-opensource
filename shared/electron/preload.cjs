const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('esimsDesktop', {
  isElectron: true,
  platform: process.platform,
  getAppInfo: () => ipcRenderer.invoke('esims:get-app-info'),

  // Durable local disk storage (~/Library/Application Support/eSIMS/eSIMS-Data)
  loadWorkspace: () => ipcRenderer.invoke('esims:load-workspace'),
  saveWorkspace: (data) => ipcRenderer.invoke('esims:save-workspace', data),
  createBackup: (data, label) => ipcRenderer.invoke('esims:create-backup', { data, label }),
  listBackups: () => ipcRenderer.invoke('esims:list-backups'),
  restoreBackup: (filename) => ipcRenderer.invoke('esims:restore-backup', filename),
  loadRecycleBin: () => ipcRenderer.invoke('esims:load-recycle-bin'),
  saveRecycleBin: (items) => ipcRenderer.invoke('esims:save-recycle-bin', items),
  revealDataFolder: () => ipcRenderer.invoke('esims:reveal-data-folder'),
  revealBackupsFolder: () => ipcRenderer.invoke('esims:reveal-backups-folder'),

  // On-device Apple Intelligence (FoundationModels)
  getAppleAIStatus: () => ipcRenderer.invoke('esims:ai-status'),
  generateAppleAI: (payload) => ipcRenderer.invoke('esims:ai-generate', payload),

  printToPDF: () => ipcRenderer.invoke('esims:print-to-pdf'),

  // External links & native menu actions
  openExternal: (url) => ipcRenderer.invoke('esims:open-external', url),
  onMenuAction: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, action) => callback(action);
    ipcRenderer.on('esims:menu-action', handler);
    return () => ipcRenderer.removeListener('esims:menu-action', handler);
  },
});
