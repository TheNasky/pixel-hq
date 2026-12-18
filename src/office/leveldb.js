// Just enough LevelDB to read the Claude app's Local Storage: the write-ahead .log (records split
// across 32 KB blocks) and the .ldb tables (Snappy-compressed blocks). Returns raw byte chunks to
// search; it never writes, and it never needs the database lock.
'use strict';

function varint(buf, pos) {
  let result = 0, shift = 0, b;
  do {
    if (pos >= buf.length) return [result, pos];
    b = buf[pos++];
    result += (b & 0x7f) * 2 ** shift;
    shift += 7;
  } while (b & 0x80);
  return [result, pos];
}

function snappy(src) {
  let [len, p] = varint(src, 0);
  const out = Buffer.allocUnsafe(len);
  let o = 0;
  while (p < src.length && o < len) {
    const tag = src[p++];
    const kind = tag & 3;
    if (kind === 0) {
      let n = tag >> 2;
      if (n >= 60) { const bytes = n - 59; n = 0; for (let i = 0; i < bytes; i++) n |= src[p++] << (8 * i); n >>>= 0; }
      n += 1;
      src.copy(out, o, p, p + n); p += n; o += n;
      continue;
    }
    let n, off;
    if (kind === 1) { n = ((tag >> 2) & 7) + 4; off = ((tag >> 5) << 8) | src[p++]; }
    else if (kind === 2) { n = (tag >> 2) + 1; off = src[p] | (src[p + 1] << 8); p += 2; }
    else { n = (tag >> 2) + 1; off = src.readUInt32LE(p); p += 4; }
    if (!off || off > o) throw new Error('bad snappy offset');
    for (let i = 0; i < n; i++, o++) out[o] = out[o - off];
  }
  return out.subarray(0, o);
}

function readBlock(file, off, size) {
  const raw = file.subarray(off, off + size);
  const type = file[off + size];
  if (type === 0) return raw;
  if (type === 1) return snappy(raw);
  throw new Error('unknown block compression ' + type);
}

// Entries of a block: just the values (and keys), concatenated, are all we search.
function blockEntries(block) {
  const n = block.readUInt32LE(block.length - 4);
  const end = block.length - 4 - 4 * n;
  const out = [];
  let p = 0, key = Buffer.alloc(0);
  while (p < end) {
    let shared, nonShared, vlen;
    [shared, p] = varint(block, p); [nonShared, p] = varint(block, p); [vlen, p] = varint(block, p);
    key = Buffer.concat([key.subarray(0, shared), block.subarray(p, p + nonShared)]);
    p += nonShared;
    out.push([key, block.subarray(p, p + vlen)]);
    p += vlen;
  }
  return out;
}

// A .ldb table -> the decompressed data blocks.
function tableChunks(file) {
  if (file.length < 48) return [];
  const foot = file.subarray(file.length - 48);
  let p = 0, mo, ms, io, is;
  [mo, p] = varint(foot, p); [ms, p] = varint(foot, p); [io, p] = varint(foot, p); [is, p] = varint(foot, p);
  const index = readBlock(file, io, is);
  const chunks = [];
  for (const [, handle] of blockEntries(index)) {
    let q = 0, off, size;
    [off, q] = varint(handle, q); [size, q] = varint(handle, q);
    try { chunks.push(readBlock(file, off, size)); } catch {}
  }
  return chunks;
}

// A .log -> whole records (FULL, or FIRST + MIDDLE... + LAST joined).
function logChunks(file) {
  const B = 32768;
  const out = [];
  let parts = [];
  for (let blk = 0; blk < file.length; blk += B) {
    let p = blk;
    const end = Math.min(blk + B, file.length);
    while (p + 7 <= end) {
      const len = file.readUInt16LE(p + 4), type = file[p + 6];
      const data = file.subarray(p + 7, p + 7 + len);
      p += 7 + len;
      if (type === 0 && len === 0) break; // padding
      if (type === 1) out.push(data);
      else if (type === 2) parts = [data];
      else if (type === 3) parts.push(data);
      else if (type === 4) { parts.push(data); out.push(Buffer.concat(parts)); parts = []; }
    }
  }
  return out;
}

function chunksOf(name, file) {
  try { return /\.ldb$/.test(name) ? tableChunks(file) : logChunks(file); } catch { return [file]; }
}

module.exports = { chunksOf, snappy, tableChunks, logChunks };
