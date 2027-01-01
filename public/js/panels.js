// Side-panel tabs: alerts, news, cyber, markets, space, recon, live TV, setup.
import { $, $$, esc, state, store, api, ago, utc, fmtNum, pct, flyTo, on, emit, toast, inspect } from './core.js';
import { newsState, refresh } from './layers.js';
import { SKINS, setSkin } from './globe.js';

const item = (t, m, attrs = '') => `<div class="item" ${attrs}><div class="t">${t}</div>${m ? `<div class="m">${m}</div>` : ''}</div>`;
function bindFly(container, list, pos) {
  container.querySelectorAll('[data-i]').forEach(el => el.onclick = () => { const p = pos(list[+el.dataset.i]); if (p) flyTo(p[0], p[1], 6); });
}

/* ---------- ALERTS ---------- */
const qCol = m => m >= 6 ? '#ff2e4d' : m >= 4.5 ? '#ff7a3d' : '#ffb020';
const gCol = l => l === 'red' ? '#ff2e4d' : l === 'orange' ? '#ff8c1a' : '#3ecf6e';
const gName = { EQ: 'Earthquake', TC: 'Tropical cyclone', FL: 'Flood', VO: 'Volcano', DR: 'Drought', WF: 'Wildfire' };
let tick = { q: [], g: [], e: [] };
function ticker() {
  const parts = [...tick.g, ...tick.q, ...tick.e];
  if (parts.length) $('#tick').textContent = parts.join('     ◆     ');
}
on('quakes', qs => {
  const big = qs.filter(q => q.mag >= 4).sort((a, b) => b.mag - a.mag).slice(0, 40);
  $('#alQuakes').innerHTML = big.length ? big.map((q, i) => item(`<span class="tag" style="background:${qCol(q.mag)}">${q.mag.toFixed(1)}</span>${esc(q.place)}`, `${ago(q.time)} · depth ${q.depth?.toFixed(0)} km${q.tsunami ? ' · tsunami flag' : ''}`, `data-i="${i}"`)).join('') : '<div class="note">No M4+ earthquakes in this window.</div>';
  bindFly($('#alQuakes'), big, q => [q.lat, q.lon]);
  tick.q = big.slice(0, 8).map(q => `M${q.mag.toFixed(1)} ${q.place}`); ticker();
});
on('gdacs', gs => {
  const order = { red: 0, orange: 1, green: 2 };
  const l = gs.slice().sort((a, b) => order[a.level] - order[b.level] || new Date(b.from) - new Date(a.from)).slice(0, 40);
  $('#alGdacs').innerHTML = l.map((g, i) => item(`<span class="tag" style="background:${gCol(g.level)}">${esc(g.type)}</span>${esc(g.name || g.country)}`, `${esc(gName[g.type] || '')} · ${esc(g.country || '')} · ${ago(g.from)}`, `data-i="${i}"`)).join('') || '<div class="note">No current alerts.</div>';
  bindFly($('#alGdacs'), l, g => [g.lat, g.lon]);
  tick.g = l.filter(g => g.level !== 'green').slice(0, 6).map(g => `${g.level.toUpperCase()} ${gName[g.type] || g.type}: ${g.name || g.country}`); ticker();
});
on('events', es => {
  const l = es.slice().sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 40);
  $('#alEonet').innerHTML = l.map((e, i) => item(esc(e.title), `${esc(e.catTitle)} · ${ago(e.date)}`, `data-i="${i}"`)).join('');
  bindFly($('#alEonet'), l, e => [e.lat, e.lon]);
  tick.e = l.slice(0, 5).map(e => e.title); ticker();
});

/* ---------- NEWS ---------- */
const SPANS = ['1h', '6h', '12h', '24h', '3d'];
$('#newsQ').value = newsState.q;
$('#newsSpan').innerHTML = SPANS.map(s => `<button class="chip sm${s === newsState.span ? ' on' : ''}" data-s="${s}">${s}</button>`).join('');
$('#newsSpan').onclick = e => { const s = e.target.dataset.s; if (!s) return; newsState.span = s; store.set('newsSpan', s); $$('#newsSpan .chip').forEach(c => c.classList.toggle('on', c.dataset.s === s)); loadNews(); };
$('#newsF').onsubmit = e => { e.preventDefault(); newsState.q = $('#newsQ').value.trim() || 'world'; store.set('newsQ', newsState.q); loadNews(); };
async function loadNews() {
  const l = state.layers.news;
  if (l.on) return refresh(l);
  $('#newsList').innerHTML = '<div class="note">Loading…</div>';
  try { renderNews(await api(`/api/news?q=${encodeURIComponent(newsState.q)}&span=${newsState.span}`)); }
  catch (e) { $('#newsList').innerHTML = `<div class="note">News feed unavailable: ${esc(e.message)}</div>`; }
}
function renderNews(list) {
  $('#newsList').innerHTML = list.length ? list.map((n, i) => `<a class="item" href="${esc(n.url)}" target="_blank" rel="noopener"><div class="t">${esc(n.title)}</div><div class="m">${esc(n.domain)} · ${esc(n.country || '')} · ${ago(n.time)}${n.loc ? ` · <span style="color:var(--violet)" data-i="${i}">◎ ${esc(n.loc[2])}</span>` : ''}</div></a>`).join('') : '<div class="note">No articles for that search.</div>';
  $('#newsList').querySelectorAll('[data-i]').forEach(el => el.onclick = ev => { ev.preventDefault(); const n = list[+el.dataset.i]; flyTo(n.loc[0], n.loc[1], 5); });
}
on('news', renderNews);

/* ---------- CYBER ---------- */
on('cyber', d => renderCyber(d));
function renderCyber(d) {
  const c2 = d.c2.slice().sort((a, b) => String(b.last || b.first).localeCompare(String(a.last || a.first))).slice(0, 40);
  $('#cyC2').innerHTML = c2.length ? c2.map((c, i) => item(`<span class="mono">${esc(c.ip)}:${esc(c.port)}</span> · ${esc(c.malware)}`, `${esc(c.cname)} · ${esc(c.as || '')} · ${esc(c.status || '')} · seen ${esc(c.last || c.first || '')}`, `data-i="${i}"`)).join('') : '<div class="note">Feodo Tracker currently lists no active C2 servers.</div>';
  bindFly($('#cyC2'), c2, c => [c.lat, c.lon]);
  $('#cyKev').innerHTML = (d.kevTotal ? `<div class="note">${fmtNum(d.kevTotal, 0)} vulnerabilities in the catalogue. Newest first:</div>` : '') + d.vulns.map(v => `<a class="item" href="https://nvd.nist.gov/vuln/detail/${encodeURIComponent(v.cve)}" target="_blank" rel="noopener"><div class="t"><span class="mono">${esc(v.cve)}</span> ${v.ransomware ? '<span class="tag" style="background:var(--hot)">RANSOMWARE</span>' : ''}</div><div class="t">${esc(v.vendor)} ${esc(v.product)}: ${esc(v.name)}</div><div class="m">Added ${esc(v.added)} · fix due ${esc(v.due)}</div></a>`).join('');
}
async function loadCyber() {
  if (state.layers.cyber.on) return;
  try { renderCyber(await api('/api/cyber')); } catch (e) { $('#cyC2').innerHTML = `<div class="note">Cyber feeds unavailable: ${esc(e.message)}</div>`; }
}

/* ---------- MARKETS ---------- */
const CNAME = { bitcoin: 'Bitcoin', ethereum: 'Ethereum', solana: 'Solana', binancecoin: 'BNB', ripple: 'XRP', dogecoin: 'Dogecoin', cardano: 'Cardano', tether: 'Tether' };
const tile = (k, v, extra = '') => `<div class="tile"><div class="k">${k}</div><div class="v">${v}</div><div class="k">${extra}</div></div>`;
async function loadMarkets() {
  try {
    const d = await api('/api/markets');
    $('#mkIdx').innerHTML = d.indices.map(x => tile(esc(x.name), fmtNum(x.v, 2), pct(x.ch) + ` <span style="opacity:.7">vs ${esc(x.vs || 'prev close')}</span>`)).join('') || '<div class="note">Index feed unavailable right now.</div>';
    $('#mkCrypto').innerHTML = d.crypto.sort((a, b) => b.usd - a.usd).map(x => tile(CNAME[x.id] || esc(x.id), '$' + fmtNum(x.usd, x.usd < 10 ? 4 : 2), pct(x.ch))).join('');
    $('#mkFx').innerHTML = d.forex.map(x => tile(x.c, fmtNum(x.v, 3))).join('');
    $('#mkNote').textContent = `Indices & commodities: Yahoo Finance / Stooq (delayed). Crypto: CoinGecko. Forex: ExchangeRate-API${d.fxTime ? ', updated ' + d.fxTime : ''}. Not investment advice.`;
  } catch (e) { $('#mkIdx').innerHTML = `<div class="note">Markets unavailable: ${esc(e.message)}</div>`; }
}

/* ---------- SPACE ---------- */
const kpCol = k => k >= 7 ? '#ff2e4d' : k >= 5 ? '#ff8c1a' : k >= 4 ? '#ffd23f' : '#19e3b1';
on('space', d => renderSpace(d));
function renderSpace(d) {
  const last = d.kp.at(-1);
  $('#spWx').innerHTML = `
    <div class="scale">${d.scales ? ['R', 'S', 'G'].map(k => tile(`${k}-scale`, `${k}${d.scales[k] ?? 0}`, { R: 'radio blackout', S: 'radiation storm', G: 'geomagnetic storm' }[k])).join('') : ''}</div>
    <div class="note">Planetary Kp index, last ${d.kp.length} readings${last ? ` · now <b style="color:${kpCol(last[1])}">${last[1].toFixed(2)}</b>` : ''} (5+ = storm, aurora further from poles)</div>
    <div class="bars">${d.kp.map(([t, k]) => `<i title="${esc(t)}: Kp ${k}" style="height:${Math.max(4, (k / 9) * 100)}%;background:${kpCol(k)}"></i>`).join('')}</div>`;
  const crafts = {};
  d.people.forEach(p => (crafts[p.craft] ||= []).push(p.name));
  $('#spPeople').innerHTML = Object.entries(crafts).map(([c, n]) => item(`${esc(c)} · ${n.length}`, n.map(esc).join(', '))).join('') || '<div class="note">Crew list unavailable.</div>';
  $('#spLaunch').innerHTML = d.launches.map((l, i) => item(esc(l.name), `${utc(l.net)} (${ago(l.net)}) · ${esc(l.provider || '')} · ${esc(l.loc || '')} · ${esc(l.status || '')}`, `data-i="${i}"`)).join('');
  bindFly($('#spLaunch'), d.launches, l => Number.isFinite(l.lat) ? [l.lat, l.lon] : null);
}
async function loadSpace() {
  if (state.layers.launches.on && state.layers.launches.ok) return;
  try { renderSpace(await api('/api/space')); } catch (e) { $('#spWx').innerHTML = `<div class="note">Space feeds unavailable: ${esc(e.message)}</div>`; }
}

/* ---------- RECON ---------- */
const TOOLS = [['all', 'Run all'], ['dns', 'DNS'], ['whois', 'WHOIS / RDAP'], ['ssl', 'SSL cert'], ['headers', 'Security headers'], ['ip', 'IP → map']];
let tool = 'all';
$('#reconTools').innerHTML = TOOLS.map(t => `<button class="chip sm${t[0] === tool ? ' on' : ''}" data-t="${t[0]}">${t[1]}</button>`).join('');
$('#reconTools').onclick = e => { const t = e.target.dataset.t; if (!t) return; tool = t; $$('#reconTools .chip').forEach(c => c.classList.toggle('on', c.dataset.t === t)); };
const kv = obj => `<dl class="kv">${Object.entries(obj).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length)).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(Array.isArray(v) ? v.map(x => typeof x === 'object' ? JSON.stringify(x) : x).join('\n') : typeof v === 'object' ? JSON.stringify(v) : v).replace(/\n/g, '<br>')}</dd>`).join('')}</dl>`;
$('#reconF').onsubmit = async e => {
  e.preventDefault();
  const q = $('#reconQ').value.trim(); if (!q) return;
  const run = tool === 'all' ? ['dns', 'whois', 'ssl', 'headers', 'ip'] : [tool];
  $('#reconOut').innerHTML = run.map(t => `<h4>${TOOLS.find(x => x[0] === t)[1]}</h4><div id="ro_${t}" class="note">Running…</div>`).join('');
  await Promise.all(run.map(async t => {
    const box = document.getElementById('ro_' + t);
    try {
      const d = await api(`/api/recon/${t}?q=${encodeURIComponent(q)}`);
      if (t === 'headers') { const sec = d.security; delete d.security; box.innerHTML = `<div class="tile"><div class="k">Security header score</div><div class="v" style="color:${d.score >= 70 ? 'var(--acc)' : d.score >= 40 ? 'var(--warn)' : 'var(--hot)'}">${d.score}/100</div></div>` + kv(d) + kv(Object.fromEntries(Object.entries(sec).map(([k, v]) => [k, v || '✗ missing']))); }
      else if (t === 'whois') { d.entities = (d.entities || []).map(x => `${x.name} (${(x.roles || []).join(', ')})`); box.innerHTML = kv(d); }
      else box.innerHTML = kv(d);
      box.className = '';
      if (t === 'ip' && Number.isFinite(d.lat)) { flyTo(d.lat, d.lon, 9); L.marker([d.lat, d.lon], { icon: L.divIcon({ className: '', html: '<div class="ic ic-pin">⌖</div>', iconSize: [22, 22], iconAnchor: [11, 11] }) }).bindPopup(`<b>${esc(d.ip)}</b><div class="m">${esc(d.city)}, ${esc(d.country)} · ${esc(d.isp)}</div>`).addTo(state.map).openPopup(); }
    } catch (err) { box.textContent = err.message; box.style.color = 'var(--hot)'; }
  }));
};

/* ---------- LIVE TV ---------- */
const TV = [['Al Jazeera', 'UCNye-wNBqNL5ZzHSJj3l8Bg'], ['DW News', 'UCknLrEdhRCp1aegoMqRaCZg'], ['France 24', 'UCQfwfsi5VrQ8yKZ-UWmAEFg'], ['Sky News', 'UCoMdktPbSTixAyNGwb-UYkQ'], ['Bloomberg', 'UCIALMKvObZNtJ6AmdCLP7Lg'], ['Euronews', 'UCSrZ3UV4jOidv8ppoVuvW9Q'], ['NASA', 'UCLA_DiR1FfKNvjuUpBHmylQ']];
$('#tvChips').innerHTML = TV.map((t, i) => `<button class="chip" data-i="${i}">${t[0]}</button>`).join('');
$('#tvChips').onclick = e => {
  const i = e.target.dataset.i; if (i == null) return;
  $$('#tvChips .chip').forEach(c => c.classList.toggle('on', c === e.target));
  $('#tvFrame').src = `https://www.youtube.com/embed/live_stream?channel=${TV[i][1]}&autoplay=1&mute=1`;
};

/* ---------- SETUP ---------- */
export function renderSetup() {
  const c = state.config;
  $('#aiState').innerHTML = c.ai ? `Connected to <b>${esc(c.ai.name)}</b> (${esc(c.ai.model)}), plus built-in commands.` : 'Running on built-in commands, in English, Roman Urdu and Urdu.';
  $('#aiF').hidden = !c.owner;
  const row = (ok, name, how) => `<div class="lay"><span class="dot" style="background:${ok ? 'var(--acc)' : 'var(--hot)'}"></span><span class="nm">${name}<small>${ok ? 'enabled' : how}</small></span></div>`;
  $('#cfg').innerHTML = row(true, 'Live ships (AIS)', 'Open Waters — free, no key') + row(c.firms, 'NASA FIRMS fires', 'free key from firms.modaps.eosdis.nasa.gov, as FIRMS_MAP_KEY in .env') + row(c.opensky, 'OpenSky login (faster global flights)', 'Optional: OPENSKY_CLIENT_ID / SECRET in .env');
  const skin = store.get('skin', 'night');
  $('#globeSkin').innerHTML = SKINS.map(s => `<button class="chip sm${s[0] === skin ? ' on' : ''}" data-k="${s[0]}">${s[1]}</button>`).join('');
}
$('#aiF').onsubmit = async e => {
  e.preventDefault(); const key = $('#aiK').value, value = $('#aiV').value.trim();
  try { const r = await fetch('/api/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, value }) }), j = await r.json(); if (!r.ok) throw new Error(j.error); state.config.ai = j.ai; $('#aiV').value = ''; renderSetup(); toast(value ? 'Key saved. Ask an open question to try it.' : 'Key removed', 'ok'); } catch (x) { toast('Could not save: ' + esc(x.message), 'warn'); }
};
$('#globeSkin').onclick = e => { const k = e.target.dataset.k; if (!k) return; setSkin(k); store.set('skin', k); renderSetup(); };

/* ---------- tab switching + lazy loads ---------- */
const loaded = {};
const loadAlerts = async () => { for (const [k, u] of [['quakes', '/api/quakes?range=day'], ['gdacs', '/api/gdacs'], ['events', '/api/events']]) if (!state.layers[k].on) api(u).then(d => emit(k, d)).catch(() => {}); };
const LOADERS = { alerts: loadAlerts, news: loadNews, cyber: loadCyber, markets: loadMarkets, space: loadSpace };
const GROUPS = { now: ['now'], solve: ['solve'], places: ['places'], layers: ['layers'], intel: ['news', 'alerts', 'cyber', 'markets', 'space', 'tv'], lab: ['lab'], tools: ['tools', 'recon', 'setup'] };
const NAMES = { news: 'News', alerts: 'Alerts', cyber: 'Cyber', markets: 'Markets', space: 'Space', tv: 'Live TV', tools: 'Draw and save', recon: 'Website check', setup: 'Setup' };
export function openTab(p) {
  if (!document.getElementById('p-' + p)) p = 'now';
  const g = Object.keys(GROUPS).find(k => GROUPS[k].includes(p));
  $$('#tabs button').forEach(b => { b.classList.toggle('on', b.dataset.g === g); b.setAttribute('aria-current', b.dataset.g === g); });
  const sub = GROUPS[g]; $('#subtabs').hidden = sub.length < 2;
  $('#subtabs').innerHTML = sub.map(k => `<button class="chip sm${k === p ? ' on' : ''}" data-p="${k}">${NAMES[k]}</button>`).join('');
  $$('.pane').forEach(x => x.classList.toggle('on', x.id === 'p-' + p));
  emit('openPanel');
  store.set('tab', p); store.set('sub_' + g, p);
  if (LOADERS[p] && !loaded[p]) { loaded[p] = true; LOADERS[p](); }
  emit('tab', p);
}
$('#tabs').onclick = e => { const g = e.target.dataset.g; if (g) openTab(store.get('sub_' + g, GROUPS[g][0])); };
$('#subtabs').onclick = e => { const p = e.target.dataset.p; if (p) openTab(p); };
setInterval(() => { if (loaded.markets && !document.hidden) loadMarkets(); }, 120000);
setInterval(() => { if (loaded.space && !document.hidden) loadSpace(); }, 1800000);
