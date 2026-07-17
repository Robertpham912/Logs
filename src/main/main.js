const { app, BrowserWindow, ipcMain, shell, session } = require('electron');
const path = require('path');
const { Store } = require('./store');
const { streamChat } = require('./ai');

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
      else if (key === 'escape') name = 'escape';
      if (!name) return;
      if (name !== 'escape') event.preventDefault();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('app:shortcut', name);
      }
    });
  }
});

app.whenReady().then(() => {
  store = new Store();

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

  ipcMain.handle('download:open', (_e, id) => {
    const p = downloadItems.get(id);
    if (p) shell.openPath(p);
  });
  ipcMain.handle('download:show', (_e, id) => {
    const p = downloadItems.get(id);
    if (p) shell.showItemInFolder(p);
  });
}

function registerDownloads() {
  session.defaultSession.on('will-download', (_event, item) => {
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
      if (state === 'completed') {
        downloadItems.set(id, item.getSavePath());
      }
      send('download:done', { id, state, path: item.getSavePath() });
    });
  });
}
