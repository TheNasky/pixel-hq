// Lighting: the room is drawn fully lit, then multiplied by a light map (the sky's ambient level
// plus every lamp, screen and window as a soft pool), then the brightest sources get a faint glow.
// Lights are { x, y, r, c, a, ry? } in logical pixels; ry flattens a pool onto the floor.

const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

export class Lighting {
  constructor() {
    this.map = document.createElement('canvas');
    this.fixed = document.createElement('canvas');
    this.fixedKey = '';
  }

  // Lights that never move (lamps, windows, ceiling pools) are drawn once into `fixed`.
  setFixed(key, W, H, ambient, lights) {
    if (key === this.fixedKey) return;
    this.fixedKey = key;
    this.fixed.width = W; this.fixed.height = H;
    const c = this.fixed.getContext('2d');
    c.fillStyle = ambient; c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'lighter';
    for (const l of lights) pool(c, l);
    c.globalCompositeOperation = 'source-over';
  }

  apply(ctx, W, H, dynamic, glows, strength = 1) {
    if (this.map.width !== W || this.map.height !== H) { this.map.width = W; this.map.height = H; }
    const m = this.map.getContext('2d');
    m.globalCompositeOperation = 'source-over';
    m.drawImage(this.fixed, 0, 0);
    m.globalCompositeOperation = 'lighter';
    for (const l of dynamic) pool(m, l);
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(this.map, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (const g of glows) pool(ctx, { ...g, a: g.a * strength });
    ctx.restore();
  }
}

function pool(c, l) {
  const [r, g, b] = rgb(l.c);
  const ry = l.ry || 1;
  c.save();
  c.translate(l.x, l.y);
  if (ry !== 1) c.scale(1, ry);
  const grad = c.createRadialGradient(0, 0, 0, 0, 0, l.r);
  grad.addColorStop(0, `rgba(${r},${g},${b},${l.a})`);
  grad.addColorStop(0.45, `rgba(${r},${g},${b},${l.a * 0.55})`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  c.fillStyle = grad;
  c.fillRect(-l.r, -l.r, l.r * 2, l.r * 2);
  c.restore();
}
