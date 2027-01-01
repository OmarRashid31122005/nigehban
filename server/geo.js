// Offline reference data: cities (GeoNames, CC BY 4.0), ports + airports + borders (Natural Earth, public domain),
// reactors (GeoNuclearData, ODbL) and large power plants (WRI Global Power Plant Database, CC BY 4.0).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, num, HttpError } from './lib.js';
import { km, bearing, compass, inPolygon } from '../public/js/science.js';
import { romanUrdu } from '../public/js/langid.js';

const load = f => JSON.parse(readFileSync(path.join(ROOT, 'server/data', f), 'utf8'));
export const CITIES = load('cities.json');      // [name, cc, lat, lon, population], largest first
export const INFRA = load('infra.json');
export const COUNTRIES = load('countries.json').map(c => {
  let s = 90, n = -90, w = 180, e = -180;
  for (const p of c.p) for (const [x, y] of p[0]) { s = Math.min(s, y); n = Math.max(n, y); w = Math.min(w, x); e = Math.max(e, x); }
  return { ...c, box: [s, n, w, e] };
});
export const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’'`.-]/g, ' ').replace(/\s+/g, ' ').trim();
const NAME = new Map(COUNTRIES.map(c => [c.c, c.n]));
export const countryName = cc => NAME.get(cc) || cc;
// GeoNames lists many districts (Uskudar, Brent, Iztapalapa) beside the city that already includes them.
// Adding both would count people twice, so a place inside a five times larger city of the same country is
// marked c[5] = 0 and left out of population sums. The city's reach assumes 10,000 people per km2.
{ const done = new Set();
  for (const a of CITIES) { if (a[4] < 300000) break; if (done.has(a)) continue;
    const r = Math.sqrt(a[4] / 10000 / Math.PI), box = r / 111;
    for (const b of CITIES) if (b[1] === a[1] && b[4] < a[4] / 5 && !done.has(b) && Math.abs(b[2] - a[2]) < box && km(a[2], a[3], b[2], b[3]) < r) { b[5] = 0; done.add(b); } } }
export const headcount = c => c[5] === 0 ? 0 : c[4];
const FOLDED = CITIES.map(c => fold(c[0]));

export function whereis(lat, lon) {
  for (const c of COUNTRIES) { const [s, n, w, e] = c.box; if (lat >= s && lat <= n && lon >= w && lon <= e && inPolygon(lat, lon, c.p)) return c; }
  return null;
}
const SORTED = new WeakMap(); // each list is sorted once by latitude, so a search touches only a narrow band of it
export function within(list, lat, lon, r, la, lo) {
  let s = SORTED.get(list); if (!s) { const o = list.slice().sort((a, b) => a[la] - b[la]); SORTED.set(list, s = { o, k: Float64Array.from(o, x => x[la]) }); }
  const dLat = r / 111, hi = lat + dLat, out = []; let a = 0, b = s.k.length; const from = lat - dLat; while (a < b) { const m = (a + b) >> 1; s.k[m] < from ? a = m + 1 : b = m; }
  const cos = Math.cos(Math.min(89, Math.abs(lat) + dLat) * Math.PI / 180), dLon = cos > 0.02 ? r / (111 * cos) : 360;
  for (let i = a; i < s.k.length && s.k[i] <= hi; i++) { const x = s.o[i]; let g = Math.abs(x[lo] - lon); if (g > 180) g = 360 - g; if (g > dLon) continue; const d = km(lat, lon, x[la], x[lo]); if (d <= r) out.push([d, x]); }
  return out.sort((p, q) => p[0] - q[0]);
}
export const citiesWithin = (lat, lon, r) => within(CITIES, lat, lon, r, 2, 3);
export function describe(lat, lon) { // "42 km NE of Quetta, Pakistan"
  let near = []; for (const r of [60, 250, 900, 3000]) { near = citiesWithin(lat, lon, r); if (near.length) break; }
  if (!near.length) return `${lat.toFixed(1)}, ${lon.toFixed(1)}`;
  const [d, c] = near.sort((a, b) => a[0] / Math.log10(a[1][4]) - b[0] / Math.log10(b[1][4]))[0];
  return d < 8 ? `${c[0]}, ${countryName(c[1])}` : `${Math.round(d)} km ${compass(bearing(c[2], c[3], lat, lon))} of ${c[0]}, ${countryName(c[1])}`;
}
export function gazetteer(q, limit = 6) {
  const s = fold(q); if (s.length < 2) return [];
  const out = []; if (EXTRAS.has(s)) out.push({ ...EXTRAS.get(s) });
  const [head, tail] = s.includes(',') ? s.split(',').map(x => x.trim()) : [s, ''];
  for (const c of COUNTRIES) { const n = fold(c.n); if (n === head || c.c.toLowerCase() === head && head.length === 2 || (head.length > 3 && n.startsWith(head))) { const [a, b, w, e] = c.box; const big = CITIES.find(x => x[1] === c.c); out.push({ name: c.n, type: 'country', cc: c.c, lat: c.c === 'US' ? 39 : c.c === 'RU' ? 60 : (a + b) / 2, lon: c.c === 'US' ? -98 : c.c === 'RU' ? 95 : (w + e) / 2, pop: c.pop, main: big?.[0], score: n === head ? 3 : 1.2 }); } }
  for (let i = 0; i < CITIES.length; i++) {
    const n = FOLDED[i], c = CITIES[i];
    const m = n === head ? 2 : n.startsWith(head + ' ') ? 1.3 : n.startsWith(head) ? 1 : 0;
    if (!m || tail && !fold(countryName(c[1])).startsWith(tail)) continue;
    out.push({ name: c[0], type: 'city', cc: c[1], country: countryName(c[1]), lat: c[2], lon: c[3], pop: c[4], score: m + Math.log10(c[4]) / 10 });
  }
  if (!tail && AREA.has(s) && !EXTRAS.has(s)) { const a = AREA.get(s); out.push({ ...a, score: a.cc === 'US' ? 2.9 : 2.4 }); } if (!out.length && s.length > 4) for (const [k, a] of AREA) if (k.startsWith(s) && out.length < 6) out.push({ ...a, score: 1.1 });
  if (!out.length && UR.has(ukey(q).replace(/ /g, ''))) out.push({ ...urduPlace(UR.get(ukey(q).replace(/ /g, ''))), score: 3 });
  if (!out.length) { const f = nearest(head); if (f) out.push({ ...f, score: 1.95, corrected: true }); }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}
// Places people ask about that the city list lacks or files under another name: [name, country, lat, lon, zoom, other spellings]
const EXTRA = [['Hunza', 'Pakistan', 36.32, 74.65, 9, 'hunza valley|karimabad|ہنزہ'], ['Chitral', 'Pakistan', 35.85, 71.79, 9, 'چترال'], ['Skardu', 'Pakistan', 35.3, 75.63, 9, 'baltistan|اسکردو|سکردو'], ['Gilgit', 'Pakistan', 35.92, 74.31, 9, 'گلگت'], ['Naran', 'Pakistan', 34.91, 73.65, 10, 'kaghan|naran kaghan|ناران'], ['Ziarat', 'Pakistan', 30.38, 67.73, 10, 'زیارت'], ['Nathia Gali', 'Pakistan', 34.07, 73.38, 11, 'nathiagali|نتھیا گلی'], ['Kalam', 'Pakistan', 35.49, 72.58, 10, 'swat kalam|کالام'], ['Tharparkar', 'Pakistan', 24.74, 69.8, 8, 'thar|mithi|تھرپارکر|تھر'], ['K2', 'Pakistan', 35.88, 76.51, 9, 'کے ٹو'],
  ['Gulshan-e-Iqbal', 'Pakistan', 24.92, 67.09, 13, 'gulshan iqbal|gulshan e iqbal|گلشن اقبال'], ['Clifton, Karachi', 'Pakistan', 24.81, 67.03, 13, 'clifton karachi'],
  ['Balochistan', 'Pakistan', 28.5, 65.5, 6, 'baluchistan|balochistaan|بلوچستان'], ['Sindh', 'Pakistan', 26.1, 68.6, 7, 'sind|سندھ'], ['Punjab', 'Pakistan', 31.0, 72.6, 7, 'panjab|پنجاب'], ['Khyber Pakhtunkhwa', 'Pakistan', 34.4, 72.0, 7, 'kpk|kp|خیبر پختونخوا'], ['Kashmir', '', 34.2, 74.3, 7, 'azad kashmir|ajk|کشمیر'], ['Hindu Kush', '', 36.5, 70.9, 7, 'hindukush|ہندوکش'], ['Himalaya', '', 29.0, 84.0, 5, 'himalayas|ہمالیہ'],
  ['Arabian Sea', '', 18.0, 64.0, 5, 'بحیرہ عرب'], ['Red Sea', '', 20.0, 38.5, 5, 'بحیرہ احمر'], ['Persian Gulf', '', 26.8, 51.5, 6, 'arabian gulf|the gulf'], ['Strait of Hormuz', '', 26.5, 56.4, 7, 'hormuz|ہرمز'], ['Baltic Sea', '', 58.0, 20.0, 5, 'baltic'], ['Black Sea', '', 43.3, 34.5, 5, ''], ['Mediterranean Sea', '', 35.5, 18.0, 4, 'mediterranean'], ['South China Sea', '', 13.0, 114.0, 5, ''], ['Gaza', '', 31.45, 34.4, 9, 'gaza strip|غزہ'], ['Middle East', '', 29.0, 45.0, 4, 'mashriq e wusta|مشرق وسطی']];
const EXTRAS = new Map(); for (const [name, country, lat, lon, zoom, other] of EXTRA) for (const k of [name, ...other.split('|')]) if (k) EXTRAS.set(fold(k), { name, type: 'area', country, lat, lon, zoom, pop: 0, score: 3 });
// States, seas, islands, mountain ranges and Urdu names of 9,000 places (Natural Earth, public domain, plus a hand-made list for Pakistan)
const NAMES = JSON.parse(readFileSync(path.join(ROOT, 'server/data/names.json'), 'utf8')), AREAS = NAMES.areas.map(([name, cc, lat, lon, zoom]) => ({ name, type: 'area', cc: cc || undefined, country: cc ? countryName(cc) : '', lat, lon, zoom, pop: 0, score: 2.6 }));
const AREA = new Map(); NAMES.areas.forEach((a, i) => { for (const k of a[5] ? a[5].split(',') : [fold(a[0])]) if (!AREA.has(k) && !EXTRAS.has(k)) AREA.set(k, AREAS[i]); });
export const ukey = s => s.replace(/[\u200b-\u200f\u064b-\u065f\u0670]/g, '').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[ةۃهھ]/g, 'ہ').replace(/[أإٱآ]/g, 'ا').replace(/ئو|ؤ/g, 'و').replace(/ۓ/g, 'ے').replace(/ں/g, 'ن').replace(/ئ/g, 'ی').replace(/ء/g, '');
const UR = new Map(Object.entries(NAMES.ur)), UWORDS = new Set(NAMES.words.split(' ')), UNSURE = new Set(['صدر', 'جوہر', 'چلی', 'مالی', 'سول', 'لیون', 'مچہ', 'لیہ', 'قصور', 'چمن', 'تربت', 'گلشن', 'روم', 'ہوائی'].map(ukey));
const USTOP = new Set('میں اس کو دو نہ سے سو کل تک کی کا کے نے تو پر ہے ہیں ایک یہ وہ اور ہو نہیں کیا کر کریں کرو کرنا مجھے میرے میری میرا آپ ہم تم بات بند جنگ والا والے ہونے ہوا کون کب کہاں کیسے کیوں بھی ہی اب آج ابھی رات دن گا گی گے تھا تھی تھے ان جو جب لے لیے ساتھ بعد پہلے تین چار پانچ سب کچھ کوئی گانا گانے روشنی گئے گیا رہا رہی رہے شو نو نوے پلس صفر آن آف ٹیون آ جا دے لوگ پی اے ویو بی سی'.split(' ').map(ukey));
function urduPlace(v) { if (typeof v === 'string') return gazetteer(countryName(v), 1)[0]; if (v >= 1e6) return AREAS[v - 1e6]; if (v < 0) { const [name, cc, lat, lon, pop] = NAMES.cities[-v - 1]; return { name, type: 'city', cc, country: countryName(cc), lat, lon, pop }; } return city(CITIES[v]); }
// Finds a place name inside a sentence in English, Roman Urdu or Urdu, fully offline.
const ALIAS = { murree: 'Murree', karchi: 'Karachi', krachi: 'Karachi', faislabad: 'Faisalabad', peshawer: 'Peshawar', queeta: 'Quetta', sukhur: 'Sukkur', dehli: 'Delhi', gwadar: 'Gwadar', swat: 'Mingora', khi: 'Karachi', isb: 'Islamabad', lhr: 'Lahore', pindi: 'Rawalpindi', isl: 'Islamabad', nyc: 'New York City', 'new york': 'New York City', uk: 'United Kingdom', usa: 'United States', america: 'United States', amrica: 'United States', uae: 'United Arab Emirates', ksa: 'Saudi Arabia', makkah: 'Mecca', madina: 'Medina', turkey: 'Turkey', turki: 'Turkey', 'türkiye': 'Turkey', hindustan: 'India', bharat: 'India', cheen: 'China', chin: 'China', roos: 'Russia', iran: 'Iran', russia: 'Russian Federation', kiev: 'Kyiv', dilli: 'Delhi', bombay: 'Mumbai', canada: 'Canada', japan: 'Japan',
  'کراچی': 'Karachi', 'لاہور': 'Lahore', 'اسلام آباد': 'Islamabad', 'پشاور': 'Peshawar', 'کوئٹہ': 'Quetta', 'ملتان': 'Multan', 'فیصل آباد': 'Faisalabad', 'حیدرآباد': 'Hyderabad', 'راولپنڈی': 'Rawalpindi', 'سکھر': 'Sukkur', 'گوادر': 'Gwadar', 'سوات': 'Mingora', 'مظفرآباد': 'Muzaffarabad', 'پاکستان': 'Pakistan', 'بھارت': 'India', 'انڈیا': 'India', 'ایران': 'Iran', 'افغانستان': 'Afghanistan', 'چین': 'China', 'ترکی': 'Turkey', 'جاپان': 'Japan', 'دبئی': 'Dubai', 'مکہ': 'Mecca', 'مدینہ': 'Medina', 'ریاض': 'Riyadh', 'لندن': 'London', 'نیویارک': 'New York City', 'ٹوکیو': 'Tokyo', 'استنبول': 'Istanbul', 'دہلی': 'Delhi', 'کابل': 'Kabul', 'تہران': 'Tehran', 'امریکہ': 'United States', 'کینیڈا': 'Canada', 'جرمنی': 'Germany', 'انڈونیشیا': 'Indonesia', 'روس': 'Russian Federation', 'یوکرین': 'Ukraine' };
for (const k of Object.keys(ALIAS)) ALIAS[fold(k)] = ALIAS[k]; // same normalisation as the sentence (e.g. Urdu hamza letters)
const COMMON = new Set('the save same send set data made make mine ever tell time wind wave gate lead moving reading battle independence victoria is are was of in on at to me my mine for and or with near over under around any all now today last latest show open close turn what whats when where how why who does did can could will would should please give tell about from by map news alert alerts safe safety risk danger big strong nearby live radar rain fire fires flood storm ship ships sea air data mode dark night light street streets satellite satellites space station pass lab list place places add remove home office work school hai hain ka ki ke ko se mein par aur kya kia kahan kab dikhao batao karo mujhe mera meri sab aaj abhi kal dam bus nice most san santa gold sale mobile bat man van ball many march reading split along beer rule police university bari jan sun moon mission hit wa la el de sur ban un'.split(' '));
const EXACT = new Map();
CITIES.forEach((c, i) => { if (!EXACT.has(FOLDED[i])) EXACT.set(FOLDED[i], c); });
const EXACTPK = new Map(); CITIES.forEach((c, i) => { if (c[1] === 'PK' && c[4] >= 40000 && !EXACTPK.has(FOLDED[i])) EXACTPK.set(FOLDED[i], c); }); // "hyderabad me barish" in Roman Urdu means the one in Sindh
const CNAME = new Map(COUNTRIES.map(c => [fold(c.n), c]));
/* Misspelled places ("islmabad", "peshwar"): the nearest name by edit distance (letters added, dropped, changed or swapped).
   One slip for names up to 7 letters, two for longer. Only words that are not ordinary words in English or Roman Urdu are
   considered. In tests it found 98% of random slips in big-city names; a sound-based key found 58% (docs/ALGORITHMS.md). */
const WORDS = new Set(readFileSync(path.join(ROOT, 'server/data/words.txt'), 'utf8').split(' ')); export const TARGET = [];
for (const c of CITIES) if (c[4] >= 250000 || c[1] === 'PK') { const n = fold(c[0]); if (/^[a-z ]{4,}$/.test(n)) TARGET.push([n, { name: c[0], type: 'city', cc: c[1], country: countryName(c[1]), lat: c[2], lon: c[3], pop: c[4] }, Math.log10(c[4]) + (c[1] === 'PK' ? 1.2 : 0)]); }
for (const [n, c] of CNAME) if (c.pop > 1e6 && /^[a-z ]{4,}$/.test(n)) TARGET.push([n, null, Math.log10(c.pop)]);
for (const [n, e] of [...AREA].filter(([n]) => n.length >= 6)) if (/^[a-z ]+$/.test(n) && !EXACT.has(n)) TARGET.push([n, { ...e }, e.cc === 'US' || e.cc === 'IN' || e.cc === 'PK' ? 6 : 5]);
for (const [n, e] of EXTRAS) if (/^[a-z ]{4,}$/.test(n)) TARGET.push([n, e, 6]);
export function edits(a, b, max) {
  const n = a.length, m = b.length; if (Math.abs(n - m) > max) return 9; let p2 = null, p = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) { const r = [i]; let low = i; for (let j = 1; j <= m; j++) { let v = Math.min(p[j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0), p[j] + 1, r[j - 1] + 1); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1); r.push(v); if (v < low) low = v; } if (low > max) return 9; p2 = p; p = r; }
  return p[m];
}
/* Is this word a place here, or just a word? "Taza" is a city in Morocco and "fresh" in Urdu; "than", "orange" and "Nice" are
   cities too. Each candidate gets a score: size of the place, ordinary word or not, how the sentence points at it ("in X",
   "X mein", "X city"), spelling distance. The weights were chosen on real sentences and checked on others (docs/ALGORITHMS.md). */
export const PLACE = { cueE: 2, cueU: 2, word: 3.2, pk: 1.2, exact: 4.4, slip: 3, len: 0.35, close: 3.2 };
const BEFORE = new Set('in at near around from over towards toward visit reach reaching hits hit strikes strike city'.split(' ')), AFTER = new Set('city shehar sheher shahar shehr airport mein mai main me men may ka ki ke ko se tak par pe weather mausam mosam mausum temperature aqi news quake quakes earthquake zalzala zalzale'.split(' '));
const STRONG = new Set('safe mehfooz theek khairiyat halat haalat city shehar sheher shahar shehr airport weather mausam mosam mausum temperature aqi quake quakes earthquake zalzala zalzale'.split(' '));
function cue(w, i, n, ru) { // 0 none, 1 weak, 2 strong
  const p = w[i - 1], q = w[i + n]; if (STRONG.has(q) || p === 'city' && w[i - 2] !== 'the') return 2; if (!ru && BEFORE.has(p) || q === 'me' || q === 'mein') return 1; return ru && AFTER.has(q) ? 1 : 0;
}
const first = c => 'kqc'.includes(c) ? 'k' : 'aeiou'.includes(c) ? 'a' : 'jzg'.includes(c) ? 'j' : 'wv'.includes(c) ? 'v' : c; // a slip almost never changes the first sound
export function nearest(word, bonus = 0) {
  const w = fold(word); if (w.length < 4 || w.length > 24 || !/^[a-z ]+$/.test(w) || WORDS.has(w) || COMMON.has(w)) return null; const max = w.length >= 8 ? 2 : 1, f = first(w[0]); let best = null, bs = -99;
  for (const [n, c, weight] of TARGET) { if (first(n[0]) !== f && !(w[0] === n[1] && w[1] === n[0])) continue; const d = edits(w, n, max); if (d > max || !d) continue; const s = weight - PLACE.slip - 1.5 * (d - 1); if (s > bs) { bs = s; best = [n, c]; } }
  return best && bs + bonus + PLACE.len * Math.min(6, w.length - 6) >= PLACE.close ? best[1] ? { ...best[1] } : gazetteer(best[0], 1)[0] : null;
}
const UTARGET = [...UR].filter(([k]) => k.length >= 5).map(([k, v]) => [k, [v, typeof v === 'string' ? 8 : v >= 1e6 ? 5 : v < 0 ? 5 : Math.log10(CITIES[v][4]) + (CITIES[v][1] === 'PK' ? 1.2 : 0)]]).filter(([, v]) => v[1] >= 6);
function city(c) { return ({ name: c[0], type: 'city', cc: c[1], country: countryName(c[1]), lat: c[2], lon: c[3], pop: c[4] }); }
function urduPlaces(text) {
  const w = text.replace(/[؟?!۔.,،؛:;"'()]/g, ' ').split(/\s+/).filter(Boolean).map(ukey), out = [], big = (k, max) => { let b = null, bs = -9; for (const [n, v] of UTARGET) { const d = edits(k, n, max); if (d > max) continue; const s = v[1] - 3 * d; if (s > bs) { bs = s; b = v[0]; } } return b; };
  for (let i = 0; i < w.length;) { let n = Math.min(4, w.length - i), hit = null; for (; n >= 1; n--) { const k = w.slice(i, i + n).join(''), v = UR.get(k); if (v == null || k.length < 3 || n > 1 && w.slice(i, i + n).some(x => USTOP.has(x)) || n === 1 && UNSURE.has(k) && !['مین', 'شہر'].includes(w[i + 1]) || k === 'روم' && i && w[i + 1] !== 'شہر') continue; hit = urduPlace(v); break; } if (hit) { out.push({ ...hit, words: n }); i += n; } else i++; }
  if (!out.length) for (let i = 0; i < w.length; i++) for (const n of [2, 1]) { const k = w.slice(i, i + n).join(''); if (i + n > w.length || k.length < 5 || n > 1 && !/^(اباد|پور|کوٹ|خان|گڑہ|نگر|والا|شاہ|ٹاون)$/.test(w[i + 1]) || w.slice(i, i + n).some(x => USTOP.has(x)) || UWORDS.has(k)) continue; const v = big(k, k.length >= 8 ? 2 : 1); if (v != null) return [{ ...urduPlace(v), words: n, corrected: k }]; }
  return out;
}
export function placesIn(text) {
  if (/[\u0600-\u06ff]/.test(text)) { const u = urduPlaces(text); if (u.length) return u; }
  const w = fold(text.replace(/[?؟!,،۔:;"()]/g, ' ')).split(' ').filter(Boolean), out = [], ru = romanUrdu(text), few = w.length < 3 ? 1 : 0; // one or two words: probably just a place name
  for (let i = 0; i < w.length;) {
    let hit = null, n = Math.min(4, w.length - i);
    for (; n >= 1 && !hit; n--) {
      const g = w.slice(i, i + n).join(' '), al = ALIAS[g] && fold(ALIAS[g]), key = al || g; if (/^(times|post|yankees|knicks|jets)$/.test(w[i + n] || '')) continue; if (EXTRAS.has(g)) { const { score, ...e } = EXTRAS.get(g); hit = { ...e, words: n }; break; }
      let k = n === 1 ? cue(w, i, n, ru) : 0; if (k === 1 && COMMON.has(g)) k = 2; if (n === 1 && !al && (g.length < 4 || COMMON.has(g) && !(!ru && /^(in|near|visit|reach)$/.test(w[i - 1]) && (i + 1 === w.length || /^(today|tonight|now|tomorrow|this|right|city)$/.test(w[i + 1]))))) continue;
      const co = CNAME.get(key), ci = ru && EXACTPK.get(key) || EXACT.get(key), ar = !al && AREA.get(g);
      if (ar && (n > 1 || !WORDS.has(g) || k) && !(ci && !(ar.cc === 'US' && ci[1] !== 'US') && ci[4] > 3e5)) { const { score, ...e } = ar; hit = { ...e, words: n }; }
      else if (co) { const r = gazetteer(co.n, 1)[0]; hit = { ...r, words: n }; }
      else if (ci && (al || n > 1 || Math.log10(ci[4]) + (ci[1] === 'PK' ? PLACE.pk : 0) + (k === 2 ? 2.4 : k ? (ru ? PLACE.cueU : PLACE.cueE) : 0) - (WORDS.has(g) ? PLACE.word : 0) >= PLACE.exact)) hit = { ...city(ci), words: n };
      if (hit) break;
    }
    if (hit) { out.push(hit); i += hit.words; } else i++;
  }
  if (!out.length) { let b = null; w.forEach((x, i) => { if (b) return; const k = cue(w, i, 1, ru), f = nearest(x, (k === 2 ? 2.4 : k ? 1.5 : 0) + few); if (f) b = { ...f, words: 1, corrected: x }; }); if (b) out.push(b); } // only when nothing matched exactly
  return out;
}
export const latlon = q => [num(q.get('lat'), -90, 90, 'lat'), num(q.get('lon'), -180, 180, 'lon')];
export const geoRoutes = {
  '/api/gazetteer': q => { const s = (q.get('q') || '').slice(0, 80); if (s.length < 2) throw new HttpError(400, 'query too short'); return { data: gazetteer(s), maxAge: 3600 }; },
  '/api/places-in': q => ({ data: placesIn((q.get('text') || '').slice(0, 300)), maxAge: 3600 }),
  '/api/whereis': q => { const [la, lo] = latlon(q), c = whereis(la, lo); return { data: { country: c ? { code: c.c, name: c.n, pop: c.pop } : null, text: describe(la, lo) }, maxAge: 3600 }; },
  '/api/infra': q => {
    const k = q.get('kind'); if (!Object.hasOwn(INFRA, k)) throw new HttpError(400, 'unknown kind');
    return { data: INFRA[k], maxAge: 86400 };
  },
};
