// Chibi characters for the office (art v3): big heads, chunky shaded hair, proper eyes and mouths,
// hands, folded clothes and a dark outline. Drawn in code from shapes on a 40x58 grid and
// auto-shaded (light from the top left). Each session gets a stable look from its id.
//
// Sprite space is 40x58. The face spans x 9..30, y 8..27; the torso x 12..27, y 30..44.
// Seated at a desk, the desk's top surface covers sprite row DESK and below; parts marked "front"
// (hands on the keyboard, held papers) are returned as a separate layer drawn over the desk.

export const SW = 40, SH = 58, CX = 20, DESK = 40;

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
export const INK = '#231b2b';
// [light, base, shade, deep shade]
const quad = (base, dark = '#1a1024') => [mix(base, '#ffffff', 0.3), base, mix(base, dark, 0.26), mix(base, dark, 0.48)];
const flat = (c) => [c, c, c, c];

// The avatar editor saves indexes into these arrays: append only.
export const SKINS = ['#ffe0c8', '#f6c9a4', '#e8b08a', '#cf946b', '#a8704a', '#7c4f33'];
export const HAIRS = ['#3a3040', '#5b3d30', '#8a5634', '#c46a3a', '#e8b25a', '#f1e7c8', '#b8423a', '#4f6fc4', '#8c5cc0', '#3e9e8e', '#e07aa8', '#2d2d3a', '#d8d9e2', '#7b3f2a', '#a9825a', '#e9a79a'];
export const TOPS = ['#e8574f', '#f28f3f', '#f2c94a', '#5cc06b', '#3fb9a8', '#4f8fe6', '#7b68dd', '#dc68ae', '#e9e8f0', '#4a5070', '#86c1ea', '#c9a47a', '#98d45a', '#ad4d62'];
const PANTS = ['#5878b0', '#3f3f4f', '#b59f6c', '#6a4e3b', '#6c7186', '#45604f'];
const SHOES = ['#463838', '#e4e4ec', '#e0564d', '#5a82d6', '#2e2c38'];
export const ACCS = ['#e0564d', '#3a3d50', '#5a82d6', '#f2c94a', '#5cc06b', '#f28f3f', '#7b68dd', '#e9e8f0'];
const MUGS = ['#e8574f', '#4f8fe6', '#f2c94a', '#f4f1e8', '#5cc06b', '#dc68ae', '#7b68dd'];
const IRIS = ['#6b4a35', '#4a6fa8', '#4f8a5c', '#7a5a3a', '#5a5a78'];
export const STYLES = ['short', 'bob', 'long', 'bun', 'spiky', 'curly', 'beanie', 'cap', 'pony', 'buzz', 'swoop', 'part', 'afro', 'mohawk', 'pixie', 'bald', 'twin', 'wavy', 'quiff', 'hime'];
export const TOP_KINDS = ['tee', 'hoodie', 'stripes', 'sweater', 'polo'];
export const EXTRAS = ['none', 'glasses', 'headphones', 'round'];
// Extra genes the wider cast carries (people hired before them have none and draw as ever).
export const BEARDS = ['none', 'stubble', 'moustache', 'beard'];
export const AGES = ['young', 'adult', 'grey'];
export const BUILDS = ['slim', 'medium', 'broad'];

// ---------- rank: the model's colourway and the effort band ----------
// Every model has a lanyard colour, a badge card and a 4x4 emblem. Opus: indigo with a music note.
// Fable: emerald and gold with a feather and a sparkle. Sonnet: coral with a wave. Haiku: sky with a blossom.
export const BANDS = ['junior', 'staff', 'senior', 'expert'];
export const MODELS = {
  opus: { name: 'Opus', strap: '#5b68f0', card: '#262d7a', ink: '#ffffff', glyph: ['..##', '..#.', '.##.', '.##.'] },
  fable: { name: 'Fable', strap: '#22b783', card: '#f6cf4f', ink: '#0d6b4b', glyph: ['..##', '.##.', '.#..', '#...'], sparkle: true },
  sonnet: { name: 'Sonnet', strap: '#f08a4b', card: '#fff1dc', ink: '#c4532a', glyph: ['....', '.#.#', '#.#.', '....'] },
  haiku: { name: 'Haiku', strap: '#58c6ee', card: '#f4fbff', ink: '#d8559a', glyph: ['#.#.', '.#..', '#.#.', '....'] },
  other: { name: 'Other', strap: '#9a9fb6', card: '#e9e8f0', ink: '#4a5070', glyph: ['....', '.##.', '.##.', '....'] },
};
const dark = (c) => { const [r, g, b] = hexRgb(c); return r * 0.3 + g * 0.59 + b * 0.11 < 92; };
export const GOOFS = ['sleep', 'phone', 'think', 'slump'];
export const CHILL = ['sip', 'phone', 'read', 'chat', 'rest'];

// What each role wears, by job family: engineers in zipped coveralls, designers and artists in artsy clothes,
// researchers in white lab coats; the lore keeper, the sound designer and the producer each have their own.
// kind: the garment underneath; top/trim/pants: its colours; u, v: the outfit's own two colours; hat: headwear
// (y is its colour); long: long sleeves; phones: always wears headphones; col: the role's colour where the
// garment itself is not in it (a white coat): juniors' hoodies, robots' shoulders and the blazer take it.
export const UNIFORMS = {
  lore: { kind: 'tee', top: '#6b4a9a', trim: '#e8b25a', pants: '#4a3570', v: '#e8b25a', hat: 'quill', long: true },
  animation: { kind: 'sweater', top: '#f2c94a', u: '#e8574f', hat: 'pencil', y: '#4f8fe6', long: true },
  modeling: { kind: 'tee', top: '#3fb9a8', u: '#c9a47a', hat: 'bandana', y: '#e0564d' },
  level: { kind: 'tee', top: '#4f9e6b', u: '#8a5634', v: '#5a8fe0', hat: 'hardhat', y: '#f2c94a' },
  art: { kind: 'tee', top: '#a79be8', u: '#a8792f', v: '#d8403a', hat: 'beret', y: '#d8403a', long: true },
  audio: { kind: 'hoodie', top: '#3a3d50', phones: true },
  tech: { kind: 'tee', top: '#d65aa0', trim: '#6fe3f0', hat: 'goggles', long: true },
  gameplay: { kind: 'tee', top: '#4f8fe6', trim: '#f2c94a', pants: '#4f8fe6', hat: 'headset', long: true },
  ui: { kind: 'tee', top: '#2b2933', trim: '#4d4a5c', pants: '#3f3f4f', u: '#f4f1e8', v: '#f0655a', long: true },
  design: { kind: 'tee', top: '#ad4d62', u: '#f4f1e8', v: '#c9925a', long: true },
  qa: { kind: 'tee', top: '#f4f1e8', trim: '#98d45a', u: '#98d45a', v: '#4a5070', pants: '#4a5070', col: '#98d45a', long: true },
  research: { kind: 'tee', top: '#f4f1e8', trim: '#cfcbdb', u: '#c9a47a', pants: '#6a4e3b', col: '#c9a47a', long: true },
  devops: { kind: 'tee', top: '#5b6b95', trim: '#d7f03c', u: '#d7f03c', pants: '#5b6b95', long: true },
  producer: { kind: 'tee', top: '#a9cdf2', trim: '#f4f1e8', u: '#39456b', pants: '#39456b', long: true },
  engineer: { kind: 'tee', top: '#d97757', trim: '#f2e6d0', pants: '#d97757', long: true },
};
const VETERAN_MS = 3 * 864e5;

// One look per person, remade only when the person changes (their role, a hand-made look, seniority).
const lookCache = new Map();
const lookOfW = new WeakMap(); // the same worker object asks every frame: answer without building a key
const rankKey = (r) => (r ? `${r.model}.${r.band}.${r.robot ? 1 : 0}${r.vip ? 1 : 0}` : '');
export function lookFor(w) {
  if (!w) return makeLook('x');
  let hit = lookOfW.get(w);
  if (hit) return hit;
  hit = lookFor0(w);
  if (typeof w === 'object') lookOfW.set(w, hit);
  return hit;
}
function lookFor0(w) {
  const p = w.person;
  if (!p || !p.genes) { let l = lookCache.get(w.id); if (!l) { l = makeLook(w.id); lookCache.set(w.id, l); } return l; }
  const vet = Date.now() - (p.since || Date.now()) > VETERAN_MS;
  // The persona's own seed: the same person looks the same at every desk and on every new job.
  const seed = p.seed || w.id;
  const g = p.genes, k = `${seed}|${p.role}|${vet}|${p.custom ? JSON.stringify(p.custom) : ''}|${g.skin}|${g.hair}.${g.style}.${g.extra}.${g.age}.${g.beard}.${g.build}|${rankKey(w.rank)}`;
  let l = lookCache.get(k);
  if (!l) { if (lookCache.size > 3000) lookCache.clear(); l = makeLook(seed, { person: p, rank: w.rank || null }); lookCache.set(k, l); }
  return l;
}
// The boss of a floor: prefs.bosses[floorId] is your hand-made look for them, if any.
// rank (optional): the coordinator's own w.rank; it shows as the tie colour and a badge on the lapel.
export function bossLook(floorId, prefs, rank = null) {
  const c = (prefs && prefs.bosses && prefs.bosses[floorId]) || null;
  const k = `boss|${floorId}|${c ? JSON.stringify(c) : ''}|${rankKey(rank)}`;
  let l = lookCache.get(k);
  if (!l) { l = makeLook('boss:' + floorId, { boss: true, custom: c, rank }); lookCache.set(k, l); }
  return l;
}
// You, the Boss, walking the floor: your own avatar (prefs.me) with a small gold crown and epaulettes.
export function meLook(prefs) {
  const c = (prefs && prefs.me) || null;
  const k = `me|${c ? JSON.stringify(c) : ''}`;
  let l = lookCache.get(k);
  if (!l) { l = makeLook('you', { custom: c, me: true }); lookCache.set(k, l); }
  return l;
}

// custom: {style, hair, skin, top, kind, extra, acc} indexes, for "your" avatar.
// person: {role, genes, custom, since} from the server: the face comes from the genes (never from the id), the
// clothes from the role. Without a person (old sessions) everything is drawn from the id, as before.
// rank: {model, band, robot, vip} from the engine. Without one nothing of the rank layer is drawn.
export function makeLook(id, { boss = false, custom = null, person = null, rank = null, me = false } = {}) {
  const seed = hash(String(id));
  const r = rng(seed);
  // The order of these draws is what keeps a session's look the same from version to version.
  let skin = pick(r, SKINS), hair = pick(r, HAIRS.slice(0, 12)), top = pick(r, TOPS), acc = pick(r, ACCS); // the first twelve and eleven: later ones must not reshuffle old looks
  let style = pick(r, STYLES.slice(0, 11)), kind = pick(r, TOP_KINDS);
  const roll = r();
  let extra = roll < 0.22 ? 'glasses' : roll < 0.32 ? 'headphones' : 'none';
  const pants = pick(r, PANTS), shoes = pick(r, SHOES), mug = pick(r, MUGS);
  if ((style === 'beanie' || style === 'cap') && extra === 'headphones') extra = 'none';
  if (boss) { style = pick(r, ['short', 'swoop', 'bob', 'curly', 'bun', 'buzz']); extra = r() < 0.45 ? 'glasses' : 'none'; kind = 'suit'; top = '#323b5a'; }
  const at0 = (arr, i, d) => (Number.isInteger(i) && arr[i] != null ? arr[i] : d);
  const G = person && person.genes ? person.genes : null;
  let eyes = 0, irisIx = (seed >>> 5) % IRIS.length, mark = 0;
  if (G) {
    skin = at0(SKINS, G.skin, skin); hair = at0(HAIRS, G.hair, hair); style = at0(STYLES, G.style, style);
    extra = at0(EXTRAS, G.extra, extra); acc = at0(ACCS, G.acc, acc); top = at0(TOPS, G.top, top); kind = at0(TOP_KINDS, G.kind, kind);
    eyes = (G.eyes | 0) % 5; irisIx = ((G.eyes | 0) * 2 + (G.acc | 0)) % IRIS.length; mark = ((G.hair | 0) * 3 + (G.acc | 0) * 5 + (G.top | 0)) % 7;
    if (!custom) custom = person.custom || null;
  }
  if (custom) {
    const at = (arr, i, d) => (Number.isInteger(i) && arr[i] != null ? arr[i] : d);
    style = at(STYLES, custom.style, style); hair = at(HAIRS, custom.hair, hair); skin = at(SKINS, custom.skin, skin);
    top = at(TOPS, custom.top, top); kind = at(TOP_KINDS, custom.kind, kind); extra = at(EXTRAS, custom.extra, extra); acc = at(ACCS, custom.acc, acc);
    if (boss) kind = 'suit'; // the boss keeps the suit; the colour is yours
  }
  // the wider cast: age, facial hair, build and small face details
  const gv = (k) => (custom && Number.isInteger(custom[k]) ? custom[k] : G && Number.isInteger(G[k]) ? G[k] : null);
  const age = gv('age'), beard = gv('beard') || 0, build = gv('build');
  const ext = !!G && (G.age != null || G.beard != null || G.build != null);
  const vh = ext ? hash('v' + [G.skin, G.hair, G.style, G.acc, G.eyes, G.top, G.age, G.beard, G.build].join('.')) : 0;
  if (age === 2 && !(custom && Number.isInteger(custom.hair))) hair = mix(hair, vh & 1 ? '#8d8e9c' : '#dcdde6', vh & 1 ? 0.62 : 0.82);
  const R = rank && typeof rank === 'object' ? rank : null;
  const model = R ? (MODELS[R.model] ? R.model : 'other') : null, band = R ? (BANDS.includes(R.band) ? R.band : 'staff') : null;
  const robot = !!(R && R.robot), vip = !!(R && R.vip), kid = band === 'junior';
  // the uniform of their role
  const uni = person && UNIFORMS[person.role] ? person.role : null, U = uni ? UNIFORMS[uni] : null;
  let pantsC = boss ? '#283049' : pants, trimC = null;
  if (U) { kind = U.kind; top = U.top; trimC = U.trim || null; if (U.pants) pantsC = U.pants; }
  let hat = U ? U.hat || null : null;
  let phones = extra === 'headphones' || !!(U && U.phones) || hat === 'headset';
  // juniors: a cat-ear hoodie in the role's colour. experts: a headset when the role has no hat of its own.
  if ((kid || robot) && U && U.col) top = U.col;
  if (kid && !robot) { kind = 'hoodie'; trimC = null; if (dark(top)) top = mix(top, '#ffffff', 0.16); }
  // (no glasses added by role, e.g. for researchers: a face never changes because of an outfit)
  if (band === 'expert' && !robot && !hat && !phones && style !== 'beanie' && style !== 'cap') { hat = 'headset'; phones = true; }
  if (kid || robot) { hat = null; phones = false; }
  if (robot) { kind = 'bot'; extra = 'none'; style = 'buzz'; }
  const btop = (U && U.col) || top; // the blazer takes the role's colour
  const blazer = band === 'senior' ? (dark(btop) ? '#5d6482' : mix(btop, '#232842', 0.6)) : band === 'expert' ? mix(btop, '#2b3150', 0.8) : null;
  const jacket = !!blazer && !boss && !kid && !robot;
  const vet = !!(person && person.since && Date.now() - person.since > VETERAN_MS);
  const pale = ['#e9e8f0', '#f4f1e8', '#f2c94a', '#86c1ea'].includes(top);
  const trim = trimC || (kind === 'stripes' ? (pale ? '#4a5070' : '#f4f1e8') : mix(top, '#1a1024', 0.3));
  const iris = IRIS[irisIx];
  const P = {
    s: quad(skin, '#6a2440'), n: flat(mix(skin, '#6a2440', 0.3)), b: flat(mix(skin, '#ff6f7a', 0.42)),
    h: quad(hair), B: flat(mix(hair, '#1a1024', 0.45)),
    c: quad(top), C: quad(top), d: quad(trim),
    p: quad(pantsC), k: quad(boss ? '#2e2424' : shoes), a: quad(acc), A: quad(mix(acc, '#1a1024', 0.25)), q: quad(mix(acc, '#1a1024', 0.15)),
    w: ['#ffffff', '#f4f1e8', '#d4cfc2', '#b8b2a4'], W: flat('#ffffff'), l: flat('#9aa0b8'), t: quad('#d8403a'),
    e: flat('#2a1f2e'), i: flat(mix(iris, '#ffffff', 0.15)), m: flat('#7a2c34'), R: flat('#e8697a'),
    g: flat(extra === 'round' ? '#a8792f' : '#2f2c3a'), G: flat('#d8f3ff'), j: flat(mix(skin, hair, 0.32)),
    M: quad(mug), P: quad('#3a3d50'), x: flat('#8fe6f5'), r: quad('#e0564d'), K: quad('#3a3d50'), o: quad('#f2c94a'),
    u: quad((U && U.u) || '#c9a47a'), v: quad((U && U.v) || '#e8b25a'), y: quad((U && U.y) || '#f2c94a'),
  };
  if (R) {
    const M = MODELS[model];
    P.L = flat(M.strap); P.N = flat(M.card); P.E = flat(M.ink); P.T = quad(M.strap); P.I = flat(mix(M.strap, '#ffffff', 0.4));
    if (boss) P.t = quad(M.strap);
  }
  if (jacket) { P.Z = quad(blazer); P.z = quad(mix(blazer, '#ffffff', 0.2)); P.C = quad(blazer); }
  if (robot) {
    const cold = '#27304e';
    P.s = quad('#d5dce8', cold); P.n = flat('#4b5270'); P.c = quad('#a9b3c8', cold); P.C = quad('#98a3ba', cold); P.d = quad('#6d7690', cold);
    P.p = quad('#7d879f', cold); P.k = quad('#3d4360'); P.H = quad('#c6cede', cold); P.F = flat('#121a2a'); P.f = flat('#24344f');
    P.X = flat(mix(MODELS[model].strap, '#ffffff', 0.5)); P.u = quad(top);
  }
  const long = (U && U.long) || kind === 'hoodie' || kind === 'sweater' || kind === 'suit' || jacket || robot;
  const look = { id: String(id), boss, style, kind, extra, long, pal: P, mug, phase: r() * 10, goof: pick(r, GOOFS), chill: pick(r, CHILL), seed, uni, hat, phones, eyes, mark, vet,
    model, band, robot, vip, kid, jacket, me, age, beard, build, ext, vh };
  if (kid || robot) look.uni = null, look.role = uni; // the uniform itself is not worn; its colour is
  look.key = `${look.id}|${boss}|${style}|${kind}|${extra}|${P.h[1]}|${P.c[1]}|${P.s[1]}|${P.a[1]}|${uni}|${eyes}|${mark}|${vet}|${model}.${band}.${robot}.${vip}.${me}|${age}.${beard}.${build}.${vh}|o14`;
  return look;
}

// ---------- grid ----------
class Grid {
  constructor() { this.m = new Array(SW * SH).fill(null); this.f = new Uint8Array(SW * SH); this.t = new Int8Array(SW * SH).fill(-1); }
  set(x, y, k, front = false) { x = Math.round(x); y = Math.round(y); if (x >= 0 && x < SW && y >= 0 && y < SH) { const i = y * SW + x; this.m[i] = k; this.f[i] = front ? 1 : 0; this.t[i] = -1; } }
  rect(x0, y0, x1, y1, k, front = false) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, k, front); }
  get(x, y) { return x >= 0 && x < SW && y >= 0 && y < SH ? this.m[y * SW + x] : null; }
  // Force a tone (0 light .. 3 deep) on a pixel that is already drawn.
  tone(x, y, v, only) { if (x >= 0 && x < SW && y >= 0 && y < SH) { const i = y * SW + x; if (this.m[i] && (!only || this.m[i] === only)) this.t[i] = v; } }
  ell(cx, cy, rx, ry, k, front = false) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const u = (x - cx) / rx, v = (y - cy) / ry;
      if (u * u + v * v <= 1) this.set(x, y, k, front);
    }
  }
  // Remove whole rows: everything above slides down (a shorter body under the same head).
  dropRows(rows) {
    for (const r of [...rows].sort((a, b) => a - b)) {
      if (r < 0 || r >= SH) continue;
      for (let y = r; y > 0; y--) for (let x = 0; x < SW; x++) { const i = y * SW + x, j = i - SW; this.m[i] = this.m[j]; this.f[i] = this.f[j]; this.t[i] = this.t[j]; }
      for (let x = 0; x < SW; x++) { this.m[x] = null; this.f[x] = 0; this.t[x] = -1; }
    }
  }
  // Slide part of each row one pixel sideways. Columns from..to move by dir (+1 right, -1 left), from the far end
  // first; the column left behind keeps its pixel when keep is true (a wider body), else what was beside it (a slimmer one).
  slide(y0, y1, from, to, dir) {
    for (let y = y0; y <= y1; y++) {
      const mv = (x) => { const i = y * SW + x, j = i + dir; if (x + dir < 0 || x + dir >= SW) return; this.m[j] = this.m[i]; this.f[j] = this.f[i]; this.t[j] = this.t[i]; };
      if (dir > 0) for (let x = to; x >= from; x--) mv(x); else for (let x = from; x <= to; x++) mv(x);
    }
  }
  clearCol(y0, y1, x) { for (let y = y0; y <= y1; y++) { const i = y * SW + x; this.m[i] = null; this.f[i] = 0; this.t[i] = -1; } }
  // A thick line; (x, y) is the top left of a w-by-w brush.
  limb(x0, y0, x1, y1, w, k, front = false) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n);
      this.rect(x, y, x + w - 1, y + w - 1, k, front);
    }
  }
}

// ---------- head ----------
const faceSpan = (y) => (y === 8 || y === 27 ? [12, 27] : y === 9 || y === 26 ? [10, 29] : [9, 30]);
// Hair: a dome over the skull plus a fringe. `fr` gives, for each face column 9..30, how many
// face rows the hair covers from the top (base 36). `side` is how far down it hangs beside the face.
const HAIRDEF = {
  short: { top: 3, wid: 0, side: 16, fr: 'b97666655556667667789b' },
  bob: { top: 3, wid: 1, side: 27, fr: 'ig888888888888888888gi' },
  long: { top: 3, wid: 1, side: 29, fr: 'ig876655544445556678gi' },
  bun: { top: 6, wid: 0, side: 15, fr: 'c97655555555555555679c' },
  spiky: { top: 5, wid: 0, side: 15, fr: 'b97586758675867586779b' },
  curly: { top: 2, wid: 2, side: 23, fr: 'ec987878787878787889ce' },
  beanie: { top: 3, wid: 0, side: 13, fr: '4444444444444444444444', k: 'a' },
  cap: { top: 5, wid: 0, side: 12, fr: '4444444444444444444444', k: 'a' },
  pony: { top: 3, wid: 0, side: 16, fr: 'c9766555555556666679bc' },
  buzz: { top: 5, wid: 0, side: 13, fr: '7544444444444444444457' },
  swoop: { top: 2, wid: 0, side: 16, fr: 'cbaa9988776655544457ac' },
  part: { top: 3, wid: 0, side: 17, fr: 'b97654323455666777889b' },
  afro: { top: 0, wid: 3, side: 21, fr: 'fda9887777777777889adf' },
  mohawk: { top: 5, wid: 0, side: 12, fr: '7544444444444444444457' },
  pixie: { top: 3, wid: 0, side: 14, fr: 'a987776665554444555679' },
  bald: { top: 5, wid: 0, side: 0, fr: '0000000000000000000000', k: 's' },
  twin: { top: 3, wid: 0, side: 16, fr: 'c9766555555556666679bc' },
  wavy: { top: 3, wid: 2, side: 30, fr: 'ig987665544445566789gi' },
  quiff: { top: 0, wid: 0, side: 14, fr: '9754433322222223334579' },
  hime: { top: 3, wid: 1, side: 29, fr: 'ih999999999999999999hi' },
};
const LONGS = new Set(['long', 'wavy', 'hime']);
const MOHAWK = [[16, 3], [17, 1], [18, 0], [19, 1], [20, 0], [21, 1], [22, 2], [23, 4]];
function domeTop(x, top, wid) {
  const rx = 12.5 + wid, ry = 14 - top, u = (x - 19.5) / rx;
  return u * u >= 1 ? 99 : Math.round(14 - ry * Math.sqrt(1 - u * u));
}

function hairFront(g, look, dy) {
  const d = HAIRDEF[look.style] || HAIRDEF.short;
  const k = d.k || 'h';
  const depth = (x) => parseInt(d.fr[x - 9], 36);
  for (let x = 3; x <= 36; x++) {
    const yt = domeTop(x, d.top, d.wid);
    if (yt > 14) continue;
    const out = x < 9 ? 8 - x : x > 30 ? x - 31 : -1;
    const yb = out < 0 ? 7 + depth(x) : d.side - out * out;
    for (let y = yt; y <= yb; y++) g.set(x, y + dy, k);
  }
  const hat = look.style === 'beanie' || look.style === 'cap';
  if (!hat) {
    // strands: a darker line running up from each tuft, and a shine across the crown
    for (let x = 10; x <= 29; x++) {
      const a = depth(x - 1), b = depth(x), c = depth(x + 1);
      if (b > a && b >= c) for (let j = 0; j < Math.min(4, b - 1); j++) g.tone(x, 7 + b - j + dy, 2, 'h');
      if (b < a && b < c) g.tone(x, 7 + b + dy, 3, 'h');
    }
    if (look.style !== 'buzz') for (let x = 11; x <= 23; x++) {
      const yt = domeTop(x, d.top, d.wid);
      g.tone(x, yt + 2 + dy, 0, 'h');
      if (x >= 13 && x <= 19) g.tone(x, yt + 3 + dy, 0, 'h');
    }
    for (let x = 27; x <= 34; x++) for (let y = 0; y < 30; y++) if (x - 19.5 > 8 + (y % 3 === 0 ? 0 : 1)) g.tone(x, y + dy, 2, 'h');
  }
  switch (look.style) {
    case 'bun':
      g.ell(19.5, 4 + dy, 4.6, 3.2, 'h');
      for (let x = 17; x <= 20; x++) g.tone(x, 2 + dy, 0, 'h');
      g.rect(16, 7 + dy, 23, 7 + dy, 'a');
      break;
    case 'spiky':
      for (const cx of [9, 14, 19, 24, 29]) {
        const base = domeTop(cx, d.top, d.wid);
        for (let j = 0; j < 4; j++) g.rect(cx - j + 1, base - 4 + j + dy, cx + j + 1, base - 4 + j + dy, 'h');
        g.tone(cx + 1, base - 4 + dy, 0, 'h'); g.tone(cx, base - 3 + dy, 0, 'h');
      }
      break;
    case 'curly':
      for (let x = 5; x <= 34; x += 4) { const yt = domeTop(x + 1, d.top, d.wid); if (yt < 20) g.rect(x, yt - 1 + dy, x + 2, yt - 1 + dy, 'h'); }
      for (let y = 1; y <= 24; y++) for (let x = 4; x <= 35; x++) if (g.get(x, y + dy) === 'h') {
        if ((x * 7 + y * 5) % 11 === 0) { g.tone(x, y + dy, 2); g.tone(x + 1, y + dy, 2, 'h'); }
        else if ((x * 3 + y * 7) % 13 === 0) g.tone(x, y + dy, 0);
      }
      break;
    case 'beanie':
      g.rect(8, 10 + dy, 31, 13 + dy, 'A');
      for (let x = 9; x <= 31; x += 3) { g.tone(x, 11 + dy, 3); g.tone(x, 12 + dy, 3); }
      g.ell(19.5, 2.5 + dy, 3.2, 2.6, 'w');
      for (let x = 12; x <= 27; x += 5) for (let y = 5; y <= 9; y++) g.tone(x, y + dy, 2, 'a');
      for (const x of [9, 10, 29, 30]) g.rect(x, 14 + dy, x, x === 9 || x === 30 ? 19 : 16, 'h');
      g.rect(8, 14 + dy, 8, 15 + dy, 'h'); g.rect(31, 14 + dy, 31, 15 + dy, 'h');
      break;
    case 'cap':
      g.rect(6, 11 + dy, 33, 13 + dy, 'q'); g.rect(8, 10 + dy, 31, 10 + dy, 'q');
      for (let x = 7; x <= 32; x++) g.tone(x, 11 + dy, 0, 'q');
      g.rect(17, 6 + dy, 22, 9 + dy, 'w'); g.rect(18, 7 + dy, 21, 8 + dy, 'q');
      g.rect(18, 4 + dy, 21, 4 + dy, 'q');
      for (const x of [9, 10, 29, 30]) g.rect(x, 14 + dy, x, x === 9 || x === 30 ? 18 : 15, 'h');
      g.rect(8, 14 + dy, 8, 15 + dy, 'h'); g.rect(31, 14 + dy, 31, 15 + dy, 'h');
      break;
    case 'pony':
      g.rect(14, 5 + dy, 25, 5 + dy, 'h');
      break;
    case 'afro':
      for (let y = 0; y <= 24; y++) for (let x = 3; x <= 36; x++) if (g.get(x, y + dy) === 'h') {
        if ((x * 7 + y * 5) % 11 === 0) { g.tone(x, y + dy, 2); g.tone(x + 1, y + dy, 2, 'h'); }
        else if ((x * 3 + y * 7) % 13 === 0) g.tone(x, y + dy, 0);
      }
      break;
    case 'mohawk':
      for (const [x, y0] of MOHAWK) g.rect(x, y0 + dy, x, 10 + dy, 'h');
      for (let y = 2; y <= 8; y++) { g.tone(18, y + dy, 0, 'h'); g.tone(22, y + dy, 2, 'h'); }
      break;
    case 'twin':
      g.ell(5.5, 7 + dy, 3.4, 3.8, 'h'); g.ell(33.5, 7 + dy, 3.4, 3.8, 'h');
      g.tone(4, 5 + dy, 0, 'h'); g.tone(5, 4 + dy, 0, 'h'); g.tone(32, 5 + dy, 0, 'h'); g.tone(33, 4 + dy, 0, 'h');
      g.rect(8, 8 + dy, 9, 10 + dy, 'a'); g.rect(30, 8 + dy, 31, 10 + dy, 'a');
      break;
    case 'quiff':
      for (let x = 12; x <= 24; x++) { const yt = domeTop(x, d.top, d.wid); g.tone(x, yt + 1 + dy, 0, 'h'); if (x % 3 === 0) for (let y = yt + 3; y <= 8; y++) g.tone(x, y + dy, 2, 'h'); }
      break;
    case 'wavy':
      for (let y = 10; y <= 26; y += 4) for (const x of [6, 7, 32, 33]) { g.tone(x, y + dy, 0, 'h'); g.tone(x, y + 2 + dy, 3, 'h'); }
      break;
    case 'bald':
      for (let x = 12; x <= 16; x++) g.tone(x, 7 + dy, 0, 's');
      g.tone(12, 8 + dy, 0, 's'); g.tone(13, 8 + dy, 0, 's');
      break;
  }
}
// Hair that hangs behind the body (drawn first).
function hairBack(g, look, dy) {
  switch (look.style) {
    case 'long':
      g.rect(6, 16 + dy, 12, 39 + dy, 'h'); g.rect(27, 16 + dy, 33, 39 + dy, 'h'); g.rect(7, 40 + dy, 11, 41 + dy, 'h'); g.rect(28, 40 + dy, 32, 41 + dy, 'h');
      for (let y = 30; y <= 40; y += 1) { g.tone(8, y + dy, 2); g.tone(31, y + dy, 2); g.tone(33, y + dy, 3); g.tone(10, y + dy, 0); }
      break;
    case 'pony':
      g.ell(33.5, 9 + dy, 2.6, 3, 'h'); g.rect(32, 11 + dy, 36, 24 + dy, 'h'); g.rect(33, 25 + dy, 36, 28 + dy, 'h'); g.rect(34, 29 + dy, 35, 31 + dy, 'h');
      g.rect(31, 8 + dy, 32, 10 + dy, 'a');
      for (let y = 12; y <= 28; y++) { g.tone(36, y + dy, 3); g.tone(35, y + dy, 2); g.tone(33, y + dy, y % 4 ? 1 : 0); }
      break;
    case 'curly': g.ell(8, 22 + dy, 3.4, 5, 'h'); g.ell(31, 22 + dy, 3.4, 5, 'h'); break;
    case 'afro': g.ell(6.5, 19 + dy, 3.6, 7, 'h'); g.ell(32.5, 19 + dy, 3.6, 7, 'h'); break;
    case 'hime':
      g.rect(6, 16 + dy, 12, 40 + dy, 'h'); g.rect(27, 16 + dy, 33, 40 + dy, 'h');
      for (let y = 28; y <= 40; y++) { g.tone(8, y + dy, 2); g.tone(31, y + dy, 2); g.tone(33, y + dy, 3); g.tone(10, y + dy, 0); }
      break;
    case 'wavy':
      for (let y = 16; y <= 41; y++) { const o = (y >> 2) % 2; g.rect(5 + o, y + dy, 12, y + dy, 'h'); g.rect(27, y + dy, 33 + o, y + dy, 'h'); }
      for (let y = 30; y <= 41; y++) { g.tone(8, y + dy, 2); g.tone(31, y + dy, 2); g.tone(33, y + dy, 3); g.tone(10, y + dy, y % 4 ? 1 : 0); }
      break;
  }
}

function head(g, look, dy) {
  if (look.robot) return robotHead(g, look, dy, 'f');
  for (let y = 8; y <= 27; y++) { const [a, b] = faceSpan(y); g.rect(a, y + dy, b, y + dy, 's'); }
  g.rect(8, 17 + dy, 8, 21 + dy, 's'); g.rect(31, 17 + dy, 31, 21 + dy, 's');
  g.tone(8, 21 + dy, 2); g.tone(31, 17 + dy, 2); g.tone(31, 18 + dy, 2); g.tone(31, 19 + dy, 2);
  // soft shading: the far cheek and the jaw
  for (let y = 12; y <= 25; y++) g.tone(30, y + dy, 2);
  for (let x = 14; x <= 27; x++) g.tone(x, 27 + dy, 2);
  g.tone(28, 26 + dy, 2); g.tone(29, 26 + dy, 2); g.tone(29, 25 + dy, 2);
  hairFront(g, look, dy);
  // the fringe casts a shadow on the forehead
  for (let x = 9; x <= 30; x++) for (let y = 9; y <= 20; y++) {
    if (g.get(x, y + dy) === 's' && g.get(x, y - 1 + dy) !== 's' && g.get(x, y - 1 + dy) != null) g.tone(x, y + dy, 2);
  }
  if (look.phones) {
    const d = HAIRDEF[look.style] || HAIRDEF.short;
    for (let x = 6; x <= 33; x++) { const yt = domeTop(x, d.top, d.wid); if (yt < 14) { g.set(x, yt + dy, 'K'); g.set(x, yt + 1 + dy, 'K'); } }
    for (const x0 of [4, 31]) {
      g.rect(x0, 13 + dy, x0 + 4, 22 + dy, 'a'); g.rect(x0 + 1, 12 + dy, x0 + 3, 23 + dy, 'a');
      g.rect(x0 + 1, 15 + dy, x0 + 3, 20 + dy, 'A');
      g.tone(x0 + 1, 13 + dy, 0); g.tone(x0 + 2, 13 + dy, 0);
    }
  }
  hatOn(g, look, 'f', dy);
  if (look.kid) hood(g, look, dy, 'f');
  if (look.me) crown(g, look, dy);
}

// ---------- juniors: the cat-ear hood ----------
const hoodTop = (x) => { const u = (x - 19.5) / 14.6; return u * u >= 1 ? 99 : Math.round(14 - 13 * Math.sqrt(1 - u * u)); };
const HOODED = new Set(['h', 'a', 'A', 'q', 'w', 'K']);
function catEar(g, cx, dy, k = 'c', small = false) {
  // tall pointed ears; the rows above the hood are free once the junior's body is shortened
  const rows = small ? [[0, 1], [-1, 2], [-1, 2], [-2, 3], [-2, 3]] : [[0, 1], [0, 1], [-1, 2], [-1, 2], [-2, 3], [-2, 3], [-3, 4], [-3, 4], [-4, 5]];
  const y0 = (small ? 2 : 0) + dy;
  rows.forEach(([a, b], i) => g.rect(cx + a, y0 + i, cx + b, y0 + i, k));
  if (!small) { g.rect(cx, 3 + dy, cx + 1, 4 + dy, 'I'); g.rect(cx - 1, 5 + dy, cx + 2, 6 + dy, 'I'); g.rect(cx - 2, 7 + dy, cx + 3, 8 + dy, 'I'); }
  g.tone(cx, y0, 0, k); g.tone(cx, y0 + 1, 0, k);
}
// view: f front, b back, p profile (facing right). Leaves a window for the face; the fringe peeks out of it.
function hood(g, look, dy, view) {
  const inWin = (x, y) => (view === 'f' ? x >= 10 && x <= 29 && y >= 11 && y <= 27 : view === 'p' ? x >= 19 && y >= 11 && y <= 27 : false);
  for (let y = 0; y <= 29; y++) for (let x = 0; x < SW; x++) if (!inWin(x, y) && HOODED.has(g.get(x, y + dy))) g.set(x, y + dy, null);
  for (let x = 5; x <= 34; x++) {
    const yt = hoodTop(x);
    const edge = x < 7 || x > 32 ? 23 : x < 9 || x > 30 ? 26 : 27;
    const yb = view === 'b' ? edge : view === 'f' ? (x >= 10 && x <= 29 ? 10 : edge) : x >= 19 ? (x > 31 ? Math.min(edge, 10) : 10) : edge;
    for (let y = yt; y <= yb; y++) g.set(x, y + dy, 'c');
  }
  if (view === 'f') {
    for (let x = 10; x <= 29; x++) g.tone(x, 10 + dy, 2, 'c');
    for (let y = 11; y <= 26; y++) { g.tone(9, y + dy, 2, 'c'); g.tone(30, y + dy, 2, 'c'); }
    for (let x = 12; x <= 21; x++) g.tone(x, hoodTop(x) + 1 + dy, 0, 'c');
    catEar(g, 9, dy); catEar(g, 29, dy);
  } else if (view === 'b') {
    for (let y = 9; y <= 25; y++) g.tone(19, y, 2, 'c');
    for (let x = 12; x <= 18; x++) g.tone(x, hoodTop(x) + 1, 0, 'c');
    catEar(g, 9, 0); catEar(g, 29, 0);
  } else {
    for (let y = 11; y <= 26; y++) g.tone(18, y, 2, 'c');
    for (let x = 19; x <= 31; x++) g.tone(x, 10, 2, 'c');
    for (let x = 10; x <= 17; x++) g.tone(x, hoodTop(x) + 1, 0, 'c');
    catEar(g, 23, 0, 'c', true); catEar(g, 14, 0);
  }
}
// The Boss's crown: small, gold, sitting on the hair.
function crown(g, look, dy = 0) {
  const d = HAIRDEF[look.style] || HAIRDEF.short;
  const b = Math.max(4, domeTop(19, d.top, d.wid) + 1) + dy;
  g.rect(14, b, 25, b + 1, 'o');
  for (const x of [14, 19, 24]) { g.rect(x, b - 2, x + 1, b - 1, 'o'); g.set(x + (x === 19 ? 0 : x === 14 ? 0 : 1), b - 3, 'o'); }
  g.set(20, b - 3, 'o');
  for (let x = 14; x <= 25; x++) { g.tone(x, b, 0, 'o'); g.tone(x, b + 1, 2, 'o'); }
  g.set(19, b, 'r'); g.set(20, b, 'r'); g.set(15, b, 'x'); g.set(24, b, 'x');
}

// ---------- robots (Ultracode): a helmet with a screen for a face ----------
function robotHead(g, look, dy, view) {
  g.rect(19, 3 + dy, 20, 5 + dy, 'n'); g.rect(18, 0 + dy, 21, 2 + dy, 'L'); g.set(18, dy, null); g.set(21, dy, null); g.set(19, 1 + dy, 'W');
  for (let y = 6; y <= 27; y++) { const inset = y === 6 || y === 27 ? 2 : y === 7 || y === 26 ? 1 : 0; g.rect(7 + inset, y + dy, 32 - inset, y + dy, 'H'); }
  for (let x = 10; x <= 23; x++) g.tone(x, 7 + dy, 0, 'H');
  for (let x = 8; x <= 31; x++) { g.tone(x, 26 + dy, 2, 'H'); g.tone(x, 27 + dy, 3, 'H'); }
  for (let y = 8; y <= 25; y++) g.tone(32, y + dy, 2, 'H');
  if (look.kid) { catEar(g, 9, dy, 'u'); catEar(g, 29, dy, 'u'); }
  if (look.vip) { g.rect(9, 8 + dy, 30, 9 + dy, 'o'); for (let x = 9; x <= 30; x++) g.tone(x, 9 + dy, 2, 'o'); }
  if (view !== 'p') for (const x0 of [4, 33]) { g.rect(x0, 14 + dy, x0 + 2, 21 + dy, 'u'); g.rect(x0 + (x0 === 4 ? 0 : 2), 16 + dy, x0 + (x0 === 4 ? 0 : 2), 19 + dy, 'n'); }
  if (view === 'f') {
    g.rect(10, 11 + dy, 29, 24 + dy, 'F');
    for (const [x, y] of [[10, 11], [29, 11], [10, 24], [29, 24]]) g.set(x, y + dy, 'H');
    g.rect(26, 12 + dy, 28, 12 + dy, 'f'); g.rect(27, 13 + dy, 28, 13 + dy, 'f'); g.set(28, 14 + dy, 'f');
    g.set(9, 26 + dy, 'n'); g.set(30, 26 + dy, 'n');
  } else if (view === 'b') {
    for (const y of [12, 15, 18]) for (let x = 13; x <= 26; x++) g.tone(x, y, 3, 'H');
    g.rect(18, 21, 21, 23, 'n'); g.rect(19, 22, 20, 22, 'L');
  } else {
    g.rect(21, 11, 32, 24, 'F'); g.set(32, 11, 'H'); g.set(32, 24, 'H'); g.rect(21, 11, 21, 24, 'f');
    g.rect(11, 13, 18, 22, 'u'); g.rect(13, 15, 16, 20, 'n'); g.tone(12, 14, 0, 'u');
    g.rect(26, 15, 28, 18, 'X'); g.rect(27, 22, 30, 22, 'X');
  }
}
function robotFace(g, look, expr, dy) {
  const X = (x, y, w = 1, h = 1, k = 'X') => g.rect(x, y + dy, x + w - 1, y + h - 1 + dy, k);
  const dx = expr === 'left' ? -1 : expr === 'right' ? 1 : 0, oy = expr === 'down' ? 1 : expr === 'up' ? -1 : 0;
  for (const ex0 of [13, 24]) {
    const ex = ex0 + dx, y = 14 + oy;
    switch (expr) {
      case 'blink': case 'closed': X(ex - 1, y + 2, 5, 1); break;
      case 'happy': X(ex, y, 3, 1); X(ex - 1, y + 1, 1, 2); X(ex + 3, y + 1, 1, 2); break;
      case 'frown': X(ex, y + 1, 3, 3); X(ex0 === 13 ? ex + 2 : ex, y + 1, 1, 1, 'F'); X(ex0 === 13 ? ex - 1 : ex + 3, y, 1, 1); break;
      case 'open': X(ex, y - 1, 3, 5); X(ex, y - 1, 1, 1, 'W'); break;
      default: X(ex, y, 3, 4); X(ex, y, 1, 1, 'W');
    }
  }
  switch (expr) {
    case 'open': X(18, 21, 4, 2); break;
    case 'happy': X(16, 20); X(17, 21, 6, 1); X(23, 20); X(18, 22, 4, 1); break;
    case 'frown': X(18, 21, 4, 1); X(17, 22); X(22, 22); break;
    case 'closed': case 'flat': X(18, 21, 4, 1); break;
    default: X(17, 20); X(18, 21, 4, 1); X(22, 20);
  }
}
function robotTorso(g, look) {
  g.rect(17, 28, 22, 29, 'n');
  g.rect(13, 30, 26, 30, 'c'); g.rect(12, 31, 27, 44, 'c');
  for (let y = 32; y <= 44; y++) g.tone(27, y, 2);
  g.rect(12, 31, 27, 32, 'u');
  g.rect(16, 34, 23, 40, 'n');
  card(g, look, 18, 35);
  g.rect(12, 42, 27, 42, 'd'); g.set(14, 43, 'n'); g.set(25, 43, 'n');
  const pips = { staff: 1, senior: 2, expert: 3 }[look.band] || 0;
  for (let i = 0; i < pips; i++) g.rect(13, 35 + i * 2, 14, 35 + i * 2, 'o');
  if (look.vip) { g.set(25, 35, 'o'); g.rect(24, 36, 26, 36, 'o'); g.set(25, 37, 'o'); }
}

// ---------- the rank layer on people ----------
// The model's badge card with its emblem; (x, y) is the top left of a 4x5 card.
function card(g, look, x, y, front = false) {
  const M = MODELS[look.model];
  if (!M) return;
  g.rect(x, y, x + 3, y + 4, 'N', front);
  M.glyph.forEach((row, j) => { for (let i = 0; i < 4; i++) if (row[i] === '#') g.set(x + i, y + 1 + j, 'E', front); });
  if (M.sparkle) { g.set(x + 5, y - 2, 'W', front); g.set(x + 5, y - 3, 'o', front); g.set(x + 5, y - 1, 'o', front); g.set(x + 4, y - 2, 'o', front); g.set(x + 6, y - 2, 'o', front); }
}
// The lanyard in the model's colour. Experts and the Project Manager wear a tie in that colour and clip the badge to the lapel.
function lanyard(g, look) {
  if (!look.model || look.robot) return;
  if (look.boss || (look.jacket && look.band === 'expert')) { card(g, look, 23, 33); return; }
  g.limb(16, 30, 18, 34, 1, 'L'); g.limb(23, 30, 21, 34, 1, 'L'); g.set(15, 30, 'L'); g.set(24, 30, 'L');
  if (look.uni === 'qa') { card(g, look, 23, 33); return; } // QA already wears a bug badge on theirs
  card(g, look, 18, 35);
}
// Seniors: an open blazer over the uniform. Experts: a buttoned one, a white shirt and a tie.
function blazerFront(g, look) {
  const ex = look.band === 'expert';
  for (let y = 30; y <= 44; y++) {
    const h = ex ? (y <= 37 ? Math.max(1, 4 - ((y - 30) >> 1)) : 0) : y <= 33 ? 4 : 3;
    const x0 = y === 30 ? 13 : 12, x1 = y === 30 ? 26 : 27;
    if (ex && h > 0) g.rect(20 - h, y, 19 + h, y, 'w');
    g.rect(x0, y, 19 - h, y, 'Z'); g.rect(20 + h, y, x1, y, 'Z');
    if (h > 0) { g.set(19 - h, y, 'z'); g.set(20 + h, y, 'z'); if (y <= 34) { g.set(18 - h, y, 'z'); g.set(21 + h, y, 'z'); } }
    g.tone(27, y, 2, 'Z');
  }
  for (const [x, y] of [[14, 36], [14, 37], [25, 36], [25, 37], [15, 42], [24, 42]]) g.tone(x, y, 2, 'Z');
  if (ex) {
    g.rect(18, 30, 21, 31, 'T'); g.rect(19, 32, 20, 37, 'T'); g.tone(21, 30, 2); g.tone(21, 31, 2); for (let y = 32; y <= 37; y++) g.tone(20, y, 2);
    for (let y = 38; y <= 44; y++) g.tone(20, y, 3, 'Z');
    g.set(19, 40, 'o'); g.set(19, 43, 'o'); g.rect(13, 37, 15, 37, 'c'); g.set(14, 36, 'c');
  } else { g.rect(23, 38, 25, 38, 'z'); g.rect(14, 38, 16, 38, 'z'); }
}
function blazerBack(g, look) {
  g.rect(13, 30, 26, 30, 'Z'); g.rect(12, 31, 27, 44, 'Z');
  for (let y = 32; y <= 44; y++) { g.tone(27, y, 2, 'Z'); if (y >= 36) g.tone(19, y, 3, 'Z'); }
  g.rect(16, 29, 23, 30, 'z');
}
function blazerSide(g, look) {
  const ex = look.band === 'expert';
  for (let y = 30; y <= 44; y++) { const open = ex ? y <= 37 : true; g.rect(y === 30 ? 15 : 14, y, open ? 21 : 24, y, 'Z'); if (open) g.set(21, y, 'z'); g.tone(14, y, 2, 'Z'); }
  if (ex) { g.rect(22, 30, 23, 37, 'w'); g.rect(24, 31, 24, 37, 'T'); g.set(23, 30, 'T'); }
}

// ---------- the wider cast: beards, wrinkles, small details ----------
function faceExtras(g, look, dy) {
  const skin = (x, y, k) => { if (g.get(x, y + dy) === 's') g.set(x, y + dy, k); };
  if (look.age === 2) { for (const x of [15, 16, 17, 22, 23, 24]) skin(x, 13, 'n'); skin(16, 23, 'n'); skin(23, 23, 'n'); skin(12, 21, 'n'); skin(27, 21, 'n'); }
  if (look.ext) {
    const v = look.vh >>> 3;
    if (v % 9 === 0) { g.rect(24, 21 + dy, 27, 22 + dy, 'w'); g.tone(25, 21 + dy, 2); g.tone(26, 22 + dy, 2); } // a plaster on the cheek
    else if (v % 9 === 1) skin(14, 22, 'B');
    else if (v % 9 === 2) for (const [x, y] of [[18, 21], [21, 21], [17, 22], [22, 22]]) skin(x, y, 'n');
    if ((v >>> 4) % 5 === 0 && look.beard < 2) { skin(8, 21, 'o'); if (g.get(8, 21 + dy) !== 'o' && g.get(8, 21 + dy) == null) g.set(8, 22 + dy, 'o'); skin(31, 21, 'o'); } // earrings
  }
  if (look.beard === 1) { for (let y = 22; y <= 27; y++) { const [a, b] = faceSpan(y); for (let x = a; x <= b; x++) if ((x + y) % 2 === 0 && (y >= 25 || x <= a + 3 || x >= b - 3)) skin(x, y, 'j'); } }
  if (look.beard === 2) { g.rect(17, 23 + dy, 22, 23 + dy, 'h'); g.set(16, 24 + dy, 'h'); g.set(23, 24 + dy, 'h'); g.tone(17, 23 + dy, 0, 'h'); }
  if (look.beard === 3) {
    for (let y = 19; y <= 28; y++) {
      const [a, b] = y === 28 ? [14, 25] : faceSpan(y);
      for (let x = a; x <= b; x++) { const in_ = y <= 22 ? 1 : y === 23 ? 3 : y === 24 ? 5 : 99; if (x - a < in_ || b - x < in_) g.set(x, y + dy, 'h'); }
    }
    g.rect(17, 23 + dy, 22, 23 + dy, 'h');
    for (let x = 12; x <= 26; x += 3) g.tone(x, 26 + dy, 2, 'h');
    for (let x = 11; x <= 16; x++) g.tone(x, 25 + dy, 0, 'h');
  }
}

// Uniform headwear, over the hair. view: f front, b back, p profile (facing right).
function hatOn(g, look, view, dy = 0) {
  const half = (cx, cy, rx, ry, k, yMax) => { for (let y = Math.floor(cy - ry); y <= yMax; y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) { const a = (x - cx) / rx, b = (y - cy) / ry; if (a * a + b * b <= 1) g.set(x, y + dy, k); } };
  switch (look.hat) {
    case 'hardhat':
      half(19.5, 9, 13.6, 9, 'y', 9);
      g.rect(view === 'p' ? 6 : 4, 10 + dy, view === 'p' ? 37 : 35, 11 + dy, 'y');
      for (let x = 4; x <= 37; x++) g.tone(x, 11 + dy, 2, 'y');
      g.rect(18, 0 + dy, 21, 8 + dy, 'y'); for (let y = 1; y <= 8; y++) { g.tone(18, y + dy, 0, 'y'); g.tone(19, y + dy, 0, 'y'); g.tone(22, y + dy, 2, 'y'); }
      for (let x = 9; x <= 13; x++) g.tone(x, 5 + dy, 0, 'y');
      break;
    case 'beret':
      half(view === 'b' ? 21.5 : 17.5, 7, 14.5, 6.6, 'y', 10);
      g.rect(8, 11 + dy, 31, 11 + dy, 'y'); for (let x = 8; x <= 31; x++) g.tone(x, 11 + dy, 3, 'y');
      g.rect(19, 0 + dy, 20, 0 + dy, 'y');
      for (let x = 8; x <= 14; x++) g.tone(x, 4 + dy, 0, 'y');
      break;
    case 'fedora':
      half(19.5, 8, 10.5, 7.6, 'y', 9);
      g.rect(18, 1 + dy, 21, 2 + dy, 'y'); g.tone(19, 1 + dy, 3, 'y'); g.tone(20, 1 + dy, 3, 'y'); g.tone(19, 2 + dy, 3, 'y'); g.tone(20, 2 + dy, 3, 'y');
      g.rect(9, 8 + dy, 30, 9 + dy, 'K');
      g.rect(view === 'p' ? 5 : 3, 10 + dy, view === 'p' ? 38 : 36, 11 + dy, 'y'); for (let x = 3; x <= 38; x++) g.tone(x, 11 + dy, 3, 'y');
      break;
    case 'goggles':
      g.rect(7, 9 + dy, 32, 10 + dy, 'K');
      if (view === 'f') for (const x0 of [10, 22]) { g.rect(x0, 6 + dy, x0 + 7, 12 + dy, 'l'); g.rect(x0 + 1, 7 + dy, x0 + 6, 11 + dy, 'x'); g.set(x0 + 1, 7 + dy, 'W'); g.set(x0 + 2, 7 + dy, 'W'); g.set(x0 + 1, 8 + dy, 'W'); }
      if (view === 'p') { g.rect(24, 6, 31, 12, 'l'); g.rect(25, 7, 30, 11, 'x'); g.set(25, 7, 'W'); g.set(26, 7, 'W'); }
      break;
    case 'bandana':
      g.rect(8, 8 + dy, 31, 11 + dy, 'y');
      for (let x = 9; x <= 31; x += 4) g.set(x, 9 + dy, 'W');
      for (let x = 8; x <= 31; x++) g.tone(x, 11 + dy, 2, 'y');
      if (view === 'f') { g.rect(32, 9 + dy, 34, 12 + dy, 'y'); g.rect(33, 13 + dy, 35, 16 + dy, 'y'); }
      else if (view === 'b') { g.rect(18, 9, 21, 12, 'y'); g.rect(16, 13, 18, 18, 'y'); g.rect(21, 13, 23, 17, 'y'); g.tone(18, 10, 3, 'y'); g.tone(21, 10, 3, 'y'); }
      else { g.rect(5, 9, 7, 12, 'y'); g.rect(3, 13, 5, 17, 'y'); }
      break;
    case 'pencil': {
      // tucked behind the ear
      const x = view === 'f' ? 32 : view === 'b' ? 6 : 15, s = view === 'p' ? -1 : view === 'b' ? -1 : 1;
      g.limb(x, 15 + dy, x + 3 * s, 6 + dy, 2, 'y');
      g.rect(x, 15 + dy, x + 1, 16 + dy, 'R'); g.rect(x + 3 * s, 4 + dy, x + 3 * s + 1, 5 + dy, 'w'); g.set(x + 3 * s + (s > 0 ? 1 : 0), 3 + dy, 'e');
      break;
    }
    case 'quill': {
      const x = view === 'f' ? 32 : view === 'b' ? 6 : 14, s = view === 'f' ? 1 : -1;
      g.limb(x, 15 + dy, x + 3 * s, 3 + dy, 1, 'l');
      for (let i = 0; i < 9; i++) { const px = x + Math.round((3 * s * (12 - i)) / 12) + (s > 0 ? 1 : -2), w = i < 2 ? 1 : i < 7 ? 2 : 1; g.rect(px, 1 + i + dy, px + w, 1 + i + dy, 'w'); }
      break;
    }
    case 'headset':
      // the mic boom, in front of the mouth
      if (view === 'f') { g.limb(6, 22 + dy, 11, 26 + dy, 1, 'K'); g.rect(11, 25 + dy, 14, 27 + dy, 'K'); g.set(12, 26 + dy, 'l'); }
      if (view === 'p') { g.limb(17, 22, 27, 26, 1, 'K'); g.rect(27, 25, 30, 27, 'K'); }
      break;
  }
}

function face(g, look, expr, dy) {
  if (look.robot) return robotFace(g, look, expr, dy);
  const eyes = [13, 24];
  let y = 17 + dy, dx = 0;
  if (expr === 'left') dx = -1; else if (expr === 'right') dx = 1; else if (expr === 'down') y += 1; else if (expr === 'up') y -= 1;
  const skin = (x, yy, k) => { if (g.get(x, yy) === 's') g.set(x, yy, k); };
  // eyebrows (hidden where the fringe covers them)
  const by = (expr === 'open' || expr === 'up' ? 14 : 15) + dy;
  eyes.forEach((ex, n) => {
    const inner = n === 0 ? ex + 3 : ex - 1, outer = n === 0 ? ex - 1 : ex + 3;
    if (expr === 'frown') { skin(outer, by - 1, 'B'); for (let x = ex; x <= ex + 2; x++) skin(x, by, 'B'); skin(inner, by + 1, 'B'); }
    else if (expr === 'happy' || expr === 'closed') { for (let x = ex; x <= ex + 2; x++) skin(x, by - 1, 'B'); skin(outer, by, 'B'); }
    else for (let x = ex; x <= ex + 2; x++) skin(x, by, 'B');
  });
  if (look.extra === 'glasses' || look.extra === 'round') {
    for (const ex of eyes) {
      g.rect(ex - 2, 16 + dy, ex + 4, 16 + dy, 'g'); g.rect(ex - 2, 21 + dy, ex + 4, 21 + dy, 'g');
      g.rect(ex - 2, 17 + dy, ex - 2, 20 + dy, 'g'); g.rect(ex + 4, 17 + dy, ex + 4, 20 + dy, 'g');
      g.set(ex - 1, 17 + dy, 'G'); g.set(ex + 3, 20 + dy, 'G');
      if (look.extra === 'round') for (const [x, y] of [[ex - 2, 16], [ex + 4, 16], [ex - 2, 21], [ex + 4, 21]]) g.set(x, y + dy, 's');
      if (look.band === 'expert') { g.set(ex - 1, 18 + dy, 'W'); g.set(ex, 17 + dy, 'W'); g.set(ex - 1, 17 + dy, 'W'); } // the glint
    }
    g.rect(18, 18 + dy, 21, 18 + dy, 'g'); g.rect(9, 18 + dy, 10, 18 + dy, 'g'); g.rect(29, 18 + dy, 30, 18 + dy, 'g');
  }
  for (const ex0 of eyes) {
    const ex = ex0 + dx;
    switch (expr) {
      case 'blink': g.rect(ex - 1, y + 2, ex + 3, y + 2, 'e'); break;
      case 'closed': g.set(ex - 1, y + 1, 'e'); g.rect(ex, y + 2, ex + 2, y + 2, 'e'); g.set(ex + 3, y + 1, 'e'); break;
      case 'happy': g.set(ex - 1, y + 2, 'e'); g.set(ex - 1, y + 1, 'e'); g.rect(ex, y, ex + 2, y, 'e'); g.set(ex + 3, y + 1, 'e'); g.set(ex + 3, y + 2, 'e'); break;
      default: {
        g.rect(ex, y, ex + 2, y + 3, 'e');
        g.set(ex, y, 'W'); g.set(ex + 1, y + 3, 'i'); g.set(ex + 2, y + 3, 'i'); g.set(ex + 2, y + 2, 'i');
        // each person's own eyes: 1 big and bright, 2 sleepy lids, 3 lashes, 4 small and round
        const out = ex0 === 13 ? -1 : 3;
        if (look.eyes === 1) { g.rect(ex, y - 1, ex + 2, y - 1, 'e'); g.set(ex, y - 1, 'W'); g.set(ex + 1, y, 'W'); }
        else if (look.eyes === 2) { g.rect(ex, y, ex + 2, y, 'B'); g.set(ex, y + 1, 'W'); }
        else if (look.eyes === 3) { if (g.get(ex + out, y - 1) === 's') g.set(ex + out, y - 1, 'e'); if (g.get(ex + out, y) === 's') g.set(ex + out, y, 'e'); }
        else if (look.eyes === 4) { g.rect(ex, y, ex + 2, y, 's'); g.set(ex, y + 1, 'W'); }
        if (expr === 'down') { g.rect(ex, y, ex + 2, y, 'e'); for (let x = ex; x <= ex + 2; x++) g.tone(x, y - 1, 2, 's'); }
        if (expr === 'open') { g.set(ex, y + 1, 'W'); }
      }
    }
  }
  // their own marks: freckles, a beauty spot
  if (look.mark === 1) for (const [x, yy] of [[12, 21], [14, 22], [16, 21], [23, 21], [25, 22], [27, 21]]) skin(x, yy + dy, 'n');
  if (look.mark === 2) skin(25, 23 + dy, 'B');
  // blush, nose
  for (const x of [10, 27]) { skin(x, 22 + dy, 'b'); skin(x + 1, 22 + dy, 'b'); skin(x + 2, 22 + dy, 'b'); skin(x + 1, 23 + dy, 'b'); skin(x + (x === 10 ? 0 : 2), 23 + dy, 'b'); }
  g.tone(20, 21 + dy, 2, 's'); g.tone(20, 22 + dy, 2, 's'); g.tone(19, 22 + dy, 2, 's');
  if (look.age === 2 || look.beard || look.ext) faceExtras(g, look, dy);
  const my = 24 + dy;
  switch (expr) {
    case 'open': g.rect(18, my - 1, 21, my + 1, 'm'); g.rect(19, my, 20, my + 1, 'R'); break;
    case 'closed': g.rect(19, my, 20, my + 1, 'm'); break;
    case 'frown': g.set(17, my + 1, 'm'); g.rect(18, my, 21, my, 'm'); g.set(22, my + 1, 'm'); break;
    case 'happy': g.rect(17, my - 1, 22, my - 1, 'm'); g.rect(18, my, 21, my, 'R'); g.rect(19, my + 1, 20, my + 1, 'R'); g.set(17, my, 'm'); g.set(22, my, 'm'); g.set(18, my + 1, 'm'); g.set(21, my + 1, 'm'); g.rect(19, my + 2, 20, my + 2, 'm'); break;
    case 'flat': g.rect(18, my, 21, my, 'm'); break;
    default: g.set(17, my - 1, 'm'); g.rect(18, my, 21, my, 'm'); g.set(22, my - 1, 'm');
  }
}

// ---------- body ----------
// step: 1 lifts the left foot, 3 the right one (the walk cycles); 0 and 2 stand.
function legs(g, seat, step = 0) {
  if (seat === 'u') {
    const l = step === 1 ? 5 : 0, r = step === 3 ? 5 : 0;
    g.rect(12, 45, 27, 46, 'p'); g.rect(12, 47, 18, 53 - l, 'p'); g.rect(21, 47, 27, 53 - r, 'p');
    g.rect(12, 45, 27, 45, 'K'); g.rect(19, 45, 20, 45, 'o');
    for (let y = 48; y <= 53; y++) { g.tone(18, y, 2); g.tone(27, y, 2); g.tone(14, y, y % 3 ? 1 : 0); }
    g.rect(11, 54 - l, 18, 56 - l, 'k'); g.rect(21, 54 - r, 28, 56 - r, 'k');
    for (const [x, d] of [[11, l], [21, r]]) { for (let i = 0; i < 8; i++) g.tone(x + i, 56 - d, 3); g.tone(x + 1, 54 - d, 0); g.tone(x + 2, 54 - d, 0); }
  } else {
    g.rect(11, 45, 28, 48, 'p'); g.rect(12, 49, 18, 52, 'p'); g.rect(21, 49, 27, 52, 'p');
    for (let x = 11; x <= 28; x++) g.tone(x, 48, 2);
    g.tone(19, 46, 3); g.tone(20, 46, 3); g.tone(19, 47, 3); g.tone(20, 47, 3);
    g.rect(11, 53, 18, 55, 'k'); g.rect(21, 53, 28, 55, 'k');
    for (const x of [11, 21]) { for (let i = 0; i < 8; i++) g.tone(x + i, 55, 3); g.tone(x + 1, 53, 0); g.tone(x + 2, 53, 0); }
  }
}

function torso(g, look, seat = 'u', step = 0) {
  if (look.robot) return robotTorso(g, look);
  g.rect(17, 28, 22, 29, 'n');
  g.rect(13, 30, 26, 30, 'c'); g.rect(12, 31, 27, 44, 'c');
  // folds
  for (const [x, y] of [[14, 35], [15, 36], [15, 37], [25, 35], [24, 36], [24, 37], [16, 41], [17, 42], [23, 41], [22, 42]]) g.tone(x, y, 2);
  for (let y = 32; y <= 44; y++) g.tone(27, y, 2);
  for (let x = 13; x <= 20; x++) g.tone(x, 30, 0);
  switch (look.kind) {
    case 'tee':
      g.rect(17, 30, 22, 30, 'n'); g.rect(18, 31, 21, 31, 'n');
      g.set(16, 30, 'd'); g.set(23, 30, 'd'); g.set(17, 31, 'd'); g.set(22, 31, 'd'); g.rect(18, 32, 21, 32, 'd');
      g.rect(22, 35, 24, 36, 'd'); // pocket
      break;
    case 'hoodie':
      g.rect(13, 28, 16, 30, 'd'); g.rect(23, 28, 26, 30, 'd'); g.rect(14, 31, 17, 31, 'd'); g.rect(22, 31, 25, 31, 'd');
      g.rect(17, 30, 22, 30, 'n'); g.rect(18, 31, 21, 31, 'n'); g.rect(18, 32, 21, 32, 'd');
      g.rect(18, 33, 18, 37, 'w'); g.rect(21, 33, 21, 36, 'w');
      g.rect(15, 40, 24, 44, 'd'); g.rect(16, 40, 23, 40, 'c');
      break;
    case 'stripes':
      g.rect(17, 30, 22, 30, 'n'); g.rect(18, 31, 21, 31, 'n');
      for (const y of [33, 34, 37, 38, 41, 42]) g.rect(12, y, 27, y, 'd');
      break;
    case 'sweater':
      g.rect(16, 28, 23, 30, 'd'); g.rect(17, 31, 22, 31, 'd');
      for (let x = 16; x <= 23; x += 2) g.tone(x, 29, 3);
      g.rect(12, 43, 27, 44, 'd'); for (let x = 12; x <= 27; x += 2) g.tone(x, 44, 3);
      for (let y = 33; y <= 41; y += 2) for (let x = 13 + ((y >> 1) % 2) * 2; x <= 26; x += 4) g.tone(x, y, 0, 'c');
      break;
    case 'polo':
      g.rect(17, 30, 22, 30, 'n'); g.rect(18, 31, 21, 31, 'n'); g.rect(19, 32, 20, 32, 'n');
      g.rect(14, 29, 16, 30, 'w'); g.rect(15, 31, 17, 31, 'w'); g.rect(16, 32, 18, 32, 'w');
      g.rect(23, 29, 25, 30, 'w'); g.rect(22, 31, 24, 31, 'w'); g.rect(21, 32, 23, 32, 'w');
      g.rect(19, 33, 20, 38, 'd'); g.set(19, 34, 'w'); g.set(19, 37, 'w');
      break;
    case 'suit':
      for (let y = 30; y <= 37; y++) { const h = Math.max(1, 4 - ((y - 30) >> 1)); g.rect(20 - h, y, 19 + h, y, 'w'); }
      for (let y = 30; y <= 38; y++) { const h = Math.max(1, 4 - ((y - 30) >> 1)); g.rect(18 - h, y, 19 - h, y, 'd'); g.rect(20 + h, y, 21 + h, y, 'd'); }
      g.rect(18, 30, 21, 31, 't'); g.rect(19, 32, 20, 38, 't'); g.tone(21, 30, 2); g.tone(21, 31, 2); for (let y = 32; y <= 38; y++) g.tone(20, y, 2);
      g.rect(23, 36, 25, 36, 'w'); g.set(19, 41, 'o'); g.set(19, 43, 'o');
      break;
  }
  if (look.uni) uniform(g, look, seat, step);
  if (look.jacket) blazerFront(g, look);
  // a gold star pin for those who have been here a long time
  if (look.vet) { g.set(14, 32, 'o'); g.rect(13, 33, 15, 33, 'o'); g.set(14, 34, 'o'); g.tone(14, 33, 0, 'o'); }
  lanyard(g, look);
  if (look.kid && look.vip) { g.rect(19, 31, 20, 32, 'o'); g.set(20, 32, 'K'); } // a little gold bell
}

// A coat, robe or apron that hangs below the waist, over the legs. Standing, the side whose foot is lifted (step
// 1 left, 3 right) stops at the knee, so the cloth swings with the walk; seated, it lies over the lap.
function skirt(g, seat, step, k, len, { x0 = 12, x1 = 27, hem = null, split = false, flare = 0 } = {}) {
  if (seat !== 'u') {
    g.rect(x0 - 1, 45, x1 + 1, Math.min(len, 48), k);
    if (len > 48) { g.rect(12, 49, 18, Math.min(len, 52), k); g.rect(21, 49, 27, Math.min(len, 52), k); }
    return;
  }
  for (let x = x0 - 1; x <= x1 + 1; x++) {
    const bot = (step === 1 && x < 20) || (step === 3 && x >= 20) ? Math.min(len, 48) : len;
    for (let y = 45; y <= bot; y++) {
      if ((x < x0 || x > x1) && !(flare && y >= flare)) continue;
      if (split && y >= 47 && (x === 19 || x === 20)) continue;
      g.set(x, y, hem && y === bot ? hem : k);
    }
  }
}
// The role's outfit, drawn over the plain garment (front view). Above the desk only rows 30..39 show, and the
// lanyard's card sits on x 18..21, y 35..39: what tells the role apart is on the collar, the shoulders and the chest.
function uniform(g, look, seat = 'u', step = 0) {
  const sk = (k, len, o) => skirt(g, seat, step, k, len, o);
  // an open collar or coat front: `inner` shows down to `depth`, with 2px lapels in `lapel`
  const open = (inner, lapel, depth) => {
    for (let y = 30; y <= 30 + depth; y++) { const h = Math.max(1, 4 - ((y - 30) >> 1)); g.rect(20 - h, y, 19 + h, y, inner); if (lapel) { g.rect(18 - h, y, 19 - h, y, lapel); g.rect(20 + h, y, 21 + h, y, lapel); } }
  };
  // the garment again, plain: for outfits that do not start from the tee
  const base = () => {
    g.rect(13, 30, 26, 30, 'c'); g.rect(12, 31, 27, 44, 'c');
    for (const [x, y] of [[14, 35], [15, 36], [15, 37], [25, 35], [24, 36], [24, 37], [16, 41], [17, 42], [23, 41], [22, 42]]) g.tone(x, y, 2);
    for (let y = 32; y <= 44; y++) g.tone(27, y, 2);
    for (let x = 13; x <= 20; x++) g.tone(x, 30, 0);
  };
  const neck = (deep) => { g.rect(17, 30, 22, 30, 'n'); g.rect(18, 31, 21, 31, 'n'); if (deep) g.rect(19, 32, 20, 32, 'n'); };
  const collar = (k) => { for (const [a, b, y] of [[14, 16, 29], [14, 16, 30], [15, 17, 31], [16, 18, 32]]) { g.rect(a, y, b, y, k); g.rect(39 - b, y, 39 - a, y, k); } };
  const dots = (k, pts) => { for (const [x, y] of pts) g.set(x, y, k); };
  const hline = (x0, x1, y, v = 2, only = 'c') => { for (let x = x0; x <= x1; x++) g.tone(x, y, v, only); };
  const vline = (x, y0, y1, v = 2, only = 'c') => { for (let y = y0; y <= y1; y++) g.tone(x, y, v, only); };
  switch (look.uni) {
    // ----- engineers: a work coverall with a collar, a zip, a chest patch and tools -----
    case 'engineer': case 'gameplay': case 'devops': {
      const dv = look.uni === 'devops';
      base(); neck();
      if (dv) { g.rect(14, 30, 15, 35, 'u'); g.rect(24, 30, 25, 35, 'u'); g.rect(12, 36, 27, 36, 'u'); g.rect(12, 37, 27, 37, 'l'); g.rect(12, 38, 27, 38, 'u'); } // a hi-vis harness with a reflective band
      else { hline(12, 17, 34); hline(22, 27, 34); } // the yoke seam
      collar(dv ? 'K' : 'd');
      g.rect(19, 32, 19, 44, 'l'); vline(20, 32, 44, 2); g.set(20, 33, 'l'); g.set(20, 34, 'l'); // the zip and its pull
      if (look.uni === 'engineer') {
        g.rect(23, 35, 26, 36, 'W'); g.set(24, 36, 'l'); g.set(25, 36, 'l'); // name tape
        hline(13, 16, 38, 3); g.rect(14, 35, 14, 37, 'o'); g.set(14, 34, 'e'); g.rect(16, 36, 16, 37, 'l'); g.set(16, 35, 'r'); // pocket: a pencil and a screwdriver
        g.rect(24, 40, 26, 41, 'l'); g.rect(25, 42, 25, 44, 'u'); // a hammer in the hip loop
      } else if (look.uni === 'gameplay') {
        g.rect(13, 35, 16, 36, 'W'); g.set(13, 37, 'W'); g.set(16, 37, 'W'); g.set(14, 35, 'K'); g.set(16, 36, 'r'); // controller patch
        g.rect(23, 35, 26, 35, 'd'); g.rect(23, 37, 26, 37, 'd'); // racing stripes
        g.rect(12, 42, 18, 42, 'd'); g.rect(21, 42, 27, 42, 'd');
      } else { g.rect(24, 41, 24, 44, 'l'); dots('l', [[23, 40], [25, 40], [23, 41], [25, 41]]); } // a wrench at the hip
      break;
    }
    // ----- researchers: a white lab coat, open over what they wear underneath -----
    case 'research': case 'qa': {
      const qa = look.uni === 'qa';
      base(); open(qa ? 'v' : 'u', qa ? 'u' : 'd', 7);
      if (qa) neck();
      else { g.rect(18, 30, 21, 30, 'n'); g.set(17, 30, 'w'); g.set(22, 30, 'w'); g.rect(18, 31, 21, 31, 'w'); g.rect(19, 31, 20, 36, 'K'); } // shirt collar and tie over a knitted vest
      vline(20, 38, 44, 2); g.set(19, 40, 'l'); g.set(19, 43, 'l');
      hline(13, 16, 41, 2); hline(23, 26, 41, 2);
      if (!qa) { g.rect(23, 37, 26, 37, 'd'); g.rect(24, 35, 24, 36, 'r'); g.rect(25, 35, 25, 36, 'x'); } // pens in the chest pocket
      if (!look.jacket) sk('c', 48, { split: true });
      if (qa) { // the bug badge on its own green strap
        g.limb(16, 31, 19, 36, 1, 'u'); g.limb(23, 31, 20, 36, 1, 'u');
        g.rect(18, 37, 21, 40, 'W'); g.rect(19, 38, 20, 39, 'r'); g.set(18, 38, 'e'); g.set(21, 38, 'e');
      }
      break;
    }
    case 'lore': // a long robe: cream undertunic, gold collar band, sash and hem
      base(); open('w', 'd', 8); g.rect(18, 30, 21, 30, 'n'); g.rect(19, 31, 20, 31, 'n');
      vline(14, 33, 39); vline(25, 33, 39);
      g.rect(12, 40, 27, 41, 'v');
      sk('c', 53, { hem: 'v', flare: 49 });
      g.rect(16, 42, 17, 47, 'v'); g.tone(17, 47, 2, 'v');
      if (seat === 'u') { vline(14, 46, 52); vline(25, 46, 52); vline(20, 47, 52, 2); }
      break;
    // ----- designers and artists -----
    case 'art': // a painter's smock: gathered yoke, a floppy bow, brushes in the pocket and paint all over
      base(); neck();
      hline(12, 27, 34); for (const x of [14, 17, 22, 25]) vline(x, 35, x % 2 ? 38 : 43);
      g.rect(15, 30, 18, 32, 'v'); g.rect(21, 30, 24, 32, 'v'); g.rect(19, 31, 20, 32, 'v'); g.tone(19, 31, 3); g.tone(20, 31, 3);
      g.rect(17, 33, 18, 34, 'v'); g.rect(21, 33, 22, 34, 'v');
      hline(23, 26, 37, 3); g.rect(24, 34, 24, 36, 'u'); g.set(24, 33, 'r'); g.rect(26, 35, 26, 36, 'u'); g.set(26, 34, 'x');
      dots('r', [[14, 36], [15, 36], [14, 37], [13, 41]]); dots('x', [[24, 39], [25, 39], [22, 42], [23, 42]]); dots('o', [[16, 40], [17, 40], [13, 38]]); dots('W', [[25, 42]]);
      if (!look.jacket) sk('c', 46);
      break;
    case 'ui': // a black turtleneck and a long striped scarf
      base();
      g.rect(16, 27, 23, 29, 'd'); hline(16, 23, 28, 0, 'd');
      g.rect(14, 30, 25, 31, 'v'); g.rect(16, 32, 23, 32, 'v'); g.rect(13, 32, 16, 40, 'v');
      for (const x of [18, 21, 24]) g.rect(x, 30, x, x === 24 ? 31 : 32, 'u');
      g.rect(13, 35, 16, 35, 'u'); g.rect(13, 38, 16, 38, 'u'); dots('v', [[13, 41], [15, 41]]);
      vline(17, 33, 40, 3);
      break;
    case 'design': // an open cardigan over a cream tee: ribbed bands, buttons and a dice pin (the elbow patches are on the arms)
      base(); open('u', 'd', 14); neck(); hline(18, 21, 32, 2, 'u');
      g.rect(12, 43, 16, 44, 'd'); g.rect(23, 43, 27, 44, 'd'); for (let x = 12; x <= 27; x += 2) g.tone(x, 44, 3, 'd');
      g.set(21, 40, 'o'); g.set(21, 42, 'o');
      g.rect(23, 34, 25, 36, 'W'); dots('e', [[23, 34], [24, 35], [25, 36]]);
      hline(13, 16, 39, 3);
      break;
    case 'animation': // a knitted sweater over a shirt collar, with a play mark and a chest band
      for (const [a, b, y] of [[14, 16, 30], [15, 17, 31]]) { g.rect(a, y, b, y, 'w'); g.rect(39 - b, y, 39 - a, y, 'w'); }
      g.rect(12, 38, 27, 39, 'u');
      for (const [x, y0, y1] of [[23, 33, 37], [24, 34, 36], [25, 35, 35]]) g.rect(x, y0, x, y1, 'W');
      break;
    case 'modeling': // a sculptor's canvas apron over the tee: neck straps, a waist tie, tools and clay
      g.rect(15, 30, 16, 33, 'u'); g.rect(23, 30, 24, 33, 'u'); g.rect(16, 33, 23, 37, 'u'); g.rect(13, 38, 26, 44, 'u');
      sk('u', 48, { x0: 13, x1: 26 });
      hline(13, 26, 38, 3, 'u'); hline(13, 17, 41, 3, 'u');
      g.rect(14, 39, 14, 40, 'K'); g.rect(14, 37, 14, 38, 'l'); g.rect(16, 39, 16, 40, 'r'); g.set(16, 38, 'l');
      dots('l', [[22, 34], [23, 34], [22, 35], [24, 41], [25, 41], [25, 42], [22, 46]]);
      break;
    case 'tech': // a wrap-front work smock: stand collar, piped closure and hem, snaps and a stylus in the pocket
      base(); g.rect(16, 29, 23, 30, 'd'); g.rect(18, 30, 21, 30, 'n'); g.rect(19, 31, 20, 31, 'n');
      g.limb(20, 31, 23, 34, 1, 'd'); g.rect(23, 35, 23, 44, 'd'); dots('W', [[25, 36], [25, 40]]);
      hline(13, 16, 38, 3); g.rect(15, 35, 15, 37, 'W'); g.set(15, 34, 'K');
      if (!look.jacket) sk('c', 46, { hem: 'd' });
      break;
    case 'level': // a plaid shirt, collar open, and the strap of the blueprint tube on the back
      base(); neck(true);
      for (const y of [34, 38, 42]) hline(12, 27, y, 2);
      for (const y of [36, 40]) hline(12, 27, y, 0);
      for (const x of [15, 24]) for (let y = 31; y <= 44; y++) g.tone(x, y, y % 4 === 2 ? 3 : 2, 'c');
      collar('d');
      vline(20, 33, 44, 3); dots('w', [[19, 34], [19, 41]]);
      g.rect(11, 26, 14, 29, 'v'); g.rect(11, 26, 14, 26, 'w');
      g.limb(14, 30, 25, 43, 2, 'u');
      break;
    case 'audio': // an equalizer across the hoodie
      [3, 5, 2, 4, 3].forEach((h, i) => { g.rect(13 + i, 39 - h, 13 + i, 38, i % 2 ? 'x' : 'R'); g.set(13 + i, 39 - h, 'W'); });
      [2, 4, 5, 3, 4].forEach((h, i) => { g.rect(22 + i, 39 - h, 22 + i, 38, i % 2 ? 'R' : 'x'); g.set(22 + i, 39 - h, 'W'); });
      break;
    case 'producer': // a waistcoat over the shirt: white collar, tie, gold buttons and a watch chain
      base();
      for (let y = 30; y <= 44; y++) { const h = y <= 31 ? 4 : y <= 33 ? 3 : y <= 35 ? 2 : y <= 38 ? 1 : 0, x0 = y <= 36 ? 13 : 12; g.rect(x0, y, 19 - h, y, 'u'); g.rect(20 + h, y, 39 - x0, y, 'u'); }
      collar('w');
      g.rect(18, 30, 21, 31, 't'); g.rect(19, 32, 20, 38, 't'); g.tone(21, 30, 2); g.tone(21, 31, 2); vline(20, 32, 38, 2, 't');
      vline(20, 39, 44, 3, 'u'); dots('o', [[19, 40], [19, 43], [22, 41], [23, 42], [24, 42], [25, 41]]);
      g.rect(23, 36, 25, 36, 'w');
      break;
  }
}
// The same outfit from behind and in profile: only what shows.
function uniformBack(g, look, seat = 'u', step = 0) {
  const sk = (k, len, o) => skirt(g, seat, step, k, len, o);
  const dots = (k, pts) => { for (const [x, y] of pts) g.set(x, y, k); };
  const hline = (x0, x1, y, v = 2, only = 'c') => { for (let x = x0; x <= x1; x++) g.tone(x, y, v, only); };
  const vline = (x, y0, y1, v = 2, only = 'c') => { for (let y = y0; y <= y1; y++) g.tone(x, y, v, only); };
  switch (look.uni) {
    case 'engineer': case 'gameplay': case 'devops':
      if (look.uni === 'devops') { g.rect(14, 30, 15, 35, 'u'); g.rect(24, 30, 25, 35, 'u'); g.rect(12, 36, 27, 36, 'u'); g.rect(12, 37, 27, 37, 'l'); g.rect(12, 38, 27, 38, 'u'); }
      else hline(12, 27, 34);
      g.rect(15, 29, 24, 30, look.uni === 'devops' ? 'K' : 'd');
      if (look.uni === 'engineer') { g.rect(16, 36, 23, 36, 'W'); g.rect(17, 38, 22, 38, 'W'); } // the team print
      if (look.uni === 'gameplay') { g.rect(16, 36, 23, 38, 'W'); dots('W', [[16, 39], [17, 39], [22, 39], [23, 39]]); dots('K', [[18, 36], [17, 37], [18, 37], [19, 37], [18, 38]]); g.set(22, 36, 'r'); g.set(21, 37, 'x'); }
      break;
    case 'research': case 'qa':
      g.rect(15, 29, 24, 30, look.uni === 'qa' ? 'u' : 'd'); g.rect(16, 40, 23, 40, 'd'); g.set(16, 40, 'l'); g.set(23, 40, 'l');
      if (!look.jacket) sk('c', 48, { split: true });
      break;
    case 'lore':
      g.rect(15, 30, 24, 34, 'd'); g.rect(16, 30, 23, 33, 'c'); for (let x = 16; x <= 23; x++) for (let y = 31; y <= 33; y++) g.tone(x, y, 2);
      g.rect(12, 40, 27, 41, 'v'); sk('c', 53, { hem: 'v', flare: 49 });
      if (seat === 'u') { vline(14, 46, 52); vline(25, 46, 52); vline(20, 47, 52, 2); }
      break;
    case 'art':
      g.rect(16, 30, 23, 31, 'v'); hline(12, 27, 34); for (const x of [14, 17, 22, 25]) vline(x, 35, x % 2 ? 38 : 43);
      dots('x', [[15, 40], [16, 40]]); dots('o', [[23, 37]]);
      if (!look.jacket) sk('c', 46);
      break;
    case 'ui':
      g.rect(16, 27, 23, 29, 'd'); g.rect(14, 30, 25, 31, 'v'); g.rect(13, 32, 16, 38, 'v');
      for (const x of [18, 21, 24]) g.rect(x, 30, x, 31, 'u');
      g.rect(13, 34, 16, 34, 'u'); g.rect(13, 37, 16, 37, 'u'); dots('v', [[13, 39], [15, 39]]);
      break;
    case 'design': g.rect(16, 29, 23, 30, 'd'); g.rect(12, 43, 27, 44, 'd'); for (let x = 12; x <= 27; x += 2) g.tone(x, 44, 3, 'd'); break;
    case 'animation': g.rect(16, 28, 23, 30, 'd'); g.rect(12, 43, 27, 44, 'd'); for (let x = 12; x <= 27; x += 2) g.tone(x, 44, 3, 'd'); g.rect(12, 38, 27, 39, 'u'); break;
    case 'modeling':
      g.limb(14, 30, 23, 37, 2, 'u'); g.limb(24, 30, 15, 37, 2, 'u'); g.rect(12, 38, 27, 39, 'u');
      g.rect(18, 39, 21, 40, 'u'); g.rect(17, 41, 18, 43, 'u'); g.rect(21, 41, 22, 43, 'u');
      break;
    case 'tech': g.rect(16, 29, 23, 30, 'd'); g.rect(12, 34, 27, 34, 'd'); if (!look.jacket) sk('c', 46, { hem: 'd' }); break;
    case 'level':
      for (const y of [34, 38, 42]) hline(12, 27, y, 2);
      for (const y of [36, 40]) hline(12, 27, y, 0);
      for (const x of [15, 24]) for (let y = 31; y <= 44; y++) g.tone(x, y, y % 4 === 2 ? 3 : 2, 'c');
      g.rect(15, 29, 24, 30, 'd');
      g.limb(24, 30, 13, 43, 2, 'u');
      g.limb(23, 27, 12, 40, 4, 'v'); g.rect(24, 27, 26, 28, 'w'); g.rect(12, 42, 14, 43, 'w'); // the blueprint tube
      break;
    case 'producer':
      for (let y = 30; y <= 44; y++) { const x0 = y <= 36 ? 13 : 12; g.rect(x0, y, 39 - x0, y, 'u'); }
      g.rect(15, 29, 24, 30, 'w'); g.rect(16, 40, 23, 40, 'l'); vline(19, 33, 39, 3, 'u');
      break;
  }
}
function uniformSide(g, look) {
  const dots = (k, pts) => { for (const [x, y] of pts) g.set(x, y, k); };
  switch (look.uni) {
    case 'engineer': case 'gameplay': case 'devops': {
      const dv = look.uni === 'devops';
      if (dv) { g.rect(20, 30, 21, 35, 'u'); g.rect(14, 36, 24, 36, 'u'); g.rect(14, 37, 24, 37, 'l'); g.rect(14, 38, 24, 38, 'u'); }
      g.rect(20, 29, 23, 30, dv ? 'K' : 'd'); g.rect(22, 31, 23, 31, dv ? 'K' : 'd'); g.rect(24, 32, 24, 44, 'l');
      if (look.uni === 'engineer') g.rect(22, 35, 23, 36, 'W');
      if (look.uni === 'gameplay') { g.rect(22, 35, 23, 35, 'd'); g.rect(22, 37, 23, 37, 'd'); g.rect(14, 42, 23, 42, 'd'); }
      break;
    }
    case 'research': case 'qa': {
      const qa = look.uni === 'qa';
      g.rect(23, 30, 24, 36, qa ? 'v' : 'u'); g.rect(21, 30, 22, 37, qa ? 'u' : 'd');
      if (!qa) { g.rect(24, 31, 24, 36, 'K'); g.set(24, 30, 'w'); }
      else { g.rect(23, 37, 24, 40, 'W'); g.set(24, 38, 'r'); g.set(24, 39, 'r'); }
      if (!look.jacket) g.rect(14, 45, 24, 48, 'c');
      break;
    }
    case 'lore':
      g.rect(14, 40, 24, 41, 'v'); g.rect(22, 30, 23, 36, 'd'); g.rect(24, 31, 24, 36, 'w');
      g.rect(13, 45, 25, 52, 'c'); g.rect(12, 49, 26, 52, 'c'); g.rect(12, 53, 26, 53, 'v');
      for (let y = 46; y <= 52; y++) { g.tone(16, y, 2, 'c'); g.tone(22, y, 2, 'c'); }
      break;
    case 'art':
      g.rect(21, 30, 24, 32, 'v'); g.rect(22, 33, 23, 34, 'v');
      for (let x = 14; x <= 24; x++) g.tone(x, 34, 2, 'c');
      dots('r', [[22, 37], [23, 37]]); dots('x', [[23, 41], [22, 42]]); dots('o', [[15, 40]]);
      if (!look.jacket) g.rect(14, 45, 24, 46, 'c');
      break;
    case 'ui':
      g.rect(16, 27, 23, 29, 'd'); g.rect(15, 30, 24, 31, 'v'); g.rect(22, 32, 24, 40, 'v'); g.rect(12, 31, 14, 38, 'v');
      g.rect(22, 35, 24, 35, 'u'); g.rect(22, 38, 24, 38, 'u'); dots('v', [[22, 41], [24, 41], [12, 39], [14, 39]]);
      g.rect(12, 34, 14, 34, 'u'); g.rect(12, 37, 14, 37, 'u'); g.rect(18, 30, 18, 31, 'u'); g.rect(21, 30, 21, 31, 'u');
      break;
    case 'design': g.rect(23, 30, 24, 44, 'u'); g.rect(21, 30, 22, 44, 'd'); g.rect(22, 30, 24, 30, 'n'); g.rect(14, 43, 20, 44, 'd'); break;
    case 'animation': g.rect(14, 38, 24, 39, 'u'); g.rect(21, 30, 23, 31, 'w'); break;
    case 'modeling': g.rect(20, 34, 24, 44, 'u'); g.rect(20, 30, 21, 33, 'u'); g.rect(14, 38, 24, 39, 'u'); g.rect(19, 45, 24, 48, 'u'); dots('l', [[22, 36], [23, 36], [23, 42]]); break;
    case 'tech': g.rect(17, 29, 23, 30, 'd'); g.rect(22, 32, 22, 44, 'd'); dots('W', [[24, 36], [24, 40]]); if (!look.jacket) { g.rect(14, 45, 24, 45, 'c'); g.rect(14, 46, 24, 46, 'd'); } break;
    case 'level':
      for (const y of [34, 38, 42]) for (let x = 14; x <= 24; x++) g.tone(x, y, 2, 'c');
      for (const y of [36, 40]) for (let x = 14; x <= 24; x++) g.tone(x, y, 0, 'c');
      g.rect(20, 29, 23, 30, 'd'); g.rect(22, 31, 23, 31, 'd');
      g.limb(22, 30, 15, 43, 2, 'u');
      g.limb(12, 27, 9, 40, 3, 'v'); g.rect(12, 27, 14, 27, 'w'); g.rect(9, 42, 11, 42, 'w'); // the blueprint tube
      break;
    case 'audio': [3, 5, 2].forEach((h, i) => { g.rect(22 + i, 39 - h, 22 + i, 38, i % 2 ? 'x' : 'R'); g.set(22 + i, 39 - h, 'W'); }); break;
    case 'producer':
      g.rect(14, 31, 22, 44, 'u'); g.rect(23, 39, 24, 44, 'u'); g.rect(24, 31, 24, 38, 't'); g.rect(21, 29, 23, 30, 'w'); g.set(24, 41, 'o'); g.set(24, 43, 'o');
      break;
  }
}

const SHOULDER = [8, 31];
// An arm from the shoulder through an elbow to a wrist; points are in left-arm coordinates (the
// right arm mirrors them). hand: 'fist' (default), 'open', or 'none'.
function arm(g, look, side, elbow, wrist, { front = false, hand = 'fist', allFront = false } = {}) {
  const mx = (x, w = 4) => (side === 'L' ? x : SW - x - w);
  const fore = look.long ? 'C' : 's';
  g.limb(mx(SHOULDER[0]), SHOULDER[1], mx(elbow[0]), elbow[1], 4, 'C', allFront);
  g.limb(mx(elbow[0]), elbow[1], mx(wrist[0]), wrist[1], 4, fore, front || allFront);
  if (look.long) {
    const n = Math.max(Math.abs(wrist[0] - elbow[0]), Math.abs(wrist[1] - elbow[1]), 1), t = Math.max(0, 1 - 2 / n);
    const cx = Math.round(elbow[0] + (wrist[0] - elbow[0]) * t), cy = Math.round(elbow[1] + (wrist[1] - elbow[1]) * t);
    if (!look.robot) g.rect(mx(cx), cy, mx(cx) + 3, cy + 3, look.kind === 'suit' || (look.jacket && look.band === 'expert') ? 'w' : 'd', front || allFront);
    else g.rect(mx(cx), cy + 2, mx(cx) + 3, cy + 3, 'n', front || allFront);
  }
  if (look.uni === 'design' && !look.jacket) { const ex = mx(elbow[0], 3), ey = elbow[1]; g.rect(ex, ey, ex + 2, ey + 2, 'v', front || allFront); } // the cardigan's elbow patches
  if (hand === 'none') return;
  const f = front || allFront;
  if (hand === 'open') {
    const hx = mx(wrist[0] - 1, 6), hy = wrist[1] - 5;
    g.rect(hx, hy + 1, hx + 5, hy + 6, 's', f); g.rect(hx + 1, hy, hx + 4, hy, 's', f);
    g.tone(hx + 1, hy + 1, 2); g.tone(hx + 3, hy + 1, 2); g.tone(hx + 1, hy + 2, 2); g.tone(hx + 3, hy + 2, 2);
    g.tone(hx + 1, hy + 4, 0); g.tone(hx + 2, hy + 4, 0);
  } else {
    const hx = mx(wrist[0]), hy = wrist[1];
    g.rect(hx, hy, hx + 3, hy + 3, 's', f);
    g.tone(hx + 1, hy, 0); g.tone(hx + 1, hy + 2, 2); g.tone(hx + 2, hy + 2, 2);
  }
}

function mug(g, x, y, front = false) {
  g.rect(x, y, x + 5, y + 5, 'M', front); g.rect(x + 1, y, x + 4, y, 'K', front);
  g.rect(x + 6, y + 2, x + 6, y + 3, 'M', front);
  g.tone(x + 1, y + 2, 0); g.tone(x + 1, y + 3, 0);
}

// ---------- poses ----------
// view: f = front, b = back. seat: s = at a desk (front layer + covered legs), c = couch/chair
// with legs showing, u = standing.
const POSES = {
  type: 'fs', raise: 'fs', hold: 'fs', think: 'fs', sleep: 'fs', phone: 'fs', cheer: 'fs', rest: 'fs', sip: 'fs', read: 'fs', slump: 'fs', chat: 'fs', idle: 'fs',
  couch: 'fc', couchSip: 'fc', couchPhone: 'fc', couchRead: 'fc', couchSleep: 'fc', couchChat: 'fc',
  stand: 'fu', standMug: 'fu', standSip: 'fu', standChat: 'fu', paddle: 'fu', paddleL: 'fu', wave: 'fu',
  back: 'bu', arcade: 'bu', backSit: 'bs',
  // walk cycles, four frames each: toward the viewer, away, and in profile (facing right; mirror it for left)
  walkF: 'fu', walkB: 'bu', walkS: 'pu',
};

const cache = new Map();
const lookKey = (l) => l.key || `${l.id}|${l.boss}|${l.style}|${l.kind}|${l.extra}|${l.pal.h[1]}|${l.pal.c[1]}|${l.pal.s[1]}|${l.pal.a[1]}|${l.uni}|${l.eyes}|${l.mark}|${l.vet}`;
// -> {body, front} canvases (front only for desk poses)
export function sprite(look, pose = 'idle', frame = 0, expr = 'normal') {
  const key = `${lookKey(look)}|${pose}|${frame}|${expr}`;
  let c = cache.get(key);
  if (c) return c;
  const g = new Grid();
  const v = POSES[pose] || 'fs';
  if (v[0] === 'b') buildBack(g, look, pose, frame, v[1]);
  else if (v[0] === 'p') buildSide(g, look, frame);
  else buildFront(g, look, pose, frame, expr, v[1]);
  shape(g, look, pose, v);
  c = { body: render(g, look, false), front: v === 'fs' ? render(g, look, true) : null };
  if (cache.size > 4000) cache.clear();
  cache.set(key, c);
  return c;
}

// Body shape after the drawing: juniors lose rows (same head, shorter body, feet where they were); a slim or
// broad build moves the sides of the body by a pixel.
function shape(g, look, pose, v) {
  const dy = pose === 'sleep' ? 10 : pose === 'slump' ? 2 : pose === 'couchSleep' ? 1 : 0;
  if (dy >= 10) return;
  const y0 = 30 + dy, y1 = SH - 1;
  if (look.kid) {
    // a narrower body too: two columns off each side (one in profile)
    if (v[0] === 'p') { g.slide(y0, 46, 0, 14, 1); g.clearCol(y0, 46, 0); }
    else for (let i = 0; i < 2; i++) { g.slide(y0, y1, 0, 11 + i, 1); g.clearCol(y0, y1, 0); g.slide(y0, y1, 28 - i, 39, -1); g.clearCol(y0, y1, 39); }
    g.dropRows((v === 'fs' ? [28, 29, 31, 32, 33] : [28, 29, 31, 32, 33, 41, 43, 47, 49, 51]).map((r) => r + (r < 34 ? dy : 0)));
    return;
  }
  if (v[0] === 'p') {
    if (look.build === 2) { g.slide(y0, y1, 1, 14, -1); g.slide(y0, 46, 24, 38, 1); }
    else if (look.build === 0) { g.slide(y0, 46, 0, 14, 1); g.clearCol(y0, 46, 0); }
  } else if (look.build === 2) { g.slide(y0, y1, 1, 12, -1); g.slide(y0, y1, 27, 38, 1); }
  else if (look.build === 0) { g.slide(y0, y1, 0, 11, 1); g.clearCol(y0, y1, 0); g.slide(y0, y1, 28, 39, -1); g.clearCol(y0, y1, 39); }
}
// What sits on top of everything: VIP epaulettes, a robot's shoulder pads.
function overlays(g, look, view, pose) {
  if (pose === 'sleep') return;
  const ok = new Set(['C', 'c', 'Z', 's', 'd', null]);
  const put = (x0, x1, y0, y1, k) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (ok.has(g.get(x, y))) g.set(x, y, k); };
  if (view === 'p') {
    if (look.robot) { put(15, 22, 30, 33, 'u'); g.tone(16, 30, 0, 'u'); }
    if ((look.vip && !look.kid && !look.robot) || look.me) { put(16, 21, 30, 31, 'o'); for (let x = 16; x <= 21; x++) g.tone(x, 31, 2, 'o'); }
    return;
  }
  for (const x0 of [7, 27]) {
    if (look.robot) { put(x0, x0 + 5, 30, 33, 'u'); g.tone(x0 + 1, 30, 0, 'u'); }
    if ((look.vip && !look.kid && !look.robot) || look.me) { put(x0 + 1, x0 + 4, 30, 31, 'o'); for (let x = x0 + 1; x <= x0 + 4; x++) g.tone(x, 31, 2, 'o'); g.tone(x0 + 1, 30, 0, 'o'); }
  }
}
const F = { front: true };
function buildFront(g, look, pose, f, expr, seat) {
  const sleeping = pose === 'sleep' || pose === 'couchSleep';
  const dy = pose === 'sleep' ? 10 : pose === 'slump' ? 2 : pose === 'couchSleep' ? 1 : 0;
  const A = (side, elbow, wrist, o) => arm(g, look, side, elbow, wrist, o);
  const desk = seat === 's';
  const restArm = (side, lift = 0) => A(side, [8, 36], [13, 38 - lift], F);
  const hangArm = (side) => A(side, [8, 37], [8, 42]);
  const idleArm = (side) => (desk ? restArm(side) : seat === 'c' ? A(side, [8, 38], [13, 42]) : hangArm(side));
  if (!look.kid && !look.robot) hairBack(g, look, dy);
  legs(g, seat, pose === 'walkF' ? f : 0);
  torso(g, look, seat, pose === 'walkF' ? f : 0);
  // arms that go behind the head come first
  if (pose === 'rest') { A('L', [3, 27], [8, 18], { hand: 'none' }); A('R', [3, 27], [8, 18], { hand: 'none' }); }
  head(g, look, dy);
  face(g, look, sleeping ? 'closed' : expr, dy);
  switch (pose) {
    case 'type': restArm('L', f === 1 ? 1 : 0); restArm('R', f === 2 ? 1 : 0); break;
    case 'idle': case 'slump': restArm('L'); restArm('R'); break;
    case 'raise': case 'wave': {
      idleArm('L');
      const w = f === 1 ? 1 : 0;
      A('R', [4, 27], [3 - w, 18], { hand: 'open' });
      break;
    }
    case 'hold': {
      g.rect(12, 29, 27, 41, 'w', true);
      for (const [y, a, b] of [[31, 14, 24], [33, 14, 21], [35, 14, 23], [37, 14, 19]]) g.rect(a, y, b, y, 'l', true);
      g.rect(21, 36, 24, 39, 'o', true); g.set(22, 37, 'w', true);
      A('L', [8, 36], [9, 34], { allFront: false, front: true }); A('R', [8, 36], [9, 34], { front: true });
      break;
    }
    case 'read': case 'couchRead': {
      const y0 = desk ? 30 : 34;
      g.rect(10, y0, 29, y0 + 9, 'a', desk); g.rect(11, y0, 19, y0 + 8, 'w', desk); g.rect(20, y0, 28, y0 + 8, 'w', desk);
      for (let y = y0; y <= y0 + 8; y++) { g.tone(19, y, 2); g.tone(20, y, 3); }
      for (const y of [y0 + 2, y0 + 4, y0 + 6]) { g.rect(12, y, 17, y, 'l', desk); g.rect(22, y, 27, y, 'l', desk); }
      A('L', [8, 37], [7, y0 + 4], { front: desk }); A('R', [8, 37], [7, y0 + 4], { front: desk });
      break;
    }
    case 'think': {
      restArm('L');
      A('R', [8, 37], [13, 28]);
      break;
    }
    case 'sleep': {
      g.rect(5, 36, 34, 41, 'C', true); g.rect(6, 35, 33, 35, 'C', true);
      for (let x = 6; x <= 33; x++) g.tone(x, 35, 0);
      g.rect(13, 38, 16, 41, 's', true); g.rect(23, 38, 26, 41, 's', true);
      g.tone(19, 38, 3); g.tone(20, 38, 3); g.tone(19, 39, 3); g.tone(20, 39, 3);
      break;
    }
    case 'phone': case 'couchPhone': {
      const y0 = desk ? 0 : 4;
      g.rect(17, 30 + y0, 22, 38 + y0, 'P'); g.rect(18, 31 + y0, 21, 36 + y0, 'x');
      g.set(18, 32 + y0, 'W'); g.rect(18, 34 + y0, 20, 34 + y0, f === 1 ? 'W' : 'l');
      A('L', [8, 38 + y0], [13, 34 + y0]); A('R', [8, 38 + y0], [13, 34 + y0]);
      break;
    }
    case 'cheer': {
      const d = f === 1 ? 1 : 0;
      A('L', [4, 27], [3, 17 + d], { hand: 'open' }); A('R', [4, 27], [3, 17 + d], { hand: 'open' });
      break;
    }
    case 'rest': break;
    case 'sip': case 'couchSip': case 'standSip': {
      idleArm('L');
      if (f === 1) { mug(g, 22, 21); A('R', [7, 37], [9, 25]); }
      else { mug(g, 21, 31); A('R', [8, 37], [10, 33]); }
      break;
    }
    case 'chat': case 'couchChat': case 'standChat': {
      idleArm('L');
      A('R', [6, 36], [3, 29 - (f === 1 ? 2 : 0)], { hand: 'open' });
      break;
    }
    case 'couch': case 'couchSleep': A('L', [8, 38], [13, 42]); A('R', [8, 38], [13, 42]); break;
    case 'stand': hangArm('L'); hangArm('R'); break;
    case 'walkF': {
      // the arm opposite the lifted foot swings forward
      if (f === 3) A('L', [6, 35], [5, 38]); else if (f === 1) A('L', [9, 37], [10, 42]); else hangArm('L');
      if (f === 1) A('R', [6, 35], [5, 38]); else if (f === 3) A('R', [9, 37], [10, 42]); else hangArm('R');
      break;
    }
    case 'standMug': {
      hangArm('L');
      A('R', [8, 37], [6, 37]);
      mug(g, 31, 33);
      g.rect(30, 36, 32, 38, 's');
      break;
    }
    case 'paddle': case 'paddleL': {
      const sw = f === 1 ? -3 : 0;
      hangArm('L');
      g.ell(34.5, 25 + sw, 3.6, 4.4, 'r'); g.rect(34, 30 + sw, 35, 33 + sw, 'K');
      A('R', [7, 36], [4, 33 + sw]);
      break;
    }
    default: idleArm('L'); idleArm('R');
  }
  overlays(g, look, 'f', pose);
}

function buildBack(g, look, pose, f, seat) {
  const d = HAIRDEF[look.style] || HAIRDEF.short;
  const hat = look.style === 'beanie' || look.style === 'cap';
  legs(g, seat === 's' ? 'c' : seat, pose === 'walkB' ? f : 0);
  g.rect(17, 28, 22, 29, 'n');
  g.rect(13, 30, 26, 30, 'c'); g.rect(12, 31, 27, 44, 'c');
  for (let y = 32; y <= 44; y++) g.tone(27, y, 2);
  for (let y = 33; y <= 42; y++) g.tone(19, y, 2);
  if (look.kind === 'hoodie') { g.rect(14, 29, 25, 34, 'd'); g.rect(15, 35, 24, 35, 'd'); }
  if (look.kind === 'stripes') for (const y of [33, 34, 37, 38, 41, 42]) g.rect(12, y, 27, y, 'd');
  if (look.uni) uniformBack(g, look, seat === 's' ? 'c' : seat, pose === 'walkB' ? f : 0);
  if (look.jacket) blazerBack(g, look);
  if (look.model && !look.robot) g.rect(16, 30, 23, 30, 'L'); // the lanyard, behind the neck
  if (look.robot) { g.rect(12, 31, 27, 32, 'u'); g.rect(16, 34, 23, 40, 'n'); g.set(18, 36, 'L'); g.set(21, 36, 'L'); g.rect(18, 38, 21, 38, 'd'); g.rect(12, 42, 27, 42, 'd'); }
  if (look.kid && !look.robot) { g.limb(21, 42, 25, 40, 2, 'c'); g.limb(25, 40, 26, 36, 2, 'c'); g.tone(26, 36, 0, 'c'); g.tone(27, 36, 0, 'c'); } // the tail
  headB: {
  if (look.robot) { robotHead(g, look, 0, 'b'); break headB; }
  if (LONGS.has(look.style)) g.rect(8, 20, 31, 38, 'h');
  if (look.style === 'afro') { g.ell(6.5, 19, 3.6, 7, 'h'); g.ell(32.5, 19, 3.6, 7, 'h'); }
  if (look.style === 'bob') g.rect(8, 20, 31, 29, 'h');
  // the back of the head: all hair (hats keep their crown)
  const low = look.style === 'bald' ? 0 : look.style === 'buzz' || look.style === 'mohawk' ? 21 : hat ? 23 : 27;
  for (let y = 8; y <= 27; y++) { const [a, b] = faceSpan(y); g.rect(a, y, b, y, y > low ? 's' : 'h'); }
  g.rect(8, 17, 8, 21, 's'); g.rect(31, 17, 31, 21, 's');
  for (let x = 3; x <= 36; x++) {
    const yt = domeTop(x, d.top, d.wid);
    if (yt > 14) continue;
    const out = x < 9 ? 8 - x : x > 30 ? x - 31 : -1;
    const yb = out < 0 ? (hat ? 11 : 16) : Math.max(d.side, 14) - out * out;
    for (let y = yt; y <= yb; y++) g.set(x, y, d.k || 'h');
  }
  if (look.style === 'beanie') { g.rect(8, 10, 31, 13, 'A'); g.ell(19.5, 2.5, 3.2, 2.6, 'w'); }
  if (look.style === 'cap') { g.rect(8, 10, 31, 11, 'q'); g.rect(16, 12, 23, 13, 's'); g.rect(17, 12, 22, 12, 'q'); }
  if (look.style === 'bun') g.ell(19.5, 4, 4.6, 3.2, 'h');
  if (look.style === 'spiky') for (const cx of [9, 14, 19, 24, 29]) { const base = domeTop(cx, d.top, d.wid); for (let j = 0; j < 4; j++) g.rect(cx - j + 1, base - 4 + j, cx + j + 1, base - 4 + j, 'h'); }
  if (look.style === 'pony') { g.rect(17, 9, 22, 11, 'a'); g.rect(17, 12, 22, 30, 'h'); g.rect(18, 31, 21, 33, 'h'); for (let y = 13; y <= 32; y++) { g.tone(22, y, 3); g.tone(18, y, 0); } }
  if (look.style === 'curly' || look.style === 'afro') for (let y = 0; y <= 27; y++) for (let x = 3; x <= 36; x++) if (g.get(x, y) === 'h' && (x * 7 + y * 5) % 11 === 0) g.tone(x, y, 2);
  if (look.style === 'mohawk') { for (const [x, y0] of MOHAWK) g.rect(x, y0, x, 22, 'h'); for (let y = 2; y <= 20; y++) { g.tone(18, y, 0, 'h'); g.tone(22, y, 2, 'h'); } }
  if (look.style === 'twin') { g.ell(5.5, 7, 3.4, 3.8, 'h'); g.ell(33.5, 7, 3.4, 3.8, 'h'); g.rect(8, 8, 9, 10, 'a'); g.rect(30, 8, 31, 10, 'a'); }
  if (!hat && look.style !== 'buzz') for (const x of [14, 25]) for (let y = 13; y <= low - 3; y++) g.tone(x, y, 2, 'h');
  if (look.phones) {
    for (let x = 6; x <= 33; x++) { const yt = domeTop(x, d.top, d.wid); if (yt < 14) { g.set(x, yt, 'K'); g.set(x, yt + 1, 'K'); } }
    for (const x0 of [4, 31]) { g.rect(x0, 13, x0 + 4, 22, 'a'); g.rect(x0 + 1, 15, x0 + 3, 20, 'A'); }
  }
  hatOn(g, look, 'b');
  if (look.kid) hood(g, look, 0, 'b');
  if (look.me) crown(g, look);
  }
  const A = (side, elbow, wrist, o) => arm(g, look, side, elbow, wrist, o);
  if (pose === 'arcade') { A('L', [8, 37], [10, 38 - (f === 1 ? 1 : 0)], { hand: 'none' }); A('R', [8, 37], [10, 38], { hand: 'none' }); }
  else if (pose === 'walkB') {
    if (f === 3) A('L', [6, 35], [5, 38]); else if (f === 1) A('L', [9, 37], [10, 42]); else A('L', [8, 37], [8, 42]);
    if (f === 1) A('R', [6, 35], [5, 38]); else if (f === 3) A('R', [9, 37], [10, 42]); else A('R', [8, 37], [8, 42]);
  }
  else { A('L', [8, 37], [8, 42]); A('R', [8, 37], [8, 42]); }
  overlays(g, look, 'b', pose);
}

// In profile, facing right. Frames: 0 near leg forward, 1 passing, 2 near leg back, 3 passing.
function buildSide(g, look, f) {
  const d = HAIRDEF[look.style] || HAIRDEF.short;
  const hat = look.style === 'beanie' || look.style === 'cap';
  const k = d.k || 'h';
  const back = Math.min(27, d.side + 8); // how far down the hair reaches at the back of the head
  // hair that hangs behind the body
  const bare = look.kid || look.robot; // no hair hangs out of a hood or a helmet
  if (look.kid && !look.robot) { g.limb(10, 44, 7, 41, 2, 'c'); g.limb(7, 41, 6, 37, 2, 'c'); g.tone(6, 37, 0, 'c'); } // the tail
  if (!bare && LONGS.has(look.style)) { g.rect(6, 16, 14, 39, 'h'); g.rect(7, 40, 13, 41, 'h'); for (let y = 28; y <= 40; y++) { g.tone(7, y, 0); g.tone(13, y, 2); g.tone(14, y, 3); } }
  if (!bare && look.style === 'bob') g.rect(7, 20, 15, 29, 'h');
  if (!bare && (look.style === 'curly' || look.style === 'afro')) g.ell(8, 21, 3.6, 6, 'h');
  if (!bare && look.style === 'pony') { g.ell(5.5, 11, 2.8, 3, 'h'); g.rect(3, 12, 7, 25, 'h'); g.rect(4, 26, 7, 28, 'h'); g.rect(5, 29, 6, 31, 'h'); g.rect(7, 9, 8, 12, 'a'); for (let y = 13; y <= 28; y++) { g.tone(3, y, 0); g.tone(7, y, 3); } }
  // the far arm and leg, in shade
  const leg = (dx, lift) => {
    g.limb(17, 45, 17 + dx, 49 - lift, 5, 'p');
    g.rect(16 + dx, 54 - lift, 23 + dx, 56 - lift, 'k');
    for (let i = 0; i < 8; i++) g.tone(16 + dx + i, 56 - lift, 3);
    g.tone(21 + dx, 54 - lift, 0); g.tone(22 + dx, 54 - lift, 0);
  };
  const armS = (sw) => {
    const ex = 17 + (sw >> 1), wx = 17 + sw;
    g.limb(17, 31, ex, 35, 4, 'C'); g.limb(ex, 35, wx, 38, 4, look.long ? 'C' : 's');
    if (look.uni === 'design' && !look.jacket) g.rect(ex, 35, ex + 1, 37, 'v');
    if (look.long) g.rect(wx, 40, wx + 3, 41, look.robot ? 'n' : look.kind === 'suit' || (look.jacket && look.band === 'expert') ? 'w' : 'd');
    g.rect(wx, 42, wx + 3, 44, 's'); g.tone(wx + 1, 42, 0);
  };
  const sw = [-4, 0, 4, 0][f];
  armS(-sw);
  leg([-4, 1, 4, 0][f], f === 1 ? 3 : f === 0 ? 1 : 0);
  for (let i = 0; i < SW * SH; i++) if (g.m[i] && g.m[i] !== 'h' && g.m[i] !== 'a') g.t[i] = g.m[i] === 'k' ? 3 : 2;
  // the body
  g.rect(15, 45, 24, 46, 'p'); g.rect(14, 45, 24, 45, 'K');
  leg([4, 0, -4, 1][f], f === 3 ? 3 : f === 2 ? 1 : 0);
  g.rect(17, 28, 22, 29, 'n');
  g.rect(15, 30, 23, 30, 'c'); g.rect(14, 31, 24, 44, 'c');
  for (let y = 32; y <= 44; y++) g.tone(14, y, 2);
  for (let x = 15; x <= 21; x++) g.tone(x, 30, 0);
  for (const [x, y] of [[22, 36], [23, 37], [22, 41], [21, 42]]) g.tone(x, y, 2);
  switch (look.kind) {
    case 'hoodie': g.rect(11, 28, 16, 34, 'd'); g.rect(12, 35, 15, 35, 'd'); g.rect(20, 40, 24, 43, 'd'); break;
    case 'stripes': for (const y of [33, 34, 37, 38, 41, 42]) g.rect(14, y, 24, y, 'd'); break;
    case 'sweater': g.rect(16, 28, 23, 30, 'd'); g.rect(14, 43, 24, 44, 'd'); for (let x = 14; x <= 24; x += 2) g.tone(x, 44, 3); break;
    case 'polo': g.rect(19, 29, 23, 30, 'w'); g.rect(21, 31, 23, 31, 'w'); break;
    case 'suit': g.rect(23, 30, 24, 37, 'w'); g.rect(24, 31, 24, 37, 't'); g.rect(21, 30, 22, 38, 'd'); break;
    case 'bot': g.rect(14, 31, 24, 32, 'u'); g.rect(21, 34, 24, 39, 'n'); g.set(23, 36, 'L'); g.rect(14, 42, 24, 42, 'd'); break;
    default: g.rect(21, 30, 23, 30, 'n'); g.rect(22, 31, 23, 31, 'd');
  }
  if (look.uni) uniformSide(g, look);
  if (look.jacket) blazerSide(g, look);
  if (look.model && !look.robot) {
    if (look.boss) { g.rect(22, 34, 23, 37, 'N'); g.set(22, 35, 'E'); }
    else if (look.jacket && look.band === 'expert') { g.rect(19, 34, 20, 37, 'N'); g.set(19, 35, 'E'); }
    else { g.limb(21, 30, 23, 34, 1, 'L'); g.rect(22, 35, 24, 39, 'N'); g.set(23, 36, 'E'); g.set(23, 37, 'E'); g.set(24, 36, 'E'); }
  }
  armS(sw);
  for (let y = 32; y <= 37; y++) { g.tone(16, y, 2, 'c'); g.tone(21 + (sw > 0 ? 1 : 0), y, 2, 'c'); }
  // the head
  if (look.robot) { robotHead(g, look, 0, 'p'); overlays(g, look, 'p'); return; }
  for (let y = 8; y <= 27; y++) { const [a, b] = faceSpan(y); g.rect(a, y, b, y, 's'); }
  g.rect(31, 20, 31, 21, 's'); g.tone(31, 21, 2);
  for (let x = 14; x <= 27; x++) g.tone(x, 27, 2);
  const depth = (x) => parseInt(d.fr[x - 9], 36);
  const cover = (x) => (hat ? 4 : x <= 17 ? back - 7 : x <= 21 ? Math.min(back - 7, Math.max(depth(x), [13, 11, 9, 8][x - 18])) : Math.min(depth(x), x >= 27 ? 7 : 9));
  for (let x = 3; x <= 36; x++) {
    const yt = domeTop(x, d.top, d.wid);
    if (yt > 14) continue;
    const out = x < 9 ? 8 - x : x > 30 ? x - 31 : -1;
    const yb = out < 0 ? 7 + cover(x) : x < 9 ? (hat ? 13 : back - 2) - out * out : Math.min(12, d.side - out * out);
    for (let y = yt; y <= yb; y++) g.set(x, y, k);
  }
  if (hat) { g.rect(9, 14, 16, Math.min(22, back), 'h'); g.rect(8, 14, 8, 18, 'h'); for (let y = 14; y <= 22; y++) g.tone(16, y, 2, 'h'); }
  else {
    for (let x = 11; x <= 23; x++) { const yt = domeTop(x, d.top, d.wid); g.tone(x, yt + 2, 0, 'h'); if (x >= 13 && x <= 18) g.tone(x, yt + 3, 0, 'h'); }
    for (let y = 14; y <= back; y++) { g.tone(17, y, 2, 'h'); if (y % 3 === 0) g.tone(12, y, 2, 'h'); }
  }
  switch (look.style) {
    case 'bun': g.ell(10.5, 5, 4.2, 3.2, 'h'); g.tone(9, 3, 0, 'h'); g.tone(10, 3, 0, 'h'); g.rect(11, 8, 14, 8, 'a'); break;
    case 'spiky': for (const cx of [9, 14, 19, 24, 29]) { const base = domeTop(cx, d.top, d.wid); for (let j = 0; j < 4; j++) g.rect(cx - j + 1, base - 4 + j, cx + j + 1, base - 4 + j, 'h'); g.tone(cx + 1, base - 4, 0, 'h'); } break;
    case 'curly': for (let y = 1; y <= 27; y++) for (let x = 3; x <= 35; x++) if (g.get(x, y) === 'h') { if ((x * 7 + y * 5) % 11 === 0) g.tone(x, y, 2); else if ((x * 3 + y * 7) % 13 === 0) g.tone(x, y, 0); } break;
    case 'beanie': g.rect(8, 10, 31, 13, 'A'); for (let x = 9; x <= 31; x += 3) { g.tone(x, 11, 3); g.tone(x, 12, 3); } g.ell(19.5, 2.5, 3.2, 2.6, 'w'); break;
    case 'cap': g.rect(8, 10, 31, 11, 'q'); g.rect(26, 11, 37, 13, 'q'); for (let x = 27; x <= 36; x++) g.tone(x, 11, 0, 'q'); g.rect(18, 4, 21, 4, 'q'); break;
    case 'swoop': for (let x = 24; x <= 31; x++) g.tone(x, 9, 0, 'h'); break;
    case 'afro': for (let y = 0; y <= 27; y++) for (let x = 3; x <= 36; x++) if (g.get(x, y) === 'h') { if ((x * 7 + y * 5) % 11 === 0) g.tone(x, y, 2); else if ((x * 3 + y * 7) % 13 === 0) g.tone(x, y, 0); } break;
    case 'mohawk': for (let x = 9; x <= 29; x++) { const yt = domeTop(x, d.top, d.wid); g.rect(x, Math.max(0, yt - 4 + (x % 3)), x, yt, 'h'); if (x % 3 === 0) g.tone(x, yt - 2, 0, 'h'); } break;
    case 'twin': g.ell(9.5, 7, 3.6, 3.8, 'h'); g.tone(8, 5, 0, 'h'); g.rect(12, 8, 13, 10, 'a'); break;
    case 'quiff': for (let x = 20; x <= 30; x++) g.tone(x, domeTop(x, d.top, d.wid) + 1, 0, 'h'); break;
  }
  // the fringe casts a shadow on the forehead
  for (let x = 18; x <= 30; x++) for (let y = 9; y <= 20; y++) if (g.get(x, y) === 's' && g.get(x, y - 1) !== 's' && g.get(x, y - 1) != null) g.tone(x, y, 2);
  const skin = (x, y, kk) => { if (g.get(x, y) === 's') g.set(x, y, kk); };
  for (let x = 24; x <= 26; x++) skin(x, 15, 'B');
  g.rect(24, 17, 26, 20, 'e'); g.set(24, 17, 'W'); g.set(25, 20, 'i'); g.set(26, 20, 'i'); g.set(26, 19, 'i');
  skin(22, 22, 'b'); skin(23, 22, 'b'); skin(24, 22, 'b'); skin(23, 23, 'b');
  if (look.age === 2) { skin(22, 21, 'n'); skin(26, 13, 'n'); skin(27, 13, 'n'); }
  if (look.beard === 1) for (let y = 22; y <= 27; y++) for (let x = 19; x <= 30; x++) if ((x + y) % 2 === 0 && (y >= 25 || x <= 21)) skin(x, y, 'j');
  if (look.beard === 2) { g.rect(27, 23, 30, 23, 'h'); g.set(27, 24, 'h'); }
  if (look.beard === 3) { for (let y = 19; y <= 28; y++) for (let x = 18; x <= (y >= 27 ? 28 : 30); x++) if (y >= 25 || x <= 20 + Math.max(0, y - 21) * 2) { if (g.get(x, y) === 's' || g.get(x, y) === 'b' || y === 28) g.set(x, y, 'h'); } g.rect(26, 23, 30, 23, 'h'); for (let x = 20; x <= 28; x += 3) g.tone(x, 26, 2, 'h'); }
  g.rect(28, 24, 29, 24, 'm');
  if (look.extra === 'glasses' || look.extra === 'round') {
    g.rect(22, 16, 28, 16, 'g'); g.rect(22, 21, 28, 21, 'g'); g.rect(22, 17, 22, 20, 'g'); g.rect(28, 17, 28, 20, 'g'); g.set(23, 17, 'G');
    g.rect(15, 18, 21, 18, 'g');
  }
  if (look.phones) {
    for (let x = 6; x <= 33; x++) { const yt = domeTop(x, d.top, d.wid); if (yt < 14) { g.set(x, yt, 'K'); g.set(x, yt + 1, 'K'); } }
    g.rect(12, 13, 19, 22, 'a'); g.rect(13, 12, 18, 23, 'a'); g.rect(13, 15, 18, 20, 'A'); g.tone(13, 13, 0); g.tone(14, 13, 0);
  }
  hatOn(g, look, 'p');
  if (look.kid) hood(g, look, 0, 'p');
  if (look.me) crown(g, look);
  overlays(g, look, 'p');
}

// ---------- render: shading + outline ----------
const SHADED = new Set(['s', 'h', 'c', 'C', 'd', 'p', 'k', 'a', 'A', 'q', 'M', 'w', 'K', 'r', 'P', 'o', 't', 'u', 'v', 'y', 'Z', 'T', 'H']);
const FACEY = new Set(['s', 'b', 'e', 'i', 'W', 'm', 'R', 'g', 'G', 'B', 'n', 'j']);
function render(g, look, frontOnly) {
  const P = look.pal;
  const cv = document.createElement('canvas');
  cv.width = SW; cv.height = SH;
  const ctx = cv.getContext('2d');
  const cloth = look.kind !== 'stripes';
  const fam = look.jacket ? (k) => (k === 'C' || k === 'z' ? 'Z' : k) : (k) => (k === 'C' || (k === 'd' && cloth) ? 'c' : k);
  const at = (x, y) => { if (x < 0 || x >= SW || y < 0 || y >= SH) return null; const i = y * SW + x; return frontOnly && !g.f[i] ? null : g.m[i]; };
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
    const k = at(x, y);
    if (k) {
      const pal = P[k] || flat('#ff00ff');
      let tone = g.t[y * SW + x];
      if (tone < 0) {
        tone = 1;
        if (SHADED.has(k)) {
          const r = at(x + 1, y), d = at(x, y + 1), u = at(x, y - 1), l = at(x - 1, y);
          if (k === 's') {
            if (!FACEY.has(d) && !FACEY.has(r)) tone = 2;
            else if (!FACEY.has(d) && d !== 'c' && d !== 'C') tone = 2;
            else if (!FACEY.has(r) && x > CX + 6) tone = 2;
            else if (u == null && l == null) tone = 0;
          } else {
            const same = (n) => n != null && fam(n) === fam(k);
            if (!same(d) && k !== 'w') tone = 2;
            else if (!same(r) && x > CX) tone = 2;
            else if (!same(u) && x <= CX + 3) tone = 0;
            else if (!same(l) && x < CX - 2 && k !== 'h') tone = 0;
            if (k === 'C' && ((l === 'c' && x > CX) || (r === 'c' && x < CX))) tone = 2;
          }
        }
      }
      ctx.fillStyle = pal[tone] || pal[1];
      ctx.fillRect(x, y, 1, 1);
    } else if (!frontOnly || hasFrontNeighbour(g, x, y)) {
      if (at(x, y + 1) || at(x, y - 1) || at(x - 1, y) || at(x + 1, y)) { ctx.fillStyle = INK; ctx.fillRect(x, y, 1, 1); }
    }
  }
  return cv;
}
function hasFrontNeighbour(g, x, y) {
  for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (a >= 0 && a < SW && b >= 0 && b < SH && g.f[b * SW + a]) return true;
  return false;
}

// ---------- portraits for the side panel ----------
const avCache = new Map();
const AV = 36;
export function portraitUrl(look, pose = 'idle', expr = 'normal', bg = '#2b2f45') {
  const k = `${lookKey(look)}|${pose}|${expr}|${bg}`;
  if (avCache.has(k)) return avCache.get(k);
  const sp = sprite(look, pose, 0, expr);
  const c = document.createElement('canvas');
  c.width = AV; c.height = AV;
  const ctx = c.getContext('2d');
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, AV, AV); }
  ctx.drawImage(sp.body, -2, 1);
  if (sp.front) ctx.drawImage(sp.front, -2, 1);
  const url = c.toDataURL();
  avCache.set(k, url);
  return url;
}

// ---------- speech bubbles ----------
const BICON = {
  q: ['..#####..', '.##...##.', '.##...##.', '.....##..', '....##...', '...##....', '...##....', '.........', '...##....'],
  bang: ['...###...', '...###...', '...###...', '...###...', '...###...', '....#....', '.........', '...###...', '...###...'],
  cross: ['##.....##', '###...###', '.###.###.', '..#####..', '...###...', '..#####..', '.###.###.', '###...###', '##.....##'],
  check: ['.........', '.......##', '......###', '##...###.', '###.###..', '.#####...', '..###....', '...#.....', '.........'],
};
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
  const bob = Math.round(Math.sin(t * 3.2 + x * 0.7) * 1.4);
  const pulse = urgent && (t * 1.6) % 1 < 0.5;
  const w = 19, h = 16, bx = x - 9, by = y - h - 4 + bob;
  const edge = focus ? '#ffffff' : INK;
  const R = (px, py, pw, ph, c) => { ctx.fillStyle = c; ctx.fillRect(px, py, pw, ph); };
  R(bx + 3, by + h + 1, w - 5, 1, 'rgba(16,10,24,0.3)');
  // outline: a rounded box
  R(bx + 2, by - 1, w - 4, h + 2, edge); R(bx - 1, by + 2, w + 2, h - 4, edge); R(bx, by + 1, w, h - 2, edge); R(bx + 1, by, w - 2, h, edge);
  R(bx + 2, by, w - 4, h, b.fill); R(bx, by + 2, w, h - 4, b.fill); R(bx + 1, by + 1, w - 2, h - 2, b.fill);
  R(bx + 2, by + h - 2, w - 4, 2, b.lo); R(bx + w - 2, by + 3, 2, h - 5, b.lo); R(bx + 1, by + h - 3, 1, 1, b.lo);
  R(bx + 2, by + 1, 5, 1, pulse ? '#ffffff' : b.hi); R(bx + 1, by + 2, 1, 3, pulse ? '#ffffff' : b.hi); R(bx + 2, by + 2, 2, 1, b.hi);
  // tail
  R(x - 3, by + h, 7, 1, edge); R(x - 2, by + h + 1, 5, 1, edge); R(x - 1, by + h + 2, 3, 1, edge); R(x, by + h + 3, 1, 1, edge);
  R(x - 2, by + h - 1, 5, 2, b.lo); R(x - 1, by + h + 1, 3, 1, b.lo); R(x, by + h + 2, 1, 1, b.lo);
  const ic = BICON[b.icon];
  ctx.fillStyle = b.fg;
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (ic[r][c] === '#') ctx.fillRect(bx + 5 + c, by + 3 + r, 1, 1);
  if (urgent && pulse) {
    R(bx - 4, by + 2, 2, 1, b.fill); R(bx - 3, by + 6, 1, 1, b.fill); R(bx - 4, by + 10, 2, 1, b.fill);
    R(bx + w + 2, by + 2, 2, 1, b.fill); R(bx + w + 2, by + 6, 1, 1, b.fill); R(bx + w + 2, by + 10, 2, 1, b.fill);
  }
  return { x: bx - 2, y: by - 2, w: w + 4, h: h + 6 };
}
