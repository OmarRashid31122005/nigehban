// Alert rules: evaluated by the server engine (phone push) and by the browser (on-screen alerts) through /api/rules/check.
import { km, intensity } from '../public/js/science.js';
export const RULE_TYPES = {
  quake: 'Earthquake of at least minMag (optional: within radiusKm of a place)',
  shaking: 'Estimated shaking of at least minMmi at a saved place',
  disaster: 'GDACS orange or red alert (optional: near a place)',
  incident: 'Any NIGEHBAN incident with severity of at least minSeverity (optional: near a place)',
  check: 'A daily-life check at a place turns to caution or danger: only = Air quality, Rain, Heat and cold, Wind, River flow, Frost, Fog, Thunderstorms or Heat for work',
  news: 'A headline containing a keyword',
  emergency: 'An aircraft transmitting 7500, 7600 or 7700 (optional: near a place)',
};
export const CHECKS = { 'Air quality': 'air quality is unhealthy (US AQI above 150)', Rain: 'heavy rain is forecast (50 mm or more in a day)', 'Heat and cold': 'dangerous heat or cold (feels like 41 °C or more, or -20 °C or less)', Wind: 'strong wind is forecast (65 km/h or more)', 'River flow': 'river flow is four times its usual level or more', Frost: 'frost is possible (2 °C or less)', Fog: 'fog is expected (visibility under 1 km)', Thunderstorms: 'thunderstorms are expected', 'Heat for work': 'outdoor work becomes dangerous (WBGT 30 °C or more)' };
const near = (r, la, lo) => !Number.isFinite(r.lat) || km(r.lat, r.lon, la, lo) <= (r.radiusKm || 500);
export function cleanRule(r) {
  if (!RULE_TYPES[r?.type]) return null;
  const n = (v, a, b, d) => v !== null && v !== '' && Number.isFinite(+v) ? Math.max(a, Math.min(b, +v)) : d, o = { id: String(r.id || Math.random().toString(36).slice(2, 9)).slice(0, 12), type: r.type, on: r.on !== false };
  if (r.place != null && Number.isFinite(r.lat) && Number.isFinite(r.lon)) Object.assign(o, { place: String(r.place).slice(0, 80), lat: n(r.lat, -90, 90), lon: n(r.lon, -180, 180), radiusKm: n(r.radiusKm, 5, 20000, 500) });
  if (r.type === 'quake') o.minMag = n(r.minMag, 0, 10, 5);
  if (r.type === 'shaking') { if (o.lat == null) return null; o.minMmi = n(r.minMmi, 2, 9, 4); }
  if (r.type === 'check') { if (o.lat == null || !CHECKS[r.only]) return null; o.only = r.only; }
  if (r.type === 'incident') o.minSeverity = n(r.minSeverity, 1, 100, 60);
  if (r.type === 'news') { o.keyword = String(r.keyword || '').trim().slice(0, 60); if (o.keyword.length < 2) return null; }
  return o;
}
export function describeRule(r) {
  const at = r.place ? ` within ${Math.round(r.radiusKm)} km of ${r.place}` : ' anywhere';
  return { quake: `Earthquake M${r.minMag}+${at}`, shaking: `Shaking of intensity ${r.minMmi}+ at ${r.place}`, disaster: `Orange or red disaster alert${at}`, incident: `Incident with severity ${r.minSeverity}+${at}`, check: `When ${CHECKS[r.only]} at ${r.place}`, news: `News mentioning “${r.keyword}”`, emergency: `Aircraft emergency${at}` }[r.type];
}
// returns [{key, title, body, lat, lon, url}]
export function evaluate(rules, s, now = Date.now()) {
  const out = [], add = (r, key, title, body, lat, lon, url) => out.push({ key: `${r.id}:${key}`, rule: r.id, title, body, lat, lon, url });
  for (const r of rules) {
    if (!r.on) continue;
    if (r.type === 'quake') for (const q of s.quakes || []) if (q.mag >= r.minMag && now - q.time < 6 * 3600e3 && near(r, q.lat, q.lon)) add(r, q.id, `M${q.mag.toFixed(1)} earthquake`, `${q.place}${r.place ? ` · ${Math.round(km(r.lat, r.lon, q.lat, q.lon))} km from ${r.place}` : ''}`, q.lat, q.lon, q.url);
    if (r.type === 'shaking') for (const q of s.quakes || []) if (now - q.time < 6 * 3600e3) { const m = intensity(q.mag, km(r.lat, r.lon, q.lat, q.lon), q.depth); if (q.mag >= 3.5 && m >= r.minMmi) add(r, q.id, `Shaking likely at ${r.place}`, `Estimated intensity ${m.toFixed(1)} from M${q.mag.toFixed(1)} ${q.place}`, q.lat, q.lon, q.url); }
    if (r.type === 'disaster') for (const g of s.gdacs || []) if (g.level === 'orange' || g.level === 'red') if (near(r, g.lat, g.lon)) add(r, g.id + g.level, `${g.level.toUpperCase()} alert: ${g.name || g.type}`, g.severity || g.country || '', g.lat, g.lon, g.url);
    if (r.type === 'incident') for (const i of s.incidents || []) if (i.severity >= r.minSeverity && near(r, i.lat, i.lon)) add(r, i.id, i.title, `Severity ${i.severity}/100 · ${i.summary}`, i.lat, i.lon);
    if (r.type === 'check') { const c = s.checks?.get(`${r.lat},${r.lon}`)?.find(c => c.name === r.only); if (c?.level >= 2) add(r, `${new Date(now).toISOString().slice(0, 10)}:${c.level}`, `${r.only}: ${c.status} at ${r.place}`, c.text, r.lat, r.lon); }
    if (r.type === 'news') for (const a of s.news || []) if (now - a.time < 6 * 3600e3 && a.title.toLowerCase().includes(r.keyword.toLowerCase())) add(r, a.url, `News: ${r.keyword}`, a.title, a.loc?.[0], a.loc?.[1], a.url);
    if (r.type === 'emergency') for (const a of s.emergencies || []) if (near(r, a.lat, a.lon)) add(r, a.hex + a.squawk, `Aircraft ${a.squawk} ${a.meaning}`, `${a.flight || a.hex} ${a.type || ''}`, a.lat, a.lon);
  }
  return out;
}
