// The free weather service answers 429 when its minute, hour or day is used up. Long records are fetched once and kept.
import test from 'node:test'; import assert from 'node:assert/strict'; import { rmSync } from 'node:fs'; import path from 'node:path'; process.env.OM_WAIT_MS = '30'; process.env.ENGINE = 'off';
const { get, ROOT } = await import('../server/lib.js'), real = globalThis.fetch; let calls = []; const answer = f => { calls = []; globalThis.fetch = async u => { calls.push(String(u)); return f(calls.length, new URL(u)); }; }, busy = why => new Response(JSON.stringify({ error: true, reason: why }), { status: 429 });
test('waits for the next minute, but not for the next day', async () => {
  answer(n => n === 1 ? busy('Minutely API request limit exceeded. Please try again in one minute.') : new Response('{"a":1}')); assert.deepEqual(await get('https://archive-api.open-meteo.com/x'), { a: 1 }); assert.equal(calls.length, 2);
  answer(() => busy('Daily API request limit exceeded. Please try again tomorrow.')); await assert.rejects(get('https://archive-api.open-meteo.com/x'), /429.*\(day\)/); assert.equal(calls.length, 1);
  answer(() => busy('')); await assert.rejects(get('https://example.org/x'), /429/); assert.equal(calls.length, 1);
});
test('35 years of weather are joined without a gap and asked for only once', async () => {
  const D = 864e5; answer((n, u) => { const a = Date.parse(u.searchParams.get('start_date')), k = Math.round((Date.parse(u.searchParams.get('end_date')) - a) / D) + 1, time = Array.from({ length: k }, (_, i) => new Date(a + i * D).toISOString().slice(0, 10)); return new Response(JSON.stringify({ elevation: 5, daily: { time, ...Object.fromEntries(u.searchParams.get('daily').split(',').map(v => [v, time.map((_, i) => i % 7)])) } })); });
  const { history } = await import('../server/solve/weather.js'), clean = () => { for (const f of ['climb', 'climr']) for (const y of [-2, -1, 0, 1]) rmSync(path.join(ROOT, `server/data/cache/${f}--88_8-1_1-${new Date().getFullYear() + y}.json`), { force: true }); }; const h = await history(-88.8, 1.1); assert.equal(h.first, '1991-01-01'); assert.equal(h.n, h.rain.length); assert.ok(Date.now() - (Date.parse(h.first) + (h.n - 1) * D) < 20 * D); assert.ok(calls.length <= 2); const c = calls.length; await history(-88.8, 1.1); assert.equal(calls.length, c); clean(); globalThis.fetch = real;
});
