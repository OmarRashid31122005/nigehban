// Where the sun is, and what a solar panel gets from it.
const R = Math.PI / 180, D = 180 / Math.PI;
export function sunPos(t, lat, lon) { // t: ms UTC. NOAA equations, good to about 0.02 degrees. az from north, clockwise
  const jc = (t / 864e5 + 2440587.5 - 2451545) / 36525, L0 = (280.46646 + jc * (36000.76983 + jc * 0.0003032)) % 360, M = 357.52911 + jc * (35999.05029 - 0.0001537 * jc), e = 0.016708634 - jc * (0.000042037 + 0.0000001267 * jc);
  const C = Math.sin(M * R) * (1.914602 - jc * (0.004817 + 0.000014 * jc)) + Math.sin(2 * M * R) * (0.019993 - 0.000101 * jc) + Math.sin(3 * M * R) * 0.000289, om = 125.04 - 1934.136 * jc, lam = L0 + C - 0.00569 - 0.00478 * Math.sin(om * R);
  const eps = 23 + (26 + (21.448 - jc * (46.815 + jc * (0.00059 - jc * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om * R), dec = Math.asin(Math.sin(eps * R) * Math.sin(lam * R)), y = Math.tan(eps / 2 * R) ** 2;
  const eot = 4 * D * (y * Math.sin(2 * L0 * R) - 2 * e * Math.sin(M * R) + 4 * e * y * Math.sin(M * R) * Math.cos(2 * L0 * R) - 0.5 * y * y * Math.sin(4 * L0 * R) - 1.25 * e * e * Math.sin(2 * M * R));
  const tst = ((t / 60000) % 1440 + eot + 4 * lon + 2880) % 1440, H = (tst / 4 - 180) * R, f = lat * R, sz = Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(H), el = Math.asin(Math.max(-1, Math.min(1, sz)));
  const az = (Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(f) - Math.sin(f) * Math.cos(H)) * D + 360) % 360;
  return { el: el * D, az, dec: dec * D, eot, dist: 1.000001018 * (1 - e * e) / (1 + e * Math.cos((M + C) * R)) };
}
export const refraction = el => el < -0.6 ? 0 : 1.02 / Math.tan((el + 10.3 / (el + 5.11)) * R) / 60; // degrees (Saemundsson)
export function split(ghi, el, dist = 1) { // total sunlight -> direct and scattered part (Erbs, Klein and Duffie 1982)
  if (ghi <= 0 || el <= 0) return { dni: 0, dhi: Math.max(0, ghi) }; const cz = Math.max(Math.sin(el * R), 0.065), kt = Math.min(1, ghi / (1361.1 / dist ** 2 * cz));
  const kd = kt <= 0.22 ? 1 - 0.09 * kt : kt <= 0.8 ? 0.9511 - 0.1604 * kt + 4.388 * kt ** 2 - 16.638 * kt ** 3 + 12.336 * kt ** 4 : 0.165, dhi = kd * ghi; return { dni: Math.min((ghi - dhi) / cz, 1361.1 / dist ** 2), dhi };
}
export function onPanel({ ghi, dni, dhi, sun, tilt, face, albedo = 0.2 }) { // light on a tilted panel, W/m2 (Hay and Davies 1980)
  if (sun.el <= 0) return { poa: Math.max(0, dhi) * (1 + Math.cos(tilt * R)) / 2, direct: 0 };
  const cz = Math.max(Math.sin(sun.el * R), 0.01745), ci = Math.max(0, Math.cos(tilt * R) * Math.sin(sun.el * R) + Math.sin(tilt * R) * Math.cos(sun.el * R) * Math.cos((sun.az - face) * R)), A = Math.min(1, dni / (1361.1 / (sun.dist || 1) ** 2)), rb = ci / cz;
  const iam = ci > 0.05 ? Math.max(0, 1 - 0.05 * (1 / ci - 1)) : 0, direct = dni * ci, sky = dhi * (A * rb + (1 - A) * (1 + Math.cos(tilt * R)) / 2), ground = ghi * albedo * (1 - Math.cos(tilt * R)) / 2;
  return { poa: direct + sky + ground, seen: direct * iam + dhi * A * rb * iam + dhi * (1 - A) * (1 + Math.cos(tilt * R)) / 2 * 0.95 + ground * 0.92, direct };
}
export const PV = { gamma: -0.0035, loss: 0.22, inverter: 0.96, u0: 25, u1: 6.84 };
// one hour of a solar system. kw: panel size (kWp), ac: inverter size (kW). Returns kWh
export function pvHour({ t, lat, lon, ghi, dni, dhi, temp = 25, wind = 1, kw = 1, ac = Infinity, tilt = 0, face = 180, loss = PV.loss, gamma = PV.gamma }) {
  if (!(ghi > 0)) return 0; const sun = sunPos(t, lat, lon); if (dni == null || dhi == null) ({ dni, dhi } = split(ghi, sun.el, sun.dist));
  const p = onPanel({ ghi, dni, dhi, sun, tilt, face }), g = p.seen ?? p.poa, cell = temp + p.poa / (PV.u0 + PV.u1 * Math.max(0, wind));
  return Math.min(ac, Math.max(0, kw * g / 1000 * (1 + gamma * (cell - 25)) * (1 - loss) * PV.inverter));
}
export const bestTilt = lat => Math.round(Math.min(60, Math.abs(lat) < 25 ? Math.abs(lat) * 0.87 : Math.abs(lat) * 0.76 + 3.1)), bestFace = lat => lat >= 0 ? 180 : 0; // common rule for a fixed panel
