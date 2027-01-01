// Optional language-model link. The browser owns the tools and runs them; this route only forwards one turn to the
// provider, so the API key never reaches the browser. Any OpenAI-compatible service works, including Ollama on this computer.
import { env, HttpError } from './lib.js';

const PRESETS = [
  ['GEMINI_API_KEY', 'Google Gemini', 'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-3.8-flash'],
  ['GROQ_API_KEY', 'Groq', 'https://api.groq.com/openai/v1', 'openai/gpt-oss-120b'],
];
export function provider() {
  if (env('AI_BASE_URL')) return { name: new URL(env('AI_BASE_URL')).hostname === 'localhost' ? 'Local model' : new URL(env('AI_BASE_URL')).hostname, base: env('AI_BASE_URL').replace(/\/+$/, ''), key: env('AI_API_KEY'), model: env('AI_MODEL') };
  for (const [k, name, base, model] of PRESETS) if (env(k)) return { name, base, key: env(k), model: env('AI_MODEL') || model };
  return null;
}
export const aiInfo = () => { const p = provider(); return p ? { name: p.name, model: p.model } : null; };

const day = { d: '', n: 0 };
export async function chat(body) {
  const p = provider(); if (!p) throw new HttpError(503, 'no AI key set');
  const { messages, tools } = body || {};
  if (!Array.isArray(messages) || !messages.length || messages.length > 60 || !messages.every(m => ['system', 'user', 'assistant', 'tool'].includes(m?.role))) throw new HttpError(400, 'bad messages');
  const today = new Date().toISOString().slice(0, 10); if (day.d !== today) { day.d = today; day.n = 0; }
  if (++day.n > Number(env('AI_DAILY_LIMIT', '500'))) throw new HttpError(429, 'daily AI limit reached (AI_DAILY_LIMIT)');
  const r = await fetch(p.base + '/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(p.key ? { Authorization: 'Bearer ' + p.key } : {}) },
    body: JSON.stringify({ model: p.model, messages, ...(Array.isArray(tools) && tools.length ? { tools: tools.slice(0, 120), tool_choice: 'auto' } : {}), temperature: 0.2 }), signal: AbortSignal.timeout(60000),
  }).catch(e => { throw new HttpError(502, `${p.name} did not answer (${e.name})`); });
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    const m = String((Array.isArray(j) ? j[0] : j)?.error?.message || '').slice(0, 200);
    throw new HttpError(r.status === 429 ? 429 : 502, r.status === 401 || r.status === 403 ? `${p.name} rejected the key` : r.status === 404 ? `${p.name} has no model called ${p.model}: set AI_MODEL` : r.status === 429 ? `${p.name} free limit reached, try again shortly` : `${p.name}: ${m || 'HTTP ' + r.status}`);
  }
  const msg = j?.choices?.[0]?.message; if (!msg) throw new HttpError(502, `${p.name} sent an empty reply`);
  return { message: msg, provider: p.name, model: p.model }; // the message goes back unchanged: Gemini needs its own extra fields echoed on the next turn
}
