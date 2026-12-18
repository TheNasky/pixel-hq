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

  const { rooms, halls } = placeRows(best, preset);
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

// The rows onto the floor: two rows face each other across a corridor (a wing), and on a big floor a
// cross-corridor down the left joins the wings. Gives every room its place and door.
function placeRows(best, preset) {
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
  return { rooms, halls };
}

// ---------- Focus: only the work, by team ----------
// In Focus the project manager is the column on the left, so the floor keeps only what is at work: one
// cubicle room per team with anyone at a desk, and a small elevator lobby at the bottom. No boss's office,
// no break room, no small rooms. Idle and finished people take the elevator out (the lobby's board lists
// them). The plan is dense and fills the column's width exactly: rows of rooms in pairs facing one thin
// corridor between them (the doors face it), the desks close to a low back wall, and a narrow stairway down
// the right joining the corridors. The scale is the largest (up to FMAX) at which everyone fits the
// column's height, so a dozen people show without scrolling; with more it scrolls, at FMIN.
// Focus sizes, in art pixels: back wall, wall to desk top, room, corridor, stairway, outer wall, least cell
// (a Focus desk is 56), least lobby (doorway and elevator side by side), a lobby alone in its row, bottom edge.
export const F = { WALL: 30, DTOP: 38, ROOM: 116, HALL: 28, SP: 16, OUT: 4, CMIN: 62, LOBBY: 84, LOBH: 78, BOT: 3 };
const FMAX = 1.5, FMIN = 1.125;
export const TEAMS = [
  { key: 'eng', label: 'Engineering', roles: ['engineer', 'gameplay', 'devops'] },
  { key: 'art', label: 'Art & design', roles: ['art', 'ui', 'design', 'animation', 'modeling', 'tech', 'level'] },
  { key: 'write', label: 'Writing', roles: ['lore'] },
  { key: 'audio', label: 'Audio', roles: ['audio'] },
  { key: 'rqa', label: 'Research & QA', roles: ['research', 'qa'] },
  { key: 'prod', label: 'Production', roles: ['producer'] },
];
// anyone with a role no team claims (or none) works with the engineers, as the default role is engineer
export const teamOf = (w) => { const r = w.person && w.person.role; return TEAMS.find((t) => t.roles.includes(r)) || TEAMS[0]; };
const AT_WORK = new Set(['question', 'stuck', 'review', 'working']);

export function planFocus(floor, { preset = 'open', vw = 600, vh = 800, zoom = 0, keepS = 0 } = {}) {
  const desk = floor.workers.filter((w) => AT_WORK.has(w.state));
  // oldest first, so a newcomer takes the next desk and nobody already seated moves
  const byAge = (a, b) => (a.createdAt || 0) - (b.createdAt || 0) || (a.id < b.id ? -1 : 1);
  const teams = TEAMS.map((t) => ({ t, ws: desk.filter((w) => teamOf(w) === t).sort(byAge) })).filter((x) => x.ws.length);
  const out = floor.workers.filter((w) => w.state === 'cafeteria' || w.state === 'done').sort((a, b) => (b.lastActivityAt || 0) - (a.lastActivityAt || 0) || (a.id < b.id ? -1 : 1));
  const pack = (U) => {
    // A team's desks, each person with the helpers they sent out beside them, in rooms of at most U cells.
    // A team too big for one row splits into even rooms ("Engineering · 2").
    const list = [];
    for (const { t, ws } of teams) {
      const units = ws.map((w) => [{ w }, ...(U > 1 ? (w.helpers || []).slice(-Math.min(2, U - 1)) : []).map((h) => ({ w, h }))]);
      const total = units.reduce((s, u) => s + u.length, 0), size = Math.ceil(total / Math.ceil(total / U));
      let occ = [], part = 0;
      const flush = () => {
        if (!occ.length) return;
        // one cell per desk: every door here is in the front wall, so even a room of one has a way in
        list.push({ key: `tm:${t.key}:${part}`, kind: 'task', style: 'team', team: t.key, title: part ? `${t.label} · ${part + 1}` : t.label, occ, w: occ[0].w, cols: occ.length });
        part++; occ = [];
      };
      for (const u of units) { if (occ.length && (occ.length + u.length > U || occ.length >= size)) flush(); occ.push(...u); }
      flush();
    }
    // first fit: each room goes in the first row with space for it, so rows stay full
    const rows = [], used = [];
    for (const rm of list) {
      let i = used.findIndex((u) => u + rm.cols <= U);
      if (i < 0) { rows.push([]); used.push(0); i = rows.length - 1; }
      rows[i].push(rm); used[i] += rm.cols;
    }
    // The lobby: one cell at the end of the last row, or else of the row with the most room, which then goes
    // to the bottom; a row of its own only when every row is full.
    let li = rows.length - 1;
    if (li < 0 || used[li] >= U) { li = -1; used.forEach((u, i) => { if (u < U && (li < 0 || u < used[li])) li = i; }); }
    if (li < 0) { rows.push([]); used.push(0); li = rows.length - 1; }
    const [lr] = rows.splice(li, 1), [lu] = used.splice(li, 1);
    lr.push({ key: 'lobby', kind: 'lobby', what: 'lobby', cols: 1, small: true, floor }); rows.push(lr); used.push(lu + 1);
    // What a row has left over: a second cell for the lobby (room for its board), then an extra cell for the
    // teams (a plant, a lounge chair). A lobby alone in its row takes the row.
    rows.forEach((row, i) => {
      let left = U - used[i];
      const lob = row.find((rm) => rm.kind === 'lobby'), to = row.filter((rm) => rm.kind === 'task');
      if (lob && left > 0) { const k = to.length ? 1 : left; lob.cols += k; left -= k; }
      for (let k = 0; left > 0 && to.length; k++, left--) to[k % to.length].cols++;
      let ux = 0;
      for (const rm of row) { rm.ux = ux; ux += rm.cols; }
    });
    return rows;
  };
  // The plan for a width of Wa art pixels: as many cells across as fit (each at least a desk wide), rows in
  // pairs around a corridor (the rooms above it have their door in the front wall, the ones below in the
  // back wall), an odd last row below a corridor of its own, and the stairway down the right between the
  // first corridor and the last. Rooms beside the stairway are a little narrower.
  const build = (Wa) => {
    const inner = Wa - 2 * F.OUT;
    let U = Math.max(1, Math.min(10, Math.floor(inner / F.CMIN))), rows = pack(U);
    if (rows.length > 2 && U > 1 && (inner - F.SP) / U < F.CMIN) rows = pack(--U);
    const rooms = [], halls = [];
    let y = 0;
    // (a lobby alone in its row is a shorter room: there are no desks in it)
    const put = (row, door, hall) => {
      const h = row.length === 1 && row[0].kind === 'lobby' ? F.LOBH : F.ROOM;
      for (const rm of row) { rm.y = y + HEADA; rm.door = door; rm.hall = hall.y; rm.hpx = h; hall.rooms.push(rm); rooms.push(rm); }
      y += HEADA + h;
    };
    for (let r = 0; r < rows.length; r += 2) {
      const above = r + 1 < rows.length ? rows[r] : null, hall = { y: y + (above ? HEADA + F.ROOM : 0), rooms: [] };
      if (above) put(above, 'bottom', hall);
      halls.push(hall); y += F.HALL;
      put(rows[above ? r + 1 : r], 'top', hall);
    }
    const stair = halls.length > 1, y0 = halls[0].y + F.HALL, y1 = halls[halls.length - 1].y;
    for (const row of rows) {
      // (the lobby, last in its row, is never narrower than F.LOBBY: the rooms beside it give a little)
      const wr = inner - (stair && row[0].y > y0 && row[0].y < y1 ? F.SP : 0), lob = row.find((rm) => rm.kind === 'lobby');
      const lw = lob ? Math.min(wr, Math.max(F.LOBBY, Math.round((wr * lob.cols) / U))) : 0, uo = U - (lob ? lob.cols : 0);
      for (const rm of row) {
        const x0 = rm === lob ? F.OUT + wr - lw : F.OUT + Math.round(((wr - lw) * rm.ux) / uo);
        const x1 = rm === lob ? F.OUT + wr : F.OUT + Math.round(((wr - lw) * (rm.ux + rm.cols)) / uo), wpx = x1 - x0, cw = Math.floor(wpx / rm.cols);
        // a door in the front wall is in the middle; one in the back wall between two desks; the lobby's at
        // its left, clear of the elevator
        const doorL = rm.kind === 'lobby' ? 24 : rm.door === 'bottom' || rm.cols < 2 ? wpx >> 1 : Math.round(rm.cols / 2) * cw;
        Object.assign(rm, { x: x0, wpx, cw, wall: F.WALL, dtop: F.DTOP, focus: true, preset, doorL });
      }
    }
    return { U, W: Wa, H: y + F.BOT, rooms, halls, strip: stair ? { x: Wa - F.OUT - F.SP, w: F.SP, ys: halls.slice(1).map((h, i) => [halls[i].y + F.HALL, h.y]) } : null };
  };
  // the biggest scale at which the whole plan fits the column's height (or the zoom picked by hand)
  const scales = [];
  if (zoom) scales.push(zoom); else for (let k = Math.round(FMAX * 16); k >= Math.round(FMIN * 16); k--) scales.push(k / 16);
  let best = null, S = 1;
  for (const s of scales) { S = s; best = build(Math.max(80, Math.floor(vw / s))); if (best.H * s <= vh) break; }
  // the scale on screen stays while everyone still fits it and the best is only a little bigger, so someone
  // leaving walks out to the elevator instead of the whole floor being redrawn around them
  if (!zoom && keepS && keepS < S && keepS >= S - 0.25) { const k = build(Math.max(80, Math.floor(vw / keepS))); if (k.H * keepS <= vh) { best = k; S = keepS; } }
  return { preset, focus: true, U: best.U, W: best.W, H: best.H, x0: F.OUT, rooms: best.rooms, halls: best.halls, strip: best.strip, out, S, fit: S };
}
