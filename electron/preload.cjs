const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('shiguang', {
  isDesktop: true,
  platform: process.platform,
  loadData: (userId) => ipcRenderer.invoke('data:load', userId ?? null),
  saveData: (data, userId) => ipcRenderer.invoke('data:save', data, userId ?? null),
  exportData: (data) => ipcRenderer.invoke('data:export', data),
  importData: () => ipcRenderer.invoke('data:import'),
  notify: (payload) => ipcRenderer.invoke('notify:show', payload),
  minimize: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  resetBounds: () => ipcRenderer.invoke('window:reset-bounds'),
  getAppInfo: (userId) => ipcRenderer.invoke('app:info', userId ?? null),
  openDataFolder: () => ipcRenderer.invoke('app:open-data-folder'),
  toggleBoard: () => ipcRenderer.send('board:toggle'),
  boardItems: rows => ipcRenderer.send('board:items',rows),
  onBoardDone: cb => {
    const listener = (_,id) => cb(id);
    ipcRenderer.on('board:done',listener);
    return () => ipcRenderer.removeListener('board:done',listener);
  },
  toggleMini: () => ipcRenderer.send('focus:toggle-mini'),
  miniTime: (value) => ipcRenderer.send('focus:time', value),
  setTodayCount: (count) => ipcRenderer.send('app:today-count', count),
  setCloseToTray: (value) => ipcRenderer.send('app:set-close-to-tray', value),
  onMaximizedChange: (cb) => {
    const handler = (_event, value) => cb(value);
    ipcRenderer.on('window:maximized', handler);
    return () => ipcRenderer.removeListener('window:maximized', handler);
  },
  onQuickAdd: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('shortcut:quick-add', handler);
    return () => ipcRenderer.removeListener('shortcut:quick-add', handler);
  },
  onNotificationClick: (cb) => {
    const handler = (_event, id) => cb(id);
    ipcRenderer.on('notification:clicked', handler);
    return () => ipcRenderer.removeListener('notification:clicked', handler);
  },
  getUpdateState: () => ipcRenderer.invoke('update:get-state'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdateState: (cb) => {
    const handler = (_event, state) => cb(state);
    ipcRenderer.on('update:state', handler);
    return () => ipcRenderer.removeListener('update:state', handler);
  },
});
