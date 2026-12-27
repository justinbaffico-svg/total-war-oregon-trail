/** Real geography. Campaign world: x 0..240 (west→east), z 0..192 (north→south), Web Mercator over lon −125.5..−101.5, lat 35.3..49.4. */
export const MAP_W = 240, MAP_H = 192;
const L0 = -125.5, L1 = -101.5, merc = (lat: number) => Math.asinh(Math.tan(lat * Math.PI / 180)), M0 = merc(35.3), M1 = merc(49.4);
export const project = (lat: number, lon: number) => ({ x: (lon - L0) / (L1 - L0) * MAP_W, z: (M1 - merc(lat)) / (M1 - M0) * MAP_H });
/** nav.bin: 480x384 cells of .5 unit. low 4 bits = terrain, 16 = river, 32 = road */
export const NAV_W = 480, NAV_H = 384;
export const enum Terrain { Ocean = 0, Lake = 1, Plains = 2, Desert = 3, Forest = 4, Hills = 5, Mountain = 6, Peak = 7 }
export const NAV_RIVER = 16, NAV_ROAD = 32;
export const HM_W = 1200, HM_H = 960;
export interface GeoVec { W: number; H: number; rivers: { n: string; r: number; p: [number, number][] }[]; lakes: { n: string; p: [number, number][] }[]; roads: { n: string; k: 0 | 1; p: [number, number][] }[]; states: [number, number][][] }
export interface Geo { /** metres +500 */ height: Uint16Array; nav: Uint8Array; vec: GeoVec }
/** metres above sea level, bilinear */
export function elevation(g: Geo, x: number, z: number) {
  const u = Math.min(HM_W - 1.001, Math.max(0, x / MAP_W * HM_W - .5)), v = Math.min(HM_H - 1.001, Math.max(0, z / MAP_H * HM_H - .5)), i = u | 0, j = v | 0, a = u - i, b = v - j, H = g.height, k = j * HM_W + i;
  return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + HM_W] * (1 - a) + H[k + HM_W + 1] * a) * b - 500;
}
export const navAt = (g: Geo, x: number, z: number) => x < 0 || z < 0 || x >= MAP_W || z >= MAP_H ? 0 : g.nav[(z * 2 | 0) * NAV_W + (x * 2 | 0)];
let cache: Promise<Geo> | null = null;
export function loadGeo(base = '/geo/'): Promise<Geo> {
  return cache ??= Promise.all([fetch(base + 'height.bin').then(r => r.arrayBuffer()), fetch(base + 'nav.bin').then(r => r.arrayBuffer()), fetch(base + 'geo.json').then(r => r.json())]).then(([h, n, v]) => ({ height: new Uint16Array(h), nav: new Uint8Array(n), vec: v as GeoVec }));
}
