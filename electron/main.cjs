const { app, BrowserWindow, ipcMain, Notification, Tray, Menu, nativeImage, dialog, shell, globalShortcut, screen } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const fs = require('fs');

const APP_NAME = '拾光';
const isDev = !!process.env.VITE_DEV_SERVER_URL;

const DEFAULT_WIN_WIDTH = 1280;
const DEFAULT_WIN_HEIGHT = 820;
const MIN_WIN_WIDTH = 1040;
const MIN_WIN_HEIGHT = 640;

let mainWindow = null;
let tray = null;
let mini = null;
let board = null;
let rows = [];
function toggleBoard() {
  if (board) return board.close();
  board = new BrowserWindow({width:326,height:406,minWidth:260,minHeight:180,frame:false,alwaysOnTop:true,
    backgroundColor:'#21352e',webPreferences:{preload:path.join(__dirname,'board.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}});
  board.on('closed',()=>{board=null;});
  board.webContents.once('did-finish-load',()=>board?.webContents.send('rows',rows));
  board.loadFile(path.join(__dirname,'board.html'));
}
let clockText = '25:00';
let isQuitting = false;
let closeToTray = false;
let boundsSaveTimer = null;

// ---------- 应用内更新（electron-updater） ----------
const UPDATE_CHECK_INTERVAL = 4 * 60 * 60 * 1000; // 每 4 小时检查一次
let updateState = {
  platform: 'desktop',
  phase: 'idle',
  currentVersion: app.getVersion(),
  latestVersion: null,
  notes: null,
  progress: null,
  error: null,
  checkedAt: null,
  supported: false,
  message: null,
};
let autoUpdaterReady = false;
let updateTimer = null;

if (process.platform === 'win32') {
  app.setAppUserModelId('com.shiguang.desktop');
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });
}

/**
 * 数据文件路径：游客数据为 shiguang-data.json；登录账号按 userId 独立存为
 * shiguang-data-u_xxx.json —— 同一台电脑上切换账号时，本地缓存也是物理隔离的。
 */
function getDataPath(userId) {
  const dir = app.getPath('userData');
  if (typeof userId === 'string' && /^u_[a-z0-9]+$/.test(userId)) {
    return path.join(dir, `shiguang-data-${userId}.json`);
  }
  return path.join(dir, 'shiguang-data.json');
}

function getAssetPath(name) {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, name);
  }
  return path.join(__dirname, '..', 'build', name);
}

function showMainWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function setUpdateState(patch) {
  updateState = { ...updateState, ...patch };
  sendToRenderer('update:state', updateState);
}

/** 便携版（单文件 exe）无法自我替换，只能提示去官网下载新版 */
function isPortableBuild() {
  return !!(process.env.PORTABLE_EXECUTABLE_DIR || process.env.PORTABLE_EXECUTABLE_FILE);
}

function updaterSupport() {
  if (process.platform !== 'win32') return { ok: false, message: '当前系统暂不支持应用内更新' };
  if (!app.isPackaged) return { ok: false, message: '开发模式下不检查更新，打包安装后生效' };
  if (isPortableBuild()) return { ok: false, message: '便携版不支持应用内更新，请前往官网下载新版便携版' };
  return { ok: true, message: null };
}

function normalizeReleaseNotes(notes) {
  if (!notes) return null;
  if (typeof notes === 'string') return notes.trim().slice(0, 2000) || null;
  if (Array.isArray(notes)) {
    const text = notes
      .map((n) => (typeof n === 'string' ? n : n && typeof n.note === 'string' ? n.note : ''))
      .filter(Boolean)
      .join('\n')
      .replace(/<[^>]+>/g, '')
      .trim();
    return text.slice(0, 2000) || null;
  }
  return null;
}

function describeUpdaterError(err) {
  const raw = String((err && err.message) || err || '未知错误');
  if (/ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|net::ERR|socket hang up|timed? ?out/i.test(raw)) {
    return '无法连接到更新服务器，请检查网络后重试';
  }
  if (/404|Not Found/i.test(raw)) return '更新源尚未发布新版本（404）';
  if (/sha512|checksum|integrity/i.test(raw)) return '安装包校验失败，请重试';
  return raw.length > 160 ? `${raw.slice(0, 160)}…` : raw;
}

function initAutoUpdater() {
  const support = updaterSupport();
  updateState.supported = support.ok;
  updateState.message = support.message;
  if (!support.ok || autoUpdaterReady) return;
  autoUpdaterReady = true;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;
  autoUpdater.disableWebInstaller = true;
  // 测试或自建更新源：SHIGUANG_UPDATE_URL=https://域名/updates/desktop/
  if (process.env.SHIGUANG_UPDATE_URL) {
    autoUpdater.setFeedURL({ provider: 'generic', url: process.env.SHIGUANG_UPDATE_URL });
  }

  autoUpdater.on('checking-for-update', () => setUpdateState({ phase: 'checking', error: null }));
  autoUpdater.on('update-available', (info) => {
    setUpdateState({
      phase: 'available',
      latestVersion: info.version || null,
      notes: normalizeReleaseNotes(info.releaseNotes),
      progress: null,
      error: null,
      checkedAt: new Date().toISOString(),
    });
  });
  autoUpdater.on('update-not-available', (info) => {
    setUpdateState({
      phase: 'up-to-date',
      latestVersion: (info && info.version) || updateState.currentVersion,
      progress: null,
      error: null,
      checkedAt: new Date().toISOString(),
    });
  });
  autoUpdater.on('download-progress', (p) => {
    setUpdateState({
      phase: 'downloading',
      progress: Math.max(0, Math.min(100, Math.round((p && p.percent) || 0))),
      error: null,
    });
  });
  autoUpdater.on('update-downloaded', (info) => {
    setUpdateState({
      phase: 'downloaded',
      latestVersion: (info && info.version) || updateState.latestVersion,
      notes: normalizeReleaseNotes(info && info.releaseNotes) || updateState.notes,
      progress: 100,
      error: null,
      checkedAt: new Date().toISOString(),
    });
  });
  autoUpdater.on('error', (err) => {
    setUpdateState({ phase: 'error', error: describeUpdaterError(err), progress: null, checkedAt: new Date().toISOString() });
  });
}

async function runUpdateCheck(manual) {
  const support = updaterSupport();
  if (!support.ok) {
    updateState = { ...updateState, supported: false, message: support.message };
    if (manual) setUpdateState({ phase: 'unsupported', checkedAt: new Date().toISOString() });
    return updateState;
  }
  initAutoUpdater();
  if (['checking', 'available', 'downloading', 'downloaded'].includes(updateState.phase)) {
    return updateState;
  }
  setUpdateState({ phase: 'checking', error: null });
  try {
    await autoUpdater.checkForUpdates();
  } catch (err) {
    setUpdateState({ phase: 'error', error: describeUpdaterError(err), checkedAt: new Date().toISOString() });
  }
  return updateState;
}

function scheduleUpdateChecks() {
  if (updateTimer) clearInterval(updateTimer);
  const support = updaterSupport();
  if (!support.ok) return;
  // 启动后稍等片刻再检查，避免拖慢首屏
  setTimeout(() => {
    void runUpdateCheck(false);
  }, 8000);
  updateTimer = setInterval(() => {
    void runUpdateCheck(false);
  }, UPDATE_CHECK_INTERVAL);
}

function getWindowStatePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function loadWindowState() {
  try {
    const raw = fs.readFileSync(getWindowStatePath(), 'utf8');
    const s = JSON.parse(raw);
    if (!s || typeof s.width !== 'number' || typeof s.height !== 'number') return null;
    if (typeof s.x !== 'number' || typeof s.y !== 'number') return null;
    return s;
  } catch {
    return null;
  }
}

function saveWindowState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    const maximized = mainWindow.isMaximized();
    const b = maximized || mainWindow.isMinimized() ? mainWindow.getNormalBounds() : mainWindow.getBounds();
    fs.writeFileSync(getWindowStatePath(), JSON.stringify({ ...b, maximized }), 'utf8');
  } catch {
    /* ignore */
  }
}

function computeDefaultBounds(workArea) {
  const width = Math.max(
    Math.min(MIN_WIN_WIDTH, workArea.width),
    Math.min(DEFAULT_WIN_WIDTH, Math.round(workArea.width * 0.86)),
  );
  const height = Math.max(
    Math.min(MIN_WIN_HEIGHT, workArea.height),
    Math.min(DEFAULT_WIN_HEIGHT, Math.round(workArea.height * 0.86)),
  );
  return {
    x: Math.round(workArea.x + (workArea.width - width) / 2),
    y: Math.round(workArea.y + (workArea.height - height) / 2),
    width,
    height,
  };
}

/**
 * 计算初始窗口位置与尺寸：
 * - 默认不占满屏幕：宽高不超过工作区的 86%，上限 1280 × 820，并在工作区内居中；
 * - 若存在上次关闭时保存的位置，且仍在某个显示器可见范围内，则沿用（并夹回工作区）；
 * - 最小尺寸不会超过当前屏幕工作区，避免小屏设备上窗口溢出屏幕。
 */
function getInitialWindowState() {
  const primary = screen.getPrimaryDisplay().workArea;
  const centered = computeDefaultBounds(primary);

  const saved = loadWindowState();
  if (!saved) return centered;

  const targetDisplay = screen.getAllDisplays().find((d) => {
    const wa = d.workArea;
    const overlapX = Math.min(saved.x + saved.width, wa.x + wa.width) - Math.max(saved.x, wa.x);
    const overlapY = Math.min(saved.y + saved.height, wa.y + wa.height) - Math.max(saved.y, wa.y);
    return overlapX >= 160 && overlapY >= 80;
  });
  if (!targetDisplay) return centered;

  const wa = targetDisplay.workArea;
  const w = Math.min(Math.max(saved.width, Math.min(MIN_WIN_WIDTH, wa.width)), wa.width);
  const h = Math.min(Math.max(saved.height, Math.min(MIN_WIN_HEIGHT, wa.height)), wa.height);
  const x = Math.min(Math.max(saved.x, wa.x), wa.x + wa.width - w);
  const y = Math.min(Math.max(saved.y, wa.y), wa.y + wa.height - h);
  return { x, y, width: w, height: h };
}

function createMainWindow() {
  const state = getInitialWindowState();
  const primaryWorkArea = screen.getPrimaryDisplay().workArea;

  mainWindow = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    minWidth: Math.min(MIN_WIN_WIDTH, primaryWorkArea.width),
    minHeight: Math.min(MIN_WIN_HEIGHT, primaryWorkArea.height),
    show: false,
    frame: false,
    backgroundColor: '#F4F0E8',
    title: APP_NAME,
    icon: getAssetPath('icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.focus();
  });

  if (isDev) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  const scheduleSaveState = () => {
    if (boundsSaveTimer) clearTimeout(boundsSaveTimer);
    boundsSaveTimer = setTimeout(saveWindowState, 400);
  };
  mainWindow.on('resize', scheduleSaveState);
  mainWindow.on('move', scheduleSaveState);

  mainWindow.on('maximize', () => sendToRenderer('window:maximized', true));
  mainWindow.on('unmaximize', () => sendToRenderer('window:maximized', false));
  mainWindow.on('close', (event) => {
    if (boundsSaveTimer) {
      clearTimeout(boundsSaveTimer);
      boundsSaveTimer = null;
    }
    saveWindowState();
    if (!isQuitting && closeToTray) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
  mainWindow.on('closed', () => {
    board?.close();
    mini?.close();
    mainWindow = null;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  // Disable page zoom shortcuts side effects, keep reload in dev only.
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F12' && isDev) {
      mainWindow.webContents.toggleDevTools();
      event.preventDefault();
    }
    if (input.key === 'F5' && isDev) {
      mainWindow.webContents.reload();
      event.preventDefault();
    }
  });
}

function createTray() {
  try {
    const iconPath = getAssetPath('tray.png');
    const image = nativeImage.createFromPath(iconPath);
    tray = new Tray(image.resize({ width: 20, height: 20 }));
    tray.setToolTip(`${APP_NAME} · 把今天过成想要的样子`);
    const menu = Menu.buildFromTemplate([
      { label: '今日待办悬浮窗', click: toggleBoard },
      { label: '打开拾光', click: () => showMainWindow() },
      {
        label: '快速新建待办',
        click: () => {
          showMainWindow();
          sendToRenderer('shortcut:quick-add');
        },
      },
      { type: 'separator' },
      {
        label: '退出拾光',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(menu);
    tray.on('click', () => {
      if (mainWindow && mainWindow.isVisible() && mainWindow.isFocused()) {
        mainWindow.hide();
      } else {
        showMainWindow();
      }
    });
    tray.on('double-click', () => showMainWindow());
  } catch (err) {
    console.error('Tray init failed:', err);
  }
}

function registerIpc() {
  ipcMain.handle('data:load', async (_event, userId) => {
    try {
      const file = getDataPath(userId);
      if (!fs.existsSync(file)) return null;
      const raw = fs.readFileSync(file, 'utf8');
      return JSON.parse(raw);
    } catch (err) {
      console.error('Failed to load data:', err);
      return null;
    }
  });

  ipcMain.handle('data:save', async (_event, data, userId) => {
    try {
      const file = getDataPath(userId);
      const dir = path.dirname(file);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
      try {
        fs.renameSync(tmp, file);
      } catch {
        fs.copyFileSync(tmp, file);
        fs.unlinkSync(tmp);
      }
      return { ok: true };
    } catch (err) {
      console.error('Failed to save data:', err);
      return { ok: false, error: String(err) };
    }
  });

  ipcMain.handle('data:export', async (_event, data) => {
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      const result = await dialog.showSaveDialog(mainWindow, {
        title: '导出拾光数据',
        defaultPath: `拾光备份-${stamp}.json`,
        filters: [{ name: 'JSON 备份文件', extensions: ['json'] }],
      });
      if (result.canceled || !result.filePath) return { ok: false, canceled: true };
      fs.writeFileSync(result.filePath, JSON.stringify(data, null, 2), 'utf8');
      return { ok: true, path: result.filePath };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  });

  ipcMain.handle('data:import', async () => {
    try {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: '导入拾光备份',
        properties: ['openFile'],
        filters: [{ name: 'JSON 备份文件', extensions: ['json'] }],
      });
      if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true };
      const raw = fs.readFileSync(result.filePaths[0], 'utf8');
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.tasks) || !Array.isArray(data.events) || !Array.isArray(data.goals)) {
        return { ok: false, error: '文件格式不正确，不是有效的拾光备份。' };
      }
      return { ok: true, data, path: result.filePaths[0] };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  });

  ipcMain.handle('notify:show', async (_event, payload) => {
    try {
      if (!Notification.isSupported()) return { ok: false };
      const n = new Notification({
        title: payload.title || APP_NAME,
        body: payload.body || '',
        icon: getAssetPath('icon.png'),
        silent: false,
      });
      n.on('click', () => {
        showMainWindow();
        sendToRenderer('notification:clicked', payload.id || null);
      });
      n.show();
      return { ok: true };
    } catch (err) {
      console.error('Notification failed:', err);
      return { ok: false, error: String(err) };
    }
  });

  ipcMain.handle('window:minimize', () => mainWindow && mainWindow.minimize());
  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
    return mainWindow.isMaximized();
  });
  ipcMain.handle('window:close', () => mainWindow && mainWindow.close());
  ipcMain.handle('window:is-maximized', () => (mainWindow ? mainWindow.isMaximized() : false));
  ipcMain.handle('window:reset-bounds', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    const bounds = computeDefaultBounds(screen.getPrimaryDisplay().workArea);
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    mainWindow.setBounds(bounds);
    saveWindowState();
    return true;
  });

  ipcMain.handle('app:info', async (_event, userId) => ({
    version: app.getVersion(),
    platform: process.platform,
    dataPath: getDataPath(userId),
    isPackaged: app.isPackaged,
  }));

  ipcMain.handle('app:open-data-folder', async () => {
    const dir = app.getPath('userData');
    if (fs.existsSync(dir)) await shell.openPath(dir);
    return true;
  });

  ipcMain.on('board:toggle',e=>{if(e.sender===mainWindow?.webContents) toggleBoard();});
  ipcMain.on('board:items',(e,items)=>{
    if(e.sender!==mainWindow?.webContents || !Array.isArray(items)) return;
    rows=items;
    board?.webContents.send('rows',rows);
  });
  ipcMain.on('board:action',(e,action,id)=>{
    if(e.sender!==board?.webContents) return;
    if(action==='close') board.close();
    if(action==='add'){showMainWindow();sendToRenderer('shortcut:quick-add');}
    if(action==='done' && rows.some(r=>r.id===id)) sendToRenderer('board:done',id);
  });
  ipcMain.on('focus:time', (event, value) => {
    if (event.sender !== mainWindow?.webContents || typeof value !== 'string' || !/^(专注|休息|暂停) · \d{2,3}:\d\d$/.test(value)) return;
    clockText = value;
    mini?.webContents.send('clock', value);
  });
  ipcMain.on('focus:toggle-mini', (event) => {
    if (event.sender !== mainWindow?.webContents) return;
    if (mini) return mini.close();
    mini = new BrowserWindow({
      width: 210, height: 72, frame: false, resizable: false, alwaysOnTop: true,
      skipTaskbar: true, backgroundColor: '#20312a',
      webPreferences: { preload: path.join(__dirname, 'mini.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false }
    });
    mini.on('closed', () => { mini = null; });
    mini.webContents.once('did-finish-load', () => mini?.webContents.send('clock', clockText));
    mini.loadFile(path.join(__dirname, 'mini.html'));
  });
  ipcMain.on('focus:close-mini', event => {
    if (event.sender === mini?.webContents) mini.close();
  });
  ipcMain.on('app:today-count', (event, count) => {
    if (event.sender === mainWindow?.webContents && Number.isSafeInteger(count) && count >= 0) {
      tray?.setToolTip(APP_NAME + ' · 今日剩余 ' + count + ' 项待办');
    }
  });
  ipcMain.on('app:set-close-to-tray', (_event, value) => {
    closeToTray = !!value;
  });

  // ---------- 应用内更新 ----------
  ipcMain.handle('update:get-state', async () => {
    if (!autoUpdaterReady) initAutoUpdater();
    return { ...updateState };
  });
  ipcMain.handle('update:check', async () => {
    const state = await runUpdateCheck(true);
    return { ...state };
  });
  ipcMain.handle('update:install', async () => {
    if (updateState.phase !== 'downloaded') {
      return { ok: false, error: '更新尚未下载完成，请稍候' };
    }
    isQuitting = true;
    setImmediate(() => {
      try {
        autoUpdater.quitAndInstall(true, true);
      } catch (err) {
        isQuitting = false;
        console.error('quitAndInstall failed:', err);
      }
    });
    return { ok: true };
  });
}

app.whenReady().then(() => {
  registerIpc();
  createMainWindow();
  createTray();
  initAutoUpdater();
  scheduleUpdateChecks();

  try {
    const ok = globalShortcut.register('CommandOrControl+Alt+N', () => {
      showMainWindow();
      sendToRenderer('shortcut:quick-add');
    });
    if (!ok) console.warn('Global shortcut registration failed');
  } catch (err) {
    console.warn('Global shortcut error:', err);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    else showMainWindow();
  });
});

app.on('before-quit', () => {
  isQuitting = true;
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
