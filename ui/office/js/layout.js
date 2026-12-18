// The floor plan: a real small office. A wide main corridor with rooms on both sides whose doors face it: the
// rooms above have their door in the bottom wall, the rooms below in their top wall. The elevator opens into a
// reception at the head of the corridor. A big floor gets more wings (corridor plus two rows of rooms), joined
// by a cross-corridor down the left. Rooms by rank: your office, the project manager's, a private office for
// each expert or VIP, shared offices for seniors, one open-plan room for staff (teams side by side), a corner
// for juniors; then one break room, and now and then a small useful room (copy, supplies, servers, library)
// to square a row off. Everything is in art pixels.
export const CW = 84, WALL = 44, ROWH = 96, BOTTOM = 6, ROOM_H = WALL + ROWH + BOTTOM, HEADA = 15, CORR = 30, HALL = 46, SPW = 44, OUT = 5, GAP = 6;
export const CAP = { couch: 3, table: 2, cooler: 2, pong: 2, arcade: 1, beanbag: 2 };
export const PODS = ['couch', 'table', 'pong', 'cooler', 'table', 'arcade', 'beanbag', 'couch', 'table', 'cooler'];
export const PRESETS = [{ key: 'open', label: 'Open office' }, { key: 'tower', label: 'Tower' }, { key: 'cozy', label: 'Cozy studio' }];
// The idle rooms: what stands in each (one thing per cell, in this order) and who likes to go there.
export const MOODS = {
  kitchen: { label: 'Kitchen', cols: 3, pods: ['table', 'cooler', 'table', 'table', 'table'], likes: /coffee|snack|tea|eat|lunch/i },
  lounge: { label: 'Lounge', cols: 4, pods: ['couch', 'pong', 'arcade', 'beanbag', 'couch'], likes: /arcade|ping|pong|game|tv/i },
  library: { label: 'Reading room', cols: 3, pods: ['beanbag', 'couch', 'table', 'beanbag'], likes: /read|nap|book|sleep|quiet/i },
  garden: { label: 'Garden', cols: 4, pods: ['couch', 'table', 'couch', 'table', 'couch'], likes: /chat|phone|walk|plant|sun|talk/i },
  // one room for everyone: the kitchen along its wall, tables, a couch, the arcade
  breakroom: { label: 'Break room', cols: 3, pods: ['table', 'couch', 'table', 'arcade', 'couch', 'table'], likes: /./ },
};
// The idle rooms on the floor. The office is mostly offices: one break room, and whoever has been idle a long
// time leaves the building. The kitchen, lounge, reading room and garden above are switched off for now.
export const ACTIVE_MOODS = ['breakroom'];
// Shared rooms placed on every floor. The meeting room ('meeting') is switched off for now: nobody uses it.
export const SHARED_ROOMS = [];
// Idle people stay in the break room this long after they finished (as many as it seats); then they go home.
export const STAY_MS = 2 * 3600e3;
const BREAK_MAX_COLS = 4;
const DESK = new Set(['question', 'stuck', 'review', 'working', 'done']);
const ORDER = { question: 0, stuck: 1, review: 2, working: 3, done: 4 };
const hashS = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h >>> 0; };

// What stands in an idle room this many cells wide (the same walk as breakLayout).
export function podsFor(mood, cols) {
  const list = MOODS[mood].pods, out = [];
  for (let c = 0, k = 0; c < cols;) { let kind = list[k++ % list.length]; if (kind === 'pong' && c + 2 > cols) kind = 'beanbag'; out.push(kind); c += kind === 'pong' ? 2 : 1; }
  return out;
}
export const moodCap = (mood, cols) => podsFor(mood, cols).reduce((s, k) => s + CAP[k], 0);
// kept for older callers
export function breakCap(U, rows) { let cap = 0; for (let r = 0, k = 0; r < rows; r++) for (let c = 0; c < U;) { let kind = PODS[k++ % PODS.length]; if (kind === 'pong' && c + 2 > U) kind = 'table'; cap += CAP[kind]; c += kind === 'pong' ? 2 : 1; } return cap; }

export const bandOf = (w) => (w.rank && w.rank.band) || 'staff';
const isExec = (w) => bandOf(w) === 'expert' || !!(w.rank && w.rank.vip);

export function planOffice(floor, { preset = 'open', vw = 1400, vh = 800, keepU = 0 } = {}) {
  const desk = floor.workers.filter((w) => DESK.has(w.state));
  const byId = new Map(desk.map((w) => [w.id, w]));
  const rootOf = (w) => { let p = w; for (let i = 0; i < 8 && p.spawnedFrom && byId.has(p.spawnedFrom.id) && p.spawnedFrom.id !== w.id; i++) p = byId.get(p.spawnedFrom.id); return p; };
  const unit = (w, max = 3) => [{ w }, ...(w.helpers || []).slice(-max).map((h) => ({ w, h }))];
  const byNeed = (a, b) => ORDER[a.state] - ORDER[b.state] || (a.createdAt || 0) - (b.createdAt || 0) || (a.id < b.id ? -1 : 1);
  const isPM = floor.kind === 'project' && floor.id !== 'chan_unknown';

  // the rooms in the order you meet them walking in from the elevator
  // You have no office: you walk the floor. The project manager (the project's main chat) gets the big one.
  const seq = [{ key: 'lobby', kind: 'lobby', what: 'lobby', cols: 2, floor }];
  if (isPM) seq.push({ key: 'boss', kind: 'boss', pm: true, floor, cols: 3, grow: 1 });
  for (const w of desk.filter(isExec).sort(byNeed)) { const occ = unit(w, 2); seq.push({ key: 'ex:' + w.id, kind: 'task', style: 'exec', occ, w, cols: Math.max(2, occ.length), title: 'Executive office', grow: 1 }); }
  const seniors = desk.filter((w) => !isExec(w) && bandOf(w) === 'senior').sort(byNeed);
  if (preset !== 'cozy') for (let i = 0; i < seniors.length; i += 2) {
    const occ = [...unit(seniors[i], 1), ...(seniors[i + 1] ? unit(seniors[i + 1], 1) : [])];
    seq.push({ key: 'sr:' + seniors[i].id, kind: 'task', style: 'senior', occ, w: seniors[i], cols: Math.max(2, occ.length), title: 'Senior office' });
  }
  // staff, a team (a session and the sessions it started) side by side
  const staff = desk.filter((w) => !isExec(w) && (bandOf(w) === 'staff' || (preset === 'cozy' && bandOf(w) === 'senior')));
  const teamAt = new Map();
  for (const w of staff) { const r = rootOf(w).id; if (!teamAt.has(r) || (w.createdAt || 0) < teamAt.get(r)) teamAt.set(r, w.createdAt || 0); }
  staff.sort((a, b) => { const ra = rootOf(a).id, rb = rootOf(b).id; return ra === rb ? (a.id === ra ? -1 : b.id === rb ? 1 : (a.createdAt || 0) - (b.createdAt || 0) || (a.id < b.id ? -1 : 1)) : teamAt.get(ra) - teamAt.get(rb) || (ra < rb ? -1 : 1); });
  const staffUnits = staff.map((w) => unit(w, 3));
  const juniors = desk.filter((w) => !isExec(w) && bandOf(w) === 'junior').sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0) || (a.id < b.id ? -1 : 1));
  const tail = [];
  for (let i = 0; i < juniors.length; i += 5) {
    const occ = juniors.slice(i, i + 5).flatMap((w) => unit(w, 1));
    tail.push({ key: 'jr:' + juniors[i].id, kind: 'task', style: 'junior', occ, w: juniors[i], cols: occ.length + 1, title: 'Junior corner' });
  }
  for (const what of SHARED_ROOMS) tail.push({ key: 'am:' + what, kind: 'amenity', what, cols: 2, grow: 1 });
  // who idles inside: the ones who finished in the last couple of hours, newest first; the break room is sized
  // for them (and no bigger), and everyone else is out of the office
  const idle = floor.workers.filter((w) => w.state === 'cafeteria').sort((a, b) => (b.lastActivityAt || 0) - (a.lastActivityAt || 0) || (a.id < b.id ? -1 : 1));
  const now = Date.now();
  const recent = idle.filter((w) => now - (w.lastActivityAt || 0) < STAY_MS).length;
  for (const m of ACTIVE_MOODS) {
    let cols = 3;
    while (cols < BREAK_MAX_COLS && moodCap(m, cols) < Math.ceil(recent / ACTIVE_MOODS.length)) cols++;
    // near the front, by reception and the bosses' offices, so it shares a row with offices
    seq.splice(isPM ? 2 : 1, 0, { key: 'idle:' + m, kind: 'break', mood: m, cols, grow: 0 });
  }

  const SMALL = ['copy', 'supply', 'server', 'library'];
  const pack = (U) => {
    const rows = [[]];
    let used = 0, k = 0;
    rows.slack = 0;
    const close = () => {
      // Square the row off. The offices take the slack (an extra cell holds a plant, a printer, a lounge chair),
      // your office and the executives' first; a row above a corridor may get one small room for flavour.
      const row = rows[rows.length - 1];
      let left = U - used;
      rows.slack += left;
      for (const rm of row) if (left > 0 && rm.grow === 1) { rm.cols++; left--; }
      if (left >= 2 && !((rows.length - 1) & 1)) { const what = SMALL[k++ % SMALL.length]; row.push({ key: `am:${rows.length}:${row.length}:${what}`, kind: 'amenity', what, cols: 1 }); left--; }
      const takers = ['task', 'boss', 'break'].map((k) => row.filter((rm) => rm.kind === k)).find((l) => l.length) || row;
      for (let i = 0; left > 0 && takers.length; i++, left--) takers[i % takers.length].cols++;
      let ux = 0;
      for (const rm of row) { rm.ux = ux; ux += rm.cols; if (rm.occ) rm.occ = rm.occ.slice(0, rm.cols); }
    };
    const next = () => { close(); rows.push([]); used = 0; };
    const put = (rm) => { const cols = Math.min(U, rm.cols); if (used + cols > U) next(); rows[rows.length - 1].push({ ...rm, cols }); used += cols; };
    seq.forEach(put);
    const cap = Math.min(U, 10);
    for (let i = 0; i < staffUnits.length;) {
      let avail = U - used;
      if (avail < Math.min(3, staffUnits[i].length + 1)) { next(); avail = U; }
      const occ = [];
      while (i < staffUnits.length && occ.length + staffUnits[i].length <= Math.min(avail, cap)) occ.push(...staffUnits[i++]);
      if (!occ.length) { if (used === 0) occ.push(...staffUnits[i++].slice(0, U)); else { next(); continue; } }
      // two cells at least, so the door always opens between desks
      const cols = Math.max(2, occ.length);
      rows[rows.length - 1].push({ key: 'op:' + occ[0].w.id, kind: 'task', style: 'open', occ, w: occ[0].w, cols, title: 'Open plan' });
      used += cols;
    }
    tail.forEach(put);
    close();
    return rows;
  };
  const widest = seq.concat(tail).reduce((m, r) => Math.max(m, r.cols), 5);
  const total = seq.concat(tail).reduce((s, r) => s + r.cols, 0) + staffUnits.reduce((s, u) => s + u.length, 0);
  let best = null, kept = null;
  for (let U = widest; U <= Math.max(widest, preset === 'tower' ? 8 : Math.min(40, total)); U++) {
    const rows = pack(U), wings = Math.ceil(rows.length / 2), odd = rows.length & 1;
    const x0 = wings > 1 ? SPW : OUT;
    const W = x0 + U * CW + OUT;
    const H = wings * (2 * (HEADA + ROOM_H) + HALL) + (wings - 1) * GAP - (odd ? HEADA + ROOM_H : 0) + OUT;
    // as big as it fits, and of two that fit alike, the one whose shape fills the window
    const fit = Math.min(vw / W, vh / H);
    // ...and with few empty cells: a plan that leaves half a row to plants is a waste of floor
    let score = fit * (1 + 0.5 * Math.min(1, (W * fit) / vw) * Math.min(1, (H * fit) / vh)) * (odd ? 0.8 : 1) * (1 - 0.6 * rows.slack / (U * rows.length));
    if (preset === 'cozy') score = Math.min(score, 2.4);
    const cand = { score, U, rows, W, H, x0 };
    if (!best || score > best.score + 1e-6) best = cand;
    if (U === keepU) kept = cand;
  }
  // the plan on screen stays unless another is clearly better: nobody changes desk for a few pixels
  if (kept && kept.score >= best.score * 0.9) best = kept;

  const rooms = [], halls = [];
  best.rows.forEach((row, r) => {
    // a last row on its own hangs below its corridor, so the building never ends in a hallway
    const wing = r >> 1, lone = !(r & 1) && r > 0 && r === best.rows.length - 1, top = !(r & 1) && !lone, y0 = wing * (2 * (HEADA + ROOM_H) + HALL + GAP), hall = lone ? y0 : y0 + HEADA + ROOM_H;
    if (top || lone) halls.push({ y: hall, rooms: [] });
    // Below a corridor the door is in the back wall, where a small room's things stand: no small rooms there,
    // their space goes to the offices beside them.
    if (!top && row.some((rm) => rm.kind === 'amenity') && row.some((rm) => rm.kind !== 'amenity')) {
      const keep = row.filter((rm) => rm.kind !== 'amenity');
      const to = ['task', 'boss', 'break'].map((k) => keep.filter((rm) => rm.kind === k)).find((l) => l.length) || keep;
      row.filter((rm) => rm.kind === 'amenity').forEach((a, i) => { to[i % to.length].cols += a.cols; });
      let ux = 0;
      for (const rm of keep) { rm.ux = ux; ux += rm.cols; }
      row = keep;
    }
    for (const rm of row) {
      rm.x = best.x0 + rm.ux * CW; rm.y = top ? y0 + HEADA : hall + HALL + HEADA; rm.hall = hall; rm.preset = preset;
      rm.door = top ? 'bottom' : 'top';
      // In the front wall the door is in the middle. In the back wall it must miss what stands there: between
      // two desks; beside the boss's desk, clear of the shelves; past the break room's kitchen (rooms.js picks
      // the aisle).
      const W = rm.cols * CW;
      rm.doorL = top ? W >> 1 : rm.kind === 'task' ? Math.round(rm.cols / 2) * CW : rm.kind === 'boss' ? (W >= 240 ? 40 : 26) : rm.kind === 'break' ? Math.min(W - 26, 168) : W - 24;
      rooms.push(rm); halls[wing].rooms.push(rm);
    }
  });
  // who idles where: the ones who finished in the last couple of hours stay in, as many as the room seats;
  // everyone else has gone home (the elevator takes them, and brings them back when there's work)
  const idleRooms = rooms.filter((r) => r.kind === 'break');
  for (const r of idleRooms) { r.people = []; r.cap = moodCap(r.mood, r.cols); }
  const out = [];
  for (const w of idle) {
    if (!idleRooms.length || now - (w.lastActivityAt || 0) >= STAY_MS) { out.push(w); continue; }
    const q = String((w.person && w.person.quirk) || '');
    let room = idleRooms.find((r) => MOODS[r.mood].likes.test(q)) || idleRooms[hashS(String(w.id)) % idleRooms.length];
    if (room.people.length >= room.cap) room = idleRooms.reduce((a, b) => (b.cap - b.people.length > a.cap - a.people.length ? b : a));
    if (room.people.length >= room.cap) out.push(w); else room.people.push(w);
  }
  return { preset, U: best.U, W: best.W, H: best.H, x0: best.x0, rooms, halls, out, fit: Math.min(vw / best.W, vh / best.H) };
}
