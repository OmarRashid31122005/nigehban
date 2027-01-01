import { readFileSync } from 'node:fs';
const root = process.argv[2] || '../..';
const I = await import(root + '/public/js/intent.js'); let parse = I.parse; if (I.understand) { const { loadModel } = await import(root + '/public/js/nlu.js'); const b = readFileSync(root + '/public/data/nlu.bin'), m = loadModel(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); parse = t => I.understand(t, m); } const { placesIn } = await import(root + '/server/geo.js');
const L = readFileSync(process.argv[4] || '../../tests/sentences-1.txt', 'utf8').trim().split('\n').map(l => l.split('|'));
let ok = 0, pn = 0, pk = 0, wrongAct = 0, unk = 0; const bad = [];
for (const [t, i, p] of L) { const r = parse(t); if (r.intent === i) ok++; else { bad.push(`${t} | want ${i} got ${r.intent}`); if (r.intent === 'unknown') unk++; else wrongAct++; } if (p) { pn++; if (placesIn(t)[0]?.name === p || placesIn(t).some(x => x.name === p)) pk++; else bad.push(`   PLACE ${t} | want ${p} got ${placesIn(t).map(x => x.name)}`); } }
console.log(`held-out: intent ${ok}/${L.length} = ${(100 * ok / L.length).toFixed(1)}%  (gave up ${unk}, wrong action ${wrongAct})  places ${pk}/${pn} = ${(100 * pk / pn).toFixed(1)}%`);
if (process.argv[3]) console.log(bad.join('\n'));
const M = { weather_query: ['weather', 'air'], news_query: ['news', 'brief'], qa_currency: ['markets'], qa_stock: ['markets'], general_greet: ['hello', 'thanks'] }, skip = new Set(['transport_query', 'transport_traffic', 'datetime_query', 'datetime_convert', 'recommendation_locations', 'recommendation_events', 'qa_factoid', 'qa_definition', 'general_quirky', 'social_query']);
for (const lang of ['en-US', 'ur-PK']) {
  const R = readFileSync(`../data/gh/massive-x/1.1/data/${lang}.jsonl`, 'utf8').trim().split('\n').map(JSON.parse).filter(r => r.partition === 'test'), S = {};
  for (const r of R) { if (skip.has(r.intent)) continue; const k = M[r.intent] ? r.intent : 'other requests'; const g = parse(r.utt).intent, o = S[k] ||= { n: 0, ok: 0 }; o.n++; if (M[r.intent] ? M[r.intent].includes(g) : g === 'unknown' || g === 'help') o.ok++; }
  console.log(lang, Object.entries(S).map(([k, v]) => `${k} ${v.ok}/${v.n}=${(100 * v.ok / v.n).toFixed(0)}%`).join('  '));
}
