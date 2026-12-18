// The floor (art v4): one office building. Rooms sit on a strict grid of equal cells, in rows of
// equal height with a corridor under each row: the boss's office first, then one room per active
// task (the thread that leads it plus a desk for each helper agent it sent out), spare cells filled
// with shared rooms (meeting room, copy room...), and the break room across the bottom for everyone
// idle. Each room is a canvas drawn at one art pixel per canvas pixel and scaled up by CSS; text
// (room signs, desk labels) stays HTML. The layout depends only on the width and zoom it is given.
//
// People walk between their seats: out of the room door, along the corridor to the stairs at either
// end, and in again on the row they are going to. A walker is one small canvas laid over the floor
// and moved with a transform, so the rooms it passes are not redrawn for it.
import { makeLook, lookFor, bossLook, meLook, sprite, drawBubble, CX, DESK, INK, hash, rng, mix } from './chibi.js';
import { drawText, drawIcon } from './font.js';
import { planOffice, planFocus, bandOf, CW, HEADA, HALL, SPW, CAP, PODS, PRESETS, MOODS, F } from './layout.js';
import { Nav } from './nav.js';

export { PRESETS };
const SHOW_ME = false; // your own character walking the floor (WASD, E): off
const PATH = [];
let SCALE = 2; // the floor's zoom, for labels that must fit their cell
import { esc } from './md.js';
import {
  R, box, spr, skyFor, bricks, planks, tiles, carpet, rug, windowPane, corkboard, whiteboard, wallShelf, clock, clockHands, poster, picture, neon,
  plant, cooler, cabinetCoffee, bookcase, filing, printer, bin, lamp, couch, beanbag, collect,
  WOOD, WALNUT, deskFront, chairBack, keyboard, monitorFrame, deskItems, roleProps, trophy, screen, glow, zzz, steam, puff,
} from './furniture.js';

export { skyFor };

// art pixels
const OUT = 5, FR = 3, WALL = 44, ROWH = 96, BOTTOM = 6, CORR = 30, CMIN = 84, DESKW = 64, DOOR = 32;
const WALL0 = WALL; // the back wall's height; Focus rooms have a lower one (F.WALL)
// The break room draws the kitchen along its wall (the old kitchen room, too).
const KITCHEN = (mood) => !mood || mood === 'kitchen' || mood === 'breakroom';
const HEAD = 30; // room sign height, CSS pixels
const LANE = 21; // where people walk in a corridor, from its top
const SPEED = 46, MAX_WALKERS = 26; // art pixels a second; more movers than this just appear
const DESK_STATES = new Set(['question', 'stuck', 'review', 'working', 'done']);
const ORDER = { question: 0, stuck: 1, review: 2, working: 3, done: 4 };
const STATUS = {
  working: ['●', 'Working'], question: ['?', 'Needs you'], review: ['◆', 'Review'], stuck: ['✕', 'Stuck'], done: ['✓', 'Done'],
  failed: ['✕', 'Failed'], stopped: ['–', 'Stopped'], cafeteria: ['☕', 'On a break'],
};
const AMENITY = { lobby: 'Reception', meeting: 'Meeting room', lounge: 'Lounge', copy: 'Copy room', server: 'Servers', library: 'Library', supply: 'Supplies' };
const roomH = (rows) => WALL + rows * ROWH + BOTTOM;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// One look per id, made once (a look carries a whole palette).
const looks = new Map();
// Who is on the floor, by id (set on every update): a person's look comes from their saved genes and role.
const PEOPLE = new Map();
let PREFS = null;
function lookOf(id) {
  const w = PEOPLE.get(id);
  if (w && w.person) return lookFor(w);
  let l = looks.get(id);
  if (!l) { if (looks.size > 800) looks.clear(); l = makeLook(id); looks.set(id, l); }
  return l;
}
// The sprite for a pose, remembered on whoever holds it so a frame costs no string or lookup.
function spOf(o, look, pose, frame, expr) {
  if (o._p !== pose || o._f !== frame || o._e !== expr) { o._p = pose; o._f = frame; o._e = expr; o._s = sprite(look, pose, frame, expr); }
  return o._s;
}

// ---------- planning: which room goes where ----------
// U cells across. Returns rows of {kind, ux, w, ...} where every room in a row has the row's height.
function planFloor(floor, U) {
  const desk = floor.workers.filter((w) => DESK_STATES.has(w.state));
  // A session another session started sits in that session's room (the room of the one at the top
  // of the chain), as long as both are at a desk on this floor.
  const byId = new Map(desk.map((w) => [w.id, w]));
  const rootOf = (w) => { let p = w; for (let i = 0; i < 8 && p.spawnedFrom && byId.has(p.spawnedFrom.id) && p.spawnedFrom.id !== w.id; i++) p = byId.get(p.spawnedFrom.id); return p; };
  const kids = new Map();
  for (const w of desk) { const r = rootOf(w); if (r !== w) { if (!kids.has(r.id)) kids.set(r.id, []); kids.get(r.id).push(w); } }
  const items = desk.filter((w) => rootOf(w) === w).map((w) => {
    const ks = (kids.get(w.id) || []).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1)).slice(0, 7);
    let top = w, at = w.lastActivityAt;
    for (const k of ks) { if (ORDER[k.state] < ORDER[top.state]) top = k; at = Math.max(at, k.lastActivityAt); }
    return { kind: 'task', key: 'task:' + w.id, w, kids: ks, top, at, n: 1 + ks.length + Math.min(7 - ks.length, (w.helpers || []).length) };
  }).sort((a, b) => ORDER[a.top.state] - ORDER[b.top.state] || b.at - a.at);
  const tallOf = (it) => it.n > Math.min(4, U);
  const bossW = floor.kind === 'project' ? (U >= 6 ? 3 : 2) : 0;
  // A lone desk gets a two-cell room while that still fits in two rows; a busy floor packs tighter.
  const roomy = bossW + items.reduce((s, it) => s + (tallOf(it) ? Math.ceil(it.n / 2) : Math.max(2, it.n)), 0) <= 2 * U;
  const minW = roomy && U >= 4 ? 2 : 1;
  const widthIn = (it, rows) => Math.min(U, Math.max(minW, Math.ceil(it.n / rows)));
  const queue = items.slice();
  if (bossW) queue.unshift({ kind: 'boss', key: 'boss', floor, boss: true });
  const rows = [];
  while (queue.length) {
    const first = queue.shift();
    const lead = first.boss ? queue[0] : first;
    const rowsTall = lead && !lead.boss && tallOf(lead) ? Math.max(2, Math.ceil(lead.n / U)) : 1;
    const row = { rows: rowsTall, rooms: [], used: 0 };
    const put = (it) => { const span = it.boss ? bossW : widthIn(it, rowsTall); row.rooms.push({ ...it, ux: row.used, span }); row.used += span; };
    put(first);
    for (let i = 0; i < queue.length && row.used < U;) {
      const it = queue[i];
      const fits = (rowsTall > 1 || !tallOf(it)) && row.used + widthIn(it, rowsTall) <= U;
      if (fits) { put(it); queue.splice(i, 1); } else i++;
    }
    rows.push(row);
  }
  if (!rows.length) rows.push({ rows: 1, rooms: [], used: 0 });
  // spare cells become shared rooms, so every row is full and the building stays a rectangle
  let k = hash(floor.id || 'x') % 7;
  rows.forEach((row, ri) => {
    while (row.used < U) {
      const left = U - row.used;
      const w = left >= 5 ? 3 : left >= 2 ? 2 : 1;
      const kind = w >= 2 ? ['meeting', 'lounge'][k % 2] : ['copy', 'server', 'library', 'supply'][k % 4];
      row.rooms.push({ kind: 'amenity', what: kind, key: `am:${ri}:${row.used}:${kind}`, ux: row.used, span: w });
      row.used += w; k++;
    }
  });
  return rows;
}

// ---------- room shell ----------
const WALLS = {
  task: ['#3d3749', '#353041', '#5d5571'], boss: ['#4a3430', '#3e2b28', '#6e4c3f'], cafe: ['#e6dccb', '#d8ccb6', '#b9a98c'],
  meeting: ['#34414f', '#2d3844', '#536a7c'], lounge: ['#46394a', '#3b2f3f', '#6b5670'], copy: ['#3f4250', '#353845', '#5f6378'],
  server: ['#2a2d3c', '#232532', '#454a62'], library: ['#463a34', '#3a2f2a', '#6a584c'], supply: ['#39443f', '#303a35', '#566a60'],
};
function wallBand(ctx, W, theme, wl) {
  const T = WALLS[theme] || WALLS.task, WALL = wl || WALL0;
  R(ctx, 0, 0, W, WALL, T[0]);
  R(ctx, 0, 0, W, 3, '#24212e'); R(ctx, 0, 3, W, 1, mix(T[0], '#000000', 0.3));
  for (let x = 14; x < W; x += 28) R(ctx, x, 4, 1, WALL - 10, T[1]);
  if (theme === 'cafe') { for (let y = 24; y < WALL - 6; y += 4) for (let x = (y % 8 ? 0 : 4); x < W; x += 8) R(ctx, x, y, 2, 2, '#cbbfa8'); R(ctx, 0, 22, W, 1, T[2]); }
  else R(ctx, 0, WALL - 15, W, 1, T[1]);
  R(ctx, 0, WALL - 6, W, 1, T[2]); R(ctx, 0, WALL - 5, W, 5, '#2c2837'); R(ctx, 0, WALL - 5, W, 1, '#3d3850');
  // ceiling lights
  for (let x = 30; x < W - 20; x += 84) { R(ctx, x, 0, 22, 2, '#f1ecd6'); R(ctx, x + 1, 2, 20, 1, 'rgba(255,248,220,0.4)'); R(ctx, x + 3, 3, 16, 1, 'rgba(255,248,220,0.15)'); }
}
// Side walls and the low front wall; drawn over everything in the room. The door faces the corridor: in the
// front wall for a room above it, in the back wall for a room below it (whose front wall is then the outside
// wall, with its windows).
// wl: a lower back wall (Focus), whose front wall is inside the building: no windows in it.
function frame(ctx, W, H, door, doorL, garden, wl) {
  const wall = garden ? '#3f6a3a' : '#2a2937', edge = garden ? '#5f8f4f' : '#46455e', WALL = wl || WALL0;
  for (const left of [true, false]) {
    const x = left ? 0 : W - FR;
    R(ctx, x, 0, FR, H, wall);
    R(ctx, left ? FR - 1 : x, 0, 1, H, edge);
    R(ctx, left ? 0 : W - 1, 0, 1, H, '#1d1c28');
    if (!garden) for (let y = 14; y < H - 12; y += 40) { R(ctx, x, y, FR, 7, '#1d1c28'); R(ctx, x + 1, y + 1, 1, 5, '#62617c'); }
  }
  R(ctx, 0, H - BOTTOM, W, BOTTOM, wall); R(ctx, FR, H - BOTTOM, W - 2 * FR, 1, edge); R(ctx, 0, H - 1, W, 1, '#1d1c28');
  // Doorways are DOOR wide (a person fits with room to spare), framed in wood so they read at a glance.
  if (door === 'top') {
    if (!garden && !wl) for (let x = 12; x < W - 34; x += 42) { R(ctx, x, H - BOTTOM + 1, 26, 4, '#1d1c28'); R(ctx, x + 1, H - BOTTOM + 2, 24, 2, '#9fd8f5'); R(ctx, x + 1, H - BOTTOM + 2, 24, 1, '#e6f6ff'); R(ctx, x + 12, H - BOTTOM + 2, 1, 2, '#1d1c28'); }
    const dx = doorL - (DOOR >> 1);
    R(ctx, dx - 4, 0, DOOR + 8, WALL + 1, '#1d1c28');
    // the opening: the corridor beyond, its mat at the sill
    R(ctx, dx, 4, DOOR, WALL - 3, '#6a6c84'); R(ctx, dx, 4, DOOR, 10, '#565870'); R(ctx, dx, WALL - 3, DOOR, 4, '#4f7a6a');
    // jambs and lintel
    for (const x of [dx - 3, dx + DOOR]) { R(ctx, x, 0, 3, WALL, '#8a5a4a'); R(ctx, x, 0, 1, WALL, '#a36c58'); }
    R(ctx, dx - 3, 0, DOOR + 6, 4, '#8a5a4a'); R(ctx, dx - 3, 0, DOOR + 6, 1, '#c08a68');
    // the door itself, swung open against the right jamb
    R(ctx, dx + DOOR - 6, 4, 6, WALL - 7, '#9a6a52'); R(ctx, dx + DOOR - 6, 4, 1, WALL - 7, '#b8826a'); R(ctx, dx + DOOR - 5, 22, 1, 2, '#ffd34d');
    return;
  }
  const dx = (doorL == null ? W >> 1 : doorL) - (DOOR >> 1), py = H - BOTTOM - 14;
  // the gap in the front wall with a pale sill, and a wooden post either side
  R(ctx, dx - 1, H - BOTTOM, DOOR + 2, BOTTOM, '#1d1c28'); R(ctx, dx, H - BOTTOM, DOOR, BOTTOM, '#a59cc0'); R(ctx, dx, H - BOTTOM, DOOR, 1, '#cfc8e6'); R(ctx, dx + 2, H - 3, DOOR - 4, 1, '#7c7592');
  for (const x of [dx - 4, dx + DOOR]) { R(ctx, x, py, 4, H - py, '#1d1c28'); R(ctx, x + 1, py + 1, 2, H - py - 1, '#8a5a4a'); R(ctx, x + 1, py + 1, 1, H - py - 1, '#c08a68'); R(ctx, x, py, 4, 1, '#c08a68'); }
}
// The little green sign over a stair door.
function exitSign(ctx, x, y) {
  R(ctx, x, y, 7, 5, INK); R(ctx, x + 1, y + 1, 5, 3, '#2fbf6f'); R(ctx, x + 1, y + 1, 5, 1, '#74dc96');
  R(ctx, x + 2, y + 2, 1, 2, '#eafff2'); R(ctx, x + 4, y + 2, 1, 1, '#eafff2'); R(ctx, x + 3, y + 3, 1, 1, '#eafff2');
}

// What hangs on (and stands against) the wall of one cell of a task room.
function wallSet(b, x0, cw, kind, sky, seed) {
  const m = x0 + (cw >> 1), base = WALL + 3;
  switch (kind) {
    case 0: windowPane(b, m - 30, 8, 60, 23, sky, seed); break;
    case 1: corkboard(b, m - 36, 9, seed); cooler(b, m + 4, base); plant(b, m + 21, base, 1); break;
    case 2: whiteboard(b, m - 34, 8, seed); plant(b, m + 12, base, 2); break;
    case 3: wallShelf(b, m - 36, 3, seed); cabinetCoffee(b, m + 2, base); break;
    case 4: bookcase(b, m - 36, base, seed, 26, 4); clock(b, m - 4, 9); poster(b, m + 14, 7, seed); break;
    // beside a door in the back wall: small things in the middle of the cell, clear of the doorway
    case 6: picture(b, m - 20, 11, seed); plant(b, m + 2, base, 1); break;
    default: picture(b, m - 34, 9, seed); picture(b, m - 12, 15, seed + 1); filing(b, m + 12, base);
  }
}
// The low back wall of a Focus room (F.WALL high): flat things hung on it, all inside their own cell and
// clear of the doorway (da..db); a small plant in front of it only where nobody walks along it (back: the
// room's walkway runs along this wall).
function wallLow(b, x0, cw, kind, sky, seed, da, db, back) {
  const m = x0 + (cw >> 1);
  const put = (a, w, draw) => { if (a >= x0 + 4 && a + w <= x0 + cw - 4 && (a + w + 2 <= da || a - 2 >= db)) draw(a); };
  switch (kind) {
    case 0: put(m - 27, 54, (a) => windowPane(b, a, 6, 54, 15, sky, seed)); break;
    case 1: put(m - 27, 34, (a) => corkboard(b, a, 5, seed)); if (!back) put(m + 9, 14, (a) => plant(b, a, F.WALL + 3, 1)); break;
    case 2: put(m - 19, 38, (a) => whiteboard(b, a, 4, seed)); break;
    case 3: put(m - 24, 18, (a) => picture(b, a, 8, seed)); put(m + 4, 13, (a) => clock(b, a, 8)); break;
    default: put(m - 22, 20, (a) => poster(b, a, 2, seed)); put(m + 4, 18, (a) => picture(b, a, 9, seed + 1));
  }
}
// A spare cell of a Focus room: the same kinds of things as decorCell, sized to a narrow cell and standing
// on the floor beside the desks, clear of the walkway (in front of the desks, or along the back wall).
function decorLow(b, f, s, seed) {
  const m = s.cellX + (s.cw >> 1), base = s.base;
  switch (s.decor) {
    case 'lounge': rug(b, m - 26, base - 12, 52, 16, '#a8563e'); couch(b, f, m - 20, base, 40, '#3f8f86'); break;
    case 'plants': rug(b, m - 26, base - 2, 52, 6, '#4f6a5a'); plant(f, m - 26, base, 0); plant(f, m - 7, base + 2, 2); plant(f, m + 10, base, 1); break;
    case 'shelf': bookcase(f, m - 22, base, seed, 26, 4); plant(f, m + 8, base + 2, 1); break;
    case 'printer': printer(f, m - 26, base); plant(f, m + 10, base + 2, 2); break;
    case 'files': filing(f, m - 22, base); filing(f, m, base, '#8a8f6a'); break;
    default: rug(b, m - 26, base - 10, 52, 14, '#5a4b90'); beanbag(b, f, m - 12, base, '#e07a5f'); beanbag(b, f, m + 12, base + 2, '#f2c94a');
  }
}

// ---------- what a person at a desk does ----------
// Fills o (kept on the desk) so a frame allocates nothing.
function deskAct(o, state, look, t, helper) {
  const p = look.phase;
  const blink = (t * 0.27 + p) % 1 < 0.04;
  o.bubble = null; o.zzz = false; o.frame = 0;
  switch (state) {
    case 'working': {
      const pause = (t * 0.16 + p) % 1 < 0.14;
      o.pose = pause ? 'idle' : 'type'; o.frame = pause ? 0 : 1 + (Math.floor(t * 7 + p * 3) % 2); o.expr = blink ? 'blink' : pause ? 'normal' : 'left'; o.screen = 'code';
      return o;
    }
    case 'question': o.pose = 'raise'; o.frame = Math.floor(t * 2.8 + p) % 2; o.expr = (t * 1.4) % 1 < 0.5 ? 'open' : blink ? 'blink' : 'normal'; o.screen = 'q'; o.bubble = 'question'; return o;
    case 'review': o.pose = 'hold'; o.expr = 'happy'; o.screen = 'review'; o.bubble = 'review'; return o;
    case 'done': {
      const cheer = (t * 0.1 + p) % 1 < 0.1;
      o.pose = cheer ? 'cheer' : 'rest'; o.frame = Math.floor(t * 4) % 2; o.expr = 'happy'; o.screen = 'ok'; o.bubble = helper ? null : 'done';
      return o;
    }
    case 'failed': o.pose = 'think'; o.expr = blink ? 'blink' : 'frown'; o.screen = 'err'; return o;
    case 'stopped': o.pose = 'slump'; o.expr = blink ? 'blink' : 'flat'; o.screen = 'off'; return o;
    case 'stuck': {
      const g = look.goof;
      o.bubble = 'stuck';
      if (g === 'sleep') { o.pose = 'sleep'; o.expr = 'closed'; o.screen = 'saver'; o.zzz = true; }
      else if (g === 'phone') { o.pose = 'phone'; o.frame = Math.floor(t * 1.5 + p) % 2; o.expr = blink ? 'blink' : 'down'; o.screen = 'video'; }
      else if (g === 'think') { o.pose = 'think'; o.expr = blink ? 'blink' : 'frown'; o.screen = 'err'; }
      else { o.pose = 'slump'; o.expr = blink ? 'blink' : 'frown'; o.screen = 'err'; }
      return o;
    }
  }
  o.pose = 'idle'; o.expr = blink ? 'blink' : 'normal'; o.screen = 'off';
  return o;
}

// ---------- drawing a sprite (optionally mirrored, optionally only its top h rows) ----------
function blit(ctx, cv, x, y, flip, alpha = 1, h = 0) {
  if (!cv) return;
  if (alpha < 1) ctx.globalAlpha = alpha;
  if (flip) {
    ctx.setTransform(-1, 0, 0, 1, x + cv.width, y);
    if (h) ctx.drawImage(cv, 0, 0, cv.width, h, 0, 0, cv.width, h); else ctx.drawImage(cv, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  } else if (h) ctx.drawImage(cv, 0, 0, cv.width, h, x, y, cv.width, h);
  else ctx.drawImage(cv, x, y);
  if (alpha < 1) ctx.globalAlpha = 1;
}
// The little arrow over whoever is picked (or pointed at) in the break room.
function arrow(ctx, x, y, col) {
  R(ctx, x - 4, y - 1, 9, 3, INK); R(ctx, x - 2, y + 2, 5, 2, INK); R(ctx, x, y + 4, 1, 1, INK);
  R(ctx, x - 3, y, 7, 2, col); R(ctx, x - 1, y + 2, 3, 1, col); R(ctx, x, y + 3, 1, 1, col);
}

// ---------- layouts ----------
const DECOR = ['lounge', 'plants', 'shelf', 'printer', 'files', 'bean'];
function taskLayout(d, cw, rows) {
  const occ = d.occ, seed = hash(d.key);
  const cols = d.cols, n = Math.min(occ.length, cols);
  // Focus gives the room's own size (its cells fill the column) and a lower back wall with the desks closer to it
  const W = d.wpx || cols * cw, H = d.hpx || roomH(rows), WL = d.wall || WALL, DT = d.dtop || 56;
  const cells = [];
  const r = rng(seed), pickAt = Math.floor(r() * DECOR.length), wallAt = Math.floor(r() * 5);
  for (let i = 0; i < cols; i++) {
    const cellX = i * cw, cellY = WL;
    if (i < n) {
      const o = occ[i], w = o.w, h = o.h || null;
      const id = h ? h.id : w.id, flip = ((hash(String(id)) >> 3) & 1) === 1;
      // (a Focus desk is a little narrower, so more of them fit across the column)
      const dw = d.wall ? 56 : DESKW, x0 = cellX + ((cw - dw) >> 1), top = cellY + DT;
      const s = { cellX, cellY, cw, top, x0, dw, flip, side: flip ? 'L' : 'R', px: flip ? x0 + 19 : x0 + dw - 19, mx: flip ? x0 + dw - 16 : x0 + 16 };
      s.lead = !h; s.kid = h ? null : w; s.owner = w; s.id = id; s.state = h ? h.state : w.state;
      s.look = lookOf(s.id); s.label = h ? h.desc : nameLabel(w, cw, 'Desk'); s.helper = h; s.seed = hash(String(s.id)); s.act = {};
      const pn = h ? null : w.person, age = pn && pn.since ? Date.now() - pn.since : 0;
      s.py = top; if ((d.style === 'junior' || (d.team && bandOf(w) === 'junior')) && !h) s.top = top + 5; // a kid desk: lower, for the shorter juniors
      s.vip = !h && !!(w.rank && w.rank.vip);
      s.role = pn ? pn.role : ''; s.tier = age > 7 * 864e5 ? 2 : age > 3 * 864e5 ? 1 : 0;
      cells.push(s);
    } else cells.push({ decor: d.style === 'junior' ? 'bean' : d.style === 'exec' ? 'lounge' : DECOR[(pickAt + i) % DECOR.length], cellX, cellY, cw, base: cellY + DT + 28 });
  }
  // wall: a window somewhere, different things in the other cells (an executive gets windows all along)
  const walls = [];
  const win = Math.floor(r() * cols);
  for (let c = 0; c < cols; c++) walls.push(d.style === 'exec' || c === win || (cols >= 4 && c === (win + 2) % cols) ? 0 : 1 + (wallAt + c * 2) % 5);
  if (d.door === 'top') {
    // the back wall faces the corridor: no windows on it, and the two cells beside the door keep it clear
    for (let c = 0; c < cols; c++) if (walls[c] === 0) walls[c] = [2, 5, 4, 1][c % 4];
    const at = Math.round((d.doorL || 0) / cw);
    if (!d.wall) for (const c of [at - 1, at]) if (c >= 0 && c < cols) walls[c] = 6;
  }
  // Focus: what hangs on the low wall keeps clear of a doorway in it (da..db)
  const da = d.wall && d.door === 'top' ? d.doorL - (DOOR >> 1) - 4 : -1, db = da < 0 ? -1 : da + DOOR + 8;
  return { W, H, cw, cols, rows, seed, desks: cells, walls, style: d.style || '', cozy: d.preset === 'cozy', wall: WL, dtop: DT, low: !!d.wall, da, db, back: !!d.wall && d.door === 'top' };
}

// "Mira · Lore keeper" where the desk's cell has room for it, or just "Mira"; a star for long-serving people.
function nameLabel(w, cw, fallback) {
  const p = w.person;
  if (!p || !p.name) return fallback;
  const vet = p.since && Date.now() - p.since > 3 * 864e5 ? '★ ' : '';
  const full = p.roleLabel ? p.name + ' · ' + p.roleLabel : p.name;
  return vet + (full.length + vet.length <= (SCALE * (cw - 8) - 24) / 6.4 ? full : p.name);
}
const who = (w) => (w.person && w.person.name ? w.person.name + (w.person.roleLabel ? ' · ' + w.person.roleLabel : '') + ' — ' : '');

// The short name its parent gave it ("hq-art-v3"), or else the start of its title.
function kidLabel(w) {
  const n = w.spawnedFrom && w.spawnedFrom.name;
  if (n) return n;
  const t = String(w.title || 'Session');
  return t.length > 22 ? t.slice(0, 21).trimEnd() + '…' : t;
}

function bossLayout(d, cw, rows) {
  const W = d.cols * cw;
  return { W, H: roomH(rows), cw, rows, seed: hash(d.floor.id), cx: W >> 1, top: WALL + 58, wide: W >= 240, look: bossLook(d.floor.id, PREFS, (d.floor.boss && d.floor.boss.rank) || null), act: {} };
}

const COUCH_POSE = { sip: 'couchSip', phone: 'couchPhone', read: 'couchRead', chat: 'couchChat', rest: 'couch' };
const TABLE_POSE = { sip: 'sip', phone: 'phone', read: 'read', chat: 'chat', rest: 'rest' };
// memo: id -> seat, kept by the floor so nobody changes seat just because someone else left.
function breakLayout(people, cw, U, memo, list, mood) {
  const W = U * cw;
  const pods = [];
  let cap = 0, r = 0, k = 0;
  while (r < 1 || (!list && cap < people.length)) {
    for (let c = 0; c < U;) {
      let kind = (list || PODS)[k++ % (list || PODS).length];
      if (kind === 'pong' && c + 2 > U) kind = list ? 'beanbag' : 'table';
      const span = kind === 'pong' ? 2 : 1;
      pods.push({ kind, x: c * cw, y: WALL + r * ROWH, w: cw * span, cx: c * cw + ((cw * span) >> 1), row: r, who: [] });
      cap += CAP[kind]; c += span;
    }
    r++;
    if (r > 30) break;
  }
  // seats in the order they fill: two to a pod first, then the third place on each couch
  const order = [];
  for (const limit of [2, 3]) pods.forEach((p, pi) => { for (let j = limit === 2 ? 0 : 2; j < Math.min(limit, CAP[p.kind]); j++) order.push(pi * 4 + j); });
  const here = new Set(people.map((w) => w.id));
  for (const id of memo.keys()) if (!here.has(id)) memo.delete(id);
  const taken = new Set();
  const free = [];
  for (const w of people) {
    const s = memo.get(w.id);
    if (s != null && pods[s >> 2] && (s & 3) < CAP[pods[s >> 2].kind] && !taken.has(s)) taken.add(s); else free.push(w);
  }
  let oi = 0;
  for (const w of free) { while (oi < order.length && taken.has(order[oi])) oi++; if (oi >= order.length) { memo.delete(w.id); continue; } memo.set(w.id, order[oi]); taken.add(order[oi]); }
  for (const w of people) { const s = memo.get(w.id); if (s != null) pods[s >> 2].who.push({ w, j: s & 3 }); }
  const spots = [], targets = !KITCHEN(mood) ? [] : [{ x: 26, lane: WALL + 14 }, { x: 105, lane: WALL + 14 }];
  for (const p of pods) {
    p.who.sort((a, b) => a.j - b.j);
    const cx = p.cx, base = p.y + 86, n = p.who.length;
    p.who.forEach(({ w, j }, i) => {
      const sp = { w, id: w.id, look: lookOf(w.id), pod: p, kind: p.kind, j, lane: p.y + 94, side: false, sx: 0, clip: 0, flip: false, dim: false };
      switch (p.kind) {
        case 'couch': sp.x = n === 1 ? cx : n === 2 ? cx + (i ? 15 : -15) : cx + (i - 1) * 24; sp.top = base - 58; sp.flip = i > 0 && i === n - 1; break;
        case 'beanbag': sp.x = cx + (j ? 19 : -19); sp.top = base - 56; sp.flip = j === 1; break;
        case 'table': sp.x = cx + (j ? 17 : -17); sp.top = p.y + 58 - DESK; sp.flip = j === 0; sp.side = true; sp.sx = cx + (j ? 42 : -42); sp.clip = p.y + 57; break;
        case 'cooler': sp.x = cx + (j ? 0 : -29); sp.top = base - 58; sp.flip = j === 0; break;
        case 'pong': sp.x = cx + (j ? 54 : -54); sp.top = base - 58; sp.flip = j === 1; break;
        default: sp.x = cx - 21; sp.top = base - 50;
      }
      spots.push(sp);
    });
    if (p.kind === 'arcade') targets.push({ x: cx + 20, lane: p.y + 94 });
    if (p.kind === 'cooler' && !p.who.some((o) => o.j === 1)) targets.push({ x: cx + 8, lane: p.y + 94 });
  }
  // where a walker can cross from one row of pods to the next: the cell edges no pong table spans
  const aisles = [FR + 10, W - FR - 10];
  for (let c = 1; c < U; c++) if (!pods.some((p) => p.kind === 'pong' && p.x + cw === c * cw)) aisles.push(c * cw);
  return { W, H: roomH(r), cw, rows: r, pods, spots, targets, aisles, seed: 7, mood: mood || '' };
}

// ---------- the Floor ----------
export class Floor {
  constructor(root, { onHover, onPick }) {
    this.root = root;
    this.onHover = onHover; this.onPick = onPick;
    this.cards = new Map(); // key -> {el, cv, ctx, data, layout, bg, fg, bgSig}
    this.corrs = [];
    this.S = 2; this.width = 800; this.zoom = 0;
    this.filter = null; this._sel = null; this.paused = false; this.forceHour = null;
    this.t = 0; this.last = performance.now();
    // people on the move
    this.layer = document.createElement('div'); this.layer.className = 'walkers'; root.appendChild(this.layer);
    this.walkers = new Map(); // id -> walker
    this.away = new Set(); // ids whose seat is empty because they are walking
    this.seats = new Map(); // id -> where that person sits in the current layout
    this.memo = new Map(); // break-room seat per id
    this.rowsInfo = []; this.brk = { top: 0 }; this.Wb = 0; this.sig = '';
    this.wanderAt = 8; this.hoverPerson = null;
    this.preset = 'open'; this.height = 700; this.nav = null; this.me = null; this.mePos = null; this.home = null; this.pmSeat = null; this.elev = { x: 24, y: 70 }; this.brkY = 0;
    this.keys = { up: false, down: false, left: false, right: false }; this.drivenAt = -100;
    this.memos = {}; this.lobby = null; this.outEl = null; this.focus = false;
    this.bindKeys();
    this.sky = skyFor(); this.skyAt = -1e9; this.hh = 0; this.mm = 0; this.ss = 0;
    this.visible = new Set();
    this.io = new IntersectionObserver((es) => { let seen = false; for (const e of es) { if (e.isIntersecting) { this.visible.add(e.target.dataset.key); seen = true; } else this.visible.delete(e.target.dataset.key); } if (seen && this.loop) this.poke(); }, { root: root.parentElement, rootMargin: '200px' });
    root.addEventListener('mousemove', (e) => this.mouse(e, false));
    root.addEventListener('mouseleave', () => { this.setHover(null); if (this.hoverPerson) { this.hoverPerson = null; this.poke(); this.tagHover(); } this.onHover(null, null); });
    root.addEventListener('click', (e) => this.mouse(e, true));
    // The frame budget. Walkers and fast things (the ping-pong ball) move at about 30 fps in a focused window and
    // 10 fps in one that is only visible; everything else (typing, screens, steam, the clock) is slow and is drawn
    // at 12 or 5 fps. Between frames the page sleeps on a timer; a hidden window gets no frames at all.
    this.force = true; this.slowAt = 0; this.lively = false; this.timer = 0; this.raf = 0;
    this.wake = () => { this.timer = 0; if (!this.raf) this.raf = requestAnimationFrame(this.loop); };
    this.loop = (now) => {
      this.raf = 0;
      const focused = document.hasFocus();
      // Time-based: after a long gap (slow frames, a hidden window) people are where they would have walked to.
      const dt = Math.min(120, Math.max(0, (now - this.last) / 1000)); this.last = now;
      if (!this.paused) { this.t += dt; this.tick(dt); }
      const all = this.force ? 2 : now - this.slowAt >= (focused ? 76 : 190) ? 1 : 0;
      if (all) { this.force = false; this.slowAt = now; }
      if (all === 2 || !this.paused) this.draw(now, all);
      if (this.timer) clearTimeout(this.timer);
      const k = this.keys, driving = k.up || k.down || k.left || k.right, me = this.me;
      const busy = this.lively || driving || this.walkers.size > (me ? 1 : 0) || !!(me && !me.still);
      this.timer = setTimeout(this.wake, driving ? 8 : busy ? (focused ? 24 : 90) : (focused ? 72 : 186));
    };
    this.raf = requestAnimationFrame(this.loop);
    addEventListener('focus', () => this.poke());
    addEventListener('blur', () => this.poke());
    document.addEventListener('visibilitychange', () => this.poke());
  }

  // Something changed that should show at once: draw everything on the very next frame.
  poke() {
    this.force = true;
    if (this.timer) { clearTimeout(this.timer); this.timer = 0; }
    if (!this.raf) this.raf = requestAnimationFrame(this.loop);
  }

  get selected() { return this._sel; }
  set selected(v) { if (v !== this._sel) { this._sel = v; if (this.loop) this.poke(); } }

  get scale() { return this.S; }

  // The room the floor has (the side panel overlays it): the default zoom fits the whole plan in it.
  resize(width, zoom, height) {
    width = Math.max(200, Math.floor(width)); zoom = zoom || 0; height = Math.max(200, Math.floor(height || this.height || 700));
    if (width === this.width && height === this.height && zoom === this.zoom && this.sized) return;
    this.sized = true;
    this.width = width; this.height = height; this.zoom = zoom;
    this.clearWalkers(); // their canvases were for the old size
    if (this.focus) this.plan = null; // (Focus picks its scale afresh for the new size)
    this.relayout();
    this.poke();
  }

  setPreset(p) { if (p === this.preset) return; this.preset = p; this.clearWalkers(); this.memo.clear(); this.memos = {}; this.plan = null; this.relayout(); this.poke(); }
  // Focus: only the teams at work and a small lobby (planFocus in layout.js); off: the whole office.
  setFocus(on) { on = !!on; if (on === this.focus) return; this.focus = on; this.clearWalkers(); this.plan = null; this.relayout(); this.poke(); }

  update(floor) {
    const same = this.floor && floor && this.floor.id === floor.id;
    const old = this.seats, sig = this.sig;
    this.floor = floor;
    PEOPLE.clear(); PREFS = this.prefs || null;
    if (floor && floor.workers) for (const w of floor.workers) PEOPLE.set(w.id, w);
    if (!same) { this.memo.clear(); this.memos = {}; this.clearWalkers(); this.mePos = null; }
    this.relayout();
    // Focus re-scaled for a newcomer: whoever was seated stays seated (now elsewhere), the newcomers still come
    // up in the elevator; the walkers on their way start over where they belong
    if (same && this.rescaled) { this.clearWalkers(); const kept = new Map(); for (const [id, s] of this.seats) if (old.has(id)) kept.set(id, s); this.migrate(kept, false); }
    else if (same) this.migrate(old, sig !== this.sig);
    this.poke();
  }

  drop(c) { this.io.unobserve(c.el); this.visible.delete(c.el.dataset.key); c.el.remove(); }

  relayout() {
    const floor = this.floor;
    if (!floor) { for (const c of this.cards.values()) this.drop(c); this.cards.clear(); for (const cv of this.corrs) cv.remove(); this.corrs = []; this.seats = new Map(); this.clearWalkers(); this.root.style.height = '0px'; return; }
    const prev = this.plan, keepU = prev && prev.preset === this.preset && prev.floorId === floor.id && !!prev.focus === !!this.focus ? prev.U : 0;
    // Focus fills the column's width exactly: the width inside its scrollbar's gutter, at the plan's own scale
    const wrap = this.root.parentElement, inside = wrap && wrap.clientWidth ? wrap.clientWidth - 32 : this.width;
    const same = !!prev && !!prev.focus && prev.floorId === floor.id;
    const plan = this.focus ? planFocus(floor, { preset: this.preset, vw: Math.max(160, Math.min(this.width, inside)), vh: this.height, zoom: this.zoom, keepS: same ? prev.S : 0 })
      : planOffice(floor, { preset: this.preset, vw: this.width, vh: this.height, keepU });
    plan.floorId = floor.id;
    // a new scale or width moves everything: the walkers' canvases and positions belong to the old one
    this.rescaled = same && !!plan.focus && (prev.S !== plan.S || prev.W !== plan.W);
    const fit = plan.fit;
    const S = plan.S || this.zoom || clamp(Math.floor(fit * 16) / 16, 0.4, 3);
    this.S = S; SCALE = S; this.plan = plan;
    const cw = CW;
    const want = plan.rooms;
    const keep = new Set(want.map((d) => d.key));
    for (const [k, c] of this.cards) if (!keep.has(k)) { this.drop(c); this.cards.delete(k); }
    const heads = [];
    const seats = new Map();
    const nav = new Nav(plan.W, plan.H, 6);
    let sig = `${plan.preset}|${plan.W}x${plan.H}`;
    this.pmSeat = null;
    for (const d of want) {
      let c = this.cards.get(d.key);
      if (!c) {
        const el = document.createElement('section');
        el.dataset.key = d.key;
        el.innerHTML = '<header class="rh"></header><div class="rbody"><canvas></canvas><div class="rpills"></div></div>';
        this.root.appendChild(el); this.io.observe(el);
        c = { el, cv: el.querySelector('canvas'), pills: el.querySelector('.rpills'), head: el.querySelector('.rh') };
        c.ctx = c.cv.getContext('2d');
        this.cards.set(d.key, c);
      }
      c.data = d;
      c.el.className = `room k-${d.kind}${d.style ? ' s-' + d.style : ''}${d.mood ? ' m-' + d.mood : ''}${d.me ? ' s-me' : ''}${d.cols === 1 ? ' narrow' : ''}`;
      let memo = null;
      if (d.kind === 'break') { memo = this.memos[d.key] || (this.memos[d.key] = new Map()); }
      const L = c.layout = d.kind === 'task' ? taskLayout(d, d.cw || cw, 1) : d.kind === 'boss' ? bossLayout(d, cw, 1) : d.kind === 'break' ? breakLayout(d.people, cw, d.cols, memo, MOODS[d.mood].pods, d.mood) : { W: d.wpx || d.cols * cw, H: d.hpx || roomH(1), cw, rows: 1, seed: hash(d.key) };
      if (c.cv.width !== L.W || c.cv.height !== L.H) { c.cv.width = L.W; c.cv.height = L.H; c.bgSig = null; }
      c.cv.style.width = L.W * S + 'px'; c.cv.style.height = L.H * S + 'px';
      Object.assign(c.el.style, { width: L.W * S + 'px', left: d.x * S + 'px', top: (d.y - HEADA) * S + 'px' });
      const isBreak = d.kind === 'break';
      // the strip people walk along inside the room, and the door onto the corridor (in Focus a room below its
      // corridor is walked along its back wall, from the doorway in it)
      const back = d.focus && d.door === 'top', hh = d.focus ? F.HALL : HALL;
      const lane = isBreak ? d.y + WALL + 94 : back ? d.y + F.WALL + 7 : d.y + L.H - BOTTOM - 5;
      nav.rect(d.x + FR + 6, lane - 6, L.W - 2 * FR - 12, 11);
      if (isBreak) {
        nav.rect(d.x + FR + 6, d.y + WALL + 9, L.W - 2 * FR - 12, 11);
        for (const a of L.aisles) nav.rect(d.x + a - 6, d.y + WALL + 9, 12, 90);
        if (d.door === 'top') {
          // down an aisle, and past the kitchen (counter and fridge stand along the left of the wall)
          const ok = L.aisles.filter((a) => a <= L.W - 24 && (!KITCHEN(d.mood) || a >= 140));
          d.doorL = (ok.length ? ok : L.aisles).reduce((b, a) => (Math.abs(a - L.W / 2) < Math.abs(b - L.W / 2) ? a : b));
        }
      }
      L.door = d.door; L.doorL = d.doorL;
      if (d.door === 'bottom') nav.rect(d.x + d.doorL - 9, lane - 6, 18, d.hall + 16 - (lane - 6));
      else nav.rect(d.x + d.doorL - 8, d.hall + hh - 14, 16, (isBreak ? d.y + WALL + 20 : lane + 5) - (d.hall + hh - 14));
      this.header(c); heads.push(c);
      this.pillsFor(c);
      c.el.classList.toggle('sel', this.isSelected(c));
      sig += `|${d.key}@${d.x},${d.y},${L.W}`;
      if (isBreak) { for (const sp of L.spots) seats.set(sp.id, { id: sp.id, kind: 'pod', x: d.x + sp.x, y: d.y + sp.top + 56, side: sp.side, sx: d.x + sp.sx, clip: d.y + sp.clip, c0: d.x + sp.pod.cx - 40, c1: d.x + sp.pod.cx + 40, lane, key: d.key, person: true }); continue; }
      // you start (and come back to) reception: you have no office, you walk the floor
      if (d.kind === 'lobby') {
        // (the Focus lobby's elevator is in its back wall at the right, on the walk from the doorway)
        if (d.focus) this.elev = { x: d.x + L.W - 19, y: lane };
        else { this.elev = { x: d.x + 24, y: d.y + WALL + 10 }; nav.rect(d.x + 18, d.y + WALL + 6, 12, lane - (d.y + WALL + 6)); }
        this.lobby = d; this.home = { x: d.x + d.doorL, y: lane };
      }
      if (d.me) this.home = { x: d.x + d.doorL, y: lane };
      if (d.pm) this.pmSeat = { id: 'boss:' + d.floor.id, x: d.x + L.cx, y: d.y + L.top + 16, lane, sx: d.x + L.cx, person: true };
      if (d.kind !== 'task') continue;
      for (const s of L.desks) if (!s.decor) seats.set(s.id, { id: s.id, kind: 'desk', x: d.x + s.px, y: d.y + s.py + 16, side: true, sx: clamp(d.x + (s.flip ? s.x0 - 10 : s.x0 + s.dw + 10), d.x + FR + 9, d.x + L.W - FR - 9), clip: d.y + s.top - 1, c0: d.x + s.x0 - 8, c1: d.x + s.x0 + s.dw + 8, lane, key: d.key, lead: s.lead, state: s.state, person: !!s.kid });
    }
    // the corridors, and the cross-corridor that joins them on a big floor
    if (plan.focus) {
      // Focus: the thin corridors, and the stairway down the right between them
      for (const h of plan.halls) nav.rect(F.OUT + 4, h.y + 6, plan.W - 2 * F.OUT - 8, F.HALL - 12);
      if (plan.strip) for (const [a, b] of plan.strip.ys) nav.rect(plan.strip.x + 3, a - 6, plan.strip.w - 6, b - a + 12);
    } else {
      for (const h of plan.halls) nav.rect(OUT + 4, h.y + 8, plan.W - 2 * OUT - 8, HALL - 14);
      if (plan.halls.length > 1) { const a = plan.halls[0].y + 8, b = plan.halls[plan.halls.length - 1].y + HALL - 6; nav.rect(OUT + 6, a, SPW - OUT - 12, b - a); }
    }
    this.nav = nav; this.seats = seats; this.sig = sig;
    if (plan.focus) this.hallsFocus(plan); else this.halls(plan);
    const rs = this.root.style;
    rs.width = plan.W * S + 'px'; rs.height = plan.H * S + 'px';
    rs.marginLeft = plan.focus ? '0px' : Math.max(0, Math.floor((this.width - plan.W * S) / 2)) + 'px';
    rs.setProperty('--frame', FR * S + 'px'); rs.setProperty('--hz', String(S / 2)); rs.setProperty('--hh', HEADA * S + 'px');
    const tiny = S < 1.7;
    this.root.classList.toggle('tiny', tiny);
    this.hireSign(floor);
    this.outList(false);
    for (const c of heads) c.head.classList.remove('two');
    for (const c of heads) { const rt = c.head.querySelector('.rt'); c.over = !!rt && rt.scrollWidth > rt.clientWidth + 1; }
    for (const c of heads) c.head.classList.toggle('two', c.over && !tiny);
    this.applyFilter();
    this.ensureMe();
  }

  // "Hiring: <name>" in the reception while a new thread is on its way.
  hireSign(floor) {
    const h = floor.hiring, on = !!(h && h.name && (!h.until || h.until > Date.now())) && !!this.lobby;
    let el = this.hireEl;
    if (!on) { if (el) el.hidden = true; return; }
    if (!el) { el = this.hireEl = document.createElement('div'); el.className = 'hiring'; }
    if (el.parentNode !== this.root) this.root.appendChild(el);
    el.hidden = false; el.textContent = 'Hiring: ' + h.name;
    el.style.left = (this.lobby.x + 4) * this.S + 'px'; el.style.top = (this.lobby.y + (this.lobby.focus ? Math.min(F.WALL + 42, this.lobby.hpx - 24) : WALL + 50)) * this.S + 'px';
  }

  // The list behind the "Out of office" board: the idle people who went home. A name opens that thread.
  outList(show) {
    let el = this.outEl;
    const out = (this.plan && this.plan.out) || [];
    if (!show || !out.length || !this.lobby) { if (el) el.hidden = true; return; }
    if (!el) {
      el = this.outEl = document.createElement('div'); el.className = 'oobl';
      el.addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); e.stopPropagation(); if (b) { this.outList(false); this.onPick({ id: b.dataset.id }); } });
      el.addEventListener('mousemove', (e) => e.stopPropagation());
    }
    if (el.parentNode !== this.root) this.root.appendChild(el);
    el.innerHTML = `<div class="oobh">Out of office · ${out.length}</div>` + out.map((w) => `<button data-id="${esc(w.id)}" title="${esc(w.title || '')}">${esc((w.person && w.person.name) || w.title || 'Someone')}<span>${esc((w.person && w.person.roleLabel) || '')}</span></button>`).join('');
    const S = this.S, lb = this.lobby;
    if (lb.focus) {
      // the Focus lobby is at the bottom: the list opens upward from its board when there is room above it
      const y = (lb.y + F.WALL + 20) * S, x = Math.max(0, Math.min((lb.x + 6) * S, this.plan.W * S - 200));
      Object.assign(el.style, { left: x + 'px', top: y >= 240 ? '' : y + 22 + 'px', bottom: y >= 240 ? this.plan.H * S - y + 4 + 'px' : '' });
    } else Object.assign(el.style, { left: (lb.x + 40) * S + 'px', top: (lb.y + 34) * S + 'px', bottom: '' });
    el.hidden = false;
  }

  // The corridors: one wide hallway per wing, and on a big floor the cross-corridor down the left that joins them.
  halls(plan) {
    const S = this.S, n = plan.halls.length + (plan.halls.length > 1 ? 1 : 0);
    while (this.corrs.length > n) this.corrs.pop().remove();
    const get = (i) => { let cv = this.corrs[i]; if (!cv) { cv = document.createElement('canvas'); cv.className = 'corr'; this.root.insertBefore(cv, this.root.firstChild); this.corrs[i] = cv; } return cv; };
    const cozy = plan.preset === 'cozy', cross = plan.halls.length > 1;
    const run = cozy ? ['#7a4a3a', '#a86c58', '#8a5848'] : ['#4c3f6b', '#7a6aa6', '#5d4f82'];
    const floorOf = (ctx, x, y, w, h) => (cozy ? planks(ctx, x, y, w, h, 7) : tiles(ctx, x, y, w, h, '#6a6c84', '#62647c'));
    plan.halls.forEach((h, i) => {
      const cv = get(i), W = plan.W;
      Object.assign(cv.style, { left: '0px', top: h.y * S + 'px', width: W * S + 'px', height: HALL * S + 'px' });
      const hs = `${W}|${h.rooms.map((r) => r.x + r.doorL + r.door[0]).join(',')}|${plan.preset}|${cross}|${i}`;
      if (cv._sig === hs) return;
      cv._sig = hs; cv.width = W; cv.height = HALL;
      const ctx = cv.getContext('2d');
      R(ctx, 0, 0, W, HALL, '#2a2937');
      floorOf(ctx, OUT, 0, W - 2 * OUT, HALL);
      // the carpet runner down the middle
      R(ctx, OUT + 8, 14, W - 2 * OUT - 16, 19, run[0]); R(ctx, OUT + 8, 14, W - 2 * OUT - 16, 1, run[1]); R(ctx, OUT + 8, 32, W - 2 * OUT - 16, 1, run[1]);
      for (let x = OUT + 16; x < W - OUT - 16; x += 14) { R(ctx, x, 21, 5, 1, run[2]); R(ctx, x + 1, 23, 3, 1, run[2]); R(ctx, x + 2, 19, 1, 1, run[2]); }
      const g = ctx.createLinearGradient(0, 0, 0, 8);
      g.addColorStop(0, 'rgba(12,8,22,0.4)'); g.addColorStop(1, 'rgba(12,8,22,0)');
      ctx.fillStyle = g; ctx.fillRect(OUT, 0, W - 2 * OUT, 8);
      // a mat at every door
      const doorsT = [], doorsB = [];
      for (const r of h.rooms) {
        const dx = r.x + r.doorL;
        const hw = (DOOR >> 1) + 3;
        if (r.door === 'bottom') { doorsT.push(dx); R(ctx, dx - hw, 0, 2 * hw, 6, '#2c2a3a'); R(ctx, dx - hw + 1, 1, 2 * hw - 2, 4, '#8a5a4a'); for (let x = dx - hw + 2; x < dx + hw - 2; x += 3) R(ctx, x, 1, 1, 4, '#a36c58'); }
        else { doorsB.push(dx); R(ctx, dx - hw, HALL - 6, 2 * hw, 6, '#2c2a3a'); R(ctx, dx - hw + 1, HALL - 5, 2 * hw - 2, 4, '#4f7a6a'); for (let x = dx - hw + 2; x < dx + hw - 2; x += 3) R(ctx, x, HALL - 5, 1, 4, '#6fa08c'); }
      }
      // along the walls, between the doors: plants, a bench, the water cooler, a bin
      const r = rng(i * 977 + plan.U);
      let v = Math.floor(r() * 5);
      for (let x = OUT + 22; x < W - OUT - 22; x += 42) {
        const up = r() < 0.5, doors = up ? doorsT : doorsB;
        if (doors.some((dx) => Math.abs(dx - x) < 36) || r() < 0.35) continue;
        v = (v + 1 + Math.floor(r() * 3)) % 5;
        const base = up ? 12 : HALL - 2;
        if (v === 0) plant(ctx, x - 7, base, 1);
        else if (v === 1) { box(ctx, x - 14, base - 8, 28, 4, '#a86c42'); R(ctx, x - 12, base - 4, 2, 4, INK); R(ctx, x + 10, base - 4, 2, 4, INK); }
        else if (v === 2) plant(ctx, x - 7, base, 2);
        else if (v === 3 && up) cooler(ctx, x - 5, base + 2);
        else bin(ctx, x - 5, base);
      }
      // the end walls: a window at the far end; the near end too unless the cross-corridor opens there
      R(ctx, W - OUT, 0, OUT, HALL, '#2a2937'); R(ctx, W - OUT, 0, 1, HALL, '#46455e'); R(ctx, W - OUT + 1, 8, 3, HALL - 16, '#9fd8f5'); R(ctx, W - OUT + 1, 8, 1, HALL - 16, '#e6f6ff');
      R(ctx, 0, 0, OUT, HALL, '#2a2937'); R(ctx, OUT - 1, 0, 1, HALL, '#46455e');
      if (!cross) { R(ctx, 1, 8, 3, HALL - 16, '#9fd8f5'); R(ctx, 3, 8, 1, HALL - 16, '#e6f6ff'); }
    });
    if (!cross) return;
    const sp = get(n - 1), y0 = plan.halls[0].y + HALL, y1 = plan.halls[plan.halls.length - 1].y, H = y1 - y0;
    Object.assign(sp.style, { left: '0px', top: y0 * S + 'px', width: SPW * S + 'px', height: H * S + 'px' });
    const ssig = `sp|${H}|${plan.preset}|${plan.halls.length}`;
    if (sp._sig === ssig) return;
    sp._sig = ssig; sp.width = SPW; sp.height = H;
    const c = sp.getContext('2d');
    R(c, 0, 0, SPW, H, '#2a2937');
    floorOf(c, OUT, 0, SPW - OUT - 3, H);
    R(c, OUT + 8, 0, 19, H, run[0]); R(c, OUT + 8, 0, 1, H, run[1]); R(c, OUT + 26, 0, 1, H, run[1]);
    for (let y = 8; y < H - 6; y += 14) { R(c, OUT + 15, y, 5, 1, run[2]); R(c, OUT + 16, y + 2, 3, 1, run[2]); }
    R(c, SPW - 3, 0, 3, H, '#2a2937'); R(c, SPW - 3, 0, 1, H, '#46455e'); R(c, OUT - 1, 0, 1, H, '#46455e');
    for (let y = 30; y < H - 40; y += 90) { R(c, 1, y, 3, 34, '#9fd8f5'); R(c, 3, y, 1, 34, '#e6f6ff'); }
    // where a corridor crosses, the floor carries on
    for (const h of plan.halls.slice(1, -1)) { floorOf(c, OUT, h.y - y0, SPW - OUT, HALL); R(c, OUT + 8, h.y - y0, 19, HALL, run[0]); }
  }

  // Focus: a thin corridor between each pair of rows (the doors of both face it), and the stairway down the
  // right between one corridor and the next. Each is its own canvas covering only its own floor, and all it
  // draws stays inside it: nothing here is ever cut off by a room or by another corridor, and nothing stands
  // where people walk (one plant at a corridor's far end, when no door is near it).
  hallsFocus(plan) {
    const S = this.S, W = plan.W, HH = F.HALL, O = F.OUT, segs = plan.strip ? plan.strip.ys : [], n = plan.halls.length + segs.length;
    while (this.corrs.length > n) this.corrs.pop().remove();
    const get = (i) => { let cv = this.corrs[i]; if (!cv) { cv = document.createElement('canvas'); cv.className = 'corr'; this.root.insertBefore(cv, this.root.firstChild); this.corrs[i] = cv; } return cv; };
    const cozy = plan.preset === 'cozy';
    const run = cozy ? ['#7a4a3a', '#a86c58', '#8a5848'] : ['#4c3f6b', '#7a6aa6', '#5d4f82'];
    const floorOf = (ctx, x, y, w, h) => (cozy ? planks(ctx, x, y, w, h, 7) : tiles(ctx, x, y, w, h, '#6a6c84', '#62647c'));
    plan.halls.forEach((h, i) => {
      const cv = get(i), doors = h.rooms.map((r) => [r.x + r.doorL, r.door === 'top']);
      Object.assign(cv.style, { left: '0px', top: h.y * S + 'px', width: W * S + 'px', height: HH * S + 'px' });
      const sig = `f|${W}|${doors.join(';')}|${plan.preset}|${!!plan.strip}`;
      if (cv._sig === sig) return;
      cv._sig = sig; cv.width = W; cv.height = HH;
      const ctx = cv.getContext('2d');
      R(ctx, 0, 0, W, HH, '#2a2937');
      floorOf(ctx, O, 0, W - 2 * O, HH);
      R(ctx, O + 6, 9, W - 2 * O - 12, 11, run[0]); R(ctx, O + 6, 9, W - 2 * O - 12, 1, run[1]); R(ctx, O + 6, 19, W - 2 * O - 12, 1, run[1]);
      for (let x = O + 12; x < W - O - 14; x += 14) { R(ctx, x, 13, 5, 1, run[2]); R(ctx, x + 1, 15, 3, 1, run[2]); }
      const g = ctx.createLinearGradient(0, 0, 0, 6);
      g.addColorStop(0, 'rgba(12,8,22,0.4)'); g.addColorStop(1, 'rgba(12,8,22,0)');
      ctx.fillStyle = g; ctx.fillRect(O, 0, W - 2 * O, 6);
      // a mat at every door: under the rooms above, and over the rooms below
      const hw = (DOOR >> 1) + 3;
      for (const [dx, below] of doors) {
        const y = below ? HH - 5 : 0;
        R(ctx, dx - hw, y, 2 * hw, 5, '#2c2a3a'); R(ctx, dx - hw + 1, y + 1, 2 * hw - 2, 3, below ? '#4f7a6a' : '#8a5a4a');
        for (let x = dx - hw + 2; x < dx + hw - 2; x += 3) R(ctx, x, y + 1, 1, 3, below ? '#6fa08c' : '#a36c58');
      }
      if (!doors.some(([dx]) => dx - hw < O + 26)) plant(ctx, O + 4, HH - 3, 1);
      // the end walls (plain: nothing sticks out of the building)
      R(ctx, 0, 0, O, HH, '#2a2937'); R(ctx, O - 1, 0, 1, HH, '#46455e');
      R(ctx, W - O, 0, O, HH, '#2a2937'); R(ctx, W - O, 0, 1, HH, '#46455e');
    });
    segs.forEach(([a, b], k) => {
      const cv = get(plan.halls.length + k), x = plan.strip.x, sw = plan.strip.w, w = W - x, H = b - a;
      Object.assign(cv.style, { left: x * S + 'px', top: a * S + 'px', width: w * S + 'px', height: H * S + 'px' });
      const sig = `s|${w}|${sw}|${H}|${plan.preset}`;
      if (cv._sig === sig) return;
      cv._sig = sig; cv.width = w; cv.height = H;
      const c = cv.getContext('2d');
      R(c, 0, 0, w, H, '#2a2937');
      floorOf(c, 0, 0, sw, H);
      // a narrow runner with treads: the stairs between the floors' corridors
      R(c, 3, 0, sw - 6, H, run[0]); R(c, 3, 0, 1, H, run[1]); R(c, sw - 4, 0, 1, H, run[1]);
      for (let y = 4; y < H - 3; y += 6) R(c, 4, y, sw - 8, 1, run[2]);
      R(c, 0, 0, 1, H, '#46455e'); R(c, sw, 0, 1, H, '#46455e');
    });
  }

  isSelected(c) {
    const d = c.data;
    if (!this.selected) return false;
    if (d.kind === 'task') return c.layout.desks.some((s) => s.kid && s.kid.id === this.selected);
    if (d.kind === 'boss') return !d.me && this.selected === 'boss:' + d.floor.id;
    return false;
  }

  header(c) {
    const d = c.data;
    const badge = (cls, ic, lab) => `<span class="rs ${cls}"><i>${ic}</i><em>${lab}</em></span>`;
    let html;
    if (d.kind === 'task') {
      // the chip shows the most pressing state in the room, and how many desks share it
      const ws = d.occ.filter((o) => !o.h).map((o) => o.w);
      let top = ws[0];
      for (const w of ws) if (ORDER[w.state] < ORDER[top.state]) top = w;
      let [ic, lab] = STATUS[top.state] || STATUS.working;
      if (ws.length > 1) lab = `${ws.filter((w) => w.state === top.state).length} ${lab}`;
      // a team room (Focus) is signed with the team and how many sit there; the names are in its tooltip
      const one = ws.length === 1 && !d.team ? ws[0] : null;
      const title = one ? (one.person && one.person.name ? one.person.name + ' · ' : '') + one.title : d.title;
      const tip = d.team ? `${d.title}: ${ws.map((w) => (w.person && w.person.name) || w.title).join(', ')}` : one ? one.title : d.title;
      const mark = d.style === 'exec' ? '★' : d.style === 'senior' ? '◆' : d.style === 'junior' ? '♪' : String(ws.length);
      html = `<span class="rn ${d.style}">${mark}</span><span class="rt" title="${esc(tip)}">${esc(title)}</span>${badge('st-' + top.state, ic, lab)}`;
    } else if (d.kind === 'boss') {
      const f = d.floor, n = (f.counts.question || 0) + (f.counts.stuck || 0) + (f.counts.review || 0);
      html = d.me ? `<span class="rn star">★</span><span class="rt" title="Your office. Walk with WASD or the arrow keys; E opens the desk in front of you.">Boss · you</span><span class="rs st-boss">${n ? `${n} for you` : 'all quiet'}</span>`
        : `<span class="rn pm">PM</span><span class="rt" title="${esc(f.name)}">${esc(f.name)}</span><span class="rs st-boss">${f.counts.working || 0} working</span>`;
    } else if (d.kind === 'break') {
      html = `<span class="rn cup">${{ kitchen: '☕', breakroom: '☕', lounge: '♫', library: '❏', garden: '❀' }[d.mood] || '☕'}</span><span class="rt">${MOODS[d.mood].label}</span><span class="rs st-cafeteria">${d.people.length}<em> idle</em></span>`;
    } else if (d.kind === 'lobby' && d.small) {
      // Focus: just the elevator, where people arrive and leave; the counts are in the top bar
      html = `<span class="rn"></span><span class="rt" title="Where new hires arrive and the ones out of office leave">Lobby</span>`;
    } else if (d.kind === 'lobby') {
      const f = d.floor, n = f && f.counts ? (f.counts.question || 0) + (f.counts.stuck || 0) + (f.counts.review || 0) : 0;
      html = `<span class="rn star">★</span><span class="rt" title="${SHOW_ME ? "You're the boss walking the floor: WASD or the arrow keys to walk, E opens the desk in front of you." : 'Where new hires arrive and the ones out of office leave.'}">Reception</span>${f && f.counts ? `<span class="rs st-boss">${n ? `${n} for you` : 'all quiet'}</span>` : ''}`;
    } else html = `<span class="rn am">·</span><span class="rt">${AMENITY[d.what] || ''}</span>`;
    if (c.head._html === html) return false;
    c.head.innerHTML = html; c.head._html = html;
    return true;
  }

  pillsFor(c) {
    const d = c.data, L = c.layout, S = this.S;
    let html = '';
    const pill = (x, y, cls, ic, text, id, title, max) => `<div class="pill2 ${cls}" data-id="${esc(id)}" style="left:${x * S}px;top:${y * S}px;max-width:${max * S}px" title="${esc(title || text)}"><i>${ic}</i><span>${esc(text)}</span></div>`;
    if (d.kind === 'task') {
      for (const s of L.desks) if (!s.decor) {
        const st = STATUS[s.state] || STATUS.working;
        html += pill(s.cellX + (s.cw >> 1), s.top + 28, 'st-' + s.state + (s.lead ? ' lead' : s.kid ? ' kid' : '') + (s.vip ? ' vip' : ''), st[0], s.label, (s.kid || s.owner).id, s.helper ? `${s.helper.desc} (${s.helper.type})` : who(s.kid || s.owner) + (s.kid || s.owner).title, s.cw - 8);
      }
    } else if (d.kind === 'break') {
      // a quiet first-name tag under each person; one that would run into a neighbour drops a row, or hides
      const tags = [], rowsUsed = [];
      for (const sp of [...L.spots].sort((a, b) => a.x - b.x)) {
        const n = sp.w.person && sp.w.person.name;
        if (!n) continue;
        const first = n.split(' ')[0], hw = (first.length * 6.4 + 12) / 2, TH = 15, x = clamp(sp.x * S, hw + 2, L.W * S - hw - 2);
        const floorY = L.H * S - TH - 2, y0 = Math.min((sp.top + 59) * S, floorY);
        for (const y of [y0, y0 + TH + 1, y0 - TH - 1]) {
          if (y > floorY) continue;
          if (tags.some((t) => Math.abs(t.y - y) < TH && Math.abs(t.x - x) < t.hw + hw + 3)) continue;
          tags.push({ x, y, hw }); html += `<div class="ntag${sp.id === this.hoverPerson ? ' hov' : ''}${sp.w.rank && sp.w.rank.vip ? ' vip' : ''}" data-who="${esc(sp.id)}" style="left:${x}px;top:${y}px">${esc(first)}</div>`; break;
        }
      }
    } else if (d.kind === 'boss') {
      if (!d.me) html += pill(L.cx, L.top + 28, 'st-boss lead', '★', 'Project manager', 'boss:' + d.floor.id, d.floor.name, 90);
    }
    if (d.kind === 'lobby') {
      // a one-cell lobby has only the wall beside the elevator: the board says it short
      // (in Focus it stands on the lobby's floor, below the walk from the doorway to the elevator)
      const n = this.plan && this.plan.out ? this.plan.out.length : 0, short = d.focus ? (L.W - 12) * S < 112 : L.W < 120;
      const at = d.focus ? `left:${6 * S}px;top:${(F.WALL + 20) * S}px;max-width:${(L.W - 12) * S}px` : `left:${44 * S}px;top:${6 * S}px;max-width:${(L.W - 47) * S}px`;
      html += `<button class="oob${n ? '' : ' none'}" style="${at}" title="${short ? `Out of office: ${n}. ` : ''}${d.small ? 'Idle and finished people go home; they come back by the elevator when their thread is active again' : 'Idle people beyond what the idle rooms seat go home; they come back by the elevator when their thread is active again'}">${short ? `Out: ${n}` : `Out of office: ${n}`}</button>`;
    }
    const sig = html + S;
    if (c.pills._html !== sig) { c.pills.innerHTML = html; c.pills._html = sig; }
  }

  syncLabels() { for (const c of this.cards.values()) c.el.classList.toggle('sel', this.isSelected(c)); this.applyFilter(); this.poke(); }

  applyFilter() {
    const f = this.filter;
    this.root.classList.toggle('filtering', !!f);
    for (const c of this.cards.values()) {
      const d = c.data;
      let dim = !!f;
      if (f && d.kind === 'task') dim = !c.layout.desks.some((s) => s.kid && f(s.kid));
      else if (d.kind === 'break') { dim = !!f; for (const sp of c.layout.spots) { sp.dim = !!f && !f(sp.w); if (!sp.dim) dim = false; } if (!f) dim = false; }
      c.el.classList.toggle('dim', dim);
    }
  }

  reveal(id, panel) {
    const wrap = this.root.parentElement;
    if (!id || !wrap || !panel || panel.hidden) return;
    let x0, x1, y0, y1;
    const S = this.S, seat = this.seats.get(id);
    const card = id.startsWith('boss:') ? this.cards.get('boss') : seat && seat.kind === 'desk' ? this.cards.get(seat.key) : null;
    if (card) { const r = card.el.getBoundingClientRect(); x0 = r.left; x1 = r.right; y0 = r.top; y1 = r.bottom; }
    else if (seat && seat.kind === 'pod') {
      const r = this.root.getBoundingClientRect();
      x0 = r.left + (seat.x - 34) * S; x1 = x0 + 68 * S; y0 = r.top + (seat.y - 84) * S; y1 = r.top + (seat.y + 16) * S;
    } else return;
    const wr = wrap.getBoundingClientRect();
    const vl = wr.left + 10, vr = Math.min(wr.right, panel.offsetLeft) - 14, vt = wr.top + 6, vb = wr.top + wrap.clientHeight - 10;
    let dx = 0, dy = 0;
    if (x1 > vr) dx = x1 - vr;
    if (x0 - dx < vl) dx = x0 - vl;
    if (y1 > vb) dy = y1 - vb;
    if (y0 - dy < vt) dy = y0 - vt;
    dx = clamp(dx, -wrap.scrollLeft, wrap.scrollWidth - wrap.clientWidth - wrap.scrollLeft);
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) wrap.scrollBy({ left: dx, top: dy, behavior: 'smooth' });
  }

  tagHover() {
    for (const c of this.cards.values()) {
      if (c.data.kind !== 'break' || !c.pills) continue;
      for (const el of c.pills.querySelectorAll('.ntag')) el.classList.toggle('hov', el.dataset.who === this.hoverPerson);
      c.pills._html = null;
    }
  }

  setHover(key) {
    if (this.hoverKey === key) return;
    if (this.hoverKey && this.cards.get(this.hoverKey)) this.cards.get(this.hoverKey).el.classList.remove('hov');
    this.hoverKey = key;
    if (key && this.cards.get(key)) this.cards.get(key).el.classList.add('hov');
  }

  mouse(e, click) {
    if (e.target.closest && e.target.closest('.oob')) { if (click) this.outList(!this.outEl || this.outEl.hidden); return; }
    if (e.target.closest && e.target.closest('.oobl')) return;
    if (click) this.outList(false);
    const el = e.target.closest('section.room');
    if (!el) { this.setHover(null); this.hoverPerson = null; this.onHover(null, e); if (click) this.onPick(null); return; }
    const c = this.cards.get(el.dataset.key);
    if (!c) return;
    const d = c.data;
    let target = null, person = null;
    const r = c.cv.getBoundingClientRect();
    const ax = (e.clientX - r.left) / this.S, ay = (e.clientY - r.top) / this.S;
    if (d.kind === 'task') {
      target = d.team ? null : { id: d.w.id, w: d.w }; // a team room is everyone's: only a desk opens someone
      const s = c.layout.desks.find((s) => !s.decor && ax >= s.cellX && ax < s.cellX + s.cw && ay >= s.cellY - 4 && ay < s.cellY + ROWH);
      if (s && s.helper) target = { id: s.owner.id, w: s.owner, helper: s.helper };
      else if (s && s.kid) target = { id: s.kid.id, w: s.kid };
    } else if (d.kind === 'boss') target = d.me ? null : { id: 'boss:' + d.floor.id, boss: true };
    else if (d.kind === 'break') {
      const sp = c.layout.spots;
      for (let i = sp.length - 1; i >= 0 && !target; i--) if (!this.away.has(sp[i].id) && ax >= sp[i].x - 13 && ax < sp[i].x + 13 && ay >= sp[i].top + 2 && ay < sp[i].top + 58) { target = { id: sp[i].id, w: sp[i].w }; person = sp[i].id; }
    }
    this.setHover(target && d.kind !== 'break' ? el.dataset.key : null);
    if (person !== this.hoverPerson) { this.hoverPerson = person; this.poke(); this.tagHover(); }
    this.hoverTarget = target;
    if (click) this.onPick(target); else this.onHover(target, e);
  }

  // ----- people on the move -----
  clearWalkers() {
    for (const wk of this.walkers.values()) wk.el.remove();
    this.walkers.clear(); this.away.clear(); this.me = null;
  }

  // After new data: whoever changed seat walks there along the hallways; new hires come up in the elevator;
  // the ones who left take it down.
  migrate(old, moved) {
    const seats = this.seats;
    for (const wk of this.walkers.values()) {
      if (wk.kind === 'me') { if (moved) { wk.pts.length = 0; wk.i = 0; wk.wait = 0; this.settle(wk); } continue; }
      const ns = seats.get(wk.id);
      if (!ns) { if (wk.kind !== 'exit' || moved) { wk.kind = 'exit'; this.away.delete(wk.id); this.route(wk, null); } continue; }
      const d = wk.dest;
      if (moved || wk.kind === 'exit' || !d || d.x !== ns.x || d.y !== ns.y) { wk.kind = 'move'; this.away.add(wk.id); this.route(wk, ns); }
    }
    let k = 0;
    for (const [id, ns] of seats) {
      if (this.walkers.has(id)) continue;
      const os = old.get(id);
      if (!os) { const wk = this.spawn(id, null, ns); if (wk) wk.wait = 0.7 * k++; continue; }
      const far = Math.abs(os.x - ns.x) + Math.abs(os.y - ns.y) > 30;
      if (os.kind !== ns.kind) this.spawn(id, os, ns, true);
      else if (ns.kind === 'pod' ? os.lane !== ns.lane || Math.abs(os.x - ns.x) > 30 : !moved && os.key !== ns.key && far) this.spawn(id, os, ns, true);
    }
    for (const [id, os] of old) if (!seats.has(id) && !this.walkers.has(id)) this.spawn(id, os, null, true);
  }

  newWalker(id, look, kind) {
    const el = document.createElement('canvas');
    el.className = 'walker' + (kind === 'me' ? ' me' : ''); el.width = 40; el.height = 60;
    el.style.width = 40 * this.S + 'px'; el.style.height = 60 * this.S + 'px';
    return { id, look, el, ctx: el.getContext('2d'), pts: [], i: 0, x: 0, y: 0, dx: 0, dy: 1, dist: 0, wait: 0, wpose: 'stand', clip: 0, c0: 0, c1: 0, kind, dest: null, from: null, px: NaN, py: NaN, pc: '', pz: -1, _p: '', _f: -1, _fl: false, still: false, nextAt: 0, si: 0 };
  }

  // from: the seat they leave (null: they step out of the elevator). to: the seat they go to (null: they leave).
  spawn(id, from, to, viaSeat) {
    if (this.walkers.size >= MAX_WALKERS || (!from && !to) || !this.nav) return null;
    const wk = this.newWalker(id, lookOf(id), to ? 'move' : 'exit');
    if (from) { wk.x = from.x; wk.y = from.y; if (viaSeat) wk.from = from; } else { wk.x = this.elev.x; wk.y = this.elev.y; }
    this.route(wk, to);
    if (to) this.away.add(id);
    this.walkers.set(id, wk);
    this.layer.appendChild(wk.el);
    this.placeWalker(wk);
    this.force = true; // their seat empties in the same frame
    return wk;
  }

  // Appends the hallway walk from one point to another (A* on the floor's grid). Returns the last point.
  walk(pts, x0, y0, x1, y1) {
    PATH.length = 0;
    if (this.nav.path(x0, y0, x1, y1, PATH)) for (let i = 1; i < PATH.length - 1; i++) pts.push({ x: PATH[i][0], y: PATH[i][1], c: 0, c0: 0, c1: 0, wait: 0, pose: null });
    const p = { x: x1, y: y1, c: 0, c0: 0, c1: 0, wait: 0, pose: null };
    pts.push(p);
    return p;
  }

  // Lays out the path from where the walker is to a seat (or to the elevator).
  route(wk, to) {
    const pts = wk.pts;
    pts.length = 0; wk.i = 0; wk.dest = to;
    const add = (x, y, c = 0, s = null) => { pts.push({ x, y, c, c0: s ? s.c0 : 0, c1: s ? s.c1 : 0, wait: 0, pose: null }); };
    let x = wk.x, y = wk.y;
    const fs = wk.from; wk.from = null;
    if (fs) { if (fs.side) { add(fs.sx, y, fs.clip, fs); x = fs.sx; } add(x, fs.lane); y = fs.lane; }
    const tx = to ? (to.side ? to.sx : to.x) : this.elev.x, ty = to ? to.lane : this.elev.y;
    this.walk(pts, x, y, tx, ty);
    if (to) { if (to.side) { add(tx, to.y); add(to.x, to.y, to.clip, to); } else add(to.x, to.y); }
  }

  // Someone idle in the break room gets up for a coffee, a snack or a look in the fridge, and comes back.
  wander() {
    const rooms = [];
    for (const k of this.visible) { const cc = this.cards.get(k); if (cc && cc.data.kind === 'break' && cc.layout.spots.length && cc.layout.targets.length) rooms.push(cc); }
    const c = rooms[Math.floor(Math.random() * rooms.length)], BL = c && c.layout;
    if (!BL || !BL.spots.length || this.walkers.size >= MAX_WALKERS - 4) return;
    for (const wk of this.walkers.values()) if (wk.kind === 'wander') return;
    const sp = BL.spots[Math.floor(Math.random() * BL.spots.length)];
    if (sp.id === this.selected || sp.id === this.hoverPerson || this.away.has(sp.id) || sp.kind === 'pong' || sp.kind === 'arcade') return;
    const seat = this.seats.get(sp.id), tg = BL.targets[Math.floor(Math.random() * BL.targets.length)];
    if (!seat) return;
    const wk = this.spawn(sp.id, seat, seat, true);
    if (!wk) return;
    wk.kind = 'wander';
    const pts = wk.pts;
    pts.length = 0;
    const add = (x, y, c2 = 0) => pts.push({ x, y, c: c2, c0: seat.c0, c1: seat.c1, wait: 0, pose: null });
    let x = seat.x;
    if (seat.side) { add(seat.sx, seat.y, seat.clip); x = seat.sx; }
    add(x, seat.lane);
    const stop = this.walk(pts, x, seat.lane, c.data.x + tg.x, c.data.y + tg.lane);
    stop.wait = 2.6 + Math.random() * 2.4; stop.pose = 'back';
    this.walk(pts, c.data.x + tg.x, c.data.y + tg.lane, x, seat.lane);
    if (seat.side) { add(x, seat.y); add(seat.x, seat.y, seat.clip); } else add(seat.x, seat.y);
  }

  // One step along a walker's path. True when it has arrived.
  step(wk, dt, speed) {
    if (wk.wait > 0) { wk.wait -= dt; return false; }
    let move = speed * dt;
    while (move > 0 && wk.i < wk.pts.length) {
      const p = wk.pts[wk.i];
      const dx = p.x - wk.x, dy = p.y - wk.y, dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 0.01) { wk.dx = dx; wk.dy = dy; }
      wk.clip = p.c; wk.c0 = p.c0; wk.c1 = p.c1;
      if (dist <= move) {
        wk.x = p.x; wk.y = p.y; move -= dist; wk.dist += dist; wk.i++;
        if (p.wait) { wk.wait = p.wait; wk.wpose = p.pose || 'back'; break; }
      } else { wk.x += (dx / dist) * move; wk.y += (dy / dist) * move; wk.dist += move; move = 0; }
    }
    return wk.i >= wk.pts.length && wk.wait <= 0;
  }

  tick(dt) {
    if (this.t > this.wanderAt) { this.wanderAt = this.t + 9 + Math.random() * 14; this.wander(); }
    if (!this.walkers.size) return;
    for (const wk of this.walkers.values()) {
      if (wk.kind === 'me') { this.tickMe(wk, dt); continue; }
      if (this.step(wk, dt, SPEED)) { wk.el.remove(); this.walkers.delete(wk.id); this.away.delete(wk.id); this.force = true; continue; }
      this.placeWalker(wk);
    }
  }

  // ----- you, the Boss: walk with WASD or the arrows, E or Enter opens the desk in front of you -----
  ensureMe() {
    // Switched off: you don't walk the floor. Kept so it can come back as a setting.
    if (!SHOW_ME) { if (this.me) { this.me.el.remove(); this.walkers.delete('@me'); this.me = null; } return; }
    if (!this.nav || !this.home) return;
    let wk = this.me;
    const key = PREFS && PREFS.me ? JSON.stringify(PREFS.me) : '';
    if (!wk) {
      wk = this.me = this.newWalker('@me', meLook(PREFS), 'me');
      wk.lookKey = key;
      wk.x = this.mePos ? this.mePos.x : this.home.x; wk.y = this.mePos ? this.mePos.y : this.home.y; wk.still = true;
      this.walkers.set('@me', wk); this.layer.appendChild(wk.el);
    } else if (key !== wk.lookKey) { wk.lookKey = key; wk.look = meLook(PREFS); wk._p = ''; }
    this.settle(wk);
    this.placeWalker(wk);
  }
  // back onto the floor if the plan moved under their feet
  settle(wk) {
    if (this.nav.ok(wk.x, wk.y)) return;
    const n = this.nav.near(wk.x, wk.y);
    if (n < 0) { wk.x = this.home.x; wk.y = this.home.y; } else { wk.x = (n % this.nav.w) * 6 + 3; wk.y = ((n / this.nav.w) | 0) * 6 + 3; }
  }
  tickMe(wk, dt) {
    const k = this.keys, dx = (k.right ? 1 : 0) - (k.left ? 1 : 0), dy = (k.down ? 1 : 0) - (k.up ? 1 : 0);
    if (dx || dy) {
      wk.pts.length = 0; wk.i = 0; wk.wait = 0; wk.clip = 0; this.drivenAt = this.t;
      const sp = 84 * Math.min(dt, 0.12) * (dx && dy ? 0.71 : 1), nav = this.nav;
      let moved = false;
      if (dx && nav.ok(wk.x + dx * sp, wk.y)) { wk.x += dx * sp; moved = true; }
      if (dy && nav.ok(wk.x, wk.y + dy * sp)) { wk.y += dy * sp; moved = true; }
      // a doorway is narrow: slide toward its middle rather than stop at the frame
      if (!moved && dy && !dx) { for (const o of [6, -6, 12, -12, 18, -18]) if (nav.ok(wk.x + o, wk.y + dy * 6)) { wk.x += Math.sign(o) * sp; moved = true; break; } }
      if (!moved && dx && !dy) { for (const o of [6, -6, 12, -12]) if (nav.ok(wk.x + dx * 6, wk.y + o)) { wk.y += Math.sign(o) * sp; moved = true; break; } }
      wk.dx = dx; wk.dy = dx ? 0 : dy; wk.still = !moved;
      if (moved) wk.dist += sp;
      this.follow(wk);
    } else if (wk.i < wk.pts.length || wk.wait > 0) {
      wk.still = false;
      if (this.step(wk, dt, SPEED * 0.9)) { wk.still = true; wk.nextAt = this.t + 1.5 + Math.random() * 3; }
    } else {
      wk.still = true;
      if (!this.paused && this.t - this.drivenAt > 6 && this.t > wk.nextAt) this.stroll(wk);
    }
    this.mePos = { x: wk.x, y: wk.y };
    this.placeWalker(wk);
  }
  // On its own, the Boss does the rounds: the desks showing ? ! or X first, then anyone, then back to the office.
  stroll(wk) {
    const need = [], all = [];
    for (const s of this.seats.values()) if (s.kind === 'desk' && s.person) { all.push(s); if (s.state === 'question' || s.state === 'stuck' || s.state === 'review') need.push(s); }
    const list = need.length ? need : all;
    const turn = wk.si++;
    const s = list.length && (need.length ? turn % (need.length + 1) < need.length : turn % 3) ? list[turn % list.length] : null;
    wk.pts.length = 0; wk.i = 0;
    const stop = s ? this.walk(wk.pts, wk.x, wk.y, s.sx, s.lane) : this.walk(wk.pts, wk.x, wk.y, this.home.x, this.home.y);
    stop.wait = s ? 3.5 + Math.random() * 2 : 4 + Math.random() * 6; stop.pose = s ? 'back' : 'stand';
    wk.still = false;
  }
  // E or Enter: open whoever is nearest in front of the Boss.
  interact() {
    const wk = this.me;
    if (!wk) return false;
    let best = null, bd = 46 * 46;
    const tryOne = (s) => { const dx = s.x - wk.x, dy = (s.y - wk.y) * 0.8, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = s; } };
    for (const s of this.seats.values()) if (s.person) tryOne(s);
    if (this.pmSeat) tryOne(this.pmSeat);
    if (!best) return false;
    this.drivenAt = this.t;
    this.onPick({ id: best.id });
    return true;
  }
  // The camera: while you drive and the floor is bigger than the window, it keeps the Boss in the middle part.
  follow(wk) {
    const wrap = this.root.parentElement;
    if (!wrap || (wrap.scrollWidth <= wrap.clientWidth + 2 && wrap.scrollHeight <= wrap.clientHeight + 2)) return;
    const S = this.S, x = this.root.offsetLeft + wk.x * S, y = this.root.offsetTop + (wk.y - 30) * S;
    const tx = clamp(x - wrap.clientWidth / 2, 0, wrap.scrollWidth - wrap.clientWidth), ty = clamp(y - wrap.clientHeight / 2, 0, wrap.scrollHeight - wrap.clientHeight);
    if (Math.abs(tx - wrap.scrollLeft) > wrap.clientWidth * 0.18) wrap.scrollLeft += (tx - wrap.scrollLeft) * 0.1;
    if (Math.abs(ty - wrap.scrollTop) > wrap.clientHeight * 0.18) wrap.scrollTop += (ty - wrap.scrollTop) * 0.1;
  }
  bindKeys() {
    const MAP = { w: 'up', a: 'left', s: 'down', d: 'right', arrowup: 'up', arrowleft: 'left', arrowdown: 'down', arrowright: 'right' };
    const busy = (e) => {
      const el = document.activeElement, t = e.target;
      if (e.ctrlKey || e.metaKey || e.altKey) return true;
      if (t && t.closest && t.closest('input,textarea,select,[contenteditable],#panel,#settings,#avedit,#activity,#menu')) return true;
      if (el && el !== document.body && el.matches('input,textarea,select,[contenteditable]')) return true;
      for (const id of ['settings', 'avedit', 'lightbox', 'activity']) { const m = document.getElementById(id); if (m && !m.hidden) return true; }
      return false;
    };
    addEventListener('keydown', (e) => {
      const k = MAP[String(e.key).toLowerCase()];
      if (busy(e) || !this.me) return;
      if (k) { this.keys[k] = true; e.preventDefault(); this.poke(); }
      else if ((e.key === 'e' || e.key === 'E' || e.key === 'Enter') && !e.repeat && !(document.activeElement && document.activeElement.matches('button,a'))) { if (this.interact()) e.preventDefault(); }
    });
    addEventListener('keyup', (e) => { const k = MAP[String(e.key).toLowerCase()]; if (k) this.keys[k] = false; });
    addEventListener('blur', () => { for (const k in this.keys) this.keys[k] = false; });
  }

  // Moves a walker's canvas and repaints it when its pose changes. Styles are only touched on change.
  placeWalker(wk) {
    const S = this.S;
    const ix = Math.round(wk.x) - CX, iy = Math.round(wk.y) - 58;
    const cb = wk.clip && wk.x > wk.c0 && wk.x < wk.c1 ? Math.max(0, iy + 60 - wk.clip) : 0;
    const px = ix * S, py = iy * S;
    if (px !== wk.px || py !== wk.py) { wk.px = px; wk.py = py; wk.el.style.transform = `translate(${px}px,${py}px)`; }
    const pc = cb ? `inset(0 0 ${cb * S}px 0)` : '';
    if (pc !== wk.pc) { wk.pc = pc; wk.el.style.clipPath = pc; }
    const pz = Math.round(wk.y);
    if (pz !== wk.pz) { wk.pz = pz; wk.el.style.zIndex = pz; }
    const still = wk.wait > 0 || wk.still;
    let pose, frame = 0, flip = false;
    if (still) pose = wk.still && wk.wait <= 0 ? 'stand' : wk.wpose;
    else {
      frame = Math.floor(wk.dist / 5) & 3;
      if (Math.abs(wk.dx) >= Math.abs(wk.dy)) { pose = 'walkS'; flip = wk.dx < 0; } else pose = wk.dy > 0 ? 'walkF' : 'walkB';
    }
    if (pose === wk._p && frame === wk._f && flip === wk._fl) return;
    wk._p = pose; wk._f = frame; wk._fl = flip;
    const ctx = wk.ctx, sp = sprite(wk.look, pose, frame, 'normal');
    ctx.clearRect(0, 0, 40, 60);
    ctx.fillStyle = 'rgba(14,10,24,0.26)'; ctx.fillRect(11, 57, 18, 2); ctx.fillRect(9, 58, 22, 1);
    const side = pose === 'walkS';
    blit(ctx, sp.body, still || side ? 0 : frame === 1 ? 1 : frame === 3 ? -1 : 0, still ? 2 : (frame & 1) ? (side ? 1 : 0) : 2, flip);
  }

  // ----- drawing -----
  // all 2: every room in view. 1: the rooms where something animates (the still ones only once a second, for
  // their clock). 0: only the rooms with something fast in them.
  draw(now = performance.now(), all = 2) {
    if (now - this.skyAt > 1000) {
      if (all === 1) all = 2;
      this.skyAt = now;
      const d = new Date();
      this.hh = d.getHours(); this.mm = d.getMinutes(); this.ss = d.getSeconds();
      this.sky = skyFor(this.forceHour == null ? d : new Date(2026, 0, 1, this.forceHour, 0));
      this.night = this.sky.k === 'night';
    }
    let lively = false;
    for (const key of this.visible) {
      const c = this.cards.get(key);
      if (!c || !c.layout) continue;
      if (c.lively || all === 2 || (all === 1 && !c.still)) this.drawCard(c, this.sky);
      if (c.lively) lively = true;
    }
    this.lively = lively;
  }

  statics(c, sky) {
    const L = c.layout, d = c.data;
    const sig = `${L.W}x${L.H}|${sky.k}|${d.kind}|${d.focus ? 'F' : ''}|${d.what || ''}|${d.style || ''}${d.preset || ''}${d.pm ? 'pm' : ''}${d.mood || ''}${d.door}${d.doorL}|${d.kind === 'task' ? L.desks.map((s) => s.decor || s.id + s.flip + s.role + s.tier).join(',') : d.kind === 'break' ? L.pods.map((p) => p.kind).join(',') : ''}`;
    if (c.bgSig === sig) {
      // Same picture, new layout object (every data update makes one): carry over what drawing it worked out.
      const prev = c.statL;
      if (prev && prev !== L) {
        for (const k of ['scrL', 'scrR', 'tank', 'racks', 'marks']) L[k] = prev[k];
        if (L.desks && prev.desks) L.desks.forEach((s, i) => { if (!s.decor && prev.desks[i]) { s.screen = prev.desks[i].screen; s.mug = prev.desks[i].mug; } });
        c.statL = L;
      }
      return;
    }
    c.bgSig = sig; c.statL = L;
    const mk = () => { const cv = document.createElement('canvas'); cv.width = L.W; cv.height = L.H; return cv; };
    c.bg = mk(); c.fg = mk();
    const b = c.bg.getContext('2d'), f = c.fg.getContext('2d');
    L.marks = [];
    collect(L.marks);
    if (d.kind === 'task') {
      const WL = L.wall, DT = L.dtop;
      wallBand(b, L.W, 'task', WL);
      // the floor says who sits here: wood for an executive, carpet for seniors, bright carpet for juniors
      if (L.style === 'exec' || L.cozy) planks(b, 0, WL, L.W, L.H - WL, L.seed);
      else if (L.style === 'senior') carpet(b, 0, WL, L.W, L.H - WL, '#4a5068');
      else if (L.style === 'junior') { carpet(b, 0, WL, L.W, L.H - WL, '#4f6f8f'); for (let x = 10, i = 0; x < L.W - 30; x += 46, i++) rug(b, x, WL + DT + 14 + (i % 3) * 4, 26, 12, ['#e8574f', '#f2c94a', '#5cc06b', '#dc68ae'][i % 4]); }
      else bricks(b, 0, WL, L.W, L.H - WL, L.seed);
      if (L.style === 'exec') rug(b, 8, WL + DT + 6, L.W - 16, 26, '#8a3540');
      // (the last cell of a Focus room takes the pixels its width does not divide evenly)
      L.walls.forEach((k, i) => (L.low ? wallLow(b, i * L.cw, i === L.cols - 1 ? L.W - i * L.cw : L.cw, k, sky, L.seed + i * 13, L.da, L.db, L.back) : wallSet(b, i * L.cw, L.cw, k, sky, L.seed + i * 13)));
      for (const s of L.desks) {
        if (s.decor) { (L.low ? decorLow : decorCell)(b, f, s, L.seed); continue; }
        const dw = s.dw;
        R(b, s.x0 - 2, s.top + 22, dw + 4, 6, 'rgba(14,10,24,0.28)');
        chairBack(b, s.px, s.top + 2);
        deskFront(f, s.x0, s.top, dw);
        if (s.vip) { const nx = s.x0 + (dw >> 1) - 9; R(f, nx - 1, s.top + 4, 20, 7, INK); R(f, nx, s.top + 5, 18, 5, '#e8b93a'); R(f, nx, s.top + 5, 18, 1, '#ffe58a'); R(f, nx + 3, s.top + 7, 12, 1, '#7a5a12'); }
        keyboard(f, s.px, s.top);
        s.screen = monitorFrame(f, s.mx, s.top);
        // the tools of their trade (or, with no role, the usual mug or plant); long-serving people have a trophy
        const used = s.role && roleProps(f, s.role, s.flip ? s.x0 + dw - 10 : s.x0 + 2, s.flip ? s.x0 : s.x0 + dw - 8, s.top);
        s.mug = used ? null : deskItems(f, s.x0, s.top, dw, s.side, s.seed);
        if (s.tier) trophy(f, s.mx + 6, s.top - 27, s.tier);
      }
    } else if (d.kind === 'boss') { bossStatics(b, f, L, sky); if (d.pm) kanban(b, 6, 6); }
    else if (d.kind === 'break') breakStatics(b, f, L, sky, d.mood);
    else if (d.kind === 'lobby') (d.focus ? lobbyLow : lobbyStatics)(b, f, L, sky);
    else amenityStatics(b, f, L, d.what, sky);
    collect(null);
    // an empty shared room with no machine in it only has its clock to move
    c.still = d.kind !== 'task' && d.kind !== 'boss' && d.kind !== 'break' && d.what !== 'server' && !L.marks.some((m) => m.k === 'steam' || m.k === 'led');
    frame(f, L.W, L.H, d.door, d.doorL, d.mood === 'garden', d.focus ? F.WALL : 0);
  }

  drawCard(c, sky) {
    this.statics(c, sky);
    const ctx = c.ctx, L = c.layout, d = c.data, t = this.t, night = this.night;
    ctx.clearRect(0, 0, L.W, L.H);
    ctx.drawImage(c.bg, 0, 0);
    const marks = L.marks;
    if (marks) for (let i = 0; i < marks.length; i++) { const m = marks[i]; if (m.k === 'clock') clockHands(ctx, m.x, m.y, this.hh, this.mm, this.ss); }
    if (d.kind === 'task') {
      const desks = L.desks;
      for (let i = 0; i < desks.length; i++) {
        const s = desks[i];
        if (s.decor) continue;
        s.gone = this.away.has(s.id);
        if (s.gone) continue;
        const a = deskAct(s.act, s.state, s.look, t + s.seed % 100, !!s.helper);
        s.sp = spOf(s, s.look, a.pose, a.frame, a.expr);
        blit(ctx, s.sp.body, s.px - CX, s.py - DESK, s.flip);
      }
      ctx.drawImage(c.fg, 0, 0);
      for (let i = 0; i < desks.length; i++) {
        const s = desks[i];
        if (s.decor) continue;
        if (s.gone) { screen(ctx, s.screen, 'off', t, s.seed); continue; }
        blit(ctx, s.sp.front, s.px - CX, s.py - DESK, s.flip);
        screen(ctx, s.screen, s.act.screen, t, s.seed);
      }
      this.extras(ctx, L, t);
      if (sky.tint) { ctx.fillStyle = `rgba(14,10,40,${sky.tint})`; ctx.fillRect(0, 0, L.W, L.H); }
      if (night) {
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < desks.length; i++) { const s = desks[i]; if (!s.decor && !s.gone) glow(ctx, s.screen, s.act.screen, true); }
        ctx.globalCompositeOperation = 'source-over';
      }
      for (let i = 0; i < desks.length; i++) {
        const s = desks[i];
        if (s.decor || s.gone) continue;
        const a = s.act;
        if (a.zzz) zzz(ctx, s.px + (s.flip ? -14 : 10), s.top - 22, t);
        if (s.state === 'working' && s.mug) steam(ctx, s.mug.x, s.mug.y, t + s.seed);
        if (a.bubble) drawBubble(ctx, a.bubble, s.px + (s.flip ? -4 : 4), s.top - DESK + (a.pose === 'sleep' ? 12 : a.pose === 'slump' ? 4 : 2), t, this.selected === (s.kid || s.owner).id);
      }
      return;
    }
    let bubble = false;
    if (d.kind === 'boss') bubble = this.drawBoss(ctx, c, L, d, t);
    else if (d.kind === 'break') { this.fastCard = false; this.drawBreak(ctx, c, L, t); }
    else { ctx.drawImage(c.fg, 0, 0); if (d.what === 'server') serverLights(ctx, L, t); }
    this.extras(ctx, L, t);
    if (sky.tint) { ctx.fillStyle = `rgba(14,10,40,${sky.tint})`; ctx.fillRect(0, 0, L.W, L.H); }
    if (d.kind === 'boss') {
      if (night) { ctx.globalCompositeOperation = 'lighter'; glow(ctx, L.scrL, 'chart', true); glow(ctx, L.scrR, L.act.screen, true); ctx.globalCompositeOperation = 'source-over'; }
      if (bubble) drawBubble(ctx, 'question', L.cx + 4, L.top - DESK + 2, t, this.selected === 'boss:' + d.floor.id);
    } else if (d.kind === 'break') { this.breakOver(ctx, L, t); c.lively = this.fastCard; }
  }

  // Steam off the coffee machines and their little lights.
  extras(ctx, L, t) {
    const marks = L.marks;
    if (!marks) return;
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      if (m.k === 'steam') puff(ctx, m.x, m.y, t + i);
      else if (m.k === 'led') R(ctx, m.x, m.y, 2, 2, (t * 0.8 + i) % 1 < 0.5 ? '#ff7a70' : '#7a2a26');
    }
  }

  drawBoss(ctx, c, L, d, t) {
    if (d.me) { // your own office: the chair is empty while you walk the floor
      ctx.drawImage(c.fg, 0, 0); L.act.screen = 'off';
      screen(ctx, L.scrL, 'chart', t, 3); screen(ctx, L.scrR, 'saver', t, 5);
      if (L.tank) fish(ctx, L.tank, t);
      return false;
    }
    const f = d.floor, n = f.counts || {};
    const waiting = (n.question || 0) + (n.stuck || 0) + (n.review || 0);
    const pose = n.working ? 'type' : waiting ? 'think' : 'sip';
    const frame = pose === 'type' ? 1 + (Math.floor(t * 6) % 2) : pose === 'sip' ? ((t * 0.3) % 1 < 0.25 ? 1 : 0) : 0;
    const blink = (t * 0.25) % 1 < 0.04;
    const sp = spOf(L, L.look, pose, frame, blink ? 'blink' : pose === 'think' ? 'frown' : 'normal');
    blit(ctx, sp.body, L.cx - CX, L.top - DESK, false);
    ctx.drawImage(c.fg, 0, 0);
    blit(ctx, sp.front, L.cx - CX, L.top - DESK, false);
    L.act.screen = n.working ? 'code' : waiting ? 'q' : 'ok';
    screen(ctx, L.scrL, 'chart', t, 3); screen(ctx, L.scrR, L.act.screen, t, 5);
    if (L.tank) fish(ctx, L.tank, t);
    if (pose === 'sip' && frame === 0) steam(ctx, L.cx + 4, L.top - 12, t);
    return !!(n.question || n.stuck);
  }

  drawBreak(ctx, c, L, t) {
    const spots = L.spots, pods = L.pods;
    for (let i = 0; i < pods.length; i++) if (pods[i].kind === 'arcade') arcadeScreen(ctx, pods[i].cx - 33, pods[i].y + 17, t, pods[i].who.length > 0 && !this.away.has(pods[i].who[0].w.id));
    for (let i = 0; i < spots.length; i++) {
      const sp = spots[i], look = sp.look, ph = look.phase;
      sp.gone = this.away.has(sp.id);
      if (sp.gone) continue;
      const blink = (t * 0.27 + ph) % 1 < 0.04;
      let pose, fr = 0, expr = 'happy';
      if (sp.kind === 'couch' || sp.kind === 'beanbag' || sp.kind === 'table') {
        const ch = look.chill;
        pose = (sp.kind === 'table' ? TABLE_POSE : COUCH_POSE)[ch] || (sp.kind === 'table' ? 'sip' : 'couch');
        fr = ch === 'sip' ? ((t * 0.3 + ph) % 1 < 0.25 ? 1 : 0) : Math.floor(t * 1.5 + ph) % 2;
        expr = ch === 'chat' ? (fr ? 'open' : 'normal') : ch === 'read' || ch === 'phone' ? 'down' : 'happy';
      } else if (sp.kind === 'cooler') { fr = Math.floor(t * 1.2 + ph) % 2; pose = sp.j ? 'standChat' : 'standMug'; expr = sp.j && fr ? 'open' : 'happy'; }
      else if (sp.kind === 'pong') {
        const k = (t * 0.9) % 2, dir = k < 1 ? 1 : -1, u = k < 1 ? k : k - 1;
        pose = 'paddle'; fr = (sp.j === 0 ? (dir < 0 && u > 0.85) || (dir > 0 && u < 0.1) : (dir > 0 && u > 0.85) || (dir < 0 && u < 0.1)) ? 1 : 0;
      } else { pose = 'arcade'; fr = Math.floor(t * 3 + ph) % 2; expr = 'normal'; }
      if (blink && expr !== 'happy') expr = 'blink';
      const img = spOf(sp, look, pose, fr, expr), a = sp.dim ? 0.3 : 1;
      if (sp.kind === 'table') {
        // seated at a table: the body down to the table top, then shins and shoes to the floor
        blit(ctx, img.body, sp.x - CX, sp.top, sp.flip, a, 47);
        const P = look.pal, y0 = sp.top + 47, x = sp.x;
        if (a < 1) ctx.globalAlpha = a;
        for (let k = 0; k < 2; k++) {
          const lx = x - 7 + k * 8;
          R(ctx, lx - 1, y0, 7, 17, INK); R(ctx, lx, y0, 5, 16, P.p[1]); R(ctx, lx + 4, y0, 1, 16, P.p[2]); R(ctx, lx, y0, 5, 3, P.p[3]);
          R(ctx, lx - 1, y0 + 16, 8, 5, INK); R(ctx, lx, y0 + 17, 6, 3, P.k[1]); R(ctx, lx, y0 + 17, 3, 1, P.k[0]); R(ctx, lx, y0 + 19, 6, 1, P.k[3]);
        }
        if (a < 1) ctx.globalAlpha = 1;
      } else blit(ctx, img.body, sp.x - CX, sp.top, sp.flip, a);
    }
    ctx.drawImage(c.fg, 0, 0);
    for (let i = 0; i < spots.length; i++) { const sp = spots[i]; if (sp.kind === 'table' && !sp.gone) blit(ctx, sp._s.front, sp.x - CX, sp.top, sp.flip, sp.dim ? 0.3 : 1); }
  }

  // Over the night tint: the ping-pong ball and the arrows over picked people.
  breakOver(ctx, L, t) {
    const pods = L.pods, spots = L.spots;
    for (let i = 0; i < pods.length; i++) {
      const p = pods[i];
      if (p.kind !== 'pong' || p.who.length < 2 || this.away.has(p.who[0].w.id) || this.away.has(p.who[1].w.id)) continue;
      this.fastCard = true;
      const k = (t * 0.9) % 2, dir = k < 1 ? 1 : -1, u = k < 1 ? k : k - 1, base = p.y + 86;
      const bx = Math.round(dir > 0 ? p.cx - 30 + u * 60 : p.cx + 30 - u * 60), by = Math.round(base - 34 - Math.sin(u * Math.PI) * 14);
      R(ctx, bx - 1, by, 4, 2, INK); R(ctx, bx, by - 1, 2, 4, INK); R(ctx, bx, by, 2, 2, '#ffffff');
    }
    if (!this.selected && !this.hoverPerson) return;
    for (let i = 0; i < spots.length; i++) {
      const sp = spots[i];
      if (sp.gone) continue;
      if (sp.id === this.selected) arrow(ctx, sp.x, sp.top - 7 + Math.round(Math.sin(t * 4) * 1.2), '#ffffff');
      else if (sp.id === this.hoverPerson) arrow(ctx, sp.x, sp.top - 6, '#b6b0f0');
    }
  }
}

// The project manager's board: three columns of cards.
function kanban(b, x, y) {
  R(b, x - 1, y - 1, 46, 30, INK); R(b, x, y, 44, 28, '#f4f1e8'); R(b, x, y, 44, 4, '#5d6178');
  R(b, x + 14, y + 4, 1, 24, '#cfcabb'); R(b, x + 29, y + 4, 1, 24, '#cfcabb');
  const cards = [[2, 6, '#ffd86b'], [2, 12, '#ff9fb0'], [2, 18, '#ffd86b'], [17, 6, '#8fe3c9'], [17, 12, '#86c1ea'], [32, 6, '#74dc96'], [32, 12, '#74dc96'], [32, 18, '#74dc96'], [32, 23, '#74dc96']];
  for (const [cx, cy, col] of cards) { R(b, x + cx, y + cy, 10, 4, col); R(b, x + cx + 1, y + cy + 1, 6, 1, 'rgba(0,0,0,.25)'); }
}

// ---------- spare cells in a task room ----------
function decorCell(b, f, s, seed) {
  const x = s.cellX, m = x + (s.cw >> 1), base = s.cellY + 84;
  switch (s.decor) {
    case 'lounge':
      rug(b, m - 34, base - 12, 68, 18, '#a8563e');
      lamp(b, m - 38, base - 2);
      couch(b, f, m - 20, base, 46, '#3f8f86');
      box(b, m - 8, base - 25, 10, 8, '#e0a04a'); R(b, m - 6, base - 23, 6, 4, '#f2c26a');
      plant(f, m + 26, base + 4, 1);
      break;
    case 'plants': plant(f, m - 32, base, 0); plant(f, m - 9, base + 4, 2); plant(f, m + 12, base, 0); rug(b, m - 30, base - 2, 60, 8, '#4f6a5a'); break;
    case 'shelf': bookcase(f, m - 32, base, seed, 30, 5); plant(f, m + 6, base + 2, 0); bin(f, m + 26, base + 2); break;
    case 'printer': printer(f, m - 30, base); bin(f, m + 8, base + 2); plant(f, m + 22, base + 2, 2); break;
    case 'files': filing(f, m - 32, base); filing(f, m - 10, base, '#8a8f6a'); plant(f, m + 16, base + 2, 0); R(f, m - 30, base - 37, 12, 6, INK); R(f, m - 29, base - 36, 10, 5, '#c9a47a'); break;
    default: rug(b, m - 32, base - 10, 64, 16, '#5a4b90'); beanbag(b, f, m - 14, base, '#e07a5f'); beanbag(b, f, m + 16, base + 2, '#f2c94a'); plant(b, m - 40, base - 12, 1);
  }
}

// ---------- shared rooms that fill a row ----------
function amenityStatics(b, f, L, what, sky) {
  const W = L.W, H = L.H, m = W >> 1, base = WALL + 3, fl = WALL + 84;
  wallBand(b, W, what);
  const lower = L.rows > 1 ? WALL + ROWH + 84 : 0;
  switch (what) {
    case 'meeting': {
      carpet(b, 0, WALL, W, H - WALL, '#3f4a5e');
      whiteboard(b, 10, 8, L.seed); windowPane(b, W - 74, 8, 60, 23, sky, L.seed); if (W > 200) { clock(b, m - 6, 10); picture(b, m + 14, 12, L.seed); }
      const tw = Math.min(W - 44, 120), tx = m - (tw >> 1), top = WALL + 54;
      for (let x = tx + 14; x < tx + tw - 10; x += 30) chairBack(b, x, top + 2);
      R(f, tx + 2, top + 22, tw - 4, 3, 'rgba(10,6,20,0.3)');
      box(f, tx, top, tw, 7, '#8a5634', '#b07a4e', '#6a3f26'); box(f, tx + 8, top + 8, 6, 14, '#5e3a24'); box(f, tx + tw - 14, top + 8, 6, 14, '#5e3a24');
      for (let x = tx + 8; x < tx + tw - 16; x += 30) { R(f, x, top - 1, 12, 3, INK); R(f, x + 1, top - 1, 10, 2, '#f4f1e8'); R(f, x + 2, top, 6, 1, '#b5b0a0'); }
      spr(f, m - 4, top - 9, 9, 10, (c) => { R(c, 0, 0, 9, 7, '#3a3d50'); R(c, 1, 1, 7, 5, '#7fe0c4'); R(c, 3, 7, 3, 3, '#565a6e'); });
      plant(f, 8, fl + 2, 0); plant(f, W - 24, fl + 2, 2);
      break;
    }
    case 'lounge': {
      planks(b, 0, WALL, W, H - WALL, L.seed);
      windowPane(b, 12, 8, 60, 23, sky, L.seed); picture(b, 84, 10, L.seed); if (W > 200) wallShelf(b, W - 46, 3, L.seed); else poster(b, W - 30, 7, L.seed);
      rug(b, m - 52, fl - 14, 104, 20, '#3f6f8a');
      lamp(b, m - 60, fl - 2);
      couch(b, f, m - 36, fl, 60, '#c8843a');
      box(f, m + 34, fl - 8, 24, 5, '#6a3f26', '#8f5a38'); R(f, m + 37, fl - 2, 2, 5, INK); R(f, m + 53, fl - 2, 2, 5, INK); R(f, m + 40, fl - 11, 8, 3, INK); R(f, m + 41, fl - 11, 6, 2, '#e8574f');
      plant(f, W - 24, fl + 2, 0);
      break;
    }
    case 'copy': {
      tiles(b, 0, WALL, W, H - WALL, '#555a6e', '#4e5266');
      corkboard(b, m - 36, 9, L.seed); clock(b, m + 12, 10);
      printer(f, m - 36, fl); filing(f, m + 4, fl); bin(f, m + 27, fl + 2);
      R(b, m - 30, fl - 60, 22, 12, INK); R(b, m - 29, fl - 59, 20, 10, '#c9a47a'); R(b, m - 27, fl - 57, 16, 1, '#8a6a4a');
      break;
    }
    case 'server': {
      tiles(b, 0, WALL, W, H - WALL, '#33364a', '#2c2f41');
      poster(b, m - 10, 8, 1);
      L.racks = [];
      for (const rx of [m - 36, m - 11, m + 14]) {
        box(f, rx, fl - 56, 22, 56, '#2a2c3a', '#454a62', '#1c1d28');
        for (let y = fl - 53; y < fl - 6; y += 7) { R(f, rx + 2, y, 18, 5, '#3a3d50'); R(f, rx + 2, y + 4, 18, 1, '#23242e'); R(f, rx + 10, y + 2, 8, 1, '#565a6e'); }
        L.racks.push(rx);
      }
      for (let x = 6; x < W - 6; x += 10) R(b, x, WALL + 4, 6, 1, '#454a62');
      break;
    }
    case 'library': {
      planks(b, 0, WALL, W, H - WALL, L.seed);
      bookcase(b, m - 38, base + 4, L.seed, 24, 4); bookcase(b, m - 12, base + 4, L.seed + 1, 24, 4); bookcase(b, m + 14, base + 4, L.seed + 2, 24, 4);
      rug(b, m - 30, fl - 12, 60, 16, '#7a2e36');
      lamp(b, m - 38, fl - 2); beanbag(b, f, m, fl, '#3fb9a8'); plant(f, m + 22, fl + 2, 1);
      break;
    }
    default: {
      tiles(b, 0, WALL, W, H - WALL, '#586a60', '#506158');
      wallShelf(b, m - 36, 3, L.seed); picture(b, m + 6, 10, L.seed);
      cooler(f, m - 34, fl); plant(f, m - 14, fl + 2, 0); plant(f, m + 8, fl + 2, 2);
      box(f, m + 22, fl - 12, 14, 12, '#c9a47a', '#e0c09a', '#a08058'); R(f, m + 22, fl - 7, 14, 1, '#8a6a4a'); box(f, m + 24, fl - 23, 11, 10, '#c9a47a', '#e0c09a', '#a08058');
    }
  }
  if (lower) { rug(b, m - Math.min(60, m - 12), lower - 30, Math.min(120, W - 24), 26, '#5a4b90'); plant(f, 8, lower + 2, 0); plant(f, W - 24, lower + 2, 0); if (W > 150) { beanbag(b, f, m - 20, lower - 6, '#e07a5f'); beanbag(b, f, m + 20, lower - 4, '#3fb9a8'); } else beanbag(b, f, m, lower - 6, '#e07a5f'); }
}
function serverLights(ctx, L, t) {
  const fl = WALL + 84;
  for (const rx of L.racks || []) for (let i = 0, y = fl - 53; y < fl - 6; y += 7, i++) {
    const on = Math.sin(t * (2 + ((rx + i) % 5)) + rx + i * 2.1) > 0;
    R(ctx, rx + 3, y + 2, 2, 1, on ? '#74dc96' : '#1f5a36'); R(ctx, rx + 6, y + 2, 2, 1, (rx + i) % 4 === 0 ? (on ? '#ffd34d' : '#6a5a2a') : '#5ec2ff');
  }
}

// ---------- the boss's office ----------
function bossStatics(b, f, L, sky) {
  const W = L.W, cx = L.cx, top = L.top, fl = WALL + 86;
  // below a corridor the door is in this wall, at the left: the shelves and the couch make way for it
  const back = L.door === 'top';
  wallBand(b, W, 'boss');
  planks(b, 0, WALL, W, L.H - WALL, L.seed);
  if (back) { picture(b, cx - 30, 12, L.seed + 4); picture(b, cx + 12, 12, L.seed + 5); clock(b, cx - 6, 12); }
  else windowPane(b, cx - 36, 8, 72, 23, sky, L.seed, true);
  if (L.wide) {
    if (!back) { bookcase(b, 8, WALL + 3, L.seed, 24, 4); bookcase(b, 34, WALL + 3, L.seed + 1, 24, 4); }
    else if (cx - 36 - (L.doorL + 24) >= 26) bookcase(b, L.doorL + 24, WALL + 3, L.seed, 24, 4);
    picture(b, W - 70, 8, L.seed); picture(b, W - 70, 25, L.seed + 2); whiteboard(b, W - 46, 8, L.seed);
  } else { if (!back) picture(b, 10, 10, L.seed); clock(b, W - 24, 10); }
  rug(b, cx - Math.min(cx - 8, 80), top + 12, Math.min(W - 16, 160), 22, '#8a3540');
  if (L.wide) {
    if (back) plant(f, 6, fl + 2, 2); else couch(b, f, 14, fl, 40, '#c98a3a');
    // fish tank on a stand
    const tx = W - 54, ty = fl - 46;
    box(f, tx, ty + 22, 44, 24, '#6a3f26', '#8f5a38', '#4e2c1a'); R(f, tx + 3, ty + 25, 18, 18, '#7a4a2c'); R(f, tx + 23, ty + 25, 18, 18, '#7a4a2c'); R(f, tx + 17, ty + 32, 2, 4, '#e6c46a'); R(f, tx + 25, ty + 32, 2, 4, '#e6c46a');
    box(f, tx + 1, ty, 42, 21, '#4fa6d8', '#9fd8f5', '#3a86b8'); R(f, tx + 1, ty + 17, 42, 4, '#d9c08a'); R(f, tx + 1, ty + 17, 42, 1, '#efe0b0');
    for (const [px, h] of [[6, 7], [9, 5], [33, 8], [36, 5]]) { R(f, tx + px, ty + 17 - h, 1, h, '#3f9a5a'); R(f, tx + px + 1, ty + 19 - h, 1, h - 2, '#5cc07a'); }
    R(f, tx + 18, ty + 13, 6, 4, '#8a8f9a'); R(f, tx + 3, ty + 2, 3, 12, 'rgba(255,255,255,0.25)');
    L.tank = { x: tx + 2, y: ty + 3, w: 40, h: 13 };
    plant(f, W - 78, fl + 2, 0);
  } else { if (!back) plant(f, 6, fl + 2, 0); plant(f, W - 24, fl + 2, 0); }
  // the desk (a little shorter in a small office whose door is in the back wall, so the way in stays clear)
  const dw = back && !L.wide ? 88 : Math.min(104, W - 40), x0 = cx - (dw >> 1), mo = dw < 100 ? 31 : 35;
  chairBack(b, cx, top + 2, true);
  deskFront(f, x0, top, dw, WALNUT);
  box(f, cx - 13, top + 13, 26, 8, '#5e3a24', '#7a4a2c', '#3e2416'); drawIcon(f, 'check', cx - 3, top + 13, '#e6c46a');
  keyboard(f, cx, top);
  L.scrL = monitorFrame(f, cx - mo, top, 28); L.scrR = monitorFrame(f, cx + mo, top, 28);
  // lamp, nameplate
  spr(f, x0 + 1, top - 20, 12, 20, (c) => { R(c, 1, 0, 10, 2, '#4fae6a'); R(c, 0, 2, 12, 3, '#3f9a5a'); R(c, 9, 2, 3, 3, '#2f7d48'); R(c, 5, 5, 2, 12, '#e6c46a'); R(c, 2, 17, 8, 3, '#e6c46a'); R(c, 2, 19, 8, 1, '#b8943a'); });
  box(f, x0 + dw - 22, top - 4, 18, 5, '#e6c46a', '#fff0a6', '#b8943a'); R(f, x0 + dw - 19, top - 2, 12, 1, '#8a6a2a');
  if (L.rows > 1) {
    const lo = WALL + ROWH + 84;
    rug(b, cx - Math.min(cx - 12, 70), lo - 34, Math.min(W - 24, 140), 34, '#8a3540');
    couch(b, f, cx - 30, lo - 6, 60, '#c98a3a');
    plant(f, 8, lo + 4, 0); plant(f, W - 26, lo + 4, 0);
  }
}
function fish(ctx, tank, t) {
  for (let i = 0; i < 3; i++) {
    const k = (t * (0.07 + i * 0.03) + i * 0.37) % 2, right = k < 1, u = right ? k : 2 - k;
    const x = Math.round(tank.x + 2 + u * (tank.w - 8)), y = Math.round(tank.y + 2 + i * 4 + Math.sin(t * 1.3 + i * 2) * 1.2);
    const c = ['#ff8f3f', '#ffd34d', '#ff7ab8'][i];
    R(ctx, x, y, 4, 2, c); R(ctx, right ? x - 1 : x + 4, y - 1, 1, 4, c); R(ctx, right ? x + 3 : x, y, 1, 1, INK);
  }
  for (let i = 0; i < 3; i++) { const k = (t * 0.5 + i * 0.33) % 1; ctx.globalAlpha = 0.6 * (1 - k); R(ctx, tank.x + 22 + (i % 2), Math.round(tank.y + tank.h - 2 - k * (tank.h - 2)), 1, 1, '#e6f7ff'); }
  ctx.globalAlpha = 1;
}

// ---------- the break room ----------
function breakStatics(b, f, L, sky, mood) {
  const W = L.W;
  if (!KITCHEN(mood)) { moodWall(b, f, L, sky, mood); podStatics(b, f, L, mood); return; }
  wallBand(b, W, 'cafe');
  tiles(b, 0, WALL, W, L.H - WALL);
  // the kitchen along the left of the wall: cupboards, worktop, coffee machine, microwave, fridge
  const kx = 8, kw = 78, base = WALL + 3;
  box(b, kx, 5, kw, 11, '#cdbb98', '#e6d8b8', '#a8966f'); for (let x = kx + 19; x < kx + kw - 4; x += 20) { R(b, x, 6, 1, 9, '#a8966f'); R(b, x - 4, 10, 2, 2, '#8a7a55'); }
  box(b, kx, base - 17, kw, 17, '#8fb8b0', '#b5d8d0', '#6f968e'); R(b, kx - 1, base - 19, kw + 2, 3, INK); R(b, kx, base - 19, kw, 2, '#f4f1e8');
  for (let x = kx + 19; x < kx + kw - 4; x += 20) { R(b, x, base - 15, 1, 14, '#6f968e'); R(b, x - 5, base - 11, 3, 1, '#4f766e'); }
  spr(b, kx + 4, base - 33, 13, 14, (c) => { R(c, 0, 0, 13, 14, '#3a3d50'); R(c, 0, 0, 13, 2, '#565a6e'); R(c, 2, 3, 6, 3, '#7fe0c4'); R(c, 10, 3, 2, 2, '#e0564d'); R(c, 3, 8, 7, 6, '#23242e'); R(c, 4, 10, 5, 4, '#f4f1e8'); });
  L.marks.push({ k: 'steam', x: kx + 10, y: base - 25 }, { k: 'led', x: kx + 14, y: base - 30 });
  spr(b, kx + 22, base - 30, 19, 11, (c) => { R(c, 0, 0, 19, 11, '#e9e8f0'); R(c, 0, 0, 19, 1, '#ffffff'); R(c, 2, 2, 11, 7, '#3a3d50'); R(c, 3, 3, 4, 2, '#565a6e'); R(c, 15, 2, 2, 2, '#5cc06b'); R(c, 15, 6, 2, 3, '#9da2b5'); });
  spr(b, kx + 48, base - 25, 14, 6, (c) => { R(c, 1, 3, 12, 3, '#c9a47a'); R(c, 0, 2, 14, 1, '#e0c09a'); R(c, 2, 0, 4, 3, '#e0564d'); R(c, 6, 1, 3, 2, '#f2c94a'); R(c, 9, 0, 3, 3, '#5cc06b'); });
  const fx = kx + kw + 6;
  box(b, fx, 6, 26, base - 6, '#e9e8f0', '#ffffff', '#c8c7d4'); R(b, fx, 20, 26, 1, '#b3b8c9'); R(b, fx + 21, 10, 2, 7, '#9da2b5'); R(b, fx + 21, 24, 2, 10, '#9da2b5'); R(b, fx + 4, 9, 6, 5, '#ffd86b'); R(b, fx + 5, 26, 5, 4, '#ff9fb0');
  // along the rest of the wall: windows, the menu, a neon sign, pictures
  let x = fx + 40, i = 0;
  // a door in this wall (the room is below a corridor) keeps its stretch of wall bare
  const d0 = L.door === 'top' ? L.doorL - (DOOR >> 1) - 10 : 1e9, d1 = L.door === 'top' ? L.doorL + (DOOR >> 1) + 10 : 1e9;
  while (x < W - 40) {
    if (x + 72 > d0 && x < d1) {
      // the next thing would reach the door: a smaller one fits before it, or skip past
      if (d0 - x >= 26) { picture(b, x, 12, i); i++; }
      x = d1; continue;
    }
    const left = W - 8 - x, v = [0, 1, 2, 3, 0, 4, 3, 5][i % 8];
    if (v === 0 && left >= 64 && L.door !== 'top') { windowPane(b, x, 8, 60, 23, sky, 11 + i); x += 72; }
    else if (v === 4 && left >= 26) { poster(b, x, 7, i); x += 30; }
    else if (v === 5 && left >= 20) { clock(b, x, 12); x += 24; }
    else if (v === 1 && left >= 44) { box(b, x, 7, 40, 26, '#2f3b35', '#445249', '#222b27'); drawText(b, 'MENU', x + 8, 10, '#f4f1e8'); for (let j = 0; j < 3; j++) { R(b, x + 5, 20 + j * 4, 18 + ((j * 5) % 7), 1, '#cfe0d6'); R(b, x + 31, 20 + j * 4, 4, 1, '#ffd86b'); } x += 50; }
    else if (v === 2 && left >= 36) { x += neon(b, x, 13, 'CAFE') + 12; }
    else if (left >= 22) { picture(b, x, 12, i); x += 28; }
    else break;
    i++;
  }
  podStatics(b, f, L, mood);
}
function podStatics(b, f, L, mood) {
  const garden = mood === 'garden';
  for (const p of L.pods) {
    const cx = p.cx, base2 = p.y + 86;
    R(b, cx - 30, base2 - 1, 60, 4, 'rgba(60,50,70,0.14)');
    switch (p.kind) {
      case 'couch': if (garden) bench(b, f, cx - 34, base2); else { rug(b, cx - 38, base2 - 8, 76, 14, mood === 'library' ? '#8fa8d0' : '#d8a0a8'); couch(b, f, cx - 34, base2, 68, mood === 'library' ? '#4f7fb8' : mood === 'lounge' ? '#e0903f' : '#d0647a'); } break;
      case 'beanbag': beanbag(b, f, cx - 19, base2, '#7b68dd'); beanbag(b, f, cx + 19, base2, '#3fb9a8'); break;
      case 'table': {
        const top = p.y + 58;
        for (const x2 of [cx - 17, cx + 17]) {
          chairBack(b, x2, top + 2, false);
        }
        R(f, cx - 34, top - 1, 68, 8, INK); R(f, cx - 33, top, 66, 6, '#f4f1e8'); R(f, cx - 33, top, 66, 1, '#ffffff'); R(f, cx - 33, top + 5, 66, 1, '#c8c7d4');
        R(f, cx - 4, top + 7, 8, 17, INK); R(f, cx - 3, top + 7, 6, 16, '#6c7186'); R(f, cx - 3, top + 7, 2, 16, '#8a8fa6'); R(f, cx - 12, top + 23, 24, 5, INK); R(f, cx - 11, top + 24, 22, 3, '#555a6e'); R(f, cx - 11, top + 24, 22, 1, '#6c7186');
        spr(f, cx - 3, top - 8, 7, 9, (c) => { R(c, 2, 0, 3, 4, '#e0564d'); R(c, 0, 2, 7, 3, '#ff8fb0'); R(c, 3, 2, 1, 1, '#ffd34d'); R(c, 1, 5, 5, 4, '#9fd8f5'); });
        break;
      }
      case 'cooler': cooler(b, cx + 24, base2 - 4); break;
      case 'pong': {
        const ty = base2 - 28;
        R(f, cx - 37, ty - 1, 74, 8, INK); R(f, cx - 36, ty, 72, 6, '#2f8a5a'); R(f, cx - 36, ty, 72, 1, '#5cc07a'); R(f, cx - 36, ty + 5, 72, 1, '#1f6a42'); R(f, cx - 36, ty + 2, 72, 1, '#e9f5ee'); R(f, cx, ty, 1, 6, '#e9f5ee');
        R(f, cx - 1, ty - 6, 3, 6, INK); R(f, cx, ty - 5, 1, 5, '#ffffff');
        for (const x2 of [cx - 32, cx + 28]) { R(f, x2, ty + 7, 4, 20, INK); R(f, x2 + 1, ty + 7, 2, 19, '#555a6e'); }
        break;
      }
      case 'arcade': {
        // A tall cabinet: the screen sits above the player's head, so the game shows while they play.
        const ax = cx - 36, ay = base2 - 80;
        box(b, ax, ay, 30, 80, '#7b68dd', '#a99bff', '#5a4bb0');
        R(b, ax + 1, ay + 1, 28, 8, '#f2c94a'); R(b, ax + 1, ay + 8, 28, 1, '#d9a21f'); drawText(b, 'PLAY', ax + 4, ay + 1, '#7a3a1a');
        R(b, ax + 2, ay + 10, 26, 20, INK); R(b, ax + 3, ay + 11, 24, 18, '#0d0f1c');
        R(b, ax + 1, ay + 32, 28, 1, '#a99bff'); R(b, ax + 1, ay + 33, 28, 7, '#5a4bb0');
        R(b, ax + 6, ay + 31, 2, 4, '#e9e8f0'); R(b, ax + 5, ay + 29, 4, 3, '#e0564d'); R(b, ax + 15, ay + 34, 3, 3, '#5cc06b'); R(b, ax + 20, ay + 34, 3, 3, '#ffd34d'); R(b, ax + 25, ay + 34, 3, 3, '#4f8fe6');
        R(b, ax + 3, ay + 43, 24, 34, '#6a5acc'); R(b, ax + 3, ay + 49, 24, 2, '#f2c94a'); R(b, ax + 3, ay + 53, 24, 1, '#ff8fb0');
        R(b, ax + 9, ay + 60, 12, 6, '#23242e'); R(b, ax + 11, ay + 62, 3, 2, '#ffd34d'); R(b, ax + 16, ay + 62, 3, 2, '#ffd34d');
        const vx = cx + 6, vy = base2 - 60;
        box(b, vx, vy, 28, 60, '#d8403a', '#ff7a70', '#a82a26'); R(b, vx + 2, vy + 3, 17, 38, INK); R(b, vx + 3, vy + 4, 15, 36, '#1d2030');
        for (let r = 0; r < 4; r++) { for (let k = 0; k < 3; k++) { const c = ['#f2c94a', '#5cc06b', '#4f8fe6', '#ff8fb0', '#f28f3f'][(r * 2 + k) % 5]; R(b, vx + 4 + k * 5, vy + 6 + r * 9, 3, 6, c); R(b, vx + 4 + k * 5, vy + 6 + r * 9, 3, 1, mix(c, '#ffffff', 0.5)); } R(b, vx + 3, vy + 12 + r * 9, 15, 1, '#454a62'); }
        R(b, vx + 21, vy + 6, 5, 9, '#f4f1e8'); R(b, vx + 22, vy + 7, 3, 3, '#3a3d50'); R(b, vx + 22, vy + 18, 3, 1, INK); R(b, vx + 3, vy + 46, 16, 8, '#1d2030'); R(b, vx + 4, vy + 47, 14, 2, '#454a62');
        L.marks.push({ k: 'led', x: vx + 23, y: vy + 22 });
        break;
      }
    }
  }
}
// A garden bench, 68 wide: slats and iron legs.
function bench(b, f, x, base) {
  R(b, x + 2, base - 30, 64, 3, INK); R(b, x + 3, base - 29, 62, 1, '#c98a52');
  for (let i = 0; i < 3; i++) { R(b, x + 2, base - 26 + i * 5, 64, 4, INK); R(b, x + 3, base - 25 + i * 5, 62, 2, '#b07a4e'); R(b, x + 3, base - 25 + i * 5, 62, 1, '#c98a52'); }
  R(f, x, base - 12, 68, 6, INK); R(f, x + 1, base - 11, 66, 4, '#a86c42'); R(f, x + 1, base - 11, 66, 1, '#c98a52');
  for (const lx of [x + 4, x + 60]) { R(f, lx, base - 6, 4, 7, INK); R(f, lx + 1, base - 6, 2, 6, '#555a6e'); }
}

// The wall and floor of an idle room other than the kitchen.
function moodWall(b, f, L, sky, mood) {
  const W = L.W, H = L.H, base = WALL + 3;
  if (mood === 'garden') {
    // open to the sky: the sky itself, a hedge, grass, a stone path, a fountain; lanterns that light at dusk
    const dark = sky.k === 'night' || sky.k === 'dusk';
    for (let y = 0; y < 30; y++) R(b, 0, y, W, 1, mix(sky.bands[0], sky.bands[2], y / 30));
    const r = rng(L.seed + W);
    if (sky.stars) for (let i = 0; i < W / 9; i++) R(b, Math.floor(r() * W), Math.floor(r() * 22), 1, 1, '#f4f1e8');
    if (sky.moon) { R(b, W - 40, 5, 9, 9, '#f4f1e8'); R(b, W - 38, 5, 7, 2, '#ffffff'); R(b, W - 36, 8, 3, 3, '#d8d5c8'); }
    else if (sky.sun) { R(b, W - 42, 4, 11, 11, sky.sun); R(b, W - 44, 8, 15, 3, sky.sun); R(b, W - 38, 2, 3, 15, sky.sun); }
    if (sky.clouds) for (let x = 20; x < W - 60; x += 70) { R(b, x, 8 + (x % 3) * 3, 22, 4, '#ffffff'); R(b, x + 5, 5 + (x % 3) * 3, 12, 4, '#ffffff'); }
    R(b, 0, WALL, W, H - WALL, '#5d9c4c');
    for (let i = 0; i < W * 0.9; i++) { const x = Math.floor(r() * W), y = WALL + Math.floor(r() * (H - WALL)); R(b, x, y, 1, 2, r() < 0.5 ? '#6fb35a' : '#4c8a40'); }
    for (let i = 0; i < W / 14; i++) { const x = 6 + Math.floor(r() * (W - 12)), y = WALL + 26 + Math.floor(r() * 20); R(b, x, y, 2, 2, ['#ff8fb0', '#ffd34d', '#f4f1e8', '#b6a0ff'][i % 4]); R(b, x, y + 2, 1, 2, '#3f7a36'); }
    // the hedge along the back, with its gate posts
    R(b, 0, 24, W, 22, '#2f6a3a'); R(b, 0, 44, W, 3, '#24512c');
    for (let x = 0; x < W; x += 9) { R(b, x, 22 + ((x * 7) % 3), 7, 3, '#3f8548'); R(b, x + 3, 30 + ((x * 5) % 4), 3, 2, '#3f8548'); R(b, x + 5, 37, 2, 2, '#24512c'); }
    // stepping stones along the two paths
    for (const py of [WALL + 11, WALL + 92]) for (let x = 8; x < W - 12; x += 13) { R(b, x, py, 9, 5, '#8f8a7c'); R(b, x + 1, py, 7, 4, '#c9c2ad'); R(b, x + 1, py, 7, 1, '#e3ddc8'); }
    // the fountain
    const fc = L.door === 'top' && Math.abs(L.doorL - (W >> 1)) < 44 ? Math.min(W - 30, L.doorL + 62) : W >> 1, fx = fc - 15; // beside the gate, not behind it
    R(b, fx - 1, 28, 32, 16, INK); R(b, fx, 29, 30, 14, '#a9a6b8'); R(b, fx, 29, 30, 2, '#cfcce0'); R(b, fx + 2, 31, 26, 8, '#6fb8e6'); R(b, fx + 2, 31, 26, 2, '#a8dcf8');
    R(b, fx + 13, 18, 4, 14, INK); R(b, fx + 14, 19, 2, 13, '#cfcce0'); R(b, fx + 10, 16, 10, 3, INK); R(b, fx + 11, 17, 8, 1, '#cfcce0');
    R(b, fx + 9, 20, 1, 9, '#a8dcf8'); R(b, fx + 20, 20, 1, 9, '#a8dcf8'); R(b, fx + 7, 33, 3, 1, '#ffffff'); R(b, fx + 19, 34, 4, 1, '#ffffff');
    // lanterns
    for (let x = 22; x < W - 10; x += CW) {
      if (Math.abs(x - fc) < 26 || (L.door === 'top' && Math.abs(x - L.doorL) < 18)) continue;
      R(b, x, 22, 2, 26, INK); R(b, x - 3, 15, 8, 8, INK); R(b, x - 2, 16, 6, 6, dark ? '#ffe9a8' : '#cfcce0'); R(b, x - 2, 16, 6, 1, dark ? '#ffffff' : '#e9e8f0'); R(b, x - 4, 13, 10, 2, INK);
      if (dark) { const g = b.createRadialGradient(x + 1, 19, 2, x + 1, 30, 46); g.addColorStop(0, 'rgba(255,225,150,0.42)'); g.addColorStop(1, 'rgba(255,225,150,0)'); b.fillStyle = g; b.fillRect(x - 46, 0, 94, 90); }
    }
    plant(f, 6, H - BOTTOM - 2, 2); plant(f, W - 22, H - BOTTOM - 2, 0);
    return;
  }
  wallBand(b, W, 'task');
  if (mood === 'library') {
    planks(b, 0, WALL, W, H - WALL, L.seed + 3);
    for (let x = 8; x < W - 30; x += 31) bookcase(b, x, base, L.seed + x, 26, 4);
    rug(b, 10, WALL + 60, W - 20, 30, '#6a4f8a');
    lamp(f, W - 20, H - BOTTOM - 4);
    return;
  }
  // the lounge: carpet, a big TV, a window, posters
  carpet(b, 0, WALL, W, H - WALL, '#4a3f5e');
  box(b, 12, 6, 52, 28, '#16151d', '#2a2937', '#0d0c12'); R(b, 15, 9, 46, 20, '#243a5e'); R(b, 15, 9, 46, 7, '#3f6a9a'); R(b, 20, 20, 14, 6, '#74dc96'); R(b, 40, 14, 12, 10, '#ffd86b'); R(b, 34, 34, 8, 3, INK);
  let x = 76;
  if (W - x > 80) { windowPane(b, x, 8, 60, 23, sky, 5); x += 70; }
  if (W - x > 60) x += neon(b, x, 13, 'PLAY', '#7fe0c4') + 10;
  for (let i = 0; W - x > 34; i++) { poster(b, x, 7, L.seed + i); x += 30; }
}

// The reception: the elevator, the company sign, the front desk.
function lobbyStatics(b, f, L, sky) {
  const W = L.W, H = L.H, base = WALL + 3;
  wallBand(b, W, 'task');
  tiles(b, 0, WALL, W, H - WALL, '#d9d2c2', '#c4cfc9');
  rug(b, 10, WALL + 20, 30, 70, '#8a3540');
  // the elevator
  R(b, 8, 4, 32, 42, INK); R(b, 9, 5, 30, 41, '#8d93a8'); R(b, 10, 6, 13, 40, '#b9bfd2'); R(b, 25, 6, 13, 40, '#b9bfd2'); R(b, 23, 6, 2, 40, '#5d6178');
  R(b, 11, 7, 2, 38, '#dfe4f2'); R(b, 26, 7, 2, 38, '#dfe4f2'); R(b, 21, 24, 1, 5, '#5d6178'); R(b, 26, 24, 1, 5, '#5d6178');
  R(b, 16, 0, 16, 5, INK); R(b, 17, 1, 14, 3, '#1c2a1c'); R(b, 22, 1, 4, 1, '#74dc96'); R(b, 23, 2, 2, 2, '#74dc96');
  R(b, 42, 20, 3, 6, INK); R(b, 43, 21, 1, 1, '#ffd34d'); R(b, 43, 23, 1, 1, '#7a7f96');
  // the sign, and a clock
  if (W > 150) { neon(b, W - 62, 22, 'PIXEL HQ'.slice(0, 8), '#ffb86b'); clock(b, W - 20, 6); }
  // the front desk, off to the side of the door (a one-cell lobby, in Focus, is just the elevator: no desk)
  if (W < 150) { plant(b, 60, base + 6, 1); plant(f, W - 14, H - BOTTOM - 2, 1); return; }
  const dx = (W >> 1) + 14, dw = Math.min(62, W - dx - 8), top = WALL + 52;
  chairBack(b, dx + (dw >> 1), top + 2);
  R(f, dx - 1, top + 22, dw + 2, 4, 'rgba(14,10,24,0.28)');
  box(f, dx, top, dw, 8, '#b07a4e', '#d09a68', '#8a5634'); box(f, dx, top + 8, dw, 16, '#8a5634', '#a86c42', '#6a3f26'); R(f, dx + 4, top + 12, dw - 8, 1, '#6a3f26'); R(f, dx + 4, top + 18, dw - 8, 1, '#6a3f26');
  R(f, dx + 6, top - 9, 12, 9, INK); R(f, dx + 7, top - 8, 10, 6, '#7fe0c4'); R(f, dx + dw - 12, top - 5, 6, 5, '#f4f1e8'); R(f, dx + dw - 11, top - 7, 1, 2, '#e0564d'); R(f, dx + dw - 8, top - 8, 1, 3, '#5cc06b');
  plant(f, W - 22, H - BOTTOM - 2, 2); plant(b, 46, base + 6, 1);
}

// The Focus lobby, at the bottom of the plan below its corridor: the doorway in the back wall at the left, the
// elevator at the right of it, the walk between them along the wall; plants in the front corners, where
// nobody walks; the "Out of office" board (HTML) on the floor between.
function lobbyLow(b, f, L, sky) {
  const W = L.W, H = L.H, WL = F.WALL, ex = W - 32;
  wallBand(b, W, 'task', WL);
  tiles(b, 0, WL, W, H - WL, '#d9d2c2', '#c4cfc9');
  rug(b, ex, WL + 2, 26, 14, '#8a3540');
  // the elevator, its floor light and call button
  R(b, ex, 2, 26, 29, INK); R(b, ex + 1, 3, 24, 28, '#8d93a8'); R(b, ex + 2, 7, 10, 24, '#b9bfd2'); R(b, ex + 14, 7, 10, 24, '#b9bfd2'); R(b, ex + 12, 7, 2, 24, '#5d6178');
  R(b, ex + 3, 8, 2, 22, '#dfe4f2'); R(b, ex + 15, 8, 2, 22, '#dfe4f2'); R(b, ex + 9, 3, 8, 3, '#1c2a1c'); R(b, ex + 12, 4, 2, 1, '#74dc96');
  R(b, ex - 5, 13, 3, 6, INK); R(b, ex - 4, 14, 1, 1, '#ffd34d'); R(b, ex - 4, 16, 1, 1, '#7a7f96');
  // a wide lobby (alone in its row) has room for the sign and a clock between the doorway and the elevator
  if (ex >= 110) { neon(b, 52, 10, 'PIXEL HQ', '#ffb86b'); if (ex - 22 > 100) clock(b, ex - 22, 8); }
  // (a short lobby, alone in its row, keeps its left corner for the board)
  if (H >= 100) plant(f, FR + 3, H - BOTTOM - 1, 1);
  plant(f, W - FR - 17, H - BOTTOM - 1, 2);
}

// 24 by 18. With nobody playing it runs its attract mode: a slow marquee.
function arcadeScreen(ctx, sx, sy, t, playing) {
  R(ctx, sx, sy, 24, 18, '#0d0f1c');
  if (!playing) {
    const k = Math.floor(t * 1.5) % 3;
    R(ctx, sx + 4, sy + 4, 16, 1, '#5ec2ff'); R(ctx, sx + 4, sy + 13, 16, 1, '#5ec2ff');
    for (let i = 0; i < 3; i++) R(ctx, sx + 6 + i * 5, sy + 7, 3, 4, i === k ? '#ffd34d' : '#3a3d50');
    return;
  }
  const k = Math.floor(t * 5) % 24;
  R(ctx, sx + 2, sy + 15, 20, 1, '#5cc06b');
  R(ctx, sx + (k % 21), sy + 11, 3, 3, '#ffd34d'); R(ctx, sx + ((k + 11) % 21), sy + 5, 3, 3, '#ff8fb0'); R(ctx, sx + ((k * 3) % 22), sy + 2, 2, 2, '#5ec2ff');
  R(ctx, sx + 19, sy + 1, 4, 1, '#f4f1e8'); R(ctx, sx + 1, sy + 1, 2 + (Math.floor(t) % 4), 1, '#e0564d');
}
