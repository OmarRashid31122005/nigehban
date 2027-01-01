// Heat stress: the wet-bulb globe temperature (WBGT) that the army, sports bodies and work-safety offices use.
// Method: Liljegren et al. 2008 (heat balance of a wet wick and a black globe), checked against the authors' own program.
// This product includes software produced by UChicago Argonne, LLC under Contract No. DE-AC02-06CH11357 with the Department of Energy.
// Licence: docs/licences/wbgt-liljegren.txt
import { sunPos } from './sun.js';
const CP = 1003.5, MA = 28.97, MW = 18.015, RA = 8314.34 / MA, PR = CP / (CP + 1.25 * RA), SB = 5.6696e-8;
const esat = k => 1.004 * 6.1121 * Math.exp(17.502 * (k - 273.15) / (k - 32.18)), visc = k => 2.6693e-6 * Math.sqrt(MA * k) / (3.617 ** 2 * ((k / 97 - 2.9) / 0.4 * -0.034 + 1.048));
const cond = k => (CP + 1.25 * RA) * visc(k), diff = (k, p) => 3.64e-4 * (k / Math.sqrt(132 * 647.3)) ** 2.334 * (36.4 * 218) ** (1 / 3) * (132 * 647.3) ** (5 / 12) * Math.sqrt(1 / MA + 1 / MW) / (p / 1013.25) * 1e-4, evap = k => (313.15 - k) / 30 * -71100 + 2.4073e6, emis = (k, rh) => 0.575 * (rh * esat(k)) ** 0.143;
const dew = e => { const z = Math.log(e / (6.1121 * 1.004)); return 273.15 + 240.97 * z / (17.502 - z); };
const reyn = (k, p, u, d) => Math.max(u, 0.13) * (p * 100 / (RA * k)) * d / visc(k);
function globe(k, rh, p, u, sun, fd, cz) {
  let a = k; for (let i = 0; i < 300; i++) { const m = 0.5 * (a + k), h = (2 + 0.6 * Math.sqrt(reyn(m, p, u, 0.0508)) * PR ** 0.3333) * cond(m) / 0.0508, b = (0.5 * (emis(k, rh) * k ** 4 + 0.999 * k ** 4) - h / (SB * 0.95) * (a - k) + sun / (2 * SB * 0.95) * 0.95 * (fd * (1 / (2 * cz) - 1) + 1 + 0.45)) ** 0.25; if (Math.abs(b - a) < 0.005) return b; a = 0.9 * a + 0.1 * b; } return a;
}
function wick(k, rh, p, u, sun, fd, cz) {
  const ea = rh * esat(k), sz = Math.acos(cz); let a = dew(ea);
  for (let i = 0; i < 300; i++) { const m = 0.5 * (a + k), h = 0.281 * reyn(m, p, u, 0.007) ** 0.6 * PR ** 0.44 * cond(m) / 0.007, F = SB * 0.95 * (0.5 * (emis(k, rh) * k ** 4 + 0.999 * k ** 4) - a ** 4) + 0.6 * sun * ((1 - fd) * (1 + 0.25 * 0.007 / 0.0254) + fd * (Math.tan(sz) / Math.PI + 0.25 * 0.007 / 0.0254) + 0.45);
    const ew = esat(a), den = p * 100 / (RA * m), sc = visc(m) / (den * diff(m, p)), b = k - evap(m) / (CP * MA / MW) * (ew - ea) / (p - ew) * (PR / sc) ** 0.56 + F / h; if (Math.abs(b - a) < 0.005) return b; a = 0.9 * a + 0.1 * b; } return a;
}
export function wind2m(u10, ghi, day, urban = true) { // m/s at 10 m -> at the height of a person
  const j = u10 >= 6 ? 4 : u10 >= 5 ? 3 : u10 >= 3 ? 2 : u10 >= 2 ? 1 : 0, c = day ? [[1, 1, 2, 4], [1, 2, 3, 4], [2, 2, 3, 4], [3, 3, 4, 4], [3, 4, 4, 4]][j][ghi >= 925 ? 0 : ghi >= 675 ? 1 : ghi >= 175 ? 2 : 3] : j >= 2 ? 4 : 5, e = (urban ? [0.15, 0.15, 0.2, 0.25, 0.3, 0.3] : [0.07, 0.07, 0.1, 0.15, 0.35, 0.55])[c - 1];
  return Math.max(0.13, u10 * 0.2 ** e);
}
// t: ms UTC at the middle of the hour; temp C, rh %, u: wind at 10 m in m/s, ghi W/m2, p hPa. sun=false gives the value in full shade
export function wbgt({ t, lat, lon, temp, rh, u, ghi = 0, p = 1010, urban = true, shade = false, two = false }) {
  const s = sunPos(t, lat, lon), cz = Math.sin(s.el * Math.PI / 180), top = cz < 0.00873 ? 0 : 1367 * cz / s.dist ** 2, r = shade ? 0 : top ? Math.min(ghi / top, 0.85) : 0, sun = top ? r * top : 0, fd = r > 0 ? Math.min(0.9, Math.max(0, Math.exp(3 - 1.34 * r - 1.65 / r))) : 0, k = temp + 273.15, h = Math.min(1, Math.max(0.01, rh / 100)), v = two ? u : wind2m(u, ghi, cz > 0, urban), c = Math.max(cz, 0.00873);
  const g = globe(k, h, p, v, sun, fd, c) - 273.15, w = wick(k, h, p, v, sun, fd, c) - 273.15; return { wbgt: 0.1 * temp + 0.2 * g + 0.7 * w, globe: g, wet: w };
}
// How long can people work? NIOSH 2016 limits: average heat output over work and rest must stay under the limit for this WBGT.
export const WORK = { light: 180, moderate: 300, heavy: 415, veryheavy: 520 }; // watts
export function workShare(w, watts, used = true) { // share of each hour that can be work, 0 to 1. used: person is used to the heat
  const ok = f => { const m = f * watts + (1 - f) * 117; return w <= (used ? 56.7 - 11.5 * Math.log10(m) : 59.9 - 14.1 * Math.log10(m)); };
  if (ok(1)) return 1; for (let f = 0.95; f >= 0.2; f -= 0.05) if (ok(f)) return Math.round(f * 20) / 20; return 0;
}
export const water = (w, share) => w >= 32 ? 1 : w >= 29 ? 0.85 : w >= 26 ? 0.7 : w >= 22 ? 0.5 : 0.25; // litres an hour; never above 1.5 l/h
// Sport: outdoor practice rules used by US schools (Grundstein et al. 2015, hot-climate regions), °C WBGT
export const SPORT = [[27.8, 0, 'Normal practice, with water breaks'], [30.5, 1, 'Extra water breaks; watch people who are new to the heat'], [32.2, 2, 'At most 2 hours, light clothes, at least 4 breaks of 4 minutes each hour'], [33.4, 3, 'At most 1 hour, no hard training, 20 minutes of rest'], [99, 4, 'No outdoor sport']];
export const sport = w => SPORT.find(x => w < x[0]);
