import { readFileSync } from 'node:fs'; import test from 'node:test'; import assert from 'node:assert/strict'; process.env.ENGINE = 'off'; process.env.STATE_DIR = (await import('node:fs')).mkdtempSync((await import('node:os')).tmpdir() + '/ngb-'); await import('./mock.mjs');
const E = await import('../server/engine.js'); const S = await import('../public/js/science.js');
test('sea watch: finds the ship that fell silent, not the ones in a receiver outage', () => {
  const t0 = Date.now() - 100 * 60000, ship = (i, t, la = 59.5) => [1000 + i, 'S' + i, la + (i % 6) * 0.04, 23 + Math.floor(i / 6) * 0.05, 10, 90, 90, 70, '', 0, t];
  for (let k = 0; k <= 50; k++) { const t = t0 + k * 2 * 60000; E.noteShips(Array.from({ length: 30 }, (_, i) => i).filter(i => i !== 7 || k < 20).map(i => ship(i, t)), t); E.noteShips(Array.from({ length: 30 }, (_, i) => i + 100).filter(() => k < 20).map(i => ship(i, t, 62)), t); E.analyseSea(new Set(['1007']), t); }
  const r = E._mem.sea; assert.deepEqual(r.gaps.filter(g => g.sure).map(g => g.id), ['1007']); assert.equal(r.gaps[0].listed, true); assert.ok(r.gaps[0].heard >= 5);
});
test('sea watch: impossible jump', () => { const t = Date.now(); E.noteShips([[555, 'J', 59, 21, 10, 0, 0, 70, '', 0, t - 600000]], t); E.noteShips([[555, 'J', 62, 21, 10, 0, 0, 70, '', 0, t]], t); assert.ok(E._mem.sea.jumps.some(j => j.id === '555' && j.kn > 500)); });
test('forecast ledger: writes once, skips aftershocks, grades after seven days', async () => {
  const now = Date.now(), D = 864e5; E._mem.quakes = [{ id: 'L1', mag: 7, lat: 0, lon: 0, time: now - 3600e3, place: 'x' }, { id: 'L2', mag: 6.1, lat: 0.1, lon: 0, time: now - 1800e3, place: 'aftershock' }];
  let l = await E.ledger(now, async () => 2); assert.equal(l.filter(e => e.id === 'L1').length, 1); assert.equal(l.some(e => e.id === 'L2'), false); l = await E.ledger(now, async () => 2); assert.equal(l.find(e => e.id === 'L1').y, null);
  l = await E.ledger(now + 8 * D, async () => 2); assert.equal(l.find(e => e.id === 'L1').y, 1);
});
test('catalogue grading is calibrated when the world follows the model', async () => {
  const { forecastContext } = await import('../server/quakestats.js'); let s = 11; const r = () => (s = s * 16807 % 2147483647) / 2147483647, ev = [], D = 864e5;
  for (let i = 0; i < 700; i++) { const q = { id: 'g' + i, time: i * 40 * D, mag: 6 - Math.log10(r()), lat: -60 + r() * 120, lon: -180 + r() * 360, depth: r() * 60 }; ev.push(q); if (r() < S.aftershock(q, 5, 0, 7, forecastContext(q, [], q.time)).p) ev.push({ id: 'h' + i, time: q.time + 2 * D, mag: 5.2, lat: q.lat, lon: q.lon, depth: 10 }); }
  const g = E.gradeCatalogue(ev, 0, Infinity); assert.ok(g.n > 690); assert.ok(Math.abs(g.mean - g.observed) < 0.05, `${g.mean} ${g.observed}`); assert.ok(g.brier < g.old && g.skill > 0);
});
test('casualty risk equals the fitted Python model and never falls when things get worse', () => {
  const R = JSON.parse(readFileSync(new URL('./risk-reference.json', import.meta.url))), d = R.map(q => Math.abs(E.quakeImpact({ ...q, time: Date.now() }).risk.p10 - q.p10)); assert.ok(d.reduce((a, b) => a + b) / d.length < 0.01);
  const c = (mmi, count, cc = 'PK') => [{ km: 10, mmi, count, cc }], p = (m, n) => E.risk({ mag: m, depth: 10 }, n).p10; assert.ok(p(7, c(8, 1e6)) > p(7, c(6, 1e6))); assert.ok(p(7, c(8, 1e6)) > p(7, c(8, 1e4))); assert.ok(p(7.5, c(8, 1e5)) > p(6.5, c(8, 1e5))); assert.ok(p(7, c(8, 1e6, 'PK')) > p(7, c(8, 1e6, 'JP'))); const z = E.risk({ mag: 7.5, depth: 10 }, c(8, 1e6)); assert.ok(z.p1 >= z.p10 && z.p10 >= z.p100);
});
test('GPS watch: jamming, faulty aircraft and position jumps', () => {
  const t0 = Date.now() - 50 * 60000, ac = (i, k, bad) => ({ hex: 'x' + i, lat: 33 + (i % 10) * 0.3 + k * 0.03, lon: 33 + Math.floor(i / 10) * 0.45, nac_p: bad ? 4 : 10, gs: 400, type: 'adsb_icao' });
  for (let k = 0; k < 8; k++) E.noteNav(Array.from({ length: 80 }, (_, i) => { const a = ac(i, k, false); return ac(i, k, i % 20 === 0 || S.km(a.lat, a.lon, 34.2, 34.4) < 50); }), t0 + k * 6 * 60000);
  const d = E.engineRoutes['/api/gps']().data; assert.equal(d.zones.length, 1); assert.ok(S.km(d.zones[0].lat, d.zones[0].lon, 34.2, 34.4) < 35);
  const n = E._mem.navJumps.length; E.noteNav([{ hex: 'jmp', lat: 50, lon: 20, nac_p: 10, gs: 400 }], t0); E.noteNav([{ hex: 'jmp', lat: 55, lon: 20, nac_p: 10, gs: 400 }], t0 + 120000); assert.equal(E._mem.navJumps.length, n + 1);
});
test('official USGS figures replace the estimate', () => {
  E._mem.official.set('of1', { ok: true, t: Date.now(), alert: 'orange', people: { light: 9, moderate: 7, strong: 5, veryStrong: 3 }, cities: [{ name: 'Official City', cc: 'PH', country: 'Philippines', lat: 5.7, lon: 125.2, pop: 5809, km: 20, mmi: 6.9 }] });
  const d = E.quakeImpact({ id: 'of1', lat: 5.5, lon: 125, mag: 6.9, depth: 26, time: Date.now() }); assert.equal(d.people.strong, 5); assert.equal(d.cities[0].name, 'Official City'); assert.equal(d.official.alert, 'orange');
});

test('people in a district are not counted again beside their city', async () => {
  const { quakeImpact } = await import('../server/engine.js'); const { CITIES, headcount } = await import('../server/geo.js');
  const f = (n, cc) => CITIES.find(c => c[0] === n && c[1] === cc);
  assert.equal(headcount(f('Üsküdar', 'TR')), 0); assert.equal(headcount(f('Istanbul', 'TR')), f('Istanbul', 'TR')[4]); assert.ok(headcount(f('Rawalpindi', 'PK')) > 1e6 && headcount(f('Islamabad', 'PK')) > 5e5);
  const p = quakeImpact({ lat: 41.01, lon: 28.95, mag: 6, depth: 10, time: Date.now() }).people; assert.ok(p.veryStrong < 17e6, String(p.veryStrong));
});
test('place alerts: bad air at a saved place', async () => {
  const h = await E.checkRules([{ id: 'a1', type: 'check', only: 'Air quality', place: 'Karachi', lat: 24.86, lon: 67.01 }, { id: 'a2', type: 'check', only: 'Heat and cold', place: 'Karachi', lat: 24.86, lon: 67.01 }, { id: 'a3', type: 'check', only: 'nonsense', place: 'x', lat: 1, lon: 1 }]);
  assert.deepEqual(h.map(x => x.rule), ['a1']); assert.match(h[0].body, /168/);
});
