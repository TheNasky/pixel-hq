// Pixel HQ: data from the local engine (SSE), the floor of task rooms, and the UI around it.
import { Floor, PRESETS } from './rooms.js';
import { drawText } from './font.js';
import { Panel, toast } from './panel.js';
import { applyTextSize, stepTextSize, pct } from './textsize.js';
import { Activity } from './activity.js';
import { openSettings } from './settings.js';
import { STATE, ago } from './states.js';
import { esc } from './md.js';
import { initFocus } from './focus.js';

const $ = (id) => document.getElementById(id);

let model = null;
let accKey = localStorage.getItem('hq.acc');
let floorId = null;
let zoom = Number(localStorage.getItem('hq.zoom')) || 0;
let selected = null;

// ---------- logo ----------
(function logo() {
  const c = $('logo'), ctx = c.getContext('2d');
  c.width = 74; c.height = 11;
  ctx.fillStyle = '#e07a5f'; // tiny building
  ctx.fillRect(0, 2, 9, 9); ctx.fillStyle = '#f4f1e8';
  for (const [x, y] of [[2, 4], [5, 4], [2, 7], [5, 7]]) ctx.fillRect(x, y, 2, 2);
  ctx.fillStyle = '#e07a5f'; ctx.fillRect(3, 0, 3, 2);
  const w = drawText(ctx, 'PIXEL', 13, 2, '#f4f1e8');
  drawText(ctx, 'HQ', 13 + w + 4, 2, '#e07a5f');
})();

// ---------- data ----------
function connect() {
  const es = new EventSource('/office/events');
  es.onmessage = (e) => { const first = !model; model = JSON.parse(e.data); $('live').classList.remove('off'); render(); if (first) openFromHash(); };
  es.addEventListener('reload', () => location.reload());
  es.onerror = () => $('live').classList.add('off');
}

function currentAccount() {
  if (!model || !model.accounts.length) return null;
  return model.accounts.find((a) => a.key === accKey) || model.accounts[0];
}
function currentFloor(acc) {
  if (!acc) return null;
  const saved = floorId || localStorage.getItem('hq.floor.' + acc.key);
  return acc.projects.find((p) => p.id === saved) || acc.projects[0] || null;
}

function render() {
  const acc = currentAccount();
  if (!acc) { $('empty').hidden = false; return; }
  $('empty').hidden = true;
  accKey = acc.key;
  const floor = currentFloor(acc);
  floorId = floor && floor.id;
  renderAccount(acc);
  renderTabs(acc, floor);
  renderStats(floor);
  renderHealth();
  office.prefs = model.prefs || null; // the bosses' hand-made looks
  office.update(floor);
  if (panel.id) panel.refresh();
  if (bossPanel.id) bossPanel.refresh();
  syncFocus();
}

// ---------- header ----------
// Only touch the DOM when the markup really changed, so hovers and clicks are never interrupted.
function setHtml(el, html) { if (el._html !== html) { el.innerHTML = html; el._html = html; } }

function badgeHtml(c) {
  return ['question', 'stuck', 'review', 'working'].filter((k) => c[k]).map((k) => `<b class="bdg ${k}">${STATE[k].icon}${c[k]}</b>`).join('');
}

function renderAccount(acc) {
  setHtml($('acctBtn'), `<span class="who">${esc(acc.label)}</span>${badgeHtml(acc.counts)}<span class="caret">▾</span>`);
  $('acctBtn').title = model.accounts.length > 1 ? 'Switch account' : acc.label;
}

function renderTabs(acc, floor) {
  const shown = acc.projects.filter((p) => p.active > 0 || p.id === (floor && floor.id));
  const quiet = acc.projects.filter((p) => !shown.includes(p));
  setHtml($('tabs'), shown.map((p) => `<button class="tab ${floor && p.id === floor.id ? 'on' : ''} ${p.kind}" data-floor="${esc(p.id)}" title="${esc(p.kind === 'project' ? p.name : 'Sessions no project started')}">
      <span class="tn">${p.kind === 'freelance' ? '◇ ' : ''}${esc(p.name)}</span>${badgeHtml(p.counts)}<span class="tc">${p.active}</span></button>`).join('') +
    (quiet.length ? `<button class="tab more" id="moreBtn">+${quiet.length} quiet ▾</button>` : ''));
}

function renderStats(floor) {
  const c = (floor && floor.counts) || {};
  const items = [
    ['working', c.working || 0, 'working'],
    ['question', c.question || 0, 'need you'],
    ['review', c.review || 0, 'to review'],
    ['stuck', c.stuck || 0, 'stuck'],
    ['cafeteria', (c.cafeteria || 0) + (c.done || 0), 'on a break'],
  ];
  setHtml($('stats'), items.map(([k, n, l]) => `<button class="stat ${k} ${n ? '' : 'zero'}" data-statfilter="${k}" title="${n} ${l}: click to show only these"><i>${STATE[k].icon}</i><b>${String(n).padStart(2, '0')}</b><span>${l}</span></button>`).join(''));
}

function renderHealth() {
  const h = model.health || [];
  $('health').hidden = !h.length;
  $('health').textContent = h.length ? '⚠ A data source changed: ' + h.map((x) => `${x.source}: ${x.problem}`).join(' · ') : '';
}

setInterval(() => { const d = new Date(); $('clock').textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }, 1000);

// ---------- menus ----------
function openMenu(anchor, html, onPick) {
  const m = $('menu');
  m.innerHTML = html; m.hidden = false;
  const r = anchor.getBoundingClientRect();
  m.style.top = r.bottom + 6 + 'px';
  m.style.left = Math.min(r.left, window.innerWidth - m.offsetWidth - 8) + 'px';
  m.onclick = (e) => { const it = e.target.closest('[data-v]'); if (it) { onPick(it.dataset.v); m.hidden = true; } };
  setTimeout(() => document.addEventListener('click', closeMenu, { once: true }), 0);
}
function closeMenu(e) { if (!e || !$('menu').contains(e.target)) $('menu').hidden = true; else document.addEventListener('click', closeMenu, { once: true }); }

$('acctBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  if (!model) return;
  openMenu($('acctBtn'), model.accounts.map((a) => `<div class="mi ${a.key === accKey ? 'on' : ''}" data-v="${esc(a.key)}"><span>${esc(a.label)}</span>${badgeHtml(a.counts)}<small>${((n) => `${n} active floor${n === 1 ? '' : 's'}`)(a.projects.filter((p) => p.active).length)}</small><small class="si" data-si="${esc(a.key)}"></small></div>`).join('') +
    '<div class="mnote">Signing in to claude.ai once per account lets you reply from here and opens the boss chat.</div>', (v) => {
    accKey = v; localStorage.setItem('hq.acc', v); floorId = null; closePanel(); render();
  });
  // Each account's claude.ai sign-in, filled in as the app answers.
  for (const a of model.accounts) {
    fetch('/office/signin?account=' + encodeURIComponent(a.key)).then((r) => r.json()).then((r) => {
      const el = document.querySelector(`#menu [data-si="${CSS.escape(a.key)}"]`);
      if (!el || r.reason === 'noapp') return;
      el.innerHTML = r.signedIn ? '<span class="sok">● claude.ai connected</span>' : `<button class="linkbtn" data-signin="${esc(a.key)}">Sign in to claude.ai</button>`;
    }).catch(() => {});
  }
});
$('menu').addEventListener('click', (e) => {
  const b = e.target.closest('[data-signin]');
  if (!b) return;
  e.stopPropagation();
  fetch('/office/signin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ account: b.dataset.signin }) }).catch(() => {});
  b.textContent = 'Sign in on the claude.ai window…'; b.disabled = true;
}, true);

document.addEventListener('click', (e) => {
  const tab = e.target.closest('[data-floor]');
  if (tab) { pickFloor(tab.dataset.floor); return; }
  if (e.target.closest('#moreBtn')) {
    e.stopPropagation();
    const acc = currentAccount();
    const quiet = acc.projects.filter((p) => !(p.active > 0) && p.id !== floorId);
    openMenu($('moreBtn'), quiet.map((p) => `<div class="mi" data-v="${esc(p.id)}"><span>${esc(p.name)}</span><small>${p.workers.length} past sessions · ${ago(p.lastActivityAt)}</small></div>`).join(''), pickFloor);
    return;
  }
  const st = e.target.closest('[data-statfilter]');
  if (st) { const v = st.dataset.statfilter; $('stateFilter').value = $('stateFilter').value === v ? '' : v; applyFilter(); }
});

function pickFloor(id) {
  floorId = id; localStorage.setItem('hq.floor.' + accKey, id); closePanel(); render();
  $('wrap').scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------- the floor ----------
function workerById(id) {
  if (!id) return null;
  const f = currentFloor(currentAccount());
  if (!f) return null;
  if (id.startsWith('boss:')) return { id, isBoss: true, floor: f };
  return f.workers.find((w) => w.id === id) || null;
}

const office = new Floor($('floor'), {
  onHover(target, e) {
    const tip = $('tip');
    $('floor').style.cursor = target ? 'pointer' : 'default';
    if (!target || !e) { tip.hidden = true; return; }
    const w = workerById(target.id);
    if (!w) { tip.hidden = true; return; }
    if (w.isBoss) {
      tip.innerHTML = `<div class="tt">${esc(w.floor.kind === 'project' ? w.floor.name : 'Freelancers')}</div><div class="ts boss">★ The coordinator: this project's main chat · click to open it</div>`;
    } else if (target.helper) {
      const h = target.helper;
      tip.innerHTML = `<div class="tt">${esc(h.desc)}</div><div class="ts ${h.state === 'working' ? 'working' : h.state === 'done' ? 'done' : 'stuck'}">Helper · ${esc(h.type)} · ${esc(h.state)} · ${ago(h.doneAt || h.at)}</div><div class="tw">Sent out by “${esc(w.title)}”. Click to read that thread.</div>`;
    } else {
      const s = STATE[w.state] || STATE.working;
      tip.innerHTML = `${w.person ? `<div class="tn">${w.rank && w.rank.vip ? '<b class="tvip">★</b> ' : ''}${esc(w.person.name)} · ${esc(w.person.roleLabel || '')}${w.rank && w.rank.label ? ` <span class="trk">${esc(w.rank.label)}</span>` : ''}</div>` : ''}<div class="tt">${esc(w.title)}</div>${w.person && w.person.bio ? `<div class="tb">${esc(w.person.bio)}</div>` : ''}<div class="ts ${w.state}">${s.icon} ${s.label} · ${ago(w.lastActivityAt)}</div><div class="tw">${esc(w.why)}</div>`;
    }
    tip.hidden = false;
    const x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 10);
    const y = e.clientY + 16 + tip.offsetHeight > window.innerHeight ? e.clientY - tip.offsetHeight - 10 : e.clientY + 16;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  },
  onPick(target) {
    $('tip').hidden = true;
    if (target) openPanel(target.id); else if (!focus.on) closePanel(); // in Focus the thread stays
  },
});

// ---------- filter / zoom / pause ----------
function applyFilter() {
  const q = $('q').value.trim().toLowerCase();
  const sf = $('stateFilter').value;
  if (!q && !sf) { office.filter = null; office.syncLabels(); return; }
  office.filter = (w) => {
    if (!w || !w.state) return false;
    if (sf === 'needs' && !['question', 'stuck', 'review'].includes(w.state)) return false;
    if (['working', 'question', 'stuck', 'review'].includes(sf) && w.state !== sf) return false;
    if (sf === 'cafeteria' && !['cafeteria', 'done'].includes(w.state)) return false;
    if (q && !`${w.title} ${w.brief} ${w.why} ${w.cwd} ${(w.helpers || []).map((h) => h.desc).join(' ')}`.toLowerCase().includes(q)) return false;
    return true;
  };
  office.syncLabels();
}
$('q').addEventListener('input', applyFilter);
$('stateFilter').addEventListener('change', applyFilter);

function resize() { office.resize($('wrap').offsetWidth - 32, zoom, $('wrap').offsetHeight - 36); } // the outer size: a scrollbar coming or going must not re-plan the floor; // the default zoom fits the whole floor
// re-plan the floor a moment after the window stops changing shape
let resizeT = 0, resized = false;
new ResizeObserver(() => { if (!resized) { resized = true; resize(); return; } clearTimeout(resizeT); resizeT = setTimeout(resize, 140); }).observe($('wrap'));
// Focus keeps a zoom of its own (by default it fits the column: its own scale, see planFocus in layout.js)
const zkey = () => (focus.on ? 'hq.zoomF' : 'hq.zoom');
$('zIn').onclick = () => { zoom = Math.min(4, Math.round(((zoom || office.scale) + 0.5) * 2) / 2); localStorage.setItem(zkey(), zoom); resize(); };
$('zOut').onclick = () => { zoom = Math.max(0.5, Math.round(((zoom || office.scale) - 0.5) * 2) / 2); localStorage.setItem(zkey(), zoom); resize(); };
// the floor plan to draw: a picker beside the zoom buttons
{
  const sel = document.createElement('select'); sel.id = 'layoutSel'; sel.title = 'Office layout';
  sel.innerHTML = PRESETS.map((p) => `<option value="${p.key}">${p.label}</option>`).join('');
  sel.value = localStorage.getItem('hq.layout') || 'open'; office.preset = sel.value || 'open';
  sel.onchange = () => { localStorage.setItem('hq.layout', sel.value); office.setPreset(sel.value); sel.blur(); };
  $('pause').after(sel);
}
$('zFit').onclick = () => { zoom = 0; localStorage.removeItem(zkey()); resize(); };
$('pause').onclick = () => { office.paused = !office.paused; $('pause').classList.toggle('on', office.paused); $('pause').title = office.paused ? 'Resume animation' : 'Pause animation'; };

applyTextSize();
document.addEventListener('keydown', (e) => {
  // Ctrl + / Ctrl − / Ctrl 0: bigger, smaller or default text.
  if ((e.ctrlKey || e.metaKey) && !e.altKey && ['=', '+', '-', '_', '0'].includes(e.key)) {
    e.preventDefault();
    toast('Text size ' + pct(stepTextSize(e.key === '0' ? 0 : e.key === '-' || e.key === '_' ? -1 : 1)));
    return;
  }
  // N: the next session that needs you (not while typing).
  if ((e.key === 'n' || e.key === 'N') && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target.closest && e.target.closest('input, textarea, select, [contenteditable]'))) { openNextNeed(); return; }
  if (e.key !== 'Escape') return;
  // Esc closes only the topmost thing: a picture, a dialog, a list or menu, and only then the panel.
  const shown = (id) => { const el = document.getElementById(id); return el && !el.hidden; };
  if (shown('avedit')) { $('avedit').hidden = true; return; }
  if (shown('lightbox') || shown('settings') || shown('activity')) return; // they close themselves
  if (!$('menu').hidden) { $('menu').hidden = true; return; }
  const pm = document.querySelector('.pmenu:not([hidden])');
  if (pm) { pm.hidden = true; return; }
  // A reply being typed is not thrown away: the first Esc only leaves the box.
  if (e.target.matches && e.target.matches('textarea[data-r="reply"]') && e.target.value.trim()) { e.target.blur(); return; }
  if (focus.on) return; // in Focus both chats always stay
  closePanel(false);
});

// ---------- panels ----------
// Threads open on the right; the coordinator's chat docks on the left, so both can be open side by side.
const panelOpts = (side) => ({
  side,
  getWorker: (id) => workerById(id),
  getFloor: () => currentFloor(currentAccount()),
  getAccount: () => currentAccount(),
  getPrefs: () => (model ? (model.prefs = model.prefs || {}) : {}),
  getNeeds: () => needsQueue(),
  getRoles: () => (model && model.roles) || [],
  openNext: () => openNextNeed(),
  // A thread link clicked inside the project chat: that thread opens on the right, the chat stays put.
  // A thread clicked in the coordinator's chat: by its id when the link has one, else by its title
  // (claude.ai writes "Title — Needs attention", so the clicked text starts with the title).
  floorTitles: () => (((currentFloor(currentAccount()) || {}).workers) || []).map((x) => String(x.title || '').trim().toLowerCase()).filter(Boolean),
  openThread: (threadId, title) => {
    const f = currentFloor(currentAccount());
    const ws = (f && f.workers) || [];
    const t = String(title || '').trim().toLowerCase();
    const w = (threadId && ws.find((x) => String(x.link || '').includes('thread=' + threadId)))
      || (t && ws.filter((x) => x.title && t.startsWith(String(x.title).trim().toLowerCase())).sort((a, b) => b.title.length - a.title.length)[0]);
    if (w) { openPanel(w.id); return true; }
    return false;
  },
  onClose: () => { selected = panel.id || bossPanel.id || null; office.selected = selected; office.syncLabels(); },
  post,
  isFocus: () => focus.on,
  // In Focus a closed column stays, calm and empty.
  blank: () => (!focus.on ? '' : side === 'right' ? 'Pick someone on the right to read their thread' : model ? 'This floor has no project chat' : ''),
});
const panel = new Panel($('panel'), panelOpts('right'));
const bossPanel = new Panel($('bosspanel'), panelOpts('left'));
const isBossId = (id) => String(id).startsWith('boss:');
function openPanel(id) {
  $('tip').hidden = true; selected = id; office.selected = id;
  const p = isBossId(id) ? bossPanel : panel;
  p.show(id); office.syncLabels();
  // If the panel now covers that room, scroll the floor (never re-lay it out) so it shows.
  if (p === panel && !focus.on) requestAnimationFrame(() => { if (selected === id) office.reveal(id, $('panel')); });
}
// The hover card must not linger when the pointer leaves the window or the panel opens over it.
document.addEventListener('mouseleave', () => { $('tip').hidden = true; });
window.addEventListener('blur', () => { $('tip').hidden = true; });
// Esc closes the thread first, then the project chat; switching floor or account closes both.
function closePanel(all = true) {
  // Focus: only the thread closes (to its empty state); the project chat follows the floor.
  if (focus.on) { if (panel.id) panel.close(); syncFocus(); return; }
  if (panel.id) panel.close();
  else if (bossPanel.id) bossPanel.close();
  if (all && bossPanel.id) bossPanel.close();
  selected = panel.id || bossPanel.id || null; office.selected = selected; office.syncLabels();
}

// Opens any worker, on any account and floor (popups, links and "next" use this).
function openWorker(id) {
  if (!model || !id) return false;
  for (const a of model.accounts) for (const p of a.projects) {
    if (!p.workers.some((w) => w.id === id) && id !== 'boss:' + p.id) continue;
    if (a.key !== accKey || p.id !== floorId) {
      accKey = a.key; localStorage.setItem('hq.acc', a.key);
      floorId = p.id; localStorage.setItem('hq.floor.' + a.key, p.id);
      closePanel(); render();
    }
    openPanel(id);
    return true;
  }
  return false;
}

// Everyone who needs you, on every account: questions first, then stuck, then things to review.
const NEED_ORDER = { question: 0, stuck: 1, review: 2 };
function needsQueue() {
  if (!model) return [];
  const out = [];
  for (const a of model.accounts) for (const p of a.projects) for (const w of p.workers) {
    if (w.state in NEED_ORDER) out.push({ id: w.id, title: w.title, state: w.state, at: w.lastActivityAt, floor: p.name, account: a.label });
  }
  return out.sort((x, y) => NEED_ORDER[x.state] - NEED_ORDER[y.state] || y.at - x.at);
}
function openNextNeed() {
  const q = needsQueue();
  if (!q.length) return false;
  const i = q.findIndex((x) => x.id === selected);
  return openWorker(q[(i + 1) % q.length].id);
}

// Links into the office: #open=<session id>.
function openFromHash() {
  const m = location.hash.match(/^#open=([\w:-]+)/);
  if (m && model && openWorker(decodeURIComponent(m[1]))) history.replaceState(null, '', location.pathname);
}
window.addEventListener('hashchange', openFromHash);

// ---------- Focus mode ----------
// The coordinator's chat opens for the current floor by itself and follows floor and account
// switches; the thread column shows the selected thread, or its empty state.
function syncFocus() {
  if (!focus.on) return;
  const f = currentFloor(currentAccount());
  if (f) { if (bossPanel.id !== 'boss:' + f.id) bossPanel.show('boss:' + f.id); } else if (bossPanel.id || bossPanel.root.hidden) bossPanel.close();
  if (!panel.id && panel.root.hidden) panel.close(); // shows the empty state
}
const focus = initFocus({
  button: $('focusBtn'),
  onToggle(on) {
    office.setFocus(on); // the floor keeps only the teams at work, or shows the whole office again
    zoom = Number(localStorage.getItem(zkey())) || 0; resize(); // each layout has its own zoom
    if (on) syncFocus();
    else { if (!panel.id) panel.close(); bossPanel.close(); } // back to the classic layout: a thread stays open, the chat closes
    for (const p of [panel, bossPanel]) if (p.id) { const h = p.$('head'); if (h) h._html = null; p.refresh(); } // the close buttons come and go
    $('tip').hidden = true;
  },
});
office.focus = focus.on; // before the first plan: no data has come in yet
zoom = Number(localStorage.getItem(zkey())) || 0;

// In the desktop app the window has no title bar of its own: the top bar is it (style.css, main.js).
if (/Electron\//.test(navigator.userAgent)) document.body.classList.add('app');

const activity = new Activity({ button: $('activityBtn'), count: $('actCount'), openWorker, getModel: () => model });
$('settingsBtn').addEventListener('click', openSettings);

async function post(url, body) {
  try { await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); } catch {}
}

// The side panel starts under the header, so the account switcher and counters stay usable.
{
  // Where the panel starts: under the header, or (narrow windows, see style.css) under the tools
  // row, so the floor tabs, search, zoom, Activity and Settings stay reachable with a thread open.
  const tops = () => {
    document.documentElement.style.setProperty('--top', document.querySelector('.top').offsetHeight + 'px');
    document.documentElement.style.setProperty('--tools-bottom', Math.round(document.querySelector('.tools').getBoundingClientRect().bottom) + 'px');
  };
  const ro = new ResizeObserver(tops);
  ro.observe(document.querySelector('.top')); ro.observe(document.querySelector('.tools')); ro.observe(document.getElementById('tabs'));
  addEventListener('resize', tops);
}
syncFocus();
resize();
connect();
// For debugging from the browser console only.
window.hq = { office, get model() { return model; }, currentFloor: () => currentFloor(currentAccount()), openPanel, openWorker, needsQueue, openNextNeed };
