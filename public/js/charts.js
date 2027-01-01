// Small dependency-free SVG charts for the Lab.
import { esc } from './core.js';
const W = 300, H = 190, M = { l: 40, r: 10, t: 10, b: 32 };
const frame = (x0, x1, y0, y1, xt, yt, xl, yl, body, fx = v => v, fy = v => v) => {
  const X = v => M.l + (v - x0) / (x1 - x0) * (W - M.l - M.r), Y = v => H - M.b - (v - y0) / (y1 - y0) * (H - M.t - M.b);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(yl)} against ${esc(xl)}">${yt.map(v => `<line x1="${M.l}" x2="${W - M.r}" y1="${Y(v)}" y2="${Y(v)}" class="g"/><text x="${M.l - 5}" y="${Y(v) + 3}" text-anchor="end">${fy(v)}</text>`).join('')}${xt.map(v => `<text x="${X(v)}" y="${H - M.b + 13}" text-anchor="middle">${fx(v)}</text>`).join('')}<text x="${(W + M.l) / 2}" y="${H - 4}" text-anchor="middle" class="l">${esc(xl)}</text><text transform="translate(10 ${(H - M.b) / 2 + 5}) rotate(-90)" text-anchor="middle" class="l">${esc(yl)}</text>${body(X, Y)}</svg>`;
};
const PT = [0, .25, .5, .75, 1], pf = v => Math.round(v * 100) + '%';
export const reliability = bins => frame(0, 1, 0, 1, PT, PT, 'Forecast chance', 'How often it happened', (X, Y) =>
  `<line x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(1)}" class="d"/><polyline class="s" points="${bins.map(b => `${X(b.forecast)},${Y(b.observed)}`).join(' ')}"/>${bins.map(b => `<circle cx="${X(b.forecast)}" cy="${Y(b.observed)}" r="${Math.min(9, 2.5 + Math.sqrt(b.n) / 6)}" class="p"><title>${b.n} forecasts: said ${pf(b.forecast)}, happened ${pf(b.observed)}</title></circle>`).join('')}`, pf, pf) + '<div class="note">On the dashed line, forecasts match reality. Bigger dots hold more forecasts.</div>';
export function fmdChart(d) { // magnitude-frequency and the monthly history
  const m = d.mags, lo = Math.floor(Math.min(...m)), hi = Math.ceil(Math.max(...m)), pts = [];
  for (let x = lo; x <= hi; x += 0.1) { const n = m.filter(v => v >= x - 0.05).length; if (n) pts.push([x, Math.log10(n)]); }
  const top = Math.ceil(pts[0][1]), xt = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i), yt = Array.from({ length: top + 1 }, (_, i) => i), b = d.b;
  const f = frame(lo, hi, 0, Math.max(1, top), xt, yt, 'Magnitude', 'Earthquakes this size or larger', (X, Y) => `${pts.map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="1.9" class="p"/>`).join('')}<line x1="${X(b.mc)}" y1="${Y(b.a - b.b * b.mc)}" x2="${X(Math.min(hi, b.a / b.b))}" y2="${Y(Math.max(0, b.a - b.b * Math.min(hi, b.a / b.b)))}" class="s"/>`, v => v, v => (10 ** v).toLocaleString('en'));
  const z = d.bins.slice(0, 60).reverse(), mx = Math.max(...z, 1);
  return f + `<div class="note">b-value ${b.b.toFixed(2)} ± ${b.se.toFixed(2)}, complete above M${b.mc}, ${b.n} earthquakes used.</div><div class="spark" title="Earthquakes per 30 days, last 5 years">${z.map((v, i) => `<i class="${i === z.length - 1 ? 'on' : ''}" style="height:${Math.max(3, v / mx * 100)}%" title="${v}"></i>`).join('')}</div><div class="note">Earthquakes per 30 days, last five years. The highlighted bar is the last 30 days: ${d.recent}, usually ${d.mean.toFixed(1)}. Chance of a month this active or more: ${d.p < 0.001 ? '<0.1' : (d.p * 100).toFixed(1)}% (negative binomial).</div>`;
}
