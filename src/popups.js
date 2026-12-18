// Pixel HQ's own notifications: small frameless cards stacked in the top-right corner, with
// their own sound (synthesized in ui/popup.js). They never take focus.
const { BrowserWindow, screen, ipcMain } = require('electron');
const path = require('path');

const W = 400, GAP = 10, MARGIN = 14, MAX = 5;

class Popups {
  constructor({ onOpen, onAction, getVolume }) {
    this.onOpen = onOpen;       // (item) => open its thread / the app
    this.onAction = onAction;   // (id, action) => store action
    this.getVolume = getVolume; // () => 0..1
    this.list = [];             // [{ win, h, payload }]
    ipcMain.on('popup-size', (e, h) => {
      const p = this.list.find(x => x.win.webContents === e.sender);
      if (p) { p.h = Math.min(Math.max(Math.ceil(h), 60), 260); this.layout(); }
    });
    ipcMain.on('popup-close', (e) => this.closeBy(e.sender));
    ipcMain.on('popup-open', (e) => {
      const p = this.list.find(x => x.win.webContents === e.sender);
      if (p) { this.onOpen(p.payload.item); this.close(p); }
    });
    ipcMain.on('popup-action', (e, a) => {
      const p = this.list.find(x => x.win.webContents === e.sender);
      if (p) { this.onAction(p.payload.item.id, a); this.close(p); }
    });
  }

  show(payload) {
    // Same item already on screen: replace its card instead of stacking a second one.
    const same = this.list.find(x => x.payload.item.id === payload.item.id);
    if (same) this.close(same);
    while (this.list.length >= MAX) this.close(this.list[0]);
    const win = new BrowserWindow({
      width: W, height: 120, frame: false, transparent: true, resizable: false, movable: false,
      minimizable: false, maximizable: false, skipTaskbar: true, focusable: false, show: false,
      alwaysOnTop: true, hasShadow: false, backgroundColor: '#00000000',
      webPreferences: { preload: path.join(__dirname, 'popup-preload.js'), contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required' },
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    const p = { win, h: 120, payload };
    this.list.push(p);
    win.loadFile(path.join(__dirname, '..', 'ui', 'popup.html'));
    win.webContents.once('did-finish-load', () => {
      win.webContents.send('popup-data', { ...payload, volume: this.getVolume() });
      this.layout();
      win.showInactive();
    });
    win.on('closed', () => { clearTimeout(p.safety); this.list = this.list.filter(x => x !== p); this.layout(); });
    // Hard stop in case the card's own timer never fires.
    p.safety = setTimeout(() => this.close(p), (payload.duration || 3100) + 3500);
    return p;
  }

  layout() {
    const wa = screen.getPrimaryDisplay().workArea;
    let y = wa.y + MARGIN;
    // Top right, newest on top, older ones pushed down.
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      if (p.win.isDestroyed()) continue;
      p.win.setBounds({ x: wa.x + wa.width - W - MARGIN, y: Math.round(y), width: W, height: p.h });
      y += p.h + GAP;
    }
  }

  closeBy(sender) { const p = this.list.find(x => x.win.webContents === sender); if (p) this.close(p); }
  close(p) { clearTimeout(p.safety); this.list = this.list.filter(x => x !== p); if (!p.win.isDestroyed()) p.win.destroy(); this.layout(); }
  closeAll() { for (const p of [...this.list]) this.close(p); }
}

module.exports = { Popups };
