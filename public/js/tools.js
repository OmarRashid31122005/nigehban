// Map tools: measure distance, drop pins, weather at a point, bookmarks, GeoJSON export.
import { $, esc, state, store, api, toast, copyText, download, on, flyTo, inspect } from './core.js';

const draw = L.layerGroup();
let tool = null, cur = null; // cur = { pts, line, label }
let drawings = store.get('drawings', []);

const km = (a, b) => L.latLng(a).distanceTo(L.latLng(b)) / 1000;
const lenKm = pts => pts.reduce((s, p, i) => i ? s + km(pts[i - 1], p) : 0, 0);
const fmtLen = k => `${k < 10 ? k.toFixed(2) : k.toFixed(0)} km · ${(k / 1.852).toFixed(k < 10 ? 2 : 0)} nm`;
const label = (p, txt) => L.marker(p, { icon: L.divIcon({ className: '', html: `<span class="measure-label">${esc(txt)}</span>`, iconSize: null, iconAnchor: [-8, 10] }), interactive: false });

function render() {
  draw.clearLayers();
  drawings.forEach((d, i) => {
    if (d.type === 'line') {
      L.polyline(d.pts, { color: '#19e3b1', weight: 2.5, dashArray: '6 6' }).bindPopup(`<b>Measured line</b><div class="m">${fmtLen(lenKm(d.pts))}</div><button class="btn" data-del="${i}" style="margin-top:6px">Delete</button>`).addTo(draw);
      label(d.pts.at(-1), fmtLen(lenKm(d.pts))).addTo(draw);
    } else {
      L.marker([d.lat, d.lon], { icon: L.divIcon({ className: '', html: '<div class="ic ic-pin">⌖</div>', iconSize: [22, 22], iconAnchor: [11, 11] }) })
        .bindPopup(`<b>${esc(d.name)}</b><div class="m">${d.lat.toFixed(5)}, ${d.lon.toFixed(5)}</div><button class="btn" data-del="${i}" style="margin-top:6px">Delete</button>`).addTo(draw);
    }
  });
}
function save() { store.set('drawings', drawings); render(); }

function setTool(t) {
  tool = tool === t ? null : t;
  state.tool = tool;
  $('#tMeasure').classList.toggle('on', tool === 'measure');
  $('#tPin').classList.toggle('on', tool === 'pin');
  state.map.getContainer().style.cursor = tool ? 'crosshair' : '';
  state.map.doubleClickZoom[tool ? 'disable' : 'enable']();
  $('#toolNote').textContent = tool === 'measure' ? 'Click points on the map. Double-click or press Esc to finish.' : tool === 'pin' ? 'Click the map to drop a pin.' : 'Pick a tool, then click the map. Double-click or press Esc to finish a line.';
  if (!tool) finish();
}
export function finish() {
  if (cur) {
    if (cur.pts.length > 1) drawings.push({ type: 'line', pts: cur.pts });
    state.map.removeLayer(cur.line); state.map.removeLayer(cur.label);
    cur = null; save();
  }
}
export function cancelTool() { if (tool) setTool(tool); }
export const toolActive = () => !!tool;

export function initTools() {
  draw.addTo(state.map); render();
  $('#tMeasure').onclick = () => setTool('measure');
  $('#tPin').onclick = () => setTool('pin');
  $('#tClear').onclick = () => { if (!drawings.length) return; drawings = []; save(); toast('Drawings cleared', 'ok', 2500); };
  $('#tExport').onclick = () => {
    const gj = { type: 'FeatureCollection', features: drawings.map(d => d.type === 'line'
      ? { type: 'Feature', properties: { kind: 'measure', km: +lenKm(d.pts).toFixed(3) }, geometry: { type: 'LineString', coordinates: d.pts.map(p => [p[1], p[0]]) } }
      : { type: 'Feature', properties: { name: d.name }, geometry: { type: 'Point', coordinates: [d.lon, d.lat] } }) };
    const txt = JSON.stringify(gj, null, 2);
    copyText(txt); download('nigehban-drawings.geojson', txt, 'application/geo+json');
  };
  state.map.on('click', e => {
    const p = [e.latlng.lat, e.latlng.lng];
    if (tool === 'pin') {
      const name = prompt('Pin name', 'Pin ' + (drawings.filter(d => d.type === 'pin').length + 1));
      if (name !== null) { drawings.push({ type: 'pin', lat: p[0], lon: p[1], name: name.slice(0, 80) || 'Pin' }); save(); }
    } else if (tool === 'measure') {
      if (!cur) cur = { pts: [], line: L.polyline([], { color: '#19e3b1', weight: 2.5 }).addTo(state.map), label: label(p, '').addTo(state.map) };
      cur.pts.push(p); cur.line.setLatLngs(cur.pts);
      state.map.removeLayer(cur.label); cur.label = label(p, fmtLen(lenKm(cur.pts))).addTo(state.map);
    }
  });
  state.map.on('dblclick', () => { if (tool === 'measure') finish(); });
  state.map.on('popupopen', e => {
    e.popup.getElement()?.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { drawings.splice(+b.dataset.del, 1); save(); state.map.closePopup(); });
  });
  state.map.on('contextmenu', e => weatherAt(e.latlng.lat, e.latlng.lng));
  renderBookmarks();
}
on('weatherAt', (lat, lon) => weatherAt(lat, lon));

/* ---------- weather at a point ---------- */
const WMO = { 0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Rime fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Heavy freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Rain showers', 81: 'Heavy showers', 82: 'Violent showers', 85: 'Snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm, hail', 99: 'Severe thunderstorm, hail' };
export async function weatherAt(lat, lon) {
  const head = `<b>Weather · ${lat.toFixed(3)}, ${lon.toFixed(3)}</b>`;
  const show = html => { $('#wxOut').innerHTML = html; if (state.mode === '2d') L.popup().setLatLng([lat, lon]).setContent(html).openOn(state.map); else inspect(html); };
  show(head + '<div class="m">Loading…</div>');
  try {
    const d = await api(`/api/weather?lat=${lat.toFixed(3)}&lon=${(((lon + 540) % 360) - 180).toFixed(3)}`);
    const c = d.current, dl = d.daily;
    show(`<div class="pop">${head}
      <div style="font:600 26px var(--mono);margin:6px 0">${Math.round(c.temperature_2m)}°C <span class="m" style="font:13px Inter">${esc(WMO[c.weather_code] || '')}</span></div>
      <div class="m">Feels ${Math.round(c.apparent_temperature)}°C · humidity ${c.relative_humidity_2m}% · cloud ${c.cloud_cover}%</div>
      <div class="m">Wind ${Math.round(c.wind_speed_10m)} km/h from ${c.wind_direction_10m}° · ${Math.round(c.pressure_msl)} hPa · rain ${c.precipitation} mm</div>
      <div class="m" style="margin-top:6px">${dl.time.map((t, i) => `${new Date(t + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' })} ${Math.round(dl.temperature_2m_min[i])}–${Math.round(dl.temperature_2m_max[i])}° ${esc(WMO[dl.weather_code[i]] || '')}`).join('<br>')}</div>
      <div class="m">Local time zone: ${esc(d.timezone)} · Open-Meteo</div></div>`);
  } catch (e) { show(head + `<div class="m">Weather unavailable: ${esc(e.message)}</div>`); }
}

/* ---------- bookmarks ---------- */
function renderBookmarks() {
  const bm = store.get('bookmarks', []);
  $('#bmList').innerHTML = bm.length ? bm.map((b, i) => `<div class="item" data-i="${i}"><div class="t">${esc(b.name)}</div><div class="m">${b.lat.toFixed(2)}, ${b.lon.toFixed(2)} · zoom ${b.z} · ${esc(b.mode)} <a href="#" data-x="${i}" style="float:right;color:var(--hot)">delete</a></div></div>`).join('') : '<div class="note">No bookmarks yet.</div>';
  $('#bmList').onclick = e => {
    const x = e.target.dataset.x;
    if (x != null) { e.preventDefault(); bm.splice(+x, 1); store.set('bookmarks', bm); return renderBookmarks(); }
    const el = e.target.closest('[data-i]'); if (!el) return;
    const b = bm[+el.dataset.i];
    if (b.url) location.search = b.url; else flyTo(b.lat, b.lon, b.z);
  };
}
$('#bmAdd').onclick = () => {
  const c = state.mode === '2d' ? state.map.getCenter() : { lat: state.pov.lat, lng: state.pov.lng };
  const bm = store.get('bookmarks', []);
  bm.unshift({ name: $('#bmName').value.trim() || `View ${bm.length + 1}`, lat: c.lat, lon: c.lng, z: state.mode === '2d' ? state.map.getZoom() : 3, mode: state.mode, url: location.search });
  store.set('bookmarks', bm.slice(0, 50)); $('#bmName').value = ''; renderBookmarks();
};
