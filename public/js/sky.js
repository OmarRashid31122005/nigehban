// Low-precision positions of the Sun, Moon and classical planets (Paul Schlyter's method).
// Each returns the sub-point on Earth it is directly over: { lat, lon } in degrees.
// Good to about a degree — plenty for showing them in the right part of the sky, not for navigation.
const RAD = Math.PI / 180;
const rev = x => ((x % 360) + 360) % 360;
const rev2 = x => { const v = rev(x); return v > 180 ? v - 360 : v; };

function ctx(date) {
  const d = date.getTime() / 86400000 - 10956.0;           // days since 1999-12-31 00:00 UT
  const UT = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  const ws = 282.9404 + 4.70935e-5 * d, es = 0.016709 - 1.151e-9 * d, Ms = rev(356.0470 + 0.9856002585 * d);
  const Es = Ms + (180 / Math.PI) * es * Math.sin(Ms * RAD) * (1 + es * Math.cos(Ms * RAD));
  const xvs = Math.cos(Es * RAD) - es, yvs = Math.sqrt(1 - es * es) * Math.sin(Es * RAD);
  const lonsun = rev(Math.atan2(yvs, xvs) / RAD + ws), rs = Math.sqrt(xvs * xvs + yvs * yvs);
  const Ls = rev(Ms + ws), GMST0 = rev(Ls + 180) / 15, ecl = (23.4393 - 3.563e-7 * d) * RAD;
  return { d, UT, GMST0, ecl, xs: rs * Math.cos(lonsun * RAD), ys: rs * Math.sin(lonsun * RAD), lonsun };
}
const eclToEq = (xg, yg, zg, ecl) => {
  const xe = xg, ye = yg * Math.cos(ecl) - zg * Math.sin(ecl), ze = yg * Math.sin(ecl) + zg * Math.cos(ecl);
  return { ra: rev(Math.atan2(ye, xe) / RAD), dec: Math.atan2(ze, Math.sqrt(xe * xe + ye * ye)) / RAD };
};
const sub = (ra, dec, c) => ({ lat: dec, lon: rev2((ra / 15 - c.GMST0 - c.UT) * 15) });

export function sun(date) { const c = ctx(date); const eq = eclToEq(c.xs, c.ys, 0, c.ecl); return { ...sub(eq.ra, eq.dec, c) }; }

export function moon(date) {
  const c = ctx(date), d = c.d;
  const N = 125.1228 - 0.0529538083 * d, i = 5.1454, w = 318.0634 + 0.1643573223 * d, a = 60.2666, e = 0.054900, M = rev(115.3654 + 13.0649929509 * d);
  let E = M + (180 / Math.PI) * e * Math.sin(M * RAD) * (1 + e * Math.cos(M * RAD));
  E = E - (E - (180 / Math.PI) * e * Math.sin(E * RAD) - M) / (1 - e * Math.cos(E * RAD));
  const xv = a * (Math.cos(E * RAD) - e), yv = a * Math.sqrt(1 - e * e) * Math.sin(E * RAD);
  const v = Math.atan2(yv, xv), r = Math.sqrt(xv * xv + yv * yv), Nr = N * RAD, wr = w * RAD, ir = i * RAD;
  const xh = r * (Math.cos(Nr) * Math.cos(v + wr) - Math.sin(Nr) * Math.sin(v + wr) * Math.cos(ir));
  const yh = r * (Math.sin(Nr) * Math.cos(v + wr) + Math.cos(Nr) * Math.sin(v + wr) * Math.cos(ir));
  const zh = r * (Math.sin(v + wr) * Math.sin(ir));
  const eq = eclToEq(xh, yh, zh, c.ecl);
  const moonLon = rev(Math.atan2(yh, xh) / RAD), elong = rev(moonLon - c.lonsun);
  return { ...sub(eq.ra, eq.dec, c), illum: (1 - Math.cos(elong * RAD)) / 2, waxing: elong < 180 };
}

const PLANETS = [
  ['Mercury', '#c9b79c', d => ({ N: 48.3313 + 3.24587e-5 * d, i: 7.0047 + 5.00e-8 * d, w: 29.1241 + 1.01444e-5 * d, a: 0.387098, e: 0.205635 + 5.59e-10 * d, M: 168.6562 + 4.0923344368 * d })],
  ['Venus', '#e6d2a0', d => ({ N: 76.6799 + 2.46590e-5 * d, i: 3.3946 + 2.75e-8 * d, w: 54.8910 + 1.38374e-5 * d, a: 0.723330, e: 0.006773 - 1.302e-9 * d, M: 48.0052 + 1.6021302244 * d })],
  ['Mars', '#e06a4a', d => ({ N: 49.5574 + 2.11081e-5 * d, i: 1.8497 - 1.78e-8 * d, w: 286.5016 + 2.92961e-5 * d, a: 1.523688, e: 0.093405 + 2.516e-9 * d, M: 18.6021 + 0.5240207766 * d })],
  ['Jupiter', '#d9b38c', d => ({ N: 100.4542 + 2.76854e-5 * d, i: 1.3030 - 1.557e-7 * d, w: 273.8777 + 1.64505e-5 * d, a: 5.20256, e: 0.048498 + 4.469e-9 * d, M: 19.8950 + 0.0830853001 * d })],
  ['Saturn', '#e8d9a8', d => ({ N: 113.6634 + 2.38980e-5 * d, i: 2.4886 - 1.081e-7 * d, w: 339.3939 + 2.97661e-5 * d, a: 9.55475, e: 0.055546 - 9.499e-9 * d, M: 316.9670 + 0.0334442282 * d })],
];

export function planets(date) {
  const c = ctx(date), d = c.d;
  return PLANETS.map(([name, color, el]) => {
    const p = el(d), N = p.N * RAD, i = p.i * RAD, w = p.w * RAD, a = p.a, e = p.e, M = rev(p.M) * RAD;
    let E = M + e * Math.sin(M) * (1 + e * Math.cos(M));
    for (let k = 0; k < 4; k++) E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    const xv = a * (Math.cos(E) - e), yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const vv = Math.atan2(yv, xv), r = Math.sqrt(xv * xv + yv * yv);
    const xh = r * (Math.cos(N) * Math.cos(vv + w) - Math.sin(N) * Math.sin(vv + w) * Math.cos(i));
    const yh = r * (Math.sin(N) * Math.cos(vv + w) + Math.cos(N) * Math.sin(vv + w) * Math.cos(i));
    const zh = r * (Math.sin(vv + w) * Math.sin(i));
    const eq = eclToEq(xh + c.xs, yh + c.ys, zh, c.ecl);          // geocentric = heliocentric + Sun
    return { name, color, ...sub(eq.ra, eq.dec, c) };
  });
}
