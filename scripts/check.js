// Diagnostic: `npm run check` tests every data source from this computer, then runs the Solve tools on real data for one place.
// Everything it prints is also saved in check-result.txt, next to package.json.
import { writeFileSync } from 'node:fs'; import path from 'node:path';
import { loadEnv, env, ROOT } from '../server/lib.js';
loadEnv(); const out = [], say = t => { console.log(t); out.push(t); }; process.env.ENGINE = 'off';

const major = Number(process.versions.node.split('.')[0]);
say(`\nNode ${process.version} ${major >= 22 ? 'OK' : 'TOO OLD - install Node 22 LTS or newer'}\n`);

const SOURCES = [
  ['Earthquakes (USGS)', 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson'],
  ['Disaster alerts (GDACS API)', 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/MAP', 1],
  ['Disaster alerts (GDACS RSS)', 'https://www.gdacs.org/xml/rss.xml'],
  ['Natural events (NASA EONET)', 'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=1'],
  ['Aircraft (adsb.lol)', 'https://api.adsb.lol/v2/point/24.9/67.1/50'],
  ['Aircraft (airplanes.live)', 'https://api.airplanes.live/v2/point/24.9/67.1/50', 1],
  ['Aircraft global (OpenSky)', 'https://opensky-network.org/api/states/all?lamin=24&lomin=66&lamax=26&lomax=68'],
  ['Ships worldwide (Open Waters, no key)', 'https://ais.openwaters.io/v1/vessels?bbox=50,-5,52,0'],
  ['Satellites (CelesTrak)', 'https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle'],
  ['Submarine cables (TeleGeography)', 'https://www.submarinecablemap.com/api/v3/cable/cable-geo.json'],
  ['Ships Baltic (Digitraffic)', 'https://meri.digitraffic.fi/api/ais/v1/locations'],
  ['Air quality (Open-Meteo)', 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=24.9&longitude=67.1&current=us_aqi'],
  ['River flow (Open-Meteo)', 'https://flood-api.open-meteo.com/v1/flood?latitude=24.9&longitude=67.1&daily=river_discharge&forecast_days=1'],
  ['Earthquake catalogue (USGS)', 'https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&limit=1'],
  ['Official impact figures (USGS)', 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_month.geojson'],
  ['Sanctions list (OpenSanctions)', 'https://data.opensanctions.org/datasets/latest/maritime/index.json'],
  ['Phone alerts (ntfy)', 'https://ntfy.sh/v1/health'],
  ['Rain radar (RainViewer)', 'https://api.rainviewer.com/public/weather-maps.json'],
  ['Weather (Open-Meteo)', 'https://api.open-meteo.com/v1/forecast?latitude=24.9&longitude=67.1&current=temperature_2m'],
  ['News (GDELT)', 'https://api.gdeltproject.org/api/v2/doc/doc?query=karachi&mode=artlist&maxrecords=1&format=json', 1],
  ['News (Google News RSS)', 'https://news.google.com/rss/search?q=karachi&hl=en-US&gl=US&ceid=US:en'],
  ['Cyber C2 (abuse.ch)', 'https://feodotracker.abuse.ch/downloads/ipblocklist.json'],
  ['Cyber KEV (CISA)', 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json'],
  ['Crypto (CoinGecko)', 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd'],
  ['Forex (ExchangeRate-API)', 'https://open.er-api.com/v6/latest/USD'],
  ['Indices (Yahoo Finance)', 'https://query1.finance.yahoo.com/v8/finance/chart/%5EGSPC?range=1d&interval=1d'],
  ['Indices (Stooq)', 'https://stooq.com/q/l/?s=%5Espx&f=sd2t2ohlc&h&e=csv', 1],
  ['Space weather (NOAA)', 'https://services.swpc.noaa.gov/products/noaa-scales.json'],
  ['Launches (Launch Library 2)', 'https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=1&mode=list'],
  ['People in space (corquaid)', 'https://corquaid.github.io/international-space-station-APIs/JSON/people-in-space.json'],
  ['People in space (Open Notify)', 'http://api.open-notify.org/astros.json', 1],
  ['Weather since 1991 (Open-Meteo)', 'https://archive-api.open-meteo.com/v1/archive?latitude=24.9&longitude=67.1&start_date=2024-01-01&end_date=2024-01-02&daily=temperature_2m_max'],
  ['Sea state (Open-Meteo)', 'https://marine-api.open-meteo.com/v1/marine?latitude=24.6&longitude=66.8&hourly=wave_height&forecast_days=1'],
  ['Climate models (Open-Meteo)', 'https://climate-api.open-meteo.com/v1/climate?latitude=24.9&longitude=67.1&start_date=2040-01-01&end_date=2040-01-02&models=MRI_AGCM3_2_S&daily=temperature_2m_max'],
  ['Past forecasts (Open-Meteo)', 'https://previous-runs-api.open-meteo.com/v1/forecast?latitude=24.9&longitude=67.1&hourly=temperature_2m_previous_day1&past_days=1&forecast_days=1'],
  ['Ground height (Open-Meteo)', 'https://api.open-meteo.com/v1/elevation?latitude=24.9&longitude=67.1'],
  ['Airport weather (NOAA)', 'https://aviationweather.gov/api/data/metar?ids=OPKC&format=json'],
  ['Road routes (OSRM)', 'https://router.project-osrm.org/route/v1/driving/74.34,31.55;73.1,33.7?overview=false'],
  ['Travel advice (GOV.UK)', 'https://www.gov.uk/api/content/foreign-travel-advice/pakistan'],
  ['Travel advice (Canada)', 'https://data.international.gc.ca/travel-voyage/index-alpha-eng.json'],
  ['Outbreaks (WHO)', 'https://www.who.int/api/news/diseaseoutbreaknews?$top=1'],
  ['Scam sites (Phishing.Database)', 'https://raw.githubusercontent.com/mitchellkrogza/Phishing.Database/master/phishing-domains-ACTIVE/phishing-domains-ACTIVE1.txt'],
  ['Place search (Photon)', 'https://photon.komoot.io/api/?q=Karachi&limit=1'],
  ['Place search (Nominatim)', 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=Karachi', 1],
  ['WHOIS (rdap.org)', 'https://rdap.org/domain/example.com'],
  ['IP geolocation (ip-api)', 'http://ip-api.com/json/8.8.8.8'],
];
if (env('FIRMS_MAP_KEY')) SOURCES.push(['Fires (NASA FIRMS, your key)', `https://firms.modaps.eosdis.nasa.gov/api/area/csv/${env('FIRMS_MAP_KEY')}/VIIRS_SNPP_NRT/67,24,68,25/1`]);

const results = await Promise.all(SOURCES.map(async ([name, url, backup]) => {
  const t = Date.now();
  try {
    const r = await fetch(url, { headers: { 'User-Agent': url.includes('yahoo') ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' : `NIGEHBAN/3.0 (+${env('CONTACT_EMAIL', 'nigehban@example.com')})` }, signal: AbortSignal.timeout(20000) });
    await r.arrayBuffer();
    return [name, r.ok ? 'OK  ' : `FAIL (HTTP ${r.status})`, Date.now() - t, backup];
  } catch (e) { return [name, `FAIL (${e.cause?.code || e.name})`, Date.now() - t, backup]; }
}));
for (const [n, s, ms, b] of results) say(`  ${s.startsWith('OK') ? '✔' : b ? '·' : '✘'} ${n.padEnd(36)} ${s} ${ms} ms${b && !s.startsWith('OK') ? '  (backup only, fine)' : ''}`);


/* ---------- the tools themselves, on real data ---------- */
say('\n  The Solve tools with real data for Karachi (3 to 6 minutes: the free weather service allows only so much each minute, so it waits in between)\n');
const { solveRoutes: R } = await import('../server/solve/index.js'), q = o => new URLSearchParams({ lat: 24.86, lon: 67.01, ...o }), n = (v, d = 0) => v == null || !Number.isFinite(+v) ? 'MISSING' : (+v).toFixed(d), day = t => new Date(t).toISOString().slice(0, 10);
const TOOLS = [
  ['Hourly forecast', '/api/s/hourly', { days: 2 }, d => `${d.t.length} hours, now ${n(d.temp.find(v => v != null), 1)} C, sunlight ${n(Math.max(...d.ghi))} W/m2, time zone ${d.tz}`],
  ['Weather since 1991', '/api/s/climate', {}, d => `${d.years.join('-')}, hottest month ${n(Math.max(...d.months.map(m => m.max)), 1)} C, 10-year rain ${n(d.rain.y10)} mm, record ${n(d.rain.record)} mm`],
  ['Safe place', '/api/s/risk', {}, d => `river 10-year ${n(d.river?.y10)} m3/s, height ${n(d.land?.height)} m, slope ${n(d.land?.slope, 1)}, warmer by ${n(d.future?.warm, 1)} C, dust ${n(d.air?.mean)} ug/m3, missing: ${d.missing.join(', ') || 'nothing'}`],
  ['Solar output', '/api/s/solar', { kw: 5 }, d => `${n(d.year)} units a year from 5 kW`],
  ['Sea and tides', '/api/s/sea', { lat: 24.75, lon: 66.9 }, d => `waves ${n(d.sea?.wave?.find(v => v != null), 1)} m, swell period ${n(d.sea?.speriod?.find(v => v != null), 0)} s, next tide ${d.tide ? n(d.tide.extremes.find(e => e.t > Date.now())?.h, 2) + ' m at ' + d.tide.station : 'MISSING'}`],
  ['Airport weather', '/api/s/airport', {}, d => `${d.length} airports, ${d[0]?.raw || 'no report'}${d[0]?.taf ? ', forecast yes' : ', forecast no'}`],
  ['Road trip', '/api/s/trip', { from: '31.55,74.34', to: '33.7,73.1' }, d => `${n(d.km)} km, ${n(d.h, 1)} h, by ${d.by}, ${d.pts.filter(p => p.wx).length} of ${d.pts.length} points with weather`],
  ['Past day', '/api/s/evidence', { date: '2022-08-24' }, d => `rain ${n(d.day?.rain, 1)} mm, gust ${n(d.day?.gust)} km/h, missing: ${d.missing.join(', ') || 'nothing'}`],
  ['Local forecast', '/api/s/tuned', {}, d => `error ${n(d.max.error, 2)} C, best single model ${n(d.max.best, 2)}, average ${n(d.max.average, 2)}, used: ${d.max.way}, tomorrow ${n(d.next[1]?.max, 1)} C`],
  ['Field from space', '/api/s/field', { lat: 31.02, lon: 72.8 }, d => `picture of ${d.latest?.date || 'none'}, greenness ${n(d.latest?.mean, 2)}, ${d.scenes?.length} scenes`],
  ['Internet cuts', '/api/s/outages', {}, d => `${d.list.filter(x => x.live && x.level === 2).length} confirmed now, ${d.list.filter(x => x.live && x.level < 2).length} unconfirmed, ${d.list.length} with any event in a day`],
  ['Travel advice', '/api/s/advice', { cc: 'TR' }, d => `${d.list.map(x => `${x.by}: level ${x.level}`).join('; ')}, outbreaks ${d.whoAll?.length}, missing: ${d.missing.join(', ') || 'nothing'}`],
  ['Scam site list', '/api/s/guard', { h: 'neduet.edu.pk,openwaters.io' }, d => `${n(d.list?.size)} sites, neduet.edu.pk ${d.sites['neduet.edu.pk']?.listed ? 'LISTED' : 'not listed'}, age of openwaters.io ${d.sites['openwaters.io']?.days ? n(d.sites['openwaters.io'].days / 365, 1) + ' years' : 'unknown'}`],
  ['Ships', '/api/s/ships', { lat: 51.95, lon: 4.0, km: 40 }, d => `${d.total} ships near Rotterdam`],
  ['Early news', '/api/s/signals', {}, d => `${d.headlines} headlines`],
];
for (const [name, route, o, f] of TOOLS) { const t = Date.now(); try { const p = q(o), r = await Promise.race([R[route](p, { headers: {} }), new Promise((_, bad) => setTimeout(() => bad(new Error('no answer after 200 seconds')), 200000))]), text = f(r.data ?? r); say(`  ${/MISSING|undefined|NaN/.test(text) ? '✘' : '✔'} ${name.padEnd(20)} ${text}  (${((Date.now() - t) / 1000).toFixed(1)} s)`); } catch (e) { say(`  ✘ ${name.padEnd(20)} ${String(e.message).slice(0, 160)}  (${((Date.now() - t) / 1000).toFixed(1)} s)`); } }
const { layerFor } = await import('../server/solve/space.js'); for (const [name, kind, d] of [['Daily picture', 'daily', 2], ['Daily, year 2005', 'daily', '2005-06-15'], ['Sharp picture', 'sharp', 5], ['Flood water', 'flood', 2], ['City lights', 'night', 2], ['City lights, last year', 'night', 366], ['Green cover', 'green', 14], ['Green cover, 2010', 'green', '2010-06-10']]) { const date = typeof d === 'string' ? d : day(Date.now() - d * 864e5); try { const l = await layerFor(kind, date), r = await fetch(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${l.id}/default/${date}/GoogleMapsCompatible_Level${l.level}/5/13/21.${l.format}`, { signal: AbortSignal.timeout(20000) }), b = await r.arrayBuffer(); say(`  ${r.ok ? '✔' : '✘'} NASA ${name.padEnd(23)} ${l.id}, level ${l.level}, HTTP ${r.status}, ${b.byteLength} bytes`); } catch (e) { say(`  ✘ NASA ${name.padEnd(23)} ${e.message}`); } }

say(`\n  Contact email:   ${env('CONTACT_EMAIL') && !env('CONTACT_EMAIL').endsWith('example.com') ? 'set' : 'not set (recommended)'}`);
say(`  FIRMS fires key: ${env('FIRMS_MAP_KEY') ? 'set' : 'not set (optional)'}`);
say(`  OpenSky login:   ${env('OPENSKY_CLIENT_ID') ? 'set' : 'not set (optional)'}\n`);
writeFileSync(path.join(ROOT, 'check-result.txt'), out.join('\n') + '\n'); console.log(`  Saved: ${path.join(ROOT, 'check-result.txt')}\n`); process.exit(0);
