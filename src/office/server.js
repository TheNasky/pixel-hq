// Local-only HTTP server for the office UI: 127.0.0.1, never behind the Cloudflare tunnel
// (the tunnel only fronts the Notify MCP server on its own port).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { partitionOf } = require('./engine');

const UI = path.join(__dirname, '..', '..', 'ui', 'office');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };

// Opens a file with its default app, or shows it in Explorer. Electron passes its own shell.
function defaultOpener(file, reveal) {
  const { spawn } = require('child_process');
  if (process.platform === 'win32') spawn('explorer.exe', reveal ? [`/select,${file}`] : [file], { detached: true, stdio: 'ignore' }).unref();
  else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', reveal ? [path.dirname(file)] : [file], { detached: true, stdio: 'ignore' }).unref();
}

// The browser version has no claude.ai window of its own: it hands these to the desktop app.
function toApp(appPort, pathname, j) {
  return new Promise((resolve) => {
    const data = j ? JSON.stringify(j) : '';
    const req = http.request({ host: '127.0.0.1', port: appPort, path: pathname, method: j ? 'POST' : 'GET', headers: j ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}, timeout: 90000 }, (res) => {
      let s = ''; res.on('data', (c) => { s += c; }); res.on('end', () => { try { resolve(JSON.parse(s)); } catch { resolve({ ok: false, reason: 'app' }); } });
    });
    req.on('error', () => resolve({ ok: false, reason: 'noapp' }));
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, reason: 'timeout' }); });
    req.end(data);
  });
}

function startOfficeServer(engine, { port = 8791, log = () => {}, dev = false, openFile = defaultOpener, sendReply = null, probeReply = null, signIn = null, debug = null, appSettings = null, appPort = 8791 } = {}) {
  const clients = new Set();
  if (dev) {
    // Live reload: any change under ui/office reloads open pages.
    let t = null;
    try {
      fs.watch(UI, { recursive: true }, () => {
        clearTimeout(t);
        t = setTimeout(() => { for (const c of clients) c.write('event: reload\ndata: {}\n\n'); }, 120);
      });
    } catch (e) { log('live reload off: ' + e.message); }
  }
  const send = (res, data) => res.write(`data: ${JSON.stringify(data)}\n\n`);
  let last = '';
  engine.on('change', (m) => {
    const s = JSON.stringify(m.accounts) + JSON.stringify(m.health);
    if (s === last) return; // only push real changes
    last = s;
    for (const c of clients) send(c, m);
  });
  engine.on('transitions', (t) => { for (const c of clients) c.write(`event: transitions\ndata: ${JSON.stringify(t)}\n\n`); });

  const srv = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    // Only pages served from this address may talk to it: blocks DNS-rebinding sites, which would
    // otherwise reach 127.0.0.1 under their own name. No CORS headers are ever sent.
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(req.headers.host || '')) { res.writeHead(403); return res.end(); }
    if (url.pathname === '/office/thread') {
      const id = url.searchParams.get('id') || '';
      const num = (k) => { const v = url.searchParams.get(k); return v == null || v === '' ? null : Math.max(0, parseInt(v, 10) || 0); };
      let r = null;
      try { r = engine.readThread(id, { before: num('before'), after: num('after') }); } catch (e) { log('thread ' + e.message); }
      if (!r) { res.writeHead(404, { 'content-type': 'application/json' }); return res.end('{"error":"no transcript for this session"}'); }
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return res.end(JSON.stringify(r));
    }
    if (url.pathname === '/office/thread/image') {
      let im = null;
      try { im = engine.threadImage(url.searchParams.get('id') || '', parseInt(url.searchParams.get('o'), 10), parseInt(url.searchParams.get('n'), 10) || 0); } catch (e) { log('image ' + e.message); }
      if (!im) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': im.type, 'cache-control': 'private, max-age=86400' });
      return res.end(im.data);
    }
    // Checks for the desktop app itself (a picture of a window, a sample popup). Local only, like
    // everything here.
    if (debug && url.pathname === '/office/debug/shot') {
      debug.shot(url.searchParams.get('w') || 'main').then((png) => {
        if (!png) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' }); res.end(png);
      }, () => { res.writeHead(500); res.end(); });
      return;
    }
    if (debug && debug.peek && url.pathname === '/office/debug/peek') {
      debug.peek().then((o) => { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); },
        (e) => { res.writeHead(500); res.end(String(e && e.message)); });
      return;
    }
    if (debug && debug.web && url.pathname === '/office/debug/web') {
      debug.web(url.searchParams.get('url') || '', url.searchParams.get('p') || '', Number(url.searchParams.get('w')) || 560).then((o) => {
        res.writeHead(o ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o));
      }, (e) => { res.writeHead(500); res.end(String(e && e.message)); });
      return;
    }
    if (debug && debug.open && req.method === 'POST' && url.pathname === '/office/debug/open') return body(req, (j) => {
      const ok = debug.open(String(j.id || ''));
      res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok }));
    }, res);
    if (debug && req.method === 'POST' && url.pathname === '/office/debug/popup') return body(req, (j) => {
      const ok = debug.popup(String(j.id || ''), String(j.to || 'question'));
      res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok }));
    }, res);
    if (url.pathname === '/office/signin') {
      // GET: is this account signed in to claude.ai in the app? POST: show its sign-in window.
      const json = (o) => { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      if (req.method === 'GET') {
        const key = url.searchParams.get('account') || '';
        if (!signIn) { toApp(appPort, '/office/signin?account=' + encodeURIComponent(key)).then(json); return; }
        signIn.status(partitionOf(key)).then((v) => json({ signedIn: v, app: true }), () => json({ signedIn: false, app: true }));
        return;
      }
      if (req.method === 'POST') return body(req, (j) => {
        const key = String(j.account || '');
        if (!signIn) { toApp(appPort, '/office/signin', { account: key }).then(json); return; }
        signIn.show(partitionOf(key)).then(json, () => json({ ok: false }));
      }, res);
    }
    if (url.pathname === '/office/reply-probe' && probeReply) {
      // Checks that a worker's reply box can be found on claude.ai. Never types or sends.
      const target = engine.replyTarget(url.searchParams.get('id') || '');
      const out = (o) => { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      if (!target) return out({ ok: false, reason: 'nochannel' });
      probeReply(target).then(out, (e) => out({ ok: false, reason: 'error', detail: e.message }));
      return;
    }
    if (url.pathname === '/office/settings') {
      // The office's own settings, plus the desktop app's (popups, sound) when this is the app.
      const json = (o) => { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      const appPart = async () => {
        if (appSettings) return { ...appSettings.get(), app: true };
        const r = await toApp(appPort, '/office/settings');
        if (!r || r.ok === false) return { app: false };
        return { officePopups: r.officePopups, volume: r.volume, notifyStyle: r.notifyStyle, hotkeys: r.hotkeys, hotkeysOk: r.hotkeysOk, app: true };
      };
      const get = async () => ({ ...(await appPart()), cafeteriaMin: engine.cfg.cafeteriaMin, stuckMin: engine.cfg.stuckMin });
      if (req.method === 'GET') { get().then(json); return; }
      if (req.method === 'POST') return body(req, async (j) => {
        engine.setSettings(j);
        // The desktop app keeps popups and sound; the browser version passes everything on to it.
        if (appSettings) appSettings.set(j); else await toApp(appPort, '/office/settings', j);
        json(await get());
      }, res);
    }
    if (url.pathname === '/office/activity') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return res.end(JSON.stringify({ events: engine.activity(Number(url.searchParams.get('since')) || 0), seenAt: (engine.cfg.prefs && engine.cfg.prefs.activitySeenAt) || 0 }));
    }
    if (url.pathname === '/office/state') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify(engine.model)); }
    // The cast: every persona, with where they are now (working: floor and seat; idle; free) and their jobs.
    if (url.pathname === '/office/cast' && req.method === 'GET') {
      let r; try { r = engine.castList(); } catch (e) { log('cast ' + e.message); r = { error: e.message }; }
      res.writeHead(r.error ? 500 : 200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return res.end(JSON.stringify(r));
    }
    if (url.pathname === '/office/cast/edit' && req.method === 'POST') return body(req, (j) => {
      // { id, name?, bio?, quirk?, tier?: {model, band, robot?}, look?: {...} | null, vip? }
      const id = String(j.id || '');
      const ok = /^[a-z][a-z0-9]{1,15}$/.test(id) && engine.editPersona(id, {
        name: typeof j.name === 'string' ? j.name : undefined, bio: typeof j.bio === 'string' ? j.bio : undefined,
        quirk: typeof j.quirk === 'string' ? j.quirk : undefined, tier: j.tier && typeof j.tier === 'object' ? j.tier : undefined,
        look: lookOf(j.look), vip: typeof j.vip === 'boolean' ? j.vip : undefined,
      });
      res.writeHead(ok ? 200 : 404, { 'content-type': 'application/json' });
      res.end(JSON.stringify(ok ? { ok: true, persona: engine.persona(id) } : { ok: false, reason: 'nopersona' }));
    }, res);
    if (url.pathname === '/office/hire-probe' && probeReply) {
      // Checks that the project chat's message box can be found on claude.ai. Never types or sends.
      const out = (o) => { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      const f = url.searchParams.get('floor') || '';
      const acc = engine.model && engine.model.accounts.find((a) => a.projects.some((p) => p.id === f));
      if (!acc || !/^chan_/.test(f) || f === 'chan_unknown') return out({ ok: false, reason: 'nochannel' });
      probeReply({ ...engine.hireTarget(acc, { id: f }), mode: 'hire' }).then(out, (e) => out({ ok: false, reason: 'error', detail: e.message }));
      return;
    }
    if (req.method === 'POST' && url.pathname === '/office/hire') {
      // A hire types a brief into the project chat on claude.ai, so only this app's own pages may ask.
      const origin = req.headers.origin;
      if (origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin)) { res.writeHead(403); return res.end(); }
      return body(req, async (j) => {
        // { floorId, personaId?, tier?: {model, band, robot?}, brief }: personaId, or a tier for someone new.
        const out = (code, o) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
        const floorId = String(j.floorId || '');
        const h = engine.hire(floorId, { personaId: j.personaId ? String(j.personaId) : null, tier: j.tier, brief: typeof j.brief === 'string' ? j.brief : '' });
        if (!h.ok) return out(h.reason === 'empty' ? 400 : 200, h);
        let r;
        try { r = sendReply ? await sendReply(h.target, h.text) : await toApp(appPort, '/office/hire', { floorId, personaId: h.personaId, brief: j.brief }); }
        catch (e) { log('hire ' + e.message); r = { ok: false, reason: 'error' }; }
        r = r || { ok: false, reason: 'error' };
        log(`hire on ${floorId}: ${h.persona.name} ${r.ok ? 'sent' : 'not sent (' + r.reason + ')'}`);
        out(200, { ok: !!r.ok, reason: r.ok ? undefined : r.reason, persona: h.persona, held: h.held });
      }, res);
    }
    if (url.pathname === '/office/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      clients.add(res); if (engine.model) send(res, engine.model);
      const ka = setInterval(() => res.write(': ka\n\n'), 20000);
      req.on('close', () => { clients.delete(res); clearInterval(ka); });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/office/reply') {
      // Text typed here ends up in an agent's thread, so only this app's own pages may send it.
      const origin = req.headers.origin;
      if (origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin)) { res.writeHead(403); return res.end(); }
      return body(req, async (j) => {
        const out = (code, o) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
        const text = typeof j.text === 'string' ? j.text.trim() : '';
        if (!j.id || !text || text.length > 20000) return out(400, { ok: false, reason: 'empty' });
        const target = engine.replyTarget(String(j.id));
        if (!target) return out(200, { ok: false, reason: 'nochannel' });
        let r;
        try { r = sendReply ? await sendReply(target, text) : await toApp(appPort, '/office/reply', { id: j.id, text }); }
        catch (e) { log('reply ' + e.message); r = { ok: false, reason: 'error' }; }
        if (r && r.ok) engine.noteReply(String(j.id), text);
        out(200, r || { ok: false, reason: 'error' });
      }, res);
    }
    // Voice typing: Windows dictation opens over the reply box that has the focus (this PC's pages only).
    if (req.method === 'POST' && url.pathname === '/office/dictate') {
      const origin = req.headers.origin;
      if (origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin)) { res.writeHead(403); return res.end(); }
      const d = require('./dictate'); if (url.searchParams.get('warm')) d.warm(); const ok = url.searchParams.get('warm') ? true : d.dictate();
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return res.end(JSON.stringify({ ok }));
    }
    if (req.method === 'POST' && url.pathname.startsWith('/office/')) return body(req, (j) => {
      if (url.pathname === '/office/seen' && j.id) engine.markSeen(String(j.id));
      else if (url.pathname === '/office/dismiss' && j.id) engine.dismiss(String(j.id), !!j.undo);
      else if (url.pathname === '/office/project-name' && j.id) engine.setProjectName(String(j.id), j.name || '');
      else if (url.pathname === '/office/prefs' && j && typeof j === 'object') {
        // A look: avatar-editor indexes (small numbers or short strings), nothing else.
        const look = (o) => (o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).filter(([k, v]) => /^[a-z]{1,12}$/i.test(k) && (typeof v === 'number' || (typeof v === 'string' && v.length < 40)))) : null);
        const patch = {};
        if (look(j.me)) patch.me = look(j.me);
        // Each floor's boss, in your own design: { floorId: look | null (back to the default) }.
        if (j.bosses && typeof j.bosses === 'object') {
          const b = { ...((engine.cfg.prefs && engine.cfg.prefs.bosses) || {}) };
          for (const [k, v] of Object.entries(j.bosses)) if (/^[\w-]{1,64}$/.test(k)) { if (v === null) delete b[k]; else if (look(v)) b[k] = look(v); }
          patch.bosses = b;
        }
        if (Object.keys(patch).length) engine.setPrefs(patch);
      } else if (url.pathname === '/office/person' && j.id) {
        // Your edits to one agent: { id, name?, role?, look? (null = back to the generated look), vip? }.
        // id: a session id, or 'boss:'+floorId for a project manager. Name, look and VIP are the persona's.
        engine.editPerson(String(j.id), { name: typeof j.name === 'string' ? j.name : undefined, role: typeof j.role === 'string' ? j.role : undefined, look: lookOf(j.look), vip: typeof j.vip === 'boolean' ? j.vip : undefined });
      } else if (url.pathname === '/office/open' && j.id) {
        let f = null;
        try { f = engine.sentFile(String(j.id), parseInt(j.o, 10), parseInt(j.n, 10) || 0); } catch (e) { log('open ' + e.message); }
        if (!f) { res.writeHead(404, { 'content-type': 'application/json' }); return res.end('{"error":"That file is no longer there."}'); }
        try { openFile(f, !!j.reveal); } catch (e) { log('open ' + e.message); }
      }
      else { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}');
    }, res);
    let p = url.pathname === '/' ? '/index.html' : url.pathname;
    const file = path.normalize(path.join(UI, p));
    if (!file.startsWith(UI)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
      res.end(buf);
    });
  });
  return new Promise((resolve, reject) => {
    srv.once('error', reject);
    srv.listen(port, '127.0.0.1', () => { log(`office on http://127.0.0.1:${port}`); resolve(srv); });
  });
}

// A look from the avatar editor: small integer indexes only. null = back to the generated look.
function lookOf(l) {
  if (l === null) return null;
  if (!l || typeof l !== 'object') return undefined;
  return Object.fromEntries(Object.entries(l).filter(([k, v]) => /^[a-z]{1,12}$/i.test(k) && Number.isInteger(v) && v >= 0 && v < 100).slice(0, 16));
}

function body(req, cb, res) {
  // Same-origin only: a page on another site cannot post JSON here without CORS preflight passing.
  if (!/^application\/json/.test(req.headers['content-type'] || '')) { res.writeHead(415); return res.end(); }
  let s = '';
  req.on('data', (c) => { s += c; if (s.length > 1e5) req.destroy(); });
  req.on('end', () => { let j = {}; try { j = JSON.parse(s || '{}'); } catch {} cb(j); });
}

module.exports = { startOfficeServer };
