// Data feed routes. Every route returns compact JSON the frontend can draw directly.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, get, getFirst, cached, cachedDisk, env, num, HttpError, allow, userAgent, hooks } from './lib.js';

const MIN = 60000, HOUR = 60 * MIN;
const CENTROIDS = JSON.parse(readFileSync(path.join(ROOT, 'server/data/centroids.json'), 'utf8'));

// ---------- tiny RSS/XML helpers (no dependency) ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };
const unxml = s => String(s || '').replace(/^<!\[CDATA\[|\]\]>$/g, '').replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m).trim();
const rssItems = xml => xml.match(/<item[\s>][\s\S]*?<\/item>/g) || [];
function tag(block, name) {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? unxml(m[1]) : '';
}
const attr = (block, name, a) => (block.match(new RegExp(`<${name}[^>]*\\s${a}="([^"]*)"`, 'i')) || [])[1] || '';

// ---------- Earthquakes (USGS) ----------
async function quakes(q) {
  const range = ['hour', 'day', 'week'].includes(q.get('range')) ? q.get('range') : 'day';
  const min = ['all', '1.0', '2.5', '4.5', 'significant'].includes(q.get('min')) ? q.get('min') : (range === 'week' ? '2.5' : 'all');
  const data = await cached(`q:${range}:${min}`, MIN, async () => {
    const j = await get(`https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/${min}_${range}.geojson`);
    return j.features.map(f => {
      const [lon, lat, depth] = f.geometry.coordinates, p = f.properties;
      return { id: f.id, mag: p.mag ?? 0, place: p.place, time: p.time, lat, lon, depth, url: p.url, tsunami: p.tsunami, alert: p.alert, felt: p.felt, detail: p.detail, types: p.types };
    });
  });
  return { data, maxAge: 30 };
}

// ---------- Natural events (NASA EONET) ----------
async function events() {
  const data = await cached('eonet', 10 * MIN, async () => {
    const j = await get('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=30&limit=500');
    return j.events.map(ev => {
      const pts = ev.geometry.map(g => g.type === 'Point' ? [g.coordinates[1], g.coordinates[0]] : [g.coordinates[0][0][1], g.coordinates[0][0][0]]);
      const last = ev.geometry[ev.geometry.length - 1];
      return {
        id: ev.id, title: ev.title, cat: ev.categories[0]?.id || 'other', catTitle: ev.categories[0]?.title || 'Event',
        date: last?.date, lat: pts.at(-1)?.[0], lon: pts.at(-1)?.[1], track: pts.length > 1 ? pts : null,
        src: ev.sources[0]?.url || null, srcId: ev.sources[0]?.id || null,
        mag: last?.magnitudeValue ? `${last.magnitudeValue} ${last.magnitudeUnit || ''}`.trim() : null,
      };
    }).filter(e => Number.isFinite(e.lat));
  });
  return { data, maxAge: 120 };
}

// ---------- Disaster alerts with severity (GDACS) ----------
async function gdacs() {
  const data = await cachedDisk('gdacs', 10 * MIN, async () => {
    // 1) JSON API (endpoint has changed over time, so try a few forms)
    const day = d => new Date(Date.now() - d * 86400e3).toISOString().slice(0, 10);
    try {
      const j = await getFirst([
        'https://www.gdacs.org/gdacsapi/api/events/geteventlist/MAP',
        `https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=EQ;TC;FL;VO;DR;WF&fromDate=${day(30)}&toDate=${day(-1)}&alertlevel=Green;Orange;Red`,
      ], { timeout: 15000 });
      const out = (j.features || []).filter(f => f.geometry?.type === 'Point').map(f => {
        const p = f.properties;
        return {
          id: `${p.eventtype}${p.eventid}`, type: p.eventtype, name: p.name || p.eventname, level: (p.alertlevel || '').toLowerCase(),
          country: p.country, from: p.fromdate, to: p.todate, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0],
          severity: p.severitydata?.severitytext || '', url: p.url?.report || p.url?.details || 'https://www.gdacs.org',
        };
      });
      if (out.length) return out;
    } catch { /* fall through to RSS */ }
    // 2) RSS feed (stable for many years)
    const xml = await get('https://www.gdacs.org/xml/rss.xml', { type: 'text', timeout: 20000 });
    return rssItems(xml).map(it => {
      const t = n => tag(it, n);
      return {
        id: `${t('gdacs:eventtype')}${t('gdacs:eventid')}`, type: t('gdacs:eventtype'), name: t('gdacs:eventname') || t('title'),
        level: t('gdacs:alertlevel').toLowerCase(), country: t('gdacs:country'), from: t('gdacs:fromdate') || t('pubDate'), to: t('gdacs:todate'),
        lat: +t('geo:lat'), lon: +t('geo:long'), severity: t('gdacs:severity'), url: t('link') || 'https://www.gdacs.org',
      };
    }).filter(g => Number.isFinite(g.lat) && Number.isFinite(g.lon) && g.type);
  });
  return { data, maxAge: 120 };
}

// ---------- Aircraft near a point (ADS-B Exchange-compatible community feeds) ----------
const acMap = a => [a.hex, (a.flight || '').trim(), a.lat, a.lon, a.alt_baro ?? a.alt_geom ?? null, a.gs ?? null, a.track ?? a.true_heading ?? null, a.t || '', a.r || '', a.squawk || '', a.dbFlags & 1 ? 1 : 0];
async function aircraft(q) {
  const lat = num(q.get('lat'), -90, 90, 'lat').toFixed(1), lon = num(q.get('lon'), -180, 180, 'lon').toFixed(1);
  const r = Math.round(num(q.get('r') ?? 250, 10, 250, 'r'));
  const data = await cached(`ac:${lat}:${lon}:${r}`, 10000, async () => {
    let list = [];
    try {
      const j = await getFirst([
        `https://api.adsb.lol/v2/point/${lat}/${lon}/${r}`,
        `https://api.airplanes.live/v2/point/${lat}/${lon}/${r}`,
      ], { timeout: 10000 });
      const raw = (j.ac || j.aircraft || []).filter(a => a.lat != null);
      hooks.aircraft.forEach(h => h(raw)); list = raw.map(acMap);
    } catch { /* fall back to OpenSky */ }
    if (list.length) return list;
    // OpenSky bounding box around the same point (small area = cheap on the anonymous quota)
    const dLat = (r * 1.852) / 111, dLon = dLat / Math.max(0.2, Math.cos(+lat * Math.PI / 180));
    const box = `lamin=${(+lat - dLat).toFixed(2)}&lamax=${(+lat + dLat).toFixed(2)}&lomin=${(+lon - dLon).toFixed(2)}&lomax=${(+lon + dLon).toFixed(2)}`;
    const j = await cached(`acos:${box}`, 90000, async () => get(`https://opensky-network.org/api/states/all?${box}`, { headers: await openskyHeaders(), timeout: 15000 }));
    // same shape as acMap: [hex, flight, lat, lon, alt_ft, gs_kt, track, type, reg, squawk, mil]
    return (j.states || []).filter(s => s[5] != null && s[6] != null && !s[8]).map(s => [s[0], (s[1] || '').trim(), s[6], s[5], s[7] != null ? Math.round(s[7] * 3.281) : null, s[9] != null ? Math.round(s[9] * 1.944) : null, s[10], '', s[2] || '', s[14] || '', 0]);
  });
  return { data, maxAge: 8 };
}

// Military aircraft worldwide
async function military() {
  const data = await cached('mil', 30000, async () => {
    const j = await getFirst(['https://api.adsb.lol/v2/mil', 'https://api.airplanes.live/v2/mil'], { timeout: 12000 });
    const raw = (j.ac || j.aircraft || []).filter(a => a.lat != null); hooks.aircraft.forEach(h => h(raw));
    return raw.map(acMap);
  });
  return { data, maxAge: 20 };
}

// Global aircraft (OpenSky). Anonymous use has a small daily quota, so it is cached longer.
let osToken = null;
async function openskyHeaders() {
  const id = env('OPENSKY_CLIENT_ID'), secret = env('OPENSKY_CLIENT_SECRET');
  if (!id || !secret) return {};
  if (osToken && osToken.exp > Date.now()) return { Authorization: `Bearer ${osToken.v}` };
  const r = await fetch('https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: id, client_secret: secret }),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error('OpenSky auth failed');
  const j = await r.json();
  osToken = { v: j.access_token, exp: Date.now() + (j.expires_in - 60) * 1000 };
  return { Authorization: `Bearer ${osToken.v}` };
}
async function aircraftGlobal() {
  const authed = !!(env('OPENSKY_CLIENT_ID') && env('OPENSKY_CLIENT_SECRET'));
  const data = await cached('acg', authed ? 90000 : 15 * MIN, async () => {
    const j = await get('https://opensky-network.org/api/states/all', { headers: await openskyHeaders(), timeout: 25000 });
    // [icao24, callsign, country, lon, lat, baro_alt_m, on_ground, velocity_ms, track]
    return { time: j.time, states: (j.states || []).filter(s => s[5] != null && s[6] != null).map(s => [s[0], (s[1] || '').trim(), s[2], +s[5].toFixed(3), +s[6].toFixed(3), s[7] != null ? Math.round(s[7]) : null, s[8] ? 1 : 0, s[9] != null ? Math.round(s[9]) : null, s[10] != null ? Math.round(s[10]) : null]) };
  });
  return { data, maxAge: 30 };
}

// ---------- Satellites (CelesTrak TLE) ----------
const TLE_GROUPS = ['stations', 'visual', 'starlink', 'gps-ops', 'galileo', 'weather', 'geo', 'science', 'military', 'oneweb', 'beidou', 'glo-ops'];
// ---------- Live ships worldwide, keyless: Open Waters AIS (ais.openwaters.io) ----------
const clampLon = v => Math.max(-180, Math.min(180, v));
async function ships(q) {
  let s = num(q.get('s'), -90, 90, 's'), n = num(q.get('n'), -90, 90, 'n');
  let w = num(q.get('w'), -180, 180, 'w'), e = num(q.get('e'), -180, 180, 'e');
  if (n < s) [s, n] = [n, s];
  let dLat = n - s, dLon = e - w; if (dLon <= 0) dLon += 360;
  // Open Waters anonymous area cap is 100 sq°; keep the box ≤ 90 around the view centre
  if (dLat * dLon > 90) {
    const k = Math.sqrt(90 / (dLat * dLon)), cLat = (s + n) / 2, cLon = w + dLon / 2;
    dLat *= k; dLon *= k; s = cLat - dLat / 2; n = cLat + dLat / 2; w = cLon - dLon / 2; e = cLon + dLon / 2;
  }
  s = Math.max(-90, s); n = Math.min(90, n); w = clampLon(w); e = clampLon(e);
  if (e <= w) e = clampLon(w + Math.min(9, dLon));
  const bbox = `${s.toFixed(3)},${w.toFixed(3)},${n.toFixed(3)},${e.toFixed(3)}`;
  const data = await cached(`ships:${bbox}`, 15000, async () => {
    const j = await get(`https://ais.openwaters.io/v1/vessels?bbox=${bbox}&max_age=30m`, { headers: { 'User-Agent': userAgent() }, timeout: 20000 });
    return (j.features || []).map(f => {
      const p = f.properties || {}, c = f.geometry?.coordinates || [];
      return [p.mmsi, (p.name || '').trim(), c[1], c[0], p.sog ?? null, p.cog ?? null, p.heading ?? null, p.type ?? null, '', p.nav_status ?? null, p.seen || null];
    }).filter(v => Number.isFinite(v[2]) && Number.isFinite(v[3]));
  });
  return { data, maxAge: 10 };
}

// ---------- Live ships, keyless: Digitraffic (Finland) — Baltic Sea AIS, no API key ----------
let vesselMeta = { t: 0, m: new Map() };
async function shipsBaltic() {
  const UA = { 'Digitraffic-User': `NIGEHBAN/1.0 (${env('CONTACT_EMAIL', 'nigehban')})` };
  const data = await cached('ships-baltic', 25000, async () => {
    // refresh static vessel names at most every 10 min (large, changes slowly)
    if (Date.now() - vesselMeta.t > 10 * MIN) {
      try {
        const v = await get('https://meri.digitraffic.fi/api/ais/v1/vessels', { headers: UA, timeout: 25000 });
        const arr = Array.isArray(v) ? v : (v.vessels || v.features || []);
        const m = new Map();
        for (const x of arr) {
          const pr = x.properties || x;
          const id = pr.mmsi;
          if (id == null) continue;
          m.set(id, { name: (pr.name || '').trim(), type: pr.vesselType ?? pr.shipType ?? null, dest: (pr.destination || '').trim() });
        }
        if (m.size) vesselMeta = { t: Date.now(), m };
      } catch { /* keep previous names */ }
    }
    const loc = await get('https://meri.digitraffic.fi/api/ais/v1/locations', { headers: UA, timeout: 25000 });
    const feats = loc.features || [];
    return feats.map(f => {
      const p = f.properties || {}, id = f.mmsi ?? p.mmsi, m = vesselMeta.m.get(id) || {};
      const c = f.geometry?.coordinates || [];
      const h = p.heading != null && p.heading < 511 ? p.heading : null;
      return [id, m.name || '', c[1], c[0], p.sog ?? null, p.cog ?? null, h, m.type ?? null, m.dest || '', p.navStat ?? null, p.timestampExternal ?? null];
    }).filter(s => Number.isFinite(s[2]) && Number.isFinite(s[3]) && Math.abs(s[2]) <= 90);
  });
  return { data, maxAge: 20 };
}

async function tle(q) {
  const group = q.get('group') || 'stations';
  if (!TLE_GROUPS.includes(group)) throw new HttpError(400, 'unknown group');
  const data = await cachedDisk(`tle-${group}`, 6 * HOUR, async () => {
    const txt = await get(`https://celestrak.org/NORAD/elements/gp.php?GROUP=${group}&FORMAT=tle`, { type: 'text', timeout: 25000 })
      .catch(e => { throw new Error(`CelesTrak: ${e.message} (they allow one download per group every 2 hours)`); });
    const ln = txt.split(/\r?\n/).map(s => s.trimEnd()).filter(Boolean), out = [];
    for (let i = 0; i + 2 < ln.length + 1; i++) {
      if (ln[i + 1]?.startsWith('1 ') && ln[i + 2]?.startsWith('2 ')) { out.push([ln[i].trim(), ln[i + 1], ln[i + 2]]); i += 2; }
    }
    if (!out.length) throw new Error('empty TLE');
    return out;
  });
  return { data, maxAge: 3600 };
}

// ---------- Submarine cables (TeleGeography) ----------
async function cables() {
  const data = await cachedDisk('cables', 24 * HOUR, async () => {
    const [c, lp] = await Promise.all([
      get('https://www.submarinecablemap.com/api/v3/cable/cable-geo.json', { timeout: 30000 }),
      get('https://www.submarinecablemap.com/api/v3/landing-point/landing-point-geo.json', { timeout: 30000 }).catch(() => null),
    ]);
    return {
      cables: c.features.map(f => ({ id: f.properties.id, name: f.properties.name, color: f.properties.color, coords: f.geometry.coordinates })),
      landings: lp ? lp.features.map(f => [f.geometry.coordinates[1], f.geometry.coordinates[0], f.properties.name]) : [],
    };
  });
  return { data, maxAge: 3600 };
}

// ---------- Weather ----------
async function rain() {
  const data = await cached('rain', 5 * MIN, async () => {
    const j = await get('https://api.rainviewer.com/public/weather-maps.json');
    return { host: j.host, past: j.radar.past, nowcast: j.radar.nowcast || [] };
  });
  return { data, maxAge: 60 };
}

async function wind(q) {
  const pts = (q.get('pts') || '').split('|').filter(Boolean).slice(0, 80).map(p => p.split(',').map(Number));
  if (!pts.length || pts.some(p => p.length !== 2 || !p.every(Number.isFinite) || Math.abs(p[0]) > 90 || Math.abs(p[1]) > 180)) throw new HttpError(400, 'bad pts');
  const la = pts.map(p => p[0].toFixed(1)).join(','), lo = pts.map(p => p[1].toFixed(1)).join(',');
  const data = await cached(`wind:${la}:${lo}`, 10 * MIN, async () => {
    let j = await get(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m,temperature_2m&wind_speed_unit=kmh`);
    j = [].concat(j);
    return j.map(p => [p.latitude, p.longitude, p.current.wind_speed_10m, p.current.wind_direction_10m, p.current.wind_gusts_10m, p.current.temperature_2m]);
  });
  return { data, maxAge: 300 };
}

async function weather(q) {
  const lat = num(q.get('lat'), -90, 90, 'lat').toFixed(2), lon = num(q.get('lon'), -180, 180, 'lon').toFixed(2);
  const data = await cached(`wx:${lat}:${lon}`, 10 * MIN, () =>
    get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,pressure_msl,cloud_cover,precipitation&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max&timezone=auto&forecast_days=5`));
  return { data, maxAge: 300 };
}

// ---------- Wildfires (NASA FIRMS, optional free key) ----------
async function fires() {
  const key = env('FIRMS_MAP_KEY');
  if (!key) throw new HttpError(503, 'FIRMS_MAP_KEY not set');
  const data = await cached('fires', 30 * MIN, async () => {
    const csv = await get(`https://firms.modaps.eosdis.nasa.gov/api/area/csv/${encodeURIComponent(key)}/VIIRS_SNPP_NRT/world/1`, { type: 'text', timeout: 60000 });
    const rows = csv.trim().split('\n'), h = rows.shift().split(',');
    const ix = n => h.indexOf(n);
    const [la, lo, frp, d, t, c] = ['latitude', 'longitude', 'frp', 'acq_date', 'acq_time', 'confidence'].map(ix);
    return rows.map(r => r.split(',')).map(r => [+r[la], +r[lo], +r[frp], r[d], r[t], r[c]])
      .filter(r => Number.isFinite(r[0])).sort((a, b) => b[2] - a[2]).slice(0, 6000);
  });
  return { data, maxAge: 600 };
}

// ---------- News (GDELT) with approximate map location from the headline ----------
const COUNTRY_RE = Object.entries(CENTROIDS)
  .filter(([, v]) => v[2].length > 3)
  .map(([k, v]) => [k, v, new RegExp(`\\b${v[2].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')]);
async function news(q) {
  const query = (q.get('q') || 'earthquake OR flood OR cyclone OR attack OR protest OR explosion').slice(0, 200);
  const span = ['1h', '6h', '12h', '24h', '3d'].includes(q.get('span')) ? q.get('span') : '12h';
  const data = await cached(`news:${query}:${span}`, 5 * MIN, async () => {
    const seen = new Set();
    const locate = title => { const hit = COUNTRY_RE.find(([, , re]) => re.test(title)); return hit ? [hit[1][0], hit[1][1], hit[1][2]] : null; };
    // 1) GDELT (skipped for 15 min after it fails, because some networks cannot reach it)
    if (Date.now() > gdeltDownUntil) {
      try {
        const u = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(`(${query}) sourcelang:english`)}&mode=artlist&maxrecords=75&format=json&sort=datedesc&timespan=${span}`;
        const j = JSON.parse(await get(u, { type: 'text', timeout: 12000 }));
        const out = (j.articles || []).filter(a => !seen.has(a.title) && seen.add(a.title)).map(a => {
          const s = a.seendate || '';
          const time = s ? Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(9, 11), +s.slice(11, 13)) : Date.now();
          return { title: a.title, url: a.url, domain: a.domain, country: a.sourcecountry, time, img: a.socialimage || null, loc: locate(a.title) };
        });
        if (out.length) return out;
      } catch { gdeltDownUntil = Date.now() + 15 * MIN; }
    }
    // 2) Google News RSS search (no key)
    const when = { '1h': '1h', '6h': '6h', '12h': '12h', '24h': '1d', '3d': '3d' }[span];
    const xml = await get(`https://news.google.com/rss/search?q=${encodeURIComponent(`${query} when:${when}`)}&hl=en-US&gl=US&ceid=US:en`, { type: 'text', timeout: 15000 });
    return rssItems(xml).map(it => {
      const src = tag(it, 'source'), srcUrl = attr(it, 'source', 'url');
      let title = tag(it, 'title');
      if (src && title.endsWith(' - ' + src)) title = title.slice(0, -(src.length + 3));
      let domain = src; try { domain = new URL(srcUrl).hostname.replace(/^www\./, ''); } catch {}
      return { title, url: tag(it, 'link'), domain, country: src, time: Date.parse(tag(it, 'pubDate')) || Date.now(), img: null, loc: locate(title) };
    }).filter(a => a.title && !seen.has(a.title) && seen.add(a.title)).sort((a, b) => b.time - a.time).slice(0, 75);
  });
  return { data, maxAge: 120 };
}
let gdeltDownUntil = 0;

// ---------- Cyber threats (abuse.ch Feodo Tracker + CISA KEV) ----------
async function cyber() {
  const data = await cachedDisk('cyber', HOUR, async () => {
    const [feodo, kev] = await Promise.allSettled([
      get('https://feodotracker.abuse.ch/downloads/ipblocklist.json', { timeout: 20000 }),
      get('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json', { timeout: 30000 }),
    ]);
    const c2 = feodo.status === 'fulfilled' ? feodo.value.map(x => {
      const c = CENTROIDS[x.country];
      return { ip: x.ip_address, port: x.port, malware: x.malware, status: x.status, as: x.as_name, country: x.country, cname: c?.[2] || x.country, first: x.first_seen, last: x.last_online, lat: c?.[0], lon: c?.[1] };
    }).filter(x => Number.isFinite(x.lat)) : [];
    const vulns = kev.status === 'fulfilled' ? kev.value.vulnerabilities
      .sort((a, b) => b.dateAdded.localeCompare(a.dateAdded)).slice(0, 50)
      .map(v => ({ cve: v.cveID, vendor: v.vendorProject, product: v.product, name: v.vulnerabilityName, added: v.dateAdded, due: v.dueDate, ransomware: v.knownRansomwareCampaignUse === 'Known' })) : [];
    if (!c2.length && !vulns.length) throw new Error('cyber feeds unavailable');
    return { c2, vulns, kevTotal: kev.status === 'fulfilled' ? kev.value.vulnerabilities.length : null };
  });
  return { data, maxAge: 600 };
}

// ---------- Markets ----------
// [Yahoo Finance symbol, Stooq fallback symbol, label]
const INDICES = [['^GSPC', '^spx', 'S&P 500'], ['^NDX', '^ndq', 'Nasdaq 100'], ['^DJI', '^dji', 'Dow Jones'], ['^GDAXI', '^dax', 'DAX'], ['^FTSE', '^ukx', 'FTSE 100'],
  ['^N225', '^nkx', 'Nikkei 225'], ['^KSE', null, 'KSE-100'], ['GC=F', 'xauusd', 'Gold'], ['SI=F', 'xagusd', 'Silver'], ['BZ=F', 'cb.f', 'Brent oil'], ['CL=F', 'cl.f', 'WTI oil']];
async function quote([ysym, ssym, name]) {
  try {
    const j = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ysym)}?range=1d&interval=1d`, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }, timeout: 10000 });
    const m = j.chart.result[0].meta, prev = m.chartPreviousClose ?? m.previousClose, v = m.regularMarketPrice;
    if (!Number.isFinite(v)) throw new Error('no price');
    return { s: ysym, name, v, ch: prev ? ((v - prev) / prev) * 100 : null, date: new Date(m.regularMarketTime * 1000).toISOString().slice(0, 10), vs: 'prev close' };
  } catch (e) {
    if (!ssym) return null;
    const row = (await get(`https://stooq.com/q/l/?s=${encodeURIComponent(ssym)}&f=sd2t2ohlc&h&e=csv`, { type: 'text', timeout: 10000 }).catch(() => '')).trim().split('\n')[1]?.split(',');
    if (!row || row[6] === 'N/D' || !Number.isFinite(+row[6])) return null;
    const open = +row[3], close = +row[6];
    return { s: ssym, name, v: close, ch: open ? ((close - open) / open) * 100 : null, date: row[1], vs: 'open' };
  }
}
async function markets() {
  const data = await cached('markets', 2 * MIN, async () => {
    const [cg, fx, ix] = await Promise.allSettled([
      get('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,binancecoin,ripple,dogecoin,cardano,tether&vs_currencies=usd&include_24hr_change=true'),
      get('https://open.er-api.com/v6/latest/USD'),
      Promise.all(INDICES.map(quote)),
    ]);
    const crypto = cg.status === 'fulfilled' ? Object.entries(cg.value).map(([k, v]) => ({ id: k, usd: v.usd, ch: v.usd_24h_change })) : [];
    const rates = fx.status === 'fulfilled' ? fx.value.rates : null;
    const forex = rates ? ['PKR', 'EUR', 'GBP', 'AED', 'SAR', 'CNY', 'JPY', 'INR', 'CAD', 'TRY'].map(c => ({ c, v: rates[c] })) : [];
    const indices = ix.status === 'fulfilled' ? ix.value.filter(Boolean) : [];
    if (!crypto.length && !forex.length && !indices.length) throw new Error('market feeds unavailable');
    return { crypto, forex, indices, fxTime: fx.status === 'fulfilled' ? fx.value.time_last_update_utc : null };
  });
  return { data, maxAge: 60 };
}

// ---------- Space ----------
async function space() {
  const data = await cached('space', 30 * MIN, async () => {
    const [kp, scales, astros, launches] = await Promise.allSettled([
      get('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json'),
      get('https://services.swpc.noaa.gov/products/noaa-scales.json'),
      // people in space: community-maintained JSON first, Open Notify as backup
      get('https://corquaid.github.io/international-space-station-APIs/JSON/people-in-space.json', { timeout: 12000 })
        .then(j => ({ people: j.people.map(p => ({ name: p.name, craft: p.iss ? 'ISS' : (p.spacecraft || 'Other') })) }))
        .catch(() => get('http://api.open-notify.org/astros.json', { timeout: 12000 })),
      cachedDisk('launches', HOUR, () => get('https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=12', { timeout: 20000 })),
    ]);
    let kpSeries = [];
    if (kp.status === 'fulfilled') {
      const v = kp.value;
      kpSeries = (Array.isArray(v[0]) ? v.slice(1).map(r => [r[0], +r[1]]) : v.map(r => [r.time_tag, +(r.Kp ?? r.kp_index ?? r.estimated_kp)])).slice(-24);
    }
    const sc = scales.status === 'fulfilled' ? scales.value['0'] : null;
    return {
      kp: kpSeries,
      scales: sc ? { R: sc.R?.Scale, S: sc.S?.Scale, G: sc.G?.Scale } : null,
      people: astros.status === 'fulfilled' ? astros.value.people : [],
      launches: launches.status === 'fulfilled' ? launches.value.results.map(l => ({
        name: l.name, net: l.net, status: l.status?.abbrev, provider: l.launch_service_provider?.name,
        pad: l.pad?.name, loc: l.pad?.location?.name, lat: +l.pad?.latitude, lon: +l.pad?.longitude, mission: l.mission?.description || '',
      })) : [],
    };
  });
  return { data, maxAge: 300 };
}

// ---------- Place search (Photon by Komoot, then OpenStreetMap Nominatim) ----------
async function geocode(q, req, ip) {
  const s = (q.get('q') || '').trim().slice(0, 120);
  if (s.length < 2) throw new HttpError(400, 'query too short');
  if (!allow('server', 'geocode', 50)) throw new HttpError(429, 'search busy, retry in a moment');
  const data = await cached(`geo:${s.toLowerCase()}`, 24 * HOUR, async () => {
    try {
      const j = await get(`https://photon.komoot.io/api/?q=${encodeURIComponent(s)}&limit=6&lang=en`, { timeout: 10000 });
      const out = j.features.map(f => {
        const p = f.properties;
        const name = [...new Set([p.name, p.city, p.county, p.state, p.country].filter(Boolean))].join(', ');
        return { name, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], type: p.type || p.osm_value };
      });
      if (out.length) return out;
    } catch { /* try Nominatim */ }
    const email = env('CONTACT_EMAIL');
    if (!email || email.endsWith('example.com')) throw new HttpError(502, 'place search unavailable (set CONTACT_EMAIL in .env to enable the Nominatim backup)');
    const j = await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q=${encodeURIComponent(s)}`);
    return j.map(r => ({ name: r.display_name, lat: +r.lat, lon: +r.lon, type: r.type }));
  });
  return { data, maxAge: 3600 };
}

function config() {
  return {
    data: {
      firms: !!env('FIRMS_MAP_KEY'),
      opensky: !!(env('OPENSKY_CLIENT_ID') && env('OPENSKY_CLIENT_SECRET')), version: '3.0.3',
    },
  };
}

export const feedRoutes = {
  '/api/config': config,
  '/api/quakes': quakes,
  '/api/events': events,
  '/api/gdacs': gdacs,
  '/api/aircraft': aircraft,
  '/api/aircraft/military': military,
  '/api/aircraft/global': aircraftGlobal,
  '/api/ships': ships,
  '/api/ships/baltic': shipsBaltic,
  '/api/tle': tle,
  '/api/cables': cables,
  '/api/rain': rain,
  '/api/wind': wind,
  '/api/weather': weather,
  '/api/fires': fires,
  '/api/news': news,
  '/api/cyber': cyber,
  '/api/markets': markets,
  '/api/space': space,
  '/api/geocode': geocode,
};
