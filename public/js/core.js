// Shared state and helpers used by every module.
export const $ = s => document.querySelector(s);
export const $$ = s => [...document.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const R = Math.PI / 180;

export const state = {
  mode: '2d',          // '2d' | '3d'
  map: null,           // Leaflet map
  globe: null,         // globe.gl instance (lazy)
  pov: { lat: 25, lng: 45, altitude: 2.2 },
  base: 'dark',
  config: {},
  layers: {},          // id -> layer object (filled by layers.js)
};

export const store = {
  get(k, d = null) { try { const v = localStorage.getItem('ngb_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('ngb_' + k, JSON.stringify(v)); } catch {} },
};

export async function api(path, opts = {}) {
  const r = await fetch(path, { signal: AbortSignal.timeout(opts.timeout || 45000) });
  let j = null;
  try { j = await r.json(); } catch {}
  if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`);
  return j;
}

export function ago(t) {
  const s = Math.round((Date.now() - new Date(t).getTime()) / 1000);
  if (!Number.isFinite(s)) return '';
  if (s < 0) { const m = -s / 60; return m < 60 ? `in ${Math.round(m)} min` : m < 1440 ? `in ${Math.round(m / 60)} h` : `in ${Math.round(m / 1440)} d`; }
  if (s < 60) return 'just now';
  const m = s / 60; return m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
}
export const fmtNum = (v, d = 2) => v == null || !Number.isFinite(+v) ? '—' : (+v).toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: Math.min(d, +v >= 1000 ? 0 : d) });
export const pct = v => v == null || !Number.isFinite(+v) ? '' : `<span class="${v >= 0 ? 'up' : 'dn'}">${v >= 0 ? '▲' : '▼'} ${Math.abs(v).toFixed(2)}%</span>`;
export const wrapLon = lon => ((((lon + 180) % 360) + 360) % 360) - 180;
export const utc = t => new Date(t).toISOString().replace('T', ' ').slice(0, 16) + 'Z';

// deterministic small offset so many pins in one country do not stack exactly
export function jitter(seed, amt = 1.2) {
  let h = 0; for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) | 0;
  return [((h & 0xffff) / 0xffff - 0.5) * amt * 2, (((h >>> 16) & 0xffff) / 0xffff - 0.5) * amt * 2];
}

export function toast(html, kind = 'hot', ms = 9000) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.style.borderLeftColor = kind === 'ok' ? 'var(--acc)' : kind === 'warn' ? 'var(--warn)' : 'var(--hot)';
  el.innerHTML = html;
  $('#toasts').append(el);
  setTimeout(() => el.remove(), ms);
  el.onclick = () => el.remove();
}

// Inspector card: used for 3D clicks and search results
export function inspect(html) {
  $('#inspBody').innerHTML = html;
  $('#inspector').hidden = false;
}

// The strip of the map that no panel covers, in pixels from the left. On phones the panels are sheets, so the whole width counts.
export function openStrip() {
  if (innerWidth < 700) return [0, innerWidth]; const s = $('#side'), d = $('#detail'), l = s && !document.body.classList.contains('side-closed') ? s.getBoundingClientRect().right : 0, r = d && !d.hidden ? d.getBoundingClientRect().left : innerWidth;
  return r - l > 160 ? [l, r] : [0, innerWidth];
}
const shift = () => { const [a, b] = openStrip(); return (a + b - innerWidth) / 2; }, perPx = alt => Math.min(30, alt * 53.4 / innerHeight); // globe: degrees per pixel at the centre
// Center of what the user can see, in either mode
export function viewCenter() {
  const dx = shift(); if (state.mode === '3d' && state.globe) { const p = state.globe.pointOfView(); return { lat: p.lat, lon: wrapLon(p.lng + dx * perPx(p.altitude) / Math.max(0.3, Math.cos(p.lat * Math.PI / 180))) }; }
  const z = state.map.getSize(), c = state.map.containerPointToLatLng([z.x / 2 + dx, z.y / 2]); return { lat: c.lat, lon: wrapLon(c.lng) };
}

// Fly to a point in whichever mode is active; the point ends up in the middle of the open strip, not behind a panel
export function flyTo(lat, lon, zoom = 7) {
  const dx = shift(); if (state.mode === '3d' && state.globe) { const altitude = Math.max(0.25, 2.6 / Math.pow(1.6, zoom - 3)); state.globe.pointOfView({ lat, lng: lon - Math.max(-28, Math.min(28, dx * perPx(altitude) / Math.max(0.3, Math.cos(lat * Math.PI / 180)))), altitude }, 1200); }
  else { const m = state.map, p = m.project([lat, lon], zoom); m.flyTo(m.unproject([p.x - dx, p.y], zoom), zoom, { duration: 1.2 }); }
}

export function loadScript(src) {
  return new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => bad(new Error('failed to load ' + src)); document.head.append(s); });
}

// tiny event bus
const subs = {};
export const on = (ev, fn) => (subs[ev] ||= []).push(fn);
export const emit = (ev, ...a) => (subs[ev] || []).forEach(fn => { try { fn(...a); } catch (e) { console.error(e); } });

export function copyText(t) {
  return navigator.clipboard?.writeText(t).then(() => toast('Copied to clipboard', 'ok', 2500)).catch(() => toast('Copy failed — select and copy manually', 'warn'));
}

export function download(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
