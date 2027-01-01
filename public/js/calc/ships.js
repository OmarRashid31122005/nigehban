// What is this ship doing? A small boosted-tree model for fishing, and plain rules for meetings, waiting and drifting.
// Trained on 274 ships labelled by hand (Global Fishing Watch, CC BY 4.0) plus Danish cargo ships and tankers. docs/ALGORITHMS.md
const R = Math.PI / 180, E = 6371;
export function features(tr) { // tr: [[seconds, lat, lon, knots, course]], about one point every 5 minutes, oldest first. Uses the last 3 hours
  const n = tr.length - 1, t = tr[n][0], ml = tr.reduce((a, p) => a + p[1], 0) / tr.length * R, X = tr.map(p => p[2] * R * Math.cos(ml) * E), Y = tr.map(p => p[1] * R * E), F = Array(15).fill(NaN), first = s => { let a = 0; while (tr[a][0] < t - s) a++; return a; };
  [first(3600), first(10800)].forEach((a, k) => { let s = 0, q = 0, c = 0, d = 0, path = 0, turn = 0, slow = 0, stop = 0; const m = n - a + 1; for (let i = a; i <= n; i++) { const v = tr[i][3]; s += v; q += v * v; c += Math.cos(tr[i][4] * R); d += Math.sin(tr[i][4] * R); if (v > 0.7 && v < 6) slow++; if (v <= 0.7) stop++; if (i > a) { path += Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]); const u = (((tr[i][4] - tr[i - 1][4] + 180) % 360) + 360) % 360 - 180; turn += Math.abs(u); } }
    const mean = s / m; F[k] = mean; F[2 + k] = Math.sqrt(Math.max(0, q / m - mean * mean)); F[4 + k] = Math.hypot(c, d) / m; F[6 + k] = path > 0.3 ? Math.hypot(X[n] - X[a], Y[n] - Y[a]) / Math.max(path, 0.3) : 1; F[8 + k] = turn / Math.max(1, m - 1); F[10 + k] = slow / m; F[12 + k] = stop / m; });
  F[14] = tr[n][3]; const a1 = first(3600), a3 = first(10800); return { F, n1: n - a1 + 1, hours: (t - tr[a3][0]) / 3600 };
}
export function predict(M, x) { let s = M.base; for (const T of M.trees) { let i = 0; for (;;) { const n = T[i]; if (n.length === 1) { s += n[0]; break; } const v = x[n[0]]; i = Number.isNaN(v) || v == null ? (n[4] ? n[2] : n[3]) : v <= n[1] ? n[2] : n[3]; } } return 1 / (1 + Math.exp(-s)); }
export function behaviour(M, tr, type, nearPort) { // tr as above. type: AIS ship type
  if (tr.length < 4) return { kind: 'new', text: 'too little track yet' }; const f = features(tr), sp = tr.slice(-6).map(p => p[3]), calm = f.F[1] < 1, moved = f.F[1];
  const p = f.n1 >= 5 && f.hours >= 0.75 ? predict(M, f.F) : null, work = [31, 32, 33, 34, 35, 50, 51, 52, 53, 54, 55, 58].includes(type), pass = type >= 60 && type < 70, yacht = type === 36 || type === 37;
  if (sp.every(v => v < 0.5)) return { kind: nearPort ? 'port' : 'stopped', p, text: nearPort ? 'lying in or near port' : 'stopped or at anchor' };
  if (p != null && p >= (type === 30 ? 0.5 : 0.8) && !work && !pass && !yacht && !nearPort && !(type >= 70 && type < 90)) return { kind: 'fishing', p, text: `moves like a ship that is fishing (${Math.round(p * 100)}%)` };
  if (f.hours >= 2.5 && calm && !nearPort) return { kind: 'drifting', p, text: 'drifting or waiting for hours' };
  return { kind: 'sailing', p, text: moved < 6 ? 'moving slowly' : 'under way' };
}
export function meetings(list, { metres = 500, hours = 2, knots = 2 } = {}) { // two ships side by side for hours (Miller et al. 2018). list: [{ id, tr, ... }]
  const out = [], S = list.filter(s => { const l = s.tr.at(-1); return l && l[3] < knots && s.tr.length > 4; }); for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { const a = S[i].tr, b = S[j].tr, A = a.at(-1), B = b.at(-1); if (Math.abs(A[1] - B[1]) > 0.02 || Math.abs(A[2] - B[2]) > 0.05) continue; let k = a.length - 1, m = b.length - 1, start = null, d0 = null; while (k >= 0 && m >= 0) { const p = a[k], q = b[m]; if (Math.abs(p[0] - q[0]) > 600) { if (p[0] > q[0]) k--; else m--; continue; } const d = Math.hypot((p[1] - q[1]) * 111200, (p[2] - q[2]) * 111200 * Math.cos(p[1] * R)); if (d > metres || p[3] > knots || q[3] > knots) break; d0 ??= d; start = Math.min(p[0], q[0]); k--; m--; } if (start != null && Math.min(A[0], B[0]) - start >= hours * 3600) out.push({ a: S[i], b: S[j], m: Math.round(d0), hours: +((Math.min(A[0], B[0]) - start) / 3600).toFixed(1) }); } return out;
}
