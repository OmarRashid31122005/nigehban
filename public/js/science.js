// NIGEHBAN science core: pure functions, no I/O. Used by the server engine, the browser and the unit tests,
// so a number shown anywhere in the app always comes from the same formula. Sources are cited next to each method.
export const RAD = Math.PI / 180;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- geometry ---------- */
export function km(la1, lo1, la2, lo2) {
  const x = Math.sin((la2 - la1) * RAD / 2) ** 2 + Math.cos(la1 * RAD) * Math.cos(la2 * RAD) * Math.sin((lo2 - lo1) * RAD / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(x)));
}
export function bearing(la1, lo1, la2, lo2) {
  const d = (lo2 - lo1) * RAD, y = Math.sin(d) * Math.cos(la2 * RAD);
  const x = Math.cos(la1 * RAD) * Math.sin(la2 * RAD) - Math.sin(la1 * RAD) * Math.cos(la2 * RAD) * Math.cos(d);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}
export const compass = b => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(b / 45) % 8];
export function destination(la, lo, brg, distKm) {
  const d = distKm / 6371, b = brg * RAD, a = la * RAD;
  const la2 = Math.asin(Math.sin(a) * Math.cos(d) + Math.cos(a) * Math.sin(d) * Math.cos(b));
  const lo2 = lo * RAD + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(a), Math.cos(d) - Math.sin(a) * Math.sin(la2));
  return [la2 / RAD, ((lo2 / RAD + 540) % 360) - 180];
}
// distance from a point to a polyline given as [lon,lat] pairs (local flat approximation per segment)
export function kmToLine(la, lo, coords) {
  let best = Infinity;
  const k = Math.cos(la * RAD) * 111.32, h = 111.32;
  const wrap = d => ((d + 540) % 360) - 180;
  for (let i = 1; i < coords.length; i++) {
    const ax = wrap(coords[i - 1][0] - lo) * k, ay = (coords[i - 1][1] - la) * h;
    let bx = wrap(coords[i][0] - lo) * k; const by = (coords[i][1] - la) * h;
    if (Math.abs(bx - ax) > 180 * k) continue;
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    const t = L ? clamp(-(ax * dx + ay * dy) / L, 0, 1) : 0;
    const d = Math.hypot(ax + t * dx, ay + t * dy);
    if (d < best) best = d;
  }
  return best;
}
export function inPolygon(la, lo, polys) {
  for (const poly of polys) {
    let inside = false;
    for (const ring of poly) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > la) !== (yj > la) && lo < (xj - xi) * (la - yi) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}

/* ---------- earthquake shaking ----------
   Allen, Wald & Worden (2012), J. Seismology 16:409-433, hypocentral-distance version, active shallow crust, no site term.
   Median estimate; one standard deviation is roughly 0.8-1.2 intensity units. Point source, so it under-estimates
   shaking along the rupture of very large (M7.5+) earthquakes.
   Deep correction: against 213 observed maximum intensities, quakes 35 to 200 km deep shook about 0.8 units harder than
   the formula says, so up to 0.7 is added there. Fitted on the earlier half, confirmed on the later half (docs/ALGORITHMS.md). */
export const deepBoost = (z, r) => 0.7 * clamp((z - 25) / 20, 0, 1) * clamp((350 - z) / 150, 0, 1) * clamp((320 - r) / 170, 0, 1); // fades with distance r
const IPE = { c0: 2.085, c1: 1.428, c2: -1.402, c4: 0.078, m1: -0.209, m2: 2.042, s1: 0.82, s2: 0.37, s3: 22.9 };
export function intensity(mag, distKm, depthKm = 10) {
  const r = Math.hypot(distKm, Math.max(1, depthKm || 10)), rm = IPE.m1 + IPE.m2 * Math.exp(mag - 5);
  let v = IPE.c0 + IPE.c1 * mag + IPE.c2 * Math.log(Math.sqrt(r * r + rm * rm));
  if (r > 50) v += IPE.c4 * Math.log(r / 50);
  return clamp(v + deepBoost(depthKm || 10, r), 1, 10);
}
export const intensitySigma = (distKm, depthKm = 10) => IPE.s1 + IPE.s2 / (1 + (Math.hypot(distKm, depthKm) / IPE.s3) ** 2);
export const MMI = ['', 'I not felt', 'II weak', 'III weak', 'IV light', 'V moderate', 'VI strong', 'VII very strong', 'VIII severe', 'IX violent', 'X extreme'];
export const mmiName = v => MMI[clamp(Math.round(v), 1, 10)];
export const mmiColor = v => ['', '#8aa0ad', '#a9c4d4', '#8fd0e6', '#73d9c0', '#b9e36b', '#f2d64b', '#f5a63c', '#ef6a35', '#dd3030', '#a3122a'][clamp(Math.round(v), 1, 10)];
// epicentral distance at which the median intensity drops to `target` (0 if never reached)
export function intensityRadius(mag, depthKm, target) {
  if (intensity(mag, 0, depthKm) < target) return 0;
  let lo = 0, hi = 3000;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; intensity(mag, m, depthKm) >= target ? lo = m : hi = m; }
  return lo;
}

/* ---------- aftershock forecast ----------
   Rate = size x depth x what this area usually does x how this very sequence is behaving, decaying with time (Omori).
   Sequences differ, so productivity follows a gamma distribution; seeing n aftershocks updates it in closed form.
   A quake inside an older, larger sequence also inherits the rest of that sequence.
   Fitted by NIGEHBAN on 2002-2016, tested once on 758 unseen M6+ mainshocks of 2017-2023 (docs/VALIDATION.md).
   The parameters live in server/data/quakes.bin; AF is filled from there. Official forecasts always take priority. */
export const AF = { A: -0.7391, al: 0.9343, p: 1.0521, c: 0.0776, r0: -1.1809, r1: 0.7436, z: [0, 35, 70, 150, 300, 700], dz: [0, -0.6209, -1.2915, -2.2974, -2.5764, -1.2448], b: 1.1459, K: 0.12 };
export const aftershockRadius = mag => Math.max(40, 2 * 10 ** (-2.44 + 0.59 * mag)); // 2 x rupture length (Wells & Coppersmith 1994)
export const interp = (x, xs, ys) => { if (x <= xs[0]) return ys[0]; for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys.at(-1); };
const omori = (t1, t2, p = AF.p, c = AF.c) => ((t2 + c) ** (1 - p) - (t1 + c) ** (1 - p)) / (1 - p);
export const completeAfter = mag => Math.max(0.02, 10 ** (mag / 2 - 5.25)); // days until catalogues list every M5+ again
/* q: { mag, depth }. ctx: local (area factor), bg (usual M5+ per day in the zone), seen (M5+ so far),
   parents [{ mag, age, share }] = earlier, larger quakes whose zone covers this one. Times in days after the quake. */
export function aftershock(q, minMag, fromDays, toDays, ctx = {}) {
  const from = Math.max(0, fromDays), f = 10 ** (-AF.b * (minMag - 5)), place = (ctx.local ?? 1) * 10 ** (AF.A + interp(q.depth ?? 10, AF.z, AF.dz)), par = ctx.parents || [];
  const own = 10 ** (AF.al * (q.mag - 6)), old = (a, b) => par.reduce((s, x) => s + 10 ** (AF.al * (x.mag - 6)) * x.share * omori(x.age + a, x.age + b) * (1 + 10 * x.age) ** -AF.K, 0);
  let r = Math.exp(AF.r0 + AF.r1 * (q.mag - 6)); if (par.length) r = 1.5;
  let mean = place * (own * omori(from, toDays) * (1 + 10 * from) ** -AF.K + old(from, toDays)); const a = Math.min(completeAfter(q.mag), from);
  if (from > a && ctx.seen != null) { const e0 = place * (own * omori(a, from) + old(a, from)); mean *= (r + ctx.seen) / (r + e0); r += ctx.seen; }
  mean *= f; const bg = (ctx.bg || 0) * (toDays - from) * f;
  return { p: 1 - Math.exp(-bg) * (r / (r + mean)) ** r, expected: mean + bg };
}
/* The previous model (version 2.0): one worldwide Reasenberg & Jones rate. Kept so the Lab can show the difference. */
const GH = [[-4.196208, 5.6421e-05], [-3.289082, 1.5674e-03], [-2.432437, 1.7366e-02], [-1.606710, 8.9418e-02], [-0.799129, 2.3246e-01], [0, 3.1826e-01], [0.799129, 2.3246e-01], [1.606710, 8.9418e-02], [2.432437, 1.7366e-02], [3.289082, 1.5674e-03], [4.196208, 5.6421e-05]];
export function aftershockV2(mag, minMag, fromDays, toDays) {
  const g = omori(Math.max(0, fromDays), toDays, 1.068, 0.01); let P = 0, W = 0;
  for (const [x, w] of GH) { P += w * (1 - Math.exp(-(10 ** (-2.621 + 0.616 * x + mag - minMag)) * g)); W += w; }
  return P / W;
}
export const brier = rows => rows.length ? rows.reduce((s, r) => s + (r.p - r.y) ** 2, 0) / rows.length : null;

/* ---------- catalogue statistics ---------- */
// b-value: "b-positive" (van der Elst 2021): uses only rises in magnitude from one quake to the next, which stay unbiased
// when small quakes are missed after a big one. In simulated catalogues with a known b it halved the error after an M7
// compared with Aki (1965). Magnitudes must be in time order. Completeness mc by maximum curvature.
export function bValue(mags, bin = 0.1) {
  if (mags.length < 50) return null;
  const h = new Map(); for (const m of mags) { const k = Math.round(m / bin); h.set(k, (h.get(k) || 0) + 1); }
  const mc = [...h].sort((x, y) => y[1] - x[1] || y[0] - x[0])[0][0] * bin, use = mags.filter(m => m > mc - bin / 2), up = [];
  for (let i = 1; i < use.length; i++) { const d = use[i] - use[i - 1]; if (d > 0.2 - bin / 2) up.push(d); }
  if (up.length < 30) return null;
  const b = Math.LOG10E / (up.reduce((s, d) => s + d, 0) / up.length - (0.2 - bin / 2)), se = b / Math.sqrt(up.length);
  return { b, se, mc: +mc.toFixed(1), n: use.length, total: mags.length, a: Math.log10(use.length) + b * mc };
}
function logGamma(z) {
  const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let x = z, y = z, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015;
  for (const c of g) s += c / ++y;
  return -t + Math.log(2.5066282746310005 * s / x);
}
// P(X >= k) for a negative binomial with the given mean and variance (Poisson when variance <= mean).
// Counts such as earthquakes and headlines cluster, so a plain Poisson test would cry wolf.
export function tailP(k, mean, variance = mean) {
  if (k <= 0) return 1;
  if (mean <= 0) return 0;
  const od = variance > mean * 1.001, r = od ? mean * mean / (variance - mean) : 0, q = od ? r / (r + mean) : 0;
  let cdf = 0;
  for (let i = 0; i < k; i++) cdf += Math.exp(od ? logGamma(i + r) - logGamma(r) - logGamma(i + 1) + r * Math.log(q) + i * Math.log(1 - q) : i * Math.log(mean) - mean - logGamma(i + 1));
  return clamp(1 - cdf, 0, 1);
}
export function meanVar(a) { const m = a.reduce((s, v) => s + v, 0) / (a.length || 1); return { mean: m, variance: a.length > 1 ? a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1) : m }; }
export function wilsonLow(k, n, z = 1.96) {
  if (!n) return 0;
  const p = k / n, d = 1 + z * z / n;
  return Math.max(0, (p + z * z / (2 * n) - z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d);
}

/* ---------- GPS interference from ADS-B ----------
   Share of aircraft reporting poor position accuracy (NACp < 8), the approach popularised by gpsjam.org, which also
   removes one bad aircraft per cell so a single faulty transponder cannot colour a cell. A cell needs 5+ aircraft. */
export function gpsCell(good, bad) {
  const n = good + bad;
  if (n < 5) return { level: 'none', pct: null, n };
  const pct = 100 * Math.max(0, bad - 1) / n;
  return { level: pct > 10 ? 'high' : pct > 2 ? 'medium' : 'low', pct, n, low95: 100 * wilsonLow(Math.max(0, bad - 1), n) };
}

/* Finds the area where poor accuracy cannot be explained by faulty aircraft: a likelihood-ratio scan over circles.
   obs = [{ id, lat, lon, bad }], several per aircraft. usual(id) -> { n, bad } = that aircraft's own record elsewhere, so a
   plane whose equipment is always poor adds nothing. Score above 9 gave no false alarm in 1,500 simulated quiet hours. */
const SCAN_R = [15, 25, 40, 60, 90, 130];
export function gpsScan(obs, usual = () => null, min = 9, most = 4) {
  const out = []; let left = obs;
  while (out.length < most) {
    const bad = left.filter(o => o.bad); if (bad.length < 3) break;
    const cs = new Map(); for (const o of bad) { const k = `${Math.round(o.lat * 18)}:${Math.round(o.lon * 18 * Math.cos(o.lat * RAD))}`; if (!cs.has(k)) cs.set(k, o); if (cs.size >= 250) break; }
    const by = new Map(); for (const o of left) { const a = by.get(o.id) || by.set(o.id, { n: 0, b: 0 }).get(o.id); a.n++; if (o.bad) a.b++; }
    let best = null;
    for (const c of cs.values()) {
      const near = []; for (const o of left) if (Math.abs(o.lat - c.lat) < 1.2) { const d = km(c.lat, c.lon, o.lat, o.lon); if (d < 130) near.push([d, o]); }
      for (const R of SCAN_R) {
        const ins = new Map(); for (const [d, o] of near) if (d < R) { const a = ins.get(o.id) || ins.set(o.id, { n: 0, b: 0 }).get(o.id); a.n++; if (o.bad) a.b++; }
        let s = 0, nb = 0, ok = 0; for (const [id, a] of ins) { const t = by.get(id), u = usual(id), no = t.n - a.n + (u?.n || 0), bo = t.b - a.b + (u?.bad || 0), p0 = clamp((bo + 0.08) / (no + 2), 0.01, 0.97), f = a.b / a.n; s += f * Math.log(0.75 / p0) + (1 - f) * Math.log(0.25 / (1 - p0)); if (f >= 0.5) { nb++; if (no - bo >= 1) ok++; } }
        if (!best || s > best.score) best = { score: s, lat: c.lat, lon: c.lon, r: R, n: ins.size, bad: nb, before: ok, ids: ins };
      }
    }
    if (!best || best.score < min || best.bad < 3) break;
    const { ids, ...z } = best; out.push(z); left = left.filter(o => !ids.has(o.id));
  }
  return out;
}
/* Position `dt` seconds ahead: speed and heading, a gentle turn that dies out (40 s) and the current acceleration.
   On real flights this cut the error of a 15-second-old position from about 2 km to 160 m (docs/ALGORITHMS.md). */
export function ahead(lat, lon, knots, track, dt, turn = 0, accel = 0) {
  const v = (knots + accel * dt / 2) * 1.852 / 3600, a = track * RAD, w = Math.abs(turn) > 0.05 ? clamp(turn, -3.5, 3.5) * 40 * (1 - Math.exp(-dt / 40)) / dt * RAD : 0;
  const n = w ? v / w * (Math.sin(a + w * dt) - Math.sin(a)) : v * dt * Math.cos(a), e = w ? -v / w * (Math.cos(a + w * dt) - Math.cos(a)) : v * dt * Math.sin(a);
  return [lat + n / 111.2, lon + e / (111.2 * Math.max(0.05, Math.cos(lat * RAD))), track + w * dt / RAD];
}

/* ---------- aircraft loitering ---------- 
   track = [[t(ms), lat, lon, heading], ...]. Sums signed heading change; two or more full turns inside a small area = circling. */
export function circling(track) {
  if (track.length < 8) return null;
  let turn = 0;
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1][3], b = track[i][3];
    if (a == null || b == null) continue;
    turn += ((b - a + 540) % 360) - 180;
  }
  let la = 0, lo = 0; for (const p of track) { la += p[1]; lo += p[2]; } la /= track.length; lo /= track.length;
  const radius = Math.max(...track.map(p => km(la, lo, p[1], p[2]))), minutes = (track.at(-1)[0] - track[0][0]) / 60000;
  const turns = Math.abs(turn) / 360;
  return turns >= 2 && radius < 40 ? { turns, radius, minutes, lat: la, lon: lo } : null;
}

export function jumpKnots(a, b) { const h = (b[0] - a[0]) / 3600000; return h > 0 ? km(a[1], a[2], b[1], b[2]) / 1.852 / h : 0; }

/* ---------- people ---------- */
// Heat index, US NWS Rothfusz regression, °C in / °C out
export function heatIndex(tC, rh) {
  const T = tC * 9 / 5 + 32;
  let hi = 0.5 * (T + 61 + (T - 68) * 1.2 + rh * 0.094);
  if ((hi + T) / 2 >= 80) {
    hi = -42.379 + 2.04901523 * T + 10.14333127 * rh - 0.22475541 * T * rh - 6.83783e-3 * T * T - 5.481717e-2 * rh * rh + 1.22874e-3 * T * T * rh + 8.5282e-4 * T * rh * rh - 1.99e-6 * T * T * rh * rh;
    if (rh < 13 && T >= 80 && T <= 112) hi -= ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(T - 95)) / 17);
    else if (rh > 85 && T >= 80 && T <= 87) hi += ((rh - 85) / 10) * ((87 - T) / 5);
  }
  return (hi - 32) * 5 / 9;
}
export const aqiName = v => v == null ? 'unknown' : v <= 50 ? 'good' : v <= 100 ? 'moderate' : v <= 150 ? 'unhealthy for sensitive groups' : v <= 200 ? 'unhealthy' : v <= 300 ? 'very unhealthy' : 'hazardous';

/* ---------- sun + satellite visibility ---------- */
export function sunAltitude(date, lat, lon) {
  const n = date / 86400000 + 2440587.5 - 2451545, g = (357.528 + 0.9856003 * n) * RAD;
  const lam = (280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, eps = (23.439 - 4e-7 * n) * RAD;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)), dec = Math.asin(Math.sin(eps) * Math.sin(lam));
  const ha = ((18.697374558 + 24.06570982441908 * n) * 15 + lon) * RAD - ra;
  return { alt: Math.asin(Math.sin(lat * RAD) * Math.sin(dec) + Math.cos(lat * RAD) * Math.cos(dec) * Math.cos(ha)) / RAD, ra, dec };
}
// sat = satellite.js namespace, rec = satrec. Returns passes above 10 degrees; visible = dark sky here and sunlit satellite.
export function passes(sat, rec, lat, lon, from = Date.now(), hours = 48) {
  const obs = { latitude: lat * RAD, longitude: lon * RAD, height: 0 }, out = []; let cur = null;
  for (let t = +from; t < +from + hours * 3600000; t += 20000) {
    const d = new Date(t), pv = sat.propagate(rec, d);
    if (!pv?.position) continue;
    const look = sat.ecfToLookAngles(obs, sat.eciToEcf(pv.position, sat.gstime(d))), el = look.elevation / RAD, az = (look.azimuth / RAD + 360) % 360;
    if (el >= 10) {
      const s = sunAltitude(d, lat, lon), u = [Math.cos(s.dec) * Math.cos(s.ra), Math.cos(s.dec) * Math.sin(s.ra), Math.sin(s.dec)], q = pv.position;
      const dot = q.x * u[0] + q.y * u[1] + q.z * u[2], perp = Math.sqrt(Math.max(0, q.x ** 2 + q.y ** 2 + q.z ** 2 - dot * dot));
      const vis = s.alt < -6 && (dot > 0 || perp > 6378);
      cur ||= { start: t, azStart: az, max: 0, visible: false };
      cur.end = t; cur.azEnd = az; if (el > cur.max) { cur.max = el; cur.peak = t; cur.azMax = az; }
      if (vis) { cur.visible = true; cur.visFrom ??= t; cur.visTo = t; }
    } else if (cur) { out.push(cur); cur = null; }
  }
  return out;
}

/* Plain arithmetic, for "2 + 2 * 3" typed to the assistant. Reads digits, brackets and + - * / ^ only; nothing is ever executed. */
export function arithmetic(text) {
  const q = String(text).replace(/[x×]/g, '*').replace(/÷/g, '/').match(/\d+(?:\.\d+)?|[-+*/^()]/g) || []; let i = 0; if (q.length > 60) return null;
  const atom = () => { const c = q[i++]; if (c === '-') return -power(); if (c === '(') { const v = sum(); return q[i++] === ')' ? v : NaN; } return c == null ? NaN : +c; };
  const power = () => { const b = atom(); if (q[i] !== '^') return b; i++; return b ** power(); };
  const product = () => { let v = power(); while (q[i] === '*' || q[i] === '/') v = q[i++] === '*' ? v * power() : v / power(); return v; };
  const sum = () => { let v = product(); while (q[i] === '+' || q[i] === '-') v = q[i++] === '+' ? v + product() : v - product(); return v; };
  const v = sum(); return i === q.length && Number.isFinite(v) ? v : null;
}
