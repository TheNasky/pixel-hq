// Characters, drawn in code from body parts, then auto-shaded (light from the top left) and
// auto-outlined with a darker shade of each part's own colour. Each session gets a stable look
// from its id. Views: front, back (at the desk, coding), side (walking, spinning in the chair).
//
// Sprite space is 22x34. Body coordinates below are "design" coordinates; OX/OY shift them so
// hair volume and outlines never clip. Standing feet touch design row 30 (sprite row FEET);
// seated sprites sit on design row 24 (sprite row SEAT_Y).
import { drawIcon } from './font.js';

export const SPR_W = 22, SPR_H = 34;
const OX = 1, OY = 1;
export const FEET = 30 + OY, SEAT_Y = 24 + OY, CX = 10 + OX;

// ---------- deterministic randomness ----------
export function hash(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

// ---------- colour ----------
const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const rgbHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export function mix(a, b, t) { const x = hexRgb(a), y = hexRgb(b); return rgbHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); }
const INK = '#20152a';

// ---------- palettes: [light, base, dark] ----------
const SKIN = [
  ['#ffe6d2', '#f9cdad', '#e3a886', '#f4a39a'], ['#fcdcbf', '#efbb92', '#d09670', '#ec9284'],
  ['#ecbf96', '#d9a274', '#b67f55', '#de8270'], ['#d29a6c', '#b67b50', '#91603b', '#c66b55'],
  ['#a87451', '#8a5a39', '#6b432a', '#a8513f'], ['#7f5338', '#65412b', '#4b2f1f', '#8a3f32'],
];
const HAIR = [
  ['#54485a', '#2e2733', '#1b1620'], ['#7f5844', '#5b3c2d', '#40291f'], ['#b07a4e', '#8b5935', '#6a4126'],
  ['#f6a35b', '#d6763d', '#ab562b'], ['#fff2b0', '#efd47f', '#cba854'], ['#f2f3f8', '#cfd1dc', '#a1a4b5'],
  ['#ec7062', '#c4473a', '#93302a'], ['#86a3f4', '#5674cc', '#3c519c'], ['#bb92e3', '#8f60bd', '#68428f'],
  ['#78d8c7', '#41a998', '#2c7b6f'], ['#ffb8da', '#f084b8', '#c95e91'],
];
const SHIRT = [
  ['#ff8a80', '#e8574f', '#b83c3a'], ['#ffb870', '#f28f3f', '#c56c2a'], ['#ffe27a', '#f2c94a', '#c49e30'],
  ['#8fe39a', '#5cc06b', '#3f9250'], ['#7fe0d0', '#3fb9a8', '#2c8a7e'], ['#86b9ff', '#4f8fe6', '#3668b8'],
  ['#a99bff', '#7b68dd', '#5a4bb0'], ['#ff9fd4', '#dc68ae', '#ad4a88'], ['#ffffff', '#e9e8f0', '#bfbecd'],
  ['#6b7290', '#4a5070', '#343850'], ['#b8e2ff', '#86c1ea', '#5f9bc6'], ['#e8c9a2', '#c9a47a', '#a07c56'],
  ['#c9f08a', '#98d45a', '#70a83c'], ['#d97a8a', '#ad4d62', '#843548'], ['#9fe8c8', '#64c7a0', '#3f9b78'],
];
const PANTS = [
  ['#7f9fd4', '#5878b0', '#3f5888'], ['#5c5c6e', '#3f3f4f', '#2c2c38'], ['#d8c398', '#b59f6c', '#8f7b4f'],
  ['#8c6a52', '#6a4e3b', '#4e382a'], ['#8e94a8', '#6c7186', '#4f5366'], ['#5e7c6a', '#45604f', '#31463a'],
];
const SHOES = [['#6a5656', '#463838', '#2e2424'], ['#ffffff', '#e4e4ec', '#b9b9c7'], ['#ff8e80', '#e0564d', '#a83a36'], ['#8fb5ff', '#5a82d6', '#3e5ea6']];
const ACC = [['#ff8e80', '#e0564d', '#a83a36'], ['#5c6078', '#3a3d50', '#272938'], ['#8fb5ff', '#5a82d6', '#3e5ea6'], ['#ffe27a', '#f2c94a', '#c49e30'], ['#8fe39a', '#5cc06b', '#3f9250'], ['#ffb870', '#f28f3f', '#c56c2a']];
const MUGS = ['#e8574f', '#4f8fe6', '#f2c94a', '#f4f1e8', '#5cc06b', '#dc68ae', '#7b68dd'];
const STYLES = ['short', 'long', 'bob', 'bun', 'spiky', 'curly', 'swept', 'pony', 'cap'];
const TOPS = ['tee', 'tee', 'hoodie', 'stripes', 'polo', 'sweater'];
export const GOOFS = ['sleep', 'spin', 'phone', 'paper'];
export const CHILL = ['mug', 'phone', 'read', 'chat'];

export function makeLook(id, { boss = false } = {}) {
  const r = rng(hash(id));
  const skin = pick(r, SKIN), hair = pick(r, HAIR), shirt = pick(r, SHIRT), acc = pick(r, ACC);
  let style = pick(r, STYLES);
  const roll = r();
  let accessory = roll < 0.2 ? 'glasses' : roll < 0.32 ? 'headphones' : 'none';
  if (style === 'cap' && accessory === 'headphones') accessory = 'none';
  let top = pick(r, TOPS);
  const pants = pick(r, PANTS), shoes = pick(r, SHOES);
  if (boss) { style = pick(r, ['short', 'swept', 'bob', 'curly', 'bun']); accessory = r() < 0.45 ? 'glasses' : 'none'; top = 'suit'; }
  const P = {
    s: skin.slice(0, 3), b: [skin[3], skin[3], skin[3]],
    h: hair, c: boss ? ['#4a5578', '#323b5a', '#232a42'] : shirt, p: boss ? ['#3a4260', '#283049', '#1c2236'] : pants,
    k: boss ? ['#4a3a3a', '#2e2424', '#1e1818'] : shoes, a: acc,
    w: ['#ffffff', '#f4f1e8', '#cfcabb'], t: ['#ff6b5e', '#d8403a', '#a02c2a'],
    M: [mix(pick(r, MUGS), '#ffffff', 0.25), '', ''], K: ['#3b3f52', '#262a38', '#181a24'], G: ['#bff2ff', '#8fe3ff', '#5cc2e6'],
    e: ['#2a2033', '#2a2033', '#2a2033'], E: ['#ffffff', '#ffffff', '#ffffff'], m: ['#9c3f3a', '#8a3434', '#6d2828'],
    r: ['#ff6b5e', '#e0564d', '#a83a36'], l: ['#7cc4ff', '#4f8fe6', '#3668b8'], g: ['#2f2c3a', '#2f2c3a', '#2f2c3a'], x: ['#c9f6ff', '#c9f6ff', '#c9f6ff'],
  };
  P.M = (() => { const base = pick(r, MUGS); return [mix(base, '#ffffff', 0.3), base, mix(base, '#000000', 0.25)]; })();
  P.C = P.c; P.P = P.p; P.j = P.k; P.q = [acc[2], acc[2], mix(acc[2], '#000000', 0.2)];
  return { id, boss, style, accessory, top, goof: pick(r, GOOFS), chill: pick(r, CHILL), phase: r() * 10, pal: P, mug: P.M[1] };
}

// ---------- grid ----------
class Grid {
  constructor() { this.m = new Array(SPR_W * SPR_H).fill(null); }
  set(x, y, k) { x = Math.round(x) + OX; y = Math.round(y) + OY; if (x >= 0 && x < SPR_W && y >= 0 && y < SPR_H) this.m[y * SPR_W + x] = k; }
  rect(x0, y0, x1, y1, k) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, k); }
  mask(rows, y0, dx = 0, dy = 0, only) {
    rows.forEach((row, i) => { for (let x = 0; x < row.length; x++) { const c = row[x]; if (c !== '.' && (!only || only.includes(c))) this.set(x + dx, y0 + i + dy, c === 'H' ? 'h' : c); } });
  }
}

// ---------- hair: front masks (x 0..19, from design row 0) ----------
// 'H' marks hair that hangs behind the body; it is drawn first in front view.
const FRONT = {
  short: ['....................', '......hhhhhhh.......', '....hhhhhhhhhhh.....', '...hhhhhhhhhhhhh....', '...hhhhhhhhhhhhhh...', '...hhhhhhhhhhhhhh...', '...hhhhhhh.hhhhhh...', '....hh........hhh...', '....h..........hh...', '....h..........h....'],
  long: ['....................', '......hhhhhhhh......', '.....hhhhhhhhhh.....', '....hhhhhhhhhhhh....', '...hhhhhhhhhhhhhh...', '...hhhhhhhhhhhhhh...', '...hhhhhh..hhhhhh...', '...hhhh......hhhh...', '...hhh........hhh...', '...hh..........hh...', '...hh..........hh...', '...hh..........hh...', '..HHH..........HHH..', '..HHH..........HHH..', '..HHH..........HHH..', '..HHH..........HHH..', '..HHH..........HHH..', '..HHH..........HHH..', '..HHH..........HHH..', '...HH..........HH...'],
  bob: ['....................', '......hhhhhhhh......', '....hhhhhhhhhhhh....', '...hhhhhhhhhhhhhh...', '...hhhhhhhhhhhhhh...', '...hhhhhhhhhhhhhh...', '...hhhhhhhhhhhhhh...', '...hhhhhhhhhhhhhh...', '...hh.h..h..h.hhh...', '...hh..........hh...', '...hh..........hh...', '...hhh........hhh...', '...hhhh......hhhh...', '....hh........hh....'],
  bun: ['........hhhh........', '.......hhhhhh.......', '........hhhh........', '....hhhhhhhhhhhh....', '...hhhhhhhhhhhhhh...', '...hhhhhhhhhhhhhh...', '...hhhhhhhhhhhhhh...', '...hh..........hh...', '....h..........h....'],
  spiky: ['.....h....h....h....', '....hh..hhh...hh....', '...hhhhhhhhhhhhhh...', '...hhhhhhhhhhhhhhh..', '..hhhhhhhhhhhhhhhh..', '...hhhhhhhhhhhhhh...', '...hhhh.hhhh.hhhh...', '....h.h..h..h.hh....', '....h..........h....'],
  curly: ['.....hhhhhhhhh......', '...hhhhhhhhhhhhh....', '..hhhhhhhhhhhhhhh...', '.hhhhhhhhhhhhhhhhh..', '.hhhhhhhhhhhhhhhhhh.', '.hhhhhhhhhhhhhhhhhh.', '.hhhhhhhhhhhhhhhhhh.', '.hhhh.h.hh.h.hhhhhh.', '.hhh..........hhhh..', '.hhh..........hhh...', '..hh..........hh....', '..h............h....'],
  swept: ['....................', '.......hhhhhhh......', '.....hhhhhhhhhhh....', '....hhhhhhhhhhhhh...', '...hhhhhhhhhhhhhhh..', '...hhhhhhhhhhhhhhh..', '...hhhhhhhhhhhhhhh..', '...hhhhhhhhhh..hhh..', '...hhhhhhh.....hh...', '...hh..........hh...', '...hh..........hh...', '....h..........h....'],
  pony: ['....................', '......hhhhhhh.......', '.....hhhhhhhhhh.....', '....hhhhhhhhhhhh....', '...hhhhhhhhhhhhhh...', '...hhhhhhhhhhhhhh...', '...hhhh.hhhhhhhhh...', '...hh.........hhhH..', '....h..........hHH..', '...............HHH..', '...............HHH..', '................HH..', '................HH..', '................HH..', '................HH..', '.................H..'],
  cap: ['....................', '......aaaaaaa.......', '.....aaaaaaaaaa.....', '....aaaaaaaaaaaa....', '...aaaaaawwaaaaaa...', '...aaaaaaaaaaaaaa...', '...aaaaaaaaaaaaaa...', '..qqqqqqqqqqqqqqq...', '...hh..........hh...', '...h............h...'],
};
const HEAD = { 3: [6, 13], 4: [5, 14], 5: [4, 15], 6: [4, 15], 7: [4, 15], 8: [4, 15], 9: [4, 15], 10: [4, 15], 11: [4, 15], 12: [5, 14], 13: [6, 13] };
const HEAD_SIDE = { 3: [7, 12], 4: [6, 13], 5: [5, 14], 6: [5, 14], 7: [5, 14], 8: [5, 14], 9: [5, 14], 10: [5, 14], 11: [5, 14], 12: [6, 13], 13: [7, 12] };

// ---------- composition ----------
const cache = new Map();
export function sprite(look, pose, frame = 0, expr = 'normal') {
  const key = `${look.id}|${look.boss}|${pose}|${frame}|${expr}`;
  let c = cache.get(key);
  if (c) return c;
  c = render(look, build(look, pose, frame, expr));
  if (cache.size > 6000) cache.clear();
  cache.set(key, c);
  return c;
}

// Which view and body each pose uses.
const POSES = {
  // seated, facing you (turned around in the chair)
  sit: 'fs', raise: 'fs', hold: 'fs', stretch: 'fs', sleep: 'fs', phone: 'fs', toss: 'fs', think: 'fs', mug: 'fs', sip: 'fs', chat: 'fs', read: 'fs', type: 'fs', idle: 'fs',
  // seated, back to you (coding at the screen)
  work: 'bs', workPeek: 'bs', backSit: 'bs',
  // seated, side (spinning in the chair)
  sitSide: 'ss', sitSideL: 'ssl',
  // standing
  stand: 'f', standMug: 'f', standSip: 'f', wave: 'f', paddle: 'f', walkD: 'f',
  walkU: 'b', arcade: 'b', counter: 'b', paddleBack: 'b', standBack: 'b',
  walkR: 's', walkL: 'sl', pongR: 's', pongL: 'sl',
};

function build(look, pose, frame, expr) {
  const g = new Grid();
  const view = POSES[pose] || 'fs';
  const mirror = view === 'sl' || view === 'ssl';
  if (view === 'f' || view === 'fs') front(g, look, pose, frame, expr, view === 'fs');
  else if (view === 'b' || view === 'bs') back(g, look, pose, frame, view === 'bs');
  else side(g, look, pose, frame, view === 'ss' || view === 'ssl');
  return { g, mirror };
}

// ----- front -----
function front(g, look, pose, frame, expr, seated) {
  const walking = pose === 'walkD';
  const bob = walking && frame % 2 === 1 ? -1 : 0;
  const hy = pose === 'sleep' ? 1 : pose === 'phone' || pose === 'read' ? 1 : 0; // head drop
  const hx = pose === 'sleep' ? (Math.floor(look.phase) % 2 ? 1 : -1) : 0;
  const style = look.style;

  // hair that hangs behind the body
  g.mask(FRONT[style] || FRONT.short, 0, hx, hy + bob, 'H');
  // legs
  if (seated) {
    g.rect(5, 23, 14, 25, 'p');
    g.rect(6, 26, 9, 27, 'p'); g.rect(10, 26, 13, 27, 'P');
    g.rect(5, 28, 9, 29, 'k'); g.rect(10, 28, 14, 29, 'j');
  } else {
    const liftL = walking && frame === 0 ? 1 : 0, liftR = walking && frame === 2 ? 1 : 0;
    g.rect(5, 23 + bob, 14, 23 + bob, 'p');
    g.rect(5, 24 + bob, 9, 28 - liftL, 'p'); g.rect(10, 24 + bob, 14, 28 - liftR, 'P');
    g.rect(5, 29 - liftL, 9, 30 - liftL, 'k'); g.rect(10, 29 - liftR, 14, 30 - liftR, 'j');
  }
  // torso
  const ty = bob;
  g.rect(8, 14 + ty + hy * 0, 11, 14 + ty, 's'); // neck
  g.rect(6, 15 + ty, 13, 15 + ty, 'c'); g.rect(5, 16 + ty, 14, 22 + ty, 'c');
  topDetail(g, look, ty);
  // arms (+ held things that go behind the arms)
  armsFront(g, look, pose, frame, ty, seated);
  // head
  for (const [y, [a, b]] of Object.entries(HEAD)) g.rect(a + hx, +y + hy + ty, b + hx, +y + hy + ty, 's');
  face(g, expr, hx, hy + ty, pose);
  // hair over the head
  g.mask(FRONT[style] || FRONT.short, 0, hx, hy + ty, 'haqw');
  if (look.accessory === 'glasses') glasses(g, hx, hy + ty);
  if (look.accessory === 'headphones') { g.rect(5, 2 + hy + ty, 14, 2 + hy + ty, 'a'); g.set(4 + hx, 3 + hy + ty, 'a'); g.set(15 + hx, 3 + hy + ty, 'a'); g.rect(2 + hx, 8 + hy + ty, 4 + hx, 11 + hy + ty, 'a'); g.rect(15 + hx, 8 + hy + ty, 17 + hx, 11 + hy + ty, 'a'); }
  heldFront(g, look, pose, frame, ty);
}

function topDetail(g, look, ty) {
  switch (look.top) {
    case 'suit':
      g.rect(8, 15 + ty, 11, 19 + ty, 'w'); g.rect(9, 15 + ty, 10, 21 + ty, 't'); g.set(9, 22 + ty, 't');
      g.set(7, 16 + ty, 'C'); g.set(12, 16 + ty, 'C'); g.set(7, 17 + ty, 'C'); g.set(12, 17 + ty, 'C');
      break;
    case 'hoodie':
      g.rect(6, 14 + ty, 7, 14 + ty, 'c'); g.rect(12, 14 + ty, 13, 14 + ty, 'c');
      g.set(8, 16 + ty, 'w'); g.set(8, 17 + ty, 'w'); g.set(11, 16 + ty, 'w'); g.set(11, 17 + ty, 'w');
      g.rect(7, 20 + ty, 12, 21 + ty, 'C');
      break;
    case 'stripes':
      for (const y of [17, 19, 21]) g.rect(5, y + ty, 14, y + ty, 'w');
      g.rect(9, 15 + ty, 10, 15 + ty, 's');
      break;
    case 'polo':
      g.rect(7, 15 + ty, 8, 15 + ty, 'w'); g.rect(11, 15 + ty, 12, 15 + ty, 'w'); g.set(9, 15 + ty, 's'); g.set(10, 15 + ty, 's'); g.set(10, 16 + ty, 'w'); g.set(10, 17 + ty, 'w');
      break;
    case 'sweater':
      g.rect(8, 15 + ty, 11, 15 + ty, 'w'); g.rect(5, 22 + ty, 14, 22 + ty, 'C');
      break;
    default: // tee
      g.rect(9, 15 + ty, 10, 15 + ty, 's');
      g.rect(11, 17 + ty, 12, 18 + ty, 'a');
  }
}

// Arms: sleeves 'C' (a separate part from the shirt, so they shade apart), hands 's'.
function armsFront(g, look, pose, frame, ty, seated) {
  const L = (x, y, k) => g.set(x, y + ty, k);
  const R = (x, y, k) => g.set(19 - x, y + ty, k);
  const side = (S, len = 5, lift = 0) => { for (let y = 16; y < 16 + len - lift; y++) { S(3, y, 'C'); S(4, y, 'C'); } S(3, 16 + len - lift, 's'); S(4, 16 + len - lift, 's'); S(3, 17 + len - lift, 's'); S(4, 17 + len - lift, 's'); };
  const lap = (S) => { for (let y = 16; y <= 19; y++) { S(3, y, 'C'); S(4, y, 'C'); } S(4, 20, 'C'); S(5, 20, 'C'); S(5, 21, 's'); S(6, 21, 's'); S(6, 22, 's'); S(7, 22, 's'); };
  const up = (S, wave = 0) => { for (let y = 8; y <= 16; y++) { S(16, y, 'C'); S(17, y, 'C'); } S(16 + wave, 5, 's'); S(17 + wave, 5, 's'); S(16 + wave, 6, 's'); S(17 + wave, 6, 's'); S(16 + wave, 7, 's'); S(17 + wave, 7, 's'); };
  const upL = (wave = 0) => { for (let y = 8; y <= 16; y++) { g.set(2, y + ty, 'C'); g.set(3, y + ty, 'C'); } for (let y = 5; y <= 7; y++) { g.set(2 - wave, y + ty, 's'); g.set(3 - wave, y + ty, 's'); } };
  const fwd = (S, lift) => { for (let y = 16; y <= 18; y++) { S(3, y, 'C'); S(4, y, 'C'); } S(4, 19, 'C'); S(5, 19, 'C'); S(5, 20 - lift, 's'); S(6, 20 - lift, 's'); };
  switch (pose) {
    case 'stand': case 'walkD': {
      const sw = pose === 'walkD' ? (frame === 0 ? 1 : frame === 2 ? -1 : 0) : 0;
      side(L, 5, sw > 0 ? 1 : 0); side(R, 5, sw < 0 ? 1 : 0);
      break;
    }
    case 'wave': side(L); up(R, frame ? 1 : 0); break;
    case 'raise': lap(L); up(R, frame ? 1 : 0); break;
    case 'toss': lap(L); up(R, 0); break;
    case 'stretch':
      if (frame === 0) { upL(0); up(R, 0); }
      else { for (let y = 9; y <= 15; y++) { g.set(2, y + ty, 'C'); g.set(17, y + ty, 'C'); } g.rect(3, 8 + ty, 4, 9 + ty, 'C'); g.rect(15, 8 + ty, 16, 9 + ty, 'C'); }
      break;
    case 'type': fwd(L, frame === 0 ? 1 : 0); fwd(R, frame === 1 ? 1 : 0); break;
    case 'hold': case 'read': {
      const dy = frame ? -1 : 0;
      for (let y = 16; y <= 17; y++) { L(3, y, 'C'); L(4, y, 'C'); R(3, y, 'C'); R(4, y, 'C'); }
      L(3, 18 + dy, 's'); L(4, 18 + dy, 's'); R(3, 18 + dy, 's'); R(4, 18 + dy, 's');
      break;
    }
    case 'phone': case 'think': case 'mug': case 'sip': case 'chat': case 'standMug': case 'standSip': case 'paddle': {
      if (pose === 'standMug' || pose === 'standSip' || pose === 'paddle') side(L); else lap(L);
      if (pose === 'phone') { lap(R); break; }
      if (pose === 'think') { for (let y = 16; y <= 19; y++) { R(3, y, 'C'); R(4, y, 'C'); } R(5, 18, 'C'); R(6, 17, 'C'); R(7, 16, 'C'); R(7, 15, 's'); R(8, 14, 's'); R(7, 14, 's'); break; }
      if (pose === 'mug' || pose === 'standMug') { for (let y = 16; y <= 18; y++) { R(3, y, 'C'); R(4, y, 'C'); } R(3, 19, 's'); R(4, 19, 's'); break; }
      if (pose === 'sip' || pose === 'standSip') { R(3, 16, 'C'); R(4, 16, 'C'); R(4, 15, 'C'); R(5, 15, 'C'); R(6, 14, 's'); R(7, 14, 's'); break; }
      if (pose === 'chat') { if (frame) { for (let y = 16; y <= 18; y++) { R(3, y, 'C'); R(4, y, 'C'); } R(4, 15, 'C'); R(3, 14, 's'); R(4, 14, 's'); R(3, 13, 's'); } else lap(R); break; }
      if (pose === 'paddle') { for (let y = 16; y <= 18; y++) { R(3, y, 'C'); R(4, y, 'C'); } R(3, 19, 's'); R(4, 19, 's'); break; }
      break;
    }
    case 'sleep': side(L, 6); side(R, 6); break;
    case 'sit': case 'idle': default:
      if (seated) { lap(L); lap(R); } else { side(L); side(R); }
  }
}

function heldFront(g, look, pose, frame, ty) {
  const S = (x, y, k) => g.set(x, y + ty, k);
  if (pose === 'hold') {
    const dy = frame ? -1 : 0;
    for (let y = 13; y <= 21; y++) for (let x = 5; x <= 14; x++) S(x, y + dy, 'w');
    // a chart with a red "!" tab: something to show
    S(7, 19 + dy, 'l'); S(8, 19 + dy, 'l'); S(8, 18 + dy, 'l'); S(9, 19 + dy, 'l'); S(9, 18 + dy, 'l'); S(9, 17 + dy, 'l');
    S(10, 19 + dy, 'r'); S(10, 18 + dy, 'r'); S(10, 17 + dy, 'r'); S(10, 16 + dy, 'r'); S(10, 15 + dy, 'r'); S(11, 19 + dy, 'l'); S(11, 18 + dy, 'l'); S(12, 19 + dy, 'l');
    S(6, 15 + dy, 'l'); S(7, 15 + dy, 'l'); S(6, 16 + dy, 'K'); S(7, 16 + dy, 'K');
    S(4, 17 + dy, 's'); S(15, 17 + dy, 's');
  }
  if (pose === 'read') {
    for (let y = 18; y <= 22; y++) for (let x = 5; x <= 14; x++) S(x, y, x === 9 || x === 10 ? 'K' : 'r');
    S(6, 19, 'w'); S(7, 19, 'w'); S(12, 19, 'w'); S(13, 19, 'w');
  }
  if (pose === 'mug' || pose === 'standMug') { g.rect(16, 16 + ty, 18, 19 + ty, 'M'); g.set(19, 17 + ty, 'M'); g.set(19, 18 + ty, 'M'); }
  if (pose === 'sip' || pose === 'standSip') { g.rect(10, 11 + ty, 13, 13 + ty, 'M'); g.set(14, 12 + ty, 'M'); }
  if (pose === 'phone') { g.rect(8, 19 + ty, 11, 21 + ty, 'K'); g.rect(9, 19 + ty, 10, 20 + ty, 'G'); g.set(7, 21 + ty, 's'); g.set(12, 21 + ty, 's'); if (frame) g.set(10, 20 + ty, 'x'); }
  if (pose === 'paddle') { g.rect(17, 14 + ty, 19, 16 + ty, 'r'); g.set(16, 17 + ty, 'k'); g.set(16, 18 + ty, 'k'); }
}

function face(g, expr, dx, dy, pose) {
  const S = (x, y, k) => g.set(x + dx, y + dy, k);
  let ex = 0, ey = 0;
  if (expr === 'right') ex = 1;
  if (expr === 'left') ex = -1;
  if (expr === 'up') ey = -1;
  const eye = (x) => {
    x += ex;
    if (expr === 'blink' || expr === 'closed' || expr === 'down') { S(x, 10, 'e'); S(x + 1, 10, 'e'); return; }
    if (expr === 'happy') { S(x, 9, 'e'); S(x + 1, 9, 'e'); S(x - 1, 10, 'e'); S(x + 2, 10, 'e'); return; }
    S(x, 9 + ey, 'E'); S(x + 1, 9 + ey, 'e'); S(x, 10 + ey, 'e'); S(x + 1, 10 + ey, 'e');
  };
  eye(6); eye(12);
  S(5, 11, 'b'); S(14, 11, 'b');
  if (expr === 'open') { S(9, 12, 'm'); S(10, 12, 'm'); S(9, 13, 'm'); S(10, 13, 'm'); }
  else if (expr === 'happy') { S(8, 12, 'm'); S(9, 13, 'm'); S(10, 13, 'm'); S(11, 12, 'm'); }
  else if (expr === 'frown') { S(9, 12, 'm'); S(10, 12, 'm'); S(8, 13, 'm'); S(11, 13, 'm'); S(6 + ex, 8, 'e'); S(13 + ex, 8, 'e'); }
  else if (expr === 'closed' && pose === 'sleep') { S(9, 12, 'm'); S(10, 12, 'm'); S(9, 13, 'm'); }
  else if (expr !== 'closed') { S(9, 12, 'm'); S(10, 12, 'm'); }
}

function glasses(g, dx, dy) {
  const S = (x, y) => g.set(x + dx, y + dy, 'g');
  for (const x0 of [5, 11]) { for (let x = x0; x <= x0 + 3; x++) { S(x, 8); S(x, 11); } S(x0, 9); S(x0, 10); S(x0 + 3, 9); S(x0 + 3, 10); }
  S(9, 9); S(10, 9);
}

// ----- back -----
function back(g, look, pose, frame, seated) {
  const walking = pose === 'walkU';
  const bob = walking && frame % 2 === 1 ? -1 : 0;
  const peek = pose === 'workPeek' ? 1 : 0;
  const typing = pose === 'work' || pose === 'workPeek';
  const hy = typing ? (frame ? 1 : 0) : 0; // a small nod while typing
  // legs
  if (seated) { g.rect(5, 23, 14, 24, 'p'); }
  else {
    const liftL = walking && frame === 0 ? 1 : 0, liftR = walking && frame === 2 ? 1 : 0;
    g.rect(5, 23 + bob, 14, 23 + bob, 'p');
    g.rect(5, 24 + bob, 9, 28 - liftL, 'p'); g.rect(10, 24 + bob, 14, 28 - liftR, 'P');
    g.rect(5, 29 - liftL, 9, 30 - liftL, 'k'); g.rect(10, 29 - liftR, 14, 30 - liftR, 'j');
  }
  // torso
  g.rect(8, 14 + bob, 11, 14 + bob, 's');
  g.rect(6, 15 + bob, 13, 15 + bob, 'c'); g.rect(5, 16 + bob, 14, 22 + bob, 'c');
  if (look.top === 'hoodie') { g.rect(6, 14 + bob, 13, 16 + bob, 'C'); }
  if (look.top === 'stripes') for (const y of [17, 19, 21]) g.rect(5, y + bob, 14, y + bob, 'w');
  if (look.top === 'suit') { g.rect(9, 15 + bob, 10, 22 + bob, 'C'); }
  // arms
  const S = (x, y, k) => g.set(x, y + bob, k);
  if (typing || pose === 'arcade' || pose === 'counter') {
    const la = typing ? (frame === 0 ? 1 : 0) : pose === 'arcade' ? (frame ? 1 : 0) : 0;
    const ra = typing ? (frame === 1 ? 1 : 0) : pose === 'arcade' ? (frame ? 0 : 1) : 0;
    for (let y = 16; y <= 19 - la; y++) { S(3, y, 'C'); S(4, y, 'C'); } S(4, 20 - la, 'C'); S(5, 20 - la, 'C');
    for (let y = 16; y <= 19 - ra; y++) { S(15, y, 'C'); S(16, y, 'C'); } S(15, 20 - ra, 'C'); S(14, 20 - ra, 'C');
  } else if (pose === 'paddleBack') {
    for (let y = 16; y <= 20; y++) { S(3, y, 'C'); S(4, y, 'C'); } S(3, 21, 's'); S(4, 21, 's');
    for (let y = 16; y <= 18; y++) { S(15, y, 'C'); S(16, y, 'C'); } S(16, 19, 's'); g.rect(16, 13 + bob, 18, 16 + bob, 'r');
  } else {
    const sw = walking ? (frame === 0 ? 1 : frame === 2 ? -1 : 0) : 0;
    const arm = (x, lift) => { for (let y = 16; y < 21 - lift; y++) { S(x, y, 'C'); S(x + 1, y, 'C'); } S(x, 21 - lift, 's'); S(x + 1, 21 - lift, 's'); S(x, 22 - lift, 's'); S(x + 1, 22 - lift, 's'); };
    arm(3, sw > 0 ? 1 : 0); arm(15, sw < 0 ? 1 : 0);
  }
  // head (from behind: hair, with ears)
  const dy = bob + hy;
  const dx = peek;
  for (const [y, [a, b]] of Object.entries(HEAD)) g.rect(a + dx, +y + dy, b + dx, +y + dy, 's');
  backHair(g, look, dx, dy);
  if (look.accessory === 'headphones') { g.rect(5 + dx, 2 + dy, 14 + dx, 2 + dy, 'a'); g.rect(2 + dx, 8 + dy, 4 + dx, 11 + dy, 'a'); g.rect(15 + dx, 8 + dy, 17 + dx, 11 + dy, 'a'); }
  if (look.accessory === 'glasses') { g.set(4 + dx, 9 + dy, 'g'); g.set(15 + dx, 9 + dy, 'g'); }
}

function backHair(g, look, dx, dy) {
  const style = look.style;
  const rows = FRONT[style] || FRONT.short;
  // the whole head is hair from behind, except the nape for short cuts
  const nape = ['short', 'spiky', 'swept', 'cap', 'bun', 'pony'].includes(style) ? 12 : 13;
  for (const [y, [a, b]] of Object.entries(HEAD)) if (+y <= nape) g.rect(a + dx, +y + dy, b + dx, +y + dy, 'h');
  g.mask(rows, 0, dx, dy, 'hHaqw');
  if (style === 'cap') { for (const [y, [a, b]] of Object.entries(HEAD)) if (+y <= 6) g.rect(a + dx, +y + dy, b + dx, +y + dy, 'a'); g.rect(7 + dx, 6 + dy, 12 + dx, 6 + dy, 'q'); }
  if (style === 'long') g.rect(4 + dx, 12 + dy, 15 + dx, 19 + dy, 'h');
  if (style === 'bob') g.rect(4 + dx, 12 + dy, 15 + dx, 13 + dy, 'h');
  if (style === 'pony') { g.rect(9 + dx, 12 + dy, 10 + dx, 19 + dy, 'h'); g.rect(8 + dx, 12 + dy, 11 + dx, 12 + dy, 'a'); g.set(9 + dx, 20 + dy, 'h'); }
  if (style === 'curly') g.rect(3 + dx, 12 + dy, 16 + dx, 13 + dy, 'h');
}

// ----- side (facing right; mirrored for left) -----
function side(g, look, pose, frame, seated) {
  const walking = pose === 'walkR' || pose === 'walkL';
  const bob = walking && frame % 2 === 1 ? -1 : 0;
  // legs
  if (seated) {
    g.rect(8, 23, 14, 24, 'p'); g.rect(13, 25, 14, 27, 'P'); g.rect(13, 28, 16, 29, 'j');
  } else if (walking && frame % 2 === 0) {
    const near = frame === 0 ? 'P' : 'p', far = frame === 0 ? 'p' : 'P';
    const nk = frame === 0 ? 'j' : 'k', fk = frame === 0 ? 'k' : 'j';
    g.rect(7, 23, 12, 24, 'p');
    g.rect(7, 25, 8, 26, far); g.rect(6, 27, 7, 28, far); g.rect(4, 29, 7, 30, fk);
    g.rect(10, 25, 11, 26, near); g.rect(11, 27, 12, 28, near); g.rect(11, 29, 14, 30, nk);
  } else {
    g.rect(7, 23 + bob, 12, 24 + bob, 'p');
    g.rect(8, 25 + bob, 11, 28, 'P'); g.rect(8, 29, 12, 30, 'j');
  }
  // torso
  g.rect(9, 14 + bob, 10, 14 + bob, 's');
  g.rect(8, 15 + bob, 11, 15 + bob, 'c'); g.rect(7, 16 + bob, 12, 22 + bob, 'c');
  if (look.top === 'stripes') for (const y of [17, 19, 21]) g.rect(7, y + bob, 12, y + bob, 'w');
  if (look.top === 'suit') { g.rect(11, 15 + bob, 12, 18 + bob, 'w'); g.rect(12, 16 + bob, 12, 20 + bob, 't'); }
  // near arm
  const sw = walking ? [1, 0, -1, 0][frame % 4] : 0;
  for (let y = 16; y <= 19; y++) g.rect(9, y + bob, 10, y + bob, 'C');
  if (pose === 'pongR' || pose === 'pongL') { // arm out front with a paddle; frame 1 = swing
    const up = frame ? 2 : 0;
    g.rect(10, 18 - up, 13, 19 - up, 'C'); g.rect(14, 18 - up, 15, 19 - up, 's');
    g.rect(16, 14 - up * 2, 18, 17 - up * 2, 'r'); g.set(16, 18 - up, 'k'); g.set(15, 17 - up, 'k');
  } else if (seated) { g.rect(10, 20, 12, 20, 'C'); g.rect(12, 21, 13, 21, 's'); }
  else { g.rect(9 + sw, 20 + bob, 10 + sw, 20 + bob, 'C'); g.rect(9 + sw * 2, 21 + bob, 10 + sw * 2, 22 + bob, 's'); }
  // head
  for (const [y, [a, b]] of Object.entries(HEAD_SIDE)) g.rect(a, +y + bob, b, +y + bob, 's');
  g.set(15, 10 + bob, 's'); // nose
  g.set(12, 9 + bob, 'E'); g.set(13, 9 + bob, 'e'); g.set(12, 10 + bob, 'e'); g.set(13, 10 + bob, 'e');
  g.set(13, 12 + bob, 'm'); g.set(14, 11 + bob, 'b');
  sideHair(g, look, bob);
  if (look.accessory === 'glasses') { g.rect(11, 8 + bob, 14, 8 + bob, 'g'); g.set(11, 9 + bob, 'g'); g.set(14, 9 + bob, 'g'); g.rect(11, 11 + bob, 14, 11 + bob, 'g'); g.rect(7, 9 + bob, 10, 9 + bob, 'g'); }
  if (look.accessory === 'headphones') { g.rect(6, 2 + bob, 13, 2 + bob, 'a'); g.rect(7, 8 + bob, 10, 11 + bob, 'a'); }
}

function sideHair(g, look, dy) {
  const st = look.style;
  const P = {
    short: { back: 11, bang: 7, vol: 1 }, long: { back: 19, bang: 7, vol: 1 }, bob: { back: 13, bang: 8, vol: 1 }, bun: { back: 10, bang: 6, vol: 0 },
    spiky: { back: 10, bang: 7, vol: 1 }, curly: { back: 12, bang: 8, vol: 2 }, swept: { back: 11, bang: 8, vol: 1 }, pony: { back: 9, bang: 7, vol: 0 }, cap: { back: 10, bang: 6, vol: 0 },
  }[st] || { back: 11, bang: 7, vol: 1 };
  const H = st === 'cap' ? 'a' : 'h';
  // crown
  g.rect(7, 1 + dy, 12, 1 + dy, H);
  g.rect(6 - (P.vol > 1 ? 1 : 0), 2 + dy, 13, 2 + dy, H);
  for (let y = 3; y <= 6; y++) { const [a, b] = HEAD_SIDE[y] || [5, 14]; g.rect(a - P.vol, y + dy, b, y + dy, H); }
  if (st === 'curly') { g.rect(3, 3 + dy, 15, 6 + dy, 'h'); g.rect(5, 0 + dy, 12, 0 + dy, 'h'); }
  if (st === 'spiky') { for (const x of [6, 8, 10, 12]) g.set(x, 0 + dy, 'h'); }
  // front fringe
  if (st !== 'cap') for (let y = 7; y <= P.bang; y++) g.rect(12, y + dy, 14 - (y - 7), y + dy, 'h');
  // back of the head and below
  for (let y = 7; y <= P.back; y++) g.rect(5 - P.vol, y + dy, y > 13 ? 7 : 8, y + dy, 'h');
  g.set(9, 9 + dy, 's'); g.set(9, 10 + dy, 's'); // ear
  if (st === 'bun') g.rect(3, 1 + dy, 6, 4 + dy, 'h');
  if (st === 'pony') { g.rect(2, 6 + dy, 4, 15 + dy, 'h'); g.set(4, 6 + dy, 'a'); g.set(5, 6 + dy, 'a'); }
  if (st === 'cap') { g.rect(12, 7 + dy, 17, 7 + dy, 'q'); g.rect(5, 7 + dy, 7, 10 + dy, 'h'); }
}

// ---------- render: shading + outline ----------
const SHADED = new Set(['s', 'h', 'c', 'C', 'p', 'P', 'k', 'j', 'a', 'q', 'M', 'w', 'K', 'r']);
const OUTLINE_DARKER = { h: 0.62, s: 0.55, c: 0.6, C: 0.6, p: 0.62, P: 0.62, k: 0.55, j: 0.55, a: 0.6, w: 0.5, M: 0.55, r: 0.55, K: 0.4, q: 0.55 };

function render(look, { g, mirror }) {
  const P = look.pal;
  const at = (x, y) => (x >= 0 && x < SPR_W && y >= 0 && y < SPR_H ? g.m[y * SPR_W + x] : null);
  const cv = document.createElement('canvas');
  cv.width = SPR_W; cv.height = SPR_H;
  const ctx = cv.getContext('2d');
  const put = (x, y, col) => { ctx.fillStyle = col; ctx.fillRect(mirror ? SPR_W - 1 - x : x, y, 1, 1); };
  const curly = look.style === 'curly';
  for (let y = 0; y < SPR_H; y++) for (let x = 0; x < SPR_W; x++) {
    const k = at(x, y);
    if (k) {
      const pal = P[k] || ['#ff00ff', '#ff00ff', '#ff00ff'];
      let tone = 1;
      if (SHADED.has(k)) {
        const r = at(x + 1, y), d = at(x, y + 1), u = at(x, y - 1), l = at(x - 1, y);
        if (k === 's') {
          if (u === 'h' || u === 'a' || u === 'q' || u === 'g') tone = 2;
          else if (r !== 's' && x >= CX) tone = 2;
        } else {
          if (r !== k && x >= CX - 1) tone = 2;
          if (d !== k && (k === 'h' || k === 'c' || k === 'C' || k === 'p' || k === 'P' || k === 'a')) tone = 2;
          if (u !== k && l === k && x <= CX && tone === 1) tone = 0;
          if (k === 'h' && u !== 'h' && tone !== 2) tone = 0;
          if (k === 'h' && curly && tone === 1 && (x * 3 + y * 5) % 11 === 0) tone = 2;
          if (k === 'h' && curly && tone === 1 && (x * 3 + y * 5) % 11 === 4 && x < CX) tone = 0;
        }
      }
      put(x, y, pal[tone] || pal[1]);
    } else {
      // outline: a darker shade of the nearest part
      const n = at(x, y + 1) || at(x, y - 1) || at(x - 1, y) || at(x + 1, y);
      if (n && n !== 'E' && n !== 'x') {
        const pal = P[n] || ['#000', '#000', '#000'];
        put(x, y, mix(pal[2] || pal[1], INK, OUTLINE_DARKER[n] ?? 0.6));
      }
    }
  }
  return cv;
}

// ---------- speech bubbles ----------
const BUBBLE = {
  question: { fill: '#ffd34d', hi: '#fff0a6', lo: '#d9a21f', icon: 'q', fg: '#3a2a08' },
  stuck: { fill: '#ff5d5d', hi: '#ffa3a3', lo: '#c23434', icon: 'cross', fg: '#ffffff' },
  review: { fill: '#5ec2ff', hi: '#b5e6ff', lo: '#2f8fd0', icon: 'bang', fg: '#0b2236' },
  done: { fill: '#74dc96', hi: '#c0f5d2', lo: '#3fae66', icon: 'check', fg: '#0b2a16' },
};

// (x, y) is the tip of the tail. Returns the hit box.
export function drawBubble(ctx, kind, x, y, t, focus = false) {
  const b = BUBBLE[kind];
  if (!b) return null;
  const urgent = kind === 'question' || kind === 'stuck';
  const bob = Math.round(Math.sin(t * 3.2 + x * 0.7) * 1.2);
  const pulse = urgent && (t * 1.6) % 1 < 0.5;
  const w = 15, h = 13, bx = x - 7, by = y - h - 3 + bob;
  const edge = focus ? '#ffffff' : INK;
  // shadow
  ctx.fillStyle = 'rgba(16,10,24,0.32)';
  ctx.fillRect(bx + 2, by + h + 1, w - 3, 1);
  // body with rounded corners
  ctx.fillStyle = edge;
  ctx.fillRect(bx + 2, by, w - 4, 1); ctx.fillRect(bx + 2, by + h - 1, w - 4, 1);
  ctx.fillRect(bx, by + 2, 1, h - 4); ctx.fillRect(bx + w - 1, by + 2, 1, h - 4);
  ctx.fillRect(bx + 1, by + 1, 1, 1); ctx.fillRect(bx + w - 2, by + 1, 1, 1); ctx.fillRect(bx + 1, by + h - 2, 1, 1); ctx.fillRect(bx + w - 2, by + h - 2, 1, 1);
  ctx.fillStyle = b.fill;
  ctx.fillRect(bx + 2, by + 1, w - 4, h - 2); ctx.fillRect(bx + 1, by + 2, w - 2, h - 4);
  ctx.fillStyle = b.lo; ctx.fillRect(bx + 2, by + h - 2, w - 4, 1); ctx.fillRect(bx + w - 2, by + 3, 1, h - 5);
  ctx.fillStyle = pulse ? '#ffffff' : b.hi; ctx.fillRect(bx + 2, by + 2, 3, 1); ctx.fillRect(bx + 2, by + 3, 1, 1);
  // tail
  ctx.fillStyle = b.fill; ctx.fillRect(x - 1, by + h - 1, 3, 1); ctx.fillRect(x, by + h, 2, 1);
  ctx.fillStyle = edge; ctx.fillRect(x - 2, by + h - 1, 1, 1); ctx.fillRect(x - 1, by + h, 1, 1); ctx.fillRect(x + 2, by + h - 1, 1, 1); ctx.fillRect(x + 2, by + h, 1, 1); ctx.fillRect(x, by + h + 1, 2, 1);
  drawIcon(ctx, b.icon, bx + 4, by + 3, b.fg);
  // urgent: little "action lines" that flash
  if (urgent && pulse) {
    ctx.fillStyle = b.fill;
    ctx.fillRect(bx - 3, by + 2, 2, 1); ctx.fillRect(bx - 2, by + 5, 1, 1);
    ctx.fillRect(bx + w + 1, by + 2, 2, 1); ctx.fillRect(bx + w + 1, by + 5, 1, 1);
  }
  return { x: bx - 1, y: by - 1, w: w + 2, h: h + 4 };
}
