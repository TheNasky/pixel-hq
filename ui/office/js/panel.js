// The side panel. For a worker: its thread as the Claude app shows it (your messages on the right,
// its replies, its checklist), read live from the transcript; "Details" adds every step, report to
// the boss and internal note. For the boss: the project chat itself (claude.ai, inside the desktop
// app). Built once per open and updated in place, so scrolling, open sections and text selection
// survive the live updates.
import { md, plain, esc } from './md.js';
import { makeLook, lookFor, bossLook, meLook, portraitUrl, sprite, STYLES, HAIRS, SKINS, TOPS, TOP_KINDS, EXTRAS, ACCS } from './chibi.js';
import { STATE, ago, folderOf } from './states.js';
import { Finder } from './find.js';
import { textSize } from './textsize.js';

const POSE_FOR = { working: ['type', 'left'], question: ['raise', 'open'], review: ['hold', 'happy'], stuck: ['slump', 'frown'], done: ['rest', 'happy'], cafeteria: ['sip', 'happy'], alumni: ['idle', 'normal'] };
const IS_ELECTRON = /Electron\//.test(navigator.userAgent);
// The project page on claude.ai, cut down to the coordinator's own chat: no claude.ai sidebar, no
// threads side panel (the office is where the threads are), no project title bar (our own slim header
// above it has the name and a "···" menu). Matched by role and label, not class names.
// Runs inside the claude.ai page: a click on a thread link is reported (console) instead of followed.
// claude.ai's thread links are spans with data-line-thread ("Title — Needs attention"), "View thread"
// buttons (described by the title), plain mentions of a thread's title, and links with ?thread=.
// A click the office can't place is let through (__phqPass) so claude.ai still opens it.
const THREAD_HOOK = `(() => { if (window.__phqHook) return; window.__phqHook = 1;
  document.addEventListener('click', (e) => {
    if (window.__phqPass) { window.__phqPass = 0; return; }
    const t = e.target && e.target.closest ? e.target : null; if (!t) return;
    let id = '', title = '', el = null;
    const a = t.closest('a[href*="thread="]');
    if (a) { el = a; try { id = new URL(a.href, location.href).searchParams.get('thread') || ''; } catch {} }
    const line = !el && t.closest('[data-line-thread]');
    if (line) { el = line; const v = line.getAttribute('data-line-thread') || ''; if (/^[\\w-]{6,}$/.test(v)) id = v; title = line.textContent; }
    const vb = !el && t.closest('button');
    if (vb && /^\\s*View thread\\s*$/.test(vb.textContent || '')) { el = vb; const d = document.getElementById(vb.getAttribute('aria-describedby') || ''); title = d ? d.textContent : ''; }
    const sp = !el && t.closest('[role="button"]');
    if (sp && (window.__phqTitles || []).includes((sp.textContent || '').trim().toLowerCase())) { el = sp; title = sp.textContent; }
    if (!el || (!id && !title)) return;
    if (!el.id) el.id = 'phq' + Math.random().toString(36).slice(2);
    e.preventDefault(); e.stopImmediatePropagation();
    console.log('pixelhq:open:' + JSON.stringify({ id, title: String(title || '').replace(/[\\u0000-\\u001f\\ue000-\\uf8ff]/g, '').trim().slice(0, 200), el: el.id }));
  }, true); })()`;
const BOSS_CSS = `
aside[aria-label="Sidebar"], [role="separator"][aria-label="Resize sidebar"], button[aria-label*="idebar"],
button[aria-label^="Toggle side panel"], .tiles-shell > :not(:first-child), .dframe-pane:not(.dframe-pane-primary),
[role="toolbar"][aria-label="Page tools"], header:has(> [role="toolbar"][aria-label="Page tools"]), .epitaxy-titlebar { display: none !important; }`;

const timeOf = (t) => (t ? new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
function dayOf(t) {
  const d = new Date(t), now = new Date();
  const k = (x) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (k(d) === k(now)) return 'Today';
  if (k(d) === k(y)) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
}
const tilde = (p) => String(p || '').replace(/^[A-Za-z]:\\Users\\[^\\]+/, '~');

export function toast(text) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.textContent = text; t.classList.add('on');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 3200);
}
function openLink(href) { const a = document.createElement('a'); a.href = href; a.rel = 'noreferrer'; document.body.appendChild(a); a.click(); a.remove(); }

// ---------- thread: events -> groups ----------
function keyEvents(evs) {
  const n = new Map();
  for (const e of evs) { const c = n.get(e.o) || 0; e.k = `${e.o}.${c}`; n.set(e.o, c + 1); }
  return evs;
}

function buildGroups(evs) {
  const groups = [];
  const seenCid = new Set();
  const byTool = new Map();
  let last = null;
  const push = (g) => { groups.push(g); last = g; return g; };
  for (const e of evs) {
    if (e.t === 'msg') {
      if (e.cid) { if (seenCid.has(e.cid)) continue; seenCid.add(e.cid); }
      const g = { k: 'msg', key: e.k, at: e.at, e, imgs: [] };
      if (e.who === 'you' && last && last.k === 'imgs' && last.o === e.o) { g.imgs = last.imgs; groups.pop(); }
      push(g);
    } else if (e.t === 'img') {
      if (last && last.k === 'msg' && last.e.who === 'you' && last.e.o === e.o) last.imgs.push(e.n);
      else if (last && last.k === 'imgs' && last.o === e.o) last.imgs.push(e.n);
      else push({ k: 'imgs', key: e.k, at: e.at, o: e.o, imgs: [e.n] });
    } else if (e.t === 'tool') {
      if (e.special === 'plan') { if (e.plan && e.plan.items && e.plan.items.length) push({ k: 'plan', key: e.k, at: e.at, e }); continue; }
      if (e.special) { const g = push({ k: e.special, key: e.k, at: e.at, e, answer: null }); byTool.set(e.id, g); continue; }
      const g = last && last.k === 'steps' ? last : push({ k: 'steps', key: e.k, at: e.at, steps: [] });
      const st = { e, res: null };
      g.steps.push(st); g.end = e.at;
      byTool.set(e.id, st);
    } else if (e.t === 'res') {
      const x = byTool.get(e.id);
      if (!x) continue;
      if (x.k === 'ask') x.answer = e.text; else x.res = e;
    } else if (e.t === 'sys' || e.t === 'div' || e.t === 'compact') {
      push({ k: e.t, key: e.k, at: e.at, e });
    }
  }
  return groups;
}

// What the Claude app itself shows: people's messages, the worker's replies (in a project thread,
// only what it posted), questions, files, pictures and its wrap-up.
function simpleGroups(groups) {
  const posted = groups.some((g) => g.k === 'msg' && g.e.posted);
  return groups.filter((g) => {
    if (g.k === 'msg') return g.e.who !== 'claude' || !posted || g.e.posted;
    if (g.k === 'sys') return g.e.err || /stopped/i.test(g.e.text);
    return ['imgs', 'ask', 'files', 'wrap', 'widget'].includes(g.k);
  });
}

// ---------- the panel ----------
export class Panel {
  constructor(root, { getWorker, getFloor, getAccount, getPrefs, getNeeds, getRoles, openNext, openThread, floorTitles, onClose, post, side = 'right', isFocus, blank }) {
    this.openThread = openThread || (() => false);
    this.floorTitles = floorTitles || (() => []);
    // Focus mode: no close button, and closing leaves a calm empty column (blank() gives its html).
    this.isFocus = isFocus || (() => false); this.blank = blank || (() => '');
    // The "···" menu closes on any click outside it.
    document.addEventListener('click', (e) => { const m = this.$('pmenu'); if (m && !m.hidden && !(e.target.closest && e.target.closest('.pmenu, [data-act="menu"]'))) m.hidden = true; });
    // Get the voice-typing helper ready as the pointer nears the mic, so the press answers at once.
    root.addEventListener('pointerover', (e) => { if (!this.micWarm && e.target.closest && e.target.closest('.mic')) { this.micWarm = true; fetch('/office/dictate?warm=1', { method: 'POST' }).catch(() => {}); } });
    // Two of these: the coordinator's chat docks on the left, a thread on the right, side by side.
    this.side = side; this.wvar = side === 'left' ? '--bw' : '--pw'; this.wkey = side === 'left' ? 'hq.bw' : 'hq.pw'; this.bodyClass = side === 'left' ? 'boss-open' : 'panel-open';
    this.getRoles = getRoles || (() => []);
    Object.assign(this, { root, getWorker, getFloor, getAccount, getPrefs, getNeeds: getNeeds || (() => []), openNext: openNext || (() => false), onClose, post });
    this.id = null; this.t = null; this.timer = null; this.tab = 'thread';
    this.details = localStorage.getItem('hq.details') === '1';
    this.open = new Set(JSON.parse(sessionStorage.getItem('hq.open') || '[]'));
    root.addEventListener('toggle', (e) => {
      const d = e.target.closest && e.target.closest('details[data-d]');
      if (!d) return;
      if (d.open) this.open.add(d.dataset.d); else this.open.delete(d.dataset.d);
      sessionStorage.setItem('hq.open', JSON.stringify([...this.open].slice(-300)));
    }, true);
    root.addEventListener('click', (e) => this.onClick(e));
    // the person behind the thread: their name and role are yours to change
    root.addEventListener('change', (e) => {
      const el = e.target.closest('[data-r="pname"],[data-r="prole"]');
      const w = el && this.id && this.getWorker(this.id);
      if (!w || !w.person) return;
      if (el.dataset.r === 'pname') { const name = el.value.trim().slice(0, 24); if (!name) { el.value = w.person.name; return; } w.person.name = name; this.post('/office/person', { id: w.id, name }); }
      else { w.person.role = el.value; w.person.roleLabel = el.selectedOptions[0].textContent; this.post('/office/person', { id: w.id, role: el.value }); this.redrawPeople(); }
    });
    root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-r="pname"]')) { e.preventDefault(); e.target.blur(); } });
    root.addEventListener('input', (e) => { if (e.target.matches('[data-r="listq"]')) { this.listQ = e.target.value; this.listMax = 40; this.relist(); } });
    root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && e.target.matches('textarea[data-r="reply"]')) { e.preventDefault(); this.sendReply(); } });
    this.initResize();
    this.finder = new Finder(this);
  }

  me() { return meLook(this.getPrefs() || {}); } // you, the Boss: your avatar with its crown

  // After a look, role or boss change made here: show it on the floor and in the thread at once.
  redrawPeople() {
    const o = window.hq && window.hq.office;
    if (o && o.floor) { o.prefs = this.getPrefs(); o.update(o.floor); }
    const h = this.$('head'); if (h) h._html = null;
    if (this.t) { this.t.nodes.clear(); const tl = this.$('tl'); if (tl) tl.innerHTML = ''; this.renderThread(false); }
    this.refresh();
  }

  // ----- lifecycle -----
  show(id) {
    if (this.id === id) { this.refresh(); return; }
    if (this.finder) this.finder.close();
    this.id = id; this.t = null; this.tab = 'thread'; this.pending = []; this.listQ = ''; this.listMax = 40;
    this.root.hidden = false;
    document.body.classList.add(this.bodyClass);
    const w = this.getWorker(id);
    if (!w) return this.close();
    this.root.classList.toggle('boss', !!w.isBoss);
    this.root.innerHTML = w.isBoss ? this.bossSkeleton(w.floor) : this.skeleton();
    const web = w.isBoss && this.$('web');
    if (web) {
      web.addEventListener('dom-ready', () => { try { web.insertCSS(BOSS_CSS).catch(() => {}); web.setZoomFactor(textSize()); } catch {} });
      // The chat stays the coordinator's: a thread clicked in it opens in the office's right panel.
      // Only links you click: the page's own moves while it loads are left alone, and it never loops.
      let readyAt = 0, lastJump = 0;
      const home = web.getAttribute('src') || '';
      const chan =(/\/project\/([\w-]+)/.exec(home) || [])[1] || '';
      const goHome = () => { try { web.loadURL(chatUrl || home); } catch {} };
      // Thread links are caught before claude.ai handles them (it would swap the chat for the thread).
      web.addEventListener('dom-ready', () => { web.executeJavaScript(THREAD_HOOK).catch(() => {}); });
      web.addEventListener('console-message', (e) => {
        const m = /^pixelhq:open:(\{.*\})$/.exec(e.message || '');
        if (!m) return;
        let j = {}; try { j = JSON.parse(m[1]); } catch { return; }
        lastJump = Date.now();
        // Opened in the middle column; one the office doesn't have is let through to claude.ai.
        if (!this.openThread(j.id, j.title)) web.executeJavaScript(`window.__phqPass = 1; document.getElementById(${JSON.stringify(String(j.el || ''))})?.click();`).catch(() => {});
      });
      // The thread titles on this floor, so plain mentions of one are caught too.
      const titles = () => { try { web.executeJavaScript(`window.__phqTitles = ${JSON.stringify(this.floorTitles ? this.floorTitles() : [])};`).catch(() => {}); } catch {} };
      web.addEventListener('dom-ready', titles);
      clearInterval(this._titlesTimer);
      this._titlesTimer = setInterval(() => { if (web.isConnected) titles(); else clearInterval(this._titlesTimer); }, 15000);
      // Away from the chat (a thread, the threads list): a button brings it back.
      const back = document.createElement('button');
      back.className = 'pmback'; back.hidden = true; back.textContent = '↩ Back to the coordinator chat';
      back.addEventListener('click', goHome);
      this.root.appendChild(back);
      let chatUrl = '';
      const track = (u) => { try { const x = new URL(u); back.hidden = !chatUrl || (x.origin + x.pathname + x.search) === chatUrl; } catch {} };
      web.addEventListener('did-navigate', (e) => track(e.url));
      web.addEventListener('did-finish-load', () => {
        readyAt = Date.now();
        try { const x = new URL(web.getURL()); if (!chatUrl && chan && x.pathname.endsWith('/' + chan) && !x.search.includes('thread=')) chatUrl = x.origin + x.pathname + x.search; } catch {}
        track(web.getURL());
      });
      web.addEventListener('did-navigate-in-page', (e) => {
        if (!e.isMainFrame) return;
        track(e.url);
        if (!readyAt || Date.now() - readyAt < 4000 || Date.now() - lastJump < 2000) return;
        const m = /[?&]thread=([\w-]+)/.exec(e.url || '');
        if (m && this.openThread(m[1])) { lastJump = Date.now(); goHome(); }
      });
    }
    if (w.isBoss) this.learnName(w.floor);
    this.refresh();
    if (!w.isBoss) this.loadLatest();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.poll(), 2000);
    // Reading something it finished counts as seen, like opening a thread in the Claude app: after
    // a few seconds with it open, its "!" clears and it heads for the break room.
    clearTimeout(this.seenTimer);
    if (!w.isBoss && ['review', 'done'].includes(w.state)) {
      this.seenTimer = setTimeout(() => {
        const now = this.getWorker(id);
        if (this.id === id && now && ['review', 'done'].includes(now.state) && !document.hidden) this.post('/office/seen', { id });
      }, 6000);
    }
  }

  close() {
    clearInterval(this.timer); clearTimeout(this.seenTimer);
    if (this.finder) this.finder.close();
    this.id = null; this.t = null;
    const blank = this.blank();
    if (blank) { this.root.hidden = false; this.root.classList.remove('boss'); this.root.innerHTML = `<div class="pblank">${blank}</div>`; }
    else { this.root.hidden = true; this.root.innerHTML = ''; document.body.classList.remove(this.bodyClass); }
    this.onClose && this.onClose();
  }

  refresh() {
    if (!this.id) return;
    const w = this.getWorker(this.id);
    if (!w) return;
    if (w.isBoss) return this.renderBoss(w.floor);
    this.renderHead(w);
    this.renderNeeds(w);
    this.renderPlan(w);
    this.renderInfo(w);
    this.renderActivity(w);
    this.renderFoot(w);
    if (this.pending && this.pending.length) this.renderPending();
    if (this.t && w.lastActivityAt > (this.t.seenActivity || 0)) { this.t.seenActivity = w.lastActivityAt; this.poll(true); }
  }

  skeleton() {
    return `
      <div class="pgrip" title="Drag to resize"></div>
      <header class="ph cl" data-r="head"></header>
      <div class="pmenu" data-r="pmenu" hidden></div>
      <div class="pedit" data-r="pedit" hidden></div>
      <div class="pbody" data-r="body">
        <div class="pane thread" data-pane="thread">
          <div class="tl-top" data-r="top"></div>
          <div class="workin" data-r="workin"></div>
          <div data-r="plan"></div>
          <div class="tl" data-r="tl"><div class="tl-loading">Reading the thread…</div></div>
          <div data-r="pending"></div>
          <div data-r="activity"></div>
        </div>
        <div class="pane side" data-pane="task" hidden><button class="pback" data-tab="thread">‹ Back to the thread</button><div data-r="task"></div></div>
        <div class="pane side" data-pane="info" hidden><button class="pback" data-tab="thread">‹ Back to the thread</button><div data-r="info"></div></div>
      </div>
      <footer class="pfoot" data-r="foot">
        <button class="jump" data-r="jump" data-act="jump" title="Jump to the newest" aria-label="Jump to the newest" hidden><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 3v10M3.5 8.5 8 13l4.5-4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <div class="fneeds" data-r="needs"></div>
        <div class="reply"><textarea data-r="reply" rows="1" placeholder="Reply…"></textarea><button class="mic" data-act="mic" title="Speak your reply (Windows voice typing, or Win+H in the box). Enter sends." aria-label="Speak your reply"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="5.5" y="1.5" width="5" height="8.5" rx="2.5" fill="currentColor"/><path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.5M5.5 14.5h5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg></button><button class="send" data-act="send" title="Send (Enter)" aria-label="Send"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>
        <div class="rfoot"><span class="rhint" data-r="rhint"></span><span class="rmodel" data-r="rmodel"></span></div>
      </footer>`;
  }
  showTab(tab) {
    this.tab = tab;
    this.root.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== tab; });
    const j = this.$('jump'); if (j) j.hidden = true;
    const b = this.$('body'); if (b && tab !== 'thread') b.scrollTop = 0;
  }
  $(r) { return this.root.querySelector(`[data-r="${r}"]`); }
  set(r, html) { const el = this.$(r); if (el && el._html !== html) { el.innerHTML = html; el._html = html; } return el; }

  // ----- header -----
  renderHead(w) {
    const s = STATE[w.state] || STATE.working;
    const pose = POSE_FOR[w.state] || POSE_FOR.working;
    // One slim bar, like claude.ai's: who, the thread and its state; the rest is in "···". The model is
    // under the reply box.
    const live = w.live && w.live.alive && w.live.status === 'busy' ? ' · live' : '';
    const p = w.person;
    this.set('head', `
      <img class="pav" src="${portraitUrl(lookFor(w), pose[0], pose[1])}" alt="" title="${p ? esc(p.name + (p.roleLabel ? ' · ' + p.roleLabel : '')) : ''}">
      <div class="pnt" title="${esc(w.title)}">${p ? `<b>${esc(p.name)}</b><span class="psep">-</span>` : ''}<span class="ptt">${esc(w.title)}</span></div>
      <button class="pdots" data-act="menu" title="More" aria-label="More" aria-haspopup="menu">···</button>
      <span class="pfill"></span>
      <span class="pst ${w.state}" title="${esc(s.label)} · ${esc(ago(w.lastActivityAt))}${live}"><i></i>${esc(STATE_WORD[w.state] || s.short || s.label)}</span>
      ${this.isFocus() ? '' : '<button class="x" data-act="close" title="Close (Esc)">✕</button>'}`);
  }

  // The "···" menu: everything the header no longer shows.
  menuHtml(w) {
    const others = this.getNeeds().filter((x) => x.id !== w.id);
    const canSee = ['review', 'done'].includes(w.state), canDismiss = ['question', 'stuck'].includes(w.state);
    const plan = this.t && this.t.plan && this.t.plan.items && this.t.plan.items.length;
    return `
      <button class="mi2" data-act="details" role="menuitemcheckbox" aria-checked="${this.details}"><span>Details: steps and thinking</span><i class="sw2 ${this.details ? 'on' : ''}"></i></button>
      <button class="mi2" data-tab="task"><span>Checklist${plan ? ` <small>${this.t.plan.items.filter((x) => x.status === 'completed').length}/${plan}</small>` : ''}</span></button>
      <button class="mi2" data-tab="info"><span>Info</span></button>
      ${w.person ? '<button class="mi2" data-act="pedit"><span>Edit agent</span><small>name, role, look</small></button>' : ''}
      <hr>
      <button class="mi2" data-act="next" ${others.length ? '' : 'disabled'}><span>Next one that needs you</span><small>${others.length ? others.length + ' · N' : 'none'}</small></button>
      <a class="mi2" href="${esc(w.link)}"><span>Open in Claude</span></a>
      ${w.dismissedFrom ? '<button class="mi2" data-act="undismiss"><span>Undo dismiss</span></button>'
        : canDismiss ? '<button class="mi2" data-act="dismiss"><span>Dismiss</span><small>to the break room</small></button>'
        : canSee ? '<button class="mi2" data-act="seen"><span>Mark as seen</span></button>' : ''}`;
  }
  // Edit agent: name, role (the uniform) and look.
  editHtml(w) {
    const p = w.person;
    return `<label>Name<input class="pname" data-r="pname" value="${esc(p.name)}" maxlength="24" spellcheck="false"></label>
      <label>Role<select class="prole" data-r="prole">${this.getRoles().map((r) => `<option value="${esc(r.key)}" ${r.key === p.role ? 'selected' : ''}>${esc(r.label)}</option>`).join('') || `<option>${esc(p.roleLabel || p.role)}</option>`}</select></label>
      <button class="btn sm" data-act="editlook">Edit look…</button><button class="btn sm ghost" data-act="pedit">Done</button>`;
  }

  // ----- what it needs from you -----
  renderNeeds(w) {
    const g = this.t ? this.t.groups : [];
    const lastIdx = (k) => { for (let i = g.length - 1; i >= 0; i--) if (g[i].k === k) return i; return -1; };
    const lastYou = (() => { for (let i = g.length - 1; i >= 0; i--) if (g[i].k === 'msg' && g[i].e.who === 'you') return i; return -1; })();
    const ai = lastIdx('ask');
    const ask = ai >= 0 && !g[ai].answer && ai > lastYou ? g[ai] : null;
    // Options as claude.ai's question card lists them: numbered rows, a line of detail under each.
    const opt = (v, label, desc, i) => `<button class="opt" data-act="answer" data-v="${esc(v)}"><i>${i + 1}</i><span>${esc(label)}${desc ? `<small>${esc(desc)}</small>` : ''}</span></button>`;
    let body = '';
    if (ask) {
      body = ask.e.questions.map((q) => `
        <div class="q">${q.header ? `<div class="qh">${esc(q.header)}</div>` : ''}<div class="qt">${md(q.q)}</div>
          <div class="qo">${q.options.map((o, i) => opt(o.label, o.label, o.description, i)).join('')}</div></div>`).join('');
    } else if (w.question && w.state === 'question') {
      body = `<div class="q"><div class="qt">${esc(w.question.text)}</div><div class="qo">${w.question.options.map((o, i) => opt(o, '', o, i)).join('')}</div></div>`;
    } else if (w.waitKind) {
      body = `<div class="nw">${esc(w.why)}</div><div class="qo row"><a class="btn primary sm" href="${esc(w.sessionLink || w.link)}">Open it in Claude</a></div>`;
    } else if (['question', 'stuck'].includes(w.state) && w.why) {
      // A yes/no question gets one-click answers; anything else, the reply box below.
      const yn = w.state === 'question' && /^(should|shall|can|could|do|does|is|are|want|ok|okay|may)\b[^?]*\?\s*$/i.test(w.why.trim().split('\n').pop());
      // Stopped or turned off mid-way: one click tells it to carry on.
      const resume = w.state === 'stuck' && /stopped in the middle|turned off|waited for your message|no progress/i.test(w.why);
      body = `<div class="nw">${md(w.why)}</div>${yn ? `<div class="qo">${opt('Yes, go ahead.', 'Yes, go ahead', '', 0)}${opt("No, don't.", 'No', '', 1)}</div>`
        : resume ? `<div class="qo">${opt('Please continue where you left off.', 'Tell it to continue', '', 0)}</div>` : ''}`;
    }
    if (w.dismissedFrom) {
      // You dismissed it: say what it was, and offer it back.
      const was = STATE[w.dismissedFrom] || STATE.question;
      this.set('needs', `<section class="qcard slim"><span>Dismissed · was “${esc(was.short || was.head)}”. It waits in the break room until the thread does something new.</span><button class="linkbtn" data-act="undismiss">Undo</button></section>`);
      return;
    }
    const s = STATE[w.state] || STATE.working;
    this.set('needs', body ? `<section class="qcard ${w.state}"><div class="qk">${esc(s.head)}</div>${body}</section>` : '');
  }

  // ----- its checklist, like the Claude app's -----
  renderPlan() {
    const p = this.t && this.t.plan;
    if (!p || !p.items || !p.items.length) { this.set('plan', ''); return; }
    const items = p.items.map((x) => `<li class="${x.status}"><i></i><span>${esc(x.content)}</span></li>`).join('');
    const many = p.items.length > 8;
    const done = p.items.filter((x) => x.status === 'completed').length;
    const d = 'plan:' + this.id;
    this.set('plan', many
      ? `<details class="checklist" data-d="${esc(d)}" ${this.open.has(d) ? 'open' : ''}><summary>${done} of ${p.items.length} done</summary><ul>${items}</ul></details>`
      : `<div class="checklist"><ul>${items}</ul></div>`);
  }

  renderActivity(w) {
    const working = w.state === 'working';
    const label = working ? (w.plan && w.plan.current) || (w.doing && w.doing.lastTool ? `Using ${w.doing.lastTool}` : 'Working') : '';
    this.set('activity', working ? `<div class="activity"><span class="dots"><i></i><i></i><i></i></span>${esc(label)}</div>` : '');
    this.set('workin', w.cwd ? `<span>Working in ${esc(tilde(w.cwd))}</span>` : '');
  }

  renderInfo(w) {
    const prs = (w.prs || []).map((x) => (typeof x === 'object' ? (x.url ? `<a href="${esc(x.url)}" target="_blank">#${esc(x.number || '')}</a>` : esc(x.number || '')) : esc(x))).join(' ');
    const helpers = (w.helpers || []).map((h) => `<li><b>${esc(h.desc)}</b> <span class="mono">${esc(h.type)}</span> · ${esc(h.state)}</li>`).join('');
    // Sessions started by another session (the Claude app nests them under it): both directions.
    const all = window.hq && window.hq.model ? window.hq.model.accounts.flatMap((a) => a.projects.flatMap((p) => p.workers)) : [];
    const goto = (x, fallback) => (x ? `<a href="#" data-act="goto" data-id="${esc(x.id)}">${esc(x.title)}</a> <span class="st ${esc(x.state)}">${esc((STATE[x.state] || {}).label || x.state)}</span>` : esc(fallback || ''));
    const parent = w.spawnedFrom ? all.find((x) => x.id === w.spawnedFrom.id) : null;
    const kids = all.filter((x) => x.spawnedFrom && x.spawnedFrom.id === w.id);
    const p = w.person, rk = w.rank;
    const who = p ? `
      <dt>Who</dt><dd class="pdd"><b>${esc(p.name)}</b> · usually ${esc(tierText(p.tier))} · ${jobsText(p.jobs)}${p.since ? ` · here since ${esc(new Date(p.since).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }))}` : ''}</dd>
      ${p.bio ? `<dt>Bio</dt><dd class="pdd">${esc(p.bio)}</dd>` : ''}
      ${p.quirk ? `<dt>Favourite break</dt><dd class="pdd">${esc(QUIRK[p.quirk] || p.quirk)}</dd>` : ''}
      <dt>VIP</dt><dd class="pdd">${rk && rk.starred ? 'Starred in the Claude app, so a VIP while it stays starred. ' : ''}${vipButton(w, 'btn sm', true)}</dd>` : '';
    const rank = rk ? `<dt>Rank</dt><dd class="pdd">${esc(rk.label)} · ${esc(BAND[rk.band] || rk.band)}${rk.robot ? ' · robot (ultracode)' : ''}${rk.vip ? ' · VIP' : ''}</dd>` : '';
    this.set('info', `<dl class="meta">
      ${who}${rank}
      ${w.spawnedFrom ? `<dt>Started by</dt><dd>${goto(parent, w.spawnedFrom.title || w.spawnedFrom.id)}</dd>` : ''}
      ${kids.length ? `<dt>Sessions it started</dt><dd><ul class="hl">${kids.map((k) => `<li>${goto(k)}</li>`).join('')}</ul></dd>` : ''}
      <dt>Folder</dt><dd>${esc(w.cwd)}</dd>
      ${w.model ? `<dt>Model</dt><dd>${esc(w.model)}</dd>` : ''}
      ${w.live ? `<dt>Process</dt><dd>${w.live.alive ? `running (${esc(w.live.status)}), pid ${w.live.pid}` : 'not running'}</dd>` : ''}
      ${prs ? `<dt>PRs</dt><dd>${prs}</dd>` : ''}
      ${helpers ? `<dt>Helpers</dt><dd><ul class="hl">${helpers}</ul></dd>` : ''}
      <dt>Started</dt><dd>${new Date(w.createdAt).toLocaleString()}</dd>
      <dt>Last activity</dt><dd>${new Date(w.lastActivityAt).toLocaleString()}</dd>
      ${w.coordinatorId ? `<dt>Boss session</dt><dd class="mono">${esc(w.coordinatorId)}</dd>` : ''}
      <dt>Session</dt><dd class="mono">${esc(w.id)}</dd>
      <dt>Open as a session</dt><dd><a href="${esc(w.sessionLink || w.link)}">Open the local session in Claude</a></dd>
      ${this.t ? `<dt>Transcript</dt><dd>${(this.t.size / 1048576).toFixed(1)} MB, showing the last ${((this.t.end - this.t.start) / 1048576).toFixed(1)} MB</dd>` : ''}
    </dl>`);
    const note = this.t && this.t.groups.find((g) => g.k === 'msg' && g.e.note);
    const brief = w.brief || (note ? note.e.text : '');
    const firstYou = this.t && this.t.groups.find((g) => g.k === 'msg' && g.e.who === 'you');
    const pl = this.t && this.t.plan && this.t.plan.items && this.t.plan.items.length ? this.t.plan.items : null;
    const list = `<div class="th">Checklist</div>${pl ? `<div class="checklist"><ul>${pl.map((x) => `<li class="${x.status}"><i></i><span>${esc(x.content)}</span></li>`).join('')}</ul></div>` : '<div class="empty-s">No checklist in this thread yet.</div>'}`;
    this.set('task', list + (brief
      ? `<div class="task"><div class="th">The boss's brief</div><div class="md">${md(brief)}</div></div>`
      : firstYou && this.t.start === 0 ? `<div class="task"><div class="th">${w.spawnedFrom ? `Started by ${parent ? `<a href="#" data-act="goto" data-id="${esc(parent.id)}">${esc(parent.title)}</a>` : 'another session'} with` : 'You started it with'}</div><div class="md">${plain(firstYou.e.text)}</div></div>`
      : `<div class="empty-s">No brief from a boss: this is a session you started yourself.</div>`));
  }

  // ----- thread loading -----
  async loadLatest() {
    const id = this.id;
    let r;
    try { r = await (await fetch(`/office/thread?id=${encodeURIComponent(id)}`)).json(); } catch { r = null; }
    if (id !== this.id) return;
    if (!r || r.error) { this.set('tl', `<div class="tl-loading">${esc((r && r.error) || 'Could not read the transcript.')}</div>`); return; }
    const w = this.getWorker(id);
    this.t = { events: keyEvents(r.events), start: r.start, end: r.end, size: r.size, fid: r.fid, plan: r.plan, groups: [], nodes: new Map(), seenActivity: w ? w.lastActivityAt : 0 };
    this.$('tl').innerHTML = ''; this.$('tl')._html = null;
    this.renderThread(true);
    this.refresh();
  }

  async poll(force) {
    if (!this.t || !this.id || this.busy) return;
    if (!force && document.hidden) return;
    const w = this.getWorker(this.id);
    if (!force && w && !(w.live && w.live.alive) && Date.now() - (this.t.polledAt || 0) < 10000) return;
    this.busy = true;
    const id = this.id;
    try {
      const r = await (await fetch(`/office/thread?id=${encodeURIComponent(id)}&after=${this.t.end}`)).json();
      if (id !== this.id || !this.t || !r || r.error) return;
      this.t.polledAt = Date.now();
      if (r.fid !== this.t.fid || r.size < this.t.end) { this.busy = false; return this.loadLatest(); }
      this.t.size = r.size; this.t.plan = r.plan;
      if (r.events.length) {
        this.t.events.push(...keyEvents(r.events));
        this.t.end = r.end;
        this.renderThread(false);
        this.refresh();
      } else this.t.end = r.end;
    } catch {} finally { this.busy = false; }
  }

  async loadEarlier() {
    if (!this.t || this.t.start <= 0 || this.loadingEarlier) return;
    this.loadingEarlier = true;
    this.set('top', '<div class="tl-loading">Loading earlier messages…</div>');
    const id = this.id;
    try {
      const r = await (await fetch(`/office/thread?id=${encodeURIComponent(id)}&before=${this.t.start}`)).json();
      if (id !== this.id || !r || r.error) return;
      const body = this.$('body');
      const h0 = body.scrollHeight, s0 = body.scrollTop;
      this.t.events = keyEvents(r.events).concat(this.t.events);
      this.t.start = r.start;
      this.renderThread(false, true);
      body.scrollTop = s0 + (body.scrollHeight - h0);
      this.refresh();
    } catch {} finally { this.loadingEarlier = false; }
  }

  // ----- thread rendering (keyed, in place) -----
  renderThread(first, prepended) {
    const t = this.t;
    if (!t) return;
    const body = this.$('body');
    const atBottom = first || body.scrollHeight - body.scrollTop - body.clientHeight < 90;
    t.groups = buildGroups(t.events);
    const shown = this.details ? t.groups : simpleGroups(t.groups);
    const w = this.getWorker(this.id) || {};
    const ctx = { w, look: lookFor({ id: w.id || this.id, person: w.person }), floor: this.getFloor(), working: w.state === 'working', last: t.groups[t.groups.length - 1], me: this.me() };
    const tl = this.$('tl');
    let prevDay = null, prevEl = null, prevWho = null;
    const keep = new Set();
    for (const g of shown) {
      const day = g.at ? dayOf(g.at) : prevDay;
      const sep = day && day !== prevDay ? `<div class="day"><span>${esc(day)}${g.at ? ' at ' + timeOf(g.at) : ''}</span></div>` : '';
      prevDay = day;
      const who = g.k === 'msg' ? g.e.who + (g.e.note ? 'n' : '') : g.k;
      ctx.cont = !sep && who === prevWho && g.k === 'msg';
      prevWho = who;
      const html = `<div class="g g-${g.k} ${ctx.cont ? 'cont' : ''}" data-key="${g.key}">${sep}${this.groupHtml(g, ctx)}</div>`;
      let el = t.nodes.get(g.key);
      if (!el || el._html !== html) {
        const tmp = document.createElement('div'); tmp.innerHTML = html;
        const n = tmp.firstChild; n._html = html;
        if (el) el.replaceWith(n);
        el = n; t.nodes.set(g.key, el);
      }
      const want = prevEl ? prevEl.nextSibling : tl.firstChild;
      if (want !== el) tl.insertBefore(el, want);
      prevEl = el; keep.add(g.key);
    }
    for (const [k, el] of t.nodes) if (!keep.has(k)) { el.remove(); t.nodes.delete(k); }
    if (!shown.length) tl.innerHTML = `<div class="tl-loading">${this.details ? 'Nothing in this part of the transcript.' : 'No messages in this part yet. Switch on Details to see what it did.'}</div>`;
    this.set('top', t.start > 0 ? '<button class="more" data-act="earlier">Load earlier messages</button>' : '');
    if (atBottom && !prepended) body.scrollTop = body.scrollHeight;
    this.watchScroll();
  }

  watchScroll() {
    const body = this.$('body'), jump = this.$('jump');
    if (!body || body._watched) return;
    body._watched = true;
    body.addEventListener('scroll', () => {
      jump.hidden = body.scrollHeight - body.scrollTop - body.clientHeight < 200;
      if (body.scrollTop < 60 && this.t && this.t.start > 0) this.loadEarlier();
    });
  }

  img(o, n, cls = '') { return `<img class="shot ${cls}" loading="lazy" src="/office/thread/image?id=${encodeURIComponent(this.id)}&o=${o}&n=${n}" data-act="zoom" alt="screenshot">`; }

  groupHtml(g, ctx) {
    const e = g.e;
    switch (g.k) {
      case 'msg': {
        const imgs = g.imgs && g.imgs.length ? `<div class="shots">${g.imgs.map((n) => this.img(e.o, n)).join('')}</div>` : '';
        if (e.who === 'you') {
          const tag = e.via === 'relay' ? '<span class="mtag">relayed by the boss</span>' : e.midTurn ? '<span class="mtag">while it worked</span>' : e.command ? '<span class="mtag">command</span>' : '';
          return `<div class="m you"><div class="ub">${tag}<div class="mt">${plain(e.text)}</div>${imgs}</div><time class="mtime">${timeOf(e.at)}</time></div>`;
        }
        if (e.who === 'boss') {
          const label = e.note ? (e.spawn ? 'Assigned this task' : 'Note to this thread') : 'In the project chat';
          const d = 'n:' + g.key;
          const long = e.text.length > 600;
          const body = long
            ? `<details class="clip" data-d="${d}" ${this.open.has(d) ? 'open' : ''}><summary><div class="md clipped">${md(e.text)}</div><span class="clipbtn">Show all</span></summary><div class="md">${md(e.text)}</div></details>`
            : `<div class="md">${md(e.text)}</div>`;
          return `<div class="m boss"><div class="bb"><div class="mn"><b>Coordinator</b><span>${label}</span><time>${timeOf(e.at)}</time></div>${body}</div></div>`;
        }
        if (e.who === 'claude') {
          const tag = !e.posted && this.details && g.k === 'msg' && this.t.groups.some((x) => x.k === 'msg' && x.e.posted) ? '<span class="mtag">internal</span>' : e.edited ? '<span class="mtag">edited</span>' : '';
          return `<div class="m claude ${e.posted || !tag ? '' : 'internal'}"><div class="cb">${tag}<div class="md">${md(e.text)}</div>${imgs}</div></div>`;
        }
        return `<div class="m other"><div class="cb"><div class="mn"><b>${esc(e.name || 'Someone')}</b><time>${timeOf(e.at)}</time></div><div class="md">${md(e.text)}</div></div></div>`;
      }
      case 'imgs':
        return `<div class="m you"><div class="ub"><div class="shots">${g.imgs.map((n) => this.img(g.o, n)).join('')}</div></div><time class="mtime">${timeOf(g.at)}</time></div>`;
      case 'toboss':
        return `<div class="card toboss"><div class="ch"><span class="ci">↗</span>Reported to the boss<time>${timeOf(e.at)}</time></div><div class="md">${md(e.text)}</div></div>`;
      case 'ask': {
        const qs = e.questions.map((q) => `<div class="qt">${md(q.q)}</div><div class="qo">${q.options.map((o) => `<span class="chip">${esc(o.label)}</span>`).join('')}</div>`).join('');
        return `<div class="card ask ${g.answer ? 'answered' : 'open'}"><div class="ch"><span class="ci">?</span>Asked you<time>${timeOf(e.at)}</time></div>${qs}${g.answer ? `<div class="ans"><b>Your answer:</b> ${esc(g.answer.replace(/^User has answered your questions?:\s*/i, '').slice(0, 600))}</div>` : '<div class="ans wait">Waiting for your answer</div>'}</div>`;
      }
      case 'wrap':
        return `<div class="card wrap"><div class="ch"><span class="ci">✓</span>Where it stands<time>${timeOf(e.at)}</time></div>${e.recap ? `<div class="md">${md(e.recap)}</div>` : ''}${e.ask ? `<div class="qt">${md(e.ask)}</div>` : ''}${e.actions.length ? `<div class="qo">${e.actions.map((a) => `<button class="opt" data-act="answer" data-v="${esc(a)}">${esc(a)}</button>`).join('')}</div>` : ''}</div>`;
      case 'files':
        return `<div class="files">${e.caption ? `<div class="md">${md(e.caption)}</div>` : ''}<div class="fcards">${e.files.map((f, i) => `<div class="fcard" data-act="openfile" data-o="${e.o}" data-n="${i}" title="Open ${esc(f)}"><span class="fi">${esc(extOf(f))}</span><span class="fn">${esc(f.split(/[\\/]/).pop())}</span><button class="fr" data-act="revealfile" data-o="${e.o}" data-n="${i}" title="Show in folder">⋯</button></div>`).join('')}</div></div>`;
      case 'widget':
        return `<div class="card widget"><div class="ch"><span class="ci">▦</span>Posted a widget in the project${e.text ? `: ${esc(e.text)}` : ''}<time>${timeOf(e.at)}</time></div><div class="hint">Widgets show in the Claude app.</div></div>`;
      case 'plan': {
        const d = 'p:' + g.key;
        return `<details class="card planc" data-d="${d}" ${this.open.has(d) ? 'open' : ''}><summary><span class="ci">☰</span>${e.quiet ? 'Checklist' : 'Plan'}: ${e.plan.items.length} steps${e.plan.intro ? ` <span class="pi">${esc(e.plan.intro)}</span>` : ''}<time>${timeOf(e.at)}</time></summary><ol>${e.plan.items.map((x) => `<li class="${x.status}">${esc(x.content)}</li>`).join('')}</ol></details>`;
      }
      case 'steps': return this.stepsHtml(g, ctx);
      case 'sys': return `<div class="sys ${e.err ? 'err' : ''}">${esc(e.text)}</div>`;
      case 'div': return `<div class="divd"><span>${esc(e.text)}</span></div>`;
      case 'compact': {
        const d = 'cs:' + g.key;
        return `<details class="card compact" data-d="${d}" ${this.open.has(d) ? 'open' : ''}><summary><span class="ci">⋯</span>Earlier conversation, summarized<time>${timeOf(e.at)}</time></summary><div class="md small">${md(e.text)}</div></details>`;
      }
    }
    return '';
  }

  stepsHtml(g, ctx) {
    const n = g.steps.length;
    const fails = g.steps.filter((s) => s.res && s.res.err).length;
    const running = ctx.working && ctx.last === g && g.steps.some((s) => !s.res);
    const lastStep = g.steps[n - 1];
    const d = 's:' + g.key;
    const shots = [];
    for (const s of g.steps) if (s.res && s.res.imgs && s.res.imgs.length) for (const k of s.res.imgs) shots.push([s.res.o, k]);
    const edits = g.steps.reduce((a, s) => (s.e.diff ? { add: a.add + s.e.diff.add, del: a.del + s.e.diff.del } : a), { add: 0, del: 0 });
    const list = g.steps.map((s, i) => {
      const sd = `${d}:${i}`;
      const err = s.res && s.res.err;
      const more = (s.e.detail && s.e.detail !== s.e.label) || (s.res && s.res.text);
      const diff = s.e.diff ? `<span class="diff"><ins>+${s.e.diff.add}</ins> <del>−${s.e.diff.del}</del></span>` : '';
      const head = `<span class="si i-${s.e.icon || 'tool'}"></span><span class="sl">${esc(s.e.label || s.e.name)}</span>${diff}${err ? '<span class="sx">failed</span>' : ''}${!s.res && running ? '<span class="spin"></span>' : ''}`;
      if (!more) return `<li class="st ${err ? 'err' : ''}"><div class="sr">${head}</div></li>`;
      return `<li class="st ${err ? 'err' : ''}"><details data-d="${sd}" ${this.open.has(sd) ? 'open' : ''}><summary class="sr">${head}</summary>
        ${s.e.detail && s.e.detail !== s.e.label ? `<pre class="code">${esc(s.e.detail)}</pre>` : ''}${s.res && s.res.text ? `<pre class="res ${err ? 'err' : ''}">${esc(s.res.text)}</pre>` : ''}</details></li>`;
    }).join('');
    const sum = `<span class="si i-gear ${running ? 'turn' : ''}"></span><b>${running ? 'Working' : n === 1 ? '1 step' : n + ' steps'}</b><span class="sl">${esc(lastStep.e.label || lastStep.e.name)}</span>${edits.add || edits.del ? `<span class="diff"><ins>+${edits.add}</ins> <del>−${edits.del}</del></span>` : ''}${fails ? `<span class="sx">${fails} failed</span>` : ''}<time>${timeOf(g.end || g.at)}</time>`;
    return `<details class="steps" data-d="${d}" ${this.open.has(d) ? 'open' : ''}><summary>${sum}</summary><ol>${list}</ol></details>${shots.length ? `<div class="shots strip">${shots.slice(-4).map(([o, k]) => this.img(o, k, 'sm')).join('')}${shots.length > 4 ? `<span class="more-shots">+${shots.length - 4}</span>` : ''}</div>` : ''}`;
  }

  // ----- the boss: the project chat itself -----
  bossSkeleton(f) {
    const acc = this.getAccount();
    const partition = 'persist:claude-' + String(acc ? acc.key : 'default').replace(/[^\w-]/g, '-');
    const url = f.id && f.id.startsWith('chan_') && f.id !== 'chan_unknown' ? `https://claude.ai/epitaxy/project/${f.id}` : null;
    const web = IS_ELECTRON && url
      ? `<webview class="bossweb" data-r="web" src="${url}" partition="${partition}" allowpopups></webview>`
      : `<div class="pbody"><div class="pane" data-r="boss"></div></div>`;
    // one slim header like a thread's (the counts are in the top bar; Hire, Edit look and the rest in "···")
    return `<div class="pgrip"></div><header class="ph cl" data-r="head"></header><div class="pmenu" data-r="pmenu" hidden></div>${web}`;
  }
  // The project chat's page title carries the project's name: an unnamed project (one the Claude
  // app never showed on this PC, e.g. on the other account) takes it from there.
  learnName(f) {
    const web = this.$('web');
    if (!web || f.named) return;
    web.addEventListener('page-title-updated', (e) => {
      const t = String(e.title || '').replace(/\s*[|·–-]\s*Claude\s*$/i, '').trim();
      if (!t || /^(claude|new chat|loading.*|log ?in|sign ?in)$/i.test(t) || t.length > 80) return;
      if (!/\/project\//.test(web.getURL ? web.getURL() : '')) return;
      this.post('/office/project-name', { id: f.id, name: t });
    });
  }

  renderBoss(f) {
    const isProject = f.kind === 'project' && f.id !== 'chan_unknown'; // the catch-all floor has no boss
    const pm = f.boss && f.boss.person;
    const floorName = isProject || f.id === 'chan_unknown' ? f.name : 'Freelancers';
    const hiring = f.hiring && f.hiring.until > Date.now() ? `<span class="phire" title="Hired here: takes the next new thread on this floor">${esc(f.hiring.name)} is on the way</span>` : '';
    // One slim bar, like a thread's: the coordinator's portrait and name; the project, its numbers,
    // Hire, Edit look and Open in Claude are in "···".
    this.set('head', `<img class="pav" src="${portraitUrl(bossLook(f.id, this.getPrefs(), (f.boss && f.boss.rank) || null), 'read', 'normal', '#3a2a26')}" alt="" title="${esc(floorName)}">
      <div class="pnt" title="${esc(pm && pm.bio ? `${pm.name}: ${pm.bio}` : floorName)}"><b>${esc(pm ? pm.name : floorName)}</b><span class="ptt pdim">${isProject ? 'Coordinator' : 'No boss'}</span></div>
      <button class="pdots" data-act="menu" title="More: Hire, Edit look, Open in Claude" aria-label="More" aria-haspopup="menu">···</button>
      <span class="pfill"></span>${hiring}
      ${this.isFocus() ? '' : '<button class="x" data-act="close" title="Close (Esc)">✕</button>'}`);
    const el = this.$('boss');
    if (!el) return; // the project chat itself (the desktop app's webview)
    const html = `
      <section class="needs boss"><div class="nh"><span>${isProject ? 'The boss is this project’s main chat' : f.id === 'chan_unknown' ? 'Threads from older projects' : 'Sessions you started yourself, outside any project'}</span></div>
        <div class="nw">${f.id === 'chan_unknown'
          ? 'Threads from projects this PC never saw the name of. Each one is its own thread in the Claude app.'
          : isProject
          ? (IS_ELECTRON || !f.href ? 'This project has no chat address yet.' : 'The project chat opens right here in the Pixel HQ desktop app. In a browser, open it in the Claude app:')
          : 'Each one is its own thread in the Claude app. Click anyone to read their thread.'}</div>
        ${isProject && f.href ? `<a class="btn primary" href="${esc(f.href)}">Open ${esc(f.name)} in Claude</a>` : ''}</section>
      ${this.sessionList(f)}
      ${isProject && !f.named && f.id !== 'chan_unknown' ? `<section class="rename"><label>Name this project<input id="pName" value="${esc(f.name)}" maxlength="80"></label><button class="btn" data-act="rename">Save</button><div class="hint">The Claude app hasn't shown this project's name on this PC yet. Open the project there once and the real name appears here by itself.</div></section>` : ''}`;
    if (el._html !== html && !el.contains(document.activeElement)) { el.innerHTML = html; el._html = html; }
  }

  // The coordinator's "···" menu: the project and its numbers, then what the old header's buttons did.
  bossMenuHtml(f) {
    const isProject = f.kind === 'project' && f.id !== 'chan_unknown';
    const c = f.counts || {}, need = (c.question || 0) + (c.stuck || 0) + (c.review || 0);
    return `
      ${IS_ELECTRON && isProject ? '<button class="mi2" data-act="pmhome"><span>Back to the coordinator chat</span><small>if a link took it somewhere else</small></button><hr>' : ''}
      <div class="pmh"><b>${esc(isProject || f.id === 'chan_unknown' ? f.name : 'Freelancers')}</b><small>${f.active || 0} on this floor · ${c.working || 0} working · ${need} need you · ${(c.cafeteria || 0) + (c.done || 0)} on a break</small></div>
      ${isProject || f.href ? '<hr>' : ''}
      ${isProject ? '<button class="mi2" data-act="hire"><span>Hire</span><small>someone for a new thread</small></button>' : ''}
      ${isProject ? '<button class="mi2" data-act="bosslook"><span>Edit look</span><small>so you know them at a glance</small></button>' : ''}
      ${f.href ? `<a class="mi2" href="${esc(f.href)}"><span>Open in Claude</span></a>` : ''}`;
  }

  // Every session on this floor, newest first, past ones included: the floor only draws the
  // recent ones, and this list is also how a keyboard reaches anyone. Filtered by the box above it.
  sessionList(f) {
    const all = (f.workers || []).slice().sort((a, b) => (b.lastActivityAt || 0) - (a.lastActivityAt || 0));
    if (!all.length) return '';
    return `<section class="slist"><div class="slh"><b>Sessions on this floor</b><span>${all.length}</span><input data-r="listq" placeholder="Filter…" value="${esc(this.listQ || '')}" aria-label="Filter the sessions on this floor"></div>
      <div class="srows" data-r="srows">${this.listRows(all)}</div></section>`;
  }
  listRows(all) {
    const q = (this.listQ || '').toLowerCase();
    const hit = q ? all.filter((w) => `${w.title} ${w.why || ''} ${w.cwd || ''}`.toLowerCase().includes(q)) : all;
    const max = this.listMax || 40;
    const rows = hit.slice(0, max).map((w) => {
      const label = ['alumni', 'gone'].includes(w.state) ? 'Finished' : (STATE[w.state] || {}).short || (STATE[w.state] || {}).label || w.state;
      return `<button class="srow" data-act="goto" data-id="${esc(w.id)}"><span class="st ${esc(w.state)}">${esc(label)}</span><span class="stt">${esc(w.title)}</span><span class="sag">${ago(w.lastActivityAt)}</span></button>`;
    }).join('');
    const more = hit.length > max ? `<button class="btn ghost sm smore" data-act="listmore">Show ${Math.min(80, hit.length - max)} more of ${hit.length - max}</button>` : '';
    return (rows || '<div class="nw">No session matches.</div>') + more;
  }
  // Re-list after a filter or "show more", without touching the filter box (it keeps focus).
  relist() {
    const w = this.getWorker(this.id);
    const el = this.$('srows');
    if (!w || !w.isBoss || !el) return;
    el.innerHTML = this.listRows((w.floor.workers || []).slice().sort((a, b) => (b.lastActivityAt || 0) - (a.lastActivityAt || 0)));
  }

  // ----- clicks -----
  async onClick(e) {
    const a = e.target.closest('[data-act],[data-tab]');
    if (!a) return;
    const menu = this.$('pmenu');
    if (menu && a.closest('.pmenu') && a.dataset.act !== 'details') menu.hidden = true; // a pick closes the menu
    if (a.dataset.tab) { this.showTab(a.dataset.tab); return; }
    const w = this.getWorker(this.id);
    switch (a.dataset.act) {
      case 'close': this.close(); break;
      case 'pmhome': { const wv = this.$('web'); if (wv) try { wv.loadURL(wv.getAttribute('src')); } catch {} break; }
      case 'menu': {
        if (!menu || !w) break;
        if (!menu.hidden) { menu.hidden = true; break; }
        menu.innerHTML = w.isBoss ? this.bossMenuHtml(w.floor) : this.menuHtml(w); menu.hidden = false;
        const tz = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tz')) || 1;
        const r = this.root.getBoundingClientRect(), b = a.getBoundingClientRect(), mw = menu.getBoundingClientRect().width;
        menu.style.left = Math.max(8, Math.min(b.left - r.left - 8 * tz, r.width - mw - 8)) / tz + 'px';
        break;
      }
      case 'pedit': {
        const ed = this.$('pedit');
        if (!ed || !w || !w.person) break;
        if (!ed.hidden) { ed.hidden = true; ed.innerHTML = ''; break; }
        ed.innerHTML = this.editHtml(w); ed.hidden = false;
        const n = ed.querySelector('input'); if (n) n.focus();
        break;
      }
      case 'mic': { // voice: Windows dictation types into the reply box
        const ta = this.$('reply'); if (!ta) break;
        ta.focus();
        fetch('/office/dictate', { method: 'POST' }).then((r) => r.json()).then((r) => { if (!r.ok) toast('Voice typing is Windows dictation: click the reply box and press Win+H.'); }).catch(() => toast('Voice typing needs the Pixel HQ desktop app. Here, click the reply box and press Win+H.'));
        break;
      }
      case 'next': this.openNext(); break;
      case 'earlier': this.loadEarlier(); break;
      case 'jump': { const b = this.$('body'); b.scrollTo({ top: b.scrollHeight, behavior: 'smooth' }); break; }
      case 'details':
        this.details = !this.details; localStorage.setItem('hq.details', this.details ? '1' : '0');
        a.setAttribute('aria-checked', this.details); const sw = a.querySelector('.sw2'); if (sw) sw.classList.toggle('on', this.details);
        if (this.t) { this.t.nodes.clear(); this.$('tl').innerHTML = ''; this.renderThread(true); }
        break;
      case 'seen': a.disabled = true; a.textContent = 'Off to the break room'; await this.post('/office/seen', { id: this.id }); break;
      case 'dismiss': a.disabled = true; a.textContent = 'Off to the break room'; await this.post('/office/dismiss', { id: this.id }); toast('Dismissed. It comes back if the thread does anything new.'); break;
      case 'copycode': {
        const code = a.parentElement.querySelector('code');
        try { await navigator.clipboard.writeText(code ? code.textContent : ''); a.textContent = 'Copied'; setTimeout(() => { a.textContent = 'Copy'; }, 1400); } catch { toast('Could not copy.'); }
        break;
      }
      case 'goto': e.preventDefault(); if (window.hq && a.dataset.id) window.hq.openWorker(a.dataset.id); break;
      case 'listmore': this.listMax = (this.listMax || 40) + 80; this.relist(); break;
      case 'undismiss': a.disabled = true; await this.post('/office/dismiss', { id: this.id, undo: true }); break;
      case 'answer': a.classList.add('sent'); this.deliver(a.dataset.v); break;
      case 'signin': {
        const acc = this.getAccount();
        if (!acc) break;
        await fetch('/office/signin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ account: acc.key }) }).catch(() => null);
        toast('Sign in on the claude.ai window. It closes by itself when you’re in.');
        signinCache.delete(acc.key);
        break;
      }
      case 'send': this.sendReply(); break;
      case 'retry': {
        const p = (this.pending || []).find((x) => x.key === a.dataset.k);
        if (p) { this.pending = this.pending.filter((x) => x !== p); this.deliver(p.text); }
        break;
      }
      case 'zoom': e.preventDefault(); lightbox(a.src); break;
      case 'openfile': case 'revealfile': {
        e.stopPropagation();
        const r = await fetch('/office/open', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: this.id, o: +a.dataset.o, n: +a.dataset.n, reveal: a.dataset.act === 'revealfile' }) }).catch(() => null);
        if (!r || !r.ok) toast('That file is no longer there.');
        break;
      }
      case 'avatar': avatarEditor(this.getPrefs, this.post, () => { if (this.t) { this.t.nodes.clear(); this.$('tl').innerHTML = ''; this.renderThread(false); } }); break;
      case 'bosslook': {
        const f = this.getFloor(), prefs = this.getPrefs();
        if (!f) break;
        avatarEditor(this.getPrefs, this.post, () => this.redrawPeople(), {
          title: 'The boss of ' + f.name, keep: true, rows: ['style', 'hair', 'skin', 'top', 'extra', 'acc'], labels: { top: 'Suit colour' },
          cur: (prefs.bosses && prefs.bosses[f.id]) || null, base: bossLook(f.id, null),
          look: (pick) => makeLook('boss:' + f.id, { boss: true, custom: pick }),
          save: async (pick) => { await this.post('/office/prefs', { bosses: { [f.id]: pick } }); prefs.bosses = { ...(prefs.bosses || {}), [f.id]: pick }; },
        });
        break;
      }
      case 'editlook': {
        const w = this.getWorker(this.id);
        if (!w || !w.person) break;
        avatarEditor(this.getPrefs, this.post, () => this.redrawPeople(), {
          title: w.person.name + ' · ' + (w.person.roleLabel || ''), keep: true, rows: ['style', 'hair', 'skin', 'extra', 'acc'],
          note: 'The uniform comes from the role. This look stays until you change it.',
          cur: w.person.custom || null, base: lookFor({ id: w.id, person: { ...w.person, custom: null } }),
          look: (pick) => makeLook(w.id, { person: { ...w.person, custom: pick } }),
          save: async (pick) => { await this.post('/office/person', { id: w.id, look: pick }); w.person.custom = pick; },
        });
        break;
      }
      case 'vip': {
        // A VIP (gold nameplate, executive office) by your promotion; starred threads are VIPs anyway.
        const w = this.getWorker(this.id);
        if (!w || !w.person) break;
        const vip = !w.person.vip;
        w.person.vip = vip;
        if (w.rank) w.rank.vip = !!w.rank.starred || vip;
        this.post('/office/person', { id: w.id, vip });
        const h = this.$('head'); if (h) h._html = null;
        this.refresh();
        toast(vip ? `${w.person.name} is a VIP now.` : `${w.person.name} is no longer a VIP.`);
        break;
      }
      case 'hire': { const w = this.getWorker(this.id); if (w && w.isBoss) hireDialog(this, w.floor); break; }
      case 'rename': {
        a.disabled = true;
        await this.post('/office/project-name', { id: this.getWorker(this.id).floor.id, name: this.root.querySelector('#pName').value.trim() });
        a.textContent = 'Saved'; setTimeout(() => { a.disabled = false; a.textContent = 'Save'; }, 1200);
        break;
      }
    }
  }

  renderFoot(w) {
    const ta = this.$('reply');
    const name = w.person ? w.person.name : 'this thread';
    if (ta) {
      ta.placeholder = w.canReply ? `Reply to ${name}…` : `Reply to ${name} (opens the Claude app)…`;
      ta.title = w.canReply ? 'Sent through this project’s thread on claude.ai, just like replying in the Claude app. Enter sends, Shift+Enter for a new line.' : 'Started outside a project: only the Claude app can send to it. Your reply is copied and the thread opens there.';
    }
    this.set('rmodel', esc(modelOf(w)));
    if (!w.canReply) { this.set('rhint', ''); return; }
    const acc = this.getAccount();
    const s = acc && signinCache.get(acc.key);
    if (acc && (!s || Date.now() - s.at > 20000)) this.checkSignIn(acc.key);
    this.set('rhint', s && s.v === false
      ? '<span class="warn">To send from here, sign in to claude.ai once for this account.</span> <button class="linkbtn" data-act="signin">Sign in</button>'
      : s && s.v === null
        ? 'Sending from here needs the Pixel HQ desktop app running.'
        : '');
  }

  async checkSignIn(key) {
    if (signinCache.get(key) && signinCache.get(key).busy) return;
    signinCache.set(key, { ...(signinCache.get(key) || { v: undefined }), at: Date.now(), busy: true });
    let v = undefined;
    try { const r = await (await fetch('/office/signin?account=' + encodeURIComponent(key))).json(); v = r.reason === 'noapp' ? null : !!r.signedIn; } catch {}
    signinCache.set(key, { v, at: Date.now() });
    const w = this.id && this.getWorker(this.id);
    if (w && !w.isBoss) this.renderFoot(w);
    if (this.onSignin) this.onSignin(); // the Hire dialog shows "sign in first" the same way
  }

  sendReply() {
    const ta = this.$('reply');
    const v = ta && ta.value.trim();
    if (!v) return;
    ta.value = '';
    this.deliver(v);
  }

  // Your reply (typed, or an option you clicked) goes to the worker through its project thread.
  // It shows at the bottom of the thread right away, marked sending / sent / not sent, until the
  // worker's transcript shows it arrived.
  async deliver(text) {
    const id = this.id, w = this.getWorker(id);
    if (!w) return;
    if (!w.canReply) return this.handOff(text, w);
    const p = { text, at: Date.now(), status: 'sending', key: 'p' + Date.now() };
    (this.pending ||= []).push(p);
    this.renderPending();
    const body = this.$('body');
    if (body) body.scrollTo({ top: body.scrollHeight, behavior: 'smooth' });
    let r;
    try {
      const res = await fetch('/office/reply', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, text }) });
      r = await res.json();
    } catch { r = { ok: false, reason: 'offline' }; }
    if (this.id !== id) return;
    p.status = r.ok ? 'sent' : 'failed'; p.reason = r.reason;
    if (r.reason === 'signin') { const acc = this.getAccount(); if (acc) signinCache.set(acc.key, { v: false, at: Date.now() }); this.renderFoot(w); }
    this.renderPending();
    if (body && body.scrollHeight - body.scrollTop - body.clientHeight < 200) body.scrollTop = body.scrollHeight;
    if (r.ok) { setTimeout(() => this.poll(true), 1500); return; }
    if (r.reason === 'nochannel') return this.handOff(text, w);
    toast(REPLY_FAIL[r.reason] || REPLY_FAIL.other);
  }

  renderPending() {
    const list = this.pending || [];
    // Drop a sent reply once the worker's transcript has it (or after five minutes).
    const evs = this.t ? this.t.events : [];
    const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    this.pending = list.filter((p) => !(p.status === 'sent' && (Date.now() - p.at > 300000 ||
      evs.some((e) => e.t === 'msg' && e.who === 'you' && (e.at || 0) >= p.at - 60000 && norm(e.text).includes(norm(p.text).slice(0, 40))))));
    const status = (p) => p.status === 'sending' ? '<span class="ps-sending"><span class="spin"></span>Sending…</span>'
      : p.status === 'sent' ? '<span class="ps-sent">✓ Sent · on its way to the worker</span>'
      : `<span class="ps-failed">Not sent: ${esc(REPLY_SHORT[p.reason] || REPLY_SHORT.other)}</span> <button class="linkbtn" data-act="retry" data-k="${p.key}">Try again</button>`;
    this.set('pending', this.pending.map((p) => `<div class="g pend"><div class="m you"><div class="ub ${p.status}"><div class="mt">${esc(p.text)}</div><div class="pstat">${status(p)}</div></div></div></div>`).join(''));
  }

  async handOff(text, w) {
    try { await navigator.clipboard.writeText(text); } catch {}
    toast(`Copied “${text.length > 60 ? text.slice(0, 58) + '…' : text}”. Opening the thread in Claude: paste it there.`);
    if (w && w.link) openLink(w.link);
  }

  initResize() {
    const saved = Number(localStorage.getItem(this.wkey));
    if (saved) document.documentElement.style.setProperty(this.wvar, saved + 'px');
    this.root.addEventListener('pointerdown', (e) => {
      if (!e.target.classList.contains('pgrip')) return;
      e.preventDefault();
      const move = (ev) => {
        const w = Math.max(340, Math.min(window.innerWidth - 300, this.side === 'left' ? ev.clientX : window.innerWidth - ev.clientX));
        document.documentElement.style.setProperty(this.wvar, w + 'px');
        localStorage.setItem(this.wkey, w);
      };
      const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); document.body.classList.remove('resizing'); window.dispatchEvent(new Event('resize')); };
      document.body.classList.add('resizing');
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    });
  }
}

const signinCache = new Map(); // account key -> { v: true | false | null (no app), at }

const REPLY_FAIL = {
  signin: 'Sign in to claude.ai in the window that just opened (once for this account), then try again.',
  noapp: 'Replies are sent by the Pixel HQ desktop app. Open it, then try again.',
  offline: 'claude.ai didn’t load. Check the connection, then try again.',
  timeout: 'claude.ai took too long. Try again.',
  other: 'Couldn’t send it from here. Your reply is copied and the thread is open on claude.ai: paste it there.',
};
const REPLY_SHORT = { signin: 'sign in to claude.ai first', noapp: 'the desktop app isn’t running', offline: 'claude.ai didn’t load', timeout: 'claude.ai took too long', other: 'the thread’s reply box wasn’t found' };

function extOf(f) { const m = String(f).match(/\.([A-Za-z0-9]{1,5})$/); return m ? m[1].toUpperCase() : 'FILE'; }

// ---------- rank and persona (see notes in src/office/cast.js) ----------
const QUIRK = { coffee: 'Coffee', arcade: 'Arcade', pingpong: 'Ping-pong', read: 'Reading', chat: 'Chatting', nap: 'Naps', snack: 'Snacks', phone: 'Phone' };
const BAND = { junior: 'Junior', staff: 'Staff', senior: 'Senior', expert: 'Expert' };
const MODEL = { opus: 'Opus', fable: 'Fable', sonnet: 'Sonnet', haiku: 'Haiku', other: 'Claude' };
// The model pill: "Opus · medium", as the Claude app names it.
function modelOf(w) {
  if (w.rank && w.rank.label && w.rank.model !== 'other') return w.rank.label;
  const m = /opus|sonnet|haiku|fable/i.exec(w.model || '');
  return m ? MODEL[m[0].toLowerCase()] : '';
}
const STATE_WORD = { cafeteria: 'Idle', alumni: 'Finished' };
const jobsText = (n) => `${n || 1} ${(n || 1) === 1 ? 'job' : 'jobs'}`;
const tierText = (t) => (t ? `${MODEL[t.model] || 'Claude'} · ${(BAND[t.band] || t.band).toLowerCase()}${t.robot ? ' · robot' : ''}` : '');
function rankChip(rk, noStar) {
  if (!rk) return '';
  const tip = `${rk.label} · ${BAND[rk.band] || rk.band}${rk.robot ? ' · robot (ultracode)' : ''}${rk.vip ? (rk.starred ? ' · VIP (starred)' : ' · VIP') : ''}`;
  return `<span class="rk ${esc(rk.band)} m-${esc(rk.model)}" title="${esc(tip)}">${rk.robot ? '⚙ ' : ''}${esc(rk.label)}</span>${rk.vip && !noStar ? `<span class="rkvip" title="${rk.starred ? 'VIP: starred in the Claude app' : 'VIP'}">★</span>` : ''}`;
}
// The Promote / Remove VIP toggle. Starred threads are VIPs while starred; promoting them still sticks
// to the persona for later jobs.
function vipButton(w, cls, long) {
  const p = w.person;
  if (!p) return '';
  const label = p.vip ? (long ? 'Remove VIP' : '★ VIP') : long ? 'Promote to VIP' : '☆ VIP';
  return `<button class="${cls} ${p.vip ? 'on' : ''}" data-act="vip" title="${p.vip ? `Remove VIP: ${esc(p.name)} goes back to a normal desk` : `Promote ${esc(p.name)} to VIP: gold nameplate and an executive office`}">${label}</button>`;
}

// The same toggle as a star at the start of the panel's persona line (keeps the name row on one line).
function vipStar(w) {
  const p = w.person, rk = w.rank || {}, on = !!(p.vip || rk.vip);
  const tip = p.vip ? `VIP. Click to remove: ${p.name} goes back to a normal desk`
    : rk.starred ? `VIP while starred in the Claude app. Click to keep ${p.name} a VIP on later jobs too`
    : `Promote ${p.name} to VIP: gold nameplate and an executive office`;
  return `<button class="pvipstar${on ? ' on' : ''}${p.vip ? ' kept' : ''}" data-act="vip" title="${esc(tip)}" aria-pressed="${p.vip}">${on ? '★' : '☆'}</button>`;
}

// ---------- hiring, from the coordinator's office ----------
const HIRE_FAIL = {
  signin: 'Sign in to claude.ai in the window that just opened (once for this account), then hire again.',
  noapp: 'Hiring is done by the Pixel HQ desktop app. Open it, then try again.',
  offline: 'claude.ai didn’t load. Check the connection, then try again.',
  timeout: 'claude.ai took too long. Try again.',
  busy: 'That person was just given another job. Pick someone else.',
  held: 'That person is already hired for another floor.',
  nochannel: 'This floor has no project chat to start a thread in.',
  empty: 'Write what the new thread should do.',
  other: 'Couldn’t send it from here. The brief is copied and the project is open on claude.ai: paste it there.',
};

function hireDialog(panel, f) {
  if (!f) return;
  const acc = panel.getAccount();
  const st = { model: 'opus', band: 'staff', robot: false, pick: null, cast: null, busy: false, msg: '', warn: false };
  let m = document.getElementById('hiredlg');
  if (!m) { m = document.createElement('div'); m.id = 'hiredlg'; document.body.appendChild(m); }
  const seg = (k, list, labels) => list.map((v) => `<button class="hs" data-${k}="${v}">${labels[v]}</button>`).join('');
  m.innerHTML = `<div class="hbox" role="dialog" aria-modal="true" aria-label="Hire someone">
    <div class="hh"><b>Hire for ${esc(f.name)}</b><button class="x" data-close aria-label="Close">✕</button></div>
    <div class="hbody">
      <div class="hrow"><label>Model</label><div class="hseg">${seg('model', ['opus', 'fable', 'sonnet', 'haiku'], MODEL)}</div></div>
      <div class="hrow"><label>Rank</label><div class="hseg">${seg('band', ['junior', 'staff', 'senior', 'expert'], BAND)}</div>
        <label class="hbot" title="Ultracode on: drawn as a robot"><input type="checkbox" data-r="robot"> Robot</label></div>
      <div class="hlist" data-r="list"></div>
      <label class="hbrief"><span>The job</span><textarea data-r="brief" rows="4" maxlength="8000" placeholder="What should the new thread do? This is sent to the project chat, asking for a new thread."></textarea></label>
    </div>
    <div class="hf"><div class="hhint" data-r="hint"></div><button class="btn" data-close>Cancel</button><button class="btn primary" data-go>Hire</button></div>
  </div>`;
  m.hidden = false;
  const $ = (r) => m.querySelector(`[data-r="${r}"]`);
  const junior = () => st.model === 'sonnet' || st.model === 'haiku';
  // A candidate in their own clothes (no uniform yet), with their usual rank.
  const look = (p) => makeLook(p.id, { person: { genes: p.genes, custom: p.custom || null, role: null, since: p.since }, rank: { model: p.tier.model, band: p.tier.band, robot: p.robot, vip: p.vip } });
  const paintSeg = () => {
    m.querySelectorAll('[data-model]').forEach((b) => b.classList.toggle('on', b.dataset.model === st.model));
    m.querySelectorAll('[data-band]').forEach((b) => { b.classList.toggle('on', b.dataset.band === st.band); b.disabled = junior() && b.dataset.band !== 'junior'; });
    $('robot').checked = st.robot;
  };
  const paintList = () => {
    const el = $('list');
    if (!st.cast) { el.innerHTML = '<div class="hempty">Reading the cast…</div>'; return; }
    const free = st.cast.filter((p) => p.status === 'free' && (!p.held || p.held.floor === f.id) && p.tier.model === st.model && p.tier.band === st.band && !!p.robot === st.robot)
      .sort((a, b) => (b.lastFloor === f.id) - (a.lastFloor === f.id) || (b.jobs || 0) - (a.jobs || 0) || a.name.localeCompare(b.name));
    if (st.pick !== 'new' && !free.some((p) => p.id === st.pick)) st.pick = free.length ? free[0].id : 'new';
    const card = (p) => `<button class="hcard ${st.pick === p.id ? 'on' : ''}" data-pick="${esc(p.id)}" title="${esc(p.bio)}">
        <img src="${portraitUrl(look(p), 'idle', 'happy', '#2b2f45')}" alt=""><span class="hn">${esc(p.name)}${p.vip ? ' <i>★</i>' : ''}</span>
        <span class="hb">${esc(p.bio)}</span><span class="hj">${p.jobs ? `${jobsText(p.jobs)}${p.lastFloor === f.id ? ' · worked here' : ''}` : 'New face'}</span></button>`;
    el.innerHTML = `<div class="hlh">${free.length ? `${free.length} free · ${esc(tierText({ model: st.model, band: st.band, robot: st.robot }))}` : `Nobody of this rank is free right now`}</div>
      <div class="hcards">${free.slice(0, 60).map(card).join('')}<button class="hcard new ${st.pick === 'new' ? 'on' : ''}" data-pick="new"><span class="hplus">+</span><span class="hn">Someone new</span><span class="hb">A new face of this rank joins the cast.</span></button></div>`;
  };
  const paintHint = () => {
    const s = acc && signinCache.get(acc.key);
    if (acc && (!s || Date.now() - s.at > 20000)) panel.checkSignIn(acc.key);
    $('hint').innerHTML = st.msg ? `<span class="${st.warn ? 'warn' : ''}">${esc(st.msg)}</span>`
      : s && s.v === false ? '<span class="warn">To hire from here, sign in to claude.ai once for this account.</span> <button class="linkbtn" data-signin>Sign in</button>'
        : s && s.v === null ? 'Hiring from here needs the Pixel HQ desktop app running.'
          : 'They take the next new thread on this floor (within 15 min).';
    m.querySelector('[data-go]').disabled = st.busy || !$('brief').value.trim();
  };
  const load = async () => {
    try { const r = await (await fetch('/office/cast')).json(); st.cast = r.cast || []; } catch { st.cast = []; }
    if (!m.hidden) paintList();
  };
  const close = () => { m.hidden = true; m.innerHTML = ''; panel.onSignin = null; document.removeEventListener('keydown', onKey, true); };
  const onKey = (e) => { if (e.key === 'Escape' && !m.hidden) { e.stopPropagation(); close(); } };
  document.addEventListener('keydown', onKey, true);
  panel.onSignin = paintHint;
  m.onclick = async (e) => {
    if (e.target === m || e.target.closest('[data-close]')) return close();
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.model) { st.model = b.dataset.model; if (junior()) st.band = 'junior'; st.pick = null; st.msg = ''; paintSeg(); paintList(); paintHint(); return; }
    if (b.dataset.band) { st.band = b.dataset.band; st.pick = null; st.msg = ''; paintSeg(); paintList(); paintHint(); return; }
    if (b.dataset.pick) { st.pick = b.dataset.pick; paintList(); return; }
    if (b.hasAttribute('data-signin')) {
      if (!acc) return;
      await fetch('/office/signin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ account: acc.key }) }).catch(() => null);
      toast('Sign in on the claude.ai window. It closes by itself when you’re in.');
      signinCache.delete(acc.key);
      return;
    }
    if (b.hasAttribute('data-go')) {
      const brief = $('brief').value.trim();
      if (!brief || st.busy) return;
      st.busy = true; st.msg = 'Hiring…'; st.warn = false; paintHint();
      const body = { floorId: f.id, brief, tier: { model: st.model, band: st.band, robot: st.robot } };
      if (st.pick && st.pick !== 'new') body.personaId = st.pick;
      let r;
      try { r = await (await fetch('/office/hire', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json(); }
      catch { r = { ok: false, reason: 'offline' }; }
      st.busy = false;
      if (m.hidden) return;
      if (r.ok) { toast(`Sent to the project chat. ${r.persona ? r.persona.name : 'They'} take${r.persona ? 's' : ''} the next new thread on this floor.`); close(); panel.refresh(); return; }
      if (r.reason === 'signin' && acc) { signinCache.set(acc.key, { v: false, at: Date.now() }); st.msg = ''; toast(HIRE_FAIL.signin); }
      else { st.msg = (HIRE_FAIL[r.reason] || HIRE_FAIL.other) + (r.persona ? ` ${r.persona.name} stays reserved for this floor for 15 minutes.` : ''); st.warn = true; }
      paintHint();
      load(); // whoever was picked may be reserved now
    }
  };
  m.onchange = (e) => { if (e.target.matches('[data-r="robot"]')) { st.robot = e.target.checked; st.pick = null; paintList(); } };
  m.oninput = (e) => { if (e.target.matches('[data-r="brief"]')) { if (st.msg && !st.busy) st.msg = ''; paintHint(); } };
  paintSeg(); paintList(); paintHint(); load();
  setTimeout(() => $('brief') && $('brief').focus(), 0);
}

function lightbox(src) {
  let lb = document.getElementById('lightbox');
  if (!lb) {
    lb = document.createElement('div'); lb.id = 'lightbox';
    lb.innerHTML = '<img alt=""><div class="lbh">Click or press Esc to close</div>';
    lb.onclick = () => { lb.hidden = true; };
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') lb.hidden = true; });
    document.body.appendChild(lb);
  }
  lb.querySelector('img').src = src;
  lb.hidden = false;
}

// ---------- your avatar ----------
// o (optional) makes it edit someone else: {title, cur, base, look(pick), save(pick|null), rows, labels, note, keep}.
// keep: only what you pick is saved, so anything left alone stays as it was drawn.
export function avatarEditor(getPrefs, post, onSaved, o = {}) {
  const cur = { ...(o.save ? o.cur || {} : (getPrefs() || {}).me || {}) };
  const base = o.base || makeLook('you');
  const lookOfPick = o.look || ((p) => makeLook('you', { custom: p }));
  const rows = o.rows || ['style', 'hair', 'skin', 'top', 'kind', 'extra', 'acc'];
  const LIST = { style: [STYLES], hair: [HAIRS, true], skin: [SKINS, true], top: [TOPS, true], kind: [TOP_KINDS], extra: [EXTRAS], acc: [ACCS, true] };
  // Start from what is shown today.
  const idx = (arr, v) => (o.keep ? arr.indexOf(v) : Math.max(0, arr.indexOf(v)));
  const pick = {
    style: cur.style ?? idx(STYLES, base.style), hair: cur.hair ?? idx(HAIRS, base.pal.h[1]), skin: cur.skin ?? idx(SKINS, base.pal.s[1]),
    top: cur.top ?? idx(TOPS, base.pal.c[1]), kind: cur.kind ?? idx(TOP_KINDS, base.kind), extra: cur.extra ?? idx(EXTRAS, base.extra), acc: cur.acc ?? (o.keep ? idx(ACCS, base.pal.a[1]) : 0),
  };
  const clean = () => { const out = {}; for (const k of rows) if (Number.isInteger(pick[k]) && pick[k] >= 0) out[k] = pick[k]; return out; };
  let m = document.getElementById('avedit');
  if (!m) { m = document.createElement('div'); m.id = 'avedit'; document.body.appendChild(m); }
  const sw = (k, arr, color) => `<div class="avrow"><label>${(o.labels && o.labels[k]) || { style: 'Hair', hair: 'Hair colour', skin: 'Skin', top: 'Top colour', kind: 'Top', extra: 'Extra', acc: 'Hat and headphones colour' }[k]}</label><div class="avopts">${arr.map((v, i) => color
    ? `<button class="sw ${pick[k] === i ? 'on' : ''}" data-k="${k}" data-i="${i}" style="background:${v}" title="${v}"></button>`
    : `<button class="tx ${pick[k] === i ? 'on' : ''}" data-k="${k}" data-i="${i}">${v}</button>`).join('')}</div></div>`;
  const paint = () => {
    m.innerHTML = `<div class="avbox"><div class="avh"><b>${esc(o.title || 'Your avatar')}</b><button class="x" data-close>✕</button></div>
      <div class="avbody"><canvas class="avprev" width="26" height="38"></canvas><div class="avform">
      ${rows.map((k) => sw(k, LIST[k][0], LIST[k][1])).join('')}${o.note ? `<div class="avnote">${esc(o.note)}</div>` : ''}
      </div></div><div class="avf">${o.save ? '<button class="btn" data-reset title="Back to the look they were given">Reset</button><span style="flex:1"></span>' : ''}<button class="btn" data-close>Cancel</button><button class="btn primary" data-save>Save</button></div></div>`;
    const cv = m.querySelector('canvas');
    const sp = sprite(lookOfPick(o.keep ? clean() : pick), 'wave', 1, 'happy');
    // The sprite size belongs to chibi.js; the preview follows it.
    cv.width = sp.body.width; cv.height = sp.body.height;
    const ctx = cv.getContext('2d');
    ctx.drawImage(sp.body, 0, 0);
    if (sp.front) ctx.drawImage(sp.front, 0, 0);
  };
  paint();
  m.hidden = false;
  m.onclick = async (e) => {
    const b = e.target.closest('button');
    if (e.target === m || (b && b.hasAttribute('data-close'))) { m.hidden = true; return; }
    if (!b) return;
    if (b.dataset.k) { pick[b.dataset.k] = +b.dataset.i; paint(); return; }
    if (o.save && (b.hasAttribute('data-save') || b.hasAttribute('data-reset'))) {
      await o.save(b.hasAttribute('data-reset') ? null : clean());
      m.hidden = true; onSaved && onSaved();
      return;
    }
    if (b.hasAttribute('data-save')) {
      await post('/office/prefs', { me: pick });
      const p = getPrefs(); if (p) p.me = { ...pick };
      m.hidden = true; onSaved && onSaved();
    }
  };
}
