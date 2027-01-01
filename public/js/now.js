// "Now": the ranked incident list, one incident in full, feed health, the time slider and the printable report.
import { $, esc, state, store, api, ago, utc, on, emit, flyTo, toast, download } from './core.js';
import { bandCol, redrawAll2d, refresh, enable, layerList } from './layers.js';
import { impactHtml, showImpact } from './brain.js';
import * as places from './places.js';
import * as S from './science.js';

let data = null, filter = 'all';
const G = { all: 'All', nat: 'Natural', air: 'Air and GPS', sea: 'Sea' }, KG = { quake: 'nat', eq: 'nat', tc: 'nat', fl: 'nat', vo: 'nat', wf: 'nat', dr: 'nat', space: 'nat', aircraft: 'air', gps: 'air', ship: 'sea' };
on('incidents', d => { data = d; render(); });
function render() {
  const it = data.incidents.filter(i => filter === 'all' || KG[i.kind] === filter), bad = Object.entries(data.health).filter(([, h]) => !h.ok), ok = Object.keys(data.health).length - bad.length;
  $('#nowF').innerHTML = Object.entries(G).map(([k, v]) => `<button class="chip sm${k === filter ? ' on' : ''}" data-f="${k}">${v}</button>`).join('');
  $('#nowF').onclick = e => { const f = e.target.dataset.f; if (f) { filter = f; render(); } };
  $('#nowList').innerHTML = it.map(i => `<button class="inc" data-inc="${esc(i.id)}" style="--c:${bandCol[i.band]}"><span class="score">${i.severity}</span><span class="ib2"><b>${esc(i.title)}</b><span>${esc(i.summary)}</span><small>${ago(i.time)} · ${i.sources.map(s => esc(s.name)).join(', ')}</small></span></button>`).join('') || `<div class="empty">${ok ? 'Nothing significant in the feeds right now.' : 'No feed has answered yet. Check the internet connection of the computer running NIGEHBAN.'}</div>`;
  $('#nowHealth').innerHTML = `<summary>${bad.length ? `${bad.length} of ${ok + bad.length} sources not answering` : `All ${ok} sources answering`} · updated ${ago(data.time)}</summary>${Object.entries(data.health).map(([n, h]) => `<div class="hl ${h.ok ? '' : 'na'}"><span>${esc(n)}</span><small>${h.ok ? ago(h.t) : esc(h.error || 'no answer')}</small></div>`).join('')}`;
}
export async function openIncident(id) {
  let i; try { i = await api('/api/incident?id=' + encodeURIComponent(id)); } catch (e) { return toast(esc(e.message), 'warn', 4000); }
  if (i.impact) { const d = { ...i.impact, lat: i.lat, lon: i.lon, mag: i.q.mag }; showImpact(d); } else flyTo(i.lat, i.lon, 6);
  detail(`<header style="--c:${bandCol[i.band]}"><span class="score">${i.severity}</span><div><h3>${esc(i.title)}</h3><p>${esc(i.place || '')} · ${utc(i.time)} (${ago(i.time)})</p></div></header>
    <h4>Why this score</h4><div class="why">${i.why.map(w => `<div><b>${w.points < 0 ? '−' + -w.points : w.points ? '+' + w.points : '='}</b><span>${esc(w.label)}<small>${esc(w.detail)}</small></span></div>`).join('')}</div>${i.kind === 'quake' ? '<div class="note">For earthquakes, 25 means about a 1% chance of 10 or more deaths, 50 about 10%, 75 about 50%.</div>' : ''}
    ${i.impact ? '<h4>Who and what is affected</h4>' + impactHtml(i.impact) : i.cities?.length ? `<h4>Cities nearby</h4><div class="note">${i.cities.map(c => `${esc(c.name)} (${c.km} km, ${c.pop.toLocaleString()} people)`).join(', ')}</div>` : ''}
    ${i.news?.length ? `<h4>Reported by</h4><div class="list">${i.news.map(n => `<a class="item" href="${esc(/^https?:/.test(n.url) ? n.url : '#')}" target="_blank" rel="noopener"><div class="t">${esc(n.title)}</div><div class="m">${esc(n.domain)}</div></a>`).join('')}</div>` : ''}
    <h4>Sources · ${esc(i.confidence)} confidence</h4><div class="chips">${i.sources.map(s => `<a class="chip" href="${esc(/^https?:/.test(s.url || '') ? s.url : '#')}" target="_blank" rel="noopener">${esc(s.name)} ↗</a>`).join('')}</div>`);
}
export async function openQuake(id) { const q = (await api('/api/quakes?range=week').catch(() => [])).concat(state.layers.quakes.items).find(x => x.id === id); if (!q) return toast('That earthquake is no longer in the feed', 'warn'); if (data?.incidents.some(i => i.id === 'q-' + id)) return openIncident('q-' + id); const d = await api(`/api/impact?id=${encodeURIComponent(q.id)}&lat=${q.lat}&lon=${q.lon}&mag=${Math.max(3, q.mag)}&depth=${Math.max(0, q.depth)}&time=${q.time}`); showImpact(d); detail(`<header style="--c:#f5a63c"><span class="score">M${q.mag.toFixed(1)}</span><div><h3>${esc(q.place)}</h3><p>${utc(q.time)} (${ago(q.time)}) · ${Math.round(q.depth)} km deep</p></div></header><h4>Who and what is affected</h4>${impactHtml(d)}`); }
export function detail(html) { if ($('#detail').classList.contains('wide')) emit('detailClosed'); $('#dtBody').innerHTML = html; $('#detail').hidden = false; $('#dtBody').scrollTop = 0; }

/* ---------- time slider ---------- */
let timer = null; const SPAN = 7 * 864e5; let end = 0, prev = null;
export function replay(onOff) {
  const box = $('#replay'); if (onOff === !box.hidden) return; clearInterval(timer); timer = null;
  if (onOff) { end = Date.now(); box.hidden = false; const q = state.layers.quakes; prev = q.opts.range; q.opts.range = 'week'; document.getElementById('c_quakes').checked = true; if (!q.on) enable('quakes', true); else refresh(q); $('#rpR').value = 0; set(0); play(); }
  else { box.hidden = true; state.tcut = null; const q = state.layers.quakes; q.opts.range = prev || 'day'; refresh(q); redraw(); }
  document.body.classList.toggle('replaying', onOff);
}
function redraw() { redrawAll2d(); emit('dirty3d'); }
function set(v) { state.tcut = end - SPAN + SPAN * v / 1000; $('#rpT').textContent = v >= 1000 ? 'Now' : new Date(state.tcut).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); $('#rpN').textContent = `${state.layers.quakes.items.filter(q => q.time <= state.tcut).length} earthquakes`; redraw(); }
function play() { if (timer) { clearInterval(timer); timer = null; $('#rpP').textContent = 'Play'; return; } if (+$('#rpR').value >= 1000) $('#rpR').value = 0; $('#rpP').textContent = 'Pause'; timer = setInterval(() => { const v = Math.min(1000, +$('#rpR').value + 5); $('#rpR').value = v; set(v); if (v >= 1000) play(); }, 120); }
$('#rpP').onclick = play; $('#rpX').onclick = () => replay(false); $('#rpR').oninput = e => { if (timer) play(); set(+e.target.value); };

/* ---------- report ---------- */
export async function report(p) {
  const d = await api('/api/incidents'), pl = p ? [p] : places.all(), ck = await Promise.all(pl.map(x => places.check(x, true).catch(() => null))), it = p ? d.incidents.filter(i => i.country === p.name || S.km(p.lat, p.lon, i.lat, i.lon) < (p.type === 'country' ? 1200 : 800)) : d.incidents, bad = Object.entries(d.health).filter(([, h]) => !h.ok).map(([n]) => n), now = new Date();
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>NIGEHBAN situation report ${now.toISOString().slice(0, 16)}Z</title><style>body{font:11pt/1.45 "Segoe UI",system-ui,sans-serif;color:#16201b;max-width:190mm;margin:14mm auto;padding:0 6mm}h1{font-size:19pt;margin:0}h2{font-size:12.5pt;margin:20px 0 6px;border-bottom:1.5px solid #16201b;padding-bottom:3px}table{border-collapse:collapse;width:100%;font-size:10pt}td,th{text-align:left;padding:5px 8px 5px 0;border-bottom:1px solid #cfd8d2;vertical-align:top}tr{break-inside:avoid}.s{font-weight:700;width:34px}.m{color:#56645c;font-size:9.5pt}@media print{body{margin:0 auto}button{display:none}}</style></head><body>
  <h1>Situation report${p ? ': ' + esc(p.name) : ''}</h1><p class="m">NIGEHBAN نگہبان · ${now.toUTCString()} · generated automatically from public feeds, not an official warning</p>
  <h2>Summary</h2><p>${it.length ? `${it.length} active incident${it.length > 1 ? 's' : ''}, ${it.filter(i => i.severity >= 50).length} rated high or critical. Most serious: ${esc(it[0].title)} (${it[0].severity} of 100), ${esc(it[0].summary)}.` : 'No significant incident in the feeds that answered.'}${bad.length ? ` <b>Not checked:</b> ${esc(bad.join(', '))}.` : ''}</p>
  ${it.length ? `<h2>Incidents</h2><table><tr><th>Score</th><th>Incident</th><th>Evidence</th></tr>${it.slice(0, 25).map(i => `<tr><td class="s">${i.severity}</td><td><b>${esc(i.title)}</b><br><span class="m">${esc(i.place || '')}<br>${utc(i.time)}</span></td><td>${i.why.map(w => esc(w.detail)).join('; ')}<br><span class="m">${i.sources.map(s => esc(s.name)).join(', ')} · ${esc(i.confidence)}</span></td></tr>`).join('')}</table>` : ''}
  ${pl.map((x, k) => ck[k] ? `<h2>${esc(x.name)}: ${esc(ck[k].status)}</h2><table>${ck[k].checks.map(c => `<tr><td style="width:120px">${esc(c.name)}</td><td>${c.level > 0 ? '<b>' : ''}${esc(c.text)}${c.level > 0 ? '</b>' : ''}</td><td class="m">${esc(c.source)}</td></tr>`).join('')}</table>` : '').join('')}
  <h2>How to read this</h2><p class="m">The score adds the listed evidence (0 to 100). For earthquakes, 25 means about a 1% chance of 10 or more deaths, 50 about 10%, 75 about 50%. Shaking is estimated with Allen, Wald and Worden (2012) and can be off by about one intensity unit; where USGS has published an impact estimate, that is used. City population counts only cities above 15,000 people. Ship and GPS findings are leads, not proof of intent. Follow local authorities.</p></body></html>`;
  detail(`<header style="--c:#e9b949"><div><h3>Situation report</h3><p>${p ? esc(p.name) : 'Worldwide and my places'} · ${utc(now)}</p></div></header><div class="chips"><button class="chip" id="repP">Print or save as PDF</button><button class="chip" id="repD">Download HTML</button></div><iframe id="repF" title="Situation report" sandbox="allow-same-origin allow-modals"></iframe>`);
  $('#repF').srcdoc = html; $('#repP').onclick = () => $('#repF').contentWindow.print(); $('#repD').onclick = () => download(`nigehban-report-${now.toISOString().slice(0, 16).replace(/[:T]/g, '-')}.html`, html, 'text/html');
}
