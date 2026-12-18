const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('cn', {
  state: () => ipcRenderer.invoke('state'),
  action: (id, a) => ipcRenderer.invoke('action', id, a),
  copyUrl: () => ipcRenderer.invoke('copy-url'),
  tunnelLogin: () => ipcRenderer.invoke('tunnel-login'),
  testToast: () => ipcRenderer.invoke('test-toast'),
  settings: (patch) => ipcRenderer.invoke('settings', patch),
  onChanged: (f) => ipcRenderer.on('changed', f),
  onFocus: (f) => ipcRenderer.on('focus-item', (_e, id) => f(id)),
});
