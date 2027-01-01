import { readFileSync, writeFileSync } from 'node:fs'; import { features } from './feats.mjs'; import { CITIES } from '../../server/geo.js';
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, pick = a => a[Math.floor(rnd() * a.length)];
const PK = 'Karachi Lahore Islamabad Quetta Peshawar Multan Faisalabad Rawalpindi Hyderabad Sukkur Gwadar Gilgit Skardu Murree Swat Sialkot Gujranwala Chitral Hunza Muzaffarabad Pakistan'.split(' ');
const WORLD = CITIES.slice(0, 900).filter(c => /^[A-Za-z ]{4,16}$/.test(c[0])).map(c => c[0]).concat('Japan Turkey Iran India China Indonesia Greece Italy Chile Mexico Nepal Afghanistan Syria Ukraine Russia California Alaska London Dubai Tokyo Istanbul Delhi'.split(' '));
const URP = 'کراچی لاہور اسلام_آباد کوئٹہ پشاور ملتان فیصل_آباد راولپنڈی گوادر گلگت سوات حیدرآباد پاکستان ایران ترکی جاپان دہلی دبئی لندن استنبول کابل بلوچستان سندھ پنجاب کشمیر'.split(' ').map(s => s.replace('_', ' '));
function expand(s) { // [optional|a|b] and (a|b), innermost first
  for (let k = 0; k < 60; k++) { const m = s.match(/[([]([^()[\]]*)[)\]]/); if (!m) break; const o = m[1].split('|'); if (m[0][0] === '[' ) o.push(''); s = s.slice(0, m.index) + pick(o) + s.slice(m.index + m[0].length); }
  return s.replace(/\{pu\}/g, () => pick(URP)).replace(/\{p\}/g, () => rnd() < .5 ? pick(PK) : pick(WORLD)).replace(/\{d\}/g, () => (rnd() < .5 ? 5 + Math.floor(rnd() * 5) : (5 + rnd() * 4).toFixed(1))).replace(/\s+/g, ' ').trim();
}
const VOW = { a: ['aa', 'e', ''], e: ['i', 'a', ''], i: ['e', 'ee', ''], o: ['u', ''], u: ['o', 'oo'] };
function typo(s) { return s.split(' ').map(w => { if (w.length < 4 || rnd() > .28 || /[^a-z]/i.test(w)) return w; const i = 1 + Math.floor(rnd() * (w.length - 1)), c = w[i].toLowerCase(), r = rnd(); return VOW[c] && r < .55 ? w.slice(0, i) + pick(VOW[c]) + w.slice(i + 1) : r < .7 ? w.slice(0, i) + w.slice(i + 1) : r < .85 && i < w.length - 1 ? w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2) : w.slice(0, i) + w[i] + w.slice(i); }).join(' '); }
const rows = []; const add = (y, t, src) => rows.push({ y, t, src });
const N = +(process.argv[2] || 60);
for (const l of readFileSync('seeds.txt', 'utf8').trim().split('\n')) { const k = l.indexOf(':'), y = l.slice(0, k), g = l.slice(k + 1).trim(), S = new Set(); for (let i = 0; i < N * 3 && S.size < N; i++) S.add(expand(g)); for (const t of S) { add(y, t, 'seed'); if (rnd() < .5) add(y, typo(t), 'typo'); } }
for (const l of readFileSync('../../tests/intent.test.mjs', 'utf8').match(/CASES = `([^`]*)`/)[1].trim().split('\n')) { const [t, y] = l.split('|'); add(y, t, 'case'); add(y, typo(t), 'case'); }
let NB = 0; for (const l of readFileSync('natural.txt', 'utf8').trim().split('\n')) { const k = l.indexOf('|'), y = l.slice(0, k); for (const g of l.slice(k + 1).split(';')) { NB++; for (let i = 0; i < 14; i++) { const t = expand(g.trim()); add(y, i % 3 ? typo(t) : t, 'nat' + (i ? '' : 'first') + NB); } } }
const M = { weather_query: 'weather', news_query: 'news', qa_currency: 'markets', qa_stock: 'markets', general_greet: 'hello' }, skip = new Set(['transport_query', 'transport_traffic', 'datetime_query', 'datetime_convert', 'recommendation_locations', 'recommendation_events', 'qa_factoid', 'qa_definition', 'general_quirky', 'social_query']);
for (const [lang, src] of [['en-US', 'men'], ['ur-PK', 'mur']]) for (const r of readFileSync(`../data/gh/massive-x/1.1/data/${lang}.jsonl`, 'utf8').trim().split('\n').map(JSON.parse)) if (!skip.has(r.intent)) add(M[r.intent] || 'unknown', r.utt, src + (r.partition === 'test' ? '-test' : ''));
const C = JSON.parse(readFileSync('../data/gh/oos-eval/data/data_full.json', 'utf8')), CM = { weather: 'weather', exchange_rate: 'markets', greeting: 'hello', thank_you: 'thanks', what_can_i_ask_you: 'help', travel_alert: 'place', flight_status: 'find' }, cskip = new Set(['distance', 'directions', 'traffic', 'time', 'timezone', 'share_location', 'current_location', 'what_is_your_name', 'who_made_you', 'are_you_a_bot', 'repeat', 'travel_suggestion', 'vaccines', 'yes', 'no', 'maybe', 'goodbye', 'cancel', 'reset_settings', 'change_volume', 'how_old_are_you', 'who_do_you_work_for', 'where_are_you_from', 'what_are_your_hobbies']);
for (const part of ['train', 'val', 'test', 'oos_test', 'oos_train', 'oos_val']) for (const [t, i] of C[part]) if (!cskip.has(i)) add(CM[i] || 'unknown', t, 'clinc' + (part.includes('test') ? '-test' : ''));
const RC = readFileSync('../data/gh/Roman-Urdu-Dataset/Dataset/Roman Urdu DataSet.csv', 'utf8').split('\n').map(l => l.replace(/,(Positive|Negative|Neutral|Neative).*$/i, '').replace(/^"|"$/g, '')).filter(l => l.length > 12 && l.length < 90 && !/zalzal|mausam|mosam|khabar|weather|dollar|safe|halat/i.test(l));
RC.forEach((t, i) => { if (i % 4 === 0) add('unknown', t, i % 8 === 0 ? 'rcom' : 'rcom-test'); });
const H = readFileSync('heldout.txt', 'utf8').trim().split('\n').map(l => l.split('|')); for (const [t, y] of H) add(y, t, 'held');
for (const [f, n] of [['heldout2.txt', 'held2-test'], ['held3.txt', 'held3-test'], ['held4.txt', 'held4-test'], ['held5.txt', 'held5-test'], ['held6.txt', 'held6-test']]) for (const l of readFileSync(f, 'utf8').trim().split('\n')) { const [t, y] = l.split('|'); add(y, t, n); }
// FINAL=1: the model that ships also learns the tool test sentences, after they were used for the measurements in the docs
if (process.env.FINAL) for (const f of ['held3', 'held4', 'held5', 'held6', 'held7']) for (const l of readFileSync(f + '.txt', 'utf8').trim().split('\n')) { const [t, y] = l.split('|'); for (let i = 0; i < 6; i++) add(y, i ? typo(t) : t, 'seed'); }
const cnt = {}; rows.forEach(r => { const k = r.src.replace(/^nat.*/, 'natural'); cnt[k] = (cnt[k] || 0) + 1; }); console.log(rows.length, cnt);
const sets = { full: 'WPKBCG' };
for (const [n, u] of Object.entries(sets)) writeFileSync(`d_${n}.txt`, rows.map(r => `${r.src}\t${r.y}\t${features(r.t, u).join(' ')}`).join('\n'));
writeFileSync('texts.json', JSON.stringify(rows.map(r => r.t)));
process.exit(0);
