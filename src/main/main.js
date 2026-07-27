const { app, BrowserWindow, Menu, clipboard, ipcMain, shell, session } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Store } = require('./store');
const { streamChat, chatOnce } = require('./ai');

const isDev = process.argv.includes('--dev');
let store;
let mainWindow;
const aiControllers = new Map();
const downloadItems = new Map();
let downloadSeq = 0;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 560,
    backgroundColor: '#ffffff',
    icon: path.join(__dirname, '..', '..', 'assets', 'icon.png'),
    frame: true,
    title: 'Logs',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      spellcheck: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  if (isDev) {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Open a site as a standalone "installed" app window (no browser chrome).
const appWindows = new Set();
function openAppWindow(url, title) {
  if (!/^https?:\/\//i.test(url)) return;
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 480,
    minHeight: 380,
    backgroundColor: '#ffffff',
    icon: path.join(__dirname, '..', '..', 'assets', 'icon.png'),
    title: title || 'Logs App',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      partition: 'persist:logs'
    }
  });
  win.setMenuBarVisibility(false);
  win.loadURL(url);
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (/^https?:\/\//i.test(target)) shell.openExternal(target);
    return { action: 'deny' };
  });
  appWindows.add(win);
  win.on('closed', () => appWindows.delete(win));
  return win;
}

// Route <webview> popup requests back to the renderer so it can open a new tab.
app.on('web-contents-created', (_event, contents) => {
  if (contents.getType() === 'webview') {
    contents.setWindowOpenHandler(({ url }) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('webview:open-tab', url);
      }
      return { action: 'deny' };
    });

    // Browser shortcuts must work even when the page (webview) has focus.
    contents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return;
      const ctrl = input.control || input.meta;
      const key = (input.key || '').toLowerCase();
      let name = null;
      if (ctrl && key === 't') name = 'new-tab';
      else if (ctrl && key === 'w') name = 'close-tab';
      else if (ctrl && key === 'l') name = 'focus-address';
      else if (ctrl && key === 'r') name = 'reload';
      else if (ctrl && key === 'j') name = 'toggle-ai';
      else if (ctrl && key === 'd') name = 'bookmark';
      else if (ctrl && key === 'f') name = 'find';
      else if (key === 'f12' || (ctrl && input.shift && key === 'i')) name = 'devtools';
      else if (key === 'escape') name = 'escape';
      if (!name) return;
      if (name !== 'escape') event.preventDefault();
      if (name === 'devtools') {
        if (contents.isDevToolsOpened()) contents.closeDevTools();
        else contents.openDevTools({ mode: 'detach' });
        return;
      }
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('app:shortcut', name);
      }
    });

    // Rich right-click menu, incl. "ask AI about this image" and translate.
    contents.on('context-menu', (_e, params) => {
      const send = (channel, payload) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send(channel, payload);
        }
      };
      const items = [];
      if (params.linkURL) {
        items.push({ label: 'Mở liên kết trong tab mới', click: () => send('webview:open-tab', params.linkURL) });
        items.push({ label: 'Sao chép địa chỉ liên kết', click: () => clipboard.writeText(params.linkURL) });
        items.push({ type: 'separator' });
      }
      if (params.mediaType === 'image' && params.srcURL) {
        items.push({ label: '✦ Hỏi AI về ảnh này', click: () => send('ai:lens', params.srcURL) });
        items.push({ label: 'Mở ảnh trong tab mới', click: () => send('webview:open-tab', params.srcURL) });
        items.push({ type: 'separator' });
      }
      if (params.selectionText && params.selectionText.trim()) {
        items.push({ label: '✦ Dịch đoạn đã chọn', click: () => send('ai:translate-selection', params.selectionText) });
        items.push({ label: '✦ Hỏi AI về đoạn đã chọn', click: () => send('ai:ask-selection', params.selectionText) });
        items.push({ role: 'copy' });
        items.push({ type: 'separator' });
      }
      if (params.isEditable) {
        items.push({ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { type: 'separator' });
      }
      items.push({ label: 'Quay lại', enabled: contents.canGoBack(), click: () => contents.goBack() });
      items.push({ label: 'Tiến tới', enabled: contents.canGoForward(), click: () => contents.goForward() });
      items.push({ label: 'Tải lại', click: () => contents.reload() });
      items.push({ type: 'separator' });
      items.push({ label: 'Kiểm tra phần tử (Inspect)', click: () => contents.inspectElement(params.x, params.y) });
      Menu.buildFromTemplate(items).popup();
    });
  }
});

app.whenReady().then(() => {
  store = new Store();

  // Remove the default OS-native application menu (File/Edit/View/Window/Help) —
  // the app already has its own in-page toolbar, so the native menu bar is
  // redundant clutter. Right-click context menus (built above) still work fine
  // since those are built manually via Menu.buildFromTemplate(...).popup().
  Menu.setApplicationMenu(null);

  // Present a modern desktop UA so sites don't serve the Electron fallback.
  const ua = session.defaultSession.getUserAgent()
    .replace(/Electron\/[\d.]+ /, '')
    .replace(/logs-browser\/[\d.]+ /i, '');
  session.defaultSession.setUserAgent(ua);

  registerIpc();
  registerDownloads();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

function registerIpc() {
  ipcMain.handle('settings:get', () => store.get());
  ipcMain.handle('settings:update', (_e, patch) => store.update(patch));

  ipcMain.handle('open-external', (_e, url) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
  });

  ipcMain.handle('ai:chat', async (event, { id, messages }) => {
    const controller = new AbortController();
    aiControllers.set(id, controller);
    const cfg = store.get().ai;
    try {
      const full = await streamChat(
        cfg,
        messages,
        (chunk) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send('ai:delta', { id, chunk });
          }
        },
        controller.signal
      );
      return { ok: true, content: full };
    } catch (err) {
      if (controller.signal.aborted) return { ok: false, aborted: true };
      return { ok: false, error: err.message || String(err) };
    } finally {
      aiControllers.delete(id);
    }
  });

  ipcMain.handle('ai:abort', (_e, id) => {
    const controller = aiControllers.get(id);
    if (controller) controller.abort();
    return true;
  });

  ipcMain.handle('ai:complete', async (_e, { messages }) => {
    try {
      const content = await chatOnce(store.get().ai, messages);
      return { ok: true, content };
    } catch (err) {
      return { ok: false, error: err.message || String(err) };
    }
  });

  ipcMain.handle('download:open', (_e, id) => {
    const p = downloadItems.get(id);
    if (p) shell.openPath(p);
  });
  ipcMain.handle('download:show', (_e, id) => {
    const p = downloadItems.get(id);
    if (p) shell.showItemInFolder(p);
  });

  ipcMain.handle('downloads:history', () => store.get().downloadHistory || []);
  ipcMain.handle('downloads:clear', () => store.clearDownloads());
  ipcMain.handle('downloads:setVerdict', (_e, { path: p, verdict, reason }) =>
    store.setDownloadVerdict(p, verdict, reason));
  ipcMain.handle('file:vtscan', async (_e, filePath) => {
    const key = store.get().virusTotalKey;
    if (!key) return { disabled: true };
    try {
      const buf = fs.readFileSync(filePath);
      const hash = crypto.createHash('sha256').update(buf).digest('hex');
      const res = await fetch(`https://www.virustotal.com/api/v3/files/${hash}`, {
        headers: { 'x-apikey': key }
      });
      if (res.status === 404) return { notFound: true };
      if (!res.ok) return { error: `VirusTotal ${res.status}` };
      const json = await res.json();
      const stats = json.data?.attributes?.last_analysis_stats || {};
      return { stats };
    } catch (err) {
      return { error: err.message || String(err) };
    }
  });

  ipcMain.handle('path:open', (_e, p) => { if (p) shell.openPath(p); });
  ipcMain.handle('path:show', (_e, p) => { if (p) shell.showItemInFolder(p); });

  ipcMain.handle('app:install', (_e, { url, title, favicon }) => {
    const apps = [...(store.get().installedApps || [])];
    if (!apps.some((a) => a.url === url)) {
      apps.push({ url, title: title || url, favicon: favicon || '', added: Date.now() });
      store.update({ installedApps: apps });
    }
    openAppWindow(url, title);
    return store.get().installedApps;
  });
  ipcMain.handle('app:open', (_e, { url, title }) => { openAppWindow(url, title); });
  ipcMain.handle('app:uninstall', (_e, url) => {
    const apps = (store.get().installedApps || []).filter((a) => a.url !== url);
    store.update({ installedApps: apps });
    return apps;
  });
}

function registerDownloads() {
  const onWillDownload = (_event, item) => {
    const id = `d${++downloadSeq}`;
    const send = (channel, payload) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(channel, payload);
      }
    };

    send('download:started', {
      id,
      filename: item.getFilename(),
      total: item.getTotalBytes()
    });

    item.on('updated', (_e, state) => {
      send('download:progress', {
        id,
        received: item.getReceivedBytes(),
        total: item.getTotalBytes(),
        state
      });
    });

    item.once('done', (_e, state) => {
      const savePath = item.getSavePath();
      if (state === 'completed') {
        downloadItems.set(id, savePath);
        store.addDownload({
          filename: item.getFilename(),
          path: savePath,
          url: item.getURL(),
          size: item.getTotalBytes(),
          time: Date.now()
        });
      }
      send('download:done', {
        id, state, path: savePath,
        filename: item.getFilename(),
        url: item.getURL(),
        size: item.getTotalBytes()
      });
    });
  };

  // Attach to the default session AND the persisted partition used by <webview>
  // tabs, otherwise downloads triggered while browsing are never tracked.
  session.defaultSession.on('will-download', onWillDownload);
  session.fromPartition('persist:logs').on('will-download', onWillDownload);
}
