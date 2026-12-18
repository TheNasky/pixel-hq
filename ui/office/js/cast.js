// The staff directory: everyone who works (or has worked) here, with their rank, what they are doing now, and
// a card to read and edit each one. Opened from Settings. Data: GET /office/cast, POST /office/cast/edit.
// Until the server has those, the people on today's floors are listed instead (read-only edits still post).
import { makeLook, meLook, sprite, MODELS, BANDS, STYLES, HAIRS, SKINS, ACCS, EXTRAS, BEARDS, AGES, BUILDS, SW } from './chibi.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BAND_LABEL = { junior: 'Junior', staff: 'Staff', senior: 'Senior', expert: 'Expert' };
const BAND_HINT = { junior: 'Opus low · Sonnet · Haiku', staff: 'medium effort', senior: 'high effort', expert: 'xhigh / max effort' };
const QUIRKS = { coffee: 'Lives by the coffee machine', arcade: 'Owns the arcade high score', pingpong: 'Unbeaten at ping-pong', read: 'Always has a book open', chat: 'Knows all the gossip', nap: 'Champion napper', snack: 'First at the snack shelf', phone: 'Scrolling in the corner' };
const STATUS = { working: 'Working', idle: 'On a break', free: 'Free' };
const ROLE_LABEL = { lore: 'Lore keeper', animation: 'Animator', modeling: '3D modeler', level: 'Level designer', art: 'Artist', audio: 'Sound designer', tech: 'Tech artist', gameplay: 'Gameplay programmer', ui: 'UI designer', design: 'Game designer', qa: 'QA tester', research: 'Researcher', devops: 'Build engineer', producer: 'Producer', engineer: 'Engineer' };

let cssDone = false;
function css() {
  if (cssDone) return;
  cssDone = true;
  if (document.querySelector('link[data-cast]')) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../cast.css', import.meta.url).href; l.dataset.cast = '1';
  document.head.appendChild(l);
}

// ----- data -----
const rankOf = (c) => ({ model: (c.rank && c.rank.model) || (c.tier && c.tier.model) || 'opus', band: (c.rank && c.rank.band) || (c.tier && c.tier.band) || 'staff', robot: !!(c.robot || (c.rank && c.rank.robot)), vip: !!(c.vip || (c.rank && c.rank.vip)) });
function normal(c) {
  const r = rankOf(c);
  return { ...c, id: String(c.id), name: c.name || 'Someone', role: c.role || 'engineer', roleLabel: c.roleLabel || ROLE_LABEL[c.role] || 'Engineer', genes: c.genes || null, custom: c.custom || c.look || null,
    bio: c.bio || '', quirk: c.quirk || '', jobs: c.jobs | 0, status: STATUS[c.status] ? c.status : 'free', floor: c.floor || '', tier: { model: r.model, band: r.band }, robot: r.robot, vip: r.vip };
}
// The people on the floors right now, for when the server has no cast list yet.
function fromFloors() {
  const out = [], m = window.hq && window.hq.model;
  if (m) for (const a of m.accounts || []) for (const p of a.projects || []) for (const w of p.workers || []) {
    if (!w.person || !w.person.genes) continue;
    out.push({ ...w.person, id: w.person.id || w.id, wid: w.id, rank: w.rank || null, tier: w.person.tier || (w.rank ? { model: w.rank.model, band: w.rank.band } : null), status: w.state === 'cafeteria' ? 'idle' : 'working', floor: p.name || p.title || '' });
  }
  return out;
}
async function load() {
  try {
    const r = await fetch('/office/cast');
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    const list = Array.isArray(j) ? j : j.cast || j.people || j.personas || [];
    return { list: list.map(normal), live: true };
  } catch { return { list: fromFloors().map(normal), live: false }; }
}
const lookOf = (c, custom = c.custom) => makeLook(c.wid || c.id, { person: { role: c.role, genes: c.genes, custom, since: c.since }, rank: { model: c.tier.model, band: c.tier.band, robot: c.robot, vip: c.vip } });

// ----- drawing -----
// A character on a canvas: the top `rows` rows of the sprite, one canvas pixel per sprite pixel (CSS scales it up).
function paint(cv, look, pose = 'stand', frame = 0, expr = 'normal') {
  const sp = sprite(look, pose, frame, expr), x = cv.getContext('2d');
  x.clearRect(0, 0, cv.width, cv.height);
  x.drawImage(sp.body, 0, 0); if (sp.front) x.drawImage(sp.front, 0, 0);
}
const canvas = (rows, cls) => { const c = document.createElement('canvas'); c.width = SW; c.height = rows; c.className = cls; return c; };
const badge = (c) => `<span class="cd-rank m-${c.tier.model}${c.robot ? ' bot' : ''}" title="${esc(MODELS[c.tier.model].name)} · ${esc(BAND_HINT[c.tier.band])}"><i></i>${esc(MODELS[c.tier.model].name)} · ${esc(BAND_LABEL[c.tier.band])}${c.robot ? ' · Robot' : ''}</span>`;
const statusHtml = (c) => `<span class="cd-st s-${c.status}"><i></i>${c.status === 'working' && c.floor ? 'On ' + esc(c.floor) : STATUS[c.status]}</span>`;

// ----- the directory -----
export async function openCast() {
  css();
  let box = document.getElementById('castdir');
  if (!box) { box = document.createElement('div'); box.id = 'castdir'; document.body.appendChild(box); }
  box.hidden = false;
  box.innerHTML = '<div class="cd-win"><div class="cd-load">Calling everyone in…</div></div>';
  const S = { list: [], live: false, q: '', band: '', model: '', status: '', open: null, timer: 0 };
  const close = () => { box.hidden = true; box.textContent = ''; document.removeEventListener('keydown', key, true); clearInterval(S.timer); };
  const key = (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    if (box.querySelector('.cd-legend')) box.querySelector('.cd-legend').remove(); else if (S.open) showCard(null); else close();
  };
  document.addEventListener('keydown', key, true);

  const d = await load();
  S.list = d.list; S.live = d.live;
  const n = (f) => S.list.filter(f).length;
  box.innerHTML = `<div class="cd-win">
    <header class="cd-head">
      <div class="cd-title"><b>Staff directory</b><span>${S.list.length} people · ${n((c) => c.status === 'working')} working · ${n((c) => c.status === 'idle')} on a break · ${n((c) => c.status === 'free')} free</span></div>
      <label class="cd-search"><svg viewBox="0 0 16 16" width="14" height="14"><path d="M6.5 1a5.5 5.5 0 0 1 4.38 8.82l3.65 3.65-1.06 1.06-3.65-3.65A5.5 5.5 0 1 1 6.5 1zm0 1.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" fill="currentColor"/></svg><input placeholder="Search a name, role or bio…" autocomplete="off" data-q></label>
      <button class="cd-btn" data-legend title="What each look means">Rank legend</button>
      <button class="cd-x" data-close title="Close (Esc)">✕</button>
    </header>
    <div class="cd-filters">
      <div class="cd-chips" data-f="band"><span>Tier</span><button class="on" data-v="">All</button>${BANDS.map((b) => `<button data-v="${b}">${BAND_LABEL[b]}</button>`).join('')}<button data-v="robot">Robots</button><button data-v="vip">★ VIP</button></div>
      <div class="cd-chips" data-f="model"><span>Model</span><button class="on" data-v="">All</button>${['opus', 'fable', 'sonnet', 'haiku'].map((m) => `<button data-v="${m}" class="m-${m}"><i></i>${MODELS[m].name}</button>`).join('')}</div>
      <div class="cd-chips" data-f="status"><span>Status</span><button class="on" data-v="">All</button>${Object.keys(STATUS).map((s) => `<button data-v="${s}">${STATUS[s]}</button>`).join('')}</div>
    </div>
    <div class="cd-body"><div class="cd-grid"></div><aside class="cd-card" hidden></aside></div>
    ${S.live ? '' : '<div class="cd-note">Showing the people on today\'s floors. The full cast appears once the office server lists it.</div>'}
  </div>`;
  const grid = box.querySelector('.cd-grid'), cardEl = box.querySelector('.cd-card');

  const match = (c) => {
    if (S.band === 'robot' ? !c.robot : S.band === 'vip' ? !c.vip : S.band && c.tier.band !== S.band) return false;
    if (S.model && c.tier.model !== S.model) return false;
    if (S.status && c.status !== S.status) return false;
    if (S.q) { const q = S.q.toLowerCase(); if (!`${c.name} ${c.roleLabel} ${c.bio} ${c.floor} ${MODELS[c.tier.model].name} ${c.tier.band}`.toLowerCase().includes(q)) return false; }
    return true;
  };
  const tile = (c) => {
    const t = document.createElement('button');
    t.className = `cd-tile m-${c.tier.model}${c.vip ? ' vip' : ''}${S.open === c.id ? ' on' : ''}`; t.dataset.id = c.id;
    const cv = canvas(46, 'cd-face');
    t.innerHTML = `<span class="cd-stage"></span><b>${c.vip ? '<em>★</em> ' : ''}${esc(c.name)}</b><small>${esc(c.roleLabel)}</small>${badge(c)}${statusHtml(c)}`;
    t.querySelector('.cd-stage').appendChild(cv);
    t._paint = (hover) => paint(cv, lookOf(c), hover ? 'wave' : 'stand', hover ? 1 : 0, hover || c.status === 'working' ? 'happy' : 'normal');
    return t;
  };
  let job = 0;
  const fill = () => {
    const mine = ++job, list = S.list.filter(match);
    grid.textContent = '';
    if (!list.length) { grid.innerHTML = '<div class="cd-none">Nobody matches. Try another filter.</div>'; return; }
    // tiles appear at once; their portraits are drawn a few per frame so opening never stalls
    const tiles = list.map(tile), frag = document.createDocumentFragment();
    tiles.forEach((t) => frag.appendChild(t));
    grid.appendChild(frag);
    let i = 0;
    const step = () => { if (mine !== job) return; const end = Math.min(tiles.length, i + 24); for (; i < end; i++) tiles[i]._paint(false); if (i < tiles.length) requestAnimationFrame(step); };
    step();
  };
  fill();

  // ----- one person's card, with the edit form -----
  function showCard(id) {
    clearInterval(S.timer);
    S.open = id;
    grid.querySelectorAll('.cd-tile').forEach((t) => t.classList.toggle('on', t.dataset.id === id));
    const c = S.list.find((x) => x.id === id);
    if (!c) { cardEl.hidden = true; cardEl.textContent = ''; return; }
    const draft = { name: c.name, bio: c.bio, model: c.tier.model, band: c.tier.band, vip: c.vip, look: { ...(c.custom || {}) } };
    const cur = (k, d = 0) => (Number.isInteger(draft.look[k]) ? draft.look[k] : c.genes && Number.isInteger(c.genes[k]) ? c.genes[k] : d);
    const steps = [['style', 'Hair', STYLES], ['extra', 'Extra', EXTRAS], ['beard', 'Facial hair', BEARDS], ['age', 'Age', AGES, 1], ['build', 'Build', BUILDS, 1]];
    const swatches = [['hair', 'Hair colour', HAIRS], ['skin', 'Skin', SKINS], ['acc', 'Accent', ACCS]];
    cardEl.hidden = false;
    cardEl.innerHTML = `
      <button class="cd-x" data-cardclose title="Back to everyone (Esc)">✕</button>
      <div class="cd-hero m-${c.tier.model}"><span class="cd-stage big"></span></div>
      <h3>${c.vip ? '<em>★</em> ' : ''}<span data-n>${esc(c.name)}</span></h3>
      <div class="cd-sub">${esc(c.roleLabel)} · <span data-badge>${badge(c)}</span></div>
      <div class="cd-sub">${statusHtml(c)}</div>
      <p class="cd-bio" data-b>${esc(c.bio) || '<i>No bio yet.</i>'}</p>
      <dl class="cd-facts">
        <div><dt>Break habit</dt><dd>${esc(QUIRKS[c.quirk] || c.quirk || 'Still settling in')}</dd></div>
        <div><dt>Jobs done</dt><dd>${c.jobs}</dd></div>
        ${c.since ? `<div><dt>Here since</dt><dd>${new Date(c.since).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</dd></div>` : ''}
      </dl>
      <details class="cd-edit"><summary>Edit ${esc(c.name)}</summary>
        <label>Name<input data-e="name" maxlength="24" value="${esc(c.name)}"></label>
        <label>Bio<textarea data-e="bio" maxlength="140" rows="2">${esc(c.bio)}</textarea></label>
        <div class="cd-two">
          <label>Model<select data-e="model">${Object.keys(MODELS).filter((m) => m !== 'other' || c.tier.model === 'other').map((m) => `<option value="${m}" ${m === c.tier.model ? 'selected' : ''}>${MODELS[m].name}</option>`).join('')}</select></label>
          <label>Tier<select data-e="band">${BANDS.map((b) => `<option value="${b}" ${b === c.tier.band ? 'selected' : ''}>${BAND_LABEL[b]} (${BAND_HINT[b]})</option>`).join('')}</select></label>
        </div>
        <label class="cd-check"><input type="checkbox" data-e="vip" ${c.vip ? 'checked' : ''}> VIP (a gold accent and a gold nameplate)</label>
        <div class="cd-looks">
          ${steps.map(([k, label]) => `<div class="cd-step" data-k="${k}"><span>${label}</span><button data-d="-1" title="Previous">◀</button><b></b><button data-d="1" title="Next">▶</button></div>`).join('')}
          ${swatches.map(([k, label, arr]) => `<div class="cd-sw" data-k="${k}"><span>${label}</span><div>${arr.map((col, i) => `<button data-i="${i}" style="background:${col}" title="${label} ${i + 1}"></button>`).join('')}</div></div>`).join('')}
        </div>
        <div class="cd-act"><button class="cd-btn primary" data-save>Save</button><button class="cd-btn" data-reset title="Back to the look they were hired with">Reset look</button><span class="cd-saved" hidden></span></div>
      </details>`;
    const big = canvas(58, 'cd-face');
    cardEl.querySelector('.cd-stage').appendChild(big);
    const dc = () => ({ ...c, tier: { model: draft.model, band: draft.band }, vip: draft.vip });
    let tick = 0;
    const draw = () => {
      const look = lookOf(dc(), Object.keys(draft.look).length ? draft.look : null), ph = tick % 16;
      // a little show: stand, blink, wave
      if (ph >= 11 && ph <= 14) paint(big, look, 'wave', ph % 2, 'happy'); else paint(big, look, 'stand', 0, ph === 5 ? 'blink' : 'normal');
    };
    const sync = () => {
      for (const [k, , arr, d] of steps) cardEl.querySelector(`.cd-step[data-k="${k}"] b`).textContent = arr[cur(k, d || 0)] || arr[0];
      for (const [k] of swatches) cardEl.querySelectorAll(`.cd-sw[data-k="${k}"] button`).forEach((b) => b.classList.toggle('on', Number(b.dataset.i) === cur(k, -1)));
      cardEl.querySelector('[data-badge]').innerHTML = badge(dc());
      draw();
    };
    sync();
    S.timer = setInterval(() => { tick++; draw(); }, 420);
    cardEl.oninput = (e) => {
      const el = e.target.closest('[data-e]');
      if (!el) return;
      draft[el.dataset.e] = el.type === 'checkbox' ? el.checked : el.value;
      sync();
    };
    cardEl.onclick = async (e) => {
      if (e.target.closest('[data-cardclose]')) return showCard(null);
      const st = e.target.closest('.cd-step button');
      if (st) { const k = st.parentElement.dataset.k, [, , arr, d] = steps.find((s) => s[0] === k); draft.look[k] = (cur(k, d || 0) + Number(st.dataset.d) + arr.length) % arr.length; return sync(); }
      const sw = e.target.closest('.cd-sw button');
      if (sw) { draft.look[sw.closest('.cd-sw').dataset.k] = Number(sw.dataset.i); return sync(); }
      if (e.target.closest('[data-reset]')) { draft.look = {}; return sync(); }
      if (e.target.closest('[data-save]')) {
        const btn = e.target.closest('[data-save]'), note = cardEl.querySelector('.cd-saved');
        const look = Object.keys(draft.look).length ? draft.look : null;
        const body = { id: c.id, name: draft.name.trim() || c.name, bio: draft.bio.trim(), tier: { model: draft.model, band: draft.band }, vip: !!draft.vip, look };
        btn.disabled = true;
        let ok = false;
        try { const r = await fetch('/office/cast/edit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); ok = r.ok; } catch { ok = false; }
        btn.disabled = false;
        note.hidden = false; note.textContent = ok ? 'Saved' : 'Could not save'; note.classList.toggle('bad', !ok);
        setTimeout(() => { note.hidden = true; }, 1600);
        if (!ok) return;
        Object.assign(c, { name: body.name, bio: body.bio, tier: body.tier, vip: body.vip, custom: look });
        cardEl.querySelector('[data-n]').textContent = c.name; cardEl.querySelector('[data-b]').textContent = c.bio || 'No bio yet.';
        const old = grid.querySelector(`.cd-tile[data-id="${CSS.escape(c.id)}"]`);
        if (old) { const t = tile(c); old.replaceWith(t); t._paint(false); }
      }
    };
  }

  box.onclick = (e) => {
    if (e.target === box || e.target.closest('[data-close]')) return close();
    if (e.target.closest('[data-legend]')) return legend(box.querySelector('.cd-win'));
    const chip = e.target.closest('.cd-chips button');
    if (chip) {
      const g = chip.parentElement;
      g.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === chip));
      S[g.dataset.f] = chip.dataset.v;
      return fill();
    }
    const t = e.target.closest('.cd-tile');
    if (t) showCard(S.open === t.dataset.id ? null : t.dataset.id);
  };
  let qt = 0;
  box.querySelector('[data-q]').addEventListener('input', (e) => { clearTimeout(qt); qt = setTimeout(() => { S.q = e.target.value.trim(); fill(); }, 120); });
  grid.addEventListener('mouseover', (e) => { const t = e.target.closest('.cd-tile'); if (t && !t._h) { t._h = true; t._paint(true); } });
  grid.addEventListener('mouseout', (e) => { const t = e.target.closest('.cd-tile'); if (t && t._h && !t.contains(e.relatedTarget)) { t._h = false; t._paint(false); } });
  box.querySelector('[data-q]').focus();
  return { close, state: S };
}

// ----- the rank legend: what each look means -----
const SAMPLE = { skin: 1, hair: 1, style: 0, extra: 0, acc: 2, eyes: 0, top: 5, kind: 0 };
function legend(host) {
  let el = host.querySelector('.cd-legend');
  if (el) { el.remove(); return; }
  el = document.createElement('div'); el.className = 'cd-legend';
  const fig = (label, text, look, pose = 'stand', expr = 'normal') => {
    const f = document.createElement('figure'), cv = canvas(58, 'cd-face');
    paint(cv, look, pose, 0, expr);
    f.appendChild(cv);
    f.insertAdjacentHTML('beforeend', `<figcaption><b>${label}</b>${text}</figcaption>`);
    return f;
  };
  const who = (i, role, rank, genes = {}) => makeLook('legend' + i, { person: { role, genes: { ...SAMPLE, ...genes } }, rank: { robot: false, vip: false, ...rank } });
  const sect = (title, note, figs) => { const s = document.createElement('section'); s.innerHTML = `<h4>${title}</h4><p>${note}</p>`; const r = document.createElement('div'); r.className = 'cd-figs'; figs.forEach((f) => r.appendChild(f)); s.appendChild(r); el.appendChild(s); };
  el.innerHTML = '<header><b>Rank legend</b><span>Who is who on the floor</span><button class="cd-x" data-legendclose title="Close">✕</button></header>';
  sect('The model: the lanyard and the badge', 'Every character wears its model\'s colours.', [
    fig('Opus', 'Indigo lanyard, a navy badge with a music note.', who(1, 'engineer', { model: 'opus', band: 'staff' })),
    fig('Fable', 'Emerald lanyard, a gold badge with a feather and a sparkle.', who(2, 'engineer', { model: 'fable', band: 'staff' }, { hair: 3, style: 8, skin: 3 })),
    fig('Sonnet', 'Coral, with a wave on the badge.', who(3, 'engineer', { model: 'sonnet', band: 'junior' }, { hair: 4, style: 1 })),
    fig('Haiku', 'Sky blue, with a blossom on the badge.', who(4, 'engineer', { model: 'haiku', band: 'junior' }, { hair: 6, skin: 4 })),
  ]);
  sect('The effort: how sharp the outfit is', 'The more effort a session runs at, the smarter the dress.', [
    fig('Junior', 'Opus low, Sonnet and Haiku: little ones in cat-ear hoodies. The hoodie has the role\'s colour.', who(5, 'art', { model: 'sonnet', band: 'junior' }, { style: 5, hair: 2 }), 'stand', 'happy'),
    fig('Staff', 'Medium effort: the role\'s uniform.', who(6, 'art', { model: 'opus', band: 'staff' }, { style: 5, hair: 2 })),
    fig('Senior', 'High effort: a blazer over the uniform.', who(7, 'art', { model: 'opus', band: 'senior' }, { style: 5, hair: 2 })),
    fig('Expert', 'xhigh or max: buttoned blazer, a tie in the model\'s colour, the badge on the lapel, a headset.', who(8, 'producer', { model: 'fable', band: 'expert' }, { style: 11, hair: 0, extra: 1 })),
  ]);
  sect('Special', 'A few you will spot at once.', [
    fig('Robot', 'A session with Ultracode on. Shoulders in the role\'s colour, eyes and antenna in the model\'s, gold pips for the effort.', who(9, 'devops', { model: 'fable', band: 'expert', robot: true }), 'stand', 'happy'),
    fig('VIP', 'Starred or promoted by you: gold epaulettes (a gold bell on juniors).', who(10, 'gameplay', { model: 'opus', band: 'senior', vip: true }, { style: 2, hair: 6 })),
    fig('Project Manager', 'Each floor\'s coordinator, in a suit. The tie has the model\'s colour.', makeLook('boss:legend', { boss: true, rank: { model: 'opus', band: 'expert' } })),
    fig('The Boss', 'You. The only crown in the building.', meLook((window.hq && window.hq.model && window.hq.model.prefs) || null), 'stand', 'happy'),
  ]);
  el.addEventListener('click', (e) => { if (e.target.closest('[data-legendclose]')) el.remove(); });
  host.appendChild(el);
}
export { legend as openLegend };
