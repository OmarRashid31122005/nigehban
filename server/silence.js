// Which ships really went silent? At every poll we ask: if this ship were still transmitting, how likely is it that we heard nothing?
//   chance to hear it = how well this patch of sea is usually received
//                     x how good this ship's own radio has been
//                     x how well the ships around it are being heard right now (a dead receiver silences everybody)
// The surprise (log likelihood ratio) adds up from poll to poll. Tested on real Danish ship tracks with simulated receivers:
// 89% of switch-offs found with 1.1 false alarms a day, against 85% and 29 for the fixed rule of version 2.0 (docs/ALGORITHMS.md).
import { km } from '../public/js/science.js';
const CELL_LA = 0.11, LAMBDA = 0.55, PRIOR = 0.35, WITNESS = 8 * 2; // minutes: ships heard this recently can testify
export const ALARM = 10, WATCH = 8;
export class Silence {
  constructor(area = () => true) { this.area = area; this.v = new Map(); this.hit = new Map(); this.tot = new Map(); this.polls = 0; }
  key(la, lo) { return Math.round(la / CELL_LA) * 100000 + Math.round(lo * Math.cos(la * Math.PI / 180) / CELL_LA); }
  reception(k) { return ((this.hit.get(k) || 0) + 1.5) / ((this.tot.get(k) || 0) + 3); }
  where(v, now) { const h = Math.min(3, (now - v.t) / 3600000), r = (v.cog || 0) * Math.PI / 180, d = v.sog >= 0.5 && v.sog < 60 ? v.sog * 1.852 * h : 0; return [v.lat + d * Math.cos(r) / 111.2, v.lon + d * Math.sin(r) / (111.2 * Math.cos(v.lat * Math.PI / 180))]; }
  // list: [{ id, t, lat, lon, sog, cog }] = the newest position of every ship; call once per poll
  observe(list, now = Date.now()) {
    const heard = new Set(), pos = new Map(); this.polls++;
    for (const s of list) { const o = this.v.get(s.id); if (o && s.t <= o.t) continue; heard.add(s.id); if (!o) this.v.set(s.id, { ...s, own: 0.9, llr: 0, n: 1 }); }
    const wit = [], GRID = new Map(), cell = (la, lo) => Math.floor(la / 0.5) * 1000 + Math.floor(lo);
    for (const [id, v] of this.v) {
      if (now - v.t > 13 * 3600000) { this.v.delete(id); continue; }
      const p = this.where(v, now); pos.set(id, p); if (now - v.t > WITNESS * 60000 && !heard.has(id)) continue;
      const k = this.key(...p), w = { id, lat: p[0], lon: p[1], exp: this.reception(k) * Math.min(1.05, Math.max(0.2, v.own)), got: heard.has(id) ? 1 : 0, k }; wit.push(w); const c = cell(...p); GRID.has(c) ? GRID.get(c).push(w) : GRID.set(c, [w]);
    }
    for (const [id, v] of this.v) {
      if (heard.has(id) || v.n < 4 || !(v.sog >= 3)) continue; const p = pos.get(id); if (!p) continue;
      let got = 0, exp = 0, ws = 0, near = 0, hn = 0; const c0 = Math.floor(p[0] / 0.5), c1 = Math.floor(p[1]);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const w of GRID.get((c0 + i) * 1000 + c1 + j) || []) { if (w.id === id) continue; const d = km(p[0], p[1], w.lat, w.lon); if (d > 54) continue; const g = Math.exp(-d * d / 648); got += g * w.got; exp += g * w.exp; ws += g; if (d < 30) { near++; hn += w.got; } }
      const now_ = (got + PRIOR) / (exp + PRIOR * 1.25), q = this.area(...p) ? Math.min(0.97, Math.max(0, this.reception(this.key(...p)) * Math.min(1, Math.max(0.2, v.own)) * Math.min(1, now_) * Math.min(1, ws))) : 0;
      v.llr = 0.97 * v.llr - Math.log(1 - q) * LAMBDA; v.near = near; v.heardNear = hn; v.chance = q;
    }
    for (const w of wit) { this.hit.set(w.k, (this.hit.get(w.k) || 0) + w.got); this.tot.set(w.k, (this.tot.get(w.k) || 0) + 1); const v = this.v.get(w.id); if (v) v.own = 0.96 * v.own + 0.04 * Math.min(1.2, w.got / Math.max(0.3, this.reception(w.k))); }
    if (this.polls % 30 === 0) for (const m of [this.hit, this.tot]) for (const [k, x] of m) m.set(k, x * 0.997);
    for (const s of list) if (heard.has(s.id)) { const v = this.v.get(s.id); Object.assign(v, s, { llr: 0, n: v.n + 1 }); }
  }
  silent(now = Date.now(), min = WATCH) {
    const out = []; for (const v of this.v.values()) if (v.llr >= min && v.sog >= 3 && now - v.t < 12 * 3600000) out.push({ id: v.id, t: v.t, lat: v.lat, lon: v.lon, sog: v.sog, cog: v.cog, silent: (now - v.t) / 60000, score: Math.min(1, v.llr / 20), llr: +v.llr.toFixed(1), near: v.near || 0, heard: v.heardNear || 0, chance: +(v.chance || 0).toFixed(2), est: this.where(v, now) });
    return out.sort((a, b) => b.llr - a.llr);
  }
}
