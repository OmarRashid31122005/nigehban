// Long-term dangers of a place: chance of strong shaking, tsunami, cyclones, volcanoes, and how many people live around it.
import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib'; import path from 'node:path';
import { ROOT, num, HttpError } from '../lib.js'; import * as S from '../../public/js/science.js'; import { CITIES, INFRA, describe, whereis, within, latlon } from '../geo.js'; import { passes, rate, tracks, FIRST, LAST } from '../cyclones.js';
import { loadSea, coarser, march, arrival, rowOf, colOf, TOP } from './sea.js';
const file = f => path.join(ROOT, 'server/data', f), RAD = Math.PI / 180;

/* ---------- people: 0.1 degree grid (GPWv4 2015 brought to 2025 with World Bank growth) ---------- */
let PG = null; const NX = 3600, TOPP = 83.6; const grid = () => PG ||= gunzipSync(readFileSync(file('people.gz'))); const VAL = Float64Array.from({ length: 256 }, (_, v) => v ? 10 ** ((v - 1) / 32) : 0);
export function peopleWhere(box, inside) { // box: [south, west, north, east]; inside(lat, lon) decides for 16 points in every border cell
  const g = grid(), ny = g.length / NX, r0 = Math.max(0, Math.floor((TOPP + 0.1 - box[2]) * 10)), r1 = Math.min(ny - 1, Math.ceil((TOPP + 0.1 - box[0]) * 10)), k0 = Math.floor((box[1] + 180) * 10), k1 = Math.ceil((box[3] + 180) * 10); let sum = 0;
  for (let r = r0; r <= r1; r++) for (let k = k0; k <= k1; k++) { const v = g[r * NX + ((k % NX) + NX) % NX]; if (!v) continue; const la = TOPP - r / 10, lo = k / 10 - 180; let n = 0; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (inside(la + (i + 0.5) / 40, lo + (j + 0.5) / 40)) n++; sum += VAL[v] * n / 16; }
  return sum;
}
export function peopleWithin(lat, lon, km) { const d = km / 111.2, w = Math.min(180, d / Math.max(0.05, Math.cos(Math.min(89, Math.abs(lat) + d) * RAD))); return peopleWhere([lat - d, lon - w, lat + d, lon + w], (a, b) => S.km(lat, lon, a, b) <= km); }
export function inPoly(la, lo, p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][0] > la !== p[j][0] > la && lo < (p[j][1] - p[i][1]) * (la - p[i][0]) / (p[j][0] - p[i][0]) + p[i][1]) c = !c; return c; }
export function areaKm2(p) { let a = 0; const m = p.reduce((s, x) => s + x[0], 0) / p.length, k = Math.cos(m * RAD) * 111.32; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][1] * k * p[i][0] * 111.13 - p[i][1] * k * p[j][0] * 111.13; return Math.abs(a / 2); }
function people(q) {
  const poly = (q.get('poly') || '').split(';').filter(Boolean).slice(0, 200).map(p => p.split(',').map(Number)), mid = k => poly.length > 2 ? (Math.max(...poly.map(p => p[k])) + Math.min(...poly.map(p => p[k]))) / 2 : null; // without a point, the middle of the outline
  const lat = num(q.get('lat') ?? mid(0), -90, 90, 'lat'), lon = num(q.get('lon') ?? mid(1), -180, 180, 'lon'), r = num(q.get('r') ?? 50, 1, 3000, 'r'); let n, area;
  if (poly.length > 2) { if (poly.some(p => p.length !== 2 || !p.every(Number.isFinite))) throw new HttpError(400, 'bad poly'); const a = poly.map(p => p[0]), b = poly.map(p => p[1]); if (Math.max(...a) - Math.min(...a) > 40 || Math.max(...b) - Math.min(...b) > 60) throw new HttpError(400, 'area too large'); n = peopleWhere([Math.min(...a), Math.min(...b), Math.max(...a), Math.max(...b)], (x, y) => inPoly(x, y, poly)); area = areaKm2(poly); } else { n = peopleWithin(lat, lon, r); area = Math.PI * r * r; }
  const reach = poly.length > 2 ? Math.max(...poly.map(p => S.km(lat, lon, p[0], p[1]))) : r, ok = x => poly.length <= 2 || inPoly(x[0], x[1], poly), pick = (l, a, b, f) => within(l, lat, lon, reach, a, b).filter(([, x]) => ok([x[a], x[b]])).slice(0, 12).map(([d, x]) => ({ km: Math.round(d), ...f(x) }));
  return { data: { people: n, area, where: describe(lat, lon), rough: area < 700, cities: pick(CITIES, 2, 3, c => ({ name: c[0], pop: c[4], lat: c[2], lon: c[3] })), airports: pick(INFRA.airports, 1, 2, x => ({ name: x[0] })), ports: pick(INFRA.ports, 1, 2, x => ({ name: x[0] })), power: pick(INFRA.power, 1, 2, x => ({ name: x[0], fuel: x[3], mw: x[4] })), nuclear: pick(INFRA.nuclear, 1, 2, x => ({ name: x[0] })) }, maxAge: 86400 };
}

/* ---------- chance of strong shaking in the coming years (smoothed seismicity, tested on 2013-2023) ---------- */
const A = { c0: 2.085, c1: 1.428, c2: -1.402, c4: 0.078, m1: -0.209, m2: 2.042, s1: 0.82, s2: 0.37, s3: 22.9 }, cl = (v, a, b) => Math.max(a, Math.min(b, v));
const med = (M, R, z) => { const r = Math.hypot(R, Math.max(z, 1)), rm = A.m1 + A.m2 * Math.exp(M - 5); return A.c0 + A.c1 * M + A.c2 * Math.log(Math.sqrt(r * r + rm * rm)) + (r > 50 ? A.c4 * Math.log(r / 50) : 0) + 0.7 * cl((z - 25) / 20, 0, 1) * cl((350 - z) / 150, 0, 1) * cl((320 - r) / 170, 0, 1); }, sig = (R, z) => A.s1 + A.s2 / (1 + (Math.hypot(R, z) / A.s3) ** 2);
function ncdf(x) { const t = 1 / (1 + 0.5 * Math.abs(x) / Math.SQRT2), z = Math.abs(x) / Math.SQRT2, e = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); return x >= 0 ? 1 - e / 2 : e / 2; }
let HZ = null;
function hz() {
  if (HZ) return HZ; const b = readFileSync(file('hazard.bin')), v = new DataView(b.buffer, b.byteOffset, b.length), n = v.getUint32(0, true), m = v.getUint32(4, true), T0 = v.getFloat32(8, true), per = v.getFloat32(12, true), P = new Float64Array((n + m) * 3); for (let i = 0; i < P.length; i++) P[i] = v.getInt16(16 + i * 2, true) / (i % 3 === 2 ? 1 : 100);
  const RG = [...Array(20)].map((_, i) => i * 5).concat([...Array(46)].map((_, i) => 100 + i * 20)), ZG = [5, 10, 15, 25, 35, 50, 75, 100, 150, 200, 300], f = m => 10 ** -(m - 5) * Math.exp(10 ** (1.5 * (5 - 8.5)) - 10 ** (1.5 * (m - 8.5))), MB = [...Array(36)].map((_, i) => 5.05 + i * 0.1), W = MB.map(m => f(m - 0.05) - f(m + 0.05));
  const tab = [5.5, 6.5].map(L => ZG.map(z => RG.map(r => MB.reduce((s, m, i) => s + W[i] * (1 - ncdf((L - med(m, r, z)) / sig(r, z))), 0)))), look = (t, z, R) => { let i = 0; while (i < ZG.length - 2 && z > ZG[i + 1]) i++; const j = R < 95 ? Math.floor(R / 5) : R < 100 ? 19 : Math.min(RG.length - 2, 20 + Math.floor((R - 100) / 20)), a = (z - ZG[i]) / (ZG[i + 1] - ZG[i]), c = (R - RG[j]) / (RG[j + 1] - RG[j]); return (1 - a) * ((1 - c) * t[i][j] + c * t[i][j + 1]) + a * ((1 - c) * t[i + 1][j] + c * t[i + 1][j + 1]); };
  const ring = tab.map(t => { let s = 0; for (let j = 1; j < RG.length; j++) s += (look(t, 10, RG[j]) * RG[j] + look(t, 10, RG[j - 1]) * RG[j - 1]) / 2 * (RG[j] - RG[j - 1]); return 2 * Math.PI * s; }), Q = [...Array(6)].map((_, i) => Math.sqrt(1 / (1 - (i + 0.5) / 6) ** 2 - 1)), C = [...Array(8)].map((_, i) => Math.cos((i + 0.5) * Math.PI / 4));
  return HZ = { P, n, m, T0, per, tab, look, ring, Q, C };
}
export function shaking(lat, lon) { // yearly rate of strong (VI) and very strong (VII) shaking
  const h = hz(), out = [0, 0], old = [0, 0], RR = 6371;
  for (let i = 0; i < h.n + h.m; i++) { const la = h.P[i * 3]; if (Math.abs(la - lat) > 8.2) continue; const a = Math.sin((la - lat) * RAD / 2) ** 2 + Math.cos(la * RAD) * Math.cos(lat * RAD) * Math.sin((h.P[i * 3 + 1] - lon) * RAD / 2) ** 2, D = 2 * RR * Math.sqrt(a); if (D > 900) continue; const z = h.P[i * 3 + 2], b = i < h.n ? 50 : 80, T = i < h.n ? out : old;
    for (const q of h.Q) for (const c of h.C) { const r = b * q, R = Math.min(1000, Math.sqrt(Math.max(0, D * D + r * r - 2 * D * r * c))); T[0] += h.look(h.tab[0], z, R) / 48; T[1] += h.look(h.tab[1], z, R) / 48; } }
  return [0, 1].map(k => 0.8 * 1.5 * (0.99 * out[k] / h.T0 + 0.01 * h.n / h.T0 / 5.1e8 * h.ring[k]) + 0.2 * old[k] * h.per);
}
export const chance = (rate, years) => 1 - Math.exp(-rate * years);

/* ---------- tsunami: will this quake make one, and when does it arrive ---------- */
const TS = { ts: [4.0253, -0.8577, -0.3257, -0.3957, -1.2752, 0.7054], big: [3.4969, -1.3457, -0.0246, -1.7732, -1.3594, 0.3195] }; let sea = null, sea2 = null; const theSea = () => { sea ||= loadSea(file('sea.gz')); sea2 ||= coarser(sea); return [sea, sea2]; };
export function seaAround(lat, lon) { // share of sea within 30 km, km to water deeper than 200 m
  const [s] = theSea(), r = rowOf(s, lat), k = colOf(s, lon), nx = 4320; if (r < 0 || r >= s.ny) return { share: 0, deep: 150 }; const wx = Math.floor(14 / Math.max(0.25, Math.cos(lat * RAD))); let n = 0, w = 0, d = 150;
  for (let j = Math.max(0, r - 14); j <= Math.min(s.ny - 1, r + 14); j++) for (let i = -wx; i <= wx; i++) { const x = ((k + i) % nx + nx) % nx, c = s.c[j * nx + x], lo = ((x / 12 - 180 - lon + 180) % 360 + 360) % 360 - 180, D = Math.hypot((TOP - j / 12 - lat) * 111, lo * 111 * Math.cos(lat * RAD)); if (D <= 30) { n++; if (c) w++; } if (c * c / 9.81 > 200 && D < d) d = D; }
  return { share: n ? w / n : 0, deep: d };
}
export function tsunamiChance(lat, lon, mag, depth) { const a = seaAround(lat, lon), d = cl(depth, 0, 700), x = [mag - 7, Math.log1p(d / 10), Math.max(0, d - 50) / 50, a.share, Math.min(a.deep, 150) / 50, 1], f = w => 1 / (1 + Math.exp(-w.reduce((s, v, i) => s + v * x[i], 0))), any = f(TS.ts); return { any, big: Math.min(any, f(TS.big)), inland: a.share < 0.03 && a.deep > 100, ...a }; }
function contour(m, hours) { // points where the first wave is, one ring per hour, as short line pieces for the map
  const out = []; for (const h of hours) { const L = h * 3600, seg = []; for (let y = 0; y < m.ny - 1; y += 2) for (let x = 0; x < m.nx; x += 2) { const p = (a, b) => m.T[Math.min(m.ny - 1, y + b) * m.nx + (x + a) % m.nx], v = [p(0, 0), p(2, 0), p(2, 2), p(0, 2)]; if (v.some(t => !(t < Infinity))) continue; const pt = [], E = [[0, 1, 0, 0, 1, 0], [1, 2, 2, 0, 0, 1], [3, 2, 0, 2, 1, 0], [0, 3, 0, 0, 0, 1]]; for (const [a, b, ox, oy, dx, dy] of E) if ((v[a] < L) !== (v[b] < L)) { const f = (L - v[a]) / (v[b] - v[a]) * 2; pt.push([+(TOP - (y + oy + dy * f) * m.step).toFixed(2), +((x + ox + dx * f) * m.step - 180).toFixed(2)]); } if (pt.length === 2) seg.push(pt); } out.push({ h, seg }); } return out;
}
const COAST = CITIES.filter(c => c[4] >= 100000);
export function tsunamiMap(lat, lon, mag, { rings = true, all = false } = {}) {
  const [, s] = theSea(), L = 10 ** (-2.37 + 0.57 * mag), t0 = Date.now(), m = march(s, lat, lon, { radius: Math.min(350, L) / 2 * 1000, maxHours: 24 }); if (!m) return null; const list = [];
  for (const c of COAST) { const h = arrival(m, s, c[2], c[3], 28000); if (h != null) list.push({ name: c[0], cc: c[1], lat: c[2], lon: c[3], pop: c[4], h: +(h * 1.015).toFixed(2), km: Math.round(S.km(lat, lon, c[2], c[3])) }); }
  list.sort((a, b) => a.h - b.h); return { list: all ? list : list.slice(0, 60), rings: rings ? contour(m, list[0]?.h > 6 ? [2, 4, 6, 9, 12, 15, 18, 21] : [0.5, 1, 2, 3, 4, 6, 8, 10, 12]) : null, ms: Date.now() - t0 };
}
function tsunami(q) {
  const [lat, lon] = latlon(q), mag = num(q.get('mag'), 5, 9.6, 'mag'), depth = num(q.get('depth') ?? 15, 0, 700, 'depth'), p = tsunamiChance(lat, lon, mag, depth), t = p.inland ? null : tsunamiMap(lat, lon, mag), at = q.get('at')?.split(',').map(Number); let you = null;
  if (at?.length === 2 && at.every(Number.isFinite) && !p.inland) { const [, s] = theSea(), m = march(s, lat, lon, { radius: Math.min(350, 10 ** (-2.37 + 0.57 * mag)) / 2 * 1000, maxHours: 30 }), h = m && arrival(m, s, at[0], at[1], 45000); you = h != null ? { h: +(h * 1.015).toFixed(2) } : { h: null }; }
  return { data: { lat, lon, mag, depth, where: describe(lat, lon), chance: { any: p.any, big: p.big }, inland: p.inland, ...(t || { list: [], rings: null }), you }, maxAge: 3600 };
}

/* ---------- volcanoes and cyclones ---------- */
let VO = null; export const volcanoes = () => VO ||= JSON.parse(readFileSync(file('volcanoes.json'), 'utf8')).v;
export const volcanoNear = (lat, lon, r = 300) => within(volcanoes(), lat, lon, r, 4, 5).slice(0, 6).map(([d, v]) => ({ name: v[0], type: v[1], last: v[2], country: v[3], lat: v[4], lon: v[5], km: Math.round(d) }));
export function cyclone(lat, lon) { const l = passes(lat, lon), y = LAST - FIRST + 1, r = rate(l, y), n = l.filter(p => p.d[0] <= 100); return { rate: r, years: [FIRST, LAST], near: n.sort((a, b) => b.cls - a.cls || b.year - a.year).slice(0, 8).map(p => ({ name: p.name, date: p.date, km: p.km, cls: p.cls })), count: n.length }; }
function cyclones(q) { const [lat, lon] = latlon(q), c = cyclone(lat, lon), n = passes(lat, lon).filter(p => p.d[0] <= 200).map(p => p.name + p.start), T = tracks().filter(s => n.includes(s.name + s.start)).slice(-60).map(s => ({ name: s.name, start: s.start, pts: [...s.lat].map((la, i) => [+la.toFixed(1), +s.lon[i].toFixed(1), s.cat[i]]) })); return { data: { ...c, tracks: T, where: describe(lat, lon) }, maxAge: 86400 }; }

export const hazardRoutes = { '/api/s/people': people, '/api/s/tsunami': tsunami, '/api/s/cyclones': cyclones, '/api/s/shaking': q => { const [a, b] = latlon(q), r = shaking(a, b); return { data: { where: describe(a, b), strong: r[0], veryStrong: r[1], years: Object.fromEntries([1, 10, 30, 50].map(y => [y, r.map(x => chance(x, y))])) }, maxAge: 86400 }; } };
export { whereis };
