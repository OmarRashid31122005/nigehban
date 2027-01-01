// Lab: the parts of NIGEHBAN that can be tested, and tools for doing research with its data.
import { $, esc, state, api, ago, toast, download, viewCenter, flyTo } from './core.js';
import { reliability, fmdChart } from './charts.js';
import { TOOLS, TEST_BINS, analyseRegion, csv } from './brain.js';
import { detail } from './now.js';
const pc = v => Math.round(v * 100) + '%';
const val = (v, u) => typeof v === 'string' ? v : `${v.toLocaleString('en')}${u === '%' ? '%' : u ? ' ' + u : ''}`;
async function scores() {
  const d = await fetch('/data/scores.json').then(r => r.json()).catch(() => null); if (!d) return;
  let g = ''; $('#lbScore').innerHTML = d.rows.map(r => { const head = r.group && r.group !== g ? `<h4>${esc(g = r.group)}</h4>` : ''; const m = r.unit === '%' ? 100 : Math.max(r.old || 0, typeof r.new === 'number' ? r.new : 0) || 1, bar = (v, c, n) => `<div class="sb ${c}"><i style="width:${Math.max(1.5, 100 * v / m)}%"></i><span>${n} ${esc(val(v, r.unit))}</span></div>`; return head + `<details class="sc"><summary><b>${esc(r.task)}</b><small>${esc(r.what)}</small>${r.better === 'text' ? `<p class="sbt">${esc(r.new)}</p>` : bar(r.old, 'was', r.oldName || 'before') + bar(r.new, 'now', r.oldName ? 'NIGEHBAN' : 'now')}</summary><div class="note"><b>How:</b> ${esc(r.method)}. ${esc(r.also)}</div></details>`; }).join('') + `<details class="sc"><summary><b>Tried and rejected</b><small>Methods that did not earn their place</small></summary><div class="note">${d.tried.map(esc).join('<br>')}</div></details>`;
}
export async function load() {
  scores();
  $('#lbTest').innerHTML = reliability(TEST_BINS);
  try {
    const d = await api('/api/lab/ledger'), w = d.entries.filter(e => e.y == null);
    $('#lbLed').innerHTML = `<div class="tiles"><div><b>${d.graded}</b><span>graded</span></div><div><b>${w.length}</b><span>waiting</span></div><div><b>${d.brier == null ? 'none yet' : d.brier.toFixed(3)}</b><span>Brier score, 0 is perfect</span></div></div>` + (d.entries.length ? `<table class="tbl"><thead><tr><th>Earthquake</th><th>Chance of M5+</th><th>Result</th></tr></thead><tbody>${d.entries.slice(0, 12).map(e => `<tr><td>M${e.mag.toFixed(1)} ${esc(e.place)}<br><small>${ago(e.from)}</small></td><td><b>${pc(e.p)}</b></td><td>${e.y == null ? 'due ' + ago(e.to) : e.y ? `yes, ${e.n}` : 'no'}</td></tr>`).join('')}</tbody></table>` : '<div class="note">The first forecast is written when the next M6 or larger earthquake happens.</div>');
  } catch (e) { $('#lbLed').innerHTML = `<div class="note">Not available: ${esc(e.message)}</div>`; }
}
$('#lbRun').onclick = async e => {
  const b = e.target; b.disabled = true; b.textContent = 'Downloading the catalogue, about 30 seconds';
  try { const d = await api('/api/lab/backtest', { timeout: 90000 }); $('#lbBack').innerHTML = reliability(d.bins) + `<div class="note"><b>${d.n} earthquakes of M6 or more since January 2024, after this model was finished.</b> Average forecast ${pc(d.mean)}, happened ${pc(d.observed)}. Error (Brier) ${d.brier.toFixed(3)}, against ${d.old.toFixed(3)} for the old model and ${d.reference.toFixed(3)} for a constant guess.</div>`; }
  catch (x) { toast('Test failed: ' + esc(x.message), 'warn'); } b.disabled = false; b.textContent = 'Run the test on this computer';
};
let last = null;
$('#lbReg').onsubmit = async e => {
  e.preventDefault(); const o = $('#lbOut'); o.innerHTML = '<div class="note">Reading the USGS catalogue…</div>';
  try {
    const q = $('#lbP').value.trim(); let p; if (q) { p = (await api('/api/gazetteer?q=' + encodeURIComponent(q)))[0] || (await api('/api/geocode?q=' + encodeURIComponent(q)))[0]; if (!p) throw new Error('No place with that name'); } else { const c = viewCenter(); p = { name: 'map centre', lat: c.lat, lon: c.lon }; }
    flyTo(p.lat, p.lon, 6); const d = last = await analyseRegion(p, +$('#lbR').value, +$('#lbY').value); o.innerHTML = (d.b ? fmdChart(d) : `<div class="note">Only ${d.n} earthquakes found: too few for a reliable b-value (50 needed).</div>`) + '<button class="chip" id="lbCsv">Download this catalogue (CSV)</button>';
    $('#lbCsv').onclick = () => download(`usgs-${esc(d.place).replace(/\W+/g, '-')}.csv`, csv([['time_utc', 'magnitude', 'lat', 'lon', 'depth_km'], ...last.events.map(v => [new Date(v[0]).toISOString(), ...v.slice(1)])]), 'text/csv');
  } catch (x) { o.innerHTML = `<div class="note">${esc(x.message)}</div>`; }
};
$('#lbSc').onsubmit = async e => { e.preventDefault(); try { const r = await TOOLS.scenario.run({ place: $('#scP').value.trim() || undefined, mag: +$('#scM').value, depth: +$('#scD').value }, 'en'); detail(`<header style="--c:#f5a63c"><span class="score">M${(+$('#scM').value).toFixed(1)}</span><div><h3>What if: ${esc($('#scP').value.trim() || 'map centre')}</h3><p>A planning exercise, not a prediction</p></div></header>${r.html}`); } catch (x) { toast(esc(x.message), 'warn'); } };
const LOG = { gps: ['/api/gps', d => [['cell', 'lat', 'lon', 'aircraft', 'poor_accuracy', 'percent', 'low95', 'level', 'time_utc'], ...d.cells.map(c => [c.key, c.lat, c.lon, c.n, c.bad, c.pct, c.low95, c.level, new Date(c.t).toISOString()])]], sea: ['/api/sea', d => [['mmsi', 'name', 'lat', 'lon', 'last_heard_utc', 'speed_kn', 'silent_min', 'chance_to_hear_per_check', 'neighbours', 'neighbours_heard', 'evidence', 'above_alarm_level', 'on_sanctions_list'], ...d.gaps.map(g => [g.id, g.name, g.lat, g.lon, new Date(g.t).toISOString(), g.sog, Math.round(g.silent), g.chance, g.near, g.heard, g.llr, g.sure, g.listed])]], history: ['/api/history', d => [['id', 'kind', 'title', 'lat', 'lon', 'started_utc', 'first_seen_utc', 'last_seen_utc', 'max_severity'], ...d.map(h => [h.id, h.kind, h.title, h.lat, h.lon, new Date(h.time).toISOString(), new Date(h.first).toISOString(), new Date(h.last).toISOString(), h.severity])]], ledger: ['/api/lab/ledger', d => [['quake_id', 'place', 'magnitude', 'issued_utc', 'until_utc', 'radius_km', 'target_magnitude', 'chance', 'chance_old_model', 'outcome', 'count'], ...d.entries.map(e => [e.id, e.place, e.mag, new Date(e.from).toISOString(), new Date(e.to).toISOString(), Math.round(e.r), e.target || 5.5, e.p.toFixed(4), e.old?.toFixed(4) ?? '', e.y ?? '', e.n ?? ''])]] };
$('#lbExp').onclick = async e => { const k = e.target.dataset.x; if (!k) return; try { const r = LOG[k][1](await api(LOG[k][0])); if (r.length < 2) return toast('Nothing recorded yet', 'warn', 4000); download(`nigehban-${k}-${new Date().toISOString().slice(0, 10)}.csv`, '\ufeff' + csv(r), 'text/csv'); } catch (x) { toast(esc(x.message), 'warn'); } };
