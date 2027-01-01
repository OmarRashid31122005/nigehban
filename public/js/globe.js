// 3D globe view (globe.gl, loaded only when the user switches to 3D).
import { $, state, store, inspect, loadScript, emit, on, toast } from './core.js';
import { collect3d } from './layers.js';
import { sun as sunSky, moon as moonSky, planets as planetsSky } from './sky.js';

export const SKINS = [['night', 'City lights'], ['marble', 'Blue marble'], ['tiles', 'Current basemap']];
const TILE = {
  dark: (x, y, l) => `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/${l}/${y}/${x}`,
  sat: (x, y, l) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${l}/${y}/${x}`,
  terrain: (x, y, l) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${l}/${y}/${x}`,
  hybrid: (x, y, l) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${l}/${y}/${x}`,
  streets: (x, y, l) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${l}/${y}/${x}`,
};

const SPIN_ALT = 1.6;          // spin only when the camera is at least this far out
let G = null, dirty = false, raf = 0, interacting = false, pending3d = false, celTimer = 0;

export async function initGlobe() {
  if (G) return G;
  $('#splashMsg') && ($('#splashMsg').textContent = 'loading 3D engine…');
  await loadScript('/vendor/globe.gl.min.js');
  const el = $('#globe');
  el.hidden = false;
  // rendererConfig lets WebGL fall back to software rendering instead of throwing
  // "Error creating WebGL context" on laptops where GPU acceleration is off.
  G = new Globe(el, { animateIn: false, rendererConfig: { failIfMajorPerformanceCaveat: false, powerPreference: 'default', antialias: true } })
    .width(innerWidth).height(innerHeight)
    .backgroundImageUrl('/vendor/img/night-sky.png')
    .bumpImageUrl('/vendor/img/earth-topology.png')
    .showAtmosphere(true).atmosphereColor('#3fa9ff').atmosphereAltitude(0.17)
    // points
    .pointLat('lat').pointLng('lng').pointAltitude('alt').pointRadius('r').pointColor('color').pointResolution(8)
    .pointLabel(d => `<div class="globe-tip">${d.label}</div>`).pointsTransitionDuration(0)
    .onPointClick(d => d.info && inspect(d.info()))
    // paths
    .pathPoints('pts').pathPointLat(p => p[0]).pathPointLng(p => p[1]).pathPointAlt(p => p[2] ?? 0.002)
    .pathColor('color').pathLabel(d => `<div class="globe-tip">${d.label || ''}</div>`).pathTransitionDuration(0)
    .onPathClick(d => d.info && inspect(d.info()))
    // rings
    .ringLat('lat').ringLng('lng').ringMaxRadius('max').ringPropagationSpeed(1.6).ringRepeatPeriod(1400)
    .ringColor(d => t => `rgba(${d.color.join(',')},${1 - t})`)
    // particles (aircraft, ships, satellites, fires)
    .particlesList('list').particlesColor('color').particlesSize('size').particlesSizeAttenuation(false)
    .particleLat('lat').particleLng('lng').particleAltitude('alt')
    .particleLabel(d => `<div class="globe-tip">${d.label}</div>`)
    .onParticleClick(d => d.info && inspect(d.info()))
    // celestials: Sun, Moon & planets as billboards at their real sky positions
    .htmlElementsData([])
    .htmlLat(d => d.lat).htmlLng(d => d.lon).htmlAltitude(d => d.alt)
    .htmlElement(d => { if (!d._node) d._node = buildCelNode(d); updateCelNode(d); return d._node; })
    .htmlElementVisibilityModifier((eln, isVisible) => { eln.style.opacity = isVisible ? '' : '0'; })
    .onGlobeRightClick(({ lat, lng }) => emit('weatherAt', lat, lng))
    .onZoom(pov => { state.pov = pov; updateSpin(); emit('viewChanged'); clearTimeout(G._mv); G._mv = setTimeout(() => emit('moved'), 600); });
  G.renderer().setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  document.addEventListener('visibilitychange', () => { if (state.mode !== '3d') return; document.hidden ? G.pauseAnimation() : G.resumeAnimation(); });
  G.controls().autoRotateSpeed = 0.32;       // slow, calm idle rotation
  G.controls().enableDamping = true;
  G.controls().dampingFactor = 0.12;
  G.controls().zoomSpeed = 1.3;
  // While the user is actively zooming/dragging, don't rebuild the (huge) point geometry
  // — that rebuild is what makes the globe hitch. Drop to a lighter pixel ratio too, then
  // do one clean rebuild + full-res render as soon as they let go.
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  G.controls().addEventListener('start', () => {
    interacting = true;
    G.controls().autoRotate = false;          // pause spin while the user drives
    G.renderer().setPixelRatio(Math.min(dpr, 1));
  });
  G.controls().addEventListener('end', () => {
    interacting = false;
    updateSpin();                              // resume spin only if still zoomed out
    G.renderer().setPixelRatio(dpr);
    if (pending3d) { pending3d = false; draw3d(); }
  });
  setSkin(store.get('skin', 'night'));
  if (store.get('celest', true)) updateCelestials();
  celTimer = setInterval(() => { if (state.mode === '3d' && store.get('celest', true)) updateCelestials(); }, 60000);
  updateSpin();
  state.globe = G;
  addEventListener('resize', () => G.width(innerWidth).height(innerHeight));
  return G;
}

// spin only when auto-rotate is on, the user isn't dragging, and the camera is zoomed out.
// Once the user zooms in (altitude < SPIN_ALT) the globe stays still until they zoom back out.
function spinWanted() {
  if (!G || !store.get('spin', true) || interacting) return false;
  const alt = (() => { try { return G.pointOfView().altitude; } catch { return 2.5; } })();
  return alt >= SPIN_ALT;
}
function updateSpin() { if (G) G.controls().autoRotate = spinWanted(); }

export function setSpin(on) { store.set('spin', on); updateSpin(); }

// ---- celestials -----------------------------------------------------------
const CEL = [
  { kind: 'sun', alt: 2.7, label: 'Sun' },
  { kind: 'moon', alt: 1.9, label: 'Moon' },
];
function buildCelNode(d) {
  const n = document.createElement('div');
  n.className = 'cel cel-' + d.kind;
  if (d.kind === 'planet') n.innerHTML = `<i></i><b></b>`;
  else if (d.kind === 'moon') n.innerHTML = `<span class="moondisc"></span><span class="moonshade"></span>`;
  return n;
}
function updateCelNode(d) {
  const n = d._node; if (!n) return;
  n.title = d.label;
  if (d.kind === 'moon') {
    const sh = n.querySelector('.moonshade'), f = d.illum ?? 0.5;
    // shade the unlit fraction; slide it to the correct side for waxing/waning
    const cover = (1 - f) * 100;
    sh.style.width = cover.toFixed(0) + '%';
    sh.style[d.waxing ? 'left' : 'right'] = '0';
    sh.style[d.waxing ? 'right' : 'left'] = 'auto';
  } else if (d.kind === 'planet') {
    n.querySelector('i').style.background = d.color;
    n.querySelector('i').style.boxShadow = `0 0 6px ${d.color}`;
    n.querySelector('b').textContent = d.name;
  }
}
export function updateCelestials() {
  if (!G) return;
  const now = new Date(), s = sunSky(now), m = moonSky(now), pl = planetsSky(now);
  CEL[0].lat = s.lat; CEL[0].lon = s.lon;
  CEL[1].lat = m.lat; CEL[1].lon = m.lon; CEL[1].illum = m.illum; CEL[1].waxing = m.waxing;
  CEL[1].label = `Moon · ${Math.round(m.illum * 100)}% lit`;
  const planets = pl.map(p => { const o = CEL.find(c => c.name === p.name) || { kind: 'planet', alt: 3.1, name: p.name }; o.lat = p.lat; o.lon = p.lon; o.color = p.color; o.label = p.name; return o; });
  G.htmlElementsData(store.get('celest', true) ? [...CEL, ...planets] : []);
}
export function setCelest(on) { store.set('celest', on); if (G) (on ? updateCelestials() : G.htmlElementsData([])); }

export function setSkin(s) {
  if (!G) return;
  store.set('skin', s);
  if (s === 'tiles') { G.globeImageUrl(null).globeTileEngineUrl(TILE[state.base] || TILE.dark); }
  else { G.globeTileEngineUrl(null).globeImageUrl(s === 'marble' ? '/vendor/img/earth-blue-marble.jpg' : '/vendor/img/earth-night.jpg'); }
}
export function baseChanged() { if (G && store.get('skin', 'night') === 'tiles') { G.globeTileEngineClearCache?.(); G.globeTileEngineUrl(TILE[state.base]); } }

const last = {};
export function draw3d(force) {
  if (!G || state.mode !== '3d') return;
  const a = collect3d();
  if (force || last.points !== a.keys.points) G.pointsData(a.points);
  if (force || last.paths !== a.keys.paths) G.pathsData(a.paths);       // cables: rebuilt only when cable data changes
  if (force || last.rings !== a.keys.rings) G.ringsData(a.rings);
  if (force || last.particles !== a.keys.particles) G.particlesData(a.particles.filter(p => p.list.length));
  Object.assign(last, a.keys);
}

on('dirty3d', () => {
  if (state.mode !== '3d') return;
  if (interacting) { pending3d = true; return; }  // defer heavy rebuilds until the gesture ends
  if (dirty) return;
  dirty = true;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => { dirty = false; draw3d(); });
});

export function show3d(on) {
  $('#globe').hidden = !on;
  $('#map').style.visibility = on ? 'hidden' : 'visible';
  if (G) on ? G.resumeAnimation() : G.pauseAnimation();
}
