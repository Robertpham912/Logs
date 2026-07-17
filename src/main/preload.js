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
  }
});
