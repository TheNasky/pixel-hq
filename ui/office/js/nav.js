// Where people can walk: a coarse grid over the whole floor plan (hallways, the strip in front of the desks
// in each room, doorways, the break room's aisles) and A* over it. One grid per plan; a search allocates
// nothing but the points of the path it returns.
export class Nav {
  constructor(W, H, cell = 6) {
    this.c = cell; this.w = Math.ceil(W / cell) + 1; this.h = Math.ceil(H / cell) + 1;
    const n = this.w * this.h;
    this.g = new Uint8Array(n);       // 1 = walkable
    this.cost = new Float32Array(n); this.from = new Int32Array(n); this.dir = new Int8Array(n);
    this.stamp = new Uint32Array(n); this.run = 0;
    this.heap = new Int32Array(n); this.key = new Float32Array(n);
  }
  // every cell whose centre lies in the rectangle becomes floor
  rect(x, y, w, h) {
    const c = this.c;
    for (let j = Math.max(0, Math.ceil((y - c / 2) / c)); j < this.h && j * c + c / 2 <= y + h; j++)
      for (let i = Math.max(0, Math.ceil((x - c / 2) / c)); i < this.w && i * c + c / 2 <= x + w; i++) this.g[j * this.w + i] = 1;
  }
  ok(x, y) { const i = Math.floor(x / this.c), j = Math.floor(y / this.c); return i >= 0 && j >= 0 && i < this.w && j < this.h && this.g[j * this.w + i] === 1; }
  // the walkable cell nearest a point (-1: none near)
  near(x, y) {
    const i0 = Math.floor(x / this.c), j0 = Math.floor(y / this.c);
    for (let r = 0; r < 40; r++) {
      let best = -1, bd = 1e9;
      for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) {
        if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== r || i < 0 || j < 0 || i >= this.w || j >= this.h || !this.g[j * this.w + i]) continue;
        const d = (i - i0) * (i - i0) + (j - j0) * (j - j0);
        if (d < bd) { bd = d; best = j * this.w + i; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  // A*: pushes the corners of the path from (x0,y0) to (x1,y1) onto out as [x, y] pairs; false when there is none.
  path(x0, y0, x1, y1, out) {
    const a = this.near(x0, y0), b = this.near(x1, y1);
    if (a < 0 || b < 0) return false;
    const { w, g, cost, from, dir, stamp, heap, key, c } = this;
    const run = ++this.run, bi = b % w, bj = (b / w) | 0;
    let n = 0;
    const push = (i, k) => { let p = n++; while (p > 0) { const q = (p - 1) >> 1; if (key[heap[q]] <= k) break; heap[p] = heap[q]; p = q; } heap[p] = i; key[i] = k; };
    const pop = () => {
      const top = heap[0], last = heap[--n], k = key[last];
      let p = 0;
      for (;;) { let q = 2 * p + 1; if (q >= n) break; if (q + 1 < n && key[heap[q + 1]] < key[heap[q]]) q++; if (key[heap[q]] >= k) break; heap[p] = heap[q]; p = q; }
      heap[p] = last;
      return top;
    };
    stamp[a] = run; cost[a] = 0; from[a] = -1; dir[a] = -1;
    push(a, 0);
    const DX = [1, -1, 0, 0], DY = [0, 0, 1, -1];
    let found = false;
    while (n > 0) {
      const cur = pop();
      if (cur === b) { found = true; break; }
      const ci = cur % w, cj = (cur / w) | 0, cc = cost[cur];
      for (let d = 0; d < 4; d++) {
        const ni = ci + DX[d], nj = cj + DY[d];
        if (ni < 0 || nj < 0 || ni >= w || nj >= this.h) continue;
        const nx = nj * w + ni;
        if (!g[nx]) continue;
        const nc = cc + 1 + (dir[cur] >= 0 && dir[cur] !== d ? 0.6 : 0); // a turn costs a little: straighter walks
        if (stamp[nx] === run && cost[nx] <= nc) continue;
        stamp[nx] = run; cost[nx] = nc; from[nx] = cur; dir[nx] = d;
        push(nx, nc + Math.abs(ni - bi) + Math.abs(nj - bj));
      }
    }
    if (!found) return false;
    // back along the path, keeping only the corners
    const start = out.length;
    let cur = b, pd = -2;
    while (cur >= 0) {
      const d = dir[cur];
      if (d !== pd || from[cur] < 0) out.push([(cur % w) * c + c / 2, ((cur / w) | 0) * c + c / 2]);
      pd = d; cur = from[cur];
    }
    for (let i = start, j = out.length - 1; i < j; i++, j--) { const t = out[i]; out[i] = out[j]; out[j] = t; }
    return true;
  }
}
