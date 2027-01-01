// Farm: how much water a crop has used, when to irrigate, when to spray, frost, heat and disease weather, drought.
// Crop numbers: FAO Irrigation and Drainage Paper 56 (Allen et al. 1998), tables 11, 12, 19 and 22. Season lengths are typical and can be changed.
// name: [Kc start, Kc middle, Kc end, days in the 4 stages, root depth m, share of soil water it can use without stress, base temperature C, too cold C, too hot C]
export const CROPS = {
  Wheat: [0.4, 1.15, 0.3, [20, 35, 55, 30], 1.2, 0.55, 0, 0, 32], Rice: [1.05, 1.2, 0.75, [30, 30, 40, 25], 0.5, 0.2, 10, 12, 35], Maize: [0.35, 1.2, 0.5, [20, 35, 40, 30], 1.2, 0.55, 10, 2, 35], Cotton: [0.35, 1.18, 0.6, [30, 50, 55, 45], 1.3, 0.65, 15.5, 5, 38], Sugarcane: [0.4, 1.25, 0.75, [30, 50, 180, 60], 1.5, 0.65, 12, 2, 40],
  Potato: [0.5, 1.15, 0.75, [25, 30, 40, 25], 0.5, 0.35, 7, 0, 30], Tomato: [0.6, 1.15, 0.8, [30, 40, 45, 30], 0.9, 0.4, 10, 2, 34], Onion: [0.7, 1.05, 0.75, [15, 25, 70, 40], 0.45, 0.3, 7, -2, 35], Garlic: [0.7, 1, 0.7, [20, 40, 70, 30], 0.4, 0.3, 5, -4, 32], 'Chilli and pepper': [0.6, 1.05, 0.9, [30, 35, 40, 20], 0.7, 0.3, 10, 2, 34],
  Cabbage: [0.7, 1.05, 0.95, [30, 40, 40, 15], 0.6, 0.45, 5, -3, 30], Cauliflower: [0.7, 1.05, 0.95, [30, 45, 40, 15], 0.55, 0.45, 5, -2, 28], Carrot: [0.7, 1.05, 0.95, [25, 35, 45, 20], 0.7, 0.35, 5, -3, 30], Cucumber: [0.6, 1, 0.75, [20, 30, 40, 15], 0.9, 0.5, 12, 4, 35], Watermelon: [0.4, 1, 0.75, [20, 30, 30, 30], 1, 0.4, 13, 4, 38], Melon: [0.5, 1.05, 0.75, [25, 35, 40, 20], 1, 0.4, 13, 4, 38],
  Chickpea: [0.4, 1, 0.35, [20, 35, 55, 30], 0.8, 0.5, 5, -3, 34], Lentil: [0.4, 1.1, 0.3, [20, 30, 60, 40], 0.7, 0.5, 5, -3, 32], 'Mung bean': [0.4, 1.05, 0.5, [15, 25, 30, 15], 0.8, 0.45, 10, 4, 38], Groundnut: [0.4, 1.15, 0.6, [25, 35, 45, 25], 0.8, 0.5, 13, 4, 36], Soybean: [0.4, 1.15, 0.5, [20, 35, 60, 25], 1, 0.5, 10, 1, 36],
  Sunflower: [0.35, 1.1, 0.35, [25, 35, 45, 25], 1.2, 0.45, 7, -1, 36], 'Canola and mustard': [0.35, 1.1, 0.35, [25, 40, 50, 30], 1.2, 0.6, 5, -3, 30], Sesame: [0.35, 1.1, 0.25, [20, 30, 40, 20], 1.2, 0.6, 12, 5, 40], Sorghum: [0.3, 1.05, 0.55, [20, 35, 40, 30], 1.4, 0.55, 10, 2, 38], Millet: [0.3, 1, 0.3, [15, 25, 40, 25], 1.4, 0.55, 10, 4, 40], Barley: [0.3, 1.15, 0.25, [20, 30, 55, 30], 1.2, 0.55, 0, -2, 32],
  'Alfalfa (lucerne)': [0.95, 0.95, 0.95, null, 1.5, 0.55, 5, -4, 38], 'Citrus trees': [0.68, 0.68, 0.68, null, 1.3, 0.5, 13, -1, 40], 'Banana': [1.15, 1.15, 1.15, null, 0.7, 0.35, 14, 8, 38], 'Date palm': [0.95, 0.95, 0.95, null, 2, 0.5, 18, -4, 48], Grapes: [0.7, 0.7, 0.7, null, 1.4, 0.4, 10, -1, 38], 'Apple trees': [0.95, 0.95, 0.95, null, 1.5, 0.5, 5, -2, 35], 'Olive trees': [0.7, 0.7, 0.7, null, 1.4, 0.65, 10, -6, 40], 'Lawn': [0.85, 0.85, 0.85, null, 0.5, 0.45, 5, -5, 40],
};
export const SOILS = { Sand: 80, 'Sandy loam': 130, Loam: 155, 'Silt loam': 165, 'Clay loam': 160, Clay: 160 }; // mm of usable water per metre of soil
export const METHODS = { 'Flood or basin': 0.6, 'Furrow, levelled field': 0.7, Sprinkler: 0.75, Drip: 0.9 }; // share of the pumped water that reaches the roots
export function kc(crop, day, season) { // crop factor on a day after planting
  const c = CROPS[crop], L = c[3]; if (!L) return { kc: c[1], stage: 'growing', root: c[4] }; const k = (season || L.reduce((a, b) => a + b)) / L.reduce((a, b) => a + b), [a, b, d, e] = L.map(x => x * k), x = Math.max(0, day), root = c[4] * Math.min(1, 0.25 + 0.75 * x / (a + b));
  if (x <= a) return { kc: c[0], stage: 'young', root }; if (x <= a + b) return { kc: c[0] + (c[1] - c[0]) * (x - a) / b, stage: 'growing fast', root }; if (x <= a + b + d) return { kc: c[1], stage: 'full size, flowering and filling', root }; if (x <= a + b + d + e) return { kc: c[1] + (c[2] - c[1]) * (x - a - b - d) / e, stage: 'ripening', root }; return { kc: 0, stage: 'harvest time', root };
}
// days: [{ date, et0, rain }] in order. start: index of the last full watering (or planting). plant: index of planting day (may be negative)
export function waterBalance(days, { crop, soil, plant, start, season, water = {} }) {
  let dr = 0; const taw1 = SOILS[soil], out = [];
  for (let i = Math.max(0, start + 1); i < days.length; i++) {
    const d = days[i], k = kc(crop, i - plant, season), taw = taw1 * k.root, c = CROPS[crop], need = k.kc * d.et0, p = Math.min(0.8, Math.max(0.1, c[5] + 0.04 * (5 - need))), raw = p * taw, stress = dr > raw ? Math.max(0, (taw - dr) / (taw - raw)) : 1, use = need * stress, rain = d.rain < 0.2 * d.et0 ? 0 : d.rain - Math.max(0, d.rain - 75) * 0.5;
    const open = dr + use - rain - (water[i] || 0), lost = Math.max(0, -open); dr = Math.min(taw, Math.max(0, open)); out.push({ i, date: d.date, need: +need.toFixed(2), use: +use.toFixed(2), rain: d.rain, lost, dr: +dr.toFixed(1), raw: +raw.toFixed(1), taw: +taw.toFixed(1), kc: k.kc, stage: k.stage, stress: +stress.toFixed(2) });
  }
  return out;
}
export const pump = (mm, m2, eff, flow) => { const m3 = mm / 1000 * m2 / eff; return { m3, hours: flow ? m3 / flow : null }; };

export function wetBulb(t, rh) { // Stull 2011, sea level, within about 0.3 C (max 1 C)
  return t * Math.atan(0.151977 * Math.sqrt(rh + 8.313659)) + Math.atan(t + rh) - Math.atan(rh - 1.676331) + 0.00391838 * rh ** 1.5 * Math.atan(0.023101 * rh) - 4.686035;
}
export const dewPoint = (t, rh) => { const g = Math.log(Math.max(1, rh) / 100) + 17.625 * t / (243.04 + t); return 243.04 * g / (17.625 - g); };
// hours: [{ t, temp, rh, wind (km/h), gust, rain, pop, day }]. A spray hour needs wind enough to break the still air, but not drift
export function sprayHour(h, next) {
  const dt = h.temp - wetBulb(h.temp, h.rh), why = []; let bad = 0;
  if (h.wind > 20 || h.gust > 32) { bad = 2; why.push('too windy, spray drifts'); } else if (h.wind > 15) { bad = 1; why.push('wind at the limit'); } else if (h.wind < 3) { bad = h.day ? 1 : 2; why.push(h.day ? 'very still air' : 'still night air, droplets hang and drift'); }
  if (dt > 10) { bad = 2; why.push('too hot and dry, droplets evaporate'); } else if (dt > 8) { bad = Math.max(bad, 1); why.push('dry air'); } else if (dt < 2) { bad = Math.max(bad, 1); why.push('very humid, leaves stay wet'); }
  if (h.temp > 32) { bad = 2; why.push('too hot for the crop'); } else if (h.temp < 5) { bad = Math.max(bad, 1); why.push('cold, slow uptake'); }
  const wet = [h, ...next].find(x => x.rain >= 0.2), may = [h, ...next].some(x => (x.pop ?? 0) >= 50); if (wet) { bad = 2; why.push('rain within 4 hours'); } else if (may) { bad = Math.max(bad, 1); why.push('rain possible within 4 hours'); }
  return { ok: bad === 0, level: bad, dt: +dt.toFixed(1), why };
}
export function windows(list, good, min = 2) { const out = []; let s = -1; for (let i = 0; i <= list.length; i++) { if (i < list.length && good(list[i], i)) { if (s < 0) s = i; } else { if (s >= 0 && i - s >= min) out.push({ from: list[s], to: list[i - 1], n: i - s, i: s }); s = -1; } } return out; }

const wetHour = h => h.rain >= 0.1 || h.rh >= 90 || h.temp - (h.dew ?? dewPoint(h.temp, h.rh)) < 1.2;
export const DISEASE = { // weather that lets a disease start; it does not mean the disease is in the field
  'Late blight': { crops: ['Potato', 'Tomato'], rule: 'Hutton criteria: two days running with at least 10 °C at night and 6 hours above 90% humidity', test: d => d.map((x, i) => i > 0 && [d[i - 1], x].every(y => y.min >= 10 && y.h.filter(h => h.rh >= 90).length >= 6)) },
  'Yellow (stripe) rust': { crops: ['Wheat', 'Barley'], rule: '6 or more wet hours between 5 and 13 °C', test: d => d.map(x => x.h.filter(h => wetHour(h) && h.temp >= 5 && h.temp <= 13).length >= 6) },
  'Brown (leaf) rust': { crops: ['Wheat', 'Barley'], rule: '6 or more wet hours between 15 and 22 °C', test: d => d.map(x => x.h.filter(h => wetHour(h) && h.temp >= 15 && h.temp <= 22).length >= 6) },
  'Rice blast': { crops: ['Rice'], rule: '10 or more wet hours between 19 and 28 °C', test: d => d.map(x => x.h.filter(h => wetHour(h) && h.temp >= 19 && h.temp <= 28).length >= 10) },
  'Downy mildew': { crops: ['Grapes', 'Cucumber', 'Melon', 'Watermelon', 'Onion'], rule: 'at least 10 mm of rain in a day with more than 10 °C', test: d => d.map(x => x.rain >= 10 && x.min >= 10) },
  'Apple scab': { crops: ['Apple trees'], rule: 'leaves wet long enough for the temperature (Mills table, revised by MacHardy and Gadoury 1989)', test: d => d.map(x => { const w = x.h.filter(wetHour); if (w.length < 6) return false; const m = w.reduce((a, h) => a + h.temp, 0) / w.length, need = m < 1 ? 99 : [41, 35, 30, 28, 21, 18, 15, 13, 12, 11, 9, 8, 8, 7, 7, 6, 6, 6, 6, 6, 6, 6, 6, 6, 8, 11][Math.min(25, Math.round(m) - 1)]; return m <= 26 && w.length >= need; }) },
};
export const gdd = (days, base, cap = 35) => days.reduce((a, d) => a + Math.max(0, (Math.min(cap, d.max) + Math.max(base, Math.min(cap, d.min))) / 2 - base), 0);
export const thi = (t, rh) => 0.8 * t + rh / 100 * (t - 14.4) + 46.4; // cattle: from 68 milk drops, 72 moderate, 80 severe
export const cattle = v => v >= 90 ? [4, 'deadly danger'] : v >= 80 ? [3, 'severe heat stress'] : v >= 72 ? [2, 'heat stress, milk drops'] : v >= 68 ? [1, 'mild stress for dairy cows'] : [0, 'comfortable'];

/* ---------- statistics shared by several tools ---------- */
const G = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
export function lgamma(x) { let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015; for (const g of G) s += g / ++y; return -t + Math.log(2.5066282746310005 * s / x); }
export function gammaP(a, x) { // regularised lower incomplete gamma
  if (x <= 0) return 0; if (x < a + 1) { let ap = a, d = 1 / a, s = d; for (let i = 0; i < 500; i++) { d *= x / ++ap; s += d; if (Math.abs(d) < Math.abs(s) * 1e-12) break; } return s * Math.exp(-x + a * Math.log(x) - lgamma(a)); }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d; for (let i = 1; i < 500; i++) { const n = -i * (i - a); b += 2; d = n * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + n / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const e = d * c; h *= e; if (Math.abs(e - 1) < 1e-12) break; } return 1 - Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
}
export function probit(p) { // inverse normal (Acklam)
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572], c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  p = Math.min(1 - 1e-9, Math.max(1e-9, p)); if (p < 0.02425) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); } if (p > 1 - 0.02425) return -probit(1 - p);
  const q = p - 0.5, r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
export function spi(hist, value) { // standardised precipitation index (McKee 1993): how unusual is this total, in standard deviations
  const z = hist.filter(v => v <= 0.1).length / hist.length, w = hist.filter(v => v > 0.1); if (w.length < 10) return null; const m = w.reduce((a, b) => a + b) / w.length, A = Math.log(m) - w.reduce((a, b) => a + Math.log(b), 0) / w.length, k = (1 + Math.sqrt(1 + 4 * A / 3)) / (4 * A), th = m / k;
  return probit(z + (1 - z) * (value <= 0.1 ? 0 : gammaP(k, value / th)) || z / 2 || 0.001);
}
export const drought = s => s == null ? ['not enough data', 0] : s <= -2 ? ['extreme drought', 4] : s <= -1.5 ? ['severe drought', 3] : s <= -1 ? ['moderate drought', 2] : s < 1 ? ['near normal', 0] : s < 1.5 ? ['wetter than normal', 0] : s < 2 ? ['very wet', 1] : ['extremely wet', 2];
export const quantile = (a, p) => { const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * p, k = Math.floor(i); return s[k] + (s[Math.min(s.length - 1, k + 1)] - s[k]) * (i - k); };
export function gumbel(max) { // yearly maxima -> level reached once in T years (L-moments)
  const x = [...max].sort((a, b) => a - b), n = x.length, b0 = x.reduce((a, b) => a + b) / n, b1 = x.reduce((a, v, i) => a + v * i / (n - 1), 0) / n, s = (2 * b1 - b0) / Math.LN2, u = b0 - 0.5772156649 * s;
  return { u, s, level: T => u - s * Math.log(-Math.log(1 - 1 / T)), years: v => 1 / Math.max(1e-6, 1 - Math.exp(-Math.exp(-(v - u) / s))) };
}
