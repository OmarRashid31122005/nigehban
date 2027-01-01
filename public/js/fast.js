// High-speed point renderer: draws every point of every layer on ONE canvas in one pass.
// Leaflet creates a full object per marker, which becomes slow past a few thousand points;
// this draws 50k+ points smoothly and does its own click / hover hit-testing with a grid.
import { R } from './core.js';

// unit shapes (pointing up), scaled by point size
const PLANE = (() => {
  // slim top-view airliner: pointed nose, swept wings, tailplane
  const half = [[0, -1], [0.07, -0.55], [0.07, -0.12], [0.92, 0.26], [0.92, 0.4], [0.09, 0.08], [0.06, 0.62], [0.33, 0.86], [0.33, 0.99], [0, 0.82]];
  const p = new Path2D(); const all = [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
  all.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.closePath(); return p;
})();
const SHIP = (() => { const p = new Path2D(); p.moveTo(0, -1); p.lineTo(0.5, 0.7); p.lineTo(0.42, 0.95); p.lineTo(-0.42, 0.95); p.lineTo(-0.5, 0.7); p.closePath(); return p; })();
const ARROW = (() => { const p = new Path2D(); p.moveTo(0, -1); p.lineTo(0.45, -0.25); p.lineTo(0.14, -0.25); p.lineTo(0.14, 1); p.lineTo(-0.14, 1); p.lineTo(-0.14, -0.25); p.lineTo(-0.45, -0.25); p.closePath(); return p; })();
const TRI = (() => { const p = new Path2D(); p.moveTo(0, -1); p.lineTo(0.9, 0.75); p.lineTo(-0.9, 0.75); p.closePath(); return p; })();
const HOME = (() => { const p = new Path2D(); p.moveTo(0, -1); p.lineTo(1, -0.1); p.lineTo(0.7, -0.1); p.lineTo(0.7, 0.85); p.lineTo(-0.7, 0.85); p.lineTo(-0.7, -0.1); p.lineTo(-1, -0.1); p.closePath(); return p; })();
const SHAPES = { home: HOME, plane: PLANE, ship: SHIP, arrow: ARROW, tri: TRI };
const CELL = 24;

export const FastCanvas = L.Canvas.extend({
  options: { padding: 0.2, pane: 'fast' }, // a small margin keeps the canvas light; dragging past it repaints at once (about 2 ms)
  getEvents() { return { ...L.Canvas.prototype.getEvents.call(this), move: this._onMove }; },
  _onMove() {
    const m = this._map, b = this._bounds; if (!m || !b || m._animatingZoom) return; const p = m.containerPointToLayerPoint([0, 0]), s = m.getSize();
    if (p.x < b.min.x || p.y < b.min.y || p.x + s.x > b.max.x || p.y + s.y > b.max.y) this._update();
  },
  initialize(opts) { L.Canvas.prototype.initialize.call(this, opts); this.sources = []; this.grid = new Map(); },
  // sources: functions returning arrays of points; drawn in order (later = on top)
  setSources(fns) { this.sources = fns; this.repaint(); },
  _updatePaths() { this._paint(); }, // called by Leaflet after the canvas is resized/moved: paint at once (no blank frame)
  _draw() { this.repaint(); },
  repaint() {
    if (!this._map || !this._bounds || this._map._animatingZoom) return;
    cancelAnimationFrame(this._raf);
    this._raf = requestAnimationFrame(() => this._paint());
  },
  _paint() {
    const map = this._map; if (!map || !this._bounds) return;
    const ctx = this._ctx, b = this._bounds, minX = b.min.x - 20, maxX = b.max.x + 20, minY = b.min.y - 20, maxY = b.max.y + 20;
    ctx.clearRect(b.min.x, b.min.y, b.max.x - b.min.x, b.max.y - b.min.y);
    const zoom = map.getZoom(), worldW = 256 * Math.pow(2, zoom), origin = map.getPixelOrigin();
    const grid = new Map();
    const K = Math.ceil((maxX - minX) / (256 * Math.pow(2, map.getZoom())) / 2) + 1; // world copies to cover the view
    ctx.lineJoin = 'round';
    const scale = 256 * Math.pow(2, zoom) / 360, D = Math.PI / 180, ox = origin.x, oy = origin.y, half = worldW / 2;
    for (const src of this.sources) {
      const pts = src(); if (!pts || !pts.length) continue;
      // simple dots of one colour are batched into a single path (huge speed-up for satellites / flights)
      const batch = new Map();
      for (const p of pts) {
        if (p.ln) { this._line(ctx, p, half, worldW, scale, D, ox, oy, minX, maxX, minY, maxY, grid); continue; }
        if (p.lat == null || p.lon == null) continue;
        if (p._la !== p.lat) { const sn = Math.sin(Math.max(-85.05, Math.min(85.05, p.lat)) * D); p._my = Math.log((1 + sn) / (1 - sn)); p._la = p.lat; } // Mercator height is kept until the point moves
        const y = half - (worldW / (4 * Math.PI)) * p._my - oy;
        if (y < minY || y > maxY) continue;
        const wx = (p.lon + 180) * scale - ox;
        const simple = (!p.k && !p.w) || (p.k === 'plane' && zoom < 4.5 && p.s < 6);
        for (let k = -K; k <= K; k++) {
          const x = wx + k * worldW;
          if (x < minX || x > maxX) continue;
          if (simple) { const bk = p.c + '|' + (p.o ?? 1); let a = batch.get(bk); if (!a) batch.set(bk, a = []); a.push(x, y, p.k === 'plane' ? 1.6 : (p.s || 3)); }
          else this._one(ctx, x, y, p);
          const key = (((x / CELL) | 0) + 32768) * 65536 + (((y / CELL) | 0) + 32768);
          let c = grid.get(key); if (!c) grid.set(key, c = []);
          c.push(x, y, p);
        }
      }
      for (const [bk, a] of batch) {
        const [col, op] = bk.split('|');
        // halo pass: a dark ring under each dot so tiny satellites/flights stay visible on light maps
        ctx.globalAlpha = Math.min(1, +op + 0.15); ctx.fillStyle = 'rgba(3,8,13,.55)'; ctx.beginPath();
        for (let i = 0; i < a.length; i += 3) {
          const r = a[i + 2] + 0.9;
          if (r <= 2.6) ctx.rect(a[i] - r, a[i + 1] - r, r * 2, r * 2);
          else { ctx.moveTo(a[i] + r, a[i + 1]); ctx.arc(a[i], a[i + 1], r, 0, 6.2832); }
        }
        ctx.fill();
        // colour pass
        ctx.globalAlpha = +op; ctx.fillStyle = col; ctx.beginPath();
        for (let i = 0; i < a.length; i += 3) {
          const r = a[i + 2];
          if (r <= 1.7) ctx.rect(a[i] - r, a[i + 1] - r, r * 2, r * 2);
          else { ctx.moveTo(a[i] + r, a[i + 1]); ctx.arc(a[i], a[i + 1], r, 0, 6.2832); }
        }
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    this.grid = grid;
  },
  // polyline drawn on every visible world copy; its vertices go into the grid so hover/click find it
  _line(ctx, p, half, worldW, scale, D, ox, oy, minX, maxX, minY, maxY, grid) {
    const K = Math.ceil((maxX - minX) / worldW / 2) + 1;
    const n = p.ln.length; if (n < 2) return;
    const xs = new Float64Array(n), ys = new Float64Array(n), brk = new Uint8Array(n);
    let mnx = Infinity, mxx = -Infinity, mny = Infinity, mxy = -Infinity;
    for (let i = 0; i < n; i++) {
      const la = p.ln[i][0], lo = p.ln[i][1];
      const sn = Math.sin(Math.max(-85.05, Math.min(85.05, la)) * D);
      xs[i] = (lo + 180) * scale - ox; ys[i] = half - (worldW / (4 * Math.PI)) * Math.log((1 + sn) / (1 - sn)) - oy;
      if (i && Math.abs(lo - p.ln[i - 1][1]) > 180) brk[i] = 1;
      if (xs[i] < mnx) mnx = xs[i]; if (xs[i] > mxx) mxx = xs[i]; if (ys[i] < mny) mny = ys[i]; if (ys[i] > mxy) mxy = ys[i];
    }
    if (mxy < minY || mny > maxY) return;
    ctx.globalAlpha = p.o ?? 0.8; ctx.strokeStyle = p.c; ctx.lineWidth = p.lw || 1.3;
    if (p.dash) ctx.setLineDash(p.dash);
    for (let k = -K; k <= K; k++) {
      const off = k * worldW;
      if (mxx + off < minX || mnx + off > maxX) continue;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const x = xs[i] + off, y = ys[i];
        if (!i || brk[i]) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        if (p.n && x >= minX && x <= maxX && y >= minY && y <= maxY) {
          const key = (((x / CELL) | 0) + 32768) * 65536 + (((y / CELL) | 0) + 32768);
          let c = grid.get(key); if (!c) grid.set(key, c = []);
          c.push(x, y, p);
        }
      }
      ctx.stroke();
    }
    if (p.dash) ctx.setLineDash([]);
  },
  _one(ctx, x, y, p) {
    const s = p.s || 3;
    ctx.globalAlpha = p.o ?? 1;
    if (p.k === 'badge') {
      ctx.font = '700 10px Inter, sans-serif';
      const w = (p._w ||= ctx.measureText(p.t).width + 8);
      ctx.fillStyle = p.c; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(x - w / 2, y - 8, w, 16, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#04070c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.t, x, y + 0.5);
      return;
    }
    const shape = SHAPES[p.k];
    if (shape) {
      ctx.save(); ctx.translate(x, y); ctx.rotate((p.r || 0) * R); ctx.scale(s, s);
      // crisp dark outline under every glyph so it reads on light basemaps too
      ctx.lineJoin = 'round'; ctx.lineWidth = (p.lw || 1.3) / s; ctx.strokeStyle = p.w || 'rgba(3,8,13,.75)'; ctx.stroke(shape);
      ctx.fillStyle = p.c; ctx.fill(shape);
      ctx.restore();
      return;
    }
    ctx.beginPath();
    if (p.k === 'sq') ctx.rect(x - s, y - s, s * 2, s * 2); else ctx.arc(x, y, s, 0, 6.2832);
    if (p.c) { ctx.fillStyle = p.c; ctx.fill(); }
    if (p.w) { ctx.globalAlpha = p.wo ?? 1; ctx.lineWidth = p.lw || 1.2; ctx.strokeStyle = p.w; if (p.dash) ctx.setLineDash(p.dash); ctx.stroke(); if (p.dash) ctx.setLineDash([]); }
  },
  // nearest point to a container pixel, topmost first
  hit(layerPt, extra = 4) {
    const cx = (layerPt.x / CELL) | 0, cy = (layerPt.y / CELL) | 0;
    let best = null, bd = Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const c = this.grid.get((cx + i + 32768) * 65536 + (cy + j + 32768)); if (!c) continue;
      for (let n = c.length - 3; n >= 0; n -= 3) {
        const x = c[n], y = c[n + 1], p = c[n + 2];
        const r = (p.ln ? 3 : p.k === 'badge' ? 10 : (p.s || 3)) + extra;
        const d = (x - layerPt.x) ** 2 + (y - layerPt.y) ** 2;
        if (d <= r * r && d < bd) { bd = d; best = p; }
      }
    }
    return best;
  },
});
