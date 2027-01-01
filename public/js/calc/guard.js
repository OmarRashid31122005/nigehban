// Scam check for messages and links. Everything here runs on the device: the text of a message is never sent anywhere.
// Two small linear models (hashed words, word pairs and letter groups, 8-bit weights) plus readable red flags.
// Training, tests and limits: docs/ALGORITHMS.md, section "Scam check". Rebuild: research/guard/
const W = '[\\p{L}\\p{N}_]', UB = `(?:(?<=${W})(?!${W})|(?<!${W})(?=${W}))`;
const re = s => new RegExp(s.replace(/\\b/g, UB).replace(/\\d/g, '\\p{Nd}'), 'u');
export function hash(s, n) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % n; }

const TLD = 'com|net|org|info|xyz|top|online|site|shop|club|live|app|dev|link|click|co|io|me|ly|gl|in|pk|uk|us|ru|cn|tk|ml|ga|cf|gq|vip|cc|biz|store|gd|pw|icu|buzz|cyou|support|help|page|web|cloud|gov|edu';
const URLS = `(?:https?:\\/\\/|www\\.)\\S+|(?<!${W})[a-z0-9][a-z0-9-]*(?:\\.[a-z0-9-]+)*\\.(?:${TLD})(?!${W})(?:\\/\\S*)?`;
const N1 = /\S+@\S+\.\S+/gu, N2 = new RegExp(URLS, 'giu'), N3 = /\+?\p{Nd}[\p{Nd}\s().-]{7,}\p{Nd}/gu;
const N4 = new RegExp(`(?:rs\\.?|pkr|usd|eur|gbp|inr|aed|sar|[$£€₹])\\s*\\p{Nd}[\\p{Nd},.]*|\\p{Nd}[\\p{Nd},.]*\\s*(?:rs|pkr|rupees|rupay|rupy|dollars?|euros?|pounds?|lakh|crore|lac)(?!${W})`, 'gu');
export function norm(t) { // one shape for every message, so that numbers, links and phone numbers look alike
  return t.toLowerCase().replaceAll('’', "'").replace(/<\s*url\s*>/g, ' urltok ').replace(/<\s*phone_number\s*>/g, ' phonetok ').replace(/<\s*(date_time|named_entity|email[^>]*|location|person|[a-z_]+)\s*>/g, ' ')
    .replace(N1, ' mailtok ').replace(N2, ' urltok ').replace(N3, ' phonetok ').replace(N4, ' moneytok ').replace(/\p{Nd}+/gu, m => ` num${Math.min(6, m.length)} `)
    .replace(/[^\p{L}\p{N}_'\u0600-\u06ff]+/gu, ' ').replace(/\s+/g, ' ').trim();
}
export function links(t) { return [...new Set((t.match(N2) || []).map(u => u.replace(/[)\]}>.,;:!?'"،۔]+$/u, '')))].filter(u => /\./.test(u)); }
export function features(n, dim) {
  const w = n.split(' ').slice(0, 70), f = new Set();
  w.forEach((a, i) => { f.add(hash('w' + a, dim)); if (i) f.add(hash('b' + w[i - 1] + ' ' + a, dim)); if ([...a].length > 3 && !a.endsWith('tok')) { const q = '^' + a + '$'; for (let j = 0; j + 4 <= q.length; j++) f.add(hash('c' + q.slice(j, j + 4), dim)); } });
  return f;
}

export function host(u) { return u.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').split(/[/?#]/)[0].split('@').at(-1).split(':')[0].replace(/^\.+|\.+$/g, ''); }
let G = null;
export function registered(h) { // the part of the name that someone had to buy
  const p = h.split('.'), t = n => p.slice(-n).join('.');
  for (const n of [4, 3, 2]) if (G.free.has(t(n)) && p.length > n) return t(n + 1);
  const i = p.indexOf('blogspot'); if (i > -1) return p.slice(Math.max(0, i - 1)).join('.');
  return t(G.multi.has(t(2)) ? 3 : 2);
}
const isFree = H => [...G.free].some(f => H.endsWith('.' + f)) || H.includes('blogspot.');
export function linkFeatures(raw) {
  const u = raw.trim().toLowerCase().replace(/^[a-z]+:\/\//, ''), H0 = host(u), H = H0.startsWith('www.') ? H0.slice(4) : H0, R = registered(H), path = u.startsWith(H0) ? u.slice(H0.length) : '', n = G.link.n, f = new Set(), lab = H.split('.'), sub = H !== R ? H.slice(0, H.length - R.length).replace(/^\.+|\.+$/g, '') : '', core = R.split('.')[0];
  const grams = (k, q) => { for (const m of [3, 4]) for (let j = 0; j + m <= q.length; j++) f.add(hash(k + q.slice(j, j + m), n)); };
  grams('c', '^' + core + '$'); if (sub) grams('s', '^' + sub.slice(-40) + '$');
  for (const t of H.split(/[.\-_\d]+/)) if (t.length > 2) f.add(hash('w' + t, n));
  f.add(hash('t' + lab.at(-1), n)); f.add(hash('t2' + lab.slice(-2).join('.'), n));
  const F = [], add = (k, v) => { if (v) F.push(k); }, hy = H.split('-').length - 1, d = (core.match(/\d/g) || []).length, v = (core.match(/[aeiou]/g) || []).length, b = G.link.brands.filter(x => x.length > 3 && H.includes(x)), own = b.some(x => x === core), w = G.link.words.filter(x => H.includes(x)), wp = [...G.link.words, ...G.link.brands].some(x => x.length > 3 && path.includes(x));
  add('ip', /^[\d.]+$/.test(H)); add('puny', H.includes('xn--')); add('subs', sub && sub.split('.').length >= 2); add('sub1', sub); add('long', H.length > 30); add('long2', H.length > 50); add('hy1', hy >= 1); add('hy2', hy >= 2); add('hy4', hy >= 4); add('dig', d >= 2); add('digs', d >= 5); add('free', isFree(H));
  add('novow', core.length > 6 && v / core.length < 0.2); add('short', core.length <= 4); add('brand', b.length && !own); add('word', w.length); add('word2', w.length >= 2); add('brandword', b.length && w.length && !own); add('pword', wp); add('at', path.includes('@')); add('deep', path.split('/').length - 1 >= 5); add('php', /\.(php|html?)\b/.test(path)); add('hexq', /[0-9a-f]{20,}/.test(path)); add('haspath', path.length > 1);
  return { f, F, H, R, brands: own ? [] : b };
}
export function load(buf) {
  const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n;
  G = { ...h, free: new Set(h.link.free), multi: new Set(h.link.multi), wt: new Int8Array(buf, o, h.scam.n), wl: new Int8Array(buf, o + h.scam.n, h.link.n), pat: Object.entries(h.scam.patterns).map(([k, p]) => [k, re(p)]) };
  return G;
}
export const ready = () => !!G;
const linear = (f, w, s) => { let a = 0; for (const i of f) a += w[i]; return a * s / Math.sqrt(f.size || 1); };
export function flags(n, raw = n) { const r = raw.toLowerCase(); return G.pat.filter(([k, p]) => p.test(n) || k === 'aid' && p.test(r)).map(([k]) => k); }
export function scoreText(raw, already = false) { const n = already ? raw : norm(raw), F = flags(n, raw); return { score: linear(features(n, G.scam.n), G.wt, G.scam.scale) + F.reduce((a, k) => a + G.scam.flags[k], 0) + G.scam.bias, flags: F, words: n.split(' ').length }; }
export function scoreLink(u) { const x = linkFeatures(u); return { score: linear(x.f, G.wl, G.link.scale) + x.F.reduce((a, k) => a + G.link.keys[k], 0) + G.link.bias, flags: x.F, host: x.H, domain: x.R, brands: x.brands }; }

// Official sites of names that scammers like to borrow. Only addresses that belong to the company or office itself.
export const OFFICIAL = {
  hbl: ['hbl.com'], ubl: ['ubldigital.com', 'ubl.com.pk'], mcb: ['mcb.com.pk'], meezan: ['meezanbank.com'], alfalah: ['bankalfalah.com'], 'allied bank': ['abl.com'], faysal: ['faysalbank.com'], easypaisa: ['easypaisa.com.pk'], jazzcash: ['jazzcash.com.pk'], sadapay: ['sadapay.pk'], nayapay: ['nayapay.com'],
  nadra: ['nadra.gov.pk'], bisp: ['bisp.gov.pk'], benazir: ['bisp.gov.pk'], ehsaas: ['bisp.gov.pk', 'pass.gov.pk'], fbr: ['fbr.gov.pk'], pta: ['pta.gov.pk'], daraz: ['daraz.pk'], tcs: ['tcsexpress.com', 'tcs.com.pk'], 'pakistan post': ['pakpost.gov.pk'],
  paypal: ['paypal.com', 'paypal.me'], amazon: ['amazon.com', 'amazon.co.uk', 'amazon.in', 'amazon.ae', 'amazon.de', 'a.co'], apple: ['apple.com', 'icloud.com'], icloud: ['icloud.com', 'apple.com'], microsoft: ['microsoft.com', 'live.com', 'office.com', 'microsoftonline.com', 'outlook.com'], netflix: ['netflix.com'], facebook: ['facebook.com', 'fb.com', 'meta.com', 'fb.me'], instagram: ['instagram.com'], whatsapp: ['whatsapp.com', 'wa.me'], google: ['google.com', 'goo.gl', 'g.co', 'gmail.com', 'youtube.com'], telegram: ['telegram.org', 't.me'],
  dhl: ['dhl.com', 'dhl.de'], fedex: ['fedex.com'], usps: ['usps.com'], 'royal mail': ['royalmail.com'], hmrc: ['gov.uk'], irs: ['irs.gov'], chase: ['chase.com'], 'wells fargo': ['wellsfargo.com'], 'bank of america': ['bankofamerica.com', 'bofa.com'], hsbc: ['hsbc.com', 'hsbc.co.uk'], barclays: ['barclays.co.uk', 'barclays.com'], sbi: ['sbi.co.in', 'onlinesbi.sbi', 'sbi.bank.in'], hdfc: ['hdfcbank.com', 'hdfc.bank.in'], icici: ['icicibank.com', 'icici.bank.in'], paytm: ['paytm.com', 'paytm.in'], binance: ['binance.com'], coinbase: ['coinbase.com'], metamask: ['metamask.io'],
};
const OWN = new Set(Object.values(OFFICIAL).flat()), SHORT = new Set('bit.ly tinyurl.com t.co goo.gl is.gd cutt.ly rb.gy ow.ly buff.ly shorturl.at rebrand.ly t.ly tiny.cc s.id bl.ink lnkd.in qrco.de surl.li tny.im v.gd urlz.fr'.split(' '));
export const official = d => OWN.has(d) || /\.(gov|gop|mil)(\.[a-z]{2})?$|^gov\.uk$/.test(d);

// Puts the message, its links and what is known about them together. known: { host: { listed, days, popular } } from the server, optional.
export function analyse(raw, known = {}) {
  const t = scoreText(raw), L = links(raw).map(u => { const s = scoreLink(u), k = known[s.host] || {}, free = G.free.has(s.host) || isFree(s.host), own = !free && official(s.domain); return { url: u, ...s, ...k, own, free, popular: k.popular && !free, short: SHORT.has(s.domain) }; });
  const low = raw.toLowerCase(), named = Object.keys(OFFICIAL).filter(b => new RegExp(`(?<!${W})${b}(?!${W})`, 'u').test(low));
  const why = []; let s = t.score;
  for (const l of L) {
    const claims = named.filter(b => !OFFICIAL[b].includes(l.domain));
    if (l.listed) { why.push(['listed', l.host]); s = Math.max(s, 6); }
    else if (l.own) { why.push(['own', l.domain]); s -= 2.2; }
    else {
      const odd = l.score > G.link.t1, fake = l.brands.length > 0 || claims.length > 0 && !l.popular && !l.short;
      if (fake) { why.push(['fake', l.host, l.brands[0] || claims[0]]); s += l.brands.length ? 2.2 : 0.8; }
      if (odd && !l.popular) { why.push(['odd', l.host]); s += 1.6; }
      if (l.days != null && l.days < 90) { why.push(['new', l.host, l.days]); s += l.days < 30 ? 2 : 1; }
      if (l.short) why.push(['short', l.host]); if (l.free) { why.push(['free', l.host]); s += 0.6; }
      if (l.popular && !l.short) { why.push(['popular', l.host]); s -= 0.8; }
    }
  }
  for (const f of ['secret', 'fee', 'prize', 'easy', 'threat', 'person', 'aid']) if (t.flags.includes(f) && !(f === 'secret' && t.flags.includes('warns') && s < 2.5)) why.push([f]);
  if (t.flags.includes('warns') && s < 2.5) why.push(['warns']);
  const only = L.length && t.words <= 3 * L.length + 1; // just a link, no text around it
  if (only) { const l = L[0]; s = l.listed ? 6 : l.own ? -3 : l.score + (l.brands.length ? 1.5 : 0) + (l.days != null && l.days < 30 ? 2.5 : l.days != null && l.days < 90 ? 1.2 : 0) - (l.popular ? 3 : 0); }
  const level = s >= 2.5 ? 3 : s >= 0 ? 2 : s >= -1.5 || t.words < 4 && !L.length ? 1 : 0;
  return { level, score: s, text: t, links: L, why, only, short: t.words < 4 && !L.length };
}
export const WHY = { // reason -> English, Roman Urdu, Urdu
  listed: ['The site {1} is on a list of active scam sites.', 'Site {1} dhokay wali sites ki list mein hai.', 'سائٹ {1} دھوکے والی سائٹس کی فہرست میں ہے۔'],
  own: ['The link goes to an official site ({1}).', 'Link asli site ({1}) ka hai.', 'لنک اصلی سائٹ ({1}) کا ہے۔'],
  fake: ['It uses the name “{2}”, but the link goes to {1}, which is not their site.', 'Naam “{2}” ka hai, magar link {1} ka hai jo unki site nahi.', 'نام “{2}” کا ہے مگر لنک {1} کا ہے جو ان کی سائٹ نہیں۔'],
  odd: ['The address {1} is built like known scam sites.', 'Address {1} dhokay wali sites jaisa hai.', 'پتہ {1} دھوکے والی سائٹس جیسا ہے۔'],
  new: ['The site {1} is only {2} days old.', 'Site {1} sirf {2} din purani hai.', 'سائٹ {1} صرف {2} دن پرانی ہے۔'],
  free: ['Anyone can make a page on {1} for free. Real banks and offices do not use it.', '{1} par koi bhi muft page bana sakta hai. Asli bank ya daftar ise istemal nahi karte.', '{1} پر کوئی بھی مفت صفحہ بنا سکتا ہے۔ اصلی بینک یا دفتر اسے استعمال نہیں کرتے۔'],
  short: ['{1} is a short link that hides where it really goes.', '{1} chhota link hai, asal pata chhupata hai.', '{1} مختصر لنک ہے، اصل پتہ چھپاتا ہے۔'],
  popular: ['{1} is a well-known site.', '{1} mashhoor site hai.', '{1} معروف سائٹ ہے۔'],
  secret: ['It asks for a PIN, code, password, card or CNIC number. No real bank or office needs these from you.', 'PIN, code, password, card ya CNIC number maang raha hai. Asli bank ya daftar kabhi nahi maangta.', 'پن، کوڈ، پاس ورڈ، کارڈ یا شناختی کارڈ نمبر مانگ رہا ہے۔ اصلی بینک یا دفتر کبھی نہیں مانگتا۔'],
  fee: ['It asks you to pay first (fee, duty or registration).', 'Pehle paise maang raha hai (fee, duty ya registration).', 'پہلے پیسے مانگ رہا ہے (فیس، ڈیوٹی یا رجسٹریشن)۔'],
  prize: ['It promises a prize, a gift or something free.', 'Inaam, gift ya muft cheez ka wada kar raha hai.', 'انعام، تحفے یا مفت چیز کا وعدہ کر رہا ہے۔'],
  easy: ['It promises easy money, a job, a loan or an investment.', 'Asaan paise, naukri, qarz ya investment ka wada kar raha hai.', 'آسان پیسے، نوکری، قرض یا سرمایہ کاری کا وعدہ کر رہا ہے۔'],
  threat: ['It rushes or threatens you: blocked, last chance, today only.', 'Jaldi karwa raha hai ya dara raha hai: band ho jayega, aakhri mauqa.', 'جلدی کروا رہا ہے یا ڈرا رہا ہے: بند ہو جائے گا، آخری موقع۔'],
  person: ['It sounds like a relative or friend who needs money. Call them on the number you already have.', 'Rishtedar ya dost ban kar paise maang raha hai. Unke purane number par khud call karein.', 'رشتہ دار یا دوست بن کر پیسے مانگ رہا ہے۔ ان کے پرانے نمبر پر خود کال کریں۔'],
  aid: ['It uses the name of a government programme or office.', 'Sarkari idaray ya scheme ka naam le raha hai.', 'سرکاری ادارے یا اسکیم کا نام لے رہا ہے۔'],
  warns: ['It tells you not to share codes, as real companies do.', 'Code share na karne ka keh raha hai, asli companiyan yahi karti hain.', 'کوڈ شیئر نہ کرنے کا کہہ رہا ہے، اصلی کمپنیاں یہی کرتی ہیں۔'],
};
export const LEVELS = [
  ['No warning sign found', 'Koi warning nishani nahi mili', 'کوئی خطرے کی نشانی نہیں ملی'], ['Nothing clear either way', 'Saaf nishani nahi mili', 'واضح نشانی نہیں ملی'],
  ['Be careful: check before you act', 'Ehtiyat: pehle tasdeeq karein', 'احتیاط: پہلے تصدیق کریں'], ['Very likely a scam', 'Ye dhoka lagta hai', 'یہ دھوکا لگتا ہے'],
];
export const say = (w, i = 0) => WHY[w[0]][i].replace('{1}', w[1] ?? '').replace('{2}', w[2] ?? '');
