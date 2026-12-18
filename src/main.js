const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, shell, clipboard, nativeImage, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Store } = require('./store');
const { Reminders } = require('./reminders');
const { startHttp } = require('./mcp');
const { Tunnel } = require('./tunnel');
const { Popups } = require('./popups');
const { OfficeEngine } = require('./office/engine');
const { startOfficeServer } = require('./office/server');
const { Courier } = require('./office/courier');

const NAME = 'Pixel HQ';
// Data folder: "Pixel HQ" for new installs. Pixel HQ grew out of earlier builds that kept their data
// in "Claude Notify"; an install that already has a config there keeps using it, because
// config.json holds the connector secret and a new folder would break every connector URL
// already added to claude.ai.
const DATA_NAME = 'Pixel HQ';
const OLD_DATA = path.join(app.getPath('appData'), 'Claude Notify');
const legacyData = fs.existsSync(path.join(OLD_DATA, 'config.json'));
// Installed builds use the installer's id (its shortcuts carry it); a source checkout that already
// ran under the old id keeps it, so its pinned taskbar icon and shortcuts stay grouped.
const APP_ID = app.isPackaged || !legacyData ? 'com.thenasky.pixelhq' : 'Claude.HQ';
const LEGACY = { appId: 'Claude.Notify', name: 'Claude Notify', shortcuts: ['Claude HQ'] };
// Icons are read by Windows itself (taskbar, shortcuts), which can't look inside app.asar.
const ASSETS = path.join(__dirname, '..', 'assets').replace(/app\.asar([\\/])/, 'app.asar.unpacked$1');
app.setName(NAME);
app.setAppUserModelId(APP_ID);
app.setPath('userData', legacyData ? OLD_DATA : path.join(app.getPath('appData'), DATA_NAME));

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

const dataDir = app.getPath('userData');
const logFile = path.join(dataDir, 'app.log');
function log(s) { try { fs.appendFileSync(logFile, `${new Date().toISOString()} ${s}\n`); } catch {} }

const cfgFile = path.join(dataDir, 'config.json');
let cfg = {};
if (fs.existsSync(cfgFile)) {
  // Never silently replace an existing config: a new secret would break every connector URL.
  try { cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8')); }
  catch (e) { fs.copyFileSync(cfgFile, cfgFile + `.unreadable-${Date.now()}`); log('config unreadable, kept a copy: ' + e.message); }
}
// hostname: your own Cloudflare hostname for the connector (empty = no tunnel). userName: what sessions call you.
// (An existing config keeps the tunnel name it was created with.)
cfg = { notifyStyle: 'custom', volume: 0.7, port: 8790, hostname: '', userName: '', tunnelName: 'pixel-hq', secret: crypto.randomBytes(16).toString('hex'), ...cfg };
function saveCfg() { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 1)); }
saveCfg();
const connectorUrl = () => `https://${cfg.hostname}/mcp/${cfg.secret}`;

const store = new Store(path.join(dataDir, 'state.json'));
let win = null, tray = null, tunnel = null, reminders = null, popups = null, office = null, courier = null;
let tunnelStatus = { state: 'starting', detail: '' };

const KIND_LABEL = { waiting: 'Waiting on you', feedback: 'Needs your eyes', quick: 'Quick answer', stuck: 'STUCK', working: 'Working', done: 'Done', info: 'Message' };

// The old Notify feed (items sessions post through the connector, and their timed reminders): silent
// unless config.json has "legacyFeedPopups": true. The office's own popups come from the sessions'
// real state and replace them; posted items are still kept in the feed.
function toast(item, info = {}) {
  if (!cfg.legacyFeedPopups) return;
  item = store.byId(item.id) || item; // always the item as it is now
  reminders && reminders.notePopup();
  let title, body;
  const meta = [item.project, item.importance !== 'normal' ? item.importance : null, item.size !== 'medium' ? item.size : null, item.model].filter(Boolean).join(' · ');
  if (info.reason === 'critical-nag') {
    title = `You still haven't answered: ${item.title}`;
    body = `${info.others ? `+${info.others} more critical\n` : ''}${item.detail || ''}`;
  } else if (info.reason === 'context') {
    title = `While you're busy: ${KIND_LABEL[item.kind]} · ${item.title}`;
    body = `${meta}${info.others ? `\n+${info.others} more important item(s) waiting` : ''}`;
  } else {
    title = `${info.reminder ? `Reminder (${item.pings}) · ` : ''}${KIND_LABEL[item.kind]} · ${item.title}`;
    body = `${meta}${item.detail ? '\n' + item.detail : ''}`;
  }
  const urgent = item.kind === 'stuck' || item.importance === 'critical' || info.reason === 'critical-nag';
  if (cfg.notifyStyle !== 'windows' && popups) {
    // Own card: the kind is shown as a label, so the title is just the item's title.
    const pTitle = info.reason === 'critical-nag' ? `You still haven't answered: ${item.title}` : info.reason === 'context' ? `While you're busy: ${item.title}` : item.title;
    const extra = info.others ? `+${info.others} more ${info.reason === 'critical-nag' || info.reminder ? 'critical' : 'waiting'}` : '';
    const needs = ['waiting', 'feedback', 'quick', 'stuck'].includes(item.kind) && item.status === 'open';
    const duration = urgent ? 6200 : needs ? 3100 : 1800; // urgent = 2x needs-you; every card closes on its own
    popups.show({ item: { ...item }, title: pTitle, body: item.detail || '', extra, urgent, reminder: !!info.reminder, duration });
    return;
  }
  if (!Notification.isSupported()) return;
  const n = new Notification({
    title: title.slice(0, 120), body: body.slice(0, 300), icon: path.join(ASSETS, `${item.kind}.png`),
    silent: false, timeoutType: urgent ? 'never' : 'default', urgency: urgent ? 'critical' : 'normal',
  });
  n.on('click', () => openItem(item));
  n.show();
}

// Clicking a notification shows the app scrolled to that item (thread links can't be opened reliably).
// An office popup opens the office on that session instead.
function openItem(item) {
  if (item && item.officeId) return openOffice(item.officeId);
  showFeed(item.id);
}

function openOffice(id) {
  showWindow();
  const go = () => win.webContents.executeJavaScript(`window.hq && window.hq.openWorker(${JSON.stringify(id)})`).catch(() => {});
  if (win.webContents.isLoading()) win.webContents.once('did-finish-load', () => setTimeout(go, 800)); else go();
}

// The office noticed a session start needing you: a popup, with no tokens spent by the session.
const OFFICE_KIND = { question: 'waiting', stuck: 'stuck', review: 'feedback' };
const officePopped = new Map(); // session id -> { to, at }
function officeTransitions(list) {
  if (cfg.officePopups === false || !popups) return;
  const now = Date.now();
  const fresh = list.filter((t) => {
    if (!OFFICE_KIND[t.to] || t.from === t.to) return false;
    // question <-> stuck flips on the same session are one event for you.
    if (OFFICE_KIND[t.from] && t.to !== 'question') return false;
    const p = officePopped.get(t.id);
    if (p && p.to === t.to && now - p.at < 10 * 60000) return false;
    return true;
  });
  if (!fresh.length) return;
  for (const t of fresh) officePopped.set(t.id, { to: t.to, at: now });
  // Looking at the office already: it shows them, no need to pop.
  const looking = win && !win.isDestroyed() && win.isVisible() && win.isFocused();
  log(`office popup${looking ? ' (skipped, office in front)' : ''}: ${fresh.map((t) => `${t.from}->${t.to} "${String(t.title).slice(0, 50)}"`).join('; ')}`);
  if (looking) return;
  // The taskbar button flashes until you bring the office up (Windows stops it on focus).
  if (win && !win.isDestroyed() && fresh.some((t) => t.to === 'question' || t.to === 'stuck')) win.flashFrame(true);
  const m = office && office.model;
  const accLabel = (key) => { const a = m && m.accounts.find((x) => x.key === key); return a ? a.label : ''; };
  const floorName = (t) => {
    const a = m && m.accounts.find((x) => x.key === t.account);
    const p = a && a.projects.find((x) => x.id === t.floor);
    return p ? p.name : '';
  };
  const shown = fresh.length > 3 ? fresh.slice(0, 2) : fresh;
  for (const t of shown) {
    const kind = OFFICE_KIND[t.to];
    const item = { id: 'office:' + t.id, officeId: t.id, kind, title: t.title, detail: t.why || '', project: floorName(t), account: accLabel(t.account), importance: 'normal', size: 'medium', status: 'office' };
    reminders && reminders.notePopup();
    if (cfg.notifyStyle === 'windows' && Notification.isSupported()) {
      const n = new Notification({ title: `${KIND_LABEL[kind]} · ${t.title}`.slice(0, 120), body: (t.why || '').slice(0, 300), icon: path.join(ASSETS, `${kind}.png`) });
      n.on('click', () => openOffice(t.id));
      n.show();
    } else popups.show({ item, title: t.title, body: t.why || '', extra: '', urgent: kind === 'stuck', reminder: false, duration: kind === 'stuck' ? 6200 : 4200 });
  }
  if (fresh.length > shown.length) {
    const rest = fresh.length - shown.length;
    popups.show({ item: { id: 'office:more', officeId: fresh[shown.length].id, kind: 'waiting', title: `${rest} more sessions need you`, importance: 'normal', size: 'medium', status: 'office' }, title: `${rest} more sessions need you`, body: `Open ${NAME} and press N to go through them.`, extra: '', urgent: false, duration: 4200 });
  }
}

function openLink(url) { if (/^https?:\/\//.test(url || '')) shell.openExternal(url); }

// Office sessions that need you (?, X, !), plus open feed items.
function officeNeeds() {
  const m = office && office.model;
  if (!m) return 0;
  return m.accounts.reduce((n, a) => n + (a.counts.question || 0) + (a.counts.stuck || 0) + (a.counts.review || 0), 0);
}
function needsCount() { return store.openNeedsMe().length + officeNeeds(); }

function refreshTray() {
  if (!tray) return;
  const n = needsCount();
  tray.setImage(path.join(ASSETS, n ? 'tray-alert.png' : 'tray.png'));
  tray.setToolTip(`${NAME}: ${n} need${n === 1 ? 's' : ''} you · tunnel ${tunnelStatus.state}`);
  // The taskbar button carries the count too.
  if (win && !win.isDestroyed() && process.platform === 'win32' && n !== refreshTray.last) {
    refreshTray.last = n;
    win.setOverlayIcon(n ? badgeIcon(n) : null, n ? `${n} need you` : '');
  }
}

// A 16 px red badge with the count, drawn pixel by pixel (no image files needed).
const DIGITS = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111', '+': '000010111010000' };
function badgeIcon(n) {
  const S = 16, buf = Buffer.alloc(S * S * 4);
  const put = (x, y, r, g, b, a) => { const i = (y * S + x) * 4; buf[i] = Math.round(b * a / 255); buf[i + 1] = Math.round(g * a / 255); buf[i + 2] = Math.round(r * a / 255); buf[i + 3] = a; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const d = Math.hypot(x + 0.5 - 8, y + 0.5 - 8);
    const a = Math.max(0, Math.min(1, 8 - d)) * 255;
    if (a > 0) put(x, y, 229, 72, 77, Math.round(a));
  }
  const text = n > 9 ? '9+' : String(n);
  const k = text.length === 1 ? 2 : 1; // one digit drawn double size
  const w = text.length * 3 * k + (text.length - 1) * k, x0 = Math.floor((S - w) / 2), y0 = Math.floor((S - 5 * k) / 2);
  [...text].forEach((ch, ci) => {
    const g = DIGITS[ch];
    for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (g[r * 3 + c] === '1') {
      for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) put(x0 + ci * 4 * k + c * k + dx, y0 + r * k + dy, 255, 255, 255, 255);
    }
  });
  return nativeImage.createFromBitmap(buf, { width: S, height: S });
}

function pushState() {
  refreshTray();
  if (feedWin && !feedWin.isDestroyed()) feedWin.webContents.send('changed');
}

function showWindow() {
  if (!win || win.isDestroyed()) createWindow();
  win.show(); win.focus();
}

const ICON = path.join(ASSETS, process.platform === 'win32' ? 'hq.ico' : 'hq.png');
const officeUrl = () => `http://127.0.0.1:${cfg.officePort || 8791}/`;

// Main window = the office floor. The old notification feed stays available from the tray.
function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 880, minWidth: 420, minHeight: 480, title: NAME, icon: nativeImage.createFromPath(ICON),
    backgroundColor: '#14151d', autoHideMenuBar: true, show: false,
    // One bar, not two: no title bar of its own; the office's top bar is it (it drags the window, a double
    // click maximizes) and Windows draws its own minimize, maximize and close over the bar's right end, in
    // the bar's colour. The height is the bar's (44px in ui/office/style.css, body.app .top) less its 2px border.
    ...(process.platform === 'darwin' ? {} : { titleBarStyle: 'hidden', titleBarOverlay: { color: '#1b1a24', symbolColor: '#ecebf2', height: 42 } }),
    // webviewTag: the boss panel embeds the project chat from claude.ai (see guardWebviews).
    webPreferences: { contextIsolation: true, nodeIntegration: false, webviewTag: true },
  });
  if (process.platform === 'win32') win.setAppDetails({ appId: APP_ID, appIconPath: path.join(ASSETS, 'hq.ico'), appIconIndex: 0, relaunchCommand: app.isPackaged ? `"${exePath()}"` : `"${process.execPath}" "${app.getAppPath()}"`, relaunchDisplayName: NAME });
  win.loadURL(officeUrl());
  win.webContents.on('did-fail-load', () => setTimeout(() => win && !win.isDestroyed() && win.loadURL(officeUrl()), 1500));
  win.on('close', (e) => { if (!app.isQuitting) { e.preventDefault(); win.hide(); } });
  win.on('focus', () => win.flashFrame(false));
  win.webContents.setWindowOpenHandler(({ url }) => { openAny(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(officeUrl())) { e.preventDefault(); openAny(url); } });
}

let feedWin = null;
function showFeed(focusId) {
  if (!feedWin || feedWin.isDestroyed()) {
    feedWin = new BrowserWindow({
      width: 520, height: 820, minWidth: 380, title: `${NAME} · notifications`, icon: nativeImage.createFromPath(ICON),
      backgroundColor: '#0a0a0a', autoHideMenuBar: true,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
    });
    feedWin.loadFile(path.join(__dirname, '..', 'ui', 'index.html'));
    feedWin.webContents.setWindowOpenHandler(({ url }) => { openLink(url); return { action: 'deny' }; });
  }
  feedWin.show(); feedWin.focus();
  if (focusId) feedWin.webContents.once('did-finish-load', () => feedWin.webContents.send('focus-item', focusId));
}

// http(s) links open in the browser; claude:// links open the thread in the Claude app.
function openAny(url) {
  if (/^https?:\/\//.test(url || '')) shell.openExternal(url);
  else if (/^claude:\/\/claude\.ai\/epitaxy\/(local_[0-9a-f-]+|project\/chan_[A-Za-z0-9]+(\?thread=cmsg_[A-Za-z0-9]+)?)$/.test(url || '')) shell.openExternal(url);
}

// Embedded claude.ai (the boss's project chat): only claude.ai pages, never with Node or a preload,
// one signed-in session per account (partition persist:claude-…). Sign-in popups stay in that
// session; any other link opens in the normal browser.
const CLAUDE_PAGE = /^https:\/\/claude\.ai(\/|$)/;
app.on('web-contents-created', (_e, wc) => {
  wc.on('will-attach-webview', (ev, prefs, params) => {
    delete prefs.preload; prefs.nodeIntegration = false; prefs.contextIsolation = true; prefs.sandbox = true;
    const ok = CLAUDE_PAGE.test(params.src || '') && /^persist:claude-[\w-]+$/.test(params.partition || '');
    log(`project chat ${ok ? 'opened' : 'blocked'}: ${String(params.src || '').replace(/\?.*/, '')}`);
    if (!ok) ev.preventDefault();
  });
  if (wc.getType() !== 'webview') return;
  wc.on('did-finish-load', () => log(`project chat loaded: ${wc.getURL().replace(/\?.*/, '')}`));
  wc.on('did-fail-load', (_e, code, desc, url, main) => { if (main) log(`project chat failed: ${code} ${desc}`); });
  // Where the project chat goes (path and query only), to catch claude.ai changing how threads open.
  wc.on('did-navigate-in-page', (_e, url, main) => { if (main) log(`project chat moved: ${String(url).replace(/^https:\/\/claude\.ai/, '')}`); });
  wc.on('did-navigate', (_e, url) => log(`project chat went: ${String(url).replace(/^https:\/\/claude\.ai/, '')}`));
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\/(claude\.ai|accounts\.google\.com|appleid\.apple\.com|login\.microsoftonline\.com)(\/|$)/.test(url)) {
      return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 720, autoHideMenuBar: true, icon: nativeImage.createFromPath(ICON) } };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });
});

// The real .exe: the portable build runs from a temporary copy, so its shortcuts point at the original.
const exePath = () => process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;

// First run: start with Windows (in the tray), and, when run from source, desktop and Start menu
// shortcuts (an installed build gets those from its installer).
function installShortcuts() {
  if (process.platform !== 'win32' || cfg.hqShortcutsDone) return;
  if (app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: true, name: APP_ID, path: exePath(), args: ['--hidden'] });
    cfg.hqShortcutsDone = true; saveCfg();
    return;
  }
  const dirs = [app.getPath('desktop'), path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs')];
  // A checkout that already has its shortcuts under an earlier name keeps them as they are.
  const has = (n) => dirs.some((d) => fs.existsSync(path.join(d, `${n}.lnk`)));
  if (!LEGACY.shortcuts.some(has)) {
    const opts = { target: process.execPath, args: `"${app.getAppPath()}"`, icon: path.join(ASSETS, 'hq.ico'), iconIndex: 0, appUserModelId: APP_ID, description: `${NAME}: a pixel-art office for your Claude Code agents`, cwd: app.getAppPath() };
    for (const dir of dirs) {
      try { shell.writeShortcutLink(path.join(dir, `${NAME}.lnk`), 'create', opts); } catch (e) { log('shortcut ' + e); }
      // The first version's shortcuts would start the old copy.
      try { fs.rmSync(path.join(dir, `${LEGACY.name}.lnk`), { force: true }); } catch (e) { log('old shortcut ' + e); }
    }
  }
  try { app.setLoginItemSettings({ openAtLogin: false, name: LEGACY.appId }); } catch (e) { log('old login item ' + e); }
  app.setLoginItemSettings({ openAtLogin: true, name: APP_ID, path: process.execPath, args: [app.getAppPath(), '--hidden'] });
  cfg.hqShortcutsDone = true; saveCfg();
}

app.on('second-instance', () => showWindow());

app.whenReady().then(async () => {
  installShortcuts();
  popups = new Popups({ onOpen: openItem, onAction: (id, a) => store.userAction(id, a), getVolume: () => cfg.volume });
  reminders = new Reminders(store, toast);
  store.on('change', pushState);

  try { await startHttp({ store, reminders, notify: toast, log, userName: () => cfg.userName || require('os').userInfo().username }, { port: cfg.port, secret: cfg.secret, secrets: cfg.extraSecrets }); }
  catch (e) { log('http ' + e); tunnelStatus = { state: 'error', detail: `Port ${cfg.port} busy: is another copy running?` }; }

  // The office: reads local session files (no tokens), serves the floor on 127.0.0.1 only.
  try {
    office = new OfficeEngine({ dataDir, log }).start();
    office.on('change', refreshTray);
    office.on('transitions', officeTransitions);
    courier = new Courier({ log, icon: nativeImage.createFromPath(ICON) });
    await startOfficeServer(office, {
      port: cfg.officePort || 8791, log,
      openFile: (f, reveal) => (reveal ? shell.showItemInFolder(f) : shell.openPath(f)),
      sendReply: (target, text) => courier.send(target, text),
      probeReply: (target) => courier.probe(target),
      appSettings: { get: () => settings(), set: (j) => setSettings(j) },
      signIn: { status: (p) => courier.signedIn(p), show: (p) => courier.showSignIn(p) },
      debug: {
        // PNG of the office window, the newest popup, or the reply window.
        shot: async (which) => {
          const w = which === 'popup' ? popups && popups.list.length && popups.list[popups.list.length - 1].win
            : which === 'courier' ? courier && [...courier.wins.values()].find((x) => !x.isDestroyed())
            : win;
          if (!w || w.isDestroyed()) return null;
          const img = await w.webContents.capturePage();
          return img.isEmpty() ? null : img.toPNG();
        },
        // An outline of a claude.ai page as the app's signed-in session sees it (element tree, sizes,
        // landmarks; no text), loaded in a hidden window: for fitting the project chat into the panel.
        // The clickable things in the open project chat (tag, role, link, attribute names, short text):
        // a fixed read-only script, for finding how its thread links work.
        peek: async () => {
          const wcs = require('electron').webContents.getAllWebContents().filter((w) => w.getType() === 'webview' && /^https:\/\/claude\.ai\//.test(w.getURL()));
          const out = [];
          for (const w of wcs) {
            out.push(await w.executeJavaScript(`(() => {
              const root = document.querySelector('.tiles-shell > :first-child') || document.body;
              const els = [...root.querySelectorAll('a, button, [role="button"], [role="link"], [data-thread-id], [data-href]')];
              return { url: location.pathname + location.search, items: els.slice(-60).map((e) => ({
                tag: e.tagName.toLowerCase(), role: e.getAttribute('role') || '', href: e.getAttribute('href') || '',
                attrs: [...e.attributes].map((a) => a.name).filter((n) => n !== 'class' && n !== 'style').join(' '),
                cls: String(e.className || '').slice(0, 60), text: (e.textContent || '').trim().slice(0, 50) })) };
            })()`).catch((e) => ({ error: String(e && e.message) })));
          }
          return out;
        },
        web: async (url, partition, width = 560) => {
          if (!/^https:\/\/claude\.ai\//.test(url) || !/^persist:claude-[\w-]+$/.test(partition)) return null;
          const w = new BrowserWindow({ show: false, width: Math.max(360, Math.min(1600, width | 0)), height: 900, webPreferences: { partition, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
          try {
            await w.loadURL(url);
            await new Promise((r) => setTimeout(r, 16000));
            return await w.webContents.executeJavaScript(`(() => {
              const out = [];
              const walk = (el, d) => {
                if (d > 22 || out.length > 900) return;
                const r = el.getBoundingClientRect();
                if (r.width < 8 || r.height < 8) { for (const c of el.children) walk(c, d); return; }
                const a = el.attributes, attr = [];
                for (const k of ['id', 'role', 'aria-label', 'data-testid', 'contenteditable', 'href']) if (el.getAttribute(k)) attr.push(k + '=' + String(el.getAttribute(k)).slice(0, 60));
                const cls = typeof el.className === 'string' ? el.className.split(/\\s+/).filter(Boolean).slice(0, 6).join('.') : '';
                out.push('  '.repeat(d) + el.tagName.toLowerCase() + (cls ? '.' + cls : '') + (attr.length ? ' [' + attr.join(' ') + ']' : '') + ' ' + Math.round(r.x) + ',' + Math.round(r.y) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
                for (const c of el.children) walk(c, d + 1);
              };
              walk(document.querySelector('.tiles-shell') || document.body, 0);
              return { url: location.href, title: document.title, lines: out };
            })()`, true);
          } finally { if (!w.isDestroyed()) w.destroy(); }
        },
        // Opens a session's (or a project manager's, 'boss:'+id) panel in the window, as a popup click does.
        open: (id) => { if (!/^[\w:-]{1,120}$/.test(id)) return false; openOffice(id); return true; },
        // Shows the popup a session would raise on reaching `to`, without changing anything.
        popup: (id, to) => {
          const m = office && office.model;
          for (const a of (m ? m.accounts : [])) for (const p of a.projects) {
            const w = p.workers.find((x) => x.id === id);
            if (!w) continue;
            officePopped.delete(id);
            const wasFocused = win && win.isFocused();
            if (wasFocused) win.blur();
            officeTransitions([{ id, from: 'working', to, title: w.title, why: w.why, floor: p.id, account: a.key }]);
            return true;
          }
          return false;
        },
      },
    });
  } catch (e) { log('office ' + e.message); }

  tunnel = new Tunnel(cfg, log, dataDir);
  tunnel.on('status', (s) => { tunnelStatus = s; pushState(); });
  tunnel.on('config', saveCfg);
  if (!cfg.hostname) { tunnelStatus = { state: 'off', detail: 'No connector hostname set (config.json "hostname").' }; log('tunnel: off, no hostname set'); }
  else if (tunnelStatus.state !== 'error' && !process.argv.includes('--no-tunnel')) tunnel.start();

  tray = new Tray(path.join(ASSETS, 'tray.png'));
  buildTrayMenu();
  tray.on('click', () => (win && win.isVisible() ? win.hide() : showWindow()));
  refreshTray();

  createWindow();
  if (!process.argv.includes('--hidden')) win.once('ready-to-show', () => win.show());
  applyHotkeys();
});
app.on('will-quit', () => { try { globalShortcut.unregisterAll(); } catch {} });

function buildTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `Open ${NAME}`, click: () => showWindow() },
    { label: 'Next one that needs you', click: () => { showWindow(); win.webContents.executeJavaScript('window.hq && window.hq.openNextNeed()').catch(() => {}); } },
    { label: 'Open in browser', click: () => shell.openExternal(officeUrl()) },
    { label: 'Notification feed', click: () => showFeed() },
    { type: 'separator' },
    { label: 'Copy connector URL', click: () => clipboard.writeText(connectorUrl()) },
    { label: 'Send a test notification', click: () => testToast() },
    { type: 'separator' },
    { label: `${NAME} popups + sound`, type: 'radio', checked: cfg.notifyStyle !== 'windows', click: () => setSettings({ notifyStyle: 'custom' }) },
    { label: 'Windows notifications', type: 'radio', checked: cfg.notifyStyle === 'windows', click: () => setSettings({ notifyStyle: 'windows' }) },
    { label: 'Mute sound', type: 'checkbox', checked: cfg.volume === 0, click: (mi) => setSettings({ volume: mi.checked ? 0 : 0.7 }) },
    { type: 'separator' },
    { label: 'Quit', click: () => { app.isQuitting = true; app.quit(); } },
  ]));
}

// Hotkeys from anywhere in Windows: show/hide the office, and jump to the next one that needs you.
const HOTKEYS = { show: 'Control+Alt+H', next: 'Control+Alt+N' };
let hotkeysOk = null; // null = off, true = registered, string = what failed
function applyHotkeys() {
  globalShortcut.unregisterAll();
  if (cfg.hotkeys === false) { hotkeysOk = null; return; }
  const failed = [];
  const reg = (acc, fn) => { try { if (!globalShortcut.register(acc, fn)) failed.push(acc); } catch (e) { failed.push(acc); } };
  reg(HOTKEYS.show, () => (win && win.isVisible() && win.isFocused() ? win.hide() : showWindow()));
  reg(HOTKEYS.next, () => { showWindow(); win.webContents.executeJavaScript('window.hq && window.hq.openNextNeed()').catch(() => {}); });
  hotkeysOk = failed.length ? `${failed.join(' and ')} is taken by another app` : true;
  if (failed.length) log('hotkeys: ' + hotkeysOk);
}

function setSettings(patch) {
  if (patch.notifyStyle && ['custom', 'windows'].includes(patch.notifyStyle)) cfg.notifyStyle = patch.notifyStyle;
  if (typeof patch.volume === 'number') cfg.volume = Math.min(Math.max(patch.volume, 0), 1);
  if (typeof patch.officePopups === 'boolean') cfg.officePopups = patch.officePopups;
  if (typeof patch.hotkeys === 'boolean' && patch.hotkeys !== (cfg.hotkeys !== false)) { cfg.hotkeys = patch.hotkeys; applyHotkeys(); }
  saveCfg(); buildTrayMenu(); pushState();
  return settings();
}
const settings = () => ({ notifyStyle: cfg.notifyStyle, volume: cfg.volume, officePopups: cfg.officePopups !== false, hotkeys: cfg.hotkeys !== false, hotkeysOk });

function testToast() {
  const { item } = store.upsert({ project: NAME, key: 'test', title: 'Test notification', kind: 'quick', detail: 'Local test from the Test button.', model: 'local' });
  toast(item, { reason: 'new' });
}

ipcMain.handle('state', () => ({ items: store.data.items, feed: store.data.feed.slice(0, 300), tunnel: tunnelStatus, connectorUrl: connectorUrl(), settings: settings(), now: Date.now() }));
ipcMain.handle('settings', (_e, patch) => setSettings(patch || {}));
ipcMain.handle('action', (_e, id, action) => { store.userAction(id, action); return true; });
ipcMain.handle('copy-url', () => { clipboard.writeText(connectorUrl()); return true; });
ipcMain.handle('tunnel-login', () => tunnel && tunnel.login());
ipcMain.handle('test-toast', () => testToast());

app.on('window-all-closed', (e) => e.preventDefault());
app.on('before-quit', () => { app.isQuitting = true; popups && popups.closeAll(); tunnel && tunnel.stop(); office && office.stop(); courier && courier.dispose(); });
