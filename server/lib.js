// Shared helpers: .env loading, outbound fetch, in-memory cache, rate limiting, JSON replies.
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// --- .env (no dependency) ---
export function loadEnv() {
  const file = path.join(ROOT, '.env');
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (!m || line.trim().startsWith('#')) continue;
    const v = m[2].replace(/^['"]|['"]$/g, '');
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

export const env = (k, d = '') => process.env[k] ?? d;

export function userAgent() {
  return `NIGEHBAN/3.0 (+${env('CONTACT_EMAIL', 'nigehban@example.com')})`;
}

// --- outbound HTTP ---
// Open-Meteo is free up to about 600 weighted calls a minute, 5,000 an hour and 10,000 a day, and decades of weather count as hundreds of calls.
// When the minute is used up we wait for the next one instead of failing. When the hour or day is used up we say so.
const pause = new Map(), sleep = ms => new Promise(r => setTimeout(r, ms));
export async function get(url, { type = 'json', headers = {}, timeout = 15000 } = {}) {
  const host = new URL(url).host, paced = host.endsWith('open-meteo.com');
  for (let k = 0; ; k++) {
    const w = paced ? (pause.get(host) || 0) - Date.now() : 0; if (w > 0) await sleep(w + Math.random() * 1500);
    let r; try {
      r = await fetch(url, { headers: { 'User-Agent': userAgent(), Accept: type === 'json' ? 'application/json' : '*/*', ...headers }, signal: AbortSignal.timeout(timeout) });
    } catch (e) { throw new Error(`${e.name === 'TimeoutError' ? 'no answer in time' : 'no answer'} from ${host}`, { cause: e }); }
    if (r.ok) return type === 'json' ? r.json() : r.text();
    if (r.status === 429 && paced) {
      const why = await r.text().catch(() => ''), span = /minut/i.test(why) ? 'minute' : /hour/i.test(why) ? 'hour' : /da(y|ily)/i.test(why) ? 'day' : 'minute';
      if (span === 'minute' && k < 2) { pause.set(host, Date.now() + Number(env('OM_WAIT_MS', String(61000 - Date.now() % 60000)))); continue; }
      throw new Error(`HTTP 429 from ${host} (${span})`);
    }
    throw new Error(`HTTP ${r.status} from ${host}`);
  }
}

// Try each URL in order, return the first that works.
export async function getFirst(urls, opts) {
  let last;
  for (const u of urls) {
    try { return await get(u, opts); } catch (e) { last = e; }
  }
  throw last || new Error('no source');
}

// --- cache: fresh for ttl, serves stale copy if the source fails, dedupes parallel requests ---
const store = new Map();
export async function cached(key, ttlMs, fn) {
  const hit = store.get(key);
  if (hit && hit.v !== undefined && Date.now() - hit.t < ttlMs) return hit.v;
  if (hit && hit.p) return hit.p;
  const p = (async () => {
    try {
      const v = await fn();
      store.set(key, { t: Date.now(), v });
      return v;
    } catch (e) {
      if (hit && hit.v !== undefined) { store.set(key, { t: hit.t, v: hit.v }); return hit.v; }
      store.delete(key);
      throw e;
    }
  })();
  store.set(key, { ...(hit || { t: 0 }), p });
  return p;
}
// Same as cached(), but also saved to disk (server/data/cache). Survives restarts, and if the source
// fails or rate-limits us (CelesTrak allows one download per group every 2 h) the last good copy is used.
const DISK = path.join(ROOT, 'server', 'data', 'cache');
export async function cachedDisk(key, ttlMs, fn) {
  const file = path.join(DISK, key.replace(/[^a-z0-9_-]/gi, '_') + '.json');
  return cached(key, ttlMs, async () => {
    let age = Infinity;
    try { age = Date.now() - statSync(file).mtimeMs; } catch {}
    if (age < ttlMs) { try { return JSON.parse(readFileSync(file, 'utf8')); } catch {} } // still fresh on disk: no network call
    try {
      const v = await fn();
      try { mkdirSync(DISK, { recursive: true }); writeFileSync(file, JSON.stringify(v)); } catch {}
      return v;
    } catch (e) {
      if (existsSync(file)) { console.warn(`using saved copy for ${key}: ${e.message}`); return JSON.parse(readFileSync(file, 'utf8')); }
      throw e;
    }
  });
}

// keep memory bounded
setInterval(() => {
  if (store.size < 2000) return;
  const old = [...store.entries()].sort((a, b) => a[1].t - b[1].t).slice(0, 1000);
  for (const [k] of old) store.delete(k);
}, 60000).unref();

// --- rate limiting (token bucket per IP + bucket name) ---
const buckets = new Map();
export function allow(ip, name, perMin) {
  const k = ip + '|' + name, now = Date.now();
  let b = buckets.get(k);
  if (!b) { b = { tokens: perMin, t: now }; buckets.set(k, b); }
  b.tokens = Math.min(perMin, b.tokens + ((now - b.t) / 60000) * perMin);
  b.t = now;
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}
setInterval(() => { const cut = Date.now() - 600000; for (const [k, b] of buckets) if (b.t < cut) buckets.delete(k); }, 300000).unref();

export function clientIp(req) {
  // the header is only believed behind a known proxy; otherwise anyone could dodge the rate limit by inventing one
  const xf = env('RENDER') || env('TRUST_PROXY') ? req.headers['x-forwarded-for'] : null;
  return (typeof xf === 'string' && xf.split(',')[0].trim()) || req.socket.remoteAddress || 'unknown';
}

// --- replies ---
export function sendJSON(res, code, data, maxAge = 0) {
  const body = JSON.stringify(data);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': maxAge ? `public, max-age=${maxAge}` : 'no-store',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(body);
}

// The person sitting at this computer: loopback connection, no proxy in between, and a localhost Host/Origin
// (the last two stop other websites from reaching these routes through the browser).
export function isOwner(req) {
  const a = req.socket.remoteAddress || '', host = String(req.headers.host || '').replace(/:\d+$/, '');
  if (env('ADMIN_TOKEN') && req.headers['x-admin-token'] === env('ADMIN_TOKEN')) return true;
  if (!/^(::1|127\.|::ffff:127\.)/.test(a) || req.headers['x-forwarded-for'] || req.headers.forwarded) return false;
  if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) return false;
  const o = req.headers.origin; if (o) { try { if (new URL(o).host !== req.headers.host) return false; } catch { return false; } }
  return req.headers['sec-fetch-site'] ? ['same-origin', 'none'].includes(req.headers['sec-fetch-site']) : true;
}
export async function readJSON(req, max = 400000) {
  if (!/^application\/json/i.test(req.headers['content-type'] || '')) throw new HttpError(415, 'send JSON');
  const parts = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > max) throw new HttpError(413, 'too large'); parts.push(c); }
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { throw new HttpError(400, 'bad JSON'); }
}
// Owner can switch on free keys from the Setup screen: saved to .env and used at once.
export function saveEnv(k, v) {
  const f = path.join(ROOT, '.env'), old = existsSync(f) ? readFileSync(f, 'utf8').split(/\r?\n/) : [];
  const out = old.filter(l => !l.trim().startsWith(k + '=')); while (out.length && !out.at(-1).trim()) out.pop();
  if (v) out.push(`${k}=${v}`); writeFileSync(f, out.join('\n') + '\n', { mode: 0o600 });
  if (v) process.env[k] = v; else delete process.env[k];
}
export const hooks = { aircraft: [] }; // raw aircraft lists, shared with the watch engine

export class HttpError extends Error {
  constructor(code, msg) { super(msg); this.code = code; }
}

export const num = (v, lo, hi, name) => {
  if (v == null || String(v).trim() === '') throw new HttpError(400, `${name} is missing`);
  const n = Number(v);
  if (!Number.isFinite(n) || n < lo || n > hi) throw new HttpError(400, `bad ${name}`);
  return n;
};
