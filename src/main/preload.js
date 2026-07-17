const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('logs', {
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (patch) => ipcRenderer.invoke('settings:update', patch)
  },

  openExternal: (url) => ipcRenderer.invoke('open-external', url),

  ai: {
    chat: (id, messages) => ipcRenderer.invoke('ai:chat', { id, messages }),
    complete: (messages) => ipcRenderer.invoke('ai:complete', { messages }),
    abort: (id) => ipcRenderer.invoke('ai:abort', id),
    onDelta: (handler) => {
      const listener = (_e, payload) => handler(payload);
      ipcRenderer.on('ai:delta', listener);
      return () => ipcRenderer.removeListener('ai:delta', listener);
    }
  },

  onOpenTab: (handler) => {
    const listener = (_e, url) => handler(url);
    ipcRenderer.on('webview:open-tab', listener);
    return () => ipcRenderer.removeListener('webview:open-tab', listener);
  },

  onShortcut: (handler) => {
    const listener = (_e, name) => handler(name);
    ipcRenderer.on('app:shortcut', listener);
    return () => ipcRenderer.removeListener('app:shortcut', listener);
  },

  apps: {
    install: (info) => ipcRenderer.invoke('app:install', info),
    open: (info) => ipcRenderer.invoke('app:open', info),
    uninstall: (url) => ipcRenderer.invoke('app:uninstall', url)
  },

  onAiLens: (handler) => {
    const listener = (_e, src) => handler(src);
    ipcRenderer.on('ai:lens', listener);
    return () => ipcRenderer.removeListener('ai:lens', listener);
  },
  onTranslateSelection: (handler) => {
    const listener = (_e, text) => handler(text);
    ipcRenderer.on('ai:translate-selection', listener);
    return () => ipcRenderer.removeListener('ai:translate-selection', listener);
  },
  onAskSelection: (handler) => {
    const listener = (_e, text) => handler(text);
    ipcRenderer.on('ai:ask-selection', listener);
    return () => ipcRenderer.removeListener('ai:ask-selection', listener);
  },

  downloads: {
    open: (id) => ipcRenderer.invoke('download:open', id),
    show: (id) => ipcRenderer.invoke('download:show', id),
    history: () => ipcRenderer.invoke('downloads:history'),
    clear: () => ipcRenderer.invoke('downloads:clear'),
    setVerdict: (info) => ipcRenderer.invoke('downloads:setVerdict', info),
    openPath: (p) => ipcRenderer.invoke('path:open', p),
    showPath: (p) => ipcRenderer.invoke('path:show', p),
    vtScan: (p) => ipcRenderer.invoke('file:vtscan', p),
    onStarted: (handler) => {
      const listener = (_e, payload) => handler(payload);
      ipcRenderer.on('download:started', listener);
      return () => ipcRenderer.removeListener('download:started', listener);
    },
    onProgress: (handler) => {
      const listener = (_e, payload) => handler(payload);
      ipcRenderer.on('download:progress', listener);
      return () => ipcRenderer.removeListener('download:progress', listener);
    },
    onDone: (handler) => {
      const listener = (_e, payload) => handler(payload);
      ipcRenderer.on('download:done', listener);
      return () => ipcRenderer.removeListener('download:done', listener);
    }
  }
});
