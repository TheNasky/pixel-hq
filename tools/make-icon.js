// Builds the Pixel HQ icon (pixel HQ building with a "!" bubble) as PNG and ICO, no dependencies.
//   node tools/make-icon.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const N = 32;
const px = new Array(N * N).fill(null);
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
const rect = (x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < N && j < N) px[j * N + i] = c; };
const OUT = '#14151d';

// rounded tile
rect(1, 0, 30, 32, '#1d2030'); rect(0, 1, 32, 30, '#1d2030');
rect(2, 1, 28, 1, '#2a2e44'); rect(1, 2, 1, 28, '#2a2e44');
rect(1, 26, 30, 4, '#3a3f58'); rect(1, 26, 30, 1, '#4a5070');
// building
rect(4, 8, 18, 20, OUT);
rect(5, 9, 16, 18, '#3b4266');
rect(5, 9, 16, 2, '#e07a5f');
const lit = ['#f5c86a', '#f5c86a', '#8fd3ff', '#f5c86a', '#2a2e44', '#f5c86a', '#f5c86a', '#8fd3ff', '#f5c86a'];
let k = 0;
for (const wy of [12, 16, 20]) for (const wx of [7, 11, 15]) { if (!(wy === 20 && wx === 11)) rect(wx, wy, 3, 3, lit[k]); k++; }
rect(11, 21, 4, 6, '#b8573f'); rect(13, 24, 1, 1, '#f5c86a');
// speech bubble with "!"
rect(16, 2, 14, 11, OUT);
rect(17, 3, 12, 9, '#e07a5f');
rect(17, 3, 12, 1, '#f09a80');
rect(18, 13, 3, 1, OUT); rect(19, 12, 1, 1, '#e07a5f'); rect(18, 12, 1, 1, '#e07a5f'); rect(18, 14, 1, 1, OUT);
rect(22, 4, 2, 5, '#fff6f0'); rect(22, 10, 2, 1, '#fff6f0');

function scaled(size) {
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const sx = Math.floor((x * N) / size), sy = Math.floor((y * N) / size);
    const c = px[sy * N + sx];
    const [r, g, b, a] = c ? hex(c) : [0, 0, 0, 0];
    out.set([r, g, b, a], (y * size + x) * 4);
  }
  return out;
}

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
function crc32(buf) { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size) {
  const rgba = scaled(size);
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
function ico(sizes) {
  const imgs = sizes.map(png);
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let off = head.length;
  sizes.forEach((s, i) => {
    const e = 6 + i * 16;
    head[e] = s >= 256 ? 0 : s; head[e + 1] = s >= 256 ? 0 : s; head[e + 2] = 0; head[e + 3] = 0;
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(imgs[i].length, e + 8); head.writeUInt32LE(off, e + 12);
    off += imgs[i].length;
  });
  return Buffer.concat([head, ...imgs]);
}

const root = path.join(__dirname, '..');
fs.writeFileSync(path.join(root, 'assets', 'hq.png'), png(256));
fs.writeFileSync(path.join(root, 'assets', 'hq.ico'), ico([16, 32, 64, 128, 256]));
fs.writeFileSync(path.join(root, 'ui', 'office', 'hq.png'), png(64));
console.log('wrote assets/hq.png, assets/hq.ico, ui/office/hq.png');
