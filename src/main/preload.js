const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('logs', {
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (patch) => ipcRenderer.invoke('settings:update', patch)
  },

  openExternal: (url) => ipcRenderer.invoke('open-external', url),

  ai: {
    chat: (id, messages) => ipcRenderer.invoke('ai:chat', { id, messages }),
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

  downloads: {
    open: (id) => ipcRenderer.invoke('download:open', id),
    show: (id) => ipcRenderer.invoke('download:show', id),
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
