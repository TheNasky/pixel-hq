// Rooms, furniture and props, drawn with rectangles at logical resolution in a 3/4 view.
// Light comes from the top left: tops and left edges are lighter, right and bottom edges darker.
// Things that give off light push an entry into `lights` so the lighting pass can glow them.
import { rng, mix } from './sprites.js';
import { drawText, drawIcon, textWidth } from './font.js';

export const R = (ctx, x, y, w, h, c) => { if (w <= 0 || h <= 0) return; ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
const P1 = (ctx, x, y, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); };
export const INK = '#2a1f33';
const edge = (c, k = 0.45) => mix(c, INK, k);

// A soft flat shadow on the floor.
export function shadow(ctx, x, y, w, h = 3, a = 0.22) {
  ctx.fillStyle = `rgba(40,22,48,${a})`;
  if (h <= 2) { ctx.fillRect(x + 1, y, w - 2, h); return; }
  ctx.fillRect(x + 2, y, w - 4, h); ctx.fillRect(x, y + 1, w, h - 2);
}

// A shaded blob (leaves, clouds, fruit). pal = [light, mid, dark].
function blob(ctx, cx, cy, rx, ry, pal) {
  for (let dy = -ry; dy <= ry; dy++) for (let dx = -rx; dx <= rx; dx++) {
    const d = (dx * dx) / (rx * rx + 0.6) + (dy * dy) / (ry * ry + 0.6);
    if (d > 1) continue;
    const l = dx / (rx + 0.5) + dy / (ry + 0.5);
    P1(ctx, cx + dx, cy + dy, l < -0.55 ? pal[0] : (d > 0.6 && l > 0.25) ? pal[2] : pal[1]);
  }
}

// ---------- sky ----------
// Follows the local clock. `ambient` is how bright the room is without its lamps.
export function skyFor(date = new Date()) {
  const h = date.getHours() + date.getMinutes() / 60;
  if (h >= 6 && h < 8) return { name: 'dawn', top: '#6272b4', mid: '#e7a0b4', low: '#ffd8a0', city: ['#5d5f8f', '#3d3e6a'], lit: 0.3, stars: 0.2, sun: [0.8, 0.72, '#fff0c0'], ambient: '#cdbfcc' };
  if (h >= 8 && h < 17) return { name: 'day', top: '#4fa3ea', mid: '#86c6f2', low: '#d6eefb', city: ['#93acd0', '#7390b8'], lit: 0.02, stars: 0, sun: [0.82, 0.22, '#fffbe2'], ambient: '#e9e2da' };
  if (h >= 17 && h < 20) return { name: 'dusk', top: '#3b2f72', mid: '#b4578d', low: '#ffa070', city: ['#4a3466', '#2e2248'], lit: 0.5, stars: 0.25, sun: [0.18, 0.85, '#ffc98a'], ambient: '#b8a3b9' };
  return { name: 'night', top: '#0b1030', mid: '#1b2160', low: '#3a3384', city: ['#272a50', '#171936'], lit: 0.6, stars: 1, moon: [0.78, 0.28], ambient: '#7a779e' };
}

// ---------- walls and floors ----------
const THEME = {
  boss: { cap: '#3a2b3e', capHi: '#5c4762', wall: '#2e5b62', wallHi: '#356770', wallLo: '#244a50', pattern: 'stripes', wain: '#714631', wainHi: '#8f5d42', wainLo: '#563421', base: '#3b261c' },
  cafe: { cap: '#3a2b3e', capHi: '#5c4762', wall: '#f3e5cb', wallHi: '#faf0dc', wallLo: '#e2d0b0', pattern: 'dots', wain: '#7eaa90', wainHi: '#9dc6ac', wainLo: '#618b74', base: '#4a3628' },
  hall: { cap: '#3a2b3e', capHi: '#5c4762', wall: '#a99cbb', wallHi: '#b8adc8', wallLo: '#9285a5', pattern: 'none', wain: '#6b5d7c', wainHi: '#807294', wainLo: '#544a63', base: '#3b2e40' },
};
const WAIN_H = 13;

// A back wall seen face on, with its thickness (cap) on top.
export function backWall(ctx, x, y, w, h, theme) {
  const T = THEME[theme];
  R(ctx, x, y, w, 4, T.cap); R(ctx, x, y + 3, w, 1, T.capHi);
  R(ctx, x, y + 4, w, h - 4, T.wall);
  if (T.pattern === 'stripes') for (let xx = x + 3; xx < x + w; xx += 8) R(ctx, xx, y + 4, 2, h - 4 - WAIN_H, T.wallHi);
  if (T.pattern === 'dots') for (let yy = y + 9, i = 0; yy < y + h - WAIN_H - 2; yy += 5, i++) for (let xx = x + (i % 2 ? 4 : 1); xx < x + w; xx += 7) P1(ctx, xx, yy, T.wallLo);
  R(ctx, x, y + 4, w, 2, T.wallLo);
  const wy = y + h - WAIN_H;
  R(ctx, x, wy, w, WAIN_H, T.wain); R(ctx, x, wy, w, 1, T.wainHi); R(ctx, x, wy + 1, w, 1, T.wainLo);
  for (let xx = x + 5; xx < x + w - 14; xx += 18) {
    R(ctx, xx, wy + 4, 13, 1, T.wainLo); R(ctx, xx, wy + 4, 1, WAIN_H - 7, T.wainLo);
    R(ctx, xx + 1, wy + WAIN_H - 4, 13, 1, T.wainHi); R(ctx, xx + 13, wy + 5, 1, WAIN_H - 8, T.wainHi);
  }
  R(ctx, x, y + h - 2, w, 2, T.base);
  ctx.fillStyle = 'rgba(40,22,48,0.22)'; ctx.fillRect(x, y + h, w, 2); // contact shadow on the floor
}

// The top of a wall seen from above (side walls, wall ends).
export function wallCap(ctx, x, y, w, h) { R(ctx, x, y, w, h, '#3a2b3e'); R(ctx, x, y, 1, h, '#5c4762'); }

const WOOD = {
  oak: { tones: ['#d9a46b', '#cf9a63', '#c58f5a', '#d39e66', '#cb955e'], seam: '#9f6b41', gap: '#b07b4c', grain: '#bf8955' },
  walnut: { tones: ['#8e5d3f', '#855639', '#7c5035', '#895a3c'], seam: '#5c3825', gap: '#6a422f', grain: '#76492f' },
};
export function woodFloor(ctx, x, y, w, h, kind, seed) {
  const P = WOOD[kind]; const r = rng(seed);
  for (let yy = y; yy < y + h; yy += 5) {
    const ph = Math.min(5, y + h - yy);
    let xx = x - Math.floor(r() * 30);
    while (xx < x + w) {
      const len = 22 + Math.floor(r() * 28);
      const a = Math.max(x, xx), b = Math.min(x + w, xx + len);
      R(ctx, a, yy, b - a, ph, P.tones[Math.floor(r() * P.tones.length)]);
      if (xx >= x) R(ctx, xx, yy, 1, ph - 1, P.seam);
      if (r() < 0.6 && b - a > 12) { const gx = a + 3 + Math.floor(r() * (b - a - 11)); R(ctx, gx, yy + 1 + Math.floor(r() * 2), 4 + Math.floor(r() * 4), 1, P.grain); }
      xx += len;
    }
    R(ctx, x, yy + ph - 1, w, 1, P.gap);
  }
}

export function tileFloor(ctx, x, y, w, h, a, b, grout) {
  R(ctx, x, y, w, h, grout);
  const TW = 10, TH = 8;
  for (let yy = y, i = 0; yy < y + h; yy += TH, i++) for (let xx = x, j = 0; xx < x + w; xx += TW, j++) {
    const c = (i + j) % 2 ? a : b;
    const tw = Math.min(TW - 1, x + w - xx), th = Math.min(TH - 1, y + h - yy);
    R(ctx, xx, yy, tw, th, c); R(ctx, xx, yy, tw, 1, mix(c, '#ffffff', 0.3)); R(ctx, xx, yy + th - 1, tw, 1, mix(c, '#000000', 0.06));
  }
}

export function runner(ctx, x, y, w, h) {
  R(ctx, x, y, w, h, '#7c3040'); R(ctx, x + 1, y, 1, h, '#c9a057'); R(ctx, x + w - 2, y, 1, h, '#c9a057');
  R(ctx, x, y, 1, h, '#5e2230'); R(ctx, x + w - 1, y, 1, h, '#5e2230');
  for (let yy = y + 3; yy < y + h - 4; yy += 9) {
    const cx = x + Math.floor(w / 2);
    P1(ctx, cx, yy, '#c9a057'); R(ctx, cx - 1, yy + 1, 3, 1, '#a3485a'); R(ctx, cx - 2, yy + 2, 5, 1, '#c9a057'); R(ctx, cx - 1, yy + 3, 3, 1, '#a3485a'); P1(ctx, cx, yy + 4, '#c9a057');
  }
}

export function rug(ctx, x, y, w, h, kind = 'red') {
  const K = kind === 'red'
    ? { edge: '#5a1f2c', field: '#8e2f40', band: '#c9a057', inner: '#a63f50', motif: '#e0b868', dark: '#6e2433' }
    : { edge: '#26475a', field: '#3a6a7e', band: '#e8d6a8', inner: '#4d8296', motif: '#f0e2bc', dark: '#2e5568' };
  shadow(ctx, x + 1, y + h - 1, w, 2, 0.15);
  R(ctx, x, y, w, h, K.edge); R(ctx, x + 1, y + 1, w - 2, h - 2, K.band); R(ctx, x + 2, y + 2, w - 4, h - 4, K.field);
  R(ctx, x + 4, y + 4, w - 8, h - 8, K.inner); R(ctx, x + 5, y + 5, w - 10, h - 10, K.field);
  for (let xx = x + 3; xx < x + w - 3; xx += 4) { P1(ctx, xx, y + 3, K.motif); P1(ctx, xx + 2, y + h - 4, K.motif); }
  const cx = x + Math.floor(w / 2), cy = y + Math.floor(h / 2), rr = Math.min(Math.floor(h / 2) - 6, 9);
  for (let d = 0; d <= rr; d++) { R(ctx, cx - (rr - d) * 2, cy - d, (rr - d) * 4 + 1, 1, d % 2 ? K.dark : K.inner); R(ctx, cx - (rr - d) * 2, cy + d, (rr - d) * 4 + 1, 1, d % 2 ? K.dark : K.inner); }
  P1(ctx, cx, cy, K.motif); R(ctx, cx - 2, cy, 5, 1, K.motif);
  for (let xx = x + 1; xx < x + w - 1; xx += 2) { P1(ctx, xx, y - 1, K.band); P1(ctx, xx, y + h, K.band); }
}

// The glass wall at the front of the boss office, shown cut away so you can see in.
export function partition(ctx, x, y, w, gapX, gapW) {
  for (let xx = x; xx < x + w; xx++) {
    if (xx >= gapX && xx < gapX + gapW) continue;
    R(ctx, xx, y, 1, 5, 'rgba(178,226,255,0.32)');
    P1(ctx, xx, y, '#e9f6ff');
    P1(ctx, xx, y + 4, '#5f6b86');
  }
  for (let xx = x; xx < x + w; xx += 30) if (!(xx >= gapX - 2 && xx < gapX + gapW)) { R(ctx, xx, y - 1, 2, 7, '#8e94ab'); P1(ctx, xx, y - 1, '#c9cede'); }
  R(ctx, gapX - 2, y - 3, 2, 9, '#8e94ab'); R(ctx, gapX + gapW, y - 3, 2, 9, '#8e94ab');
}

// ---------- windows ----------
export function windowPane(ctx, x, y, w, h, sky, seed, { curtains = null, frame = '#eee6d8', lights = null } = {}) {
  const r = rng(seed);
  R(ctx, x - 3, y - 3, w + 6, h + 6, edge(frame, 0.7));
  R(ctx, x - 2, y - 2, w + 4, h + 4, frame); R(ctx, x - 2, y - 2, w + 4, 1, mix(frame, '#ffffff', 0.5));
  for (let yy = 0; yy < h; yy++) {
    const k = yy / Math.max(1, h - 1);
    R(ctx, x, y + yy, w, 1, k < 0.6 ? mix(sky.top, sky.mid, k / 0.6) : mix(sky.mid, sky.low, (k - 0.6) / 0.4));
  }
  if (sky.stars) for (let i = 0; i < w * 0.35 * sky.stars; i++) { const sx = x + Math.floor(r() * w), sy = y + Math.floor(r() * h * 0.55); P1(ctx, sx, sy, r() < 0.3 ? '#ffffff' : '#b9b8f0'); }
  if (sky.moon) { const mx = x + Math.floor(w * sky.moon[0]), my = y + Math.floor(h * sky.moon[1]); blob(ctx, mx, my, 3, 3, ['#ffffff', '#f4f0d8', '#d8d2b0']); P1(ctx, mx + 1, my - 1, '#d8d2b0'); P1(ctx, mx - 1, my + 1, '#e2dcc0'); }
  if (sky.sun) {
    const sx = x + Math.floor(w * sky.sun[0]), sy = y + Math.floor(h * sky.sun[1]);
    ctx.fillStyle = 'rgba(255,250,220,0.35)'; ctx.fillRect(sx - 5, sy - 3, 11, 7); ctx.fillRect(sx - 3, sy - 5, 7, 11);
    blob(ctx, sx, sy, 3, 3, ['#ffffff', sky.sun[2], sky.sun[2]]);
  }
  if (sky.name === 'day' || sky.name === 'dawn') for (let i = 0; i < Math.max(1, Math.floor(w / 40)); i++) {
    const cx = x + 6 + Math.floor(r() * Math.max(1, w - 18)), cy = y + 3 + Math.floor(r() * h * 0.3);
    const cp = sky.name === 'day' ? ['#ffffff', '#f2f8ff', '#cfe3f5'] : ['#fff1f0', '#f6c9d0', '#d99aac'];
    blob(ctx, cx, cy + 1, 5, 2, cp); blob(ctx, cx + 3, cy - 1, 3, 2, cp); blob(ctx, cx - 3, cy, 3, 2, cp);
  }
  // skyline: far, then near with windows
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  [[0, sky.city[0]], [1, sky.city[1]]].forEach(([layer, col]) => {
    let xx = x - Math.floor(r() * 6);
    while (xx < x + w) {
      const bw = 6 + Math.floor(r() * 9);
      const bh = Math.floor(h * (layer ? 0.18 : 0.38) + r() * h * (layer ? 0.32 : 0.28));
      const top = y + h - bh;
      R(ctx, xx, top, bw, bh, col);
      R(ctx, xx, top, 1, bh, mix(col, '#ffffff', 0.08));
      if (!layer && r() < 0.3) R(ctx, xx + Math.floor(bw / 2), top - 3, 1, 3, col);
      if (layer && r() < 0.25) { R(ctx, xx + 1, top - 2, 3, 2, col); }
      if (layer) for (let wy = top + 2; wy < y + h - 1; wy += 3) for (let wx = xx + 1; wx < xx + bw - 1; wx += 2) {
        if (r() < sky.lit) P1(ctx, wx, wy, r() < 0.75 ? '#ffd27a' : '#9fe0ff');
        else if (sky.name === 'day' && r() < 0.35) P1(ctx, wx, wy, mix(col, '#d8ecff', 0.35));
      }
      xx += bw + (layer ? 1 : 0);
    }
  });
  ctx.restore();
  // glass glints
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  for (let i = 0; i < 2; i++) { const gx = x + 4 + i * 9 + Math.floor(w * 0.1); for (let k = 0; k < Math.min(h, 10); k++) ctx.fillRect(gx + k, y + h - 1 - k * 2, 2, 2); }
  // mullions and transom
  const n = Math.max(1, Math.round(w / 28));
  for (let i = 1; i < n; i++) { const mx = x + Math.round((w * i) / n) - 1; R(ctx, mx, y, 2, h, frame); R(ctx, mx + 1, y, 1, h, edge(frame, 0.2)); }
  R(ctx, x, y + Math.floor(h * 0.34), w, 1, frame);
  // sill
  R(ctx, x - 4, y + h + 2, w + 8, 2, mix(frame, '#ffffff', 0.3)); R(ctx, x - 4, y + h + 4, w + 8, 1, edge(frame, 0.35));
  if (curtains) {
    const [c0, c1, c2] = curtains;
    for (const side of [0, 1]) {
      const cx0 = side ? x + w - 4 : x - 7;
      for (let k = 0; k < 11; k++) R(ctx, cx0 + k, y - 5, 1, h + 9 - (k % 3 === 0 ? 0 : 1), [c0, c1, c1, c2][k % 4]);
      R(ctx, cx0 + 2, y + Math.floor(h * 0.6), 7, 2, '#d8a657');
    }
    R(ctx, x - 9, y - 7, w + 18, 2, '#5a3a2a'); P1(ctx, x - 10, y - 7, '#d8a657'); P1(ctx, x + w + 9, y - 7, '#d8a657');
  }
  if (lights) {
    const day = sky.name === 'day';
    lights.push({ x: x + w / 2, y: y + h + 20, r: Math.max(40, w * 0.6), ry: 0.5, c: day ? '#fff6dc' : sky.name === 'night' ? '#5e6ab8' : '#ffc89a', a: day ? 0.55 : 0.25 });
  }
}

// ---------- wall decor ----------
export function bookshelf(ctx, x, yF, w, h, seed) {
  const r = rng(seed);
  const wood = ['#8f5d42', '#714631', '#563421'];
  shadow(ctx, x - 1, yF - 2, w + 4, 3);
  R(ctx, x - 1, yF - h - 1, w + 2, h + 1, edge(wood[2], 0.5));
  R(ctx, x, yF - h, w, h, wood[1]); R(ctx, x, yF - h, w, 2, wood[0]); R(ctx, x, yF - h, 1, h, wood[0]);
  R(ctx, x + 2, yF - h + 3, w - 4, h - 6, '#3a2418');
  const cols = ['#e8574f', '#4f8fe6', '#f2c94a', '#5cc06b', '#dc68ae', '#f4f1e8', '#f28f3f', '#7b68dd', '#3fb9a8', '#c9a47a'];
  for (let sy = yF - h + 3; sy < yF - 6; sy += 10) {
    let bx = x + 2;
    while (bx < x + w - 3) {
      const roll = r();
      if (roll < 0.1 && bx < x + w - 8) { // a little plant or trophy
        if (r() < 0.5) { R(ctx, bx, sy + 6, 4, 3, '#e98b62'); blob(ctx, bx + 2, sy + 4, 2, 2, ['#8fd17a', '#5aa95b', '#3c7f48']); }
        else { R(ctx, bx + 1, sy + 3, 3, 3, '#f2c94a'); R(ctx, bx + 2, sy + 6, 1, 2, '#c49e30'); R(ctx, bx, sy + 8, 5, 1, '#c49e30'); P1(ctx, bx + 1, sy + 3, '#fff0a6'); }
        bx += 6; continue;
      }
      const bw = 2 + Math.floor(r() * 2), bh = 6 + Math.floor(r() * 3), c = cols[Math.floor(r() * cols.length)];
      const lean = roll > 0.93;
      R(ctx, bx, sy + 9 - bh, bw, bh, c); R(ctx, bx, sy + 9 - bh, 1, bh, mix(c, '#ffffff', 0.3)); R(ctx, bx + bw - 1, sy + 9 - bh, 1, bh, edge(c, 0.3));
      R(ctx, bx, sy + 11 - bh, bw, 1, mix(c, '#ffffff', 0.5));
      bx += bw + (lean ? 1 : 0) + (r() < 0.12 ? 2 : 0);
    }
    R(ctx, x + 1, sy + 9, w - 2, 1, wood[0]); R(ctx, x + 1, sy + 10, w - 2, 1, wood[2]);
  }
}

export function framed(ctx, x, y, w, h, kind, seed) {
  const r = rng(seed);
  R(ctx, x - 2, y - 2, w + 4, h + 4, '#3a2418'); R(ctx, x - 1, y - 1, w + 2, h + 2, '#c9a057'); P1(ctx, x - 1, y - 1, '#f0d08a');
  if (kind === 'landscape') {
    for (let yy = 0; yy < h; yy++) R(ctx, x, y + yy, w, 1, mix('#7fb8e8', '#f6d7a8', yy / h));
    blob(ctx, x + Math.floor(w * 0.7), y + 3, 2, 2, ['#fff8d0', '#ffe08a', '#f2c94a']);
    for (let xx = 0; xx < w; xx++) { const hh = Math.floor(3 + Math.sin(xx * 0.5 + seed) * 2 + h * 0.25); R(ctx, x + xx, y + h - hh, 1, hh, xx % 7 < 4 ? '#5aa95b' : '#4b8f50'); }
  } else if (kind === 'diploma') {
    R(ctx, x, y, w, h, '#f7f0dc'); R(ctx, x + 2, y + 2, w - 4, 1, '#3a3a4a'); R(ctx, x + 3, y + 4, w - 6, 1, '#9a9aa8'); R(ctx, x + 3, y + 6, w - 8, 1, '#9a9aa8');
    blob(ctx, x + w - 4, y + h - 3, 2, 2, ['#ff8e80', '#e0564d', '#a83a36']);
  } else if (kind === 'chart') {
    R(ctx, x, y, w, h, '#f4f1e8');
    [3, 5, 4, 7, 9].forEach((b, i) => R(ctx, x + 2 + i * 3, y + h - 1 - b, 2, b, i === 4 ? '#5cc06b' : '#4f8fe6'));
  } else { // abstract
    R(ctx, x, y, w, h, '#f4f1e8');
    blob(ctx, x + Math.floor(w / 3), y + Math.floor(h / 2), 3, 3, ['#ff9fd4', '#dc68ae', '#ad4a88']);
    R(ctx, x + Math.floor(w / 2), y + 2, Math.floor(w / 3), h - 4, '#4f8fe6'); R(ctx, x + 2, y + h - 3, w - 4, 1, '#f2c94a');
    if (r() < 0.5) P1(ctx, x + 2, y + 2, '#e8574f');
  }
}

export function poster(ctx, x, y, kind) {
  const w = 16, h = 21;
  R(ctx, x - 1, y - 1, w + 2, h + 2, 'rgba(40,22,48,0.25)');
  if (kind === 'ship') {
    R(ctx, x, y, w, h, '#ff8a5c'); R(ctx, x, y + 13, w, 8, '#3a2f6a');
    blob(ctx, x + 8, y + 6, 4, 4, ['#fff4c0', '#ffd34d', '#e8a92e']);
    R(ctx, x + 6, y + 9, 4, 6, '#f4f1e8'); P1(ctx, x + 7, y + 11, '#4f8fe6'); R(ctx, x + 5, y + 13, 1, 2, '#e8574f'); R(ctx, x + 10, y + 13, 1, 2, '#e8574f');
    drawText(ctx, 'SHIP', x + 1, y + 16, '#ffd34d', 0);
  } else {
    R(ctx, x, y, w, h, '#2f6f8f');
    for (let i = 0; i < 4; i++) R(ctx, x + 3, y + 4 + i * 3, 10 - i * 2, 1, '#9fe8c8');
    R(ctx, x + 2, y + 15, 12, 4, '#f2c94a'); drawText(ctx, 'GO', x + 3, y + 14, '#2a1f33', 0);
  }
  P1(ctx, x, y, '#cfc8d6'); P1(ctx, x + w - 1, y, '#cfc8d6');
}

export function wallClock(ctx, x, y, date = new Date()) {
  blob(ctx, x, y, 5, 5, ['#4a3a4e', '#3a2b3e', '#2a1f33']);
  blob(ctx, x, y, 4, 4, ['#ffffff', '#f6f1e6', '#e0d8c8']);
  for (const [dx, dy] of [[0, -3], [3, 0], [0, 3], [-3, 0]]) P1(ctx, x + dx, y + dy, '#8a8098');
  const hand = (a, len, c) => { for (let i = 1; i <= len; i++) P1(ctx, x + Math.round(Math.sin(a) * i), y - Math.round(Math.cos(a) * i), c); };
  const m = date.getMinutes(), hh = (date.getHours() % 12) + m / 60;
  hand((hh / 12) * Math.PI * 2, 2, INK); hand((m / 60) * Math.PI * 2, 3, '#d8403a');
  P1(ctx, x, y, INK);
}

export function whiteboard(ctx, x, y, w, h, seed) {
  const r = rng(seed);
  R(ctx, x - 2, y - 2, w + 4, h + 4, '#8d899c'); R(ctx, x - 1, y - 1, w + 2, h + 2, '#c9c5d6'); R(ctx, x, y, w, h, '#fbfbfd');
  for (let i = 0; i < 3; i++) { R(ctx, x + 3, y + 3 + i * 4, 2, 2, ['#5cc06b', '#5cc06b', '#e8574f'][i]); R(ctx, x + 7, y + 4 + i * 4, 6 + Math.floor(r() * 8), 1, '#7d7990'); }
  const gx = x + Math.floor(w * 0.55);
  for (let k = 0; k < w * 0.4; k++) P1(ctx, gx + k, y + h - 4 - Math.floor(k * 0.4 + Math.sin(k) * 1.5), '#4f8fe6');
  R(ctx, gx, y + 2, 1, h - 5, '#9a96ad'); R(ctx, gx, y + h - 3, Math.floor(w * 0.4), 1, '#9a96ad');
  for (let i = 0; i < 3; i++) { const nx = x + 3 + i * 6; R(ctx, nx, y + h - 6, 4, 4, ['#ffe27a', '#ff9fd4', '#9fe8c8'][i]); }
  R(ctx, x + 4, y + h + 2, w - 8, 2, '#a7a3b5'); R(ctx, x + 6, y + h + 1, 3, 1, '#e8574f'); R(ctx, x + 10, y + h + 1, 3, 1, '#4f8fe6');
}

export function sign(ctx, x, y, text, bg = '#3a2b3e', fg = '#ffd27a') {
  const tw = textWidth(text);
  R(ctx, x - 3, y - 3, tw + 6, 13, edge(bg, 0.5)); R(ctx, x - 2, y - 2, tw + 4, 11, bg);
  drawText(ctx, text, x, y, fg);
}

// Neon sign: glows, and now and then flickers.
export function neon(ctx, x, y, text, t, lights) {
  const tw = textWidth(text);
  R(ctx, x - 4, y - 4, tw + 8, 15, '#2a1f33'); R(ctx, x - 3, y - 3, tw + 6, 13, '#3a2b3e');
  const flick = Math.sin(t * 37) > 0.97 || (t % 11) < 0.12;
  const on = flick ? '#a65577' : '#ff7ab8';
  drawText(ctx, text, x + 1, y + 1, 'rgba(255,90,170,0.35)');
  drawText(ctx, text, x, y, on);
  if (lights && !flick) lights.push({ x: x + tw / 2, y: y + 3, r: 34, c: '#ff5cae', a: 0.5 });
}

// ---------- plants ----------
const LEAF = [['#9ad98a', '#5cac60', '#3c7f48'], ['#b6de78', '#76b24d', '#4f873a'], ['#8fdcaf', '#4fa67b', '#357a5b']];
const POTS = [['#f0997a', '#d8744f', '#ad5638'], ['#f7f3ea', '#ddd5c5', '#b1a893'], ['#5d5d74', '#45455a', '#2f2f40'], ['#8fcfc0', '#5aa898', '#3e7f72']];
function pot(ctx, x, yF, w, h, p) {
  const x0 = x - Math.floor(w / 2);
  R(ctx, x0, yF - h + 2, w, h - 2, p[1]); R(ctx, x0, yF - h + 2, 2, h - 2, p[0]); R(ctx, x0 + w - 2, yF - h + 2, 2, h - 2, p[2]);
  R(ctx, x0 + 1, yF - 1, w - 2, 1, p[2]);
  R(ctx, x0 - 1, yF - h, w + 2, 2, p[0]); R(ctx, x0 - 1, yF - h + 1, w + 2, 1, p[1]);
  R(ctx, x0 - 1, yF - h - 1, w + 2, 1, '#4a3428');
}
export function plant(ctx, x, yF, kind, seed) {
  const r = rng(seed);
  const L = LEAF[Math.floor(r() * LEAF.length)], p = POTS[Math.floor(r() * POTS.length)];
  if (kind === 'tall') {
    shadow(ctx, x - 9, yF - 2, 18, 3);
    pot(ctx, x, yF, 12, 11, p);
    R(ctx, x - 1, yF - 26, 1, 15, L[2]); R(ctx, x + 2, yF - 20, 1, 9, L[2]); R(ctx, x - 4, yF - 18, 1, 7, L[2]);
    for (const [dx, dy, rx, ry] of [[-7, -15, 4, 3], [6, -17, 4, 3], [-6, -24, 5, 4], [5, -27, 5, 4], [-1, -33, 4, 4], [1, -20, 4, 3], [-3, -29, 3, 3], [7, -33, 3, 3]]) blob(ctx, x + dx, yF + dy, rx, ry, L);
    for (const [dx, dy] of [[-6, -24], [5, -27], [-1, -33]]) { P1(ctx, x + dx, yF + dy, L[2]); P1(ctx, x + dx + 1, yF + dy + 1, L[2]); }
  } else if (kind === 'bush') {
    shadow(ctx, x - 8, yF - 2, 16, 3);
    pot(ctx, x, yF, 10, 8, p);
    for (const [dx, dy, rx, ry] of [[-4, -11, 4, 3], [4, -12, 4, 3], [0, -15, 4, 4], [-2, -18, 3, 3], [3, -17, 3, 2]]) blob(ctx, x + dx, yF + dy, rx, ry, L);
    for (let i = 0; i < 4; i++) P1(ctx, x - 4 + Math.floor(r() * 9), yF - 17 + Math.floor(r() * 7), '#ff9fd4');
  } else if (kind === 'snake') {
    shadow(ctx, x - 6, yF - 2, 12, 3);
    pot(ctx, x, yF, 9, 8, p);
    for (const [dx, hh] of [[-3, 12], [-1, 17], [1, 14], [3, 10], [0, 9]]) { R(ctx, x + dx, yF - 8 - hh, 2, hh, L[1]); R(ctx, x + dx, yF - 8 - hh, 1, hh, L[0]); P1(ctx, x + dx + 1, yF - 8 - hh, L[2]); R(ctx, x + dx + 1, yF - 6 - Math.floor(hh / 2), 1, 2, '#e8e28a'); }
  } else { // small desk plant / succulent
    R(ctx, x - 2, yF - 3, 5, 3, p[1]); R(ctx, x - 2, yF - 3, 5, 1, p[0]); P1(ctx, x + 2, yF - 2, p[2]);
    blob(ctx, x, yF - 5, 2, 2, L); P1(ctx, x - 2, yF - 7, L[0]); P1(ctx, x + 2, yF - 7, L[1]); P1(ctx, x, yF - 8, L[0]);
  }
}

// ---------- open-floor extras ----------
export function waterCooler(ctx, x, yF, t) {
  shadow(ctx, x - 6, yF - 2, 12, 3);
  R(ctx, x - 5, yF - 18, 10, 18, '#e8eaf2'); R(ctx, x - 5, yF - 18, 2, 18, '#ffffff'); R(ctx, x + 3, yF - 18, 2, 18, '#b9bccb');
  R(ctx, x - 5, yF - 1, 10, 1, '#9b9eb0');
  R(ctx, x - 3, yF - 13, 6, 4, '#4a4a5e'); P1(ctx, x - 2, yF - 12, '#e8574f'); P1(ctx, x + 1, yF - 12, '#4f8fe6');
  R(ctx, x - 4, yF - 29, 8, 11, '#8fd8ff'); R(ctx, x - 4, yF - 29, 2, 11, '#c4ecff'); R(ctx, x + 2, yF - 29, 2, 11, '#5fb0e0');
  R(ctx, x - 3, yF - 30, 6, 1, '#5fb0e0');
  const b = Math.floor(t * 0.7) % 9; P1(ctx, x, yF - 20 - b, '#e6f8ff');
}

export function printer(ctx, x, yF, t) {
  shadow(ctx, x - 12, yF - 2, 24, 3);
  // cabinet
  R(ctx, x - 11, yF - 12, 22, 12, '#c9c5d6'); R(ctx, x - 11, yF - 12, 22, 1, '#e4e1ec'); R(ctx, x - 11, yF - 1, 22, 1, '#8d899c');
  R(ctx, x - 9, yF - 9, 18, 3, '#b3afc2'); R(ctx, x - 2, yF - 8, 4, 1, '#8d899c');
  // printer
  R(ctx, x - 10, yF - 22, 20, 10, '#eeecf3'); R(ctx, x - 10, yF - 22, 20, 2, '#ffffff'); R(ctx, x + 8, yF - 22, 2, 10, '#c9c5d6');
  R(ctx, x - 7, yF - 25, 14, 3, '#5d5d74'); R(ctx, x - 6, yF - 28, 12, 3, '#ffffff');
  R(ctx, x + 3, yF - 19, 4, 2, '#3a3a4a'); P1(ctx, x + 4, yF - 18, Math.floor(t * 1.3) % 2 ? '#5cc06b' : '#2f6a3f');
  const pp = (t * 0.4) % 1; if (pp < 0.5) R(ctx, x - 5, yF - 15 + Math.floor(pp * 6), 10, 2, '#ffffff');
}

export function cabinet(ctx, x, yF) {
  shadow(ctx, x - 1, yF - 2, 16, 3);
  R(ctx, x, yF - 24, 14, 24, '#7f8aa8'); R(ctx, x, yF - 24, 14, 2, '#a3adc8'); R(ctx, x, yF - 24, 1, 24, '#a3adc8'); R(ctx, x + 13, yF - 24, 1, 24, '#5f6986');
  for (let i = 0; i < 3; i++) { R(ctx, x + 2, yF - 21 + i * 7, 10, 6, '#8e99b8'); R(ctx, x + 5, yF - 19 + i * 7, 4, 1, '#d8dcea'); R(ctx, x + 2, yF - 16 + i * 7, 10, 1, '#5f6986'); }
  plant(ctx, x + 7, yF - 24, 'small', x * 3);
}

// ---------- workstations ----------
// Every station is described by its seat's floor point (sx, sy). The desk is 48 wide, pods of
// two share one desk with a divider. Rows of the desk (relative to sy):
//   -39..-26 privacy panel, -25..-14 desk top, -13..-11 front lip, -10..-1 knee space,
//   -47..-31 monitor (stands behind the sitter's head).
export function deskSegment(ctx, sx, sy, ends, seed) {
  const r = rng(seed);
  const x0 = sx - 24, w = 48;
  // privacy panel
  R(ctx, x0, sy - 39, w, 14, '#5d7898'); R(ctx, x0, sy - 37, w, 1, '#6f8aab');
  for (let yy = sy - 35; yy < sy - 26; yy += 3) for (let xx = x0 + ((yy - sy) % 2 ? 1 : 3); xx < x0 + w; xx += 4) P1(ctx, xx, yy, '#536d8c');
  R(ctx, x0, sy - 40, w, 2, '#dfe3ec'); R(ctx, x0, sy - 40, w, 1, '#f4f6fa'); R(ctx, x0, sy - 26, w, 1, '#46607c');
  // desk top
  R(ctx, x0, sy - 25, w, 12, '#efd7ab'); R(ctx, x0, sy - 25, w, 1, '#d8bb8a');
  for (let i = 0; i < 3; i++) R(ctx, x0 + 3 + Math.floor(r() * 30), sy - 23 + Math.floor(r() * 9), 6 + Math.floor(r() * 8), 1, '#e4c999');
  // front lip and knee space
  R(ctx, x0, sy - 13, w, 1, '#fbe9c8'); R(ctx, x0, sy - 12, w, 2, '#c99f6b');
  R(ctx, x0, sy - 10, w, 8, '#3f3346'); R(ctx, x0 + 3, sy - 10, w - 6, 4, '#54465c'); R(ctx, x0 + 3, sy - 6, w - 6, 1, '#47394e');
  const leg = (lx) => { R(ctx, lx, sy - 10, 2, 9, '#c4c0d1'); P1(ctx, lx + 1, sy - 10, '#ffffff'); R(ctx, lx + 1, sy - 9, 1, 8, '#8d899c'); R(ctx, lx - 1, sy - 2, 4, 1, '#8d899c'); };
  if (ends.l) leg(x0); if (ends.r) leg(x0 + w - 2);
  if (!ends.r) { // divider between the two desks of a pod
    R(ctx, x0 + w - 1, sy - 40, 2, 27, '#dfe3ec'); R(ctx, x0 + w, sy - 40, 1, 27, '#a9aec2');
  }
  if (ends.l) { R(ctx, x0 - 1, sy - 40, 1, 31, edge('#5d7898', 0.6)); }
  if (ends.r) { R(ctx, x0 + w, sy - 40, 1, 31, edge('#5d7898', 0.6)); }
  shadow(ctx, x0 + 1, sy - 2, w - 2, 2, 0.18);
}

const CODE_COLS = ['#7ee0a0', '#86cfff', '#ffd27a', '#d9a0ff', '#ff9a8a', '#e6e6f0'];
export function monitor(ctx, cx, sy, mode, t, seed, small = false) {
  const w = small ? 16 : 24, h = small ? 12 : 16;
  const x = cx - Math.floor(w / 2), y = small ? sy - 42 : sy - 47;
  R(ctx, cx - 1, y + h, 2, (sy - 26) - (y + h), '#7d7990'); P1(ctx, cx - 1, y + h, '#a3a0b5');
  R(ctx, cx - 5, sy - 26, 10, 2, '#7d7990'); R(ctx, cx - 5, sy - 26, 10, 1, '#a3a0b5');
  R(ctx, x - 1, y - 1, w + 2, h + 2, '#1b1724');
  R(ctx, x, y, w, h, '#2e2b3d'); R(ctx, x, y, w, 1, '#4a4660');
  screen(ctx, x + 1, y + 1, w - 2, h - 3, mode, t, seed);
  R(ctx, x, y + h - 2, w, 2, '#2e2b3d'); P1(ctx, cx, y + h - 1, mode === 'off' ? '#4a4660' : '#7ee0a0');
}

export function screen(ctx, x, y, w, h, mode, t, seed) {
  const blink = Math.floor(t * 2) % 2 === 0;
  switch (mode) {
    case 'code': {
      R(ctx, x, y, w, h, '#14202f'); R(ctx, x, y, 3, h, '#1b2b3e');
      const r = rng(seed); const lines = [];
      for (let i = 0; i < 30; i++) lines.push([Math.floor(r() * 3) * 2, 2 + Math.floor(r() * 9), Math.floor(r() * CODE_COLS.length), r() < 0.4 ? 1 + Math.floor(r() * 5) : 0]);
      const scroll = Math.floor(t * 3 + (seed % 13));
      for (let i = 0; i < Math.floor(h / 2); i++) {
        const [ind, len, c, len2] = lines[(scroll + i) % lines.length];
        const lx = x + 4 + ind;
        R(ctx, lx, y + 1 + i * 2, Math.min(len, x + w - 1 - lx), 1, CODE_COLS[c]);
        if (len2 && lx + len + 1 < x + w - 2) R(ctx, lx + len + 1, y + 1 + i * 2, Math.min(len2, x + w - 2 - lx - len), 1, CODE_COLS[(c + 2) % CODE_COLS.length]);
        P1(ctx, x + 1, y + 1 + i * 2, '#3c5470');
      }
      if (blink) R(ctx, x + 5, y + h - 2, 2, 1, '#ffffff');
      break;
    }
    case 'docs':
      R(ctx, x, y, w, h, '#eef2f8'); R(ctx, x, y, w, 2, '#4f8fe6');
      for (let i = 0; i < Math.floor((h - 3) / 2); i++) R(ctx, x + 2, y + 3 + i * 2, w - 4 - ((i * 5 + seed) % 6), 1, '#a9b3c6');
      break;
    case 'q': {
      R(ctx, x, y, w, h, '#3a2c0e');
      const on = Math.floor(t * 2.4) % 2 === 0;
      drawIcon(ctx, 'q', x + Math.floor(w / 2) - 3, y + 2, on ? '#ffd34d' : '#a8862a');
      R(ctx, x + 2, y + h - 2, w - 4, 1, '#6b5418'); R(ctx, x + 2, y + h - 2, Math.floor(((t * 0.5) % 1) * (w - 4)), 1, '#ffd34d');
      break;
    }
    case 'chart':
      R(ctx, x, y, w, h, '#0f2436');
      [3, 5, 4, 7, 6, 9].forEach((b, i) => { const bh = Math.min(h - 2, b + (i === 5 ? Math.floor(Math.sin(t * 3) + 1) : 0)); R(ctx, x + 2 + i * 3, y + h - 1 - bh, 2, bh, i === 5 ? '#5ec2ff' : '#3a7bb0'); });
      if (blink) { R(ctx, x + w - 5, y + 1, 4, 5, '#ff6b5e'); R(ctx, x + w - 4, y + 2, 2, 2, '#ffffff'); P1(ctx, x + w - 4, y + 5, '#ffffff'); }
      break;
    case 'err':
      R(ctx, x, y, w, h, blink ? '#5a1418' : '#3e0e12');
      for (let i = 0; i < h; i += 3) R(ctx, x, y + i, w, 1, blink ? '#661a1e' : '#4a1216');
      drawIcon(ctx, 'cross', x + Math.floor(w / 2) - 3, y + Math.floor(h / 2) - 3, '#ff8f8f');
      break;
    case 'ok':
      R(ctx, x, y, w, h, '#0f2a1a');
      drawIcon(ctx, 'check', x + Math.floor(w / 2) - 3, y + 2, '#74dc96');
      for (let i = 0; i < 5; i++) { const k = (t * 0.6 + i * 0.2) % 1; P1(ctx, x + 2 + ((i * 7 + seed) % (w - 4)), y + Math.floor(k * h), ['#ffd34d', '#ff7ab8', '#5ec2ff', '#74dc96', '#ffffff'][i]); }
      break;
    case 'saver': {
      R(ctx, x, y, w, h, '#0c0e18');
      const px = Math.floor((Math.sin(t * 0.9 + seed) + 1) * ((w - 4) / 2)), py = Math.floor((Math.cos(t * 1.3 + seed) + 1) * ((h - 3) / 2));
      R(ctx, x + px, y + py, 3, 2, ['#5ec2ff', '#ff7ab8', '#ffd34d'][Math.floor(t / 3) % 3]);
      break;
    }
    case 'video':
      R(ctx, x, y, w, h, '#1d1530'); R(ctx, x + 2, y + 2, w - 4, h - 4, ['#ff7ab8', '#5ec2ff', '#ffd34d'][Math.floor(t / 2) % 3]);
      R(ctx, x + Math.floor(w / 2) - 1, y + 3, 2, h - 6, '#ffffff');
      break;
    default:
      R(ctx, x, y, w, h, '#15141f');
      for (let k = 0; k < Math.min(w, h); k += 1) P1(ctx, x + 3 + k, y + h - 2 - k, '#22202f');
      for (let k = 0; k < Math.min(w, h) - 2; k += 1) P1(ctx, x + 6 + k, y + h - 2 - k, '#1d1c29');
  }
  // glass glint
  ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(x, y, 2, 1); ctx.fillRect(x, y + 1, 1, 1);
}

export function keyboard(ctx, cx, sy) {
  R(ctx, cx - 8, sy - 17, 16, 3, '#dedde8'); R(ctx, cx - 8, sy - 15, 16, 1, '#a9a7ba');
  for (let i = 0; i < 15; i += 2) P1(ctx, cx - 7 + i, sy - 16, '#b9b7c9');
  R(ctx, cx + 11, sy - 17, 3, 3, '#dedde8'); P1(ctx, cx + 12, sy - 17, '#ffffff'); P1(ctx, cx + 13, sy - 15, '#a9a7ba');
}

export function mug(ctx, x, yBase, color, t = 0, steam = false) {
  R(ctx, x, yBase - 4, 4, 4, color); P1(ctx, x, yBase - 4, mix(color, '#ffffff', 0.4)); R(ctx, x + 3, yBase - 4, 1, 4, edge(color, 0.3));
  R(ctx, x, yBase - 4, 4, 1, '#4a3024'); P1(ctx, x + 4, yBase - 3, color); P1(ctx, x + 4, yBase - 2, edge(color, 0.3));
  if (steam) for (let i = 0; i < 2; i++) { const k = ((t * 0.9) + i * 0.5) % 1; ctx.fillStyle = `rgba(255,255,255,${0.5 * (1 - k)})`; ctx.fillRect(x + 1 + Math.round(Math.sin((t + i) * 3)), yBase - 6 - Math.floor(k * 6), 1, 1); }
}

// Things people keep on their desks. Seeded so each desk is its own.
const ITEMS = ['plant', 'papers', 'books', 'duck', 'photo', 'can', 'lamp', 'cactus', 'figure', 'tea'];
export function deskItems(ctx, sx, sy, seed, { occupied, t, mugColor, steam, lights }) {
  const r = rng(seed * 31 + 7);
  const left = ITEMS[Math.floor(r() * ITEMS.length)], right = ITEMS[Math.floor(r() * ITEMS.length)];
  const extra = r();
  if (!occupied) { // an empty desk: tidy, maybe one thing left behind
    if (extra < 0.5) item(ctx, 'plant', sx - 18, sy - 19, r, t, lights);
    return;
  }
  item(ctx, left, sx - 18, sy - 19, r, t, lights);
  item(ctx, right === left ? 'papers' : right, sx + 18, sy - 19, r, t, lights);
  mug(ctx, sx - 14, sy - 14, mugColor, t, steam);
  if (extra < 0.45) { R(ctx, sx - 12, sy - 46, 3, 3, ['#ffe27a', '#ff9fd4', '#9fe8c8'][Math.floor(extra * 7) % 3]); } // sticky note
}
function item(ctx, kind, x, yB, r, t, lights) {
  switch (kind) {
    case 'plant': plant(ctx, x, yB, 'small', Math.floor(r() * 1e6)); break;
    case 'cactus': R(ctx, x - 2, yB - 3, 5, 3, '#d8744f'); R(ctx, x - 2, yB - 3, 5, 1, '#f0997a'); R(ctx, x - 1, yB - 9, 3, 6, '#5cac60'); P1(ctx, x - 1, yB - 9, '#9ad98a'); R(ctx, x - 3, yB - 7, 1, 2, '#5cac60'); R(ctx, x + 2, yB - 8, 1, 2, '#5cac60'); P1(ctx, x, yB - 10, '#ff9fd4'); break;
    case 'papers': for (let i = 0; i < 3; i++) { R(ctx, x - 4 + i, yB - 3 - i, 8, 3, i === 2 ? '#ffffff' : '#e6e2d8'); } R(ctx, x - 2, yB - 5, 5, 1, '#a9a7ba'); break;
    case 'books': R(ctx, x - 4, yB - 2, 9, 2, '#4f8fe6'); R(ctx, x - 3, yB - 4, 8, 2, '#e8574f'); R(ctx, x - 4, yB - 6, 7, 2, '#f2c94a'); R(ctx, x - 4, yB - 6, 7, 1, '#fff0a6'); break;
    case 'duck': blob(ctx, x, yB - 2, 2, 2, ['#fff4a0', '#ffd34d', '#d9a21f']); blob(ctx, x + 1, yB - 5, 1, 1, ['#fff4a0', '#ffd34d', '#d9a21f']); P1(ctx, x + 3, yB - 5, '#f28f3f'); P1(ctx, x + 1, yB - 6, INK); break;
    case 'photo': R(ctx, x - 3, yB - 6, 6, 6, '#c9a057'); R(ctx, x - 2, yB - 5, 4, 4, '#86c1ea'); R(ctx, x - 2, yB - 3, 4, 2, '#5cac60'); P1(ctx, x, yB - 4, '#f9cdad'); break;
    case 'can': R(ctx, x - 1, yB - 5, 3, 5, '#5cc06b'); P1(ctx, x - 1, yB - 5, '#c4c0d1'); P1(ctx, x, yB - 5, '#c4c0d1'); R(ctx, x - 1, yB - 3, 3, 1, '#1b1724'); break;
    case 'tea': R(ctx, x - 2, yB - 3, 5, 3, '#f7f3ea'); R(ctx, x - 2, yB - 3, 5, 1, '#c98a4a'); R(ctx, x - 4, yB, 9, 1, '#ddd5c5'); break;
    case 'figure': R(ctx, x - 1, yB - 7, 3, 3, '#f9cdad'); R(ctx, x - 1, yB - 8, 3, 1, '#2e2733'); R(ctx, x - 2, yB - 4, 5, 3, '#7b68dd'); R(ctx, x - 2, yB - 1, 5, 1, '#3a3a4a'); break;
    case 'lamp':
      R(ctx, x - 3, yB - 1, 6, 1, '#3a3a4a'); R(ctx, x, yB - 9, 1, 8, '#4a4a5e'); R(ctx, x, yB - 10, 5, 1, '#4a4a5e');
      R(ctx, x + 2, yB - 11, 5, 3, '#e8574f'); R(ctx, x + 2, yB - 11, 5, 1, '#ff8e80'); R(ctx, x + 3, yB - 8, 3, 1, '#fff0a6');
      if (lights) lights.push({ x: x + 4, y: yB - 4, r: 22, c: '#ffc870', a: 0.5 });
      break;
  }
}

// Office chair. Seen from behind (the sitter faces their monitor) or from the front (the sitter
// turned round to face you). Both draw relative to the seat's floor point.
const CHAIR = ['#5b6688', '#434c6a', '#2f364e'];
export function chairRear(ctx, sx, sy, tucked = false) {
  const dy = tucked ? -3 : 0;
  shadow(ctx, sx - 7, sy - 2, 14, 3);
  chairBase(ctx, sx, sy);
  R(ctx, sx, sy - 6 + dy, 1, 4 - dy, '#2a2833');
  R(ctx, sx - 6, sy - 12 + dy, 12, 7, CHAIR[1]); R(ctx, sx - 5, sy - 13 + dy, 10, 1, CHAIR[1]);
  R(ctx, sx - 5, sy - 13 + dy, 10, 1, CHAIR[0]); R(ctx, sx - 6, sy - 12 + dy, 1, 6, CHAIR[0]); R(ctx, sx + 5, sy - 12 + dy, 1, 7, CHAIR[2]); R(ctx, sx - 5, sy - 6 + dy, 11, 1, CHAIR[2]);
  R(ctx, sx - 3, sy - 10 + dy, 6, 1, CHAIR[2]); R(ctx, sx - 3, sy - 8 + dy, 6, 1, CHAIR[2]);
  R(ctx, sx - 7, sy - 14 + dy, 1, 8, edge(CHAIR[2], 0.5)); R(ctx, sx + 6, sy - 14 + dy, 1, 8, edge(CHAIR[2], 0.5)); R(ctx, sx - 6, sy - 14 + dy, 12, 1, edge(CHAIR[2], 0.5));
}
export function chairFrontBack(ctx, sx, sy, boss = false) {
  const C = boss ? ['#a8483f', '#7e2f2c', '#5a1f20'] : CHAIR;
  const top = boss ? sy - 33 : sy - 26, x0 = boss ? sx - 9 : sx - 7, w = boss ? 18 : 14;
  shadow(ctx, sx - 8, sy - 2, 16, 3);
  R(ctx, x0, top + 1, w, sy - 9 - top, C[1]); R(ctx, x0 + 1, top, w - 2, 1, C[1]);
  R(ctx, x0 + 1, top, w - 2, 1, C[0]); R(ctx, x0, top + 1, 1, sy - 10 - top, C[0]); R(ctx, x0 + w - 1, top + 1, 1, sy - 10 - top, C[2]);
  if (boss) for (let yy = top + 4; yy < sy - 12; yy += 4) for (let xx = x0 + 3 + ((yy - top) % 8 ? 2 : 0); xx < x0 + w - 2; xx += 4) P1(ctx, xx, yy, C[2]);
  R(ctx, x0 - 1, top + 1, 1, sy - 10 - top, edge(C[2], 0.5)); R(ctx, x0 + w, top + 1, 1, sy - 10 - top, edge(C[2], 0.5)); R(ctx, x0, top - 1, w, 1, edge(C[2], 0.5));
  // seat
  R(ctx, sx - 7, sy - 9, 14, 3, C[0]); R(ctx, sx - 7, sy - 7, 14, 1, C[2]);
  if (boss) { R(ctx, x0 - 2, sy - 16, 3, 6, C[1]); R(ctx, x0 + w - 1, sy - 16, 3, 6, C[1]); P1(ctx, x0 - 2, sy - 16, C[0]); }
  R(ctx, sx, sy - 6, 1, 4, '#2a2833');
  chairBase(ctx, sx, sy);
}
function chairBase(ctx, sx, sy) {
  R(ctx, sx - 6, sy - 3, 13, 1, '#3a3846'); R(ctx, sx - 3, sy - 4, 7, 1, '#3a3846');
  R(ctx, sx - 7, sy - 2, 2, 2, '#1e1c26'); R(ctx, sx + 6, sy - 2, 2, 2, '#1e1c26'); R(ctx, sx - 1, sy - 2, 2, 2, '#1e1c26');
}

// ---------- boss office ----------
// Executive desk in front of the boss. (bx, by) is the boss's seat floor point.
export function bossDesk(ctx, bx, by, w, t, { lights, active, mugColor }) {
  const x0 = bx - Math.floor(w / 2);
  const top = by - 9, front = by + 2, bottom = by + 13;
  shadow(ctx, x0 - 1, bottom - 1, w + 4, 3, 0.28);
  R(ctx, x0 - 1, top - 1, w + 2, bottom - top + 1, INK);
  R(ctx, x0, top, w, front - top, '#8a4a32'); R(ctx, x0, top, w, 1, '#a8603f');
  for (let i = 0; i < 4; i++) R(ctx, x0 + 6 + i * 17, top + 3 + (i % 2) * 4, 9, 1, '#7d4229');
  R(ctx, x0, front - 1, w, 1, '#d8a657');
  R(ctx, x0, front, w, bottom - front, '#6a3523'); R(ctx, x0, front, w, 1, '#55291b');
  for (const dx of [4, w - 22]) { R(ctx, x0 + dx, front + 2, 18, bottom - front - 4, '#5a2c1d'); R(ctx, x0 + dx + 1, front + 3, 16, bottom - front - 6, '#743d28'); R(ctx, x0 + dx + 7, front + 5, 4, 1, '#d8a657'); }
  R(ctx, x0 + 24, front + 2, w - 48, bottom - front - 4, '#5e2f1f'); R(ctx, x0 + 26, front + 4, w - 52, 1, '#d8a657');
  // monitors seen from behind, turned to the boss
  for (const mx of [bx - 25, bx + 15]) {
    R(ctx, mx, top - 14, 11, 13, '#1b1724'); R(ctx, mx + 1, top - 13, 9, 11, '#3d3a50'); R(ctx, mx + 1, top - 13, 9, 1, '#575370');
    P1(ctx, mx + 5, top - 8, '#575370'); R(ctx, mx + 4, top - 2, 3, 2, '#3d3a50');
    if (lights && active) lights.push({ x: mx + 5, y: top - 18, r: 16, c: '#86cfff', a: 0.35 });
  }
  // banker's lamp
  const lx = x0 + 8;
  R(ctx, lx, top + 1, 8, 2, '#c99a4a'); R(ctx, lx + 3, top - 5, 2, 6, '#c99a4a'); R(ctx, lx - 1, top - 8, 10, 3, '#3f8f5a'); R(ctx, lx - 1, top - 8, 10, 1, '#6fc48a'); R(ctx, lx, top - 5, 8, 1, '#fff0a6');
  if (lights) lights.push({ x: lx + 4, y: top - 2, r: 30, c: '#ffcf7a', a: 0.6 });
  // nameplate, papers, mug
  R(ctx, bx - 9, front - 5, 18, 4, '#3a2418'); R(ctx, bx - 8, front - 5, 16, 3, '#e8c06a'); R(ctx, bx - 8, front - 5, 16, 1, '#fff0b0'); R(ctx, bx - 5, front - 4, 10, 1, '#7a5a2a');
  R(ctx, x0 + w - 17, top + 2, 9, 5, '#ffffff'); R(ctx, x0 + w - 16, top + 1, 9, 5, '#f4f1e8'); R(ctx, x0 + w - 15, top + 2, 6, 1, '#a9a7ba'); R(ctx, x0 + w - 15, top + 4, 5, 1, '#a9a7ba');
  mug(ctx, x0 + w - 7, top + 6, mugColor || '#e8574f', t, active);
}

export function couch(ctx, cx, yF, w, colors) {
  const [hi, mid, lo] = colors;
  const x0 = cx - Math.floor(w / 2);
  shadow(ctx, x0 - 1, yF - 2, w + 3, 3, 0.25);
  R(ctx, x0 + 3, yF - 25, w - 6, 15, mid); R(ctx, x0 + 3, yF - 25, w - 6, 2, hi); R(ctx, x0 + 4, yF - 26, w - 8, 1, edge(lo, 0.5));
  const n = Math.max(2, Math.round((w - 10) / 15));
  for (let i = 1; i < n; i++) R(ctx, x0 + 4 + Math.round(((w - 8) * i) / n), yF - 23, 1, 12, lo);
  R(ctx, x0 + 3, yF - 11, w - 6, 5, hi); R(ctx, x0 + 3, yF - 7, w - 6, 1, mid);
  R(ctx, x0 + 3, yF - 6, w - 6, 5, lo); R(ctx, x0 + 3, yF - 1, w - 6, 1, edge(lo, 0.4));
  for (const ax of [x0, x0 + w - 5]) { R(ctx, ax, yF - 17, 5, 16, mid); R(ctx, ax, yF - 17, 5, 2, hi); R(ctx, ax + (ax === x0 ? 4 : 0), yF - 15, 1, 14, lo); R(ctx, ax, yF - 1, 5, 1, edge(lo, 0.4)); }
  R(ctx, x0 - 1, yF - 17, 1, 17, edge(lo, 0.5)); R(ctx, x0 + w, yF - 17, 1, 17, edge(lo, 0.5));
  R(ctx, x0 + 3, yF, 2, 1, '#2a1f33'); R(ctx, x0 + w - 5, yF, 2, 1, '#2a1f33');
}

export function coffeeTable(ctx, cx, yF, w, seed, t) {
  const x0 = cx - Math.floor(w / 2);
  shadow(ctx, x0, yF - 1, w + 2, 2, 0.22);
  R(ctx, x0, yF - 8, w, 5, '#b9784a'); R(ctx, x0, yF - 8, w, 1, '#d6955f'); R(ctx, x0, yF - 3, w, 1, '#8a5532');
  R(ctx, x0 + 1, yF - 2, 2, 2, '#6a3f25'); R(ctx, x0 + w - 3, yF - 2, 2, 2, '#6a3f25');
  const r = rng(seed);
  R(ctx, x0 + 3, yF - 7, 7, 3, ['#e8574f', '#4f8fe6', '#f2c94a'][Math.floor(r() * 3)]); R(ctx, x0 + 4, yF - 7, 5, 1, '#ffffff');
  mug(ctx, x0 + w - 7, yF - 4, '#f4f1e8', t, false);
}

export function fishTank(ctx, x, yF, w, t, lights) {
  const h = 14, standH = 12;
  shadow(ctx, x - 1, yF - 2, w + 3, 3);
  R(ctx, x, yF - standH, w, standH, '#3a2418'); R(ctx, x, yF - standH, w, 1, '#5a3a2a'); R(ctx, x + 2, yF - standH + 3, w - 4, standH - 5, '#4a2e1f');
  const ty = yF - standH - h;
  R(ctx, x - 1, ty - 1, w + 2, h + 2, '#2a3a4a');
  for (let yy = 0; yy < h; yy++) R(ctx, x, ty + yy, w, 1, mix('#7fd6ff', '#1f6a9a', yy / h));
  R(ctx, x, ty + h - 3, w, 3, '#e8d39a'); for (let xx = x; xx < x + w; xx += 3) P1(ctx, xx, ty + h - 3, '#f6e6b8');
  for (const [dx, hh] of [[3, 7], [5, 5], [w - 5, 8]]) for (let k = 0; k < hh; k++) P1(ctx, x + dx + (k % 2), ty + h - 3 - k, '#3cae6a');
  for (let i = 0; i < 3; i++) {
    const sp = 0.4 + i * 0.17, k = (t * sp + i * 0.37) % 2, dir = k < 1 ? 1 : -1, f = k < 1 ? k : 2 - k;
    const fx = x + 2 + Math.floor(f * (w - 7)), fy = ty + 3 + i * 3;
    const col = ['#ff8a3c', '#ffd34d', '#ff6b9e'][i];
    R(ctx, fx, fy, 3, 2, col); P1(ctx, dir > 0 ? fx - 1 : fx + 3, fy, col); P1(ctx, dir > 0 ? fx + 2 : fx, fy, INK);
  }
  const b = (t * 0.8) % 1; P1(ctx, x + w - 4, ty + h - 4 - Math.floor(b * (h - 4)), '#e6f8ff');
  R(ctx, x, ty - 1, w, 1, '#8fa8b8');
  if (lights) lights.push({ x: x + w / 2, y: ty + 6, r: 26, c: '#6fd0ff', a: 0.45 });
}

export function globe(ctx, x, yF) {
  shadow(ctx, x - 5, yF - 2, 10, 3);
  R(ctx, x - 3, yF - 2, 7, 2, '#5a3a2a'); R(ctx, x, yF - 9, 1, 7, '#c99a4a');
  blob(ctx, x, yF - 14, 5, 5, ['#8fd0ff', '#4f8fe6', '#3668b8']);
  P1(ctx, x - 2, yF - 16, '#5cc06b'); R(ctx, x - 3, yF - 15, 3, 2, '#5cc06b'); R(ctx, x + 1, yF - 13, 3, 3, '#5cc06b'); P1(ctx, x + 2, yF - 17, '#5cc06b');
  for (let k = -6; k <= 6; k++) P1(ctx, x + Math.round(Math.sin(k / 6 * 1.4) * 6), yF - 14 + k, '#c99a4a');
}

export function trophyShelf(ctx, x, y, w) {
  R(ctx, x, y, w, 2, '#8f5d42'); R(ctx, x, y + 2, w, 1, '#563421');
  for (let i = 0; i * 8 + 6 < w; i++) {
    const tx = x + 2 + i * 8, c = ['#f2c94a', '#d0d4e0', '#e0955a'][i % 3];
    R(ctx, tx, y - 2, 5, 2, '#4a3024'); R(ctx, tx + 2, y - 4, 1, 2, c); R(ctx, tx, y - 8, 5, 4, c); P1(ctx, tx, y - 8, '#ffffff'); P1(ctx, tx - 1, y - 7, c); P1(ctx, tx + 5, y - 7, c);
  }
}

// ---------- elevator (the way in and out) ----------
export function elevator(ctx, x, y, w, h, open, t, lights) {
  R(ctx, x - 3, y - 3, w + 6, h + 3, '#8d899c'); R(ctx, x - 3, y - 3, w + 6, 1, '#c4c0d1'); R(ctx, x - 2, y - 2, w + 4, h + 2, '#6d6a80');
  R(ctx, x, y, w, h, '#2a2535');
  const half = Math.floor(w / 2), slide = Math.round(open * (half - 1));
  for (const side of [0, 1]) {
    const dx = side ? x + half + slide : x - slide;
    const vis0 = Math.max(x, dx), vis1 = Math.min(x + w, dx + half);
    if (vis1 > vis0) { R(ctx, vis0, y, vis1 - vis0, h, '#c9cede'); R(ctx, vis0, y, 1, h, '#e6e9f2'); R(ctx, vis1 - 1, y, 1, h, '#9a9fb5'); for (let yy = y + 4; yy < y + h; yy += 6) R(ctx, vis0 + 1, yy, vis1 - vis0 - 2, 1, '#b5bacd'); }
  }
  if (open > 0.05) { ctx.fillStyle = `rgba(255,236,190,${0.35 * open})`; ctx.fillRect(x + half - slide, y, slide * 2, h); }
  R(ctx, x + half - 5, y - 9, 10, 5, '#1b1724');
  const lit = open > 0 || Math.floor(t * 0.5) % 7 === 0;
  P1(ctx, x + half - 2, y - 7, lit ? '#ffd27a' : '#5a4a3a'); R(ctx, x + half - 3, y - 6, 3, 1, lit ? '#ffd27a' : '#5a4a3a');
  P1(ctx, x + half + 2, y - 6, lit ? '#7ee0a0' : '#2f4a3a'); R(ctx, x + half + 1, y - 7, 3, 1, lit ? '#7ee0a0' : '#2f4a3a');
  R(ctx, x + w + 3, y + Math.floor(h / 2) - 3, 3, 6, '#c4c0d1'); P1(ctx, x + w + 4, y + Math.floor(h / 2) - 2, '#ffd27a'); P1(ctx, x + w + 4, y + Math.floor(h / 2) + 1, '#a9a7ba');
  if (lights && open > 0) lights.push({ x: x + half, y: y + h, r: 30, c: '#ffe2a8', a: 0.6 * open });
}

// ---------- cafeteria ----------
export function kitchen(ctx, x, yWallTop, w, t, lights) {
  // upper cabinets on the wall
  const cy = yWallTop + 8;
  R(ctx, x, cy, w, 13, '#f7f3ea'); R(ctx, x, cy + 12, w, 1, '#c9bfae'); R(ctx, x, cy, w, 1, '#ffffff');
  for (let xx = x + 1; xx < x + w - 6; xx += 14) { R(ctx, xx, cy + 2, 12, 9, '#ebe4d6'); R(ctx, xx, cy + 2, 12, 1, '#ffffff'); R(ctx, xx + 11, cy + 2, 1, 9, '#d4c9b4'); R(ctx, xx + (xx % 28 ? 9 : 2), cy + 6, 1, 2, '#8d899c'); }
  R(ctx, x - 1, cy - 1, w + 2, 1, edge('#c9bfae', 0.4));
  // backsplash tiles
  for (let yy = cy + 14; yy < yWallTop + 40; yy += 3) for (let xx = x + ((yy - cy) % 6 ? 0 : 2); xx < x + w; xx += 4) { R(ctx, xx, yy, 3, 2, '#fbf8f1'); }
  if (lights) lights.push({ x: x + w / 2, y: cy + 20, r: Math.max(30, w * 0.5), ry: 0.4, c: '#ffe0a8', a: 0.4 });
}
export function counter(ctx, x, yF, w) {
  shadow(ctx, x, yF - 1, w + 2, 2, 0.25);
  R(ctx, x - 1, yF - 19, w + 2, 19, INK);
  R(ctx, x, yF - 18, w, 6, '#e9e4da'); R(ctx, x, yF - 18, w, 1, '#ffffff'); R(ctx, x, yF - 13, w, 1, '#c9c2b4');
  R(ctx, x, yF - 12, w, 12, '#6f9c86'); R(ctx, x, yF - 12, w, 1, '#557d6a');
  for (let xx = x + 2; xx < x + w - 10; xx += 12) { R(ctx, xx, yF - 10, 10, 8, '#7eaa90'); R(ctx, xx, yF - 10, 10, 1, '#9dc6ac'); R(ctx, xx + 4, yF - 8, 2, 1, '#d8c79a'); }
}
export function coffeeMachine(ctx, x, yTop, t, lights) {
  R(ctx, x - 1, yTop - 1, 14, 16, INK); R(ctx, x, yTop, 12, 14, '#3d3a4e'); R(ctx, x, yTop, 12, 2, '#5a5670'); R(ctx, x + 11, yTop, 1, 14, '#2a2738');
  R(ctx, x + 2, yTop + 4, 8, 7, '#1b1724'); R(ctx, x + 4, yTop + 8, 4, 3, '#f4f1e8'); R(ctx, x + 4, yTop + 8, 4, 1, '#8a5532');
  R(ctx, x + 5, yTop + 4, 2, 2, '#8d899c'); P1(ctx, x + 9, yTop + 2, Math.floor(t * 1.5) % 2 ? '#ff6b5e' : '#7ee0a0');
  for (let i = 0; i < 3; i++) { const k = (t * 0.7 + i / 3) % 1; ctx.fillStyle = `rgba(255,255,255,${0.55 * (1 - k)})`; ctx.fillRect(x + 5 + Math.round(Math.sin((t + i) * 2.5)), yTop + 6 - Math.floor(k * 12), 1, 2); }
  if (lights) lights.push({ x: x + 9, y: yTop + 2, r: 8, c: '#7ee0a0', a: 0.4 });
}
export function microwave(ctx, x, yTop, t) {
  R(ctx, x - 1, yTop - 1, 18, 11, INK); R(ctx, x, yTop, 16, 9, '#e4e1ec'); R(ctx, x, yTop, 16, 1, '#ffffff');
  R(ctx, x + 1, yTop + 2, 10, 6, '#2a2535'); R(ctx, x + 2, yTop + 3, 3, 1, '#4a4660');
  R(ctx, x + 12, yTop + 2, 3, 2, '#1b1724'); P1(ctx, x + 13, yTop + 2, '#7ee0a0'); for (let i = 0; i < 3; i++) P1(ctx, x + 12 + i, yTop + 5, '#a9a7ba');
}
export function fruitBowl(ctx, x, yB) {
  R(ctx, x - 5, yB - 3, 11, 3, '#f7f3ea'); R(ctx, x - 4, yB - 1, 9, 1, '#d4c9b4');
  blob(ctx, x - 2, yB - 4, 2, 2, ['#ff8e80', '#e8574f', '#a83a36']); blob(ctx, x + 2, yB - 4, 2, 2, ['#c9f08a', '#98d45a', '#70a83c']); blob(ctx, x, yB - 6, 2, 2, ['#ffe27a', '#f2c94a', '#c49e30']);
}
export function fridge(ctx, x, yF) {
  const h = 36, w = 16;
  shadow(ctx, x - 1, yF - 2, w + 3, 3, 0.25);
  R(ctx, x - 1, yF - h - 1, w + 2, h + 1, INK);
  R(ctx, x, yF - h, w, h, '#e9ecf4'); R(ctx, x, yF - h, w, 1, '#ffffff'); R(ctx, x, yF - h, 1, h, '#ffffff'); R(ctx, x + w - 2, yF - h, 2, h, '#c4c8d8');
  R(ctx, x, yF - h + 12, w, 1, '#a9adc0');
  R(ctx, x + 12, yF - h + 4, 1, 6, '#8d899c'); R(ctx, x + 12, yF - h + 15, 1, 9, '#8d899c');
  R(ctx, x + 3, yF - h + 3, 3, 3, '#ffd34d'); R(ctx, x + 7, yF - h + 17, 3, 4, '#ff7ab8'); R(ctx, x + 3, yF - h + 22, 4, 5, '#ffffff'); R(ctx, x + 4, yF - h + 23, 2, 1, '#a9a7ba'); P1(ctx, x + 4, yF - h + 15, '#5ec2ff');
}
export function vending(ctx, x, yF, t, lights) {
  const h = 36, w = 18;
  shadow(ctx, x - 1, yF - 2, w + 3, 3, 0.25);
  R(ctx, x - 1, yF - h - 1, w + 2, h + 1, INK);
  R(ctx, x, yF - h, w, h, '#d8403a'); R(ctx, x, yF - h, w, 2, '#ff6b5e'); R(ctx, x + w - 2, yF - h, 2, h, '#a02c2a');
  R(ctx, x + 2, yF - h + 4, 10, 22, '#cfeeff'); R(ctx, x + 2, yF - h + 4, 10, 1, '#ffffff');
  const c = ['#ffd34d', '#5cc06b', '#4f8fe6', '#ff7ab8', '#f28f3f', '#7b68dd'];
  for (let rr = 0; rr < 4; rr++) { for (let i = 0; i < 3; i++) R(ctx, x + 3 + i * 3, yF - h + 6 + rr * 5, 2, 3, c[(rr * 2 + i) % c.length]); R(ctx, x + 2, yF - h + 9 + rr * 5, 10, 1, '#a9c8dc'); }
  R(ctx, x + 13, yF - h + 5, 3, 7, '#2a2535'); for (let i = 0; i < 3; i++) P1(ctx, x + 14, yF - h + 6 + i * 2, '#ffd27a');
  R(ctx, x + 13, yF - h + 14, 3, 1, Math.floor(t) % 2 ? '#7ee0a0' : '#2a2535');
  R(ctx, x + 2, yF - 7, 12, 4, '#1b1724'); R(ctx, x + 2, yF - 7, 12, 1, '#3a3346');
  if (lights) lights.push({ x: x + 7, y: yF - h + 15, r: 26, c: '#bfe8ff', a: 0.5 });
}
export function arcade(ctx, x, yF, t, lights) {
  const h = 38, w = 20;
  shadow(ctx, x - 1, yF - 2, w + 3, 3, 0.25);
  R(ctx, x - 1, yF - h - 1, w + 2, h + 1, INK);
  R(ctx, x, yF - h, w, h, '#5b3f9a'); R(ctx, x, yF - h, 2, h, '#7b5fc2'); R(ctx, x + w - 2, yF - h, 2, h, '#3d2a6a');
  R(ctx, x + 2, yF - h + 1, w - 4, 6, '#ffd34d'); drawText(ctx, 'GO', x + 4, yF - h + 1, '#d8403a', 1);
  R(ctx, x + 2, yF - h + 9, w - 4, 13, '#0b0d18');
  const f = t * 6;
  for (let i = 0; i < 4; i++) P1(ctx, x + 3 + ((i * 5 + Math.floor(f)) % (w - 6)), yF - h + 10 + ((i * 3 + Math.floor(f * 0.5)) % 10), '#ffffff');
  R(ctx, x + 3 + Math.floor((Math.sin(t * 2) + 1) * ((w - 9) / 2)), yF - h + 19, 3, 2, '#5ec2ff');
  R(ctx, x + 4 + (Math.floor(f) % (w - 10)), yF - h + 12, 3, 2, '#ff6b9e');
  P1(ctx, x + 5 + Math.floor((Math.sin(t * 2) + 1) * ((w - 9) / 2)), yF - h + 16 - (Math.floor(f * 2) % 4), '#ffd34d');
  R(ctx, x + 1, yF - h + 23, w - 2, 5, '#3d2a6a'); R(ctx, x + 1, yF - h + 23, w - 2, 1, '#8f74d4');
  R(ctx, x + 5, yF - h + 22, 1, 3, '#2a2535'); P1(ctx, x + 5, yF - h + 21, '#ff6b5e'); P1(ctx, x + 12, yF - h + 25, '#ffd34d'); P1(ctx, x + 14, yF - h + 25, '#5ec2ff');
  R(ctx, x + 4, yF - 8, w - 8, 3, '#2a2535'); P1(ctx, x + 9, yF - 7, '#ffd27a');
  if (lights) lights.push({ x: x + w / 2, y: yF - h + 15, r: 30, c: '#b08aff', a: 0.55 });
}
export function menuBoard(ctx, x, y, w) {
  R(ctx, x - 2, y - 2, w + 4, 22, '#7a4a30'); R(ctx, x - 2, y - 2, w + 4, 1, '#9a6a48'); R(ctx, x, y, w, 18, '#2f3d36');
  drawText(ctx, 'MENU', x + Math.floor((w - textWidth('MENU')) / 2), y + 1, '#f4f1e8');
  for (let i = 0; i < 3; i++) { R(ctx, x + 3, y + 10 + i * 2, w - 12, 1, '#a9c0b2'); R(ctx, x + w - 6, y + 10 + i * 2, 3, 1, '#ffd27a'); }
}

// Four-seat cafe table. (cx, yF) is the floor point under its middle.
const SEATS = [['#8ee0c8', '#5fbfa6', '#3f9580'], ['#ffb39e', '#ec8a73', '#bf6550'], ['#ffe08a', '#e8b64c', '#b88b2e']];
export function cafeChairBack(ctx, x, yF, colorIdx) { // far side: seat back behind a person facing you
  const c = SEATS[colorIdx % SEATS.length];
  R(ctx, x - 6, yF - 24, 12, 11, c[1]); R(ctx, x - 6, yF - 24, 12, 2, c[0]); R(ctx, x + 5, yF - 22, 1, 9, c[2]);
  R(ctx, x - 7, yF - 23, 1, 10, edge(c[2], 0.5)); R(ctx, x + 6, yF - 23, 1, 10, edge(c[2], 0.5)); R(ctx, x - 6, yF - 25, 12, 1, edge(c[2], 0.5));
}
export function cafeChairFront(ctx, x, yF, colorIdx) { // near side: chair back in front of a person facing away
  const c = SEATS[colorIdx % SEATS.length];
  shadow(ctx, x - 6, yF - 2, 12, 3);
  R(ctx, x - 6, yF - 12, 12, 8, c[1]); R(ctx, x - 6, yF - 12, 12, 1, c[0]); R(ctx, x + 5, yF - 11, 1, 7, c[2]); R(ctx, x - 6, yF - 5, 12, 1, c[2]);
  R(ctx, x - 7, yF - 12, 1, 8, edge(c[2], 0.5)); R(ctx, x + 6, yF - 12, 1, 8, edge(c[2], 0.5)); R(ctx, x - 6, yF - 13, 12, 1, edge(c[2], 0.5));
  R(ctx, x - 5, yF - 4, 1, 4, '#5a4a5e'); R(ctx, x + 4, yF - 4, 1, 4, '#5a4a5e');
}
export function cafeTable(ctx, cx, yTop, yFront, seed, t) {
  const w = 38, x0 = cx - 19;
  const r = rng(seed);
  shadow(ctx, x0 + 2, yFront + 8, w - 2, 3, 0.25);
  R(ctx, x0 - 1, yTop - 1, w + 2, yFront - yTop + 4, INK);
  R(ctx, x0, yTop, w, yFront - yTop, '#f6efe2'); R(ctx, x0, yTop, w, 1, '#ffffff');
  for (let i = 0; i < 3; i++) R(ctx, x0 + 3 + Math.floor(r() * 26), yTop + 2 + Math.floor(r() * (yFront - yTop - 4)), 6, 1, '#e8dcc6');
  R(ctx, x0, yFront, w, 3, '#c9a77a'); R(ctx, x0, yFront, w, 1, '#e0c49a');
  R(ctx, cx - 1, yFront + 3, 3, 6, '#5a4a5e'); R(ctx, cx - 6, yFront + 8, 13, 2, '#4a3c4e');
  // what's on it
  R(ctx, cx - 2, yTop + 3, 4, 3, '#f7f3ea'); P1(ctx, cx - 1, yTop + 2, '#ff7ab8'); P1(ctx, cx, yTop + 1, '#5cac60'); P1(ctx, cx + 1, yTop + 2, '#ffd34d');
  if (r() < 0.6) { R(ctx, x0 + 5, yFront - 5, 6, 3, '#ffffff'); blob(ctx, x0 + 8, yFront - 5, 1, 1, ['#ffe08a', '#e8b64c', '#b88b2e']); }
  if (r() < 0.6) mug(ctx, x0 + w - 10, yFront - 2, ['#4f8fe6', '#e8574f', '#5cc06b'][Math.floor(r() * 3)], t, false);
}

export function pongTable(ctx, cx, yF, t, ball) {
  const w = 44, x0 = cx - 22, top = yF - 20;
  shadow(ctx, x0, yF - 2, w + 2, 3, 0.25);
  R(ctx, x0 - 1, top - 1, w + 2, 15, INK);
  R(ctx, x0, top, w, 11, '#2f7a8f'); R(ctx, x0, top, w, 1, '#ffffff'); R(ctx, x0, top + 10, w, 1, '#ffffff'); R(ctx, x0, top, 1, 11, '#ffffff'); R(ctx, x0 + w - 1, top, 1, 11, '#ffffff');
  R(ctx, x0 + 1, top + 5, w - 2, 1, 'rgba(255,255,255,0.5)');
  R(ctx, x0, top + 11, w, 2, '#225b6b');
  R(ctx, x0 + 2, top + 13, 2, yF - top - 14, '#3a3346'); R(ctx, x0 + w - 4, top + 13, 2, yF - top - 14, '#3a3346');
  R(ctx, cx - 1, top - 4, 2, 15, '#e9ecf4'); R(ctx, cx - 1, top - 4, 1, 15, '#ffffff'); R(ctx, cx, top - 4, 1, 15, '#a9adc0');
  if (ball) {
    const k = ball.k, bx = Math.round(x0 - 4 + k * (w + 8)), arc = Math.sin(k * Math.PI);
    ctx.fillStyle = 'rgba(40,22,48,0.3)'; ctx.fillRect(bx, top + 6, 2, 1);
    R(ctx, bx, top + 4 - Math.round(arc * 12), 2, 2, '#ffffff');
  }
}

export function counterStool(ctx, x, yF) {
  shadow(ctx, x - 4, yF - 1, 8, 2);
  R(ctx, x - 4, yF - 11, 8, 2, '#d8403a'); R(ctx, x - 4, yF - 11, 8, 1, '#ff6b5e'); R(ctx, x, yF - 9, 1, 8, '#a9adc0'); R(ctx, x - 3, yF - 1, 7, 1, '#8d899c');
}

export function beanbag(ctx, x, yF, c) {
  shadow(ctx, x - 8, yF - 2, 16, 3);
  blob(ctx, x, yF - 6, 8, 5, c);
}
