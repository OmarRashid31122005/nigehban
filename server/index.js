// NIGEHBAN server: serves the web app from /public and the /api/* data routes. No npm dependencies (Node 22+).
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { ROOT, loadEnv, env, sendJSON, HttpError, allow, clientIp, isOwner, readJSON, saveEnv, hooks } from './lib.js';

loadEnv();
const { feedRoutes } = await import('./feeds.js');
const { reconRoutes } = await import('./recon.js');
const { geoRoutes } = await import('./geo.js');
const engine = await import('./engine.js');
const ai = await import('./assistant.js');
const solve = await import('./solve/index.js'), { sites, setSeas } = await import('./solve/watch.js'), { addOutlet, showOutlets, sendTo } = await import('./solve/connect.js');
hooks.aircraft.push(list => engine.noteNav(list));

const PORT = Number(env('PORT', '8080'));
const HOST = env('HOST', '0.0.0.0');
const PUBLIC = path.join(ROOT, 'public');
const started = Date.now();

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.bin': 'application/octet-stream',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.json', '.svg', '.webmanifest', '.txt', '.bin']);
const gzCache = new Map();

const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(self), geolocation=(self)' // microphone: voice commands, asked for only when the mic button is pressed,
};

async function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(PUBLIC, path.normalize(rel).replace(/^([/\\])+/, ''));
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  let st;
  try { st = await stat(file); if (st.isDirectory()) throw 0; } catch {
    if (path.extname(rel)) { res.writeHead(404, SECURITY); return res.end('Not found'); }
    return serveStatic(req, res, '/index.html');
  }
  const ext = path.extname(file).toLowerCase();
  const etag = `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  const headers = {
    ...(rel === '/embed.html' ? { ...SECURITY, 'X-Frame-Options': 'ALLOWALL' } : SECURITY), 'Content-Type': MIME[ext] || 'application/octet-stream', ETag: etag,
    'Cache-Control': rel.startsWith('/vendor/') ? 'public, max-age=604800' : 'no-cache', // app code is always revalidated (ETag), so updates show at once
  };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
  let body = await readFile(file);
  if (COMPRESSIBLE.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && body.length > 1024) {
    const k = file + etag;
    if (!gzCache.has(k)) gzCache.set(k, zlib.gzipSync(body, { level: 6 }));
    body = gzCache.get(k);
    headers['Content-Encoding'] = 'gzip';
    headers.Vary = 'Accept-Encoding';
  }
  headers['Content-Length'] = body.length;
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
}

// a failed source in plain words: which one, and what to do
const WHO = [[/open-meteo/, 'The weather service Open-Meteo'], [/earthquake\.usgs/, 'The earthquake service USGS'], [/gdacs/, 'The disaster alert service GDACS'], [/aviationweather/, 'The airport weather service'], [/adsb|airplanes\.live|opensky/, 'The aircraft feed'], [/openwaters|digitraffic/, 'The ship feed'], [/ioda|gatech/, 'The internet outage monitor IODA'], [/element84|sentinel/, 'The satellite picture archive'], [/osrm/, 'The road route service'], [/gdelt|google/, 'The news search'], [/swpc/, 'The space weather service'], [/photon|nominatim/, 'The address search'], [/gov\.uk|international\.gc|who\.int/, 'The travel advice page'], [/phishing|githubusercontent/, 'The scam-site list']];
const friendly = m => { const h = /(?:from|by) ([\w.-]+\.[a-z]{2,})/.exec(m || '')?.[1]; if (!h) return m === 'fetch failed' ? 'A source did not answer. Check your internet connection, or try again in a minute.' : m; const w = WHO.find(([re]) => re.test(h))?.[1] || h, c = +/HTTP (\d+)/.exec(m)?.[1]; const span = /\((minute|hour|day)\)/.exec(m)?.[1]; return c === 429 ? `${w} has reached its free limit${span ? ` for this ${span}` : ''}. Try again ${span === 'day' ? 'tomorrow' : span === 'hour' ? 'in an hour' : 'in a few minutes'}; places you have already looked up still work.` : c ? `${w} answered with an error (${c}). Try again in a minute.` : `${w} did not answer. Check your internet connection, or try again in a minute.`; };
const HEAVY = new Set(['/api/place', '/api/country', '/api/lab/catalog', '/api/lab/backtest', '/api/impact', '/api/s/risk', '/api/s/evidence', '/api/s/climate', '/api/s/solar', '/api/s/tsunami', '/api/s/field', '/api/s/trip', '/api/s/tuned']);
const KEYS = new Set(['GEMINI_API_KEY', 'GROQ_API_KEY', 'FIRMS_MAP_KEY', 'AI_BASE_URL', 'AI_API_KEY', 'AI_MODEL', 'CONTACT_EMAIL']);

async function post(p, req, res, ip) {
  if (!allow(ip, 'post', 60)) throw new HttpError(429, 'too many requests, slow down');
  if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) throw new HttpError(403, 'cross-site request refused');
  const body = await readJSON(req);
  if (p === '/api/assistant') { if (!allow(ip, 'ai', 24)) throw new HttpError(429, 'assistant is busy, wait a moment'); return sendJSON(res, 200, await ai.chat(body)); }
  if (p === '/api/rules/check') return sendJSON(res, 200, await engine.checkRules(body.rules));
  if (p === '/api/s/sites') { if (!allow(ip, 'heavy', 30)) throw new HttpError(429, 'too many analyses, wait a moment'); return sendJSON(res, 200, await sites(body.sites)); }
  if (!isOwner(req)) throw new HttpError(403, 'only on the computer that runs NIGEHBAN');
  if (p === '/api/watch') return sendJSON(res, 200, engine.setWatch(body));
  if (p === '/api/watch/test') { const { topic } = engine.getWatch(); if (!topic) throw new HttpError(400, 'set a topic first'); await engine.notify(topic, { title: 'Test alert', body: 'Phone alerts are working. نگہبان جاگ رہا ہے۔' }); return sendJSON(res, 200, { ok: true }); }
  if (p === '/api/s/seas') return sendJSON(res, 200, setSeas(body.areas));
  if (p === '/api/outlets') return sendJSON(res, 200, addOutlet(body));
  if (p === '/api/outlets/test') { const { outlets } = engine; for (const o of outlets.list) await sendTo(o, { title: 'Test alert', body: 'NIGEHBAN can reach you here.' }); return sendJSON(res, 200, { ok: true, n: outlets.list.length }); }
  if (p === '/api/setup') {
    const { key, value } = body, v = String(value || '').trim();
    if (!KEYS.has(key) || /[\r\n"'#\s]/.test(v) || v.length > 300) throw new HttpError(400, 'bad setting');
    if (key === 'AI_BASE_URL' && v && !/^https?:\/\//.test(v)) throw new HttpError(400, 'address must start with http');
    saveEnv(key, v); return sendJSON(res, 200, { ok: true, ai: ai.aiInfo() });
  }
  throw new HttpError(404, 'unknown endpoint');
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname.replace(/\/+$/, '') || '/';
  const ip = clientIp(req);
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Allow-Headers': '*' });
      return res.end();
    }
    if (req.method === 'POST') return await post(p, req, res, ip);
    if (req.method !== 'GET' && req.method !== 'HEAD') return sendJSON(res, 405, { error: 'method not allowed' });

    if (p === '/api/health') return sendJSON(res, 200, { ok: true, uptimeSec: Math.round((Date.now() - started) / 1000) });
    if (p.startsWith('/api/')) {
      if (!allow(ip, 'api', Number(env('RATE_PER_MIN', '240')))) return sendJSON(res, 429, { error: 'too many requests, slow down' });
      if (p === '/api/watch') return isOwner(req) ? sendJSON(res, 200, engine.getWatch()) : sendJSON(res, 403, { error: 'only on the computer that runs NIGEHBAN' });
      if (p === '/api/outlets') return isOwner(req) ? sendJSON(res, 200, showOutlets()) : sendJSON(res, 403, { error: 'only on the computer that runs NIGEHBAN' });
      if (HEAVY.has(p) && !allow(ip, 'heavy', 30)) return sendJSON(res, 429, { error: 'too many analyses, wait a moment' });
      const recon = reconRoutes[p];
      if (recon && !allow(ip, 'recon', 20)) return sendJSON(res, 429, { error: 'recon limit: 20 lookups per minute' });
      const fn = feedRoutes[p] || geoRoutes[p] || engine.engineRoutes[p] || solve.solveRoutes[p] || recon;
      if (!fn) return sendJSON(res, 404, { error: 'unknown endpoint' });
      const out = await fn(url.searchParams, req, ip);
      if (out.raw != null) { res.writeHead(200, { 'Content-Type': out.type, 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=60', 'X-Content-Type-Options': 'nosniff', ...(out.name ? { 'Content-Disposition': `inline; filename="${out.name}"` } : {}) }); return res.end(out.raw); }
      if (p === '/api/config') return sendJSON(res, 200, { ...out.data, ai: ai.aiInfo(), owner: isOwner(req), push: !!engine.getWatch().topic });
      return sendJSON(res, 200, out.data, out.maxAge || 0);
    }
    return await serveStatic(req, res, url.pathname);
  } catch (e) {
    const code = e instanceof HttpError ? e.code : 502;
    if (!(e instanceof HttpError)) console.warn(new Date().toISOString(), p, e.message);
    if (!res.headersSent) sendJSON(res, code, { error: friendly(e.message) || 'upstream error' });
    else res.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n  NIGEHBAN running →  http://localhost:${PORT}\n`);
  engine.startEngine(); solve.startSolve();
  console.log(`  Assistant: ${ai.aiInfo() ? ai.aiInfo().name + ' + built-in' : 'built-in commands (add a free GEMINI_API_KEY for open conversation)'}`);
  console.log(`  NASA FIRMS fires: ${env('FIRMS_MAP_KEY') ? 'enabled' : 'off (add FIRMS_MAP_KEY to .env)'}`);
  console.log(`  OpenSky login: ${env('OPENSKY_CLIENT_ID') ? 'enabled' : 'anonymous (global flights refresh every 15 min)'}\n`);
});

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { server.close(); process.exit(0); });
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. NIGEHBAN may already be running, or set another PORT in .env.` : e.message); process.exit(1); });
