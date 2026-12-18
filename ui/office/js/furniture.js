// Office furniture and wall things for the v3 floor, drawn in code at one art pixel per canvas
// pixel. Everything takes a 2d context; "base" is the floor line a thing stands on.
import { INK, rng, mix } from './chibi.js';
import { drawText, drawIcon } from './font.js';

export const R = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
// A filled box with an ink outline, a light top edge and a dark right/bottom edge.
export function box(ctx, x, y, w, h, c, hi = mix(c, '#ffffff', 0.22), lo = mix(c, '#1a1024', 0.25)) {
  R(ctx, x - 1, y - 1, w + 2, h + 2, INK);
  R(ctx, x, y, w, h, c);
  if (hi) R(ctx, x, y, w, 1, hi);
  if (lo) { R(ctx, x + w - 1, y + 1, 1, h - 1, lo); R(ctx, x, y + h - 1, w, 1, lo); }
}
// Draw freely into a scratch canvas, then stamp it with an ink outline around its shape.
export function spr(ctx, x, y, w, h, fn) {
  const cv = document.createElement('canvas');
  cv.width = w + 2; cv.height = h + 2;
  const c = cv.getContext('2d');
  c.translate(1, 1); fn(c); c.setTransform(1, 0, 0, 1, 0, 0);
  const im = c.getImageData(0, 0, w + 2, h + 2), d = im.data, W = w + 2, H = h + 2;
  const solid = (px, py) => px >= 0 && py >= 0 && px < W && py < H && d[(py * W + px) * 4 + 3] > 200;
  const edge = [];
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) if (!solid(px, py) && (solid(px + 1, py) || solid(px - 1, py) || solid(px, py + 1) || solid(px, py - 1))) edge.push(px, py);
  c.fillStyle = INK;
  for (let i = 0; i < edge.length; i += 2) c.fillRect(edge[i], edge[i + 1], 1, 1);
  ctx.drawImage(cv, x - 1, y - 1);
}
const ell = (c, cx, cy, rx, ry, col) => {
  c.fillStyle = col;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry;
    if (u * u + v * v <= 1) c.fillRect(x, y, 1, 1);
  }
};
// Things on a baked picture that keep moving (clock hands, steam off the coffee machine): while a
// room's statics are drawn, each one notes where it is so the floor can animate it every frame.
let marks = null;
export function collect(list) { marks = list; }
const mark = (k, x, y) => { if (marks) marks.push({ k, x, y }); };

const BOOKS = ['#e0564d', '#4f8fe6', '#f2c94a', '#5cc06b', '#e9e8f0', '#7b68dd', '#f28f3f', '#3fb9a8'];

// ---------- sky ----------
export function skyFor(d = new Date()) {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 6 && h < 8) return { k: 'dawn', bands: ['#5d6fb8', '#c98fae', '#f6b8a0'], far: '#8a6f9c', city: '#4a4070', lit: '#ffe3a3', sun: '#fff1c4', tint: 0.05 };
  if (h >= 8 && h < 17) return { k: 'day', bands: ['#6fb0ee', '#9fcdf6', '#d3ebfc'], far: '#b3c4e0', city: '#8b93b6', lit: '#dce7f7', clouds: true, sun: '#fff8d6', tint: 0 };
  if (h >= 17 && h < 20) return { k: 'dusk', bands: ['#3f3a80', '#a2528c', '#f08f72'], far: '#7a4a80', city: '#33284f', lit: '#ffcf7a', stars: true, sun: '#ffd39a', tint: 0.07 };
  return { k: 'night', bands: ['#0f1430', '#1c1d44', '#3a2f66'], far: '#2a2552', city: '#171530', lit: '#ffd88a', stars: true, moon: true, tint: 0.15 };
}
const band = (b, t) => (t < 0.5 ? mix(b[0], b[1], t * 2) : mix(b[1], b[2], (t - 0.5) * 2));

// ---------- surfaces ----------
export function bricks(ctx, x0, y0, w, h, seed) {
  R(ctx, x0, y0, w, h, '#353041');
  const r = rng(seed);
  for (let row = 0, y = y0 + 1; y < y0 + h; row++, y += 8) {
    const off = row % 2 ? 9 : 0;
    for (let x = x0 - off; x < x0 + w; x += 18) {
      const v = r();
      const c = v < 0.12 ? '#514a64' : v > 0.9 ? '#423c52' : v > 0.6 ? '#49435a' : '#4b455c';
      const bx = Math.max(x, x0), bw = Math.min(x + 17, x0 + w) - bx, bh = Math.min(7, y0 + h - y);
      if (bw > 0 && bh > 0) {
        R(ctx, bx, y, bw, bh, c); R(ctx, bx, y, bw, 1, mix(c, '#ffffff', 0.08));
        if (bh > 2) R(ctx, bx, y + bh - 1, bw, 1, mix(c, '#000000', 0.1));
        if (v > 0.45 && v < 0.52 && bw > 8) R(ctx, bx + 3, y + 3, 4, 1, mix(c, '#000000', 0.14));
      }
    }
  }
  const g = ctx.createLinearGradient(0, y0, 0, y0 + 10);
  g.addColorStop(0, 'rgba(12,8,22,0.4)'); g.addColorStop(1, 'rgba(12,8,22,0)');
  ctx.fillStyle = g; ctx.fillRect(x0, y0, w, 10);
}
export function planks(ctx, x0, y0, w, h, seed) {
  const r = rng(seed);
  for (let y = y0; y < y0 + h; y += 6) {
    const off = Math.floor(r() * 40), bh = Math.min(6, y0 + h - y);
    R(ctx, x0, y, w, bh, '#7a4e33'); R(ctx, x0, y, w, 1, '#8f6040'); R(ctx, x0, y + bh - 1, w, 1, '#6a4129');
    for (let x = x0 - off; x < x0 + w; x += 44) { if (x > x0) R(ctx, x, y, 1, bh, '#5a3622'); if (x + 12 > x0 && x + 20 < x0 + w) R(ctx, x + 12, y + 3, 8, 1, '#6f462d'); }
  }
  const g = ctx.createLinearGradient(0, y0, 0, y0 + 10);
  g.addColorStop(0, 'rgba(20,8,10,0.35)'); g.addColorStop(1, 'rgba(20,8,10,0)');
  ctx.fillStyle = g; ctx.fillRect(x0, y0, w, 10);
}
export function tiles(ctx, x0, y0, w, h, a = '#ddd5c4', b = '#b8c9c2') {
  for (let y = y0, j = 0; y < y0 + h; y += 10, j++) for (let x = x0, i = 0; x < x0 + w; x += 10, i++) {
    const c = (i + j) % 2 ? b : a, tw = Math.min(10, x0 + w - x), th = Math.min(10, y0 + h - y);
    R(ctx, x, y, tw, th, c); R(ctx, x, y, tw, 1, mix(c, '#ffffff', 0.25)); R(ctx, x, y, 1, th, mix(c, '#ffffff', 0.12));
  }
  const g = ctx.createLinearGradient(0, y0, 0, y0 + 10);
  g.addColorStop(0, 'rgba(40,30,50,0.28)'); g.addColorStop(1, 'rgba(40,30,50,0)');
  ctx.fillStyle = g; ctx.fillRect(x0, y0, w, 10);
}
export function carpet(ctx, x0, y0, w, h, c = '#4a5068') {
  R(ctx, x0, y0, w, h, c);
  for (let y = y0; y < y0 + h; y += 2) for (let x = x0 + ((y >> 1) % 2) * 2; x < x0 + w; x += 4) R(ctx, x, y, 1, 1, mix(c, '#ffffff', 0.07));
}
export function rug(ctx, x, y, w, h, c) {
  R(ctx, x, y, w, h, mix(c, '#1a1024', 0.3)); R(ctx, x + 2, y + 2, w - 4, h - 4, c); R(ctx, x + 4, y + 4, w - 8, h - 8, mix(c, '#1a1024', 0.18));
  R(ctx, x + 6, y + 6, w - 12, h - 12, c);
  for (let i = x + 1; i < x + w - 1; i += 3) { R(ctx, i, y - 1, 1, 1, mix(c, '#ffffff', 0.3)); R(ctx, i, y + h, 1, 1, mix(c, '#ffffff', 0.3)); }
}

// ---------- on the wall ----------
export function windowPane(ctx, x, y, w, h, sky, seed, curtains) {
  R(ctx, x - 2, y - 2, w + 4, h + 4, INK);
  R(ctx, x - 1, y - 1, w + 2, h + 2, '#6a6485'); R(ctx, x - 1, y - 1, w + 2, 1, '#8a84a6');
  const ix = x + 1, iy = y + 1, iw = w - 2, ih = h - 2;
  R(ctx, x, y, w, h, INK);
  for (let i = 0; i < ih; i++) R(ctx, ix, iy + i, iw, 1, band(sky.bands, i / (ih - 1)));
  const r = rng(seed);
  if (sky.stars) for (let i = 0; i < iw / 2.5; i++) R(ctx, ix + Math.floor(r() * iw), iy + Math.floor(r() * ih * 0.5), 1, 1, r() < 0.3 ? '#ffffff' : 'rgba(255,255,255,0.55)');
  if (sky.moon) { const mx = ix + 6 + Math.floor(r() * (iw - 16)); R(ctx, mx + 1, iy + 3, 4, 6, '#f4f0d8'); R(ctx, mx, iy + 4, 6, 4, '#f4f0d8'); R(ctx, mx + 3, iy + 4, 2, 2, '#d8d2b4'); R(ctx, mx + 1, iy + 4, 1, 1, '#ffffff'); }
  else if (sky.sun) { const sx = ix + 6 + Math.floor(r() * (iw - 16)), sy = iy + Math.floor(ih * 0.42); R(ctx, sx + 1, sy, 5, 7, sky.sun); R(ctx, sx, sy + 1, 7, 5, sky.sun); }
  if (sky.clouds) for (let i = 0; i < 3; i++) { const cx = ix + Math.floor(r() * (iw - 14)), cy = iy + 3 + Math.floor(r() * 6); R(ctx, cx, cy, 12, 2, '#ffffff'); R(ctx, cx + 2, cy - 1, 7, 1, '#ffffff'); R(ctx, cx + 3, cy + 2, 6, 1, '#eaf3fb'); }
  // far skyline, then the near one with lit windows
  let bx = ix;
  while (bx < ix + iw) { const bw = 4 + Math.floor(r() * 7), bh = Math.floor(ih * (0.35 + r() * 0.35)); R(ctx, bx, iy + ih - bh, Math.min(bw, ix + iw - bx), bh, sky.far); bx += bw + Math.floor(r() * 3); }
  bx = ix;
  while (bx < ix + iw) {
    const bw = 5 + Math.floor(r() * 8), bh = Math.floor(ih * (0.2 + r() * 0.4)), top = iy + ih - bh, cw = Math.min(bw, ix + iw - bx);
    R(ctx, bx, top, cw, bh, sky.city);
    if (r() < 0.3 && bw > 5) { R(ctx, bx + 2, top - 3, 1, 3, sky.city); if (sky.k !== 'day') R(ctx, bx + 2, top - 4, 1, 1, '#ff6b6b'); }
    if (r() < 0.3 && cw > 4) R(ctx, bx + 1, top - 1, cw - 2, 1, sky.city);
    for (let wy = top + 2; wy < iy + ih - 1; wy += 3) for (let wx = bx + 1; wx < bx + cw - 1; wx += 2) if (r() < (sky.k === 'day' ? 0.22 : 0.4)) R(ctx, wx, wy, 1, 2, sky.lit);
    bx += bw;
  }
  // glass shine, mullions, sill
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  for (let i = 0; i < 6; i++) ctx.fillRect(ix + 4 + i, iy + ih - 1 - i * 3, 1, 3), ctx.fillRect(ix + 8 + i, iy + ih - 1 - i * 3, 1, 3);
  const panes = Math.max(2, Math.round(w / 26));
  for (let i = 1; i < panes; i++) { const mx = x + Math.round((w * i) / panes); R(ctx, mx - 1, y, 3, h, INK); R(ctx, mx, y, 1, h, '#6a6485'); }
  R(ctx, x - 4, y + h + 2, w + 8, 4, INK); R(ctx, x - 3, y + h + 2, w + 6, 3, '#6d6684'); R(ctx, x - 3, y + h + 2, w + 6, 1, '#9a93b4');
  if (curtains) for (const cx of [x - 7, x + w - 1]) {
    R(ctx, cx - 1, y - 5, 10, h + 10, INK); R(ctx, cx, y - 4, 8, h + 8, '#9c2f3a');
    for (let i = 1; i < 8; i += 3) { R(ctx, cx + i, y - 4, 1, h + 8, '#c4505a'); R(ctx, cx + i + 1, y - 4, 1, h + 8, '#6e1f28'); }
    R(ctx, cx, y + h - 6, 8, 2, '#e6c46a');
  }
  if (curtains) { R(ctx, x - 10, y - 7, w + 20, 3, INK); R(ctx, x - 9, y - 7, w + 18, 2, '#e6c46a'); }
}
export function corkboard(ctx, x, y, seed) {
  box(ctx, x, y, 34, 22, '#7a5238', '#96684a', '#5a3a26');
  R(ctx, x + 2, y + 2, 30, 18, '#c09064');
  for (let i = 0; i < 26; i++) R(ctx, x + 2 + ((i * 37 + seed) % 30), y + 2 + ((i * 11 + seed) % 18), 1, 1, '#a87a50');
  const r = rng(seed), notes = ['#ffd86b', '#ff9fb0', '#8fe3c9', '#9fc4ff', '#ffffff', '#ffb36b'];
  for (let i = 0; i < 6; i++) {
    const nx = x + 3 + (i % 3) * 10 + Math.floor(r() * 3), ny = y + 3 + Math.floor(i / 3) * 9 + Math.floor(r() * 2), c = notes[Math.floor(r() * notes.length)];
    R(ctx, nx, ny, 7, 6, c); R(ctx, nx, ny + 5, 7, 1, mix(c, '#000000', 0.18)); R(ctx, nx + 1, ny + 2, 4, 1, mix(c, '#000000', 0.3)); R(ctx, nx + 1, ny + 4, 3, 1, mix(c, '#000000', 0.3));
    R(ctx, nx + 3, ny - 1, 2, 2, i % 2 ? '#e0564d' : '#4f8fe6');
  }
}
export function whiteboard(ctx, x, y, seed) {
  box(ctx, x, y, 38, 24, '#c9ccd8', '#e6e8f0', '#9da2b5');
  R(ctx, x + 2, y + 2, 34, 17, '#f4f6fb'); R(ctx, x + 2, y + 2, 34, 1, '#ffffff');
  const r = rng(seed);
  for (let i = 0; i < 4; i++) R(ctx, x + 4, y + 4 + i * 3, 8 + Math.floor(r() * 9), 1, ['#4f8fe6', '#e0564d', '#3a3d50', '#5cc06b'][i]);
  for (let i = 0; i < 5; i++) { const h = 3 + Math.floor(r() * 9); R(ctx, x + 23 + i * 3, y + 17 - h, 2, h, i % 2 ? '#5cc06b' : '#4f8fe6'); }
  R(ctx, x + 22, y + 4, 1, 14, '#8a92ab'); R(ctx, x + 22, y + 17, 14, 1, '#8a92ab');
  R(ctx, x + 2, y + 20, 34, 2, '#b3b8c9'); R(ctx, x + 5, y + 19, 5, 2, '#e0564d'); R(ctx, x + 12, y + 19, 5, 2, '#4f8fe6'); R(ctx, x + 28, y + 19, 6, 2, '#3a3d50');
}
export function wallShelf(ctx, x, y, seed) {
  const r = rng(seed);
  for (const sy of [y + 10, y + 24]) {
    let bx = x + 2;
    const end = sy === y + 10 ? x + 18 : x + 28;
    while (bx < end - 2) { const bw = 2 + Math.floor(r() * 2), bh = 6 + Math.floor(r() * 4), c = BOOKS[Math.floor(r() * BOOKS.length)]; R(ctx, bx - 1, sy - bh - 1, bw + 2, bh + 1, INK); R(ctx, bx, sy - bh, bw, bh, c); R(ctx, bx, sy - bh, 1, bh, mix(c, '#ffffff', 0.3)); R(ctx, bx, sy - bh + 2, bw, 1, mix(c, '#000000', 0.25)); bx += bw + 1; }
    box(ctx, x, sy, 30, 2, '#a06a42', '#c98a58', '#7a4a2c');
    R(ctx, x + 3, sy + 3, 1, 2, INK); R(ctx, x + 26, sy + 3, 1, 2, INK);
  }
  // a little trophy on the top shelf
  spr(ctx, x + 21, y + 1, 7, 9, (c) => { R(c, 1, 0, 5, 4, '#f2c94a'); R(c, 0, 1, 7, 2, '#f2c94a'); R(c, 3, 4, 1, 3, '#d9a21f'); R(c, 1, 7, 5, 2, '#8a5634'); R(c, 2, 1, 1, 2, '#fff0a6'); });
}
// The face only; the hands are drawn live by clockHands.
export function clock(ctx, x, y) {
  spr(ctx, x, y, 13, 13, (c) => {
    ell(c, 6.5, 6.5, 6.5, 6.5, '#5a5d6e'); ell(c, 6.5, 6.5, 5.3, 5.3, '#f4f1e8');
    for (const [a, b] of [[6, 2], [6, 10], [2, 6], [10, 6]]) R(c, a, b, 1, 1, '#9a97ae');
  });
  mark('clock', x, y);
}
// h, m, s: the time to show (the floor passes the PC's clock).
export function clockHands(ctx, x, y, h, m, s) {
  const hand = (ang, len, col) => { ctx.fillStyle = col; for (let i = 0; i <= len; i++) ctx.fillRect(Math.round(x + 6 + Math.sin(ang) * i), Math.round(y + 6 - Math.cos(ang) * i), 1, 1); };
  hand((m / 60) * Math.PI * 2, 4, '#5a5d6e');
  hand((((h % 12) + m / 60) / 12) * Math.PI * 2, 2, INK);
  const a = (s / 60) * Math.PI * 2;
  R(ctx, Math.round(x + 6 + Math.sin(a) * 4), Math.round(y + 6 - Math.cos(a) * 4), 1, 1, '#e0564d');
}
export function poster(ctx, x, y, seed) {
  const c = ['#ff8f6b', '#7b68dd', '#3fb9a8', '#f2c94a'][seed % 4];
  box(ctx, x, y, 20, 26, '#f4f1e8', '#ffffff', '#cfcabb');
  R(ctx, x + 2, y + 2, 16, 14, c);
  if (seed % 2) { R(ctx, x + 2, y + 11, 16, 5, mix(c, '#1a1024', 0.35)); R(ctx, x + 5, y + 7, 6, 4, mix(c, '#1a1024', 0.35)); R(ctx, x + 12, y + 4, 4, 4, '#fff8d6'); }
  else { R(ctx, x + 6, y + 5, 8, 8, mix(c, '#ffffff', 0.55)); R(ctx, x + 8, y + 7, 4, 4, c); }
  R(ctx, x + 3, y + 18, 14, 2, '#3a3d50'); R(ctx, x + 3, y + 21, 10, 1, '#9a97ae'); R(ctx, x + 3, y + 23, 12, 1, '#9a97ae');
}
export function picture(ctx, x, y, seed) {
  box(ctx, x, y, 18, 14, '#d9c08a', '#f0dcaa', '#a88f5a');
  const c = ['#86c1ea', '#f6b8a0', '#b6a2ff', '#a6e3a1'][seed % 4];
  R(ctx, x + 2, y + 2, 14, 10, c); R(ctx, x + 2, y + 8, 14, 4, mix(c, '#1a4030', 0.5)); R(ctx, x + 5, y + 6, 5, 3, mix(c, '#1a4030', 0.4)); R(ctx, x + 11, y + 3, 3, 3, '#fff8d6');
}
export function neon(ctx, x, y, text, col = '#ff7ab8') {
  const w = text.length * 6 + 7;
  box(ctx, x, y, w, 15, '#2a2433', '#3d3650', '#1d1826');
  drawText(ctx, text, x + 4, y + 4, mix(col, '#000000', 0.45)); drawText(ctx, text, x + 4, y + 4, col);
  ctx.fillStyle = 'rgba(255,122,184,0.12)'; ctx.fillRect(x - 2, y - 2, w + 4, 19);
  return w;
}

// ---------- standing on the floor ----------
export function plant(ctx, x, base, kind = 0) {
  if (kind === 1) { // small bush
    spr(ctx, x, base - 18, 14, 18, (c) => {
      ell(c, 7, 6, 6, 5, '#3f9a5a'); ell(c, 4, 8, 4, 4, '#3f9a5a'); ell(c, 10, 8, 4, 4, '#2f7d48'); ell(c, 6, 4, 3, 2.4, '#5cc07a');
      R(c, 4, 6, 1, 1, '#7fd89a'); R(c, 9, 5, 1, 1, '#2f7d48'); R(c, 6, 9, 2, 1, '#2f7d48');
      R(c, 3, 12, 8, 6, '#c0643a'); R(c, 2, 11, 10, 2, '#d9784a'); R(c, 3, 11, 5, 1, '#eea07a'); R(c, 9, 13, 2, 5, '#9a4c2a');
    });
  } else if (kind === 2) { // snake plant
    spr(ctx, x, base - 24, 14, 24, (c) => {
      for (const [lx, top, col] of [[2, 4, '#3f9a5a'], [5, 0, '#4fae6a'], [8, 2, '#2f7d48'], [11, 6, '#3f9a5a']]) { R(c, lx, top + 1, 2, 16 - top, col); R(c, lx, top, 1, 1, col); R(c, lx, top + 3, 1, 12 - top, '#d8e08a'); }
      R(c, 2, 16, 10, 8, '#e9e8f0'); R(c, 1, 15, 12, 2, '#ffffff'); R(c, 10, 17, 2, 7, '#c8c7d4'); R(c, 3, 20, 6, 1, '#4f8fe6');
    });
  } else { // tall leafy
    spr(ctx, x, base - 30, 18, 30, (c) => {
      R(c, 8, 8, 2, 14, '#2f7d48');
      for (const [cx, cy, rx, ry, col] of [[9, 5, 4, 5, '#3f9a5a'], [4, 9, 4, 3, '#3f9a5a'], [14, 9, 4, 3, '#2f7d48'], [3, 15, 3, 3, '#4fae6a'], [15, 15, 3, 3, '#2f7d48'], [9, 12, 4, 3, '#4fae6a']]) ell(c, cx, cy, rx, ry, col);
      for (const [px, py] of [[8, 2], [3, 8], [8, 11], [2, 14]]) R(c, px, py, 2, 1, '#7fd89a');
      for (const [px, py] of [[11, 7], [15, 11], [16, 16], [10, 14]]) R(c, px, py, 1, 2, '#256a3c');
      R(c, 4, 22, 10, 8, '#c0643a'); R(c, 3, 21, 12, 2, '#d9784a'); R(c, 4, 21, 6, 1, '#eea07a'); R(c, 12, 23, 2, 7, '#9a4c2a'); R(c, 5, 26, 6, 1, '#a8552f');
    });
  }
}
export function cooler(ctx, x, base) {
  spr(ctx, x, base - 36, 14, 36, (c) => {
    R(c, 3, 0, 8, 2, '#7fc4e8'); R(c, 2, 2, 10, 11, '#9fd8f5'); R(c, 3, 3, 2, 8, '#d8f3ff'); R(c, 9, 3, 2, 9, '#6fb4dc'); R(c, 2, 9, 10, 1, '#b8e6fa');
    R(c, 3, 13, 8, 2, '#c8c7d4');
    R(c, 0, 15, 14, 21, '#e9e8f0'); R(c, 0, 15, 14, 1, '#ffffff'); R(c, 11, 16, 3, 20, '#c8c7d4');
    R(c, 2, 18, 9, 7, '#3a3d50'); R(c, 4, 20, 2, 3, '#4f8fe6'); R(c, 8, 20, 2, 3, '#e0564d'); R(c, 3, 25, 8, 2, '#9da2b5');
    R(c, 2, 29, 9, 1, '#c8c7d4'); R(c, 2, 32, 9, 1, '#c8c7d4'); R(c, 0, 35, 14, 1, '#9da2b5');
  });
}
export function cabinetCoffee(ctx, x, base) {
  box(ctx, x, base - 20, 30, 20, '#a86c42', '#c98a58', '#7a4a2c');
  R(ctx, x + 1, base - 11, 28, 1, '#7a4a2c'); R(ctx, x + 15, base - 19, 1, 18, '#7a4a2c');
  for (const [hx, hy] of [[6, 16], [20, 16], [6, 6], [20, 6]]) { R(ctx, x + hx, base - hy, 5, 2, INK); R(ctx, x + hx, base - hy, 5, 1, '#e6c46a'); }
  spr(ctx, x + 3, base - 36, 13, 15, (c) => { R(c, 0, 0, 13, 15, '#3a3d50'); R(c, 0, 0, 13, 2, '#565a6e'); R(c, 2, 3, 6, 3, '#7fe0c4'); R(c, 10, 3, 2, 2, '#e0564d'); R(c, 3, 8, 7, 7, '#23242e'); R(c, 4, 10, 5, 5, '#f4f1e8'); R(c, 4, 10, 5, 1, '#6a4129'); R(c, 11, 8, 2, 7, '#2a2c3a'); });
  spr(ctx, x + 19, base - 29, 8, 8, (c) => { R(c, 0, 0, 6, 8, '#e8574f'); R(c, 0, 0, 6, 1, '#ff8a80'); R(c, 6, 2, 2, 4, '#e8574f'); R(c, 4, 1, 2, 7, '#b83a34'); });
  mark('steam', x + 9, base - 27); mark('led', x + 13, base - 33);
}
export function bookcase(ctx, x, base, seed, w = 26, shelves = 4) {
  const r = rng(seed), h = shelves * 10 + 3;
  box(ctx, x, base - h, w, h, '#8a5634', '#a86c42', '#5e3a24');
  R(ctx, x + 2, base - h + 2, w - 4, h - 4, '#4a2c1a');
  for (let s = 0; s < shelves; s++) {
    const sy = base - h + 2 + s * 10;
    let bx = x + 2;
    while (bx < x + w - 4) {
      if (r() < 0.12) { bx += 3; continue; }
      const bw = 2 + (r() < 0.3 ? 1 : 0), bh = 5 + Math.floor(r() * 3), c = BOOKS[Math.floor(r() * BOOKS.length)];
      R(ctx, bx, sy + 8 - bh, bw, bh, c); R(ctx, bx, sy + 8 - bh, 1, bh, mix(c, '#ffffff', 0.3)); R(ctx, bx, sy + 9 - bh, bw, 1, mix(c, '#000000', 0.25));
      bx += bw + (r() < 0.2 ? 1 : 0);
    }
    R(ctx, x + 2, sy + 8, w - 4, 2, '#a86c42'); R(ctx, x + 2, sy + 9, w - 4, 1, '#6a4129');
  }
}
export function filing(ctx, x, base, c = '#7c8196') {
  box(ctx, x, base - 30, 20, 30, c);
  for (let i = 0; i < 3; i++) { const y = base - 28 + i * 9; R(ctx, x + 2, y, 16, 8, mix(c, '#ffffff', 0.12)); R(ctx, x + 2, y + 7, 16, 1, mix(c, '#000000', 0.25)); R(ctx, x + 7, y + 3, 6, 2, INK); R(ctx, x + 7, y + 3, 6, 1, '#d5d8e3'); R(ctx, x + 4, y + 1, 4, 2, '#f4f1e8'); }
}
export function printer(ctx, x, base) {
  box(ctx, x, base - 14, 32, 14, '#8a5634', '#a86c42', '#5e3a24');
  R(ctx, x + 2, base - 11, 13, 9, '#6a4129'); R(ctx, x + 17, base - 11, 13, 9, '#6a4129'); R(ctx, x + 12, base - 8, 2, 3, '#e6c46a'); R(ctx, x + 18, base - 8, 2, 3, '#e6c46a');
  spr(ctx, x + 3, base - 31, 26, 16, (c) => {
    R(c, 5, 0, 16, 5, '#ffffff'); R(c, 7, 1, 10, 1, '#c9ccd8'); R(c, 7, 3, 8, 1, '#c9ccd8');
    R(c, 0, 4, 26, 12, '#e3e5ee'); R(c, 0, 4, 26, 2, '#f6f7fb'); R(c, 0, 9, 26, 1, '#b3b8c9'); R(c, 22, 6, 4, 10, '#c9ccd8');
    R(c, 3, 11, 18, 3, '#3a3d50'); R(c, 5, 12, 14, 2, '#ffffff'); R(c, 19, 6, 2, 2, '#5cc06b'); R(c, 15, 6, 2, 2, '#f2c94a');
  });
}
export function bin(ctx, x, base) {
  spr(ctx, x, base - 14, 11, 14, (c) => { R(c, 0, 2, 11, 2, '#8a8fa6'); R(c, 1, 4, 9, 10, '#6c7186'); R(c, 8, 4, 2, 10, '#555a6e'); for (let i = 2; i < 8; i += 2) R(c, i, 6, 1, 6, '#555a6e'); R(c, 2, 0, 4, 3, '#f4f1e8'); R(c, 6, 1, 3, 2, '#ffd86b'); });
}
export function lamp(ctx, x, base) {
  spr(ctx, x, base - 44, 16, 44, (c) => { R(c, 3, 0, 10, 2, '#fbe9a8'); R(c, 2, 2, 12, 4, '#f6d77a'); R(c, 1, 6, 14, 4, '#f0c85a'); R(c, 11, 2, 3, 8, '#d9a93a'); R(c, 7, 10, 2, 30, '#3a3d50'); R(c, 3, 40, 10, 2, '#565a6e'); R(c, 2, 42, 12, 2, '#3a3d50'); });
  const g = ctx.createRadialGradient(x + 8, base - 36, 2, x + 8, base - 30, 30);
  g.addColorStop(0, 'rgba(255,230,150,0.16)'); g.addColorStop(1, 'rgba(255,230,150,0)');
  ctx.fillStyle = g; ctx.fillRect(x - 24, base - 62, 64, 64);
}
// The back and seat go behind whoever sits on it (b); the arms and the front in front (f).
export function couch(b, f, x, base, w, c) {
  const [m, d, dd] = [c, mix(c, '#1a1024', 0.22), mix(c, '#1a1024', 0.42)];
  spr(b, x, base - 34, w, 34, (k) => {
    R(k, 1, 0, w - 2, 22, m); R(k, 0, 1, w, 20, m); R(k, 1, 0, w - 2, 1, mix(m, '#ffffff', 0.25)); R(k, 2, 1, w - 4, 1, mix(m, '#ffffff', 0.12));
    const n = Math.max(1, Math.round(w / 24)), cw = (w - 4) / n;
    for (let i = 0; i < n; i++) { const cx = Math.round(2 + i * cw); R(k, cx, 4, Math.round(cw) - 1, 15, mix(m, '#ffffff', 0.07)); R(k, cx + Math.round(cw) - 1, 3, 1, 17, d); R(k, cx, 18, Math.round(cw) - 1, 1, d); }
    R(k, 0, 21, w, 13, d);
  });
  spr(f, x - 5, base - 22, 8, 22, (k) => { R(k, 0, 2, 8, 20, m); R(k, 1, 0, 6, 3, m); R(k, 1, 0, 5, 1, mix(m, '#ffffff', 0.3)); R(k, 6, 3, 2, 19, d); });
  spr(f, x + w - 3, base - 22, 8, 22, (k) => { R(k, 0, 2, 8, 20, m); R(k, 1, 0, 6, 3, m); R(k, 1, 0, 5, 1, mix(m, '#ffffff', 0.3)); R(k, 6, 3, 2, 19, d); R(k, 0, 3, 1, 19, d); });
  spr(b, x + 2, base - 9, w - 4, 9, (k) => { R(k, 0, 0, w - 4, 6, d); R(k, 0, 0, w - 4, 1, mix(m, '#ffffff', 0.15)); R(k, 0, 5, w - 4, 1, dd); R(k, 1, 6, 3, 3, '#3a2a26'); R(k, w - 8, 6, 3, 3, '#3a2a26'); });
}
export function beanbag(b, f, cx, base, c) {
  spr(b, cx - 14, base - 30, 28, 30, (k) => { ell(k, 14, 13, 13, 13, c); ell(k, 14, 21, 14, 9, c); ell(k, 9, 8, 5, 4, mix(c, '#ffffff', 0.25)); });
  R(b, cx - 9, base - 4, 18, 3, mix(c, '#1a1024', 0.3));
}

// ---------- desks ----------
export const WOOD = { top: '#e3a96f', hi: '#f6cf9c', lo: '#c48a52', front: '#b8743f', frontLo: '#8f5530', ped: '#c98a52', pedHi: '#dba06a', pedLo: '#a26838', line: '#7a4528', handle: '#5a3018' };
export const WALNUT = { top: '#8a5634', hi: '#b07a4e', lo: '#6a3f26', front: '#6a3f26', frontLo: '#4e2c1a', ped: '#7a4a2c', pedHi: '#8f5a38', pedLo: '#5e3a24', line: '#3e2416', handle: '#e6c46a' };
export function deskFront(ctx, x0, top, w, wood = WOOD) {
  R(ctx, x0 + 2, top + 25, w - 4, 2, 'rgba(10,6,20,0.32)');
  R(ctx, x0 - 2, top - 1, w + 4, 8, INK);
  R(ctx, x0 - 1, top, w + 2, 6, wood.top); R(ctx, x0 - 1, top, w + 2, 1, wood.hi); R(ctx, x0 - 1, top + 5, w + 2, 1, wood.lo);
  for (let x = x0 + 5; x < x0 + w - 8; x += 17) R(ctx, x, top + 2 + ((x >> 2) % 2), 7, 1, wood.lo);
  R(ctx, x0, top + 6, w, 6, INK); R(ctx, x0 + 1, top + 7, w - 2, 4, wood.front); R(ctx, x0 + 1, top + 7, w - 2, 1, wood.frontLo);
  const pw = 19;
  R(ctx, x0 + pw + 1, top + 11, w - 2 * pw - 2, 13, 'rgba(18,12,28,0.55)');
  for (const px of [x0 + 1, x0 + w - 1 - pw]) {
    R(ctx, px - 1, top + 11, pw + 2, 15, INK);
    R(ctx, px, top + 11, pw, 14, wood.ped); R(ctx, px + pw - 2, top + 11, 2, 14, wood.pedLo);
    for (const dy of [12, 19]) { R(ctx, px + 1, top + dy, pw - 3, 5, wood.pedHi); R(ctx, px + 1, top + dy + 5, pw - 3, 1, wood.line); R(ctx, px + 6, top + dy + 2, 6, 2, wood.handle); R(ctx, px + 6, top + dy + 2, 6, 1, mix(wood.handle, '#ffffff', 0.25)); }
  }
}
export function chairBack(ctx, cx, top, boss) {
  const w = boss ? 34 : 28, h = boss ? 44 : 27, x = cx - (w >> 1), y = top - h;
  const c = boss ? ['#7a2e36', '#9c4048', '#5a1f26'] : ['#3e4152', '#565a6e', '#2f3140'];
  spr(ctx, x, y, w, h + 2, (k) => {
    R(k, 2, 0, w - 4, h + 2, c[0]); R(k, 0, 2, w, h, c[0]); R(k, 1, 1, w - 2, h, c[0]);
    R(k, 2, 1, w - 5, 1, c[1]); R(k, 1, 2, 1, 6, c[1]); R(k, w - 3, 2, 2, h, c[2]);
    R(k, 4, 4, w - 9, h - 6, mix(c[0], '#ffffff', 0.06));
    if (boss) for (let yy = 6; yy < h - 4; yy += 7) for (let xx = 6 + ((yy / 7) % 2 ? 4 : 0); xx < w - 5; xx += 8) { R(k, xx, yy, 2, 2, c[2]); R(k, xx, yy, 1, 1, c[1]); }
    else for (let yy = 6; yy < h - 3; yy += 4) R(k, 5, yy, w - 11, 1, c[2]);
  });
}
export function chairBase(ctx, cx, top) {
  R(ctx, cx - 1, top + 11, 3, 9, '#3d4050'); R(ctx, cx - 8, top + 20, 17, 2, '#3d4050'); R(ctx, cx - 8, top + 20, 17, 1, '#5a5d6e');
  for (const x of [cx - 9, cx + 7]) { R(ctx, x, top + 22, 3, 2, '#23242e'); }
}
export function keyboard(ctx, cx, top) {
  R(ctx, cx - 12, top + 1, 24, 5, INK); R(ctx, cx - 11, top + 1, 22, 4, '#d5d8e3'); R(ctx, cx - 11, top + 4, 22, 1, '#a9adbf');
  for (let x = cx - 10; x < cx + 10; x += 2) { R(ctx, x, top + 2, 1, 1, '#8f94aa'); R(ctx, x + ((x >> 1) % 2), top + 3, 1, 1, '#a9adbf'); }
}
// Returns the screen's inner rectangle.
export function monitorFrame(ctx, cx, top, w = 28) {
  const h = 20, x = cx - (w >> 1), y = top - 26;
  R(ctx, cx - 3, y + h, 6, 5, INK); R(ctx, cx - 2, y + h, 4, 5, '#4b4f63'); R(ctx, cx - 2, y + h, 1, 5, '#6a6f88');
  R(ctx, cx - 8, top - 2, 16, 3, INK); R(ctx, cx - 7, top - 2, 14, 2, '#5d6178'); R(ctx, cx - 7, top - 2, 14, 1, '#7d829a');
  R(ctx, x, y - 1, w, h + 2, INK); R(ctx, x - 1, y, w + 2, h, INK);
  R(ctx, x, y, w, h, '#3b3f53'); R(ctx, x, y, w, 1, '#5f6480'); R(ctx, x + w - 1, y + 1, 1, h - 1, '#2a2d3b'); R(ctx, x, y + h - 2, w, 2, '#30334a');
  R(ctx, x + w - 4, y + h - 2, 2, 1, '#74dc96');
  return { x: x + 2, y: y + 2, w: w - 4, h: h - 5 };
}
// One or two low things on the desk, out past the monitor's foot.
export function deskItems(ctx, x0, top, w, side, seed) {
  const r = rng(seed);
  const x = side === 'L' ? x0 + w - 10 : x0 + 2;
  const kind = Math.floor(r() * 5);
  const mugc = ['#e8574f', '#4f8fe6', '#f2c94a', '#f4f1e8', '#5cc06b'][Math.floor(r() * 5)];
  if (kind === 0 || kind === 4) { spr(ctx, x, top - 6, 9, 8, (c) => { R(c, 0, 0, 7, 8, mugc); R(c, 0, 0, 7, 1, mix(mugc, '#ffffff', 0.45)); R(c, 1, 1, 5, 1, '#5a3420'); R(c, 5, 1, 2, 7, mix(mugc, '#000000', 0.2)); R(c, 7, 2, 2, 1, mugc); R(c, 8, 3, 1, 2, mugc); R(c, 7, 5, 2, 1, mugc); }); return { x: x + 3, y: top - 8 }; }
  if (kind === 1) spr(ctx, x - 1, top - 3, 11, 6, (c) => { R(c, 1, 0, 10, 4, '#e6e2d4'); R(c, 0, 2, 10, 4, '#f4f1e8'); R(c, 1, 3, 6, 1, '#b5b0a0'); R(c, 1, 5, 8, 1, '#cfcabb'); });
  else if (kind === 2) spr(ctx, x, top - 9, 8, 11, (c) => { ell(c, 4, 3, 4, 3, '#3f9a5a'); R(c, 2, 1, 2, 1, '#7fd89a'); R(c, 5, 3, 2, 2, '#2f7d48'); R(c, 1, 6, 6, 5, '#e9e8f0'); R(c, 5, 6, 2, 5, '#c8c7d4'); });
  else spr(ctx, x, top - 4, 8, 6, (c) => { R(c, 0, 1, 4, 4, '#ffd86b'); R(c, 4, 0, 4, 4, '#ff9fb0'); R(c, 3, 3, 4, 3, '#8fe3c9'); });
  return null;
}

// ---------- screens ----------
export function screen(ctx, s, mode, t, seed) {
  const { x, y, w, h } = s;
  const cx = x + (w >> 1), cy = y + (h >> 1);
  switch (mode) {
    case 'code': {
      R(ctx, x, y, w, h, '#14323b'); R(ctx, x, y, w, 2, '#1d4652'); R(ctx, x + 1, y, 1, 1, '#ff6b6b'); R(ctx, x + 3, y, 1, 1, '#ffd34d');
      const scroll = Math.floor(t * 2.4 + (seed % 13));
      const cols = ['#7fe0c4', '#ffd36b', '#ff8fb0', '#8fb5ff', '#c5cde0'];
      const lines = Math.floor((h - 4) / 2);
      for (let i = 0; i < lines; i++) {
        const rr = rng(seed + (scroll + i) * 7919);
        const ind = Math.floor(rr() * 3) * 2;
        let px = x + 1 + ind;
        for (let k = 0; k < 3 && px < x + w - 3; k++) { const len = 2 + Math.floor(rr() * 6); R(ctx, px, y + 3 + i * 2, Math.min(len, x + w - 1 - px), 1, cols[Math.floor(rr() * cols.length)]); px += len + 1; if (rr() < 0.35) break; }
      }
      if ((t * 2) % 1 < 0.5) R(ctx, x + 2, y + h - 2, 2, 1, '#ffffff');
      break;
    }
    case 'ok': {
      R(ctx, x, y, w, h, '#15383a');
      for (let i = 0; i < 4; i++) { R(ctx, x + 2, y + 2 + i * 3, 2, 2, '#7fe0c4'); R(ctx, x + 5, y + 2 + i * 3, 5 + ((i * 3) % 4), 1, '#8fb3b0'); }
      R(ctx, x + w - 11, y + 2, 10, 10, '#1f8a55'); R(ctx, x + w - 10, y + 3, 8, 8, '#2fbf6f');
      drawIcon(ctx, 'check', x + w - 10, y + 4, '#eafff2');
      break;
    }
    case 'q': {
      R(ctx, x, y, w, h, (t * 1.5) % 1 < 0.5 ? '#3d300c' : '#2e2409');
      R(ctx, cx - 6, cy - 5, 12, 11, '#5a4712'); drawIcon(ctx, 'q', cx - 4, cy - 3, '#ffd34d');
      break;
    }
    case 'review': {
      R(ctx, x, y, w, h, '#1a2b45');
      R(ctx, x + 1, y + 1, 12, h - 2, '#e9ecf5'); for (let i = 0; i < 5; i++) R(ctx, x + 2, y + 2 + i * 2, 5 + ((i * 3 + seed) % 5), 1, i === 1 ? '#5cc06b' : i === 3 ? '#e0564d' : '#8a92ab');
      R(ctx, x + w - 10, y + 2, 9, 10, '#2f8fd0'); drawIcon(ctx, 'bang', x + w - 9, y + 3, '#ffffff');
      break;
    }
    case 'err': {
      R(ctx, x, y, w, h, (t * 2.5) % 1 < 0.5 ? '#4a1418' : '#36101a');
      drawIcon(ctx, 'cross', cx - 4, cy - 3, '#ff6b6b');
      for (let i = 0; i < 3; i++) R(ctx, x + 2, y + 2 + i * 4, 3 + i, 1, '#a84a4a');
      break;
    }
    case 'saver': {
      R(ctx, x, y, w, h, '#0d0f1c');
      const px = x + Math.floor((Math.sin(t * 0.9 + seed) * 0.5 + 0.5) * (w - 5)), py = y + Math.floor((Math.cos(t * 1.3 + seed) * 0.5 + 0.5) * (h - 4));
      R(ctx, px, py, 5, 3, ['#ff8fb0', '#7fe0c4', '#ffd36b'][Math.floor(t / 3) % 3]);
      break;
    }
    case 'off': R(ctx, x, y, w, h, '#15171f'); R(ctx, x + 1, y + 1, 5, 1, '#262a38'); R(ctx, x + 1, y + 2, 1, 3, '#262a38'); break;
    case 'chart': {
      R(ctx, x, y, w, h, '#141c30');
      for (let i = 0; i < 6; i++) { const bh = 2 + Math.floor((Math.sin(t * 0.7 + i * 1.7 + seed) * 0.5 + 0.5) * (h - 5)); R(ctx, x + 2 + i * 4, y + h - 1 - bh, 3, bh, i % 2 ? '#5ec2ff' : '#74dc96'); }
      R(ctx, x + 1, y + 1, 8, 1, '#8fb5ff');
      break;
    }
    case 'video': {
      R(ctx, x, y, w, h, '#2a1640');
      const k = Math.floor(t * 3) % 4;
      R(ctx, x + 3 + k, y + 3, 8, 6, '#ff8fb0'); R(ctx, x + 14 - k, y + 6, 6, 5, '#7fe0c4'); R(ctx, x + 1, y + h - 2, w - 2, 1, '#4a2a6a'); R(ctx, x + 1, y + h - 2, Math.floor(((t * 0.2) % 1) * (w - 2)), 1, '#ff5d5d');
      break;
    }
  }
}
// At night a screen lights the wall just around it: a soft falloff, no hard box.
// One small picture per colour, made once: the floor stamps it every frame.
const GLOW = { code: '127,224,196', ok: '47,191,111', q: '255,211,77', review: '94,194,255', err: '255,93,93', chart: '94,194,255', video: '255,143,176', saver: '140,150,255' };
const glowCache = new Map();
export function glow(ctx, s, mode, night) {
  if (!night || !GLOW[mode]) return;
  const r = Math.round(s.w * 1.2);
  const key = mode + r;
  let cv = glowCache.get(key);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = cv.height = r * 2;
    const c = cv.getContext('2d'), g = c.createRadialGradient(r, r, 2, r, r, r);
    g.addColorStop(0, `rgba(${GLOW[mode]},0.2)`); g.addColorStop(1, `rgba(${GLOW[mode]},0)`);
    c.fillStyle = g; c.fillRect(0, 0, r * 2, r * 2);
    glowCache.set(key, cv);
  }
  ctx.drawImage(cv, Math.round(s.x + s.w / 2) - r, Math.round(s.y + s.h / 2) - r);
}

// ---------- small moving things ----------
export function zzz(ctx, x, y, t) {
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.6 + i / 3) % 1;
    const zx = x + Math.round(k * 9), zy = y - Math.round(k * 18), s = i === 0 ? 5 : 4;
    ctx.globalAlpha = 1 - k;
    R(ctx, zx, zy, s, 1, '#e9ecf5'); for (let j = 1; j < s - 1; j++) R(ctx, zx + s - 1 - j, zy + j, 1, 1, '#e9ecf5'); R(ctx, zx, zy + s - 1, s, 1, '#e9ecf5');
  }
  ctx.globalAlpha = 1;
}
export function steam(ctx, x, y, t) {
  for (let i = 0; i < 3; i++) { const k = (t * 0.7 + i * 0.33) % 1; ctx.globalAlpha = 0.55 * (1 - k); R(ctx, x + Math.round(Math.sin(k * 6 + i * 2) * 1.5), y - Math.round(k * 9), 1, 2, '#ffffff'); }
  ctx.globalAlpha = 1;
}
// A bigger, lazier puff: for the coffee machines.
export function puff(ctx, x, y, t) {
  for (let i = 0; i < 4; i++) {
    const k = (t * 0.45 + i * 0.25) % 1, w = k < 0.35 ? 1 : 2;
    ctx.globalAlpha = 0.5 * (1 - k);
    R(ctx, x + Math.round(Math.sin(k * 5 + i * 1.7) * 2), y - Math.round(k * 11), w, w, '#ffffff');
  }
  ctx.globalAlpha = 1;
}

// ---------- what each role keeps on its desk ----------
// Two small props per role, drawn once into the room's static layer: `xa` is the 9px slot on the desk in front
// of the monitor, `xb` the 8px slot at the end of the desk beside the person. Each slot is 12 rows tall and ends
// on the desk top. Returns true when slot a is used (false: the usual mug or plant goes there).
export function roleProps(ctx, role, xa, xb, top) {
  let X = xa;
  const y0 = top - 10;
  const d = (dx, dy, w, h, c) => R(ctx, X + dx, y0 + dy, w, h, c);
  const o = (dx, dy, w, h, c) => { R(ctx, X + dx - 1, y0 + dy, w + 2, h, INK); R(ctx, X + dx, y0 + dy - 1, w, h + 2, INK); R(ctx, X + dx, y0 + dy, w, h, c); R(ctx, X + dx, y0 + dy, w, 1, mix(c, '#ffffff', 0.35)); };
  const B = () => { X = xb; };
  const W = '#f4f1e8', G = '#9aa0b8', D = '#3a3d50', WD = '#8a5634', RD = '#e0564d', GR = '#5cc06b', YL = '#f2c94a', BL = '#4f8fe6';
  switch (role) {
    case 'lore': // old books; an inkwell and quill
      o(0, 9, 8, 2, '#8a3b3b'); o(1, 6, 7, 2, '#3f6a8a'); o(0, 3, 8, 2, '#b8923a'); d(6, 9, 1, 2, W); d(6, 3, 1, 2, W);
      B(); o(2, 8, 4, 4, '#2d2d3a'); d(5, 3, 1, 6, W); d(6, 0, 1, 5, W); d(7, 0, 1, 3, '#d4cfc2'); d(4, 6, 1, 2, '#d4cfc2');
      return true;
    case 'animation': // a light box; a wooden mannequin
      o(0, 7, 9, 5, '#e9f6ff'); d(2, 9, 5, 1, G); d(3, 8, 2, 1, G); d(0, 11, 9, 1, '#b5c8d8');
      B(); o(3, 1, 3, 3, '#d9a868'); d(4, 4, 1, 5, '#c08a4a'); d(2, 5, 5, 1, '#c08a4a'); d(1, 4, 1, 1, '#c08a4a'); d(6, 6, 1, 1, '#c08a4a'); d(3, 9, 1, 3, '#c08a4a'); d(5, 9, 1, 3, '#c08a4a'); o(2, 11, 5, 1, WD);
      return true;
    case 'modeling': // a drawing tablet; a clay bust on a turntable
      o(0, 8, 9, 4, D); d(1, 9, 7, 2, '#5ec2ff'); d(2, 9, 2, 1, W);
      B(); o(2, 2, 4, 4, '#c98a6a'); d(1, 6, 6, 4, '#b97a5a'); d(3, 3, 1, 1, '#8a5a40'); d(5, 3, 1, 1, '#8a5a40'); o(0, 10, 8, 2, '#5d6178');
      return true;
    case 'level': // a rolled blueprint; a traffic cone
      o(0, 8, 9, 4, BL); d(0, 8, 2, 4, W); d(3, 9, 5, 1, '#b5d4ff'); d(3, 11, 4, 1, '#b5d4ff');
      B(); o(1, 10, 7, 2, '#f28f3f'); o(3, 3, 3, 7, '#f28f3f'); d(3, 6, 3, 1, W); d(3, 8, 3, 1, W);
      return true;
    case 'art': // a palette; a cup of brushes
      o(0, 8, 9, 4, '#c9a47a'); d(1, 9, 2, 1, RD); d(4, 10, 2, 1, BL); d(6, 9, 2, 1, YL); d(2, 11, 2, 1, GR);
      B(); d(3, 1, 1, 6, WD); d(5, 2, 1, 5, WD); d(1, 3, 1, 4, WD); d(3, 0, 1, 2, RD); d(5, 1, 1, 2, GR); d(1, 2, 1, 2, BL); o(1, 7, 6, 5, '#86c1ea');
      return true;
    case 'audio': // a studio mic; a monitor speaker
      o(3, 1, 3, 5, G); d(3, 2, 3, 1, '#5d6178'); d(3, 4, 3, 1, '#5d6178'); d(4, 6, 1, 5, '#4b4f63'); o(2, 11, 5, 1, '#4b4f63');
      B(); o(1, 2, 6, 10, '#2d2d3a'); d(3, 3, 2, 2, '#5d6178'); d(2, 6, 4, 5, '#4b4f63'); d(3, 7, 2, 3, '#8fe6f5');
      return true;
    case 'tech': // a beaker; a graphics card
      o(2, 3, 5, 9, '#d8f3ff'); d(2, 7, 5, 5, GR); d(4, 5, 1, 1, GR); d(3, 8, 1, 1, '#c0f5d2'); d(1, 3, 7, 1, W);
      B(); o(0, 7, 8, 5, '#2f7d48'); d(1, 8, 3, 3, '#2d2d3a'); d(2, 9, 1, 1, G); d(5, 8, 2, 3, '#2d2d3a'); d(0, 11, 8, 1, YL);
      return true;
    case 'gameplay': // a gamepad; an energy drink
      o(0, 8, 9, 3, '#e9e8f0'); o(0, 10, 2, 2, '#e9e8f0'); o(7, 10, 2, 2, '#e9e8f0'); d(2, 9, 1, 1, D); d(1, 9, 1, 1, D); d(6, 9, 1, 1, RD); d(7, 8, 1, 1, GR);
      B(); o(2, 4, 4, 8, '#3fd47a'); d(2, 4, 4, 1, '#c8c7d4'); d(3, 7, 2, 3, '#1a1024'); d(3, 8, 2, 1, YL);
      return true;
    case 'ui': // colour swatches; sticky notes
      o(0, 8, 2, 4, RD); o(3, 7, 2, 5, YL); o(6, 8, 2, 4, BL);
      B(); o(1, 6, 6, 6, '#ffd86b'); d(2, 8, 4, 1, '#b58a20'); d(2, 10, 3, 1, '#b58a20'); o(3, 3, 5, 3, '#ff9fb0');
      return true;
    case 'design': // dice; index cards
      o(0, 7, 4, 4, W); d(1, 8, 1, 1, INK); d(2, 9, 1, 1, INK); o(5, 8, 4, 4, RD); d(6, 9, 1, 1, W); d(7, 10, 1, 1, W); d(6, 11, 1, 1, W);
      B(); o(0, 6, 7, 3, '#dcd8c8'); o(1, 8, 7, 4, W); d(2, 9, 5, 1, G); d(2, 11, 3, 1, G);
      return true;
    case 'qa': // a bug in a jar; a clipboard
      o(1, 4, 6, 8, '#d8f3ff'); d(1, 3, 6, 1, '#c9a47a'); d(3, 8, 2, 2, RD); d(2, 8, 1, 1, INK); d(5, 9, 1, 1, INK); d(3, 7, 1, 1, INK); d(2, 5, 1, 2, W);
      B(); o(1, 3, 6, 9, '#c9a47a'); d(2, 5, 4, 6, W); d(3, 3, 2, 1, G); d(3, 6, 2, 1, GR); d(3, 8, 2, 1, RD); d(3, 10, 2, 1, GR);
      return true;
    case 'research': // a pile of papers; a magnifier
      o(0, 5, 8, 7, W); for (let y = 6; y <= 10; y += 2) d(0, y, 8, 1, '#cfcabb'); d(1, 5, 5, 1, G);
      B(); o(1, 3, 5, 5, '#d8f3ff'); d(2, 4, 1, 1, W); d(5, 8, 1, 1, INK); o(6, 9, 1, 2, WD);
      return true;
    case 'devops': // a mini server rack with a live light; a wrench
      o(0, 2, 8, 10, D); for (let y = 3; y <= 9; y += 3) { d(1, y, 6, 2, '#2a2d3b'); d(2, y, 2, 1, '#74dc96'); } mark('led', X + 5, y0 + 6);
      B(); o(3, 3, 2, 9, G); o(2, 1, 1, 2, G); o(5, 1, 1, 2, G);
      return true;
    case 'producer': // a desk calendar; a clipboard
      o(0, 5, 8, 7, W); d(0, 5, 8, 2, RD); for (let y = 8; y <= 10; y += 2) for (let x = 1; x <= 6; x += 2) d(x, y, 1, 1, G); d(3, 8, 1, 1, RD);
      B(); o(1, 3, 6, 9, '#5878b0'); d(2, 5, 4, 6, W); d(3, 3, 2, 1, G); d(3, 6, 2, 1, G); d(3, 8, 2, 1, G);
      return true;
    case 'engineer': // a rubber duck (the usual mug stays)
      B(); o(1, 8, 6, 4, YL); o(1, 5, 4, 3, YL); d(0, 7, 1, 1, '#f28f3f'); d(2, 6, 1, 1, INK); d(6, 7, 1, 1, YL);
      return false;
  }
  return false;
}
// On top of a veteran's monitor: a small cup after three days, a big gold trophy after a week.
export function trophy(ctx, cx, y, tier) {
  const c = tier > 1 ? '#f2c94a' : '#c98a4a', hi = tier > 1 ? '#fff0a6' : '#e8b88a', lo = tier > 1 ? '#b58a20' : '#8a5a2c';
  const o = (dx, dy, w, h, k) => { R(ctx, cx + dx - 1, y + dy, w + 2, h, INK); R(ctx, cx + dx, y + dy - 1, w, h + 2, INK); R(ctx, cx + dx, y + dy, w, h, k); };
  if (tier > 1) {
    o(-4, -3, 8, 2, '#5a3420'); o(-1, -6, 2, 3, lo); o(-4, -13, 8, 6, c); o(-3, -7, 6, 1, c);
    R(ctx, cx - 7, y - 12, 2, 1, INK); R(ctx, cx - 7, y - 11, 1, 3, INK); R(ctx, cx - 6, y - 9, 2, 1, INK); R(ctx, cx + 5, y - 12, 2, 1, INK); R(ctx, cx + 6, y - 11, 1, 3, INK); R(ctx, cx + 4, y - 9, 2, 1, INK);
    R(ctx, cx - 3, y - 12, 1, 4, hi); R(ctx, cx + 2, y - 12, 1, 5, lo); R(ctx, cx - 1, y - 11, 2, 2, '#ffffff');
  } else {
    o(-2, -2, 4, 1, '#5a3420'); o(-1, -4, 2, 2, lo); o(-3, -8, 6, 4, c); R(ctx, cx - 2, y - 8, 1, 3, hi); R(ctx, cx + 2, y - 8, 1, 4, lo);
  }
}
