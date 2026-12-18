// Sends your reply into a project thread the way you would by hand: it opens the thread's page on
// claude.ai in a hidden window (signed in with the same per-account session as the boss panel),
// types the text into that thread's own reply box and presses send. claude.ai then relays it to the
// worker exactly as when you reply in the Claude app, so no extra tokens and no private channel.
// If anything on the page is not where it expects, it sends nothing and shows the window instead,
// with your text already typed, so you can check it and press send yourself.
'use strict';
const { BrowserWindow, clipboard } = require('electron');

const SIGNIN_HOSTS = /^https:\/\/(claude\.ai|accounts\.google\.com|appleid\.apple\.com|login\.microsoftonline\.com)(\/|$)/;

// Runs inside the claude.ai page. A reply only ever goes into a box labelled as the thread's reply
// box. A hire (mode 'hire') goes into the project chat's own message box: a box labelled as a message
// box that is not a thread's reply box or a search field, and only when there is exactly one.
const PAGE = async function (text, mode) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(el).visibility !== 'hidden'; };
  const label = (el) => [el.getAttribute('aria-label'), el.getAttribute('placeholder'), el.getAttribute('data-placeholder'),
    ...[...el.querySelectorAll('[data-placeholder]')].map((n) => n.getAttribute('data-placeholder'))].filter(Boolean).join(' ');
  const read = (el) => (el.tagName === 'TEXTAREA' ? el.value : el.innerText || '').trim();
  const hire = mode === 'hire' || mode === 'hireProbe';
  const isThread = (b) => /\b(reply|thread)\b/i.test(label(b));
  const isChat = (b) => !isThread(b) && !/\b(search|find|filter|rename|title)\b/i.test(label(b)) && /\b(message|chat|ask|claude|project|coordinator|write|talk|help)\b/i.test(label(b));
  let box = null, seen = [];
  for (let i = 0; i < 100 && !box; i++) { // up to 25 s for the app and the thread pane to load
    if (/^\/(login|logout|signup)/.test(location.pathname)) return { ok: false, reason: 'signin' };
    const all = [...document.querySelectorAll('[contenteditable="true"], textarea')].filter(vis);
    seen = all.map((b) => label(b).slice(0, 60) || b.tagName.toLowerCase());
    const fit = all.filter(hire ? isChat : isThread);
    if (fit.length === 1) box = fit[0];
    else await sleep(250);
  }
  if (!box) return { ok: false, reason: 'nobox', seen };
  if (mode === 'probe' || mode === 'hireProbe') return { ok: true, probe: true, seen, box: label(box).slice(0, 80) };
  box.focus();
  if (box.tagName === 'TEXTAREA') {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, text);
    box.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    document.execCommand('selectAll', false);
    document.execCommand('insertText', false, text);
  }
  await sleep(250);
  const want = text.replace(/\s+/g, ' ').trim().slice(0, 40), got = read(box).replace(/\s+/g, ' ');
  if (!got.includes(want)) return { ok: false, reason: 'type', seen };
  if (mode === 'typeOnly') return { ok: false, reason: 'typed', seen };
  // The send button that belongs to this box: the nearest enabled one labelled send / reply.
  let btn = null;
  for (let n = box.parentElement, i = 0; n && i < 8 && !btn; n = n.parentElement, i++) {
    btn = [...n.querySelectorAll('button')].find((b) => !b.disabled && vis(b) && /\b(send|reply)\b/i.test(`${b.getAttribute('aria-label') || ''} ${b.title || ''} ${b.textContent || ''}`));
  }
  if (btn) btn.click();
  else box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
  for (let i = 0; i < 50; i++) { // sent once the box empties
    await sleep(150);
    if (!box.isConnected || !read(box)) return { ok: true, via: btn ? 'button' : 'enter' };
  }
  return { ok: false, reason: 'notsent', seen };
};

class Courier {
  constructor({ log = () => {}, icon } = {}) {
    this.log = log; this.icon = icon;
    this.wins = new Map(); // partition -> BrowserWindow
    this.queue = Promise.resolve();
  }

  // One at a time: a second reply waits for the first.
  send(target, text) {
    const run = () => this.deliver(target, text);
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => {});
    return p;
  }

  win(partition) {
    let w = this.wins.get(partition);
    if (w && !w.isDestroyed()) return w;
    w = new BrowserWindow({
      show: false, width: 1180, height: 860, title: 'Pixel HQ · claude.ai', icon: this.icon, autoHideMenuBar: true,
      webPreferences: { partition, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
    });
    w.webContents.setWindowOpenHandler(({ url }) => (SIGNIN_HOSTS.test(url) ? { action: 'allow' } : { action: 'deny' }));
    w.on('close', (e) => { if (!this.closing) { e.preventDefault(); w.hide(); } });
    this.wins.set(partition, w);
    return w;
  }

  async load(target) {
    const w = this.win(target.partition);
    try {
      await w.loadURL(target.url);
    } catch (e) {
      // A redirect inside the app (for example to the sign-in page) rejects loadURL; the page is still there.
      if (!/ERR_ABORTED/.test(String(e && e.message))) { this.log(`reply: page failed: ${e.message}`); return null; }
    }
    return w;
  }

  // Loads the thread page and reports what it finds. Types nothing, sends nothing.
  probe(target) {
    const run = async () => {
      const w = await this.load(target);
      if (!w) return { ok: false, reason: 'offline' };
      try { return await w.webContents.executeJavaScript(`(${PAGE.toString()})('', ${JSON.stringify(target.mode === 'hire' ? 'hireProbe' : 'probe')})`, true); }
      catch (e) { return { ok: false, reason: 'script', detail: String(e && e.message).slice(0, 200) }; }
    };
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => {});
    return p;
  }

  async deliver(target, text) {
    const t0 = Date.now();
    const w = await this.load(target);
    if (!w) return { ok: false, reason: 'offline' };
    let r;
    // target.mode 'hire': the project chat (a new thread for a hire made in the PM's office).
    const mode = target.mode === 'hire' ? 'hire' : 'send';
    try { r = await w.webContents.executeJavaScript(`(${PAGE.toString()})(${JSON.stringify(text)}, ${JSON.stringify(mode)})`, true); }
    catch (e) { r = { ok: false, reason: 'script', detail: String(e && e.message).slice(0, 200) }; }
    this.log(`${mode === 'hire' ? 'hire' : 'reply'}: ${r.ok ? 'sent' : 'not sent (' + r.reason + ')'} in ${Date.now() - t0} ms${r.seen ? ' boxes=' + JSON.stringify(r.seen) : ''}`);
    if (!r.ok) {
      // Nothing was sent: show the page so you can sign in, or paste and press send yourself.
      clipboard.writeText(text);
      w.show(); w.focus();
    }
    return r;
  }

  // Signed in = claude.ai's own session cookie is in this account's partition. No page load.
  async signedIn(partition) {
    try {
      const { session } = require('electron');
      const c = await session.fromPartition(partition).cookies.get({ url: 'https://claude.ai', name: 'sessionKey' });
      return c.length > 0;
    } catch { return false; }
  }

  // Shows claude.ai's sign-in page for this account. You sign in yourself; the window hides once
  // claude.ai has let you in.
  async showSignIn(partition) {
    const w = this.win(partition);
    if (!w._watchSignIn) {
      w._watchSignIn = true;
      const done = (_e, url) => {
        if (w._signing && /^https:\/\/claude\.ai\/(?!login|logout|signup|magic-link|oauth|api\/)/.test(url)) {
          w._signing = false; this.log('claude.ai sign-in done for ' + partition);
          setTimeout(() => { if (!w.isDestroyed()) w.hide(); }, 1200);
        }
      };
      // claude.ai moves between pages without reloading, so both kinds of navigation count.
      w.webContents.on('did-navigate', done);
      w.webContents.on('did-navigate-in-page', done);
    }
    w._signing = true;
    try { await w.loadURL('https://claude.ai/login'); } catch {}
    w.show(); w.focus();
    return { ok: true };
  }

  dispose() { this.closing = true; for (const w of this.wins.values()) if (!w.isDestroyed()) w.destroy(); }
}

module.exports = { Courier };
