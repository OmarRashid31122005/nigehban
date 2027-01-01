// Tropical cyclones since 1980 (NOAA IBTrACS): how often does one pass this place, and which ones did.
import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib'; import path from 'node:path'; import { ROOT } from './lib.js';
let T = null; export const FIRST = 1980, LAST = 2025; const R = Math.PI / 180;
export function tracks(file = path.join(ROOT, 'server/data/cyclones.json.gz')) {
  if (T) return T; const j = JSON.parse(gunzipSync(readFileSync(file)));
  T = j.s.map(([name, year, basin, kt, start, c, q]) => { const n = q.length, lon = new Float32Array(n), lat = new Float32Array(n), cat = new Int8Array(n); let x = 0, y = 0, a = 90, b = -90; for (let i = 0; i < n; i++) { x += c[2 * i]; y += c[2 * i + 1]; lon[i] = x / 10; lat[i] = y / 10; cat[i] = q[i] >= '0' && q[i] <= '9' ? +q[i] : -1; a = Math.min(a, lat[i]); b = Math.max(b, lat[i]); } return { name, year, basin, kt, start, lon, lat, cat, a, b }; });
  return T;
}
// closest approach of one storm: [km at storm strength, km at category 1, km at category 3, strongest class within 100 km]
function near(s, la, lo) {
  const d = [1e9, 1e9, 1e9], k = Math.cos(la * R) * 111.2; let cls = -1, when = 0, best = 1e9; const x = i => ((s.lon[i] - lo + 540) % 360 + 360) % 360 - 180;
  for (let i = 0; i < s.cat.length; i++) { const j = Math.min(s.cat.length - 1, i + 1), x0 = x(i) * k, y0 = (s.lat[i] - la) * 111.2, x1 = x(j) * k, y1 = (s.lat[j] - la) * 111.2; if (Math.abs(x1 - x0) > 3000 || Math.abs(y0) > 1500) continue; const dx = x1 - x0, dy = y1 - y0, u = dx || dy ? Math.min(1, Math.max(0, -(x0 * dx + y0 * dy) / (dx * dx + dy * dy))) : 0, m = Math.hypot(x0 + u * dx, y0 + u * dy), c = Math.max(s.cat[i], s.cat[j]);
    if (c >= 1) { if (m < d[0]) d[0] = m; if (m < best) { best = m; when = i + u; } } if (c >= 2 && m < d[1]) d[1] = m; if (c >= 4 && m < d[2]) d[2] = m; if (m <= 100 && c > cls) cls = c; }
  return { d, cls, when, best };
}
export function passes(lat, lon, from = FIRST, to = LAST) {
  const out = []; for (const s of tracks()) { if (s.year < from || s.year > to || lat < s.a - 4 || lat > s.b + 4) continue; const n = near(s, lat, lon); if (n.d[0] <= 350) out.push({ name: s.name, year: s.year, start: s.start, km: Math.round(n.d[0]), d: n.d, cls: n.cls, date: new Date(Date.parse(s.start) + n.when * 6 * 36e5).toISOString().slice(0, 10) }); } return out;
}
// yearly number of storms within 100 km: [any storm, category 1 and up, category 3 and up]. Counted in a wider circle and scaled down,
// which foretold later years better than counting inside 100 km (3,771 cities, four splits: log score 0.237 against 0.306)
export function rate(list, years, reach = [200, 200, 250]) { return [0, 1, 2].map(k => (list.filter(p => p.d[k] <= reach[k]).length * 100 / reach[k] + 0.02) / years); }
