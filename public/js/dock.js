// The assistant bar: type or talk, in English, Roman Urdu or Urdu.
import { $, esc, state, store, toast } from './core.js';
import { ask, forget, EXAMPLES } from './brain.js';
import { language } from './intent.js';
const box = $('#dockLog'), inp = $('#dockQ'); let busy = false, hist = store.get('asks', []), hi = -1;
const open = v => { $('#dock').classList.toggle('open', v); $('#dockX').hidden = !v; };
function add(cls, html, text = '') { const d = document.createElement('div'); d.className = 'msg ' + cls; if (text && language(text) === 'ur') d.dir = 'rtl', d.classList.add('ur'); d.innerHTML = html; box.append(d); while (box.children.length > 40) box.firstChild.remove(); box.scrollTop = box.scrollHeight; return d; }
export async function send(q, voice) {
  q = q.trim(); if (!q || busy) return; busy = true; open(true); inp.value = ''; hist = [q, ...hist.filter(x => x !== q)].slice(0, 30); store.set('asks', hist); hi = -1; $('#dockTips').hidden = true;
  add('me', esc(q), q); const w = add('bot wait', '<i></i><i></i><i></i>');
  let r; try { r = await ask(q, s => { w.innerHTML = `<span>${esc(s)}…</span>`; }); } catch (e) { r = { text: e.message || 'Something went wrong.', err: true }; }
  w.remove(); const m = add('bot' + (r.err ? ' err' : ''), `<p>${esc(r.text)}</p>`, r.text); if (r.html) { const c = document.createElement('div'); c.className = 'card'; c.dir = 'ltr'; c.innerHTML = r.html; m.append(c); } if (r.warn) add('sys', esc(r.warn));
  m.scrollIntoView({ block: 'start' }); if (voice || store.get('speak', false)) speak(r.text); busy = false;
}
export function speak(t) {
  if (!('speechSynthesis' in window)) return; speechSynthesis.cancel(); const l = language(t), u = new SpeechSynthesisUtterance(t.replace(/[°%]/g, m => m === '°' ? ' degrees' : ' percent')), v = speechSynthesis.getVoices(), want = l === 'ur' ? ['ur', 'hi'] : l === 'ru' ? ['ur', 'hi', 'en-IN', 'en'] : ['en-GB', 'en'];
  for (const w of want) { const h = v.find(x => x.lang.replace('_', '-').startsWith(w) && !(l === 'ur' && w === 'hi')); if (h) { u.voice = h; u.lang = h.lang; break; } }
  if (l === 'ur' && !u.voice) { if (!store.get('noUrVoice')) { store.set('noUrVoice', true); toast('This computer has no Urdu voice, so Urdu replies are shown as text only.', 'warn'); } return; } speechSynthesis.speak(u);
}
const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let rec = null;
export function listen() {
  if (rec) return rec.stop(); if (!SR) return toast('Voice input needs Chrome or Edge.', 'warn'); rec = new SR(); rec.lang = store.get('voiceLang', 'en-US'); rec.interimResults = true; const b = $('#dockMic'); b.classList.add('on'); inp.placeholder = rec.lang === 'ur-PK' ? 'بولیں…' : 'Listening…'; let fin = '';
  rec.onresult = e => { const t = [...e.results].map(r => r[0].transcript).join(''); inp.value = t; if (e.results[e.results.length - 1].isFinal) fin = t; };
  rec.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') toast(e.error === 'not-allowed' ? 'Microphone is blocked: allow it in the address bar.' : 'Voice input failed: ' + esc(e.error), 'warn'); };
  rec.onend = () => { rec = null; b.classList.remove('on'); inp.placeholder = PH; if (fin) send(fin, true); }; rec.start();
}
const PH = inp.placeholder;
export function init() {
  $('#dockF').onsubmit = e => { e.preventDefault(); send(inp.value); }; $('#dockMic').onclick = listen; $('#dockX').onclick = () => open(false);
  const lb = $('#dockLang'), sl = () => { const u = store.get('voiceLang', 'en-US') === 'ur-PK'; lb.textContent = u ? 'اردو' : 'EN'; lb.title = `Voice language: ${u ? 'Urdu' : 'English'}. Click to change.`; }; lb.onclick = () => { store.set('voiceLang', store.get('voiceLang', 'en-US') === 'ur-PK' ? 'en-US' : 'ur-PK'); sl(); }; sl();
  inp.onfocus = () => { if (!box.children.length) { open(true); $('#dockTips').hidden = false; } };
  inp.onkeydown = e => { if (e.key === 'ArrowUp' && hist.length) { e.preventDefault(); hi = Math.min(hist.length - 1, hi + 1); inp.value = hist[hi]; } else if (e.key === 'ArrowDown' && hi > -1) { e.preventDefault(); hi--; inp.value = hi < 0 ? '' : hist[hi]; } else if (e.key === 'Escape') { open(false); inp.blur(); } };
  $('#dockTips').innerHTML = `<p>Ask in English, Roman Urdu or اردو</p><div class="chips">${EXAMPLES.map(e => `<button class="chip" data-ask="${esc(e)}">${esc(e)}</button>`).join('')}</div>`;
  $('#dockNew').onclick = () => { forget(); box.innerHTML = ''; $('#dockTips').hidden = false; inp.focus(); };
  const sp = $('#speakAll'); sp.checked = store.get('speak', false); sp.onchange = () => { store.set('speak', sp.checked); if (!sp.checked) speechSynthesis?.cancel(); };
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#dock') && box.children.length === 0) open(false); });
}
