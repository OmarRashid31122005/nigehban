// App start-up: map, basemaps, layer list, URL state, search, clock, shortcuts, notifications.
import { $, $$, esc, state, store, api, on, emit, toast, inspect, flyTo, copyText, wrapLon } from './core.js';
import { layerList, enable, refresh, redrawAll2d, entityCount, searchEntities, initFast, fast, moving, hit, pointInfo } from './layers.js';
import { initGlobe, show3d, draw3d, baseChanged, setSpin, setCelest } from './globe.js';
import { openTab, renderSetup } from './panels.js';
import { initTools, finish, cancelTool, toolActive } from './tools.js';
import { ui, teach } from './brain.js';
import { openIncident, openQuake, replay, report, detail } from './now.js';
import * as places from './places.js';
import * as dock from './dock.js';
import * as lab from './lab.js';

/* ---------- URL state ---------- */
const url = new URLSearchParams(location.search);
const urlView = (url.get('v') || '').split(',').map(Number);

/* ---------- map ---------- */
const map = L.map('map', {
  zoomControl: false, worldCopyJump: true, minZoom: 2, maxZoom: 20, preferCanvas: true, attributionControl: true,
  zoomSnap: 0.25, zoomDelta: 0.5, wheelPxPerZoomLevel: 110, inertiaDeceleration: 2600,
  maxBounds: [[-85, -100000], [85, 100000]], maxBoundsViscosity: 1,
});
// never show empty space above/below the world
function fitMinZoom() { map.setMinZoom(Math.max(1, Math.ceil(Math.log2(map.getSize().y / 256) * 4) / 4)); }
fitMinZoom(); addEventListener('resize', fitMinZoom);
state.map = map;
L.control.zoom({ position: 'bottomright' }).addTo(map);
L.control.scale({ position: 'bottomright', imperial: false }).addTo(map);
map.createPane('wx').style.zIndex = 340;
const night = map.createPane('night'); night.style.zIndex = 350; night.style.pointerEvents = 'none';
map.createPane('moving').style.cssText += ';z-index:445;pointer-events:none'; const fp = map.createPane('fast'); fp.style.zIndex = 450; fp.style.pointerEvents = 'none';
const clampLat = v => Math.max(-70, Math.min(75, v));
if (urlView.length === 3 && urlView.every(Number.isFinite)) map.setView([clampLat(urlView[0]), urlView[1]], Math.max(urlView[2], map.getMinZoom()));
else { const v = store.get('view'); v ? map.setView([clampLat(v[0]), v[1]], Math.max(v[2], map.getMinZoom())) : map.setView([25, 50], 3.5); }

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
const esri = (svc, o = {}) => L.tileLayer(`${ESRI}${svc}/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 20, maxNativeZoom: 19, ...o });
const BASES = {
  dark: [esri('Canvas/World_Dark_Gray_Base', { maxNativeZoom: 16, attribution: 'Tiles © Esri, HERE, Garmin, © OpenStreetMap contributors' }), esri('Canvas/World_Dark_Gray_Reference', { maxNativeZoom: 16, opacity: 0.9 })],
  // Google-style hybrid: sub-metre imagery + road network + place names
  hybrid: [esri('World_Imagery', { attribution: 'Imagery © Esri, Maxar, Earthstar Geographics, USDA, USGS, AeroGRID, IGN' }), esri('Reference/World_Transportation', { opacity: 0.9 }), esri('Reference/World_Boundaries_and_Places')],
  sat: [esri('World_Imagery', { attribution: 'Imagery © Esri, Maxar, Earthstar Geographics, USDA, USGS, AeroGRID, IGN' })],
  streets: [esri('World_Street_Map', { attribution: 'Tiles © Esri, HERE, Garmin, USGS, © OpenStreetMap contributors' })],
  terrain: [esri('World_Topo_Map', { attribution: 'Tiles © Esri, HERE, Garmin, FAO, NOAA, USGS' })],
};
function setBase(b) {
  if (!BASES[b]) b = 'dark';
  Object.values(BASES).flat().forEach(t => map.removeLayer(t));
  BASES[b].forEach(t => t.addTo(map).bringToBack());
  state.base = b; $('#baseSel').value = b; store.set('base', b);
  baseChanged(); emit('viewChanged'); emit('counts');
}
$('#baseSel').onchange = e => setBase(e.target.value);
setBase(url.get('b') || store.get('base', 'dark'));

/* ---------- layer list UI ---------- */
const W_ = ['incidents', 'places'];
const PRESETS = [
  ['Essentials', [...W_, 'quakes', 'events', 'air', 'night']],
  ['Hazards', [...W_, 'quakes', 'gdacs', 'events', 'fires', 'rain', 'night']],
  ['Aviation', ['air', 'mil', 'airGlobal', 'gps', 'night']],
  ['Maritime', ['ships', 'sea', 'cables', 'ports']],
  ['Infrastructure', [...W_, 'cables', 'nuclear', 'power', 'ports']],
  ['Space', ['sats', 'launches', 'night']],
  ['Intel', [...W_, 'news', 'cyber', 'mil', 'gps']],
  ['Weather', ['rain', 'wind', 'night', 'events', 'places']],
  ['Clear', []],
];
function applyPreset(name) {
  const pr = PRESETS.find(p => p[0].toLowerCase() === String(name).toLowerCase()); if (!pr) throw new Error('No preset called ' + name);
  const ids = pr[1];
  for (const l of layerList()) {
    const want = ids.includes(l.id);
    $('#c_' + l.id).checked = want; enable(l.id, want);
  }
  toast(`Preset: ${esc(name)}`, 'ok', 1800);
}
function buildLayerList() {
  let html = '', grp = '';
  for (const l of layerList()) {
    if (l.grp !== grp) { grp = l.grp; html += `<div class="grp">${esc(grp.toUpperCase())}</div>`; }
    html += `<label class="lay" title="${esc(l.sub)}"><input type="checkbox" id="c_${l.id}"><span class="dot" style="background:${l.color}"></span><span class="nm">${esc(l.name)}<small>${esc(l.sub)}</small></span><span class="st" id="st_${l.id}">off</span></label>`;
    if (l.controls) html += `<div class="sub" id="ctl_${l.id}"></div>`;
  }
  $('#layerList').innerHTML = `<div class="grp">QUICK PRESETS</div><div class="chips" id="presets">${PRESETS.map(([n]) => `<button class="chip sm" data-p="${n}">${n}</button>`).join('')}</div>` + html;
  $('#presets').onclick = e => { const n = e.target.dataset.p; if (n) applyPreset(n); };
  for (const l of layerList()) {
    $('#c_' + l.id).onchange = e => enable(l.id, e.target.checked);
    if (l.controls) renderControls(l);
  }
}
function renderControls(l) {
  const box = $('#ctl_' + l.id);
  box.innerHTML = l.controls.map(([key, opts, multi]) => opts.map(([v, label]) => {
    const on = multi ? l.opts[key].includes(v) : l.opts[key] === v;
    return `<button class="chip sm${on ? ' on' : ''}" data-k="${key}" data-v="${v}" data-m="${multi ? 1 : ''}">${esc(label)}</button>`;
  }).join('')).join('');
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const { k, v, m } = b.dataset;
    if (m) { const arr = l.opts[k]; const i = arr.indexOf(v); i >= 0 ? (arr.length > 1 && arr.splice(i, 1)) : arr.push(v); }
    else l.opts[k] = v;
    l.saveOpts(); renderControls(l);
    if (!l.on) $('#c_' + l.id).click(); else { l.ok = false; refresh(l); }
  };
}

/* ---------- counters / URL / persistence ---------- */
on('counts', () => {
  $('#nEnt').textContent = entityCount().toLocaleString();
  $('#nLay').textContent = layerList().filter(l => l.on).length;
});
let urlT;
function writeUrl() {
  clearTimeout(urlT);
  urlT = setTimeout(() => {
    const p = new URLSearchParams();
    p.set('layers', layerList().filter(l => l.on && !l.volatile).map(l => l.id).join(','));
    if (state.mode === '2d') { const c = map.getCenter(); p.set('v', `${c.lat.toFixed(3)},${wrapLon(c.lng).toFixed(3)},${map.getZoom()}`); store.set('view', [c.lat, c.lng, map.getZoom()]); }
    else { p.set('v', `${state.pov.lat.toFixed(2)},${wrapLon(state.pov.lng).toFixed(2)},3`); p.set('m', '3d'); }
    if (state.base !== 'dark') p.set('b', state.base);
    history.replaceState(null, '', '?' + p.toString().replace(/%2C/g, ','));
    store.set('layers3', layerList().filter(l => l.on && !l.volatile).map(l => l.id));
  }, 400);
}
on('layersChanged', writeUrl); on('viewChanged', writeUrl);
map.on('moveend', () => { if (state.mode === '2d') { writeUrl(); emit('moved'); } });
map.on('mousemove', e => $('#cur').textContent = `${e.latlng.lat.toFixed(4)}, ${wrapLon(e.latlng.lng).toFixed(4)}`);
map.on('zoomend', () => $('#zm').textContent = 'z' + map.getZoom());
$('#zm').textContent = 'z' + map.getZoom();

/* ---------- fast-point hover + click ---------- */
const tip = $('#hoverTip');
let hovRaf = 0, lastMove = null;
map.on('mousemove', e => {
  lastMove = e; if (hovRaf) return;
  hovRaf = requestAnimationFrame(() => {
    hovRaf = 0;
    const p = toolActive() ? null : hit(map.latLngToLayerPoint(lastMove.latlng));
    map.getContainer().classList.toggle('pointer', !!p);
    if (p && p.n) { tip.textContent = p.n; tip.style.transform = `translate(${lastMove.containerPoint.x + 14}px, ${lastMove.containerPoint.y + 10}px)`; tip.hidden = false; }
    else tip.hidden = true;
  });
});
map.on('mouseout zoomstart movestart', () => { tip.hidden = true; });
map.on('click', e => {
  if (toolActive() || state.drawing) return;
  const p = hit(map.latLngToLayerPoint(e.latlng), 6);
  if (p) L.popup({ maxWidth: 320, offset: [0, -4] }).setLatLng(p.ln ? e.latlng : [p.lat, p.lon]).setContent(pointInfo(p)).openOn(map);
});
// keep the point canvas filled while the map is being dragged (not only after the drag ends)
{ let t = 0; map.on('move', () => { const now = performance.now(); if (now - t > 140 && !map._animatingZoom) { t = now; fast._update(); moving._update(); } }); }
on('loading', n => { $('#loadbar').classList.toggle('on', n > 0); });

/* ---------- 2D / 3D ---------- */
async function setMode(m) {
  if (m === state.mode) return;
  if (m === '3d') {
    const btn = $('#b3d'); btn.textContent = 'Loading 3D…';
    if (!webglOk()) { webglGuide(); btn.textContent = 'Switch to 3D globe'; return; }
    try { await initGlobe(); } catch (e) { webglGuide(e.message); btn.textContent = 'Switch to 3D globe'; return; }
    const c = map.getCenter();
    state.globe.pointOfView({ lat: c.lat, lng: c.lng, altitude: Math.max(0.3, 2.6 / Math.pow(1.6, map.getZoom() - 3)) }, 0);
    state.pov = state.globe.pointOfView();
    state.mode = '3d'; show3d(true); draw3d(true);
    btn.textContent = 'Switch to 2D map'; btn.classList.add('on');
  } else {
    const p = state.globe.pointOfView();
    const z = Math.round(Math.min(12, Math.max(2, 3 + Math.log(2.6 / p.altitude) / Math.log(1.6))));
    state.mode = '2d'; show3d(false);
    map.invalidateSize(); map.setView([p.lat, wrapLon(p.lng)], z, { animate: false });
    redrawAll2d();
    $('#b3d').textContent = 'Switch to 3D globe'; $('#b3d').classList.remove('on');
  }
  emit('moved'); writeUrl();
}
$('#b3d').onclick = () => setMode(state.mode === '2d' ? '3d' : '2d');
$('#spin').checked = store.get('spin', true);
$('#spin').onchange = e => setSpin(e.target.checked);
$('#celest') && ($('#celest').checked = store.get('celest', true), $('#celest').onchange = e => setCelest(e.target.checked));

// Does this browser actually have a usable WebGL context? (3D globe needs it.)
function webglOk() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
  } catch { return false; }
}
function webglGuide(err) {
  toast('The 3D globe needs WebGL / graphics acceleration — the 2D map keeps working fully.', 'warn');
  inspect(`<div class="insp-title">3D globe unavailable — WebGL is off</div>
    <p style="margin:.5em 0;color:var(--dim)">Your browser can't currently create a WebGL (3D graphics) context${err ? `<br><small style="opacity:.7">(${esc(err)})</small>` : ''}. All layers, markers and live data continue to work on the 2D map. To enable 3D:</p>
    <ol style="margin:.4em 0 .4em 1.1em;line-height:1.7">
      <li>Open <b>Chrome Settings → System</b> → turn <b>"Use graphics acceleration when available"</b> <b>ON</b> → click <b>Relaunch</b>.</li>
      <li>If it still fails, open <b>chrome://flags</b> → find <b>"Override software rendering list"</b> → set to <b>Enabled</b> → Relaunch.</li>
      <li>To verify, open <b>chrome://gpu</b> — "WebGL" should read <b>Hardware accelerated</b>.</li>
      <li>Updating your graphics driver can also help.</li>
    </ol>
    <p style="margin:.3em 0;color:var(--dim)"><small>Then click "Switch to 3D globe" again.</small></p>`);
}

/* ---------- search ---------- */
let sT, geoCache = [];
function renderResults(local, places) {
  const box = $('#searchRes');
  const rows = [...local.map((r, i) => `<div class="item" data-l="${i}"><div class="t">${esc(r.name)}</div><div class="m">${esc(r.layer)} · ${r.lat.toFixed(2)}, ${r.lon.toFixed(2)}</div></div>`),
    ...places.map((r, i) => `<div class="item" data-g="${i}"><div class="t">${esc(r.name)}</div><div class="m">Place · ${esc(r.type || '')}</div></div>`)];
  box.innerHTML = rows.length ? `<div class="list">${rows.join('')}</div>` : '<div class="note" style="padding:8px 12px">No matches. Press Enter to search places.</div>';
  box.hidden = false;
  box.onclick = e => {
    const el = e.target.closest('.item'); if (!el) return;
    if (el.dataset.l != null) { const r = local[+el.dataset.l]; flyTo(r.lat, r.lon, 8); inspect(r.info); }
    else { const r = places[+el.dataset.g]; flyTo(r.lat, r.lon, r.type === 'country' ? 5 : 10); }
    box.hidden = true;
  };
}
async function geoSearch(q) {
  try { geoCache = await api('/api/geocode?q=' + encodeURIComponent(q)); } catch (e) { geoCache = []; toast('Place search: ' + esc(e.message), 'warn', 4000); }
  renderResults(searchEntities(q), geoCache);
}
$('#search').oninput = e => {
  const q = e.target.value.trim(); clearTimeout(sT);
  if (q.length < 2) { $('#searchRes').hidden = true; return; }
  renderResults(searchEntities(q), []);
  sT = setTimeout(() => q.length >= 3 && geoSearch(q), 700);
};
$('#searchF').onsubmit = e => { e.preventDefault(); const q = $('#search').value.trim(); if (q.length >= 2) geoSearch(q); };
document.addEventListener('click', e => { if (!e.target.closest('#searchF')) $('#searchRes').hidden = true; });

/* ---------- alerts + notifications ---------- */
$('#notif').checked = store.get('notif', false) && 'Notification' in window && Notification.permission === 'granted';
$('#notif').onchange = async e => {
  if (e.target.checked) {
    if (!('Notification' in window)) { toast('This browser does not support notifications', 'warn'); e.target.checked = false; return; }
    const p = await Notification.requestPermission();
    e.target.checked = p === 'granted';
    if (p !== 'granted') toast('Notifications blocked in browser settings', 'warn');
  }
  store.set('notif', e.target.checked);
};
on('alert', (title, sub, lat, lon) => {
  const id = 'a' + Math.random().toString(36).slice(2);
  toast(`<b>${esc(title)}</b><div class="m">${esc(sub)}</div><a href="#" id="${id}">Show on map</a>`, 'hot', 20000);
  setTimeout(() => { const a = document.getElementById(id); if (a) a.onclick = ev => { ev.preventDefault(); flyTo(lat, lon, 6); }; });
  if (store.get('notif', false) && 'Notification' in window && Notification.permission === 'granted') {
    try { const n = new Notification('NIGEHBAN · ' + title, { body: sub, icon: '/icon-192.png', tag: title + sub }); n.onclick = () => { window.focus(); flyTo(lat, lon, 6); }; } catch {}
  }
});

/* ---------- panel, help, share, keys ---------- */
function setPanel(open) {
  $('#side').classList.toggle('closed', !open);
  document.body.classList.toggle('side-closed', !open);
  $('#sideTab').textContent = open ? '‹' : '›';
  store.set('panelOpen', open);
}
const togglePanel = () => setPanel($('#side').classList.contains('closed'));
$('#sideTab').onclick = togglePanel;
$('#sheetHandle').onclick = togglePanel;
on('openPanel', () => setPanel(true));
// right controls panel
function setRpanel(open) {
  $('#rside').classList.toggle('closed', !open);
  document.body.classList.toggle('rside-closed', !open);
  $('#rsideTab').textContent = open ? '›' : '‹';
  store.set('rpanelOpen2', open);
}
$('#rsideTab').onclick = () => setRpanel($('#rside').classList.contains('closed'));
// drag the panel's right edge to resize (desktop)
const setW = w => { w = Math.max(280, Math.min(Math.min(620, innerWidth - 120), w)); document.documentElement.style.setProperty('--sideW', w + 'px'); return w; };
setW(store.get('panelW2', 372));
$('#sideGrip').onpointerdown = e => {
  e.preventDefault(); document.body.classList.add('resizing');
  const move = ev => setW(ev.clientX - 10);
  const up = ev => { document.body.classList.remove('resizing'); store.set('panelW2', setW(ev.clientX - 10)); removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
  addEventListener('pointermove', move); addEventListener('pointerup', up);
};
$('#sideGrip').ondblclick = () => store.set('panelW2', setW(372));
// live FPS readout
{ let n = 0, t = performance.now(); const tick = now => { n++; if (now - t >= 1000) { $('#fps').textContent = `${Math.round(n * 1000 / (now - t))} fps`; n = 0; t = now; } requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
$('#bHelp').onclick = () => $('#help').hidden = false;
$('#helpX').onclick = () => $('#help').hidden = true;
$('#inspX').onclick = () => $('#inspector').hidden = true;
$('#bShare').onclick = () => copyText(location.href);
const BASE_ORDER = ['dark', 'hybrid', 'sat', 'streets', 'terrain'];
document.addEventListener('keydown', e => {
  if (e.target.matches('input,select,textarea')) { if (e.key === 'Escape') e.target.blur(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'a') { e.preventDefault(); $('#dockQ').focus(); }
  else if (k === 'v') dock.listen();
  else if (k === '?') $('#help').hidden = !$('#help').hidden;
  else if (k === '/') { e.preventDefault(); setRpanel(true); $('#search').focus(); }
  else if (k === 'g') setMode(state.mode === '2d' ? '3d' : '2d');
  else if (k === 's') setBase(BASE_ORDER[(BASE_ORDER.indexOf(state.base) + 1) % BASE_ORDER.length]);
  else if (k === 'p') togglePanel();
  else if (k === 'c') setRpanel($('#rside').classList.contains('closed'));
  else if (k === 'f') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {});
  else if (k === 'r') state.mode === '2d' ? map.flyTo([25, 45], 3) : state.globe.pointOfView({ lat: 25, lng: 45, altitude: 2.2 }, 1000);
  else if (k === 'escape') { $('#help').hidden = true; $('#inspector').hidden = true; if (!$('#detail').hidden) closeDetail(); finish(); cancelTool(); }
});

/* ---------- links inside any card ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-inc],[data-quake],[data-place],[data-fly],[data-ask],[data-clear],[data-solve]'); if (!el) return;
  if (el.tagName === 'A') e.preventDefault();
  if (el.dataset.solve) solve().then(m => m.open(el.dataset.solve, el.dataset.with ? JSON.parse(el.dataset.with) : {}, !!el.dataset.with));
  else if (el.dataset.inc) openIncident(el.dataset.inc);
  else if (el.dataset.quake) openQuake(el.dataset.quake).catch(x => toast(esc(x.message), 'warn'));
  else if (el.dataset.place) dock.send('check ' + el.dataset.place);
  else if (el.dataset.clear) { state.layers.impact.set(null); $('#c_impact').checked = false; enable('impact', false); }
  else if (el.dataset.ask) { if (el.dataset.teach) teach(el.dataset.teach, el.dataset.said); dock.send(el.dataset.ask); }
  else if (el.dataset.fly) { const [a, b, z] = el.dataset.fly.split(',').map(Number); flyTo(a, b, z); }
});
const closeDetail = () => { $('#detail').hidden = true; emit('detailClosed'); };
$('#dtX').onclick = closeDetail;
$('#bReplay').onclick = () => replay($('#replay').hidden);
$('#nowRep').onclick = () => report(null).catch(x => toast(esc(x.message), 'warn'));
// the Solve tools load the first time they are needed
let solveMod = null; const solve = () => solveMod ||= import('./solve/index.js').then(m => { m.init(); return m; }).catch(e => { solveMod = null; toast('The tools could not be loaded: ' + esc(e.message), 'warn'); throw e; });
const startHash = location.hash; // kept, because the map writes its own address while the page starts
addEventListener('hashchange', () => { if (location.hash.startsWith('#solve=')) solve().then(m => m.fromHash()); });
Object.assign(ui, { solve, setMode, setBase, preset: applyPreset, openTab, replay, report });
on('tab', t => { if (t === 'solve') solve().then(m => m.render()).catch(() => {}); if (t === 'lab') lab.load(); if (t === 'places') places.render(); });

/* ---------- clock + connection ---------- */
setInterval(() => {
  const d = new Date();
  $('#utc').textContent = d.toISOString().slice(11, 19);
  $('#loc').textContent = d.toTimeString().slice(0, 5);
}, 1000);
function net(ok) { $('#net').innerHTML = ok ? '<b class="ok">ONLINE</b>' : '<b class="bad">OFFLINE</b>'; $('#liveDot').classList.toggle('bad', !ok); }
addEventListener('online', () => net(true)); addEventListener('offline', () => net(false));
setInterval(() => api('/api/health', { timeout: 8000 }).then(() => net(true)).catch(() => net(false)), 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) layerList().filter(l => l.on && l.interval).forEach(refresh); });

/* ---------- boot ---------- */
(async () => {
  try { state.config = await api('/api/config', { timeout: 8000 }); } catch { state.config = {}; toast('Server not reachable. Start it with: npm start', 'hot', 15000); }
  renderSetup();
  initFast();
  buildLayerList();
  initTools(); dock.init(); places.init();
  const fromUrl = url.get('layers');
  const want = new Set(fromUrl != null ? fromUrl.split(',').filter(Boolean) : store.get('layers3', PRESETS[0][1].filter(id => !state.layers[id].needs || state.config[state.layers[id].needs])));
  for (const l of layerList()) { $('#c_' + l.id).checked = want.has(l.id); if (want.has(l.id)) enable(l.id, true); }
  const wasOpen = store.get('panelOpen', innerWidth > 700);
  openTab(url.get('tab') || store.get('tab', 'now'));
  setPanel(wasOpen);
  if (startHash.startsWith('#solve=')) solve().then(m => m.fromHash(startHash));
  setRpanel(store.get('rpanelOpen2', innerWidth > 1250));
  if (url.get('m') === '3d') {
    await setMode('3d');
    if (urlView.length === 3 && urlView.every(Number.isFinite)) state.globe.pointOfView({ lat: urlView[0], lng: urlView[1], altitude: 2.2 }, 0);
  }
  // keep the splash up until the first live data has arrived (min 1.6 s, max 6 s)
  const sp = $('#splash'), t0 = performance.now();
  let dataReady = false;
  on('counts', () => { if (entityCount() > 0) dataReady = true; });
  (function waitSplash() {
    if (!sp || !sp.isConnected) return;
    const el = performance.now() - t0;
    if ((dataReady && el > 1600) || el > 6000) { sp.style.opacity = 0; setTimeout(() => sp.remove(), 700); }
    else setTimeout(waitSplash, 200);
  })();
  if (!store.get('seenHelp')) { store.set('seenHelp', true); setTimeout(() => toast(matchMedia('(pointer:coarse)').matches ? 'Tip: tap the bar below and ask anything, in English, Roman Urdu or Urdu.' : 'Tip: press <kbd>A</kbd> and ask anything. <kbd>G</kbd> opens the 3D globe.', 'ok', 9000), 1500); store.set('seen3', true); }
  else if (!store.get('seen3')) { store.set('seen3', true); setTimeout(() => toast('New in version 3: the <b>Solve</b> tab. 37 tools answer everyday questions, from scams to solar panels.', 'ok', 12000), 1500); }
})();

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('/sw.js').catch(() => {});
