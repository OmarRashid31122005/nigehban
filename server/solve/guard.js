// What is known about the sites in a suspicious message. Only site names arrive here, never the message.
import { readFileSync, writeFileSync, statSync, mkdirSync, existsSync } from 'node:fs'; import path from 'node:path'; import { ROOT, get, cached, HttpError } from '../lib.js';
const F = path.join(ROOT, 'server/data/cache/scamsites.bin'), DAY = 864e5, B = readFileSync(path.join(ROOT, 'server/data/popular.bin')), M = B.length * 8;
const fnv = (s, h) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }, key = s => fnv(s, 2166136261) * 1048576 + (fnv(s, 84696351) & 0xfffff);
export function popular(d) { const a = fnv(d, 2166136261), c = (fnv(d, 84696351) | 1) >>> 0; for (let k = 0; k < 7; k++) { const i = (a + k * c) % 4294967296 % M; if (!(B[i >> 3] >> (i & 7) & 1)) return false; } return true; }
let list = null, busy = null, failed = 0;
const BASE = 'https://raw.githubusercontent.com/mitchellkrogza/Phishing.Database/master/', SRC = ['phishing-domains-ACTIVE/phishing-domains-ACTIVE1.txt', 'phishing-domains-ACTIVE/phishing-domains-ACTIVE2.txt', 'phishing-links-ACTIVE/phishing-links-ACTIVE1.txt'];
const hostOf = u => u.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').split(/[/?#:]/)[0];
async function refresh() {
  const t = await Promise.allSettled(SRC.map(s => get(BASE + s, { type: 'text', timeout: 120000 }))), set = new Set(); for (const x of t) if (x.status === 'fulfilled') for (const l of x.value.split('\n')) { const h = hostOf(l); if (h.includes('.')) set.add(key(h)); } if (set.size < 1000) throw new Error('scam site list did not download');
  const a = Float64Array.from(set).sort(); mkdirSync(path.dirname(F), { recursive: true }); writeFileSync(F, Buffer.from(a.buffer)); list = { a, t: Date.now() };
}
export async function ensure(wait = 9000) { // the list is kept on this computer and renewed once a day
  if (!list && existsSync(F)) { const b = readFileSync(F); list = { a: new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), t: statSync(F).mtimeMs }; }
  if ((!list || Date.now() - list.t > DAY) && !busy && Date.now() - failed > 6e5) busy = refresh().catch(e => { failed = Date.now(); console.warn('scam list', e.message); }).finally(() => { busy = null; });
  if (!list && busy) await Promise.race([busy, new Promise(r => setTimeout(r, wait).unref())]); return list;
}
const has = v => { let a = 0, b = list.a.length; while (a < b) { const m = (a + b) >> 1; list.a[m] < v ? a = m + 1 : b = m; } return list.a[a] === v; };
export const listed = h => { if (!list) return null; const p = h.split('.'); for (let i = 0; i < p.length - 1; i++) if (has(key(p.slice(i).join('.'))) && !(i > 0 && popular(p.slice(i).join('.')))) return true; return false; };
const ageOf = d => cached('age:' + d, DAY, async () => { const j = await get(`https://rdap.org/domain/${d}`, { headers: { Accept: 'application/rdap+json' }, timeout: 9000 }), e = (j.events || []).find(x => x.eventAction === 'registration'); return e ? Math.floor((Date.now() - Date.parse(e.eventDate)) / DAY) : null; }).catch(() => null);
async function guard(q) {
  const hs = [...new Set((q.get('h') || '').toLowerCase().split(','))].filter(h => /^[a-z0-9.-]{4,253}$/.test(h) && h.includes('.')).slice(0, 8), ds = (q.get('d') || '').toLowerCase().split(','); if (!hs.length) throw new HttpError(400, 'no site names');
  await ensure(); const out = {}; await Promise.all(hs.map(async (h, i) => { const d = /^[a-z0-9.-]{4,253}$/.test(ds[i] || '') ? ds[i] : h; out[h] = { listed: listed(h), popular: popular(d), days: popular(d) ? null : await ageOf(d) }; }));
  return { data: { sites: out, list: list ? { size: list.a.length, t: list.t } : null } };
}
export const guardRoutes = { '/api/s/guard': guard };
