// The watch engine: runs on the server, keeps watching with the browser closed.
//   fuse()    turns raw feeds into ranked incidents, each with its evidence and score breakdown
//   sea()     Baltic AIS (Digitraffic): ships that fell silent while neighbours were still heard, impossible jumps, meetings at sea
//   gps()     GPS interference from the navigation accuracy that aircraft broadcast
//   ledger()  writes an aftershock forecast for every large earthquake and grades it after seven days
//   push()    sends matching alert rules to a phone through ntfy.sh
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import path from 'node:path';
import { ROOT, env, get, getFirst, cached, cachedDisk, HttpError, num } from './lib.js';
import { feedRoutes } from './feeds.js';
import * as S from '../public/js/science.js';
import { CITIES, INFRA, citiesWithin, headcount, within, whereis, describe, countryName, latlon, fold } from './geo.js';
import { evaluate, cleanRule, describeRule } from './rules.js';
import { forecastContext, recurrence, history as pastQuakes, META } from './quakestats.js';
import { Silence, ALARM } from './silence.js';
import { hourly } from './solve/weather.js'; import { wbgt } from '../public/js/calc/heat.js';

const DIR = env('STATE_DIR') || path.join(ROOT, 'server/data/state'), MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const readState = (f, d) => { try { return JSON.parse(readFileSync(path.join(DIR, f + '.json'), 'utf8')); } catch { return d; } };
function writeState(f, v) { try { mkdirSync(DIR, { recursive: true }); const t = path.join(DIR, f + '.tmp'); writeFileSync(t, JSON.stringify(v)); renameSync(t, path.join(DIR, f + '.json')); } catch (e) { console.warn('state', f, e.message); } }
const feed = async (p, q = '') => (await feedRoutes['/api/' + p](new URLSearchParams(q))).data;

const mem = {
  health: {}, incidents: [], quakes: [], gdacs: [], news: [], emergencies: [], cables: null, space: null,
  nav: new Map(), navLong: new Map(), navJumps: [], big: [], official: new Map(), ships: new Map(), sea: { gaps: [], meetings: [], jumps: [], tracked: 0, since: null }, startedAt: Date.now(), fusedAt: null,
};
const use = async (name, fn) => { // records feed health so the interface can say what was NOT checked
  try { const v = await fn(); mem.health[name] = { ok: true, t: Date.now() }; return v; }
  catch (e) { mem.health[name] = { ok: false, t: mem.health[name]?.t || null, error: e.message }; return null; }
};

export const engineHooks = { readState, writeState, use };

/* ================= earthquakes: exposure, infrastructure, forecast ================= */
const fmtPop = n => n >= 1e6 ? (n / 1e6).toFixed(1) + ' million' : n >= 1e3 ? Math.round(n / 1e3) + ',000' : String(n);
const RISK = JSON.parse(readFileSync(path.join(ROOT, 'server/data/risk.json'), 'utf8')), lg = (v, a = 1000) => Math.log10(v + a) - 3;
/* Chance that a quake like this kills 1+, 10+ or 100+ people. Logistic model on size, shaking in cities, people exposed and how
   weak buildings are in that country (USGS PAGER fatality rates). Fitted on 2000-2011; on 14,630 unseen quakes of 2012-2020 it
   expected 50 events with 10+ deaths and 56 happened. All weights are positive: more people or stronger shaking never lowers it. */
export function risk(q, near) {
  const reach = Math.min(400, 30 * 10 ** (0.38 * (q.mag - 5))), c = near.filter(x => x.km <= reach), e = t => c.filter(x => x.mmi >= t).reduce((s, x) => s + x.count, 0), cc = near.length ? near.reduce((a, b) => b.km < a.km ? b : a).cc : null;
  const x = [q.mag - 5, Math.max(3, ...c.map(v => v.mmi)) - 3, lg(e(4.5)), lg(e(5.5)), lg(e(6.5)), RISK.weak[cc] ?? RISK.default], out = {};
  for (const k of ['1', '10', '100']) { const w = RISK.w[k], z = x.reduce((s, v, i) => s + v * w[i + 1], w[0]); out['p' + k] = 1 / (1 + Math.exp(-z)); if (k === '10') { out.logit = z; out.parts = [x[0] * w[1], x[1] * w[2], x[2] * w[3] + x[3] * w[4] + x[4] * w[5], x[5] * w[6]].map(v => Math.max(0, v)); } }
  out.p10 = Math.min(out.p10, out.p1); out.p100 = Math.min(out.p100, out.p10); return out;
}
/* USGS publishes a full shaking map and population count (PAGER) for significant quakes. When it exists it replaces our estimate. */
async function official(q) {
  if (!q.detail || q.mag < 5 || !(q.alert || /losspager/.test(q.types || ''))) return; const o = mem.official.get(q.id); if (o && Date.now() - o.t < (o.ok ? 30 : 10) * MIN) return;
  try {
    const d = await get(q.detail, { timeout: 15000 }), P = d.properties?.products?.losspager?.[0], url = k => P?.contents?.[k]?.url, a = url('json/exposures.json'); if (!a || !/^https:\/\/earthquake\.usgs\.gov\//.test(a)) throw new Error('no PAGER yet');
    const [ex, cs] = await Promise.all([get(a, { timeout: 15000 }), url('json/cities.json') ? get(url('json/cities.json'), { timeout: 15000 }).catch(() => []) : []]), x = ex.population_exposure?.aggregated_exposure; if (!Array.isArray(x) || x.length < 9) throw new Error('unexpected PAGER format');
    const sum = i => x.slice(i - 1).reduce((s, v) => s + (+v || 0), 0);
    mem.official.set(q.id, { ok: true, t: Date.now(), alert: P.properties?.alertlevel || q.alert, people: { light: sum(4), moderate: sum(5), strong: sum(6), veryStrong: sum(7) }, maxmmi: +P.properties?.maxmmi || null,
      cities: (Array.isArray(cs) ? cs : []).filter(c => Number.isFinite(c?.lat) && Number.isFinite(c?.lon) && Number.isFinite(c?.mmi)).map(c => ({ name: String(c.name).slice(0, 80), cc: c.ccode, country: countryName(c.ccode), lat: c.lat, lon: c.lon, pop: +c.pop || 0, km: Math.round(S.km(q.lat, q.lon, c.lat, c.lon)), mmi: +(+c.mmi).toFixed(1) })).sort((m, n) => n.mmi - m.mmi || n.pop - m.pop).slice(0, 12) });
  } catch { mem.official.set(q.id, { ok: false, t: Date.now() }); }
  if (mem.official.size > 80) mem.official.delete(mem.official.keys().next().value);
}
const around = () => { const m = new Map(mem.big.map(q => [q.id, q])); for (const q of mem.quakes) if (q.mag >= 4.95) m.set(q.id, q); return [...m.values()]; };
export function quakeImpact(q, now = Date.now()) {
  const r3 = S.intensityRadius(q.mag, q.depth, 3.5), r5 = S.intensityRadius(q.mag, q.depth, 4.5), r6 = S.intensityRadius(q.mag, q.depth, 5.5), r7 = S.intensityRadius(q.mag, q.depth, 6.5);
  const near = citiesWithin(q.lat, q.lon, Math.max(60, Math.min(r3 || 0, 1500))).map(([d, c]) => ({ name: c[0], cc: c[1], country: countryName(c[1]), lat: c[2], lon: c[3], pop: c[4], count: headcount(c), km: Math.round(d), mmi: +S.intensity(q.mag, d, q.depth).toFixed(1) }));
  const rk = q.mag >= 4.5 ? risk(q, near) : null, felt = near.filter(c => c.mmi >= 3.5), pop = t => felt.filter(c => c.mmi >= t).reduce((s, c) => s + c.count, 0);
  const inf = r => ({
    nuclear: within(INFRA.nuclear, q.lat, q.lon, r, 1, 2), power: within(INFRA.power, q.lat, q.lon, r, 1, 2),
    airports: within(INFRA.airports, q.lat, q.lon, r, 1, 2), ports: within(INFRA.ports, q.lat, q.lon, r, 1, 2),
  });
  const I = inf(r5), pack = (l, extra) => l.slice(0, 8).map(([d, x]) => ({ name: x[0], lat: x[1], lon: x[2], km: Math.round(d), mmi: +S.intensity(q.mag, d, q.depth).toFixed(1), ...(extra?.(x) || {}) }));
  const cables = q.mag >= 6 && q.depth < 70 && mem.cables && !whereis(q.lat, q.lon)
    ? mem.cables.map(c => ({ name: c.name, id: c.id, km: Math.round(Math.min(...c.coords.map(l => S.kmToLine(q.lat, q.lon, l)))) })).filter(c => c.km <= Math.max(60, r6)).sort((a, b) => a.km - b.km).slice(0, 12) : [];
  const age = Math.max(0, (now - q.time) / DAY), of = q.id && mem.official.get(q.id), O = of?.ok ? of : null; let fc = null;
  if (q.mag >= 5.5) {
    const ctx = forecastContext(q, q.id ? around() : [], now), f = m => S.aftershock(q, m, age, age + 7, ctx);
    fc = { radiusKm: Math.round(S.aftershockRadius(q.mag)), week: [5, 5.5, 6, 7].filter(m => m <= q.mag).map(m => ({ mag: m, ...f(m) })), bigger: f(q.mag).p, why: { area: +ctx.local.toFixed(2), seen: ctx.seen, expected: null, inside: ctx.parents.length > 0, deep: q.depth > 60 } };
  }
  return {
    rings: [[3.5, r3], [4.5, r5], [5.5, r6], [6.5, r7]].filter(x => x[1] > 0).map(([m, r]) => ({ mmi: m + 0.5, km: Math.round(r) })),
    cities: O?.cities.length ? O.cities : felt.sort((a, b) => b.mmi - a.mmi || b.pop - a.pop).slice(0, 12),
    maxMmi: O?.cities.length ? O.cities[0].mmi : felt.length ? Math.max(...felt.map(c => c.mmi)) : null,
    people: O ? O.people : { light: pop(3.5), moderate: pop(4.5), strong: pop(5.5), veryStrong: pop(6.5) },
    risk: rk && { p1: rk.p1, p10: rk.p10, p100: rk.p100 }, _risk: rk, official: O ? { alert: O.alert, by: 'USGS PAGER' } : null,
    infra: { nuclear: pack(I.nuclear, x => ({ reactors: x[3], mw: x[4] })), power: pack(I.power, x => ({ fuel: x[3], mw: x[4] })), airports: pack(I.airports), ports: pack(I.ports) },
    cables, offshore: !whereis(q.lat, q.lon), forecast: fc,
    note: (O ? 'People and cities: official USGS PAGER figures. Rings: NIGEHBAN estimate. ' : 'Shaking is a median estimate (Allen, Wald & Worden 2012, with a correction for deep quakes); real shaking varies by about one intensity unit. People = population of cities over 15,000 only, districts inside a larger city counted once, figures partly from older censuses. ') + 'Cable routes are schematic.',
  };
}
const QW = /quake|tremor|seismic|aftershock|tsunami|epicent|زلزل/i;
const band = s => s >= 75 ? 'critical' : s >= 50 ? 'high' : s >= 25 ? 'elevated' : 'low';
function finish(i) { // severity = sum of the listed parts, so the score can always be explained
  i.severity = Math.round(S.clamp(i.why.reduce((s, w) => s + w.points, 0), 0, 100)); i.band = band(i.severity);
  i.confidence = i.sources.length >= 3 ? 'high' : i.sources.length === 2 ? 'medium' : 'single source';
  return i;
}
function newsFor(country, re, after) { return (mem.news || []).filter(n => re.test(n.title) && n.time >= after - HOUR && (!country || n.loc?.[2] === country || fold(n.title).includes(fold(country)))).slice(0, 4).map(n => ({ title: n.title, url: n.url, domain: n.domain })); }

const PAGER = { green: [0, 34, 'deaths unlikely'], yellow: [35, 64, '1 to 99 deaths, or damage, likely'], orange: [60, 84, '100 to 999 deaths, or heavy damage, likely'], red: [80, 100, '1,000+ deaths, or extreme damage, likely'] };
function quakeIncident(q) {
  const im = quakeImpact(q), where = whereis(q.lat, q.lon)?.n || im.cities[0]?.country, why = [], k = im._risk; delete im._risk;
  // score = 75 + 11 x log-odds of ten or more deaths, so 25 is about a 1% chance, 50 about 10%, 75 about 50%
  const model = k ? S.clamp(75 + 11 * k.logit, 0, 100) : 0, floor = S.clamp((q.mag - 5.5) * 10, 0, 32), base = Math.max(model, floor), tot = k ? k.parts.reduce((a, b) => a + b, 0) : 0;
  if (model > floor && tot) {
    const T = [['Size', `M${q.mag.toFixed(1)}, ${Math.round(q.depth)} km deep`], ['Shaking in cities', im.maxMmi ? `strongest estimate ${S.mmiName(im.maxMmi)} at ${im.cities[0].name}` : 'light'], ['People exposed', `${fmtPop(im.people.strong)} at strong shaking or more, ${fmtPop(im.people.moderate)} at moderate or more`], ['Building strength', `how deadly shaking has been in ${im.cities[0]?.country || where || 'this area'} before (USGS)`]];
    let left = Math.round(base); T.forEach(([label, detail], i) => { const p = i === 3 ? left : Math.min(left, Math.round(base * k.parts[i] / tot)); left -= p; if (p > 0) why.push({ label, points: p, detail }); });
  } else why.push({ label: 'Size', points: Math.round(floor), detail: `M${q.mag.toFixed(1)}, ${Math.round(q.depth)} km deep, few or no people in strong shaking` });
  const of = im.official?.alert || q.alert, pg = PAGER[of]; if (pg) { const now = Math.round(base), v = Math.round(S.clamp(now, pg[0], pg[1])); why.push({ label: 'USGS PAGER', points: v - now, detail: `official ${of} alert: ${pg[2]}` }); }
  if (q.tsunami) why.push({ label: 'Tsunami flag', points: 10, detail: 'USGS lists this event for tsunami centres. Follow official bulletins.' });
  if (im.infra.nuclear.some(n => n.mmi >= 5)) why.push({ label: 'Nuclear site shaken', points: 5, detail: im.infra.nuclear.filter(n => n.mmi >= 5).map(n => n.name).join(', ') });
  if (im.cables.length) why.push({ label: 'Submarine cables near', points: 4, detail: `${im.cables.length} cable route${im.cables.length > 1 ? 's' : ''} within reach` });
  const news = newsFor(where, QW, q.time), g = mem.gdacs.find(g => g.type === 'EQ' && S.km(g.lat, g.lon, q.lat, q.lon) < 100 && Math.abs(new Date(g.from) - q.time) < 6 * HOUR);
  const sources = [{ name: 'USGS', url: q.url }]; if (g) sources.push({ name: `GDACS ${g.level}`, url: g.url }); if (news.length) sources.push({ name: `News (${news.length})`, url: news[0].url });
  return finish({
    id: 'q-' + q.id, kind: 'quake', title: `M${q.mag.toFixed(1)} earthquake, ${where || 'open ocean'}`, place: q.place, lat: q.lat, lon: q.lon, time: q.time, why, sources, news,
    summary: im.people.moderate ? `about ${fmtPop(im.people.moderate)} people${im.official ? '' : ' in cities'} with moderate or stronger shaking` : im.cities.length ? 'light shaking in nearby cities' : 'no city of 15,000+ in the felt area', country: where, q, impact: im,
  });
}
const REACH = { TC: 300, FL: 150, VO: 60, WF: 40, DR: 400, EQ: 100 }, GN = { EQ: 'Earthquake', TC: 'Tropical cyclone', FL: 'Flood', VO: 'Volcano', DR: 'Drought', WF: 'Wildfire' };
const GRE = { TC: /cyclone|hurricane|typhoon|storm/i, FL: /flood/i, VO: /volcan|erupt/i, WF: /wildfire|bushfire|forest fire/i, DR: /drought/i, EQ: QW };
function gdacsIncident(g) {
  const cs = citiesWithin(g.lat, g.lon, REACH[g.type] || 100), pop = cs.reduce((s, [, c]) => s + headcount(c), 0), why = [{ label: 'GDACS level', points: g.level === 'red' ? 55 : 32, detail: `${g.level} alert` }];
  if (pop > 1e4 && g.type !== 'DR') why.push({ label: 'People nearby', points: Math.round(S.clamp((Math.log10(pop) - 4) * 9, 0, 25)), detail: `${fmtPop(pop)} city residents within ${REACH[g.type]} km of the reported point` });
  const news = newsFor(g.country?.split(',')[0], GRE[g.type] || /./, new Date(g.from) - 0), sources = [{ name: 'GDACS', url: g.url }];
  if (news.length) { sources.push({ name: `News (${news.length})`, url: news[0].url }); why.push({ label: 'In the news', points: 5, detail: news[0].title }); }
  return finish({ id: 'g-' + g.id, kind: g.type.toLowerCase(), title: `${GN[g.type] || g.type}${g.name ? ': ' + g.name : ''}`, place: g.country, country: g.country?.split(',')[0], lat: g.lat, lon: g.lon, time: +new Date(g.from) || Date.now(), summary: g.severity || `${g.level} alert`, why, sources, news, cities: cs.slice(0, 8).map(([d, c]) => ({ name: c[0], country: countryName(c[1]), pop: c[4], km: Math.round(d) })), url: g.url });
}
const SQ = { 7500: 'unlawful interference', 7600: 'radio failure', 7700: 'general emergency' };

export async function fuse() {
  const [qd, qw, gd, nw, mil, sp, cb] = await Promise.all([
    use('Earthquakes (USGS)', () => feed('quakes', 'range=day&min=2.5')), use('Earthquakes, week (USGS)', () => feed('quakes', 'range=week&min=4.5')),
    use('Disaster alerts (GDACS)', () => feed('gdacs')), use('News', () => feed('news')), use('Military aircraft', () => feed('aircraft/military')),
    use('Space weather (NOAA)', () => feed('space')), use('Submarine cables', () => feed('cables')),
  ]);
  const byId = new Map([...(qw || []), ...(qd || [])].map(q => [q.id, q])); if (qd || qw) mem.quakes = [...byId.values()].sort((a, b) => b.time - a.time);
  if (gd) mem.gdacs = gd; if (nw) mem.news = nw; if (cb) mem.cables = cb.cables; if (sp) mem.space = sp;
  if (mil) noteEmergencies(mil);
  const yr = await use('Larger earthquakes, past year (USGS)', () => cachedDisk('big-year', 12 * HOUR, async () => (await usgs({ starttime: new Date(Date.now() - 365 * DAY).toISOString().slice(0, 10), minmagnitude: 5.5, orderby: 'time-asc', limit: 5000 })).features.map(f => ({ id: f.id, time: f.properties.time, mag: f.properties.mag, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], depth: f.geometry.coordinates[2] })))); if (yr) mem.big = yr;
  await Promise.all(mem.quakes.filter(q => q.mag >= 5 && Date.now() - q.time < 3 * DAY).slice(0, 12).map(official));
  const now = Date.now(), out = [];
  for (const q of mem.quakes) if ((q.mag >= 5.5 && now - q.time < 3 * DAY) || (q.mag >= 4.5 && now - q.time < DAY)) { const i = quakeIncident(q); if (i.severity >= 12 || q.mag >= 6) out.push(i); } // a large quake far from people stays on the list, with its low score
  for (const g of mem.gdacs) if (g.level !== 'green' && !(g.type === 'EQ' && out.some(i => i.kind === 'quake' && S.km(i.lat, i.lon, g.lat, g.lon) < 100))) out.push(gdacsIncident(g));
  for (const a of mem.emergencies) out.push(finish({ id: 'a-' + a.hex + a.squawk, kind: 'aircraft', title: `Aircraft ${a.flight || a.hex} squawking ${a.squawk}`, place: describe(a.lat, a.lon), lat: a.lat, lon: a.lon, time: a.t, summary: a.meaning, why: [{ label: 'Emergency code', points: a.squawk === '7500' ? 55 : a.squawk === '7700' ? 40 : 25, detail: `${a.squawk} = ${a.meaning}. Codes are sometimes set by mistake.` }], sources: [{ name: 'ADS-B', url: `https://globe.adsb.lol/?icao=${a.hex}` }], news: [] }));
  for (const z of gpsZones()) out.push(finish({ id: 'j-' + z.key, kind: 'gps', title: `GPS ${z.jumps ? 'spoofing' : 'interference'} signs, ${z.country || z.place}`, place: z.place, country: z.country, lat: z.lat, lon: z.lon, time: z.t, summary: z.jumps ? `${z.jumps} aircraft appeared to jump to the same spot: possible false GPS signals` : `${z.bad} of ${z.n} aircraft within ${z.r} km report poor position accuracy`, why: [{ label: 'Affected aircraft', points: Math.round(S.clamp(10 + Math.sqrt(z.score) * 4.5, 14, 45)), detail: `${z.bad} of ${z.n} aircraft${z.before ? `; ${z.before === z.bad ? 'all of them were' : z.before + (z.before > 1 ? ' of them were' : ' of them was')} fine before or outside this area` : ''} (evidence ${z.score.toFixed(0)}, alarm level 9)` }, ...(z.jumps ? [{ label: 'Position jumps', points: 12, detail: `${z.jumps} aircraft moved faster than any aircraft can` }] : [])], sources: [{ name: 'ADS-B navigation accuracy', url: 'https://gpsjam.org' }], news: [] }));
  for (const g of mem.sea.gaps.filter(g => g.sure).slice(0, 5)) out.push(finish({ id: 's-' + g.id, kind: 'ship', title: `${g.name || 'MMSI ' + g.id} stopped transmitting`, place: describe(g.lat, g.lon), lat: g.lat, lon: g.lon, time: g.t, summary: `silent for ${Math.round(g.silent)} min while ships around it were still heard`, why: [{ label: 'Unexplained silence', points: Math.round(8 + g.score * 30), detail: `moving at ${g.sog} kn; chance of missing it this long by accident is about 1 in ${oneIn(g.llr)}` }, ...(g.listed ? [{ label: 'On a sanctions list', points: 20, detail: 'MMSI appears in the OpenSanctions maritime list' }] : [])], sources: [{ name: 'Digitraffic AIS', url: `https://www.marinetraffic.com/en/ais/details/ships/mmsi:${g.id}` }], news: [] }));
  const kp = mem.space?.kp?.at(-1); if (kp && kp[1] >= 7) out.push(finish({ id: 'kp', kind: 'space', title: `Strong geomagnetic storm, Kp ${kp[1].toFixed(0)}`, place: 'High latitudes', lat: 65, lon: 0, time: +new Date(kp[0].replace(' ', 'T') + (kp[0].endsWith('Z') ? '' : 'Z')) || now, summary: 'GPS, HF radio and power grids can be affected; aurora possible at mid latitudes', why: [{ label: 'Planetary Kp', points: kp[1] >= 8 ? 60 : 40, detail: `Kp ${kp[1]}` }], sources: [{ name: 'NOAA SWPC', url: 'https://www.swpc.noaa.gov' }], news: [] }));
  // fires, storms and quakes that share a place reinforce one another only when they are genuinely close
  for (const i of out) i.related = out.filter(o => o !== i && S.km(o.lat, o.lon, i.lat, i.lon) < 250).map(o => o.id);
  mem.incidents = out.sort((a, b) => b.severity - a.severity || b.time - a.time).slice(0, 60); mem.fusedAt = now;
  remember(); await ledger().catch(e => console.warn('ledger', e.message)); await push().catch(e => console.warn('push', e.message));
}
export function noteEmergencies(list) {
  const now = Date.now(); mem.emergencies = mem.emergencies.filter(a => now - a.seen < 10 * MIN);
  for (const a of list) if (SQ[a[9]]) { const o = mem.emergencies.find(x => x.hex === a[0]); o ? Object.assign(o, { lat: a[2], lon: a[3], seen: now, squawk: String(a[9]), meaning: SQ[a[9]] }) : mem.emergencies.push({ hex: a[0], flight: a[1], lat: a[2], lon: a[3], type: a[7], squawk: String(a[9]), meaning: SQ[a[9]], t: now, seen: now }); }
}

/* ================= history for the time slider ================= */
let hist = readState('history', []);
function remember() {
  const ids = new Map(hist.map(h => [h.id, h])), now = Date.now();
  for (const i of mem.incidents) { const h = ids.get(i.id); h ? Object.assign(h, { last: now, severity: Math.max(h.severity, i.severity) }) : hist.push({ id: i.id, kind: i.kind, title: i.title, lat: i.lat, lon: i.lon, time: i.time, first: now, last: now, severity: i.severity, band: i.band }); }
  hist = hist.filter(h => now - h.last < 30 * DAY).slice(-3000); writeState('history', hist);
}

/* ================= GPS interference ================= */
const REGIONS = [['Eastern Mediterranean', 33.5, 34.5], ['Black Sea', 43.5, 34], ['Baltic, Kaliningrad', 55.5, 20.5], ['Gulf of Finland', 60, 26.5], ['Persian Gulf', 26.5, 52], ['Strait of Hormuz', 26, 57.5], ['Iraq', 33, 44.5], ['Türkiye', 38.5, 36], ['Karachi', 25.5, 66.5], ['Lahore', 31.5, 73.5], ['Red Sea', 19, 39], ['Korea', 37.5, 127], ['Myanmar', 21, 96], ['Romania, Moldova', 45.5, 27.5], ['Arabia', 24.5, 46.5]];
let gi = 0;
const cellKey = (la, lo) => `${Math.floor(la)}:${Math.floor(lo / 1.5)}`;
export function noteNav(list, now = Date.now()) {
  for (const a of list) {
    if (a.lat == null || a.nac_p == null || a.alt_baro === 'ground' || (a.type && !/^adsb/.test(a.type)) || (a.seen_pos ?? 0) > 60) continue;
    let o = mem.nav.get(a.hex); if (!o) mem.nav.set(a.hex, o = []); const l = o.at(-1); if (l && now - l.t < 60000) continue;
    if (l && now - l.t < 15 * MIN) { const kn = S.jumpKnots([l.t, l.lat, l.lon], [now, a.lat, a.lon]), d = S.km(l.lat, l.lon, a.lat, a.lon); if (d > 40 && kn > Math.max(1300, 2 * (a.gs || 450) + 300)) mem.navJumps.push({ hex: a.hex, flight: (a.flight || '').trim(), t: now, lat: a.lat, lon: a.lon, from: [l.lat, l.lon], km: Math.round(d) }); }
    o.push({ t: now, lat: a.lat, lon: a.lon, bad: a.nac_p < 8 });
  }
}
function navSweep(now) { // observations older than an hour move into the aircraft's long record
  for (const [h, o] of mem.nav) { while (o.length && now - o[0].t > HOUR) { const x = o.shift(), u = mem.navLong.get(h) || { n: 0, bad: 0 }; u.n = Math.min(60, u.n + 1); u.bad = Math.min(u.n, u.bad + (x.bad ? 1 : 0)); u.t = now; mem.navLong.set(h, u); } if (!o.length) mem.nav.delete(h); }
  if (mem.navLong.size > 60000) for (const [h, u] of mem.navLong) if (now - u.t > 2 * DAY) mem.navLong.delete(h);
  mem.navJumps = mem.navJumps.filter(j => now - j.t < 2 * HOUR).slice(-400);
}
async function gps() {
  const [, la, lo] = REGIONS[gi++ % REGIONS.length];
  await use('Aircraft navigation accuracy', async () => { const j = await getFirst([`https://api.adsb.lol/v2/point/${la}/${lo}/250`, `https://api.airplanes.live/v2/point/${la}/${lo}/250`], { timeout: 12000 }); noteNav(j.ac || j.aircraft || []); });
}
let gz = { t: 0, z: [] };
function gpsZones(now = Date.now()) { // where poor accuracy is not explained by faulty aircraft (likelihood scan, see science.js)
  if (now - gz.t < 45000) return gz.z; navSweep(now); const G = new Map();
  for (const [id, o] of mem.nav) for (const x of o) { const r = REGIONS.findIndex(q => S.km(q[1], q[2], x.lat, x.lon) < 480), k = r >= 0 ? 'r' + r : `${Math.floor(x.lat / 8)}:${Math.floor(x.lon / 8)}`; G.has(k) ? G.get(k).push({ id, ...x }) : G.set(k, [{ id, ...x }]); }
  const z = []; for (const obs of G.values()) for (const c of S.gpsScan(obs, id => mem.navLong.get(id))) if (!z.some(o => S.km(o.lat, o.lon, c.lat, c.lon) < o.r + c.r)) z.push(c);
  const J = mem.navJumps.filter(j => now - j.t < HOUR), used = new Set(); // several aircraft "teleporting" to one spot is the mark of false GPS signals
  for (const j of J) { if (used.has(j.hex)) continue; const same = J.filter(x => S.km(x.lat, x.lon, j.lat, j.lon) < 40), ids = new Set(same.map(x => x.hex)); if (ids.size < 3) continue; ids.forEach(h => used.add(h)); const near = z.find(o => S.km(o.lat, o.lon, j.lat, j.lon) < 200); near ? near.jumps = ids.size : z.push({ lat: j.lat, lon: j.lon, r: 40, n: ids.size, bad: ids.size, score: 9 + ids.size, jumps: ids.size }); }
  gz = { t: now, z: z.sort((a, b) => b.score - a.score).slice(0, 12).map(c => ({ ...c, lat: +c.lat.toFixed(2), lon: +c.lon.toFixed(2), score: +c.score.toFixed(1), key: cellKey(c.lat, c.lon), pct: 100 * c.bad / c.n, t: now, place: describe(c.lat, c.lon), country: whereis(c.lat, c.lon)?.n })) }; return gz.z;
}
function gpsCells(now = Date.now()) { // one-degree summary for the map; "high" only where the scan agrees
  const C = new Map(), z = gpsZones(now), out = [];
  for (const [id, o] of mem.nav) for (const x of o) { if (now - x.t > HOUR) continue; const k = cellKey(x.lat, x.lon); let c = C.get(k); if (!c) C.set(k, c = { a: new Map(), t: 0 }); c.a.set(id, c.a.get(id) || x.bad); c.t = Math.max(c.t, x.t); }
  for (const [k, c] of C) {
    const bad = [...c.a.values()].filter(Boolean).length, r = S.gpsCell(c.a.size - bad, bad); if (r.level === 'none') continue; const [a, b] = k.split(':').map(Number), lat = a + 0.5, lon = b * 1.5 + 0.75;
    if (r.level === 'high' && !z.some(q => S.km(q.lat, q.lon, lat, lon) < q.r + 70)) r.level = 'medium';
    out.push({ key: k, lat, lon, box: [a, b * 1.5, a + 1, b * 1.5 + 1.5], bad, t: c.t, ...r });
  }
  return out;
}

/* ================= sea watch ================= */
const oneIn = l => l > 11 ? 'tens of thousands' : Math.round(Math.exp(l) / 100) * 100 || 100, quiet = new Silence();
{ const m = readState('reception', null); if (m?.hit) { quiet.hit = new Map(m.hit); quiet.tot = new Map(m.tot); } } let savedMap = Date.now();
const BALTIC = (la, lo) => la > 57.6 && la < 65.6 && lo > 17.2 && lo < 29.5; // inside the well-received part of the Finnish network
let listed = null;
async function sanctioned() {
  if (listed) return listed;
  try {
    const ids = await cachedDisk('sanctioned-mmsi', 24 * HOUR, async () => {
      const t = await get('https://data.opensanctions.org/datasets/latest/maritime/maritime.csv', { type: 'text', timeout: 60000 });
      const rows = t.split('\n'), h = rows[0].split(',').map(x => x.replace(/"/g, '').trim()), im = h.indexOf('mmsi'), ir = h.indexOf('risk'); if (im < 0 || ir < 0) throw new Error('format changed');
      const out = []; for (const r of rows.slice(1)) { const c = (r.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || []).map(x => x.replace(/,$/, '').replace(/^"|"$/g, '')); if ((c[ir] || '').split(';').includes('sanction')) /* the file also lists ships that only failed a port inspection: those are NOT sanctioned */ for (const m of (c[im] || '').match(/\d{9}/g) || []) out.push(m); }
      return [...new Set(out)];
    });
    mem.health['Sanctions list (OpenSanctions)'] = { ok: true, t: Date.now() }; listed = new Set(ids);
  } catch (e) { mem.health['Sanctions list (OpenSanctions)'] = { ok: false, error: e.message }; return new Set(); }
  setTimeout(() => { listed = null; }, 24 * HOUR).unref(); return listed;
}
export function noteShips(rows, now = Date.now(), stamp = null) {
  for (const r of rows) {
    const t = +new Date(r[10] || stamp || now), id = String(r[0]); if (!Number.isFinite(t) || now - t > 12 * HOUR) continue;
    let v = mem.ships.get(id); if (!v) mem.ships.set(id, v = { id, hist: [], first: now });
    if (v.t && t <= v.t) continue;
    if (v.hist.length) { const p = v.hist.at(-1), kn = S.jumpKnots(p, [t, r[2], r[3]]), d = S.km(p[1], p[2], r[2], r[3]); if (kn > 80 && d > 10 && !String(id).startsWith('111')) mem.sea.jumps.unshift({ id, name: r[1], lat: r[2], lon: r[3], from: [p[1], p[2]], km: Math.round(d), kn: Math.round(kn), t }); }
    Object.assign(v, { t, lat: r[2], lon: r[3], sog: r[4], cog: r[5], type: r[7], nav: r[9], name: r[1] || v.name }); v.hist.push([t, r[2], r[3], r[4]]); if (v.hist.length > 30) v.hist.shift();
    const k = v.trk ||= [], l = k.at(-1), sec = Math.round(t / 1000); if (r[4] != null && !(l && sec - l[0] < 270)) { if (l && sec - l[0] > 5400) k.length = 0; k.push([sec, r[2], r[3], Math.min(40, Math.max(0, r[4])), r[5] ?? 0]); if (k.length > 96) k.shift(); }
  }
}
export function analyseSea(list, now = Date.now(), area = BALTIC) {
  const all = [...mem.ships.values()], fresh = all.filter(v => now - v.t < 15 * MIN);
  if (area !== quiet.area) quiet.area = area; quiet.observe(all.map(v => ({ id: v.id, t: v.t, lat: v.lat, lon: v.lon, sog: v.sog ?? 0, cog: v.cog ?? 0 })), now);
  mem.sea.gaps = quiet.silent(now).map(g => { const v = mem.ships.get(g.id); return v && area(v.lat, v.lon) && !(v.type === 37 || v.type === 36) && !within(INFRA.ports, v.lat, v.lon, 8, 1, 2).length && { ...g, name: v.name, type: v.type, listed: list.has(v.id), sure: g.llr >= ALARM }; }).filter(Boolean).sort((a, b) => b.listed - a.listed || b.llr - a.llr).slice(0, 40);
  // two ships nearly stopped side by side, away from port, both seen that way for 30+ minutes
  const slow = fresh.filter(v => v.sog < 1.5 && ![31, 32, 50, 52, 53, 54, 51, 36, 37, 30].includes(v.type) && v.type >= 60 && v.hist.length >= 4 && v.hist.slice(-4).every(h => h[3] < 2) && v.t - v.hist.at(-4)[0] >= 30 * MIN), meet = [];
  for (let i = 0; i < slow.length; i++) for (let k = i + 1; k < slow.length; k++) { const a = slow[i], b = slow[k]; if (Math.abs(a.lat - b.lat) > 0.01) continue; const d = S.km(a.lat, a.lon, b.lat, b.lon); if (d < 0.5 && !within(INFRA.ports, a.lat, a.lon, 12, 1, 2).length) meet.push({ a: { id: a.id, name: a.name }, b: { id: b.id, name: b.name }, m: Math.round(d * 1000), lat: a.lat, lon: a.lon, t: a.t, listed: list.has(a.id) || list.has(b.id) }); }
  if (now - savedMap > HOUR) { savedMap = now; writeState('reception', { hit: [...quiet.hit].map(([k, v]) => [k, +v.toFixed(1)]), tot: [...quiet.tot].map(([k, v]) => [k, +v.toFixed(1)]) }); }
  mem.sea.meetings = meet.slice(0, 40); mem.sea.jumps = mem.sea.jumps.filter(j => now - j.t < DAY).slice(0, 40);
  mem.sea.tracked = all.length; mem.sea.listed = fresh.filter(v => list.has(v.id)).map(v => ({ id: v.id, name: v.name, lat: v.lat, lon: v.lon, sog: v.sog, t: v.t })).slice(0, 60); mem.sea.since ||= now; mem.sea.updated = now;
  for (const [k, v] of mem.ships) if (now - v.t > 13 * HOUR) mem.ships.delete(k);
  return mem.sea;
}
async function sea() { const rows = await use('Baltic ships (Digitraffic)', () => feed('ships/baltic')); if (rows) { noteShips(rows); analyseSea(await sanctioned()); } }

/* ================= forecast ledger: issue, wait, grade ================= */
let led = readState('ledger', []);
const usgs = q => get('https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&' + new URLSearchParams(q), { timeout: 40000 });
const TARGET = 5;
export async function ledger(now = Date.now(), fetchCount = async e => (await usgs({ starttime: new Date(e.from).toISOString(), endtime: new Date(e.to).toISOString(), minmagnitude: e.target || 5.5, latitude: e.lat, longitude: e.lon, maxradiuskm: Math.round(e.r), limit: 200 })).features.length) {
  let dirty = false;
  for (const q of mem.quakes) if (q.mag >= 6 && now - q.time < 2 * DAY && !led.some(e => e.id === q.id)) {
    if (led.some(e => e.mag >= q.mag && now - e.t0 < 180 * DAY && S.km(e.lat, e.lon, q.lat, q.lon) < S.aftershockRadius(e.mag))) continue; // an aftershock itself
    const d = (now - q.time) / DAY; led.push({ id: q.id, place: q.place, mag: q.mag, lat: q.lat, lon: q.lon, r: S.aftershockRadius(q.mag), t0: q.time, from: now, to: now + 7 * DAY, target: TARGET, model: '2.1', p: S.aftershock(q, TARGET, d, d + 7, forecastContext(q, around(), now)).p, old: S.aftershockV2(q.mag, TARGET, d, d + 7), y: null }); dirty = true;
  }
  for (const e of led) if (e.y == null && now > e.to + 6 * HOUR) { e.n = await fetchCount(e); e.y = e.n > 0 ? 1 : 0; dirty = true; }
  if (dirty) { led = led.slice(-1000); writeState('ledger', led); }
  return led;
}
// The test anyone can repeat: every M6+ mainshock since the model was finished (January 2024 to today), straight from USGS.
const FROZEN = Date.UTC(2024, 0, 8);
async function backtest() {
  const data = await cachedDisk('backtest21', 7 * DAY, async () => {
    const j = await usgs({ starttime: '2023-06-01', minmagnitude: 5, orderby: 'time-asc', limit: 20000 });
    return j.features.filter(f => f.properties.type === 'earthquake').map(f => ({ id: f.id, time: f.properties.time, mag: f.properties.mag, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], depth: f.geometry.coordinates[2] }));
  });
  return { data: gradeCatalogue(data, FROZEN, Date.now() - 8 * DAY), maxAge: 3600 };
}
export function gradeCatalogue(ev, start, end, minMag = 6) {
  const rows = [], within7 = (q, i, from) => { let n = 0; const r = S.aftershockRadius(q.mag); for (let k = i + 1; k < ev.length && ev[k].time - q.time <= (from + 7) * DAY; k++) if (ev[k].time - q.time > from * DAY && ev[k].mag >= TARGET - 0.05 && S.km(ev[k].lat, ev[k].lon, q.lat, q.lon) < r) n++; return n; };
  ev.forEach((q, i) => {
    if (q.mag < minMag - 0.05 || q.time < start || q.time > end) return; const t0 = q.time - 180 * DAY; let a = i; while (a > 0 && ev[a - 1].time >= t0) a--;
    for (let k = i - 1; k >= a; k--) if (ev[k].mag >= q.mag && S.km(ev[k].lat, ev[k].lon, q.lat, q.lon) < S.aftershockRadius(ev[k].mag)) return; // a mainshock only
    const ctx = forecastContext(q, [], q.time); rows.push({ p: S.aftershock(q, TARGET, 0, 7, ctx).p, old: S.aftershockV2(q.mag, TARGET, 0, 7), y: within7(q, i, 0) ? 1 : 0 });
  });
  const base = 0.41, b = S.brier(rows), b2 = S.brier(rows.map(r => ({ p: r.old, y: r.y }))), b0 = S.brier(rows.map(r => ({ p: base, y: r.y }))); // 0.41 = how often it happened in 2017-2023, known beforehand
  const bins = [[0, .1], [.1, .25], [.25, .45], [.45, .7], [.7, 1.01]].map(([a, c]) => { const s = rows.filter(r => r.p >= a && r.p < c); return { from: a, to: Math.min(1, c), n: s.length, forecast: s.length ? s.reduce((x, r) => x + r.p, 0) / s.length : null, observed: s.length ? s.reduce((x, r) => x + r.y, 0) / s.length : null }; }).filter(x => x.n);
  return { n: rows.length, target: TARGET, brier: b, old: b2, reference: b0, skill: b0 ? 1 - b / b0 : null, mean: rows.reduce((s, r) => s + r.p, 0) / (rows.length || 1), observed: rows.reduce((s, r) => s + r.y, 0) / (rows.length || 1), bins, from: start, to: end };
}
async function catalog(q) {
  const [la, lo] = latlon(q), r = Math.round(num(q.get('r') ?? 300, 20, 2000, 'r')), y = Math.round(num(q.get('years') ?? 10, 1, 50, 'years')), m = num(q.get('min') ?? 3, 0, 9, 'min');
  const data = await cached(`cat:${la.toFixed(1)}:${lo.toFixed(1)}:${r}:${y}:${m}`, 6 * HOUR, async () => {
    const j = await usgs({ starttime: new Date(Date.now() - y * 365.25 * DAY).toISOString().slice(0, 10), latitude: la.toFixed(1), longitude: lo.toFixed(1), maxradiuskm: r, minmagnitude: m, orderby: 'time-asc', limit: 20000 });
    return j.features.filter(f => f.properties.type === 'earthquake' && f.properties.mag != null).map(f => [f.properties.time, f.properties.mag, +f.geometry.coordinates[1].toFixed(2), +f.geometry.coordinates[0].toFixed(2), Math.round(f.geometry.coordinates[2])]);
  });
  return { data: { place: describe(la, lo), lat: la, lon: lo, r, years: y, min: m, events: data }, maxAge: 3600 };
}

/* ================= is this place all right? ================= */
const L = ['clear', 'note', 'caution', 'danger'];
export async function placeCheck(lat, lon) {
  const now = Date.now(), checks = [], add = (name, level, text, source) => checks.push({ name, level, status: L[level], text, source }), fail = (name, source) => checks.push({ name, level: null, status: 'not checked', text: 'Source did not answer', source });
  const la = lat.toFixed(2), lo = lon.toFixed(2);
  if (!mem.fusedAt || now - mem.fusedAt > 10 * MIN) await fuse().catch(() => {});
  const [wx, aq, rv, hr] = await Promise.all([
    use('Weather (Open-Meteo)', () => feed('weather', `lat=${la}&lon=${lo}`)),
    use('Air quality (Open-Meteo)', () => cached(`aq:${la}:${lo}`, 30 * MIN, () => get(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${la}&longitude=${lo}&current=us_aqi,pm2_5,pm10`))),
    use('River flow (Open-Meteo, GloFAS)', () => cached(`rv:${la}:${lo}`, 6 * HOUR, () => get(`https://flood-api.open-meteo.com/v1/flood?latitude=${la}&longitude=${lo}&daily=river_discharge&past_days=60&forecast_days=7`))),
    use('Hourly weather (Open-Meteo)', () => hourly(+(+la).toFixed(3), +(+lo).toFixed(3))),
  ]);
  if (mem.health['Earthquakes (USGS)']?.ok) {
    const f = mem.quakes.filter(q => now - q.time < DAY).map(q => ({ q, d: S.km(lat, lon, q.lat, q.lon) })).map(x => ({ ...x, m: S.intensity(x.q.mag, x.d, x.q.depth) })).filter(x => x.m >= 2.5 && x.q.mag >= 2.5).sort((a, b) => b.m - a.m)[0];
    f ? add('Earthquakes', f.m >= 6.5 ? 3 : f.m >= 5 ? 2 : f.m >= 3.5 ? 1 : 0, `Strongest shaking here in 24 h: about ${S.mmiName(f.m)}, from M${f.q.mag.toFixed(1)} ${Math.round(f.d)} km away`, 'USGS') : add('Earthquakes', 0, 'No earthquake in the last 24 h strong enough to feel here', 'USGS');
  } else fail('Earthquakes', 'USGS');
  if (mem.health['Disaster alerts (GDACS)']?.ok) {
    const g = mem.gdacs.map(g => ({ g, d: S.km(lat, lon, g.lat, g.lon) })).filter(x => x.g.type !== 'EQ' && x.g.level !== 'green' && x.d < (REACH[x.g.type] || 100) * 2).sort((a, b) => (b.g.level === 'red') - (a.g.level === 'red') || a.d - b.d)[0];
    g ? add('Disaster alerts', g.g.level === 'red' ? 3 : 2, `${g.g.level.toUpperCase()} ${GN[g.g.type] || g.g.type}${g.g.name ? ' ' + g.g.name : ''}, ${Math.round(g.d)} km away`, 'GDACS') : add('Disaster alerts', 0, 'No orange or red alert near here', 'GDACS');
  } else fail('Disaster alerts', 'GDACS');
  if (wx?.current) {
    const c = wx.current, d = wx.daily, hi = S.heatIndex(c.temperature_2m, c.relative_humidity_2m), rain = Math.max(...(d.precipitation_sum || [0]).slice(0, 3).map(v => v || 0)), wind = Math.max(c.wind_speed_10m, ...(d.wind_speed_10m_max || [0]).slice(0, 2).map(v => v || 0));
    const h = Math.max(hi, c.temperature_2m); add('Heat and cold', h >= 52 ? 3 : h >= 41 || c.temperature_2m <= -20 ? 2 : h >= 32 || c.temperature_2m <= -5 ? 1 : 0, `${Math.round(c.temperature_2m)} °C, feels like ${Math.round(h >= 27 ? h : c.apparent_temperature)} °C`, 'Open-Meteo, NWS heat index');
    add('Rain', rain >= 100 ? 3 : rain >= 50 ? 2 : rain >= 20 ? 1 : 0, rain >= 1 ? `Up to ${Math.round(rain)} mm in one day over the next 3 days` : 'No significant rain in the next 3 days', 'Open-Meteo');
    add('Wind', wind >= 100 ? 3 : wind >= 65 ? 2 : wind >= 45 ? 1 : 0, `Up to ${Math.round(wind)} km/h today and tomorrow`, 'Open-Meteo');
  } else { fail('Heat and cold', 'Open-Meteo'); fail('Rain', 'Open-Meteo'); fail('Wind', 'Open-Meteo'); }
  const a = aq?.current?.us_aqi; a != null ? add('Air quality', a > 200 ? 3 : a > 150 ? 2 : a > 100 ? 1 : 0, `US AQI ${Math.round(a)}, ${S.aqiName(a)} (PM2.5 ${Math.round(aq.current.pm2_5)} µg/m³, model estimate)`, 'Open-Meteo, CAMS') : fail('Air quality', 'Open-Meteo, CAMS');
  const rd = rv?.daily?.river_discharge?.filter(v => v != null);
  if (rd?.length > 30) { const past = rd.slice(0, -7).sort((x, y) => x - y), med = past[past.length >> 1], mx = Math.max(...rd.slice(-7)), k = med > 0 ? mx / med : 1; add('River flow', mx < 50 ? 0 : k >= 8 ? 3 : k >= 4 ? 2 : k >= 2 ? 1 : 0, mx < 5 ? 'No significant river in this 5 km cell' : `Forecast peak ${Math.round(mx)} m³/s, ${k.toFixed(1)}× the 60-day median`, 'Open-Meteo, GloFAS'); } else fail('River flow', 'Open-Meteo, GloFAS');
  if (hr?.t) { // the next 36 hours, hour by hour
    const ix = hr.t.map((t, i) => i).filter(i => hr.t[i] > now - HOUR && hr.t[i] < now + 36 * HOUR), at = i => new Date(hr.t[i] + hr.off).toISOString().slice(11, 16), day = i => new Date(hr.t[i] + hr.off).getUTCDate() === new Date(now + hr.off).getUTCDate() ? 'today' : 'tomorrow', lowI = ix.reduce((a, i) => hr.temp[i] < hr.temp[a] ? i : a, ix[0]), fogI = ix.filter(i => hr.vis[i] != null && hr.vis[i] < 1000), st = ix.filter(i => hr.code[i] >= 95), wb = ix.map(i => [wbgt({ t: hr.t[i] - 18e5, lat, lon, temp: hr.temp[i], rh: hr.rh[i], u: hr.wind[i] / 3.6, ghi: hr.ghi[i] || 0, p: hr.p[i] || 1010 }).wbgt, i]).sort((a, b) => b[0] - a[0])[0];
    if (hr.temp[lowI] <= 6) add('Frost', hr.temp[lowI] <= -2 ? 2 : hr.temp[lowI] <= 2 ? 2 : 1, `Down to ${Math.round(hr.temp[lowI])} °C at ${at(lowI)} ${day(lowI)}${hr.temp[lowI] <= 2 ? ': frost can form on the ground' : ''}`, 'Open-Meteo'); if (wb && wb[0] >= 25) add('Heat for work', wb[0] >= 32 ? 3 : wb[0] >= 30 ? 2 : wb[0] >= 28 ? 1 : 0, `Heat stress index (WBGT) up to ${wb[0].toFixed(0)} °C at ${at(wb[1])} ${day(wb[1])}`, 'Open-Meteo, Liljegren method');
    add('Fog', fogI.length ? hr.vis[fogI[0]] < 200 || fogI.length >= 4 && Math.min(...fogI.map(i => hr.vis[i])) < 300 ? 3 : 2 : 0, fogI.length ? `Visibility under 1 km from ${at(fogI[0])} ${day(fogI[0])}, lowest ${Math.round(Math.min(...fogI.map(i => hr.vis[i])))} m` : 'No fog expected in the next day and a half', 'Open-Meteo'); add('Thunderstorms', st.length ? hr.code[st[0]] >= 96 ? 3 : 2 : 0, st.length ? `Possible from ${at(st[0])} ${day(st[0])}${st.some(i => hr.code[i] >= 96) ? ', hail possible' : ''}` : 'None expected in the next day and a half', 'Open-Meteo');
  } else { fail('Fog', 'Open-Meteo'); fail('Thunderstorms', 'Open-Meteo'); }
  const cell = gpsCells().find(c => lat >= c.box[0] && lat < c.box[2] && lon >= c.box[1] && lon < c.box[3]); if (cell) add('GPS reliability', cell.level === 'high' ? 1 : 0, `${cell.bad} of ${cell.n} aircraft overhead report poor position accuracy`, 'ADS-B');
  const done = checks.filter(c => c.level != null), level = Math.max(0, ...done.map(c => c.level));
  return { lat, lon, where: describe(lat, lon), country: whereis(lat, lon)?.n || null, level, status: done.length ? L[level] : 'not checked', checked: done.length, total: checks.length, checks: checks.sort((x, y) => (y.level ?? -1) - (x.level ?? -1)), incidents: mem.incidents.map(i => ({ id: i.id, title: i.title, severity: i.severity, km: Math.round(S.km(lat, lon, i.lat, i.lon)) })).filter(i => i.km < 800).sort((x, y) => x.km - y.km).slice(0, 5), time: now, note: 'Automatic screening of public feeds. It is not an official warning service: always follow local authorities.' };
}
async function country(q) {
  const cc = (q.get('c') || '').toUpperCase(), { COUNTRIES } = await import('./geo.js'), c = COUNTRIES.find(x => x.c === cc); if (!c) throw new HttpError(404, 'unknown country');
  const inside = x => S.inPolygon(x.lat, x.lon, c.p), cy = await use('Cyber feeds', () => feed('cyber')), cb = await use('Submarine cables', () => feed('cables')), land = (cb?.landings || []).filter(l => fold(l[2]).endsWith(fold(c.n)));
  const main = CITIES.find(x => x[1] === cc), wx = main && await use('Weather (Open-Meteo)', () => feed('weather', `lat=${main[2]}&lon=${main[3]}`)), near = land.length && cb ? cb.cables.filter(k => land.some(l => k.coords.some(s => S.kmToLine(l[0], l[1], s) < 5))).map(k => k.name) : [];
  return { data: { code: cc, name: c.n, population: c.pop, cities: CITIES.filter(x => x[1] === cc).slice(0, 6).map(x => ({ name: x[0], pop: x[4], lat: x[2], lon: x[3] })), quakes: mem.quakes.filter(inside).slice(0, 10), quakesWeek: mem.quakes.filter(inside).length, incidents: mem.incidents.filter(i => i.country === c.n || inside(i)).map(i => ({ id: i.id, title: i.title, severity: i.severity })), news: mem.news.filter(n => n.loc?.[2] === c.n).slice(0, 8).map(n => ({ title: n.title, url: n.url, domain: n.domain, time: n.time })), c2: cy ? cy.c2.filter(x => x.country === cc).length : null, landings: land.map(l => l[2].split(',')[0]), cables: [...new Set(near)], nuclear: INFRA.nuclear.filter(x => S.inPolygon(x[1], x[2], c.p)).map(x => x[0]), weather: wx?.current ? { city: main[0], t: wx.current.temperature_2m, code: wx.current.weather_code } : null }, maxAge: 120 };
}

/* ================= saved watch (owner only) + phone push ================= */
let watch = readState('watch', { places: [], rules: [], topic: '' }), sent = new Set(readState('sent', []));
export function setWatch(b) {
  watch = {
    places: (Array.isArray(b.places) ? b.places : []).slice(0, 30).filter(p => Number.isFinite(p?.lat) && Number.isFinite(p?.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180).map(p => ({ name: String(p.name || 'Place').slice(0, 80), lat: p.lat, lon: p.lon })),
    rules: (Array.isArray(b.rules) ? b.rules : []).slice(0, 50).map(cleanRule).filter(Boolean), topic: /^[A-Za-z0-9_-]{6,64}$/.test(b.topic || '') ? b.topic : '',
  };
  const s = snapshot(); for (const h of evaluate(watch.rules, s)) sent.add(h.key); // do not push what was already on screen when the rule was made
  writeState('sent', [...sent].slice(-3000)); writeState('watch', watch); return watch;
}
export const getWatch = () => watch;
async function placeRules(rules) { // looks at the place itself, only for rules that need it
  const checks = new Map(); for (const r of rules) if (r.on && r.type === 'check' && checks.size < 12) { const k = `${r.lat},${r.lon}`; if (!checks.has(k)) checks.set(k, (await placeCheck(r.lat, r.lon).catch(() => null))?.checks || []); } return checks;
}
const snapshot = checks => ({ checks, quakes: mem.quakes, gdacs: mem.gdacs, incidents: mem.incidents, news: mem.news, emergencies: mem.emergencies });
export async function notify(topic, h) {
  const r = await fetch('https://ntfy.sh/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic, title: 'NIGEHBAN: ' + h.title, message: h.body || h.title, priority: 4, tags: ['eye'], ...(h.url ? { click: h.url } : {}) }), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('ntfy HTTP ' + r.status);
}
export const outlets = { list: [], send: null }; // filled by solve/connect.js: Telegram, Discord, Slack, web hooks
async function push() {
  const out = outlets.list.length > 0; if (!(watch.topic || out) || !watch.rules.length) return; let n = 0;
  for (const h of evaluate(watch.rules, snapshot(await placeRules(watch.rules)))) if (!sent.has(h.key) && n < 5) { let ok = false, err = null; if (watch.topic) try { await notify(watch.topic, h); ok = true; } catch (e) { err = e; } if (out) ok = (await outlets.send(h)) || ok; if (!ok) throw err || new Error('no outlet accepted the alert'); sent.add(h.key); n++; }
  if (n) writeState('sent', [...sent].slice(-3000));
}

const hideParts = ({ _risk, ...d }) => d;
const slim = i => { const { impact, q, ...r } = i; return { ...r, ...(q ? { mag: q.mag, depth: q.depth, forecast: impact.forecast, risk: impact.risk } : {}) }; };
export const engineRoutes = {
  '/api/incidents': async () => { if (!mem.fusedAt) await fuse(); return { data: { time: mem.fusedAt, incidents: mem.incidents.map(slim), health: mem.health, watchingSince: mem.startedAt }, maxAge: 15 }; },
  '/api/incident': q => { const i = mem.incidents.find(x => x.id === q.get('id')); if (!i) throw new HttpError(404, 'incident is no longer active'); return { data: i }; },
  '/api/impact': q => { const [lat, lon] = latlon(q), mag = num(q.get('mag'), 3, 9.6, 'mag'), depth = num(q.get('depth') ?? 10, 0, 700, 'depth'); return { data: { lat, lon, mag, depth, where: describe(lat, lon), ...hideParts(quakeImpact({ id: q.get('id') || undefined, lat, lon, mag, depth, time: Number(q.get('time')) || Date.now() })) } }; },
  '/api/place': async q => { const [a, b] = latlon(q); return { data: await placeCheck(a, b), maxAge: 60 }; },
  '/api/country': country,
  '/api/gps': () => ({ data: { zones: gpsZones(), jumps: mem.navJumps.slice(-60), cells: gpsCells(), regions: REGIONS.map(r => r[0]), windowMin: 60 }, maxAge: 20 }),
  '/api/sea': () => ({ data: mem.sea, maxAge: 20 }),
  '/api/history': () => ({ data: hist, maxAge: 60 }),
  '/api/lab/ledger': () => { const g = led.filter(e => e.y != null); return { data: { entries: led.slice().reverse(), graded: g.length, brier: S.brier(g), target: TARGET } }; },
  '/api/lab/backtest': backtest, '/api/lab/past': q => { const [a, b] = latlon(q), r = Math.round(num(q.get('r') ?? 200, 20, 800, 'r')); return { data: { place: describe(a, b), lat: a, lon: b, ...recurrence(a, b, r), big: pastQuakes(a, b, r, 6).sort((x, y) => y.mag - x.mag).slice(0, 12) }, maxAge: 86400 }; }, '/api/lab/catalog': catalog,
};
export const checkRules = async rules => { const r = (Array.isArray(rules) ? rules : []).slice(0, 50).map(cleanRule).filter(Boolean); return evaluate(r, snapshot(await placeRules(r))); };
export { cleanRule, describeRule, mem as _mem };

export function startEngine() {
  if (env('ENGINE') === 'off') return;
  const loop = (fn, ms, first) => { const run = async () => { try { await fn(); } catch (e) { console.warn('engine', fn.name, e.message); } setTimeout(run, ms).unref(); }; setTimeout(run, first).unref(); };
  loop(fuse, 2 * MIN, 500); if (env('SEA_WATCH') !== 'off') loop(sea, 2 * MIN, 6000); if (env('GPS_WATCH') !== 'off') loop(gps, 25000, 9000);
}
