// Passive reconnaissance tools: DNS, RDAP (modern WHOIS), TLS certificate, HTTP security headers, IP geolocation.
// Only public hosts are allowed (private / loopback / link-local addresses are refused) so a deployed copy cannot be used to probe internal networks.
import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';
import { get, cached, HttpError } from './lib.js';

const HOST_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/i;

function cleanTarget(raw) {
  let s = String(raw || '').trim().toLowerCase();
  s = s.replace(/^[a-z]+:\/\//, '').split('/')[0].split('?')[0];
  if (s.startsWith('[') && s.includes(']')) s = s.slice(1, s.indexOf(']'));
  else if ((s.match(/:/g) || []).length === 1) s = s.split(':')[0];
  if (net.isIP(s)) return { host: s, ip: true };
  if (!HOST_RE.test(s)) throw new HttpError(400, 'enter a valid domain or IP');
  return { host: s, ip: false };
}

export function isPrivate(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const x = ip.toLowerCase();
  if (x.startsWith('::ffff:')) return isPrivate(x.slice(7));
  return x === '::' || x === '::1' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe8') || x.startsWith('fe9') || x.startsWith('fea') || x.startsWith('feb') || x.startsWith('ff');
}

async function publicAddress(t) {
  const addrs = t.ip ? [t.host] : (await dns.lookup(t.host, { all: true })).map(a => a.address);
  if (!addrs.length) throw new HttpError(404, 'host does not resolve');
  if (addrs.some(isPrivate)) throw new HttpError(403, 'private or reserved addresses are not allowed');
  return addrs[0];
}

async function dnsLookup(q) {
  const t = cleanTarget(q.get('q'));
  if (t.ip) {
    const names = await dns.reverse(t.host).catch(() => []);
    return { data: { target: t.host, PTR: names } };
  }
  const kinds = ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'SOA', 'CAA'];
  const res = await Promise.all(kinds.map(k => dns.resolve(t.host, k).then(v => [k, v]).catch(() => [k, null])));
  const out = { target: t.host };
  for (const [k, v] of res) if (v && (!Array.isArray(v) || v.length)) out[k] = k === 'TXT' ? v.map(x => x.join('')) : v;
  if (Object.keys(out).length === 1) throw new HttpError(404, 'no DNS records found');
  return { data: out };
}

async function rdap(q) {
  const t = cleanTarget(q.get('q'));
  const url = t.ip ? `https://rdap.org/ip/${t.host}` : `https://rdap.org/domain/${t.host.split('.').slice(-2).join('.')}`;
  const j = await cached(`rdap:${url}`, 6 * 3600000, () => get(url, { headers: { Accept: 'application/rdap+json' }, timeout: 15000 }));
  const ev = Object.fromEntries((j.events || []).map(e => [e.eventAction, e.eventDate]));
  const ent = (j.entities || []).map(e => ({ roles: e.roles, name: e.vcardArray?.[1]?.find(x => x[0] === 'fn')?.[3] || e.handle }));
  return {
    data: {
      target: t.host, handle: j.handle, name: j.ldhName || j.name, type: j.type, country: j.country,
      range: j.startAddress ? `${j.startAddress} - ${j.endAddress}` : null, status: j.status,
      registered: ev.registration, expires: ev.expiration, updated: ev['last changed'],
      nameservers: (j.nameservers || []).map(n => n.ldhName), entities: ent,
    },
  };
}

async function sslInfo(q) {
  const t = cleanTarget(q.get('q'));
  const ip = await publicAddress(t);
  const cert = await new Promise((resolve, reject) => {
    const s = tls.connect({ host: ip, port: 443, servername: t.ip ? undefined : t.host, rejectUnauthorized: false, timeout: 8000 }, () => {
      const c = s.getPeerCertificate(true);
      const info = {
        target: t.host, ip, protocol: s.getProtocol(), cipher: s.getCipher()?.name, trusted: s.authorized, trustError: s.authorizationError || null,
        subject: c.subject?.CN, issuer: c.issuer?.O || c.issuer?.CN, validFrom: c.valid_from, validTo: c.valid_to,
        daysLeft: c.valid_to ? Math.round((new Date(c.valid_to) - Date.now()) / 86400000) : null,
        san: (c.subjectaltname || '').split(', ').map(x => x.replace(/^DNS:/, '')).filter(Boolean).slice(0, 40),
        fingerprint256: c.fingerprint256, keyBits: c.bits, serial: c.serialNumber,
      };
      s.end();
      resolve(info);
    });
    s.on('timeout', () => { s.destroy(); reject(new HttpError(504, 'TLS connection timed out')); });
    s.on('error', e => reject(new HttpError(502, 'TLS error: ' + e.code)));
  });
  return { data: cert };
}

const SEC_HEADERS = ['strict-transport-security', 'content-security-policy', 'x-frame-options', 'x-content-type-options', 'referrer-policy', 'permissions-policy', 'cross-origin-opener-policy'];
async function headers(q) {
  const t = cleanTarget(q.get('q'));
  await publicAddress(t);
  const r = await fetch(`https://${t.host}/`, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'NIGEHBAN-recon/1.0' } })
    .catch(e => { throw new HttpError(502, 'could not reach https://' + t.host); });
  r.body?.cancel?.();
  const h = Object.fromEntries(r.headers);
  const present = SEC_HEADERS.filter(k => h[k]);
  const score = Math.round((present.length / SEC_HEADERS.length) * 100);
  return { data: { target: t.host, status: r.status, location: h.location || null, server: h.server || null, poweredBy: h['x-powered-by'] || null, security: Object.fromEntries(SEC_HEADERS.map(k => [k, h[k] || null])), score } };
}

async function ipGeo(q) {
  const t = cleanTarget(q.get('q'));
  const ip = await publicAddress(t);
  const j = await cached(`ipgeo:${ip}`, 24 * 3600000, () => get(`http://ip-api.com/json/${ip}?fields=status,message,country,regionName,city,lat,lon,isp,org,as,timezone,query`));
  if (j.status !== 'success') throw new HttpError(404, j.message || 'lookup failed');
  return { data: { target: t.host, ip, ...j } };
}

export const reconRoutes = {
  '/api/recon/dns': dnsLookup,
  '/api/recon/whois': rdap,
  '/api/recon/ssl': sslInfo,
  '/api/recon/headers': headers,
  '/api/recon/ip': ipGeo,
};
