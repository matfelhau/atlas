const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('atlas', {
  state: () => ipcRenderer.invoke('state'),
  setOwned: (gameId, ids) => ipcRenderer.invoke('set-owned', gameId, ids),
  setPlan: (gameId, items) => ipcRenderer.invoke('set-plan', gameId, items),
  setWishlist: (gameId, ids) => ipcRenderer.invoke('set-wishlist', gameId, ids),
  setObtained: (gameId, charId, values) => ipcRenderer.invoke('set-obtained', gameId, charId, values),
  setPulls: (gameId, value) => ipcRenderer.invoke('set-pulls', gameId, value),
  setJournal: (gameId, start, value) => ipcRenderer.invoke('set-journal', gameId, start, value),
  setSavings: (gameId, value) => ipcRenderer.invoke('set-savings', gameId, value),
  setGoals: (gameId, list) => ipcRenderer.invoke('set-goals', gameId, list),
  setTeams: (gameId, teams) => ipcRenderer.invoke('set-teams', gameId, teams),
  setEvents: (gameId, value) => ipcRenderer.invoke('set-events', gameId, value),
  setCheck: (gameId, itemId, checked) => ipcRenderer.invoke('set-check', gameId, itemId, checked),
  setStamina: (gameId, value) => ipcRenderer.invoke('set-stamina', gameId, value),
  setTargets: (gameId, charId, targets) => ipcRenderer.invoke('set-targets', gameId, charId, targets),
  setProfile: (value) => ipcRenderer.invoke('set-profile', value),
  setPins: (value) => ipcRenderer.invoke('set-pins', value),
  setInboxRead: (value) => ipcRenderer.invoke('set-inbox-read', value),
  setNote: (day, text) => ipcRenderer.invoke('set-note', day, text),
  setSetting: (key, value) => ipcRenderer.invoke('set-setting', key, value),
  notifyTest: () => ipcRenderer.invoke('notify-test'),
  openMain: (hash) => ipcRenderer.invoke('open-main', hash),
  exportAtlas: (scope) => ipcRenderer.invoke('export-atlas', scope),
  exportCsv: () => ipcRenderer.invoke('export-csv'),
  importPick: () => ipcRenderer.invoke('import-pick'),
  importText: (text, name) => ipcRenderer.invoke('import-text', text, name),
  importCancel: () => ipcRenderer.invoke('import-cancel'),
  importApply: (opts) => ipcRenderer.invoke('import-apply', opts),
  clearHistory: () => ipcRenderer.invoke('clear-history'),
  setManual: (id, values) => ipcRenderer.invoke('set-manual', id, values),
  checkUpdate: () => ipcRenderer.invoke('check-update'),
  installUpdate: () => ipcRenderer.invoke('install-update'),
  openDataFolder: () => ipcRenderer.invoke('open-data-folder'),
  backupNow: () => ipcRenderer.invoke('backup-now'),
  restoreBackup: (name) => ipcRenderer.invoke('restore-backup', name),
  openBackupsFolder: () => ipcRenderer.invoke('open-backups-folder'),
  onState: (fn) => {
    const handler = (_e, s) => fn(s);
    ipcRenderer.on('state', handler);
    return () => ipcRenderer.removeListener('state', handler);
  },
});
