const api = window.cn;
let tab = 'needs', lane = '', S = null, focusId = null, scrollPending = false;
const NEEDS = ['waiting', 'feedback', 'quick', 'stuck'];
const KIND = { waiting: 'Waiting on you', feedback: 'Needs your eyes', quick: 'Quick answer', stuck: 'Stuck', working: 'Working', done: 'Done', info: 'Message' };
const IMP = { critical: 0, high: 1, normal: 2, low: 3 };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const laneOf = (i) => i.project + (i.account ? ' · ' + i.account : '');

function ago(t) {
  const m = Math.round((S.now - t) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return m + ' min';
  const h = Math.floor(m / 60); if (h < 24) return h + ' h ' + (m % 60) + ' min';
  return Math.floor(h / 24) + ' d ' + (h % 24) + ' h';
}

function card(i) {
  const needs = NEEDS.includes(i.kind) && i.status === 'open';
  const since = needs ? i.needSince || i.created : i.updated;
  const old = needs && S.now - since > 60 * 60000;
  const snoozed = i.snoozeUntil > S.now;
  return `<div class="card size-${i.size} imp-${i.importance} ${i.id === focusId ? 'focus' : ''}" style="border-left-color:${window.cnColor(i)}" id="c-${i.id}">
    <span class="k">${window.cnIcon(i, i.size === 'small' ? 22 : 30, KIND[i.kind] + ' · ' + i.importance)}</span>
    <div class="body">
      <div class="title">${esc(i.title)}</div>
      <div class="meta">
        <span>${KIND[i.kind]}</span>
        ${i.importance !== 'normal' ? `<span class="chip imp-${i.importance}">${i.importance}</span>` : ''}
        <span class="chip">${i.size}</span>
        ${i.model ? `<span class="chip model">${esc(i.model)}</span>` : ''}
        <span>${esc(laneOf(i))}</span>
        <span class="age ${old ? 'old' : ''}">${needs ? 'waiting ' : ''}${ago(since)}</span>
        ${i.pings ? `<span>${i.pings} reminder${i.pings > 1 ? 's' : ''}</span>` : ''}
        ${i.ackAt ? '<span>✓ got it</span>' : ''}${snoozed ? '<span>💤 snoozed</span>' : ''}
      </div>
      ${i.detail ? `<div class="detail">${esc(i.detail)}</div>` : ''}
      <div class="acts">
        ${needs && !i.ackAt ? `<button data-a="ack" data-id="${i.id}" title="Stop timed reminders for this one">Got it</button>` : ''}
        ${needs && !snoozed ? `<button data-a="snooze" data-id="${i.id}">Snooze 1 h</button>` : ''}
        ${i.status === 'open' ? `<button data-a="dismiss" data-id="${i.id}">Dismiss</button>` : `<button data-a="reopen" data-id="${i.id}">Reopen</button><button data-a="delete" data-id="${i.id}">Delete</button>`}
      </div>
    </div></div>`;
}

function render() {
  const items = S.items.filter(i => !lane || laneOf(i) === lane);
  const needs = items.filter(i => i.status === 'open' && NEEDS.includes(i.kind))
    .sort((a, b) => (a.kind === 'stuck' ? -1 : 0) - (b.kind === 'stuck' ? -1 : 0) || IMP[a.importance] - IMP[b.importance] || (a.needSince || a.created) - (b.needSince || b.created));
  const working = items.filter(i => i.status === 'open' && !NEEDS.includes(i.kind)).sort((a, b) => b.updated - a.updated);
  const done = items.filter(i => i.status === 'closed').sort((a, b) => b.updated - a.updated).slice(0, 100);
  document.getElementById('c-needs').textContent = needs.length || '';
  document.getElementById('c-working').textContent = '';
  const el = document.getElementById('list');
  let html = '';
  if (tab === 'feed') {
    html = S.feed.filter(f => !lane || (f.project && laneOf(f) === lane)).map(f => `<div class="feed"><time>${new Date(f.t).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time><span>${f.project ? `<span class="p">${esc(f.project)}</span> ` : ''}${esc(f.text)}</span></div>`).join('');
  } else {
    const list = tab === 'needs' ? needs : tab === 'working' ? working : done;
    if (tab === 'needs' && !lane) {
      const groups = {};
      for (const i of list) (groups[laneOf(i)] ||= []).push(i);
      html = Object.entries(groups).map(([g, l]) => `<h3>${esc(g)}</h3>` + l.map(card).join('')).join('');
    } else html = list.map(card).join('');
  }
  el.innerHTML = html || `<div class="empty">${tab === 'needs' ? 'Nothing waiting on you.' : 'Nothing here.'}</div>`;
  const t = document.getElementById('tunnel');
  t.className = 'tunnel ' + S.tunnel.state;
  t.textContent = S.tunnel.state === 'online' ? 'online' : S.tunnel.state;
  t.title = S.tunnel.detail || '';
  const lg = document.getElementById('login');
  lg.classList.toggle('hidden', !['needs-login', 'error'].includes(S.tunnel.state));
  document.getElementById('loginText').textContent = S.tunnel.detail;
  document.getElementById('loginBtn').classList.toggle('hidden', S.tunnel.state !== 'needs-login');
  const lanes = [...new Set(S.items.map(laneOf))].sort();
  const sel = document.getElementById('lane');
  sel.innerHTML = '<option value="">All projects</option>' + lanes.map(l => `<option ${l === lane ? 'selected' : ''}>${esc(l)}</option>`).join('');
  if (S.settings && document.activeElement?.id !== 'vol') { document.getElementById('style').value = S.settings.notifyStyle; document.getElementById('vol').value = S.settings.volume; }
  if (focusId && scrollPending) { const el = document.getElementById('c-' + focusId); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); scrollPending = false; } }
}

async function load() { S = await api.state(); render(); }

document.addEventListener('click', async (e) => {
  const b = e.target.closest('button, select, input');
  if (!b) return;
  if (b.tagName !== 'BUTTON') return;
  if (b.dataset.tab) { tab = b.dataset.tab; document.querySelectorAll('nav button').forEach(x => x.classList.toggle('on', x === b)); render(); }
  else if (b.dataset.a) { await api.action(b.dataset.id, b.dataset.a); load(); }
  else if (b.id === 'copy') { await api.copyUrl(); b.textContent = 'Copied!'; setTimeout(() => b.textContent = 'Copy connector URL', 1500); }
  else if (b.id === 'loginBtn') api.tunnelLogin();
  else if (b.id === 'test') api.testToast();
  else if (b.id === 'settingsBtn') document.getElementById('settings').classList.toggle('hidden');
  else if (b.id === 'hear') { const v = +document.getElementById('vol').value; ['waiting', 'quick', 'done', 'stuck'].forEach((k, n) => setTimeout(() => window.cnSound(k, { volume: v || 0.7 }), n * 1300)); }
});
document.getElementById('style').addEventListener('change', (e) => api.settings({ notifyStyle: e.target.value }));
document.getElementById('vol').addEventListener('change', (e) => { api.settings({ volume: +e.target.value }); window.cnSound('quick', { volume: +e.target.value }); });
document.getElementById('legend').innerHTML = window.cnLegend();
document.getElementById('lane').addEventListener('change', (e) => { lane = e.target.value; render(); });
api.onChanged(load);
api.onFocus(async (id) => { focusId = id; scrollPending = true; lane = ''; S = await api.state(); const it = S.items.find(i => i.id === id); tab = !it || it.status === 'closed' ? 'done' : NEEDS.includes(it.kind) ? 'needs' : 'working'; document.querySelectorAll('nav button').forEach(x => x.classList.toggle('on', x.dataset.tab === tab)); load(); });
setInterval(load, 30000);
load();
