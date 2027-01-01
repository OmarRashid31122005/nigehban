// All map layers. Each layer knows how to load its data, draw itself on the 2D map and add itself to the 3D globe.
import { $, esc, state, store, api, ago, utc, fmtNum, jitter, toast, emit, on, viewCenter, wrapLon, R } from './core.js';
import { FastCanvas } from './fast.js';
import { destination, circling, jumpKnots, mmiColor, MMI, ahead } from './science.js';

const canvas = L.canvas({ padding: 0.4, tolerance: 4 });
export const fast = new FastCanvas(), moving = new FastCanvas({ pane: 'moving' }); // moving things have their own canvas, so gliding aircraft never force a redraw of everything else
export const hit = (pt, extra) => fast.hit(pt, extra) || moving.hit(pt, extra);
const MOVERS = new Set(['sats', 'airGlobal', 'air', 'mil', 'ships']);
const nightR = L.canvas({ pane: 'night', padding: 1 });
const LIST = [];
const KM = 6371;
const div = (html, size = 16) => L.divIcon({ className: '', html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
const pop = (title, lines = [], link) => `<div class="pop"><b>${title}</b>${lines.filter(Boolean).map(l => `<div class="m">${l}</div>`).join('')}${link ? `<div style="margin-top:6px"><a href="${esc(link[0])}" target="_blank" rel="noopener">${esc(link[1])} ↗</a></div>` : ''}</div>`;

function def(o) {
  Object.assign(o, { group: L.layerGroup(), items: [], pts: [], timer: null, on: false, ok: false, opts: { ...(o.opts || {}), ...store.get('opt_' + o.id, {}) } });
  o.saveOpts = () => store.set('opt_' + o.id, o.opts);
  state.layers[o.id] = o; LIST.push(o);
  return o;
}
export const layerList = () => LIST;

/* ====================== WATCH: what NIGEHBAN itself works out ====================== */
export const bandCol = { critical: '#ff4b4b', high: '#ff8c3a', elevated: '#f2c14b', low: '#7fa394' };
const KIND = { quake: 'EQ', eq: 'EQ', tc: 'TC', fl: 'FL', vo: 'VO', wf: 'WF', dr: 'DR', aircraft: 'AIR', gps: 'GPS', ship: 'SEA', space: 'SUN' };
def({
  id: 'incidents', grp: 'Watch', name: 'Incidents', sub: 'Feeds combined and ranked, with evidence', color: '#ff8c3a', default: true, interval: 60000,
  async load() { this.data = await api('/api/incidents'); this.items = this.data.incidents; emit('incidents', this.data); },
  status() { return `${this.items.length} active`; }, timeOf: i => i.time,
  info(i) { return pop(esc(i.title), [`<span class="sev" style="--c:${bandCol[i.band]}">${i.severity}</span> ${esc(i.band)} · ${ago(i.time)}`, esc(i.summary), ...i.why.slice(0, 3).map(w => `+${w.points} ${esc(w.label)}: ${esc(w.detail)}`)]) + `<button class="btn" data-inc="${esc(i.id)}">Full analysis</button>`; },
  pts2d() { return this.items.slice().reverse().map(i => ({ lat: i.lat, lon: i.lon, k: 'badge', t: `${KIND[i.kind] || '!'} ${i.severity}`, c: bandCol[i.band], L: this, d: i, n: i.title })); },
  to3d(a) { this.items.forEach(i => { a.points.push({ lat: i.lat, lng: i.lon, alt: 0.03 + i.severity / 500, r: 0.4, color: bandCol[i.band], label: `${i.severity} · ${esc(i.title)}`, info: () => this.info(i) }); if (i.severity >= 50) a.rings.push({ lat: i.lat, lng: i.lon, max: 4, color: [255, 110, 60] }); }); },
});
const ringLine = (lat, lon, r) => Array.from({ length: 73 }, (_, i) => destination(lat, lon, i * 5, r));
def({ // drawn on demand by an analysis (shaking zones, a what-if earthquake, an aftershock zone)
  id: 'impact', grp: 'Watch', name: 'Analysis overlay', sub: 'Shaking zones of the quake you opened', color: '#f5a63c', default: false, interval: 0, volatile: true,
  async load() {}, status() { return this.data ? 'shown' : 'open an earthquake'; },
  set(d) { this.data = d; this.items = d ? d.cities || [] : []; if (d && !this.on) { const c = document.getElementById('c_impact'); if (c) c.checked = true; enable('impact', true); } else if (d) refresh(this); },
  info(c) { return pop(esc(c.name), [`Estimated intensity ${MMI[Math.round(c.mmi)]}`, `${fmtNum(c.pop, 0)} people · ${c.km} km from the epicentre`]); },
  pts2d() {
    if (!this.data) return []; const d = this.data;
    return [...d.rings.map(r => ({ ln: ringLine(d.lat, d.lon, r.km), c: mmiColor(r.mmi), o: 0.95, lw: 2, L: this, d: { name: `Intensity ${MMI[r.mmi]} zone`, mmi: r.mmi, pop: 0, km: r.km }, n: `Intensity ${MMI[r.mmi]}, about ${r.km} km` })),
      ...this.items.map(c => ({ lat: c.lat, lon: c.lon, s: Math.min(11, 3 + Math.log10(c.pop) - 3), c: mmiColor(c.mmi), w: '#06100c', L: this, d: c, n: `${c.name}: ${MMI[Math.round(c.mmi)]}` })), { lat: d.lat, lon: d.lon, k: 'badge', t: d.scenario ? 'WHAT IF' : 'M' + d.mag.toFixed(1), c: '#fff', L: this, d: { name: 'Epicentre', mmi: 1, pop: 0, km: 0 }, n: 'Epicentre' }];
  },
  draw2d() { const d = this.data; if (d) d.rings.forEach(r => L.polygon(ringLine(d.lat, d.lon, r.km).map(p => [p[0], d.lon + ((p[1] - d.lon + 540) % 360) - 180]), { stroke: false, fillColor: mmiColor(r.mmi), fillOpacity: 0.13, interactive: false }).addTo(this.group)); },
  to3d(a) { const d = this.data; if (!d) return; d.rings.forEach(r => a.paths.push({ pts: ringLine(d.lat, d.lon, r.km).map(p => [p[0], p[1], 0.004]), color: mmiColor(r.mmi), label: `Intensity ${MMI[r.mmi]}` })); a.points.push({ lat: d.lat, lng: d.lon, alt: 0.1, r: 0.35, color: '#ffffff', label: 'M' + d.mag.toFixed(1) }); this.items.forEach(c => a.points.push({ lat: c.lat, lng: c.lon, alt: 0.01, r: 0.3, color: mmiColor(c.mmi), label: `${esc(c.name)}: ${MMI[Math.round(c.mmi)]}`, info: () => this.info(c) })); },
});
def({
  id: 'places', grp: 'Watch', name: 'My places', sub: 'Home, family, office: checked for you', color: '#e9b949', default: true, interval: 0,
  async load() { this.items = store.get('places', []); }, status() { return this.items.length ? `${this.items.length} saved` : 'none yet'; },
  info(p) { return pop(esc(p.name), [`${p.lat.toFixed(3)}, ${p.lon.toFixed(3)}`]) + `<button class="btn" data-place="${esc(p.name)}">Check this place</button>`; },
  pts2d() { return this.items.map(p => ({ lat: p.lat, lon: p.lon, k: 'home', s: 8, c: '#e9b949', w: '#06100c', L: this, d: p, n: p.name })); },
  to3d(a) { this.items.forEach(p => a.points.push({ lat: p.lat, lng: p.lon, alt: 0.05, r: 0.35, color: '#e9b949', label: esc(p.name), info: () => this.info(p) })); },
});
const gpsCol = { high: '#ff4b4b', medium: '#f2c14b', low: '#2fbf83' };
def({
  id: 'gps', grp: 'Watch', name: 'GPS interference', sub: 'From position accuracy aircraft report, last hour', color: '#ff4b4b', default: false, interval: 60000,
  async load() { this.data = await api('/api/gps'); this.items = this.data.cells; emit('gps', this.data); },
  status() { const h = this.data?.zones.length || 0; return this.items.length ? `${h} zone${h === 1 ? '' : 's'}, ${this.items.length} cells` : 'collecting'; },
  info(c) { if (c.score) return pop(`GPS ${c.jumps ? 'spoofing' : 'interference'} signs: ${esc(c.place)}`, [`${c.bad} of ${c.n} aircraft within ${c.r} km report poor accuracy${c.before ? `; ${c.before} of those were fine outside this area` : ''}`, `Evidence ${c.score.toFixed(0)}, alarm level 9. ${c.jumps ? c.jumps + ' aircraft jumped to one spot.' : ''}`, 'Usually jamming. The centre is accurate to roughly 10 to 20 km.'], ['https://gpsjam.org', 'Compare with gpsjam.org']); return pop(`GPS accuracy: ${c.level === 'high' ? 'strong signs of interference' : c.level === 'medium' ? 'some degradation' : 'normal'}`, [`${c.bad} of ${c.n} aircraft reported poor accuracy (NACp below 8) in the last hour`, 'Low accuracy usually means jamming, but faulty equipment can cause it too.'], ['https://gpsjam.org', 'Compare with gpsjam.org']); },
  draw2d() { this.items.forEach(c => L.rectangle([[c.box[0], c.box[1]], [c.box[2], c.box[3]]], { stroke: c.level !== 'low', color: gpsCol[c.level], weight: 1, fillColor: gpsCol[c.level], fillOpacity: c.level === 'low' ? 0.08 : 0.2, interactive: false }).addTo(this.group)); (this.data?.zones || []).forEach(z => L.circle([z.lat, z.lon], { radius: z.r * 1000, color: '#ff4b4b', weight: 2, fillColor: '#ff4b4b', fillOpacity: 0.22, interactive: false }).addTo(this.group)); },
  pts2d() { return this.items.map(c => ({ lat: c.lat, lon: c.lon, s: c.level === 'low' ? 1.5 : 4, c: gpsCol[c.level], w: 'rgba(0,0,0,.6)', L: this, d: c, n: `${c.bad} of ${c.n} aircraft with poor GPS accuracy` })).concat((this.data?.zones || []).map(z => ({ lat: z.lat, lon: z.lon, k: 'badge', t: 'GPS ' + z.bad + '/' + z.n, c: '#ff6b5e', L: this, d: z, n: 'GPS interference: ' + z.place }))); },
  to3d(a) { this.items.filter(c => c.level !== 'low').forEach(c => a.points.push({ lat: c.lat, lng: c.lon, alt: 0.01, r: 0.6, color: gpsCol[c.level], label: `GPS: ${c.bad} of ${c.n} poor`, info: () => this.info(c) })); },
});
def({
  id: 'sea', grp: 'Watch', name: 'Unusual ships', sub: 'Baltic: silent ships, meetings at sea, position jumps', color: '#c08bff', default: false, interval: 60000,
  async load() { const d = this.data = await api('/api/sea'); this.items = [...d.gaps.map(x => ({ ...x, a: 'gap' })), ...d.meetings.map(x => ({ ...x, a: 'meet', names: [x.a, x.b].map(v => v.name || 'MMSI ' + v.id).join(' and ') })), ...d.jumps.map(x => ({ ...x, a: 'jump' })), ...(d.listed || []).filter(x => typeof x === 'object').map(x => ({ ...x, a: 'listed' }))]; emit('sea', d); },
  status() { return this.data?.tracked ? `${this.items.length} of ${this.data.tracked}` : 'collecting'; },
  info(s) {
    if (s.a === 'gap') return pop(`${esc(s.name || 'MMSI ' + s.id)} stopped transmitting`, [`Silent ${Math.round(s.silent)} min. Last seen at ${s.sog} kn`, `If it were still transmitting, each check would have had about a ${Math.round(s.chance * 100)}% chance to hear it`, s.sure ? 'A reception problem is very unlikely: other ships there are still heard.' : 'Not certain yet: it could still be poor reception.', 'This is a lead to check, not proof of intent.'], [`https://www.marinetraffic.com/en/ais/details/ships/mmsi:${s.id}`, 'MarineTraffic']);
    if (s.a === 'meet') return pop('Two ships close together at sea', [`${esc(s.names)}: ${s.m} m apart, both nearly stopped for 30+ min, away from port`, 'Can be a cargo transfer, bunkering, waiting or assistance.']);
    if (s.a === 'jump') return pop(`${esc(s.name || s.id)}: impossible movement`, [`${s.km} km at an implied ${s.kn} knots`, 'Usually a GPS fault, two ships sharing one identity, or a false position.']);
    return pop(esc(s.name || 'MMSI ' + s.id), ['Its MMSI is on a sanctions list (OpenSanctions). MMSIs can be reused, so confirm by IMO number.'], [`https://www.opensanctions.org/search/?q=${encodeURIComponent(s.name || s.id)}`, 'Search OpenSanctions']);
  },
  pts2d() { const C = { gap: '#ff4b4b', meet: '#c08bff', jump: '#f2c14b', listed: '#ff9d6b' }; return this.items.flatMap(s => { const m = { lat: s.lat, lon: s.lon, s: 6, c: C[s.a], w: '#06100c', lw: 1.5, L: this, d: s, n: { gap: 'Stopped transmitting: ', meet: 'Meeting at sea ', jump: 'Position jump: ', listed: 'Sanctions list: ' }[s.a] + (s.name || (s.a === 'meet' ? '' : s.id)) }; return s.a === 'gap' ? [{ ln: [[s.lat, s.lon], s.est], c: '#ff4b4b', o: 0.6, dash: [3, 4], L: this, d: s, n: 'Expected path if it kept its course' }, m] : [m]; }); },
  to3d(a) { this.items.forEach(s => a.points.push({ lat: s.lat, lng: s.lon, alt: 0.02, r: 0.18, color: s.a === 'gap' ? '#ff4b4b' : '#c08bff', label: esc(s.name || 'ship'), info: () => this.info(s) })); },
});

/* ====================== HAZARDS ====================== */
const qCol = m => m >= 6 ? '#ff2e4d' : m >= 4.5 ? '#ff7a3d' : m >= 2.5 ? '#ffb020' : '#e8d36a';
let seenQuakes = null;
def({
  id: 'quakes', grp: 'Hazards', name: 'Earthquakes', sub: 'USGS, live', color: '#ff4d5e', default: true, interval: 60000,
  opts: { range: 'day' },
  controls: [['range', [['hour', '1 hour'], ['day', '24 h'], ['week', '7 d M2.5+']]]],
  async load() {
    this.items = await api(`/api/quakes?range=${this.opts.range}`);
    const fresh = this.items.filter(q => q.mag >= 6 && Date.now() - q.time < 6 * 3600e3);
    if (seenQuakes) fresh.filter(q => !seenQuakes.has(q.id)).forEach(q => emit('alert', `M${q.mag.toFixed(1)} earthquake`, q.place, q.lat, q.lon));
    seenQuakes = new Set(this.items.map(q => q.id));
    emit('quakes', this.items);
  },
  status() { return `${this.items.length} quakes`; },
  info(q) { return pop(`M${q.mag.toFixed(1)} · ${esc(q.place)}`, [utc(q.time) + ' · ' + ago(q.time), `Depth ${q.depth?.toFixed(0)} km${q.felt ? ` · felt by ${q.felt}` : ''}`, q.tsunami ? '<b style="color:var(--hot)">Tsunami flag raised</b>' : '', q.alert ? `PAGER alert: ${esc(q.alert)}` : ''], [q.url, 'USGS event page']) + (q.mag >= 4 ? `<button class="btn" data-quake="${esc(q.id)}">Who is affected?</button>` : ''); }, timeOf: q => q.time,
  pts2d() { const now = Date.now(); return this.items.map(q => ({ lat: q.lat, lon: q.lon, s: Math.max(2.5, q.mag * 2.3), c: qCol(q.mag), o: now - q.time < 3600e3 ? 0.85 : 0.4, w: qCol(q.mag), L: this, d: q, n: `M${q.mag.toFixed(1)} ${q.place}` })); },
  to3d(a) {
    this.items.forEach(q => {
      a.points.push({ lat: q.lat, lng: q.lon, alt: Math.max(0.005, q.mag * 0.012), r: 0.12 + q.mag * 0.06, color: qCol(q.mag), label: `M${q.mag.toFixed(1)} ${esc(q.place)}`, info: () => this.info(q) });
      if (q.mag >= 4.5) a.rings.push({ lat: q.lat, lng: q.lon, max: q.mag * 1.2, color: [255, 77, 94] });
    });
  },
});

const gCol = l => l === 'red' ? '#ff2e4d' : l === 'orange' ? '#ff8c1a' : '#3ecf6e';
const gName = { EQ: 'Earthquake', TC: 'Tropical cyclone', FL: 'Flood', VO: 'Volcano', DR: 'Drought', WF: 'Wildfire' };
let seenGdacs = null;
def({
  id: 'gdacs', grp: 'Hazards', name: 'Disaster alerts', sub: 'GDACS red / orange / green', color: '#ff8c1a', default: true, interval: 600000,
  opts: { level: 'major' }, controls: [['level', [['major', 'Orange + red'], ['all', 'All levels']]]],
  shown() { return this.opts.level === 'all' ? this.items : this.items.filter(g => g.level !== 'green'); },
  async load() {
    this.items = await api('/api/gdacs');
    const reds = this.items.filter(g => g.level === 'red');
    if (seenGdacs) reds.filter(g => !seenGdacs.has(g.id)).forEach(g => emit('alert', `GDACS RED: ${gName[g.type] || g.type}`, g.name || g.country, g.lat, g.lon));
    seenGdacs = new Set(reds.map(g => g.id));
    emit('gdacs', this.items);
  },
  status() { const n = this.shown().length; return this.opts.level === 'all' ? `${n} alerts` : `${n} major`; },
  info(g) { return pop(`${gName[g.type] || g.type}: ${esc(g.name || g.country)}`, [`<span class="tag" style="background:${gCol(g.level)}">${esc(g.level.toUpperCase())}</span> ${esc(g.country || '')}`, esc(g.severity), g.from ? `From ${utc(g.from)}` : ''], [g.url, 'GDACS report']); }, timeOf: g => +new Date(g.from),
  pts2d() { return this.shown().map(g => ({ lat: g.lat, lon: g.lon, k: 'badge', t: g.type, c: gCol(g.level), L: this, d: g, n: `${gName[g.type] || g.type}: ${g.name || g.country}` })); },
  to3d(a) { this.shown().forEach(g => a.points.push({ lat: g.lat, lng: g.lon, alt: g.level === 'red' ? 0.12 : 0.05, r: 0.45, color: gCol(g.level), label: `${gName[g.type] || g.type}: ${esc(g.name || '')}`, info: () => this.info(g) })); },
});

const evCol = { wildfires: '#ff7a3d', severeStorms: '#3fa9ff', volcanoes: '#ff2e4d', seaLakeIce: '#bfe7ff', floods: '#4fc1c6', earthquakes: '#ff4d5e', landslides: '#c99a5b', dustHaze: '#c8b27a', snow: '#ffffff', drought: '#d9a441', tempExtremes: '#ff6bd5', manmade: '#b18cff', waterColor: '#4fc1c6' };
def({
  id: 'events', grp: 'Hazards', name: 'Natural events', sub: 'NASA EONET: fires, storms, volcanoes', color: '#ffb020', default: true, interval: 600000,
  async load() { this.items = await api('/api/events'); emit('events', this.items); },
  status() { return `${this.items.length} open`; },
  info(e) { return pop(esc(e.title), [esc(e.catTitle) + (e.mag ? ' · ' + esc(e.mag) : ''), e.date ? `Updated ${ago(e.date)}` : ''], e.src ? [e.src, `Source: ${e.srcId}`] : null); }, timeOf: e => +new Date(e.date),
  pts2d() {
    const tracks = this.items.filter(e => e.track).map(e => ({ ln: e.track, c: evCol[e.cat] || '#ffb020', o: 0.7, lw: 1.6, L: this, d: e, n: e.title }));
    return tracks.concat(this.items.map(e => { const c = evCol[e.cat] || '#ffb020'; return { lat: e.lat, lon: e.lon, s: 5.5, c, o: 0.3, w: c, wo: 1, lw: 1.8, dash: [3, 2], L: this, d: e, n: e.title }; }));
  },
  to3d(a) {
    this.items.forEach(e => {
      const c = evCol[e.cat] || '#ffb020';
      a.points.push({ lat: e.lat, lng: e.lon, alt: 0.03, r: 0.3, color: c, label: esc(e.title), info: () => this.info(e) });
      if (e.track) a.paths.push({ pts: e.track, color: c, label: esc(e.title) });
    });
  },
});

def({
  id: 'fires', grp: 'Hazards', name: 'Active fires', sub: 'NASA FIRMS VIIRS, 24 h (free key)', color: '#ff5a1f', default: true, interval: 1800000, needs: 'firms',
  async load() { this.items = await api('/api/fires'); },
  status() { return `${this.items.length} hotspots`; },
  info(f) { return pop(`Fire hotspot · ${fmtNum(f[2], 1)} MW`, [`Detected ${esc(f[3])} ${esc(String(f[4]).padStart(4, '0'))} UTC`, `Confidence: ${esc(f[5])}`, `${f[0].toFixed(3)}, ${f[1].toFixed(3)}`]); },
  pts2d() { return this.items.map(f => ({ lat: f[0], lon: f[1], s: Math.min(6, 1.4 + Math.sqrt(f[2]) / 3.5), c: f[2] > 100 ? '#ff2e1f' : '#ff8c1a', o: 0.8, L: this, d: f, n: `Fire ${Math.round(f[2])} MW` })); },
  to3d(a) { a.particles.push({ color: '#ff6a1f', size: 2.5, list: this.items.map(f => ({ lat: f[0], lng: f[1], alt: 0.002, label: `Fire ${fmtNum(f[2], 0)} MW`, info: () => this.info(f) })) }); },
});

/* ====================== AIR ====================== */
const EMERG = { 7500: 'HIJACK', 7600: 'RADIO FAILURE', 7700: 'EMERGENCY' };
const warned = new Set();
function acInfo(a, mil) {
  const alt = a[4] === 'ground' ? 'on ground' : a[4] != null ? `${fmtNum(a[4], 0)} ft` : '—';
  const em = EMERG[a[9]];
  return pop(`${esc(a[1] || a[0].toUpperCase())}${mil ? ' · MILITARY' : ''}`, [
    [a[7], a[8]].filter(Boolean).map(esc).join(' · '), `Alt ${alt} · ${a[5] != null ? Math.round(a[5]) + ' kt' : '—'} · hdg ${a[6] != null ? Math.round(a[6]) + '°' : '—'}`,
    a[9] ? `Squawk ${esc(a[9])}${em ? ` <b style="color:var(--hot)">${em}</b>` : ''}` : '', `ICAO ${esc(a[0])}`,
  ], [`https://globe.adsb.lol/?icao=${encodeURIComponent(a[0])}`, 'Track on adsb.lol']);
}
function acPts(L_, mil) {
  return L_.items.map(a => {
    const em = EMERG[a[9]];
    const h = trailOf(a[0]).slice(-2), dh = h.length > 1 && h[1][0] - h[0][0] > 4000 && h[1][3] != null && h[0][3] != null ? (((h[1][3] - h[0][3] + 540) % 360) - 180) / ((h[1][0] - h[0][0]) / 1000) : 0;
    return { lat: a[2], lon: a[3], mv: a[4] !== 'ground' && a[5] > 40 && a[6] != null ? { t: L_.loadedAt, la: a[2], lo: a[3], v: a[5], c: a[6], w: dh, max: 75 } : null, k: 'plane', r: a[6] || 0, s: em ? 10 : mil ? 8 : 7, c: em ? '#ff2e4d' : mil ? '#ff6b6b' : '#ffd23f', w: 'rgba(0,0,0,.55)', L: L_, d: a, n: `${a[1] || a[0].toUpperCase()}${a[7] ? ' · ' + a[7] : ''}${em ? ' · ' + em : ''}` };
  });
}
const acAlt = a => 0.006 + (typeof a[4] === 'number' ? Math.min(a[4], 45000) / 45000 * 0.03 : 0);
function acEmergencies(items) {
  items.filter(a => EMERG[a[9]] && !warned.has(a[0] + a[9])).forEach(a => { warned.add(a[0] + a[9]); emit('alert', `Squawk ${a[9]} ${EMERG[a[9]]}`, `${a[1] || a[0]} ${a[7] || ''}`, a[2], a[3]); });
}

let airDeb;
const trails = new Map(); // hex -> [[t, lat, lon, heading], ...] for the last 25 minutes
export const trailOf = hex => trails.get(hex) || [];
export const circlers = () => state.layers.air.items.map(a => ({ a, c: circling(trailOf(a[0])) })).filter(x => x.c);
function note(items) {
  const now = Date.now();
  for (const a of items) { if (a[4] === 'ground') continue; let t = trails.get(a[0]); if (!t) trails.set(a[0], t = []); const l = t.at(-1); if (l && jumpKnots(l, [now, a[2], a[3]]) > 1500) t.length = 0; if (!l || l[1] !== a[2] || l[2] !== a[3]) t.push([now, a[2], a[3], a[6]]); while (t.length && now - t[0][0] > 25 * 60000) t.shift(); }
  for (const [k, t] of trails) if (!t.length || now - t.at(-1)[0] > 25 * 60000) trails.delete(k);
}
def({
  id: 'air', grp: 'Air', name: 'Aircraft (nearby)', sub: 'Live ADS-B, ~460 km around view centre', color: '#ffd23f', default: true, interval: 15000,
  async load() {
    const c = viewCenter();
    this.items = await api(`/api/aircraft?lat=${c.lat.toFixed(2)}&lon=${c.lon.toFixed(2)}&r=250`);
    acEmergencies(this.items); note(this.items);
  },
  status() { return `${this.items.length} aircraft`; },
  pts2d() { const out = []; for (const a of this.items) { const t = trailOf(a[0]); if (t.length > 1) { const c = circling(t); out.push({ ln: t.map(p => [p[1], p[2]]), c: c ? '#ff8c3a' : '#ffd23f', o: c ? 0.9 : 0.28, lw: c ? 2 : 1, tip: a[0], L: this, d: a, n: c ? `${a[1] || a[0]} is circling (${c.turns.toFixed(1)} turns)` : null }); } } return out.concat(acPts(this, false)); },
  info(a) { const c = circling(trailOf(a[0])); return acInfo(a, false) + (c ? `<div class="m">Circling: ${c.turns.toFixed(1)} turns within ${Math.round(c.radius)} km. Common for holding, training, survey, police or rescue flights.</div>` : ''); },
  to3d(a) { a.particles.push({ color: '#ffd23f', size: 4, list: this.items.map(x => ({ lat: x[2], lng: x[3], alt: acAlt(x), label: esc(x[1] || x[0]), info: () => acInfo(x) })) }); },
  onMove() { clearTimeout(airDeb); airDeb = setTimeout(() => refresh(this), 900); },
  find: (it, q) => [it[0], it[1], it[8]].some(s => String(s || '').toLowerCase().includes(q)),
});

def({
  id: 'mil', grp: 'Air', name: 'Military aircraft', sub: 'Worldwide, transponders that broadcast', color: '#ff6b6b', default: true, interval: 30000,
  async load() { this.items = await api('/api/aircraft/military'); acEmergencies(this.items); },
  status() { return `${this.items.length} military`; },
  pts2d() { return acPts(this, true); },
  info(a) { return acInfo(a, true); },
  to3d(a) { a.particles.push({ color: '#ff6b6b', size: 5, list: this.items.map(x => ({ lat: x[2], lng: x[3], alt: acAlt(x), label: 'MIL ' + esc(x[1] || x[0]), info: () => acInfo(x, true) })) }); },
  find: (it, q) => [it[0], it[1], it[8]].some(s => String(s || '').toLowerCase().includes(q)),
});

const altCol = m => m == null ? '#888' : m < 1000 ? '#3fe0a0' : m < 5000 ? '#9fdcff' : m < 9000 ? '#ffd23f' : '#ff8fa3';
function gInfo(s) {
  return pop(esc(s[1] || s[0].toUpperCase()), [esc(s[2]), `Alt ${s[5] != null ? fmtNum(s[5] * 3.281, 0) + ' ft' : '—'} · ${s[7] != null ? Math.round(s[7] * 1.944) + ' kt' : '—'} · hdg ${s[8] ?? '—'}°`, `ICAO ${esc(s[0])}`], [`https://globe.adsb.lol/?icao=${encodeURIComponent(s[0])}`, 'Track on adsb.lol']);
}
def({
  id: 'airGlobal', grp: 'Air', name: 'Aircraft (global)', sub: 'OpenSky, whole planet (slower refresh)', color: '#9fdcff', default: false, interval: 60000,
  async load() { const j = await api('/api/aircraft/global'); this.items = j.states; this.time = j.time; },
  status() { return `${fmtNum(this.items.length, 0)} · ${this.time ? ago(this.time * 1000) : ''}`; },
  pts2d() { return this.items.filter(s => !s[6]).map(s => ({ lat: s[4], lon: s[3], mv: s[7] > 20 && s[8] != null ? { t: (this.time || 0) * 1000, la: s[4], lo: s[3], v: s[7] * 1.944, c: s[8], w: 0, max: 120 } : null, k: 'plane', r: s[8] || 0, s: 4.5, c: altCol(s[5]), o: 0.9, L: this, d: s, n: s[1] || s[0] })); },
  info(s) { return gInfo(s); },
  to3d(a) { a.particles.push({ color: '#9fdcff', size: 2, list: this.items.filter(s => !s[6]).map(s => ({ lat: s[4], lng: s[3], alt: 0.006 + Math.min(s[5] || 0, 13000) / 13000 * 0.03, label: esc(s[1] || s[0]), info: () => gInfo(s) })) }); },
  find: (it, q) => [it[0], it[1]].some(s => String(s || '').toLowerCase().includes(q)),
  itemPos: s => [s[4], s[3]], itemInfo: s => gInfo(s), itemName: s => s[1] || s[0],
});

/* ====================== SPACE ====================== */
const SAT_GROUPS = [['stations', 'Stations', '#ffffff'], ['visual', 'Brightest', '#b18cff'], ['starlink', 'Starlink', '#6ea8ff'], ['oneweb', 'OneWeb', '#9fdcff'], ['gps-ops', 'GPS', '#3fe0a0'], ['galileo', 'Galileo', '#ffd23f'], ['glo-ops', 'GLONASS', '#e0a3ff'], ['beidou', 'BeiDou', '#ffb020'], ['weather', 'Weather', '#4fc1c6'], ['geo', 'Geostationary', '#ff8fa3'], ['science', 'Science', '#c8f56b'], ['military', 'Military', '#ff4d5e']];
const tleCache = {};
let issTrack = null;
function satPos(rec, d) {
  const pv = satellite.propagate(rec, d);
  if (!pv || !pv.position || typeof pv.position === 'boolean') return null;
  const g = satellite.eciToGeodetic(pv.position, satellite.gstime(d));
  const v = pv.velocity;
  return { lat: satellite.degreesLat(g.latitude), lon: satellite.degreesLong(g.longitude), alt: g.height, spd: v ? Math.hypot(v.x, v.y, v.z) : 0 };
}
function satInfo(s) {
  const p = s.p || satPos(s.rec, new Date());
  if (!p) return pop(esc(s.name), ['position unavailable']);
  const period = s.rec.no ? (2 * Math.PI / s.rec.no) : null;
  return pop(esc(s.name), [`NORAD ${esc(s.id)} · ${esc(s.grpName)}`, `Alt ${fmtNum(p.alt, 0)} km · ${p.spd.toFixed(2)} km/s`, period ? `Orbit ${period.toFixed(1)} min · incl ${(s.rec.inclo / R).toFixed(1)}°` : '', `${p.lat.toFixed(2)}, ${p.lon.toFixed(2)}`], [`https://www.n2yo.com/satellite/?s=${s.id}`, 'Pass predictions (N2YO)']);
}
def({
  id: 'sats', grp: 'Space', name: 'Satellites', sub: 'CelesTrak orbits, moving live', color: '#b18cff', default: true, interval: 6 * 3600e3,
  opts: { groups: ['stations', 'visual'] },
  controls: [['groups', SAT_GROUPS.map(g => [g[0], g[1]]), true]],
  async load() {
    const out = [], seen = new Set();
    await Promise.all(this.opts.groups.map(async g => { if (!tleCache[g]) tleCache[g] = await api(`/api/tle?group=${g}`); }));
    for (const g of this.opts.groups) {
      const meta = SAT_GROUPS.find(x => x[0] === g);
      for (const [name, l1, l2] of tleCache[g] || []) {
        const id = l1.slice(2, 7).trim();
        if (seen.has(id)) continue; seen.add(id);
        try {
          const s = { id, name, rec: satellite.twoline2satrec(l1, l2), grp: g, grpName: meta[1], color: meta[2], iss: id === '25544' };
          s.pt = s.iss ? { s: 6, c: '#ffffff', w: '#b18cff', lw: 2, L: null, d: s, n: 'ISS (International Space Station)' } : { s: g === 'starlink' || g === 'oneweb' ? 1.5 : 2.4, c: meta[2], L: null, d: s, n: name };
          out.push(s);
        } catch {}
      }
    }
    out.forEach(s => s.pt.L = this);
    this.items = out; this.lastTick = 0; // a newly chosen group is placed at once
    this.tick();
  },
  status() { return `${fmtNum(this.items.length, 0)} tracked`; },
  tick() {
    const d = new Date();
    if (this.items.length > 3000 && d - (this.lastTick || 0) < 2800) return; // big constellations: update every 3 s
    this.lastTick = +d;
    for (const s of this.items) { s.p = satPos(s.rec, d); if (s.p) { s.pt.lat = s.p.lat; s.pt.lon = s.p.lon; } }
    this.v = (this.v || 0) + 1;
    if (state.mode === '2d' && this.on) {
      moving.repaint();
      const iss = this.items.find(s => s.iss); issTrack = null;
      if (iss) {
        const ln = [];
        for (let m = 0; m <= 93; m += 1.5) { const q = satPos(iss.rec, new Date(d.getTime() + m * 60000)); if (q) ln.push([q.lat, q.lon]); }
        issTrack = { ln, c: '#ffffff', o: 0.55, lw: 1.2, dash: [4, 5], L: this, d: iss, n: 'ISS ground track (next 93 min)' };
      }
      this.pts = this.pts2d();
    }
  },
  tickMs: 1000,
  pts2d() { const pts = this.items.filter(s => s.p).map(s => s.pt).sort((a, b) => (a.d.iss ? 1 : 0) - (b.d.iss ? 1 : 0)); return issTrack ? [issTrack, ...pts] : pts; },
  info(s) { return satInfo(s); },
  to3d(a) {
    const by = {};
    for (const s of this.items) if (s.p) (by[s.grp] ||= { color: s.color, size: s.grp === 'starlink' ? 1.5 : 3, list: [] }).list.push({ lat: s.p.lat, lng: s.p.lon, alt: Math.min(s.p.alt, 40000) / KM, label: esc(s.name), info: () => satInfo(s) });
    a.particles.push(...Object.values(by));
    const iss = this.items.find(s => s.iss);
    if (iss) { const list = []; const d = Date.now(); for (let m = 1; m <= 93; m += 1) { const q = satPos(iss.rec, new Date(d + m * 60000)); if (q) list.push({ lat: q.lat, lng: q.lon, alt: q.alt / KM, label: 'ISS orbit (next 93 min)', info: () => satInfo(iss) }); } a.particles.push({ color: 'rgba(255,255,255,.55)', size: 1.6, list }); }
  },
  find: (s, q) => s.name.toLowerCase().includes(q) || s.id === q,
  itemPos: s => s.p ? [s.p.lat, s.p.lon] : null, itemInfo: s => satInfo(s), itemName: s => s.name,
});

def({
  id: 'launches', grp: 'Space', name: 'Upcoming launches', sub: 'Launch pads, Launch Library 2', color: '#ffd23f', default: true, interval: 1800000,
  async load() { const j = await api('/api/space'); emit('space', j); this.items = j.launches.filter(l => Number.isFinite(l.lat)); },
  status() { return `${this.items.length} launches`; },
  info(l) { return pop(esc(l.name), [`${esc(l.provider || '')} · ${esc(l.status || '')}`, `NET ${utc(l.net)} (${ago(l.net)})`, esc(`${l.pad || ''}, ${l.loc || ''}`), l.mission ? esc(l.mission.slice(0, 220)) + (l.mission.length > 220 ? '…' : '') : '']); },
  pts2d() { return this.items.map(l => { const [dy, dx] = jitter(l.name, 0.15); return { lat: l.lat + dy, lon: l.lon + dx, k: 'tri', s: 7, c: '#ffd23f', w: 'rgba(0,0,0,.6)', L: this, d: l, n: l.name }; }); },
  to3d(a) { this.items.forEach(l => a.points.push({ lat: l.lat, lng: l.lon, alt: 0.08, r: 0.25, color: '#ffd23f', label: esc(l.name), info: () => this.info(l) })); },
});

/* ====================== SEA ====================== */
const shipCol = t => t === 35 ? '#ff6b8a' : t >= 60 && t < 70 ? '#3fa9ff' : t >= 70 && t < 80 ? '#3fe0a0' : t >= 80 && t < 90 ? '#ffb020' : t === 30 ? '#c8f56b' : t === 36 || t === 37 ? '#e0a3ff' : '#9fdcff';
const shipKind = t => t == null ? 'Unknown type' : t === 35 ? 'Military' : t === 30 ? 'Fishing' : t === 31 || t === 32 || t === 52 ? 'Tug / towing' : t === 36 ? 'Sailing' : t === 37 ? 'Pleasure craft' : t >= 40 && t < 50 ? 'High-speed craft' : t >= 60 && t < 70 ? 'Passenger' : t >= 70 && t < 80 ? 'Cargo' : t >= 80 && t < 90 ? 'Tanker' : t >= 50 && t < 60 ? 'Special craft' : 'Other';
function shipInfo(s) {
  return pop(esc(s[1] || 'MMSI ' + s[0]), [`${shipKind(s[7])} · MMSI ${esc(s[0])}`, `${s[4] ?? '—'} kn · course ${s[5] ?? '—'}°${s[6] != null ? ` · hdg ${s[6]}°` : ''}`, s[8] ? `Destination: ${esc(s[8])}` : '', s[10] ? `Last seen ${ago(s[10])}` : ''], [`https://www.marinetraffic.com/en/ais/details/ships/mmsi:${encodeURIComponent(s[0])}`, 'MarineTraffic']);
}
// Live ships worldwide via Open Waters AIS — free, no key, no account. Polls the current view.
let shipDeb;
def({
  id: 'ships', grp: 'Sea', name: 'Ships (AIS live)', sub: 'Open Waters — free, no key, worldwide', color: '#3fe0ff', default: false, interval: 20000,
  async load() {
    let s, w, n, e;
    if (state.mode === '2d') { const b = state.map.getBounds(); s = b.getSouth(); n = b.getNorth(); w = wrapLon(b.getWest()); e = wrapLon(b.getEast()); }
    else { const c = viewCenter(); s = c.lat - 4; n = c.lat + 4; w = c.lon - 5; e = c.lon + 5; }
    this.items = await api(`/api/ships?s=${s.toFixed(3)}&w=${w.toFixed(3)}&n=${n.toFixed(3)}&e=${e.toFixed(3)}`, { timeout: 25000 });
  },
  status() { return `${this.items.length} ships`; },
  pts2d() { return this.items.map(s => { const navy = s[7] === 35; return { lat: s[2], lon: s[3], mv: s[4] > 0.7 && s[4] < 60 && s[5] != null ? { t: s[10] ? +new Date(s[10]) || this.loadedAt : this.loadedAt, la: s[2], lo: s[3], v: s[4], c: s[5], w: 0, max: 600, keep: 1 } : null, k: 'ship', r: s[6] ?? s[5] ?? 0, s: navy ? 8 : 6, c: shipCol(s[7]), w: navy ? '#fff' : 'rgba(0,0,0,.5)', L: this, d: s, n: `${s[1] || 'MMSI ' + s[0]} · ${shipKind(s[7])}` }; }); },
  info(s) { return shipInfo(s); },
  to3d(a) {
    a.particles.push({ color: '#3fe0ff', size: 3, list: this.items.filter(s => s[7] !== 35).map(s => ({ lat: s[2], lng: s[3], alt: 0.002, label: esc(s[1] || 'MMSI ' + s[0]), info: () => shipInfo(s) })) });
    a.particles.push({ color: '#ff6b8a', size: 5, list: this.items.filter(s => s[7] === 35).map(s => ({ lat: s[2], lng: s[3], alt: 0.002, label: 'NAVY ' + esc(s[1] || s[0]), info: () => shipInfo(s) })) });
  },
  onMove() { clearTimeout(shipDeb); shipDeb = setTimeout(() => refresh(this), 1500); },
  find: (s, q) => String(s[1] || '').toLowerCase().includes(q) || String(s[0]) === q,
  itemPos: s => [s[2], s[3]], itemInfo: s => shipInfo(s), itemName: s => s[1] || s[0],
});

/* ====================== INFRASTRUCTURE ====================== */
def({
  id: 'cables', grp: 'Infrastructure', name: 'Submarine cables', sub: 'TeleGeography + landing points', color: '#19e3b1', default: false, interval: 24 * 3600e3,
  async load() { this.data = await api('/api/cables', { timeout: 90000 }); this.items = this.data.cables; },
  status() { return `${this.items.length} cables`; },
  info(c) { return pop(esc(c.name), ['Submarine telecom cable'], c.id ? [`https://www.submarinecablemap.com/submarine-cable/${encodeURIComponent(c.id)}`, 'Cable details'] : null); },
  pts2d() {
    const lines = [];
    for (const c of this.items) for (const line of c.coords) lines.push({ ln: line.map(p => [p[1], p[0]]), c: c.color || '#19e3b1', o: 0.75, lw: 1.3, L: this, d: c, n: c.name });
    return lines.concat((this.data.landings || []).map(l => ({ lat: l[0], lon: l[1], s: 2.4, c: '#04070c', w: '#19e3b1', L: this, d: l, n: `Landing point: ${l[2]}` })));
  },
  infoPt(l) { return pop(esc(l[2]), ['Submarine cable landing point']); },
  // 3D: every cable becomes evenly spaced dots in ONE particle object (one GPU draw instead of 735)
  to3d(a) {
    const list = [];
    for (const c of this.items) {
      const label = esc(c.name), info = () => this.info(c);
      for (const line of c.coords) for (let i = 1; i < line.length; i++) {
        const [lo1, la1] = line[i - 1], [lo2, la2] = line[i];
        if (Math.abs(lo2 - lo1) > 180) continue;
        const n = Math.max(1, Math.ceil(Math.hypot(lo2 - lo1, la2 - la1) / 0.8));
        for (let k = 0; k < n; k++) list.push({ lat: la1 + (la2 - la1) * k / n, lng: lo1 + (lo2 - lo1) * k / n, alt: 0.0015, label, info });
      }
    }
    a.particles.push({ color: '#19e3b1', size: 1.4, list });
    a.particles.push({ color: '#ffffff', size: 2.2, list: (this.data.landings || []).map(l => ({ lat: l[0], lng: l[1], alt: 0.002, label: `Landing point: ${esc(l[2])}`, info: () => this.infoPt(l) })) });
  },
});

const infraDef = (id, name, sub, color, kind, o) => def({ id, grp: 'Infrastructure', name, sub, color, default: false, interval: 0,
  async load() { this.items = await api('/api/infra?kind=' + kind); }, status() { return fmtNum(this.items.length, 0); }, info: o.info,
  pts2d() { return this.items.map(x => ({ lat: x[1], lon: x[2], s: o.size(x), c: o.color?.(x) || color, w: 'rgba(0,0,0,.6)', k: o.k, t: o.t, L: this, d: x, n: x[0] })); },
  to3d(a) { a.particles.push({ color, size: 3, list: this.items.map(x => ({ lat: x[1], lng: x[2], alt: 0.002, label: esc(x[0]), info: () => o.info(x) })) }); },
  find: (x, q) => x[0].toLowerCase().includes(q), itemPos: x => [x[1], x[2]], itemInfo: x => o.info(x), itemName: x => x[0] });
infraDef('nuclear', 'Nuclear power plants', 'Operating reactors (GeoNuclearData)', '#c8f56b', 'nuclear', { size: () => 6, k: 'badge', t: 'N', info: x => pop(esc(x[0]), [`${x[3]} operating reactor${x[3] > 1 ? 's' : ''} · ${fmtNum(x[4], 0)} MW`]) });
const FUEL = { Hydro: '#3fa9ff', Coal: '#9a8f86', Gas: '#ffb020', Oil: '#c97b4a', Wind: '#9fdcff', Solar: '#ffe066' };
infraDef('power', 'Large power plants', '500 MW and more, by fuel (WRI)', '#ffb020', 'power', { size: x => 2.5 + Math.sqrt(x[4]) / 28, color: x => FUEL[x[3]] || '#c0c8c4', info: x => pop(esc(x[0]), [`${esc(x[3])} · ${fmtNum(x[4], 0)} MW`]) });
infraDef('ports', 'Sea ports', 'Natural Earth', '#6fc7d9', 'ports', { size: () => 3, info: x => pop(esc(x[0]), ['Sea port']) });

const CAMS = [
  ['Times Square, New York', 40.758, -73.9855, 'https://www.earthcam.com/usa/newyork/timessquare/'],
  ['Abbey Road, London', 51.532, -0.1778, 'https://www.abbeyroad.com/crossing'],
  ['Shibuya Crossing, Tokyo', 35.6595, 139.7005], ['Masjid al-Haram, Makkah', 21.4225, 39.8262, null, 'Makkah live'],
  ['Grand Canal, Venice', 45.4408, 12.3155], ['Dubai Marina', 25.08, 55.14], ['Sea View, Karachi', 24.79, 67.03, null, 'Karachi live'],
  ['Bosphorus, Istanbul', 41.04, 29.0], ['Niagara Falls', 43.0828, -79.0742], ['Sydney Harbour', -33.8568, 151.2153],
  ['Reykjanes volcano, Iceland', 63.9, -22.27, null, 'Iceland volcano live'], ['Victoria Harbour, Hong Kong', 22.29, 114.17],
  ['Eiffel Tower, Paris', 48.8584, 2.2945], ['Copacabana, Rio', -22.9711, -43.1822], ['Jackson Hole Town Square', 43.4799, -110.7624],
  ['Port of Rotterdam', 51.95, 4.14], ['Panama Canal', 9.08, -79.68], ['Suez Canal', 30.6, 32.33], ['Mount Fuji', 35.3606, 138.7274],
  ['Kilauea volcano, Hawaii', 19.4069, -155.2834], ['Northern lights, Tromsø', 69.6492, 18.9553, null, 'Aurora live cam'],
];
def({
  id: 'cams', grp: 'Infrastructure', name: 'Public live cams', sub: 'Opens public live streams', color: '#ff6b8a', default: false, interval: 0,
  async load() { this.items = CAMS; },
  status() { return `${CAMS.length} cams`; },
  url(c) { return c[3] || `https://www.youtube.com/results?search_query=${encodeURIComponent((c[4] || c[0].split(',')[0]) + ' live cam')}&sp=EgJAAQ%253D%253D`; },
  info(c) { return pop(esc(c[0]), ['Public live camera'], [this.url(c), 'Open live stream']); },
  pts2d() { return this.items.map(c => ({ lat: c[1], lon: c[2], k: 'sq', s: 4, c: '#ff4d5e', w: 'rgba(255,255,255,.35)', L: this, d: c, n: c[0] })); },
  to3d(a) { this.items.forEach(c => a.points.push({ lat: c[1], lng: c[2], alt: 0.02, r: 0.2, color: '#ff6b8a', label: esc(c[0]), info: () => this.info(c) })); },
});

/* ====================== WEATHER / DAYLIGHT ====================== */
export function sunPos(d) {
  const n = d / 86400000 + 2440587.5 - 2451545;
  const L0 = (280.46 + 0.9856474 * n) % 360, g = ((357.528 + 0.9856003 * n) % 360) * R;
  const lam = (L0 + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R, eps = (23.439 - 4e-7 * n) * R;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)) / R, dec = Math.asin(Math.sin(eps) * Math.sin(lam)) / R;
  const gmst = ((18.697374558 + 24.06570982441908 * n) % 24 + 24) % 24;
  return { lat: dec, lon: wrapLon(ra - gmst * 15) };
}
function terminator() {
  const s = sunPos(new Date()), line = [];
  for (let lon = -180; lon <= 180; lon += 1) line.push([Math.atan(-Math.cos((lon - s.lon) * R) / Math.tan(s.lat * R)) / R, lon]);
  return { s, line };
}
def({
  id: 'night', grp: 'Weather', name: 'Day / night', sub: 'Live terminator and sub-solar point', color: '#6b7f99', default: true, interval: 60000,
  async load() { this.items = [terminator()]; },
  status() { return 'live'; },
  pts2d() { const { s } = this.items[0]; return [{ lat: s.lat, lon: s.lon, s: 11, c: 'rgba(255,214,102,.35)', w: '#ffd666', L: this, d: s, n: 'Sun is directly overhead here' }]; },
  info(s) { return pop('Sub-solar point', [`${s.lat.toFixed(2)}, ${s.lon.toFixed(2)}`, 'The sun is directly overhead here right now.']); },
  draw2d() {
    const { s, line } = this.items[0], pole = s.lat > 0 ? -90 : 90;
    const ring = [...line, [pole, 180], [pole, -180]];
    L.polygon([-360, 0, 360].map(o => [ring.map(p => [p[0], p[1] + o])]), { pane: 'night', stroke: false, fillColor: '#000610', fillOpacity: 0.45, interactive: false, renderer: nightR }).addTo(this.group);
  },
  to3d(a) { const { s, line } = this.items[0]; a.particles.push({ color: 'rgba(255,214,102,.8)', size: 2, list: line.filter((p, i) => i % 2 === 0).map(p => ({ lat: p[0], lng: p[1], alt: 0.004, label: 'Day / night line' })) }); a.rings.push({ lat: s.lat, lng: s.lon, max: 6, color: [255, 214, 102] }); a.points.push({ lat: s.lat, lng: s.lon, alt: 0.01, r: 1.4, color: '#ffd666', label: 'Sub-solar point (sun overhead)', info: () => pop('Sub-solar point', [`${s.lat.toFixed(2)}, ${s.lon.toFixed(2)}`, 'The sun is directly overhead here now.']) }); },
});

let rainTimer = null;
def({
  id: 'rain', grp: 'Weather', name: 'Rain radar', sub: 'RainViewer, last 2 h (2D)', color: '#3fa9ff', default: false, interval: 300000, only2d: true,
  opts: { animate: 'off' }, controls: [['animate', [['off', 'Latest'], ['on', 'Animate']]]],
  async load() { this.data = await api('/api/rain'); this.items = [...this.data.past, ...this.data.nowcast]; this.idx = this.data.past.length - 1; },
  status() { const f = this.items[this.idx]; return f ? new Date(f.time * 1000).toISOString().slice(11, 16) + 'Z' : ''; },
  frame(i) {
    const f = this.items[i]; if (!f) return;
    const t = L.tileLayer(`${this.data.host}${f.path}/256/{z}/{x}/{y}/4/1_1.png`, { pane: 'wx', opacity: 0, maxNativeZoom: 7, maxZoom: 19, attribution: 'RainViewer' }).addTo(this.group);
    t.once('load', () => { t.setOpacity(0.7); if (this.cur && this.cur !== t) this.group.removeLayer(this.cur); this.cur = t; });
    setStatus(this, new Date(f.time * 1000).toISOString().slice(11, 16) + 'Z' + (i >= this.data.past.length ? ' fc' : ''), 'ok');
  },
  draw2d() {
    clearInterval(rainTimer); this.cur = null;
    if (this.opts.animate === 'on') { let i = 0; this.frame(0); rainTimer = setInterval(() => { if (!this.on) return clearInterval(rainTimer); i = (i + 1) % this.items.length; this.frame(i); }, 900); }
    else this.frame(this.idx);
  },
  stop() { clearInterval(rainTimer); },
  to3d() {},
});

let windDeb;
def({
  id: 'wind', grp: 'Weather', name: 'Wind', sub: 'Open-Meteo, current view (2D)', color: '#9fdcff', default: false, interval: 600000, only2d: true,
  async load() {
    if (state.mode !== '2d') return;
    const b = state.map.getBounds(), nx = 10, ny = 7;
    const s = Math.max(-75, b.getSouth()), n = Math.min(75, b.getNorth()), w = b.getWest(), e = b.getEast();
    // Snap every grid point to a fixed global lattice (step grows when zoomed out) so that
    // small pans reuse the server's cache instead of hammering Open-Meteo (avoids 429s).
    const span = n - s, step = span > 40 ? 5 : span > 16 ? 2 : span > 6 ? 1 : 0.5;
    const snap = v => Math.round(v / step) * step;
    const seen = new Set(), pts = [];
    for (let i = 0; i < ny; i++) for (let k = 0; k < nx; k++) {
      const key = `${snap(s + (n - s) * (i + 0.5) / ny).toFixed(2)},${snap(wrapLon(w + (e - w) * (k + 0.5) / nx)).toFixed(2)}`;
      if (!seen.has(key)) { seen.add(key); pts.push(key); }
    }
    this.key = pts.join('|');
    this.items = await api('/api/wind?pts=' + this.key);
  },
  status() { return `${this.items.length} points`; },
  pts2d() { return this.items.map(w => { const [la, lo, sp, dir] = w; return { lat: la, lon: lo, k: 'arrow', r: dir + 180, s: Math.min(18, 8 + sp / 4), c: sp > 60 ? '#ff4d5e' : sp > 35 ? '#ffb020' : sp > 15 ? '#9fdcff' : '#5c7fa3', o: 0.85, L: this, d: w, n: `Wind ${Math.round(sp)} km/h` }; }); },
  info([la, lo, sp, dir, gust, temp]) { return pop(`Wind ${Math.round(sp)} km/h`, [`From ${dir}° · gusts ${Math.round(gust)} km/h`, `Temperature ${temp} °C`]); },
  // refetch only after the user settles; the snapped grid + server cache absorb small pans
  onMove() { clearTimeout(windDeb); windDeb = setTimeout(() => refresh(this), 1600); },
  to3d() {},
});

/* ====================== INTEL ====================== */
export const newsState = { q: store.get('newsQ', 'earthquake OR flood OR cyclone OR attack OR protest OR explosion'), span: store.get('newsSpan', '12h') };
def({
  id: 'news', grp: 'Intel', name: 'Live news', sub: 'GDELT / Google News, pinned by country', color: '#e0a3ff', default: true, interval: 300000,
  async load() { this.all = await api(`/api/news?q=${encodeURIComponent(newsState.q)}&span=${newsState.span}`); this.items = this.all.filter(n => n.loc); emit('news', this.all); },
  status() { return `${this.items.length} pinned`; },
  info(n) { return pop(esc(n.title), [`${esc(n.domain)} · ${esc(n.country || '')} · ${ago(n.time)}`, `Pinned to ${esc(n.loc[2])} (from headline)`], [n.url, 'Read article']); }, timeOf: n => n.time,
  pos(n) { const [a, b] = jitter(n.url, 1.5); return [n.loc[0] + a, n.loc[1] + b]; },
  pts2d() { return this.items.map(n => { const [lat, lon] = this.pos(n); return { lat, lon, s: 5, c: '#e0a3ff', o: 0.35, w: '#e0a3ff', L: this, d: n, n: n.title }; }); },
  to3d(a) { this.items.forEach(n => { const p = this.pos(n); a.points.push({ lat: p[0], lng: p[1], alt: 0.04, r: 0.22, color: '#e0a3ff', label: esc(n.title), info: () => this.info(n) }); }); },
});

def({
  id: 'cyber', grp: 'Intel', name: 'Cyber threats', sub: 'Botnet C2 servers by country (abuse.ch)', color: '#ff4d5e', default: false, interval: 3600e3,
  async load() {
    this.data = await api('/api/cyber'); emit('cyber', this.data);
    const by = {};
    for (const c of this.data.c2) (by[c.country] ||= { country: c.country, name: c.cname, lat: c.lat, lon: c.lon, list: [] }).list.push(c);
    this.items = Object.values(by).sort((a, b) => b.list.length - a.list.length);
  },
  status() { return `${this.data?.c2.length || 0} C2 · ${this.items.length} countries`; },
  info(g) { return pop(`${esc(g.name)}: ${g.list.length} active C2 server${g.list.length > 1 ? 's' : ''}`, g.list.slice(0, 12).map(c => `<span class="mono">${esc(c.ip)}:${esc(c.port)}</span> ${esc(c.malware)} · ${esc(c.as || '')}`).concat(g.list.length > 12 ? [`+${g.list.length - 12} more`] : []), ['https://feodotracker.abuse.ch/browse/', 'Feodo Tracker']); },
  pts2d() { return this.items.map(g => ({ lat: g.lat, lon: g.lon, s: 5 + Math.sqrt(g.list.length) * 3, c: '#ff4d5e', o: 0.3, w: '#ff4d5e', L: this, d: g, n: `${g.name}: ${g.list.length} C2 servers` })); },
  to3d(a) { this.items.forEach(g => { a.points.push({ lat: g.lat, lng: g.lon, alt: 0.02 + g.list.length * 0.01, r: 0.5, color: '#ff4d5e', label: `${esc(g.name)}: ${g.list.length} C2`, info: () => this.info(g) }); a.rings.push({ lat: g.lat, lng: g.lon, max: 3, color: [255, 77, 94] }); }); },
});

/* ====================== MANAGER ====================== */
export function setStatus(l, txt, cls = '') {
  const e = document.getElementById('st_' + l.id);
  if (e) { e.textContent = txt; e.className = 'st ' + cls; }
}

export async function refresh(l) {
  if (!l.on) return;
  if (l.needs && !state.config[l.needs]) { setStatus(l, 'needs key', 'err'); return; }
  if (!l.ok) setStatus(l, 'loading', 'ld');
  emit('loading', ++pending);
  try {
    await l.load();
    if (!l.on) return;
    l.ok = true; l.loadedAt = Date.now(); l.v = (l.v || 0) + 1;
    setStatus(l, l.status(), 'ok');
    if (state.mode === '2d') draw2dLayer(l);
    emit('dirty3d'); emit('counts');
  } catch (e) {
    console.warn(l.id, e);
    setStatus(l, l.ok ? 'stale' : 'failed', 'err');
    document.getElementById('st_' + l.id)?.setAttribute('title', e.message);
  } finally { emit('loading', --pending); }
}
let pending = 0;

export function enable(id, on) {
  const l = state.layers[id];
  if (!l || l.on === on) return;
  l.on = on;
  clearInterval(l.timer); clearInterval(l.tickTimer);
  if (on) {
    l.group.addTo(state.map);
    if (l.start && (!l.needs || state.config[l.needs])) l.start();
    else if (l.start) setStatus(l, 'needs key', 'err');
    else refresh(l);
    if (l.interval) l.timer = setInterval(() => { if (!document.hidden) refresh(l); }, l.interval);
    if (l.tick) { let n = 0; l.tickTimer = setInterval(() => { if (!document.hidden && l.ok) { l.tick(); if (state.mode === '3d' && ++n % 3 === 0) emit('dirty3d'); } }, l.tickMs); }
  } else {
    state.map.removeLayer(l.group); l.group.clearLayers();
    l.stop?.(); l.ok = false; l.items = []; l.pts = []; paint(l);
    setStatus(l, 'off');
  }
  emit('layersChanged'); emit('dirty3d'); emit('counts');
}

export function redrawAll2d() {
  for (const l of LIST) if (l.on && l.ok) draw2dLayer(l, true);
  fast.repaint(); moving.repaint();
}
// time slider: a layer that knows when things happened only shows what had happened by then
function atTime(l, fn) {
  if (!state.tcut || !l.timeOf) return fn();
  const all = l.items; l.items = all.filter(x => l.timeOf(x) <= state.tcut); try { return fn(); } finally { l.items = all; }
}
const paint = l => (l && MOVERS.has(l.id) ? moving : fast).repaint();
function draw2dLayer(l, quiet) {
  l.group.clearLayers();
  l.pts = atTime(l, () => { l.draw2d?.(); return l.pts2d ? l.pts2d() : []; });
  if (MOVERS.has(l.id)) glideNow(l);
  if (!quiet) paint(l);
}
/* Between two updates every aircraft and ship is moved along its predicted path (science.js, ahead), so the map shows where
   things are now, not where they were at the last report. Redraws only as often as something would move half a pixel. */
function glideNow(l) {
  const now = Date.now(), at = new Map();
  for (const p of l.pts) if (p.mv) { const m = p.mv, dt = Math.max(0, Math.min(m.max, (now - m.t) / 1000)); const q = ahead(m.la, m.lo, m.v, m.c, dt || 0.001, m.w); p.lat = q[0]; p.lon = q[1]; if (p.k === 'plane' && m.w) p.r = q[2]; if (l.id === 'air') at.set(p.d[0], q); }
  if (l.id === 'air') for (const p of l.pts) if (p.tip) { const q = at.get(p.tip); if (q) { if (p.tail) p.ln[p.ln.length - 1] = [q[0], q[1]]; else { p.ln.push([q[0], q[1]]); p.tail = true; } } }
}
(function glide() {
  let wait = 4000;
  if (state.map && state.mode === '2d' && !document.hidden && !state.tcut) {
    const L_ = LIST.filter(l => l.on && l.ok && MOVERS.has(l.id) && l.id !== 'sats'), z = state.map.getZoom(), lat = state.map.getCenter().lat, mpp = 156543 * Math.cos(lat * R) / 2 ** z, v = L_.some(l => l.id !== 'ships') ? 231 : 8;
    if (L_.length && z >= 4.5) { wait = Math.max(66, Math.min(4000, 500 * mpp / v)); if (!state.map._animatingZoom) { L_.forEach(glideNow); moving.repaint(); } }
  }
  setTimeout(glide, wait);
})();
export function initFast() {
  moving.addTo(state.map); fast.addTo(state.map);
  // NIGEHBAN's own findings are drawn last, so they sit on top of the raw feeds
  const src = f => LIST.filter(f).sort((a, b) => (a.grp === 'Watch') - (b.grp === 'Watch')).map(l => () => (l.on && state.mode === '2d' ? l.pts : null));
  fast.setSources(src(l => !MOVERS.has(l.id))); moving.setSources(src(l => MOVERS.has(l.id)));
}
// info HTML for a clicked fast point
export const pointInfo = p => (p.L.id === 'cables' && Array.isArray(p.d) ? p.L.infoPt(p.d) : p.L.info(p.d));

// Builds the globe data. Each layer's 3D objects are cached until that layer's data version changes,
// and every type carries a key so the globe only rebuilds what actually changed.
export function collect3d() {
  const a = { points: [], paths: [], rings: [], particles: [], keys: { points: '', paths: '', rings: '', particles: '' } };
  for (const l of LIST) {
    if (!l.on || !l.ok || l.only2d) continue;
    if (!l._a3d || l._v3 !== l.v || l._cut !== state.tcut) {
      const t = { points: [], paths: [], rings: [], particles: [] };
      try { atTime(l, () => l.to3d(t)); } catch (e) { console.warn('3d', l.id, e); }
      l._a3d = t; l._v3 = l.v; l._cut = state.tcut;
    }
    for (const k of ['points', 'paths', 'rings', 'particles']) if (l._a3d[k].length) { a[k].push(...l._a3d[k]); a.keys[k] += `${l.id}:${l.v}:${state.tcut || ''};`; }
  }
  const D = state.toolDraw; if (D) { a.points.push(...D.points); a.paths.push(...D.paths); a.keys.points += D.key; a.keys.paths += D.key; } // what a Solve tool shows
  return a;
}

export function entityCount() {
  let n = 0;
  for (const l of LIST) if (l.on && l.ok && !['night', 'rain', 'wind', 'impact', 'places', 'incidents'].includes(l.id)) n += l.id === 'cyber' ? (l.data?.c2.length || 0) : l.items.length;
  return n;
}

// Search loaded entities (aircraft, ships, satellites)
export function searchEntities(q) {
  q = q.toLowerCase().trim(); if (q.length < 2) return [];
  const out = [];
  for (const l of LIST) {
    if (!l.on || !l.find) continue;
    const pos = l.itemPos || (it => [it[2], it[3]]), info = l.itemInfo || (it => acInfo(it, l.id === 'mil')), name = l.itemName || (it => it[1] || it[0]);
    for (const it of l.items) { if (l.find(it, q)) { const p = pos(it); if (p) out.push({ layer: l.name, name: String(name(it)), lat: p[0], lon: p[1], info: info(it) }); if (out.length > 30) return out; } }
  }
  return out;
}

on('moved', () => { for (const l of LIST) if (l.on && l.onMove) l.onMove(); });
