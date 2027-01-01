// Long memory about earthquakes, offline: 8,000 past sequences (how productive is this area?) and every M5+ of 2000-2023.
// Built from the USGS catalogue by research/af_export.py (see docs/ALGORITHMS.md).
import { readFileSync } from 'node:fs'; import path from 'node:path'; import { ROOT } from './lib.js'; import * as S from '../public/js/science.js';
const buf = readFileSync(path.join(ROOT, 'server/data/quakes.bin')), ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), n = new DataView(ab).getUint32(0, true);
export const META = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, n)));
const SEQ = new Float32Array(ab, 4 + n, META.sequences * 5), Q = new Int16Array(ab, 4 + n + SEQ.byteLength, META.quakes * 4), RAD = Math.PI / 180, T0 = Date.UTC(2000, 0, 1), YEARS = META.days / 365.25;
for (const k of Object.keys(S.AF)) S.AF[k] = META[k];
// How many aftershocks do quakes around here produce, compared with the world average? Nearby sequences of similar depth count most.
export function localFactor(lat, lon, depth) {
  let a = 0, b = 0; const lz = Math.log(depth + 20), h2 = META.h * META.h, z2 = 2 * META.hz * META.hz;
  for (let i = 0; i < SEQ.length; i += 5) { if (Math.abs(SEQ[i] - lat) > 22.6) continue; const d = S.km(lat, lon, SEQ[i], SEQ[i + 1]); if (d > 2500) continue; const u = lz - Math.log(SEQ[i + 2] + 20), w = (1 + d * d / h2) ** -1.5 * Math.exp(-u * u / z2); a += w * SEQ[i + 3]; b += w * SEQ[i + 4]; }
  return (META.ur + a) / (META.ur + b);
}
export function history(lat, lon, r, min = 5) { // every M5+ within r km, 2000-2023
  const out = [], dl = r / 111;
  for (let i = 0; i < Q.length; i += 4) { const la = Q[i] / 100; if (Math.abs(la - lat) > dl) continue; const m = Math.floor(Q[i + 3] / 100) / 10; if (m < min - 0.01) continue; const lo = Q[i + 1] / 100, d = S.km(lat, lon, la, lo); if (d <= r) out.push({ lat: la, lon: lo, mag: m, depth: (Q[i + 3] % 100) * 8, time: T0 + Q[i + 2] * 864e5, km: Math.round(d) }); }
  return out;
}
export const background = (lat, lon, mag) => history(lat, lon, S.aftershockRadius(mag)).length / META.days; // M5+ per day inside the aftershock zone
export function recurrence(lat, lon, r = 200) { // "how often do big quakes happen here?"
  const h = history(lat, lon, r); return { r, years: +YEARS.toFixed(1), since: 2000, m5: h.length, m6: h.filter(q => q.mag >= 6).length, m7: h.filter(q => q.mag >= 7).length, biggest: h.sort((x, y) => y.mag - x.mag)[0] || null };
}
export const CONTEXT = { parentsFrom(list, q) { // earlier, equal or larger quakes whose zone covers this one
  return list.filter(p => p.id !== q.id && p.time < q.time && q.time - p.time < 180 * 864e5 && p.mag >= 5.5 && S.km(p.lat, p.lon, q.lat, q.lon) < S.aftershockRadius(p.mag)); } };
export function forecastContext(q, list, now = Date.now()) { // list: recent M5+ quakes (up to a year)
  const par = CONTEXT.parentsFrom(list, q), R = S.aftershockRadius(q.mag), inside = par.some(p => p.mag >= q.mag), age = (now - q.time) / 864e5, a = Math.min(S.completeAfter(q.mag), age);
  const seen = list.filter(x => x.id !== q.id && x.mag >= 4.95 && x.time > q.time + a * 864e5 && x.time <= now && S.km(x.lat, x.lon, q.lat, q.lon) < R).length;
  return { local: localFactor(q.lat, q.lon, Math.max(0, q.depth ?? 10)), bg: background(q.lat, q.lon, q.mag), seen, parents: inside ? par.map(p => ({ mag: p.mag, age: (q.time - p.time) / 864e5, share: Math.min(1, R / S.aftershockRadius(p.mag)) ** 0.75 })) : [] };
}
