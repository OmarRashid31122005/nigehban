// Which NASA picture exists for a day? Satellites come and go (Terra stopped on 1 December 2026), so the server tries the known layers in order.
import { cachedDisk, HttpError, userAgent } from '../lib.js';
const T = 'CorrectedReflectance_TrueColor', V = ['VIIRS_NOAA20', 'VIIRS_NOAA21', 'VIIRS_SNPP'], x = (ids, fm, lv) => ids.flatMap(i => lv.flatMap(l => fm.map(f => [i, f, l])));
export const KINDS = { // [layer, format, deepest zoom], best first
  daily: [...x(V.map(v => `${v}_${T}`), ['jpg'], [9]), [`MODIS_Terra_${T}`, 'jpg', 9], [`MODIS_Aqua_${T}`, 'jpg', 9]], sharp: [['HLS_S30_Nadir_BRDF_Adjusted_Reflectance', 'png', 12]], flood: [['VIIRS_Combined_Flood_2-Day', 'png', 9]],
  night: x([...V.map(v => v + '_DayNightBand'), ...V.map(v => v + '_DayNightBand_At_Sensor_Radiance')], ['png', 'jpg'], [7, 8, 6, 9]), green: [...x(V.map(v => v + '_NDVI_8Day'), ['png'], [9, 8, 7]), ...x(['MODIS_Terra_NDVI_8Day', 'MODIS_Terra_L3_NDVI_16Day', 'MODIS_Terra_L3_NDVI_Monthly'], ['png'], [9, 8, 7])] };
const bad = new Set(); // layer, format and zoom that NASA does not know at all (HTTP 400): never asked again
export async function layerFor(kind, date) {
  const L = KINDS[kind]; if (!L) throw new HttpError(400, 'unknown picture'); if (!/^\d{4}-\d\d-\d\d$/.test(date || '') || !Number.isFinite(Date.parse(date)) || date < '2000-02-24' || Date.parse(date) > Date.now()) throw new HttpError(400, 'Choose a day between February 2000 and today.'); if (L.length === 1) return pack(L[0]);
  const old = Date.now() - Date.parse(date) > 5 * 864e5; return cachedDisk(`gibs-${kind}-${date}`, old ? 400 * 864e5 : 3 * 36e5, async () => {
    let reached = false; for (const l of L) { const k = l.join(); if (bad.has(k)) continue; try { const r = await fetch(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${l[0]}/default/${date}/GoogleMapsCompatible_Level${l[2]}/5/13/21.${l[1]}`, { headers: { 'User-Agent': userAgent() }, signal: AbortSignal.timeout(12000) }); reached = true; await r.arrayBuffer(); if (r.status === 400) bad.add(k); if (r.ok && /image/.test(r.headers.get('content-type') || '')) return pack(l); } catch {} }
    throw new HttpError(reached ? 404 : 502, reached ? 'NASA has no picture of this kind for that day. Try a few days earlier.' : 'The NASA picture service did not answer. Try again in a minute.'); });
}
const pack = ([id, format, level]) => ({ id, format, level });
export const spaceRoutes = { '/api/s/picture': async q => ({ data: await layerFor(q.get('kind'), q.get('date')), maxAge: 3600 }) };
