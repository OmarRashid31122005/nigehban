// My places and alert rules. Kept in this browser; on the computer that runs NIGEHBAN they are also given to the
// server engine, so alerts keep working with the page closed.
import { $, esc, state, store, api, ago, toast, emit, flyTo, viewCenter } from './core.js';
import { refresh } from './layers.js';

export const all = () => store.get('places', []);
export const rules = () => store.get('rules', []);
const topic = () => store.get('topic', '');
async function post(p, b) { const r = await fetch(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); return j; }
let saving = Promise.resolve();
const sync = () => { if (!state.config.owner) return; saving = saving.then(() => post('/api/watch', { places: all(), rules: rules(), topic: topic() })).then(w => { state.config.push = !!w.topic; }).catch(e => toast('Could not save to the server: ' + esc(e.message), 'warn')); return saving; };
function save(k, v) { store.set(k, v); sync(); render(); if (k === 'places' && state.layers.places?.on) refresh(state.layers.places); }
export function add(p) { save('places', [p, ...all().filter(x => x.name.toLowerCase() !== p.name.toLowerCase())].slice(0, 30)); }
export function remove(n) { const a = all(), b = a.filter(x => x.name.toLowerCase() !== n.toLowerCase()); if (a.length === b.length) return false; save('places', b); return true; }
const CHECKS = { 'Air quality': 'air quality is unhealthy (US AQI above 150)', Rain: 'heavy rain is forecast (50 mm or more in a day)', 'Heat and cold': 'dangerous heat or cold (feels like 41 °C or more, or -20 °C or less)', Wind: 'strong wind is forecast (65 km/h or more)', 'River flow': 'river flow is four times its usual level or more', Frost: 'frost is possible (2 °C or less)', Fog: 'fog is expected (visibility under 1 km)', Thunderstorms: 'thunderstorms are expected', 'Heat for work': 'outdoor work becomes dangerous (WBGT 30 °C or more)' };
export const describeRule = r => { const w = r.place ? ` within ${Math.round(r.radiusKm || 500)} km of ${r.place}` : ' anywhere'; return { quake: `Earthquake M${r.minMag ?? 5}+${w}`, shaking: `Shaking of intensity ${r.minMmi ?? 4}+ at ${r.place}`, disaster: `Orange or red disaster alert${w}`, incident: `Incident with severity ${r.minSeverity ?? 60}+${w}`, check: `When ${CHECKS[r.only]} at ${r.place}`, news: `News mentioning “${r.keyword}”`, emergency: `Aircraft emergency${w}` }[r.type]; };
export async function addRule(r) { const c = Object.fromEntries(Object.entries({ ...r, id: Math.random().toString(36).slice(2, 9), on: true }).filter(([, v]) => v !== undefined)); for (const h of await post('/api/rules/check', { rules: [c] }).catch(() => [])) seen.add(h.key); save('rules', [c, ...rules()].slice(0, 50)); return describeRule(c); }
export const clearRules = () => save('rules', []);

const cache = new Map();
export async function check(p, fresh) { const k = `${p.lat},${p.lon}`, h = cache.get(k); if (!fresh && h && Date.now() - h.time < 120000) return h; const d = await api(`/api/place?lat=${p.lat}&lon=${p.lon}`, { timeout: 60000 }); cache.set(k, d); return d; }
const LV = ['ok', 'note', 'warn', 'bad'];
export const checkHtml = d => `<div class="checks">${d.checks.map(c => `<div class="chk ${c.level == null ? 'na' : LV[c.level]}"><b>${esc(c.name)}</b><span>${esc(c.text)}</span><small>${esc(c.source)}</small></div>`).join('')}</div><div class="note">${esc(d.note)}</div>`;

let open = null;
export async function render() {
  const p = all(), box = $('#plList'); if (!box) return;
  $('#plEmpty').hidden = !!p.length;
  box.innerHTML = p.map((x, i) => `<article class="pl" data-i="${i}"><header><button class="plh" data-a="open"><b>${esc(x.name)}</b><span class="pls" id="pls${i}">checking</span></button><button class="ib" data-a="del" title="Remove ${esc(x.name)}" aria-label="Remove ${esc(x.name)}">×</button></header><div class="plb" id="plb${i}" ${open === x.name ? '' : 'hidden'}></div></article>`).join('');
  box.onclick = e => { const a = e.target.closest('[data-a]'); if (!a) return; const x = p[+a.closest('.pl').dataset.i]; if (a.dataset.a === 'del') { if (confirm(`Remove ${x.name}?`)) remove(x.name); } else { open = open === x.name ? null : x.name; flyTo(x.lat, x.lon, 9); render(); } };
  $('#ruList').innerHTML = rules().length ? rules().map((r, i) => `<div class="ru"><span>${esc(describeRule(r))}</span><button class="ib" data-r="${i}" aria-label="Delete alert">×</button></div>`).join('') : '<div class="note">No alerts yet. Ask the assistant, for example: “Alert me if an earthquake above 5 hits near Quetta”.</div>';
  $('#ruList').onclick = e => { const i = e.target.dataset.r; if (i != null) save('rules', rules().filter((_, k) => k !== +i)); };
  $('#phone').hidden = !state.config.owner; $('#phoneNo').hidden = !!state.config.owner; if (document.activeElement !== $('#topic')) $('#topic').value = topic();
  await Promise.all(p.map(async (x, i) => { const s = $('#pls' + i); try { const d = await check(x); if (!s.isConnected) return; const w = d.checks.filter(c => c.level > 0).length; s.textContent = d.level == null || !d.checked ? 'not checked' : d.level === 0 ? `clear, ${d.checked} of ${d.total} checked` : `${d.status}, ${w} to read`; s.className = 'pls ' + (d.checked ? LV[d.level] : 'na'); $('#plb' + i).innerHTML = `<div class="note">${esc(d.where)} · checked ${ago(d.time)}</div>` + checkHtml(d); } catch (e) { if (s.isConnected) { s.textContent = 'not checked'; s.className = 'pls na'; s.title = e.message; } } }));
}

/* on-screen alerts */
const seen = new Set(store.get('seenRules', [])); let primed = false;
async function poll() {
  if (!rules().length || document.hidden) return;
  try { const h = await post('/api/rules/check', { rules: rules() }); for (const x of h) if (!seen.has(x.key)) { seen.add(x.key); emit('alert', x.title, x.body, x.lat, x.lon); } store.set('seenRules', [...seen].slice(-800)); } catch {}
}
export async function init() {
  if (state.config.owner) try { const w = await api('/api/watch'); if (!store.get('watchInit')) { if (!all().length) store.set('places', w.places); if (!rules().length) store.set('rules', w.rules); if (!topic()) store.set('topic', w.topic); store.set('watchInit', true); } sync(); } catch {}
  $('#plAdd').onsubmit = async e => { e.preventDefault(); const q = $('#plQ').value.trim(), n = $('#plN').value.trim(); if (!q) return; try { const g = await api('/api/gazetteer?q=' + encodeURIComponent(q)), r = g[0]?.score >= 1.9 ? g : await api('/api/geocode?q=' + encodeURIComponent(q)).catch(() => g); if (!r[0]) throw new Error('No place with that name'); add({ name: n || r[0].name.split(',')[0], lat: +r[0].lat.toFixed(4), lon: +r[0].lon.toFixed(4) }); $('#plQ').value = $('#plN').value = ''; } catch (x) { toast(esc(x.message), 'warn'); } };
  $('#plHere').onclick = () => { const c = viewCenter(); add({ name: $('#plN').value.trim() || 'Place ' + (all().length + 1), lat: +c.lat.toFixed(4), lon: +c.lon.toFixed(4) }); $('#plN').value = ''; };
  $('#plGps').onclick = () => navigator.geolocation?.getCurrentPosition(g => add({ name: $('#plN').value.trim() || 'Home', lat: +g.coords.latitude.toFixed(4), lon: +g.coords.longitude.toFixed(4) }), () => toast('The browser did not share your location', 'warn'));
  $('#topicF').onsubmit = async e => { e.preventDefault(); const v = $('#topic').value.trim(); if (v && !/^[A-Za-z0-9_-]{6,64}$/.test(v)) return toast('Use 6 to 64 letters, digits, - or _', 'warn'); store.set('topic', v); await sync(); try { if (v) { await post('/api/watch/test', {}); toast('Test alert sent to your phone', 'ok'); } else toast('Phone alerts are off', 'ok'); } catch (x) { toast('Test failed: ' + esc(x.message), 'warn'); } };
  $('#topicNew').onclick = () => { const a = crypto.getRandomValues(new Uint8Array(9)); $('#topic').value = 'nigehban-' + [...a].map(x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join(''); };
  render(); poll(); setInterval(poll, 60000); setInterval(() => { if (!document.hidden && $('#p-places').classList.contains('on')) render(); }, 300000);
}
