// What the Solve tools draw on the map, and two map helpers: drawing an outline and comparing two satellite days.
import { state, esc, flyTo, toast, on, api, emit, openStrip } from '../core.js';
let layer = null, sw = null; const L = window.L;
let n3 = 0; export function mapClear() { layer?.remove(); layer = null; if (state.toolDraw) { state.toolDraw = null; emit('dirty3d'); } swipeOff(); document.querySelectorAll('.leaflet-image-layer.pix').forEach(e => e.remove()); }
// short pieces of a contour -> long lines, so that the browser draws hundreds of lines instead of thousands of pieces
export function chain(segs) {
  const k = p => p[0].toFixed(3) + ',' + p[1].toFixed(3), ends = new Map(), used = new Set(), add = (q, i) => { const a = ends.get(q); a ? a.push(i) : ends.set(q, [i]); }; segs.forEach((s, i) => { add(k(s[0]), i); add(k(s.at(-1)), i); });
  const next = p => { const l = ends.get(k(p)); if (!l) return null; const i = l.find(x => !used.has(x)); if (i == null) return null; used.add(i); const s = segs[i]; return k(s[0]) === k(p) ? s.slice(1) : s.slice(0, -1).reverse(); }, out = [];
  segs.forEach((s, i) => { if (used.has(i)) return; used.add(i); const l = [...s]; for (let n; (n = next(l.at(-1))) && n.length;) l.push(...n); for (let n; (n = next(l[0])) && n.length;) l.unshift(...n.reverse()); out.push(l); }); return out;
}
export function mapShow({ rings, dots, point, line, view, poly }) {
  if (rings) rings = rings.map(r => ({ ...r, seg: chain(r.seg) }));
  mapClear(); if (!state.map) return; layer = L.layerGroup().addTo(state.map); const C = ['#ff7b6b', '#ff9d5c', '#f2c14b', '#c9cf6a', '#7fcf9a', '#58c3c9', '#4aa8e8', '#8b9cf0', '#b48cf0'];
  if (rings) rings.forEach((r, i) => { if (!r.seg.length) return; L.polyline(r.seg, { color: C[i % C.length], weight: 2, opacity: 0.9, interactive: false }).addTo(layer); const m = r.seg[Math.floor(r.seg.length * 0.3)][0]; L.marker(m, { interactive: false, icon: L.divIcon({ className: '', html: `<span class="measure-label" style="border-color:${C[i % C.length]}">${r.h < 1 ? r.h * 60 + ' min' : r.h + ' h'}</span>`, iconSize: null }) }).addTo(layer); });
  if (line) { L.polyline(line, { color: '#4aa8e8', weight: 4, opacity: 0.85 }).addTo(layer); }
  if (poly) L.polygon(poly, { color: '#e9b949', weight: 2, fillOpacity: 0.08 }).addTo(layer);
  for (const d of dots || []) L.circleMarker([d[0], d[1]], { radius: d[4] || 5, color: '#050a08', weight: 1.5, fillColor: d[2], fillOpacity: 0.95 }).bindTooltip(esc(d[3] || '')).addTo(layer);
  if (point) L.marker([point[0], point[1]], { icon: L.divIcon({ className: '', html: '<div class="ic ic-pin">⌖</div>', iconSize: [22, 22], iconAnchor: [11, 11] }) }).bindTooltip(esc(point[2] || '')).addTo(layer);
  const all = [...(rings || []).flatMap(r => r.seg.flat()), ...(line || []), ...(poly || []), ...(dots || [])], span = all.length ? Math.max(...all.map(p => p[0])) - Math.min(...all.map(p => p[0])) : 5, r = Math.max(0.02, Math.min(0.45, span / 90)); // the same drawing for the globe
  state.toolDraw = { key: `tool:${++n3};`, points: [...(dots || []).map(d => ({ lat: d[0], lon: d[1], alt: 0.004, r, color: d[2], label: esc(d[3] || '') })), ...(point ? [{ lat: point[0], lon: point[1], alt: 0.05, r: r / 2, color: '#e9b949', label: esc(point[2] || '') }] : [])], paths: [...(rings || []).flatMap((q, i) => q.seg.map(seg => ({ pts: seg, color: C[i % C.length], label: q.h < 1 ? q.h * 60 + ' min' : q.h + ' h' }))), ...(line ? [{ pts: line, color: '#4aa8e8' }] : []), ...(poly ? [{ pts: [...poly, poly[0]], color: '#e9b949' }] : [])] }; emit('dirty3d');
  if (view) { if (Array.isArray(view[0])) { if (state.mode === '2d') { const [a, b] = openStrip(); state.map.fitBounds(view, { paddingTopLeft: [a + 30, 80], paddingBottomRight: [innerWidth - b + 30, 130], maxZoom: 11 }); } else { const la = view.map(p => p[0]), lo = view.map(p => p[1]), w = Math.max(Math.max(...la) - Math.min(...la), (Math.max(...lo) - Math.min(...lo)) * 0.8, 0.5); flyTo((Math.max(...la) + Math.min(...la)) / 2, (Math.max(...lo) + Math.min(...lo)) / 2, Math.max(2.5, Math.min(9, 8.5 - Math.log2(w)))); } } else flyTo(...view); }
}
export const circle = (lat, lon, km) => Array.from({ length: 72 }, (_, i) => { const a = i * 5 * Math.PI / 180, d = km / 111.2; return [lat + d * Math.cos(a), lon + d * Math.sin(a) / Math.max(0.05, Math.cos(lat * Math.PI / 180))]; });

/* ---------- draw an outline by clicking ---------- */
export function drawShape(done) {
  if (state.mode !== '2d') return toast('Drawing works on the 2D map.', 'warn'); const m = state.map, p = [], g = L.polygon([], { color: '#e9b949', weight: 2, fillOpacity: 0.12 }).addTo(m), box = m.getContainer(); box.style.cursor = 'crosshair'; state.drawing = true; m.doubleClickZoom.disable(); toast('Click the corners. Double-click or press Enter to finish, Esc to cancel.', 'ok', 9000);
  const click = e => { p.push([+e.latlng.lat.toFixed(5), +e.latlng.lng.toFixed(5)]); g.setLatLngs(p); }, end = ok => { m.off('click', click); m.off('dblclick', dbl); document.removeEventListener('keydown', key, true); box.style.cursor = ''; m.doubleClickZoom.enable(); setTimeout(() => { state.drawing = false; }, 50); g.remove(); const q = p.filter((x, i) => !i || x[0] !== p[i - 1][0] || x[1] !== p[i - 1][1]); done(ok && q.length > 2 ? q : null); }, dbl = () => end(true), key = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); end(true); } if (e.key === 'Escape') { e.stopPropagation(); end(false); } };
  m.on('click', click); m.on('dblclick', dbl); document.addEventListener('keydown', key, true);
}

/* ---------- two satellite days, one slider (NASA GIBS) ---------- */
export const SATS = { // name: [kind, zoom the map opens at, note, days to look back for "latest"]
  'Daily picture, 250 m': ['daily', 8, 'Clouds, smoke, dust, large floods. One picture every day since February 2000.', 1], 'Sharp picture, 30 m': ['sharp', 12, 'Buildings, rivers and fields. A strip passes every 5 days, so many days are empty: try the days around.', 4], 'Flood water, 250 m': ['flood', 8, 'Red is water where there is normally none. Clouds hide floods.', 2],
  'City lights at night': ['night', 7, 'Shows power cuts and war damage. Moonlight and clouds also shine.', 2], 'Green cover, 8 days': ['green', 8, 'Dark green is dense vegetation.', 12] };
const tile = (l, d, pane) => L.tileLayer(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${l.id}/default/${d}/GoogleMapsCompatible_Level${l.level}/{z}/{y}/{x}.${l.format}`, { maxNativeZoom: l.level, maxZoom: 18, pane, attribution: 'Imagery: NASA EOSDIS GIBS', bounds: [[-85, -180], [85, 180]] });
let turn = 0;
export async function swipe(k, a, b) {
  const n = ++turn; mapClear(); const m = state.map; if (state.mode !== '2d') return toast('The comparison works on the 2D map.', 'warn'); const [la, lb] = await Promise.all([a, b].map(d => api(`/api/s/picture?kind=${SATS[k][0]}&date=${d}`, { timeout: 90000 }))); if (n !== turn) return; mapClear(); for (const p of ['satA', 'satB']) if (!m.getPane(p)) { const x = m.createPane(p); x.style.zIndex = p === 'satA' ? 250 : 251; x.style.pointerEvents = 'none'; } const A = tile(la, a, 'satA').addTo(m), B = tile(lb, b, 'satB').addTo(m), bar = document.createElement('div'); bar.className = 'swipe'; bar.innerHTML = `<span>${esc(a)}</span><i></i><span>${esc(b)}</span>`; m.getContainer().append(bar); let f = 0.5;
  const set = () => { const w = m.getSize().x, h = m.getSize().y, nw = m.containerPointToLayerPoint([0, 0]), x = nw.x + w * f; m.getPane('satB').style.clip = `rect(${nw.y}px, ${nw.x + w}px, ${nw.y + h}px, ${x}px)`; bar.style.left = f * 100 + '%'; }, drag = e => { e.preventDefault(); e.stopPropagation(); const r = m.getContainer().getBoundingClientRect(), mv = q => { f = Math.max(0.02, Math.min(0.98, (q.clientX - r.left) / r.width)); set(); }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); m.dragging.enable(); }; m.dragging.disable(); addEventListener('pointermove', mv); addEventListener('pointerup', up); };
  L.DomEvent.disableClickPropagation(bar); bar.addEventListener('pointerdown', drag); m.on('move zoom resize', set); set(); sw = () => { A.remove(); B.remove(); bar.remove(); m.off('move zoom resize', set); m.getPane('satB').style.clip = ''; };
}
export function swipeOff() { sw?.(); sw = null; }

/* ---------- watched sea areas (owner of this computer) ---------- */
export function areaTools(root, v, seas, near) {
  const post = async list => { const r = await fetch('/api/s/seas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ areas: list }) }); if (!r.ok) throw new Error((await r.json()).error); }, a = root.querySelector('[data-act=watch]'), b = root.querySelector('[data-act=unwatch]');
  if (a) a.onclick = async () => { try { if (seas.length >= 4) throw new Error('Four areas are already watched. Remove one first.'); await post([...seas, { name: v.place.name, lat: v.place.lat, lon: v.place.lon, km: v.km }]); a.outerHTML = '<div class="note">Watching. Open this tool again in an hour or two: tracks are kept while NIGEHBAN runs.</div>'; } catch (e) { toast(esc(e.message), 'warn'); } };
  if (b) b.onclick = async e => { e.preventDefault(); try { await post(seas.filter(x => x.name !== near.name)); b.outerHTML = 'Stopped.'; } catch (x) { toast(esc(x.message), 'warn'); } };
}
export { api, on };
