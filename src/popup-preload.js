const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('pop', {
  onData: (f) => ipcRenderer.on('popup-data', (_e, d) => f(d)),
  size: (h) => ipcRenderer.send('popup-size', h),
  close: () => ipcRenderer.send('popup-close'),
  open: () => ipcRenderer.send('popup-open'),
  action: (a) => ipcRenderer.send('popup-action', a),
});
