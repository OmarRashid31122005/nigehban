import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import * as S from '../public/js/science.js';
const json = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const near = (a, b, t) => assert.ok(Math.abs(a - b) <= t, `${a} should be within ${t} of ${b}`);
test('distance and direction', () => { near(S.km(24.86, 67.01, 51.47, -0.45), 6331, 15); near(S.bearing(0, 0, 0, 10), 90, 0.01); const d = S.destination(24.86, 67.01, 90, 100); near(S.km(24.86, 67.01, ...d), 100, 0.01); });
test('distance to a line, also across the date line', () => { near(S.kmToLine(1, 5, [[0, 0], [10, 0]]), 111.3, 1); near(S.kmToLine(0, 180, [[179, 1], [-179, 1]]), 111.3, 1); });
test('shaking falls with distance and depth, and matches the published coefficients', () => { near(S.intensity(6, 0, 10), 2.085 + 1.428 * 6 - 1.402 * Math.log(Math.hypot(10, -0.209 + 2.042 * Math.E)), 1e-9); assert.ok(S.intensity(7, 10) > S.intensity(7, 100)); assert.ok(S.intensity(6, 10, 10) > S.intensity(6, 10, 200)); const r = S.intensityRadius(6.8, 14, 5.5); near(S.intensity(6.8, r, 14), 5.5, 0.01); assert.equal(S.intensityRadius(3, 100, 6), 0); });
test('aftershock forecast equals the fitted Python model, 25 real quakes', async () => {
  const { localFactor } = await import('../server/quakestats.js');
  for (const r of json('./aftershock-reference.json')) { near(localFactor(r.lat, r.lon, r.depth), r.local, 1e-4 * r.local); const o = []; for (const t of [0, 1]) for (const m of [5, 6]) o.push(S.aftershock({ mag: r.mag, depth: r.depth }, m, t, t + 7, { local: r.local, bg: r.bg, seen: t ? r.n1 : 0 }).p); o.forEach((v, i) => near(v, r.p[i], 2e-4)); }
  near(S.aftershockV2(7, 5.5, 0.5, 7.5), 0.272855, 1e-4);
});
test('aftershock forecast behaves sensibly', () => {
  const q = { mag: 7, depth: 10 }, p = (o = {}, m = 5, a = 1, x = q) => S.aftershock(x, m, a, a + 7, o).p;
  assert.ok(p() > p({}, 5, 10), 'falls with time'); assert.ok(p({}, 5) > p({}, 6), 'bigger is rarer'); assert.ok(p({}, 5, 1, { mag: 7, depth: 150 }) < p() / 2, 'deep quakes have fewer');
  assert.ok(p({ seen: 12 }) > p({ seen: 0 }), 'an active sequence stays active'); assert.ok(p({ local: 3 }) > p({ local: 0.4 })); assert.ok(p({ parents: [{ mag: 8, age: 2, share: 0.6 }] }) > p(), 'inherits an older sequence'); for (const v of [p({ seen: 500 }), p({ bg: 5 }), p({ local: 1e-3 })]) assert.ok(v >= 0 && v <= 1);
});
test('b-value recovers a known catalogue', () => { let s = 1; const r = () => (s = s * 16807 % 2147483647) / 2147483647, m = Array.from({ length: 6000 }, () => Math.round((2 - Math.log10(r()) / 0.9) * 10) / 10); const b = S.bValue(m); near(b.b, 0.9, 0.08); assert.equal(S.bValue(m.slice(0, 20)), null); });
test('unusual-count test', () => { near(S.tailP(5, 2), 0.05265, 1e-4); assert.ok(S.tailP(10, 3, 12) > S.tailP(10, 3)); assert.equal(S.tailP(0, 3), 1); });
test('GPS cells need five aircraft and ignore one faulty transponder', () => { assert.equal(S.gpsCell(3, 1).level, 'none'); assert.equal(S.gpsCell(9, 1).level, 'low'); assert.equal(S.gpsCell(5, 9).level, 'high'); });
test('circling aircraft', () => { const c = Array.from({ length: 40 }, (_, i) => [i * 30000, 24 + 0.05 * Math.sin(i * 0.5), 67 + 0.05 * Math.cos(i * 0.5), (360 - i * 28.6 % 360) % 360]); assert.ok(S.circling(c).turns > 2); assert.equal(S.circling(Array.from({ length: 40 }, (_, i) => [i * 30000, 24 + i * 0.1, 67, 0])), null); });
test('GPS scan: finds a jammer, ignores faulty aircraft and names the place', () => {
  let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647, obs = [], late = [];
  for (let i = 0; i < 120; i++) for (let k = 0; k < 6; k++) { const lat = 33 + (i % 12) * 0.35 + k * 0.05, lon = 33 + Math.floor(i / 12) * 0.4, faulty = i % 15 === 0; obs.push({ id: 'a' + i, lat, lon, bad: faulty }); late.push({ id: 'a' + i, lat, lon, bad: faulty || S.km(lat, lon, 34.4, 35) < 45 && r() < 0.9 }); }
  assert.deepEqual(S.gpsScan(obs), []); const z = S.gpsScan(late); assert.equal(z.length, 1); assert.ok(S.km(z[0].lat, z[0].lon, 34.4, 35) < 25); assert.ok(z[0].bad >= 5);
});
test('moving ahead: straight, turning and standing still', () => {
  const [la, lo] = S.ahead(30, 60, 360, 90, 100); near(S.km(30, 60, la, lo), 18.52, 0.1); near(la, 30, 1e-6); const t = S.ahead(30, 60, 360, 0, 30, 3); assert.ok(t[1] > 60 && t[2] > 40); assert.deepEqual(S.ahead(30, 60, 0, 0, 10).slice(0, 2), [30, 60]);
});
test('silent ship: needs neighbours that were still heard', async () => {
  const { Silence, ALARM } = await import('../server/silence.js'), M = 60000, T0 = 1e12;
  const run = quiet => { const D = new Silence(), pos = (i, k) => ({ id: 's' + i, t: T0 + k * 2 * M, lat: 59.5 + (i % 5) * 0.06, lon: 22 + Math.floor(i / 5) * 0.1 + k * 0.004, sog: 10, cog: 90 }); const cur = new Map(); for (let k = 0; k < 90; k++) { for (let i = 0; i < 25; i++) if (!quiet(i, k)) cur.set(i, pos(i, k)); D.observe([...cur.values()], T0 + k * 2 * M); } return D.silent(T0 + 89 * 2 * M, ALARM).map(x => x.id); };
  assert.deepEqual(run((i, k) => i === 7 && k > 50), ['s7'], 'one ship goes quiet'); assert.deepEqual(run((i, k) => k > 50), [], 'everyone goes quiet: a receiver fault'); assert.deepEqual(run(() => false), []); assert.deepEqual(run((i, k) => i === 7 && k > 84), [], 'ten minutes is too early to tell');
});
test('heat index matches the NWS table', () => near(S.heatIndex(35, 60), 45, 1));
test('sun altitude', () => { near(S.sunAltitude(Date.UTC(2026, 2, 20, 12, 7), 0, 0).alt, 90, 1.5); assert.ok(S.sunAltitude(Date.UTC(2026, 11, 21, 0), 51, 0).alt < -50); });
test('arithmetic', () => { for (const [q, v] of [['2+2', 4], ['2 + 3 * 4', 14], ['(2+3)*4', 20], ['2^3^2', 512], ['-3 + 5', 2], ['10/4', 2.5], ['12 x 12', 144]]) assert.equal(S.arithmetic(q), v, q); for (const q of ['2+', '(2', '1/0', '']) assert.equal(S.arithmetic(q), null, q); });
