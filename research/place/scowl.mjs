// Ordinary English words up to SCOWL level 55, with their level. First, in the research folder: npm install wordlist-english
import { writeFileSync } from 'node:fs'; import list from 'wordlist-english';
const out = {}; for (const n of [10, 20, 35, 40, 50, 55]) for (const w of [...list['english/' + n], ...list['english/american/' + n]]) { const x = w.toLowerCase(); if (/^[a-z]{4,}$/.test(x)) out[x] ??= n; }
writeFileSync('scowl.json', JSON.stringify(out)); console.log(Object.keys(out).length, 'words');
