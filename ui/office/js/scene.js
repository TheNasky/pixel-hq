// The floor, in a 3/4 view: the boss's office at the top, pods of desks in the middle, the
// cafeteria at the bottom, and a hallway with the elevator down the left side. Drawn at logical
// resolution, lit by a light map (lamps, screens, windows, the time of day), scaled up by CSS.
import { makeLook, sprite, drawBubble, FEET, CX, rng } from './sprites.js';
import * as P from './props.js';
import { Lighting } from './light.js';
import { drawText, textWidth } from './font.js';

const CORR_W = 26, CORR_X = 13;      // hallway
const WALL_H = 46;                   // back walls, cap included
const BOSS_H = 124;                  // boss office height
const SW = 48, POD_GAP = 14, ROW_H = 70, ROW0 = 52; // desks
const CAFE_WALL = 48, COUNTER_F = 62;
const CW = 62, CH = 64;              // cafeteria cells
const SPEED = 34;                    // px per second
export const DESK_STATES = new Set(['working', 'question', 'review', 'stuck', 'done']);
const SCREEN_LIGHT = { code: '#7fc8ff', q: '#ffd34d', chart: '#5ec2ff', err: '#ff4040', ok: '#74dc96', saver: '#9b8aff', docs: '#dfe8ff', video: '#ff9ad4' };
const COUCH = [['#ffd27a', '#e8a93a', '#b77e22'], ['#8fd8c8', '#4fae9c', '#357d70'], ['#c8a2f0', '#9a70cc', '#6f4b9c']];

export class Scene {
  constructor(canvas, overlay, handlers = {}) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.overlay = overlay; this.h = handlers;
    this.actors = new Map();
    this.floor = null; this.floorId = null;
    this.scale = 3; this.W = 360; this.L = null;
    this.bg = document.createElement('canvas'); this.bgKey = '';
    this.light = new Lighting();
    this.paused = false; this.t = 0; this.last = performance.now();
    this.filter = null; this.hover = null; this.selected = null;
    this.labels = new Map();
    this.boss = null;
    this.elev = 0;
    requestAnimationFrame((n) => this.frame(n));
  }

  // ---------- data ----------
  setFloor(floor) {
    this.actors.clear();
    for (const el of this.labels.values()) el.remove();
    this.labels.clear();
    this.floorId = floor ? floor.id : null;
    this.seats = loadSeats(this.floorId);
    this.boss = floor ? { id: 'boss:' + floor.id, look: makeLook('boss:' + floor.id, { boss: true }), isBoss: true } : null;
    this.bgKey = '';
    this.update(floor, true);
  }

  update(floor, initial = false) {
    if (!floor) { this.floor = null; return; }
    if (floor.id !== this.floorId) return this.setFloor(floor);
    this.floor = floor;
    const workers = floor.workers.filter((w) => w.state !== 'alumni' && w.state !== 'gone');
    const ids = new Set(workers.map((w) => w.id));
    for (const a of this.actors.values()) if (!ids.has(a.id) && a.place !== 'leaving') this.depart(a);

    const deskN = workers.filter((w) => DESK_STATES.has(w.state)).length;
    this.relayout({ deskN, cafeN: workers.length - deskN });

    for (const w of workers) {
      const target = DESK_STATES.has(w.state) ? 'desk' : 'cafe';
      let a = this.actors.get(w.id);
      if (!a) {
        a = { id: w.id, w, look: makeLook(w.id), place: null, x: 0, y: 0, path: null, dist: 0, target: null, deskIdx: null, spotIdx: null, seat: null, dir: 'down' };
        this.actors.set(w.id, a);
        this.claim(a, target);
        if (initial) this.arrive(a);
        else { const d = this.doorPt(); a.x = d.x; a.y = d.y; a.place = 'walk'; this.walkTo(a, this.pointOf(a)); }
      } else {
        a.w = w;
        if (a.target !== target) { this.release(a); this.claim(a, target); this.walkTo(a, this.pointOf(a)); }
      }
    }
    this.syncLabels();
  }

  claim(a, target) {
    a.target = target;
    const L = this.L;
    if (target === 'desk') {
      const taken = new Set([...this.actors.values()].filter((o) => o !== a && o.deskIdx != null).map((o) => o.deskIdx));
      let i = this.seats.d[a.id];
      if (i == null || i >= L.desks.length || taken.has(i)) { i = 0; while (taken.has(i)) i++; }
      a.deskIdx = i; this.seats.d[a.id] = i;
    } else {
      const taken = new Set([...this.actors.values()].filter((o) => o !== a && o.spotIdx != null).map((o) => o.spotIdx));
      let j = this.seats.s[a.id];
      if (j == null || j >= L.spots.length || taken.has(j)) { j = 0; while (taken.has(j)) j++; }
      a.spotIdx = j; this.seats.s[a.id] = j;
    }
    saveSeats(this.floorId, this.seats);
  }
  release(a) { a.deskIdx = null; a.spotIdx = null; }

  depart(a) {
    this.release(a);
    a.target = 'leave';
    this.walkTo(a, this.doorPt(), true);
  }

  // ---------- layout ----------
  resize(cssWidth, zoom) {
    const auto = Math.max(2, Math.min(6, Math.round(cssWidth / 390)));
    this.scale = zoom || auto;
    const W = Math.max(250, Math.floor(cssWidth / this.scale));
    if (W !== this.W) { this.W = W; this.relayout(this.counts || { deskN: 4, cafeN: 2 }, true); }
    this.applySize();
  }

  relayout(counts, force = false) {
    const prev = this.L;
    this.counts = counts;
    const W = this.W;

    // --- desks, in pods of two
    const x0 = CORR_W + 10, avail = W - x0 - 6;
    const usedD = [...this.actors.values()].filter((a) => a.target === 'desk').length;
    // only as many pods as people need (at most one empty desk), the last row may be shorter
    const need = Math.max(counts.deskN, usedD, 2);
    const podW = SW * 2 + POD_GAP;
    const maxRow = Math.max(1, Math.floor((avail + POD_GAP) / podW)) * 2;
    const rows = Math.max(1, Math.ceil(need / maxRow));
    let perRow = Math.ceil(need / rows); perRow += perRow % 2; perRow = Math.min(perRow, maxRow);
    const desks = [];
    for (let r = 0, left = need; r < rows; r++, left -= perRow) for (let i = 0; i < Math.min(perRow, left + (left % 2)); i++) {
      const side = i % 2;
      const x = x0 + Math.floor(i / 2) * podW + side * SW + SW / 2;
      const y = BOSS_H + ROW0 + r * ROW_H;
      const seed = (r * 31 + i + 1) * 977;
      desks.push({ x, y, row: r, ends: { l: side === 0, r: side === 1 }, seed, dual: seed % 5 < 2, path: [[x, y], [x, y + 15]] });
    }
    const deskBottom = BOSS_H + ROW0 + (rows - 1) * ROW_H + 24;
    const decor = [];
    let rowEnd = 0;
    for (let r = 0; r < rows; r++) {
      const y = BOSS_H + ROW0 + r * ROW_H;
      const pods = Math.ceil(desks.filter((d) => d.row === r).length / 2);
      rowEnd = x0 + pods * podW - POD_GAP;
      for (let p = 1; p < pods; p++) decor.push({ kind: 'snake', x: x0 + p * podW - POD_GAP / 2, y: y - 24, seed: r * 7 + p });
      // amenities in the space at the end of the row
      const menu = [['printer', 26], ['cooler', 14], ['plant', 18], ['cabinet', 16], ['bush', 16]];
      let xx = rowEnd + 12;
      for (let k = 0; k < menu.length; k++) {
        const [kind, w] = menu[(k + r * 2) % menu.length];
        if (xx + w > W - 4) break;
        decor.push({ kind, x: xx + w / 2, y: y - 6, seed: r * 13 + k });
        xx += w + 10;
      }
    }

    // --- cafeteria
    const ct = deskBottom;
    const cx0 = CORR_W + 6, cAvail = W - cx0 - 6;
    const cw = Math.max(56, Math.min(130, Math.floor(cAvail * 0.4)));
    const kit = { x: cx0, w: cw, fridgeX: cx0 + cw + 3, arcadeX: W - 26, vendX: W - 48 };
    kit.machines = kit.vendX > kit.fridgeX + 34;
    const spots = [];
    const yStand = ct + 72;
    spots.push({ kind: 'counter', x: cx0 + 14, y: yStand, prio: 2, path: [[cx0 + 14, yStand]] });
    if (cw > 74) spots.push({ kind: 'counter', x: cx0 + cw - 16, y: yStand, prio: 13, path: [[cx0 + cw - 16, yStand]] });
    if (kit.machines) spots.push({ kind: 'arcade', x: kit.arcadeX + 10, y: yStand, prio: 5, path: [[kit.arcadeX + 10, yStand]] });
    const gy0 = ct + 82;
    const cols = Math.max(1, Math.floor(cAvail / CW));
    const gx = cx0 + Math.floor((cAvail - cols * CW) / 2);
    const usedC = [...this.actors.values()].filter((a) => a.target === 'cafe').length;
    const needC = Math.max(counts.cafeN, usedC) + 1;
    const pong = cols >= 3;
    const fixedN = spots.length + 3 + (pong ? 2 : 0);
    let nCells = 1 + (pong ? 1 : 0) + Math.max(0, Math.ceil((needC - fixedN) / 4));
    nCells = Math.max(cols, Math.ceil(nCells / cols) * cols);
    const cells = [];
    let tk = 0;
    for (let i = 0; i < nCells; i++) {
      const x = gx + (i % cols) * CW, y = gy0 + Math.floor(i / cols) * CH;
      const kind = i === 0 ? 'couch' : i === 1 && pong ? 'pong' : 'table';
      const cell = { kind, x, y, cx: x + CW / 2, aisle: y + CH - 4, seed: (i + 3) * 1301, idx: i };
      cells.push(cell);
      if (kind === 'couch') {
        cell.yF = y + 34;
        [[-14, 0], [0, 1], [14, 9]].forEach(([dx, prio]) => spots.push({ kind: 'couch', cell, x: cell.cx + dx, y: cell.yF, prio, path: [[cell.cx + dx, cell.yF], [cell.cx + dx, cell.yF + 4], [x + 3, cell.yF + 4], [x + 3, cell.aisle]] }));
      } else if (kind === 'pong') {
        cell.yF = y + 42;
        [[-31, 3, 'R'], [31, 4, 'L']].forEach(([dx, prio, face]) => spots.push({ kind: 'pong', face, cell, x: cell.cx + dx, y: cell.yF - 8, prio, path: [[cell.cx + dx, cell.yF - 8], [cell.cx + dx, cell.aisle]] }));
      } else {
        cell.yTop = y + 22; cell.yFront = y + 38; cell.yFar = y + 31; cell.yNear = y + 50;
        for (const [k, dx] of [[0, -9], [1, 9]]) {
          spots.push({ kind: 'far', cell, x: cell.cx + dx, y: cell.yFar, prio: 6 + tk * 8 + k, chair: tk + k, path: [[cell.cx + dx, cell.yFar], [x + 3, cell.yFar], [x + 3, cell.aisle]] });
          spots.push({ kind: 'near', cell, x: cell.cx + dx, y: cell.yNear, prio: 10 + tk * 8 + k, chair: tk + k + 1, path: [[cell.cx + dx, cell.yNear], [cell.cx + dx, cell.aisle]] });
        }
        tk++;
      }
    }
    spots.sort((a, b) => a.prio - b.prio);
    const cafeH = 82 + (nCells / cols) * CH + 6;

    const bx = CORR_W + Math.round((W - CORR_W) / 2);
    this.L = { W, H: ct + cafeH, x0, desks, rows, rowEnd, decor, deskBottom, cafeTop: ct, kit, cells, spots, cols, boss: { x: bx, y: WALL_H + 40 } };

    // anyone whose seat disappeared gets a new one; everyone seated snaps to the new positions
    for (const a of this.actors.values()) {
      if (a.target === 'desk' && (a.deskIdx == null || a.deskIdx >= desks.length)) this.claim(a, 'desk');
      if (a.target === 'cafe' && (a.spotIdx == null || a.spotIdx >= spots.length)) this.claim(a, 'cafe');
      if (a.place === 'desk' || a.place === 'cafe') this.arrive(a);
      else if (a.path && (force || !prev || prev.W !== W || prev.H !== this.L.H)) this.walkTo(a, a.target === 'leave' ? this.doorPt() : this.pointOf(a), a.target === 'leave');
    }
    this.applySize();
  }

  applySize() {
    if (!this.L) return;
    const { W, H } = this.L;
    if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; }
    for (const el of [this.cv, this.overlay]) { el.style.width = W * this.scale + 'px'; el.style.height = H * this.scale + 'px'; }
    this.syncLabels();
  }

  doorPt() { const p = { x: CORR_X, y: WALL_H + 5 }; p.path = [[p.x, p.y]]; return p; }
  pointOf(a) { return a.target === 'desk' ? this.L.desks[a.deskIdx] : this.L.spots[a.spotIdx]; }

  arrive(a) {
    const p = this.pointOf(a);
    if (!p) return;
    a.x = p.x; a.y = p.y; a.path = null; a.place = a.target; a.seat = p;
  }

  walkTo(a, b, leaving = false) {
    if (!b) return;
    const pts = [];
    if ((a.place === 'desk' || a.place === 'cafe') && a.seat) pts.push(...a.seat.path);
    else pts.push([a.x, a.y]);
    const out = pts[pts.length - 1];
    const inn = b.path.slice().reverse();
    if (Math.abs(out[1] - inn[0][1]) > 0.5) { pts.push([CORR_X, out[1]]); pts.push([CORR_X, inn[0][1]]); }
    pts.push(...inn);
    const path = [];
    for (const p of pts) { const q = path[path.length - 1] || [a.x, a.y]; if (Math.abs(p[0] - q[0]) > 0.01 || Math.abs(p[1] - q[1]) > 0.01) path.push(p); }
    a.path = path; a.place = leaving ? 'leaving' : 'walk'; a.seat = null;
  }

  step(dt) {
    for (const a of [...this.actors.values()]) {
      if (!a.path) continue;
      let left = SPEED * dt;
      while (left > 0 && a.path.length) {
        const [tx, ty] = a.path[0];
        const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy);
        if (d > 0.01) a.dir = Math.abs(dy) > Math.abs(dx) ? (dy < 0 ? 'up' : 'down') : dx < 0 ? 'left' : 'right';
        if (d <= left) { a.x = tx; a.y = ty; a.path.shift(); left -= d; a.dist += d; }
        else { a.x += (dx / d) * left; a.y += (dy / d) * left; a.dist += left; left = 0; }
      }
      if (!a.path.length) {
        if (a.place === 'leaving') { this.actors.delete(a.id); const el = this.labels.get(a.id); if (el) { el.remove(); this.labels.delete(a.id); } continue; }
        this.arrive(a); this.syncLabels();
      }
    }
  }

  // ---------- poses ----------
  // facing: 'back' (at the screen / facing away), 'front' (towards you).
  poseOf(a, t) {
    const ph = a.look.phase;
    const blink = ((t + ph * 3) % 4.3) < 0.14;
    const eye = blink ? 'blink' : 'normal';
    if (a.place === 'walk' || a.place === 'leaving') {
      const f = Math.floor(a.dist / 4) % 4;
      const pose = { up: 'walkU', down: 'walkD', left: 'walkL', right: 'walkR' }[a.dir] || 'walkD';
      return { pose, frame: f, expr: eye, standing: true, facing: a.dir === 'up' ? 'back' : 'front' };
    }
    if (a.place === 'cafe') {
      const s = a.seat || {};
      if (s.kind === 'arcade') return { pose: 'arcade', frame: Math.floor(t * 5 + ph) % 2, standing: true, facing: 'back' };
      if (s.kind === 'pong') return { pose: s.face === 'R' ? 'pongR' : 'pongL', frame: this.pongSwing(s, t) ? 1 : 0, expr: 'normal', standing: true, facing: 'side' };
      if (s.kind === 'counter') { const sip = ((t + ph) % 6) < 1; return { pose: sip ? 'standSip' : 'standMug', expr: sip ? 'closed' : eye, standing: true, facing: 'front' }; }
      if (s.kind === 'near') return { pose: 'backSit', facing: 'back' };
      switch (a.look.chill) {
        case 'phone': return { pose: 'phone', frame: Math.floor(t * 1.5 + ph) % 2, expr: blink ? 'blink' : 'down', facing: 'front' };
        case 'read': return { pose: 'read', expr: ((t + ph) % 8) < 0.8 ? 'happy' : 'down', facing: 'front' };
        case 'chat': { const f = Math.floor((t + ph) * 0.8) % 2; return { pose: 'chat', frame: f, expr: f ? 'happy' : eye, facing: 'front' }; }
        default: { const sip = ((t + ph) % 7) < 1; return { pose: sip ? 'sip' : 'mug', expr: sip ? 'closed' : eye, facing: 'front' }; }
      }
    }
    const st = a.w.state;
    if (st === 'working') {
      const peek = ((t + ph * 2) % 11) < 1.4;
      return { pose: peek ? 'workPeek' : 'work', frame: Math.floor(t * 7 + ph) % 2, facing: 'back', monitor: 'code', steam: true };
    }
    if (st === 'question') return { pose: 'raise', frame: Math.floor(t * 3 + ph) % 2, expr: 'open', monitor: 'q', bubble: 'question', facing: 'front' };
    if (st === 'review') return { pose: 'hold', frame: Math.floor(t * 2 + ph) % 2, expr: blink ? 'blink' : 'happy', monitor: 'chart', bubble: 'review', facing: 'front' };
    if (st === 'done') return { pose: 'stretch', frame: Math.floor(t * 1.2 + ph) % 2, expr: 'happy', monitor: 'ok', bubble: 'done', facing: 'front' };
    // stuck: stops working and goofs off
    switch (a.look.goof) {
      case 'sleep': return { pose: 'sleep', expr: 'closed', monitor: 'saver', bubble: 'stuck', zzz: true, facing: 'front' };
      case 'spin': {
        const c = Math.floor(t * 2.6 + ph) % 4;
        return { pose: ['backSit', 'sitSide', 'sit', 'sitSideL'][c], expr: 'happy', monitor: 'err', bubble: 'stuck', facing: c === 0 ? 'back' : 'front' };
      }
      case 'phone': return { pose: 'phone', frame: Math.floor(t * 2 + ph) % 2, expr: blink ? 'blink' : 'down', monitor: 'video', bubble: 'stuck', facing: 'front' };
      default: return { pose: 'toss', expr: 'up', monitor: 'err', bubble: 'stuck', ball: true, facing: 'front' };
    }
  }

  // Ping-pong: the ball goes back and forth; a player swings when it reaches their side.
  pongBall(t) { const k = (t * 0.75) % 2; return k < 1 ? k : 2 - k; }
  pongSwing(s, t) { const k = this.pongBall(t); return s.face === 'R' ? k < 0.12 : k > 0.88; }

  // ---------- drawing ----------
  frame(now) {
    const dt = Math.min(1, (now - this.last) / 1000);
    this.last = now;
    if (!this.paused) { this.t += dt; if (this.L) this.step(dt); }
    if (this.L) this.draw(this.t, dt);
    requestAnimationFrame((n) => this.frame(n));
  }

  drawBg(sky) {
    const L = this.L, W = L.W, H = L.H;
    const key = `${W}x${H}|${sky.name}|${L.rows}|${L.cells.length}|${this.floor && this.floor.kind}`;
    if (key === this.bgKey) return;
    this.bgKey = key;
    this.bg.width = W; this.bg.height = H;
    const c = this.bg.getContext('2d');
    const fixed = [];
    const ct = L.cafeTop, bx = L.boss.x, by = L.boss.y;

    // floors
    P.woodFloor(c, 0, WALL_H, CORR_W, H - WALL_H, 'walnut', 5);
    P.runner(c, 5, WALL_H + 2, 16, H - WALL_H - 2);
    P.woodFloor(c, CORR_W, WALL_H, W - CORR_W, BOSS_H - WALL_H, 'walnut', 11);
    P.woodFloor(c, CORR_W, BOSS_H, W - CORR_W, ct - BOSS_H, 'oak', 23);
    P.tileFloor(c, CORR_W, ct + CAFE_WALL, W - CORR_W, H - ct - CAFE_WALL, '#f3ead8', '#b9d4bd', '#d8cdb6');

    // boss office
    P.backWall(c, 0, 0, CORR_W, WALL_H, 'hall');
    P.backWall(c, CORR_W, 0, W - CORR_W, WALL_H, 'boss');
    const ww = Math.max(50, Math.min(120, Math.round((W - CORR_W) * 0.3)));
    const wx = bx - Math.floor(ww / 2);
    P.windowPane(c, wx, 10, ww, 24, sky, 101, { curtains: ['#b8434a', '#9a3239', '#9a3239', '#7a2229'], frame: '#e9dcc6', lights: fixed });
    P.bookshelf(c, CORR_W + 6, WALL_H + 3, 30, 42, 77);
    if (wx - 14 > CORR_W + 76) { P.framed(c, CORR_W + 46, 12, 10, 8, 'diploma', 3); P.framed(c, CORR_W + 46, 26, 10, 8, 'diploma', 4); }
    if (wx - 14 > CORR_W + 96) P.framed(c, CORR_W + 64, 14, 16, 12, 'landscape', 9);
    const rightX = wx + ww + 14;
    if (W - 56 > rightX + 40) { P.whiteboard(c, W - 52, 9, 42, 22, 5); P.trophyShelf(c, rightX, 28, Math.min(34, W - 56 - rightX - 8)); }
    else if (W - 10 > rightX + 26) P.trophyShelf(c, rightX, 28, Math.min(34, W - 10 - rightX));
    P.rug(c, bx - 58, by - 16, 116, Math.min(38, BOSS_H - 10 - (by - 16)), 'red');
    const lz = [CORR_W + 4, bx - 44], rz = [bx + 44, W - 4];
    if (lz[1] - lz[0] >= 64) {
      const zx = Math.round((lz[0] + lz[1]) / 2);
      P.rug(c, zx - 30, 64, 60, 42, 'blue');
      P.couch(c, zx, 82, 46, COUCH[0]);
      P.coffeeTable(c, zx, 100, 26, 4, 0);
      if (lz[1] - lz[0] >= 100) P.plant(c, lz[0] + 8, BOSS_H - 12, 'bush', 12);
    } else P.plant(c, CORR_W + 14, BOSS_H - 12, 'tall', 8);
    if (rz[1] - rz[0] >= 64) {
      P.plant(c, W - 12, 64, 'tall', 31);
      P.globe(c, W - 24, BOSS_H - 12);
    } else P.plant(c, W - 12, BOSS_H - 12, 'tall', 31);
    P.wallCap(c, CORR_W - 2, WALL_H, 2, BOSS_H - 6 - WALL_H);
    P.partition(c, CORR_W, BOSS_H - 6, W - CORR_W, CORR_W + 8, 16);

    // open floor
    for (const d of L.decor) if (d.kind === 'snake') P.plant(c, d.x, d.y, 'snake', d.seed);
    for (const d of L.decor) {
      if (d.kind === 'plant') P.plant(c, d.x, d.y, 'tall', d.seed);
      else if (d.kind === 'bush') P.plant(c, d.x, d.y, 'bush', d.seed);
      else if (d.kind === 'cabinet') P.cabinet(c, d.x - 7, d.y);
    }

    // cafeteria wall
    const K = L.kit;
    P.backWall(c, CORR_W, ct, W - CORR_W, CAFE_WALL, 'cafe');
    P.wallCap(c, CORR_W - 2, ct, 2, CAFE_WALL);
    P.kitchen(c, K.x, ct, K.w, 0, fixed);
    P.counter(c, K.x, ct + COUNTER_F, K.w);
    P.microwave(c, K.x + 20, ct + COUNTER_F - 27, 0);
    if (K.w > 60) P.fruitBowl(c, K.x + K.w - 10, ct + COUNTER_F - 16);
    P.fridge(c, K.fridgeX, ct + COUNTER_F);
    let wallX = K.fridgeX + 24;
    const wallEnd = K.machines ? K.vendX - 8 : W - 8;
    if (wallEnd - wallX >= 34) { P.menuBoard(c, wallX, ct + 10, 30); wallX += 44; }
    this.neonAt = null;
    if (wallEnd - wallX >= 34) { this.neonAt = { x: wallX + 2, y: ct + 16 }; wallX += textWidth('CAFE') + 18; }
    if (wallEnd - wallX >= 36) { const w2 = Math.min(90, wallEnd - wallX - 4); P.windowPane(c, wallX + 2, ct + 10, w2, 22, sky, 202, { lights: fixed }); wallX += w2 + 12; }
    if (wallEnd - wallX >= 20) P.poster(c, wallX + 2, ct + 12, 'ship');

    // fixed lights: ceiling pools over each area, hallway sconces, lamps over cafe tables
    for (let x = CORR_W + 50; x < W; x += 110) fixed.push({ x, y: 88, r: 70, ry: 0.6, c: '#ffe2bc', a: 0.3 });
    for (let r = 0; r < L.rows; r++) for (let x = L.x0 + 40; x < W; x += 96) fixed.push({ x, y: BOSS_H + ROW0 + r * ROW_H - 14, r: 64, ry: 0.62, c: '#fff0d8', a: 0.38 });
    for (let y = WALL_H + 24; y < H; y += 64) fixed.push({ x: CORR_X, y, r: 26, ry: 0.85, c: '#ffd59a', a: 0.32 });
    for (const cell of L.cells) fixed.push({ x: cell.cx, y: cell.y + 32, r: 40, ry: 0.7, c: '#ffd59a', a: 0.42 });
    fixed.push({ x: K.x + K.w / 2, y: ct + COUNTER_F + 8, r: 50, ry: 0.5, c: '#ffe7c4', a: 0.3 });
    this.light.setFixed(key, W, H, sky.ambient, fixed);
  }

  draw(t, dt) {
    const L = this.L, ctx = this.ctx;
    // forceHour (0-23) previews another time of day: hq.scene.forceHour = 12
    const sky = P.skyFor(this.forceHour == null ? new Date() : new Date(2026, 0, 1, this.forceHour, 0));
    this.drawBg(sky);
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.bg, 0, 0);
    const dyn = [];
    const top = [];
    const ct = L.cafeTop, K = L.kit;

    // things on the walls and against them that move
    const bx = L.boss.x;
    const ww = Math.max(50, Math.min(120, Math.round((this.W - CORR_W) * 0.3)));
    if (bx - Math.floor(ww / 2) - 22 > CORR_W + 40) P.wallClock(ctx, bx - Math.floor(ww / 2) - 16, 20);
    else P.wallClock(ctx, L.W - 14, 20);
    // the elevator opens when someone is near it
    const d = this.doorPt();
    const near = [...this.actors.values()].some((a) => (a.place === 'walk' || a.place === 'leaving') && Math.abs(a.x - d.x) < 6 && a.y - d.y < 16);
    this.elev += Math.max(-dt * 2.5, Math.min(dt * 2.5, (near ? 1 : 0) - this.elev));
    P.elevator(ctx, 3, 12, 20, 34, this.elev, t, dyn);
    if (bx + 44 + 64 <= L.W - 4) P.fishTank(ctx, bx + 50, 82, 24, t, dyn);
    P.coffeeMachine(ctx, K.x + 4, ct + COUNTER_F - 32, t, dyn);
    if (this.neonAt) P.neon(ctx, this.neonAt.x, this.neonAt.y, 'CAFE', t, dyn);
    if (K.machines) { P.vending(ctx, K.vendX, ct + COUNTER_F, t, dyn); P.arcade(ctx, K.arcadeX, ct + COUNTER_F, t, dyn); }
    for (const dd of L.decor) {
      if (dd.kind === 'printer') P.printer(ctx, dd.x, dd.y, t);
      else if (dd.kind === 'cooler') P.waterCooler(ctx, dd.x, dd.y, t);
    }

    // everything people can be in front of or behind, sorted by depth
    const items = [];
    const deskOf = new Map(), spotOf = new Map();
    for (const a of this.actors.values()) {
      if (a.place === 'desk') deskOf.set(a.deskIdx, a);
      else if (a.place === 'cafe') spotOf.set(a.spotIdx, a);
      else items.push({ y: a.y, fn: () => this.drawActor(a, this.poseOf(a, t), t, top) });
    }
    items.push({ y: L.boss.y + 13, fn: () => this.drawBoss(t, top, dyn) });
    L.desks.forEach((dk, i) => items.push({ y: dk.y, fn: () => this.drawStation(dk, deskOf.get(i), t, top, dyn) }));
    const spotIdx = new Map(L.spots.map((s, j) => [s, j]));
    const at = (s) => spotOf.get(spotIdx.get(s));
    for (const cell of L.cells) {
      const here = L.spots.filter((s) => s.cell === cell);
      if (cell.kind === 'couch') {
        items.push({ y: cell.yF, fn: () => { P.couch(ctx, cell.cx, cell.yF, 50, COUCH[1 + (cell.seed % 2)]); for (const s of here) { const a = at(s); if (a) this.drawActor(a, this.poseOf(a, t), t, top); } } });
        items.push({ y: cell.yF + 15, fn: () => P.coffeeTable(ctx, cell.cx, cell.yF + 15, 28, cell.seed, t) });
      } else if (cell.kind === 'pong') {
        items.push({ y: cell.yF, fn: () => {
          const players = here.map(at).filter(Boolean);
          P.pongTable(ctx, cell.cx, cell.yF, t, players.length ? { k: this.pongBall(t) } : null);
          for (const a of players) this.drawActor(a, this.poseOf(a, t), t, top);
        } });
      } else {
        const far = here.filter((s) => s.kind === 'far'), nearS = here.filter((s) => s.kind === 'near');
        items.push({ y: cell.yNear, fn: () => {
          for (const s of far) P.cafeChairBack(ctx, s.x, s.y, s.chair);
          for (const s of far) { const a = at(s); if (a) this.drawActor(a, this.poseOf(a, t), t, top); }
          P.cafeTable(ctx, cell.cx, cell.yTop, cell.yFront, cell.seed, t);
          for (const s of nearS) { const a = at(s); if (a) this.drawActor(a, this.poseOf(a, t), t, top); }
          for (const s of nearS) P.cafeChairFront(ctx, s.x, s.y, s.chair);
        } });
      }
    }
    for (const s of L.spots) if (s.kind === 'counter' || s.kind === 'arcade') { const a = at(s); if (a) items.push({ y: s.y, fn: () => this.drawActor(a, this.poseOf(a, t), t, top) }); }

    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.fn();

    // light: ambient from the sky, lamps and screens, then a soft glow on the brightest
    const strength = sky.name === 'night' ? 1 : sky.name === 'day' ? 0.35 : 0.7;
    const glows = dyn.map((l) => ({ x: l.x, y: l.y, r: Math.max(6, l.r * 0.32), c: l.c, a: Math.min(0.5, l.a * 0.45) }));
    this.light.apply(ctx, L.W, L.H, dyn, glows, strength);

    for (const fn of top) fn();
  }

  drawStation(d, a, t, top, dyn) {
    const ctx = this.ctx;
    P.deskSegment(ctx, d.x, d.y, d.ends, d.seed);
    const p = a ? this.poseOf(a, t) : null;
    const mode = p ? p.monitor || 'off' : 'off';
    const mx = d.dual ? d.x - 5 : d.x;
    if (d.dual) P.monitor(ctx, d.x + 15, d.y, a ? (mode === 'code' ? 'docs' : mode === 'saver' || mode === 'video' ? 'off' : mode) : 'off', t, d.seed + 1, true);
    P.monitor(ctx, mx, d.y, mode, t, d.seed);
    if (mode !== 'off') {
      const pulse = mode === 'err' ? 0.6 + 0.4 * (Math.floor(t * 2) % 2) : 1;
      dyn.push({ x: mx, y: d.y - 36, r: 30, c: SCREEN_LIGHT[mode] || '#7fc8ff', a: 0.42 * pulse });
    }
    P.keyboard(ctx, d.x, d.y);
    P.deskItems(ctx, d.x, d.y, d.seed, { occupied: !!a, t, mugColor: a ? a.look.mug : '#fff', steam: !!(p && p.steam), lights: dyn });
    if (!a) { P.chairRear(ctx, d.x, d.y, true); return; }
    if (p.facing === 'back') { this.drawActor(a, p, t, top); P.chairRear(ctx, d.x, d.y); }
    else { P.chairFrontBack(ctx, d.x, d.y); this.drawActor(a, p, t, top); }
  }

  drawActor(a, p, t, top) {
    const ctx = this.ctx;
    const dim = this.filter && !this.filter(a.w);
    const img = sprite(a.look, p.pose, p.frame || 0, p.expr || 'normal');
    const ax = Math.round(a.x), ay = Math.round(a.y);
    const x = ax - CX + (p.dx || 0), y = ay - FEET;
    const focus = this.hover === a.id || this.selected === a.id;
    if (focus) { ctx.fillStyle = this.selected === a.id ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.35)'; ctx.fillRect(ax - 7, ay - 1, 14, 2); ctx.fillRect(ax - 5, ay - 2, 10, 4); }
    if (dim) ctx.globalAlpha = 0.3;
    if (p.standing) P.shadow(ctx, ax - 6, ay - 1, 12, 2, 0.3);
    ctx.drawImage(img, x, y);
    ctx.globalAlpha = 1;
    a.hit = p.standing ? { x: ax - 8, y: ay - 32, w: 16, h: 32 } : { x: ax - 8, y: ay - 31, w: 16, h: 24 };
    if (!dim) {
      if (p.bubble) top.push(() => { a.bubbleHit = drawBubble(ctx, p.bubble, ax + 1, y + 1, t + a.look.phase, focus); });
      else a.bubbleHit = null;
      if (p.zzz) top.push(() => zzz(ctx, ax + 5, y + 6, t + a.look.phase));
      if (p.ball) top.push(() => { const h = Math.abs(Math.sin((t + a.look.phase) * 2.2)); P.R(ctx, ax + 6, y + 1 - Math.round(h * 12), 2, 2, '#f4f1e8'); P.R(ctx, ax + 6, y + 1 - Math.round(h * 12), 1, 1, '#ffffff'); });
      if (focus && !p.bubble) top.push(() => marker(ctx, ax, y - 1, t));
    } else a.bubbleHit = null;
    return p;
  }

  drawBoss(t, top, dyn) {
    const L = this.L, ctx = this.ctx, { x: bx, y: by } = L.boss;
    P.chairFrontBack(ctx, bx, by, true);
    const hasBoss = this.floor && this.floor.kind === 'project';
    const anyWork = hasBoss && this.floor.workers.some((w) => w.state === 'working');
    if (hasBoss && this.boss) {
      const blink = ((t * 1.1) % 5) < 0.14;
      const waiting = this.floor.workers.some((w) => w.state === 'question' || w.state === 'review');
      const pose = anyWork ? 'type' : waiting ? 'think' : 'read';
      const img = sprite(this.boss.look, pose, Math.floor(t * (anyWork ? 6 : 1)) % 2, blink ? 'blink' : anyWork ? 'normal' : waiting ? 'up' : 'down');
      const focus = this.hover === this.boss.id || this.selected === this.boss.id;
      if (focus) { ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(bx - 9, by - 1, 18, 2); }
      const y = by - FEET;
      ctx.drawImage(img, bx - CX, y);
      this.boss.hit = { x: bx - 9, y: by - 31, w: 18, h: 26 };
      this.boss.x = bx; this.boss.y = by;
      if (focus) top.push(() => marker(ctx, bx, y - 1, t));
    } else if (this.boss) this.boss.hit = null;
    P.bossDesk(ctx, bx, by, 78, t, { lights: dyn, active: anyWork, mugColor: this.boss ? this.boss.look.mug : '#e8574f' });
  }

  // ---------- labels (HTML, crisp text) ----------
  syncLabels() {
    if (!this.L) return;
    const s = this.scale, keep = new Set();
    const put = (id, text, x, y, state, maxW) => {
      keep.add(id);
      let el = this.labels.get(id);
      if (!el) { el = document.createElement('div'); el.className = 'lbl'; el.dataset.id = id; this.overlay.appendChild(el); this.labels.set(id, el); }
      if (el._t !== text || el._s !== state) { el.innerHTML = `<i class="dot ${state}"></i><span></span>`; el.lastChild.textContent = text; el._t = text; el._s = state; }
      el.style.left = x * s + 'px'; el.style.top = y * s + 'px'; el.style.maxWidth = maxW * s + 'px';
      el.classList.toggle('dim', !!(this.filter && state !== 'boss' && !this.filter(this.actors.get(id)?.w || {})));
      el.classList.toggle('sel', this.selected === id);
    };
    for (const a of this.actors.values()) {
      if (a.place !== 'desk') continue;
      const d = this.L.desks[a.deskIdx];
      if (d) put(a.id, a.w.title, d.x, d.y + 2, a.w.state, SW - 2);
    }
    if (this.floor && this.boss) {
      const b = this.L.boss;
      put(this.boss.id, this.floor.kind === 'project' ? this.floor.name : 'No boss: sessions outside projects', b.x, b.y + 16, 'boss', 150);
    }
    for (const [id, el] of this.labels) if (!keep.has(id)) { el.remove(); this.labels.delete(id); }
  }

  // ---------- picking ----------
  pick(px, py) {
    const x = px / this.scale, y = py / this.scale;
    const inside = (r) => r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
    const list = [...this.actors.values()].sort((a, b) => b.y - a.y);
    for (const a of list) if (inside(a.bubbleHit)) return a;
    for (const a of list) if (inside(a.hit)) return a;
    if (this.boss && inside(this.boss.hit)) return this.boss;
    return null;
  }

  // Where an actor is on screen (CSS px inside the stage), for tooltips and scrolling to it.
  screenPos(id) {
    const a = id && id.startsWith('boss:') ? this.boss : this.actors.get(id);
    if (!a || a.x == null) return null;
    return { x: a.x * this.scale, y: (a.y - 30) * this.scale };
  }
}

function zzz(ctx, x, y, t) {
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.8 + i / 3) % 1;
    const zx = x + Math.round(k * 6) + i, zy = y - Math.round(k * 12);
    ctx.globalAlpha = 1 - k;
    P.R(ctx, zx, zy, 3, 1, '#e8e8ff'); P.R(ctx, zx + 1, zy + 1, 1, 1, '#e8e8ff'); P.R(ctx, zx, zy + 2, 3, 1, '#e8e8ff');
  }
  ctx.globalAlpha = 1;
}

function marker(ctx, x, y, t) {
  const b = Math.round(Math.sin(t * 5));
  P.R(ctx, x - 3, y - 7 + b, 7, 1, '#2a1f33'); P.R(ctx, x - 3, y - 6 + b, 7, 1, '#ffffff'); P.R(ctx, x - 2, y - 5 + b, 5, 1, '#ffffff'); P.R(ctx, x - 1, y - 4 + b, 3, 1, '#ffffff'); P.R(ctx, x, y - 3 + b, 1, 1, '#ffffff');
}

function loadSeats(id) {
  try { const j = JSON.parse(localStorage.getItem('hq.seats.' + id) || '{}'); return { d: j.d || {}, s: j.s || {} }; } catch { return { d: {}, s: {} }; }
}
function saveSeats(id, s) { try { localStorage.setItem('hq.seats.' + id, JSON.stringify(s)); } catch {} }

export { textWidth, drawText, rng };
