import { HM_H, HM_W, MAP_H, MAP_W, project, type Geo } from '@/core/geo';
import { REGIONS } from '@/data/regions';
import { clamp, makeNoise, smooth } from '@/core/math';
import type { MapAssets } from './assets';

/** World units per height sample. */
export const CELL = MAP_W / HM_W;
export interface Line { w: number; k: number; name: string; /** flat x,z */ p: Float32Array; /** ribbon height per point */ y?: Float32Array }
export interface World {
  /** displaced height in world units, sampled at cell centres */ y: Float32Array;
  /** metres above sea level; negative = sea floor */ elev: Float32Array;
  /** signed distance to shore in world units, + = land */ shore: Float32Array;
  /** 0..255 how green the satellite says it is */ green: Uint8Array;
  /** 1 = keep clear of vegetation */ keep: Uint8Array;
  rivers: Line[]; roads: Line[]; states: Line[]; trail: Line;
  lakes: { x: number; z: number; r: number; n: string }[];
  groundY(x: number, z: number): number; elevAt(x: number, z: number): number; shoreAt(x: number, z: number): number; greenAt(x: number, z: number): number; clear(x: number, z: number): boolean;
  towns: { id: string; x: number; z: number; y: number; r: number }[];
}
/** Base rise per metre, and the much stronger rise for local relief. This is what makes ranges leap up while plateaus stay calm. */
const BASE = .00082, RELIEF = .00146;

const W = HM_W, H = HM_H, N = W * H;
function boxBlur(src: Float32Array, r: number, passes = 2) {
  let a = Float32Array.from(src), b = new Float32Array(N); const k = 1 / (2 * r + 1);
  for (let p = 0; p < passes; p++) {
    for (let j = 0; j < H; j++) { const o = j * W; let s = a[o] * (r + 1); for (let i = 0; i < r; i++) s += a[o + i]; for (let i = 0; i < W; i++) { s += a[o + Math.min(W - 1, i + r)] - a[o + Math.max(0, i - r - 1)]; b[o + i] = s * k; } }
    for (let i = 0; i < W; i++) { let s = b[i] * (r + 1); for (let j = 0; j < r; j++) s += b[i + j * W]; for (let j = 0; j < H; j++) { s += b[i + Math.min(H - 1, j + r) * W] - b[i + Math.max(0, j - r - 1) * W]; a[i + j * W] = s * k; } }
  }
  return a;
}
const toI = (x: number) => x / CELL - .5;
export function bilinear(a: ArrayLike<number>, x: number, z: number) {
  const u = clamp(toI(x), 0, W - 1.001), v = clamp(toI(z), 0, H - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * W + i;
  return (a[k] * (1 - f) + a[k + 1] * f) * (1 - g) + (a[k + W] * (1 - f) + a[k + W + 1] * f) * g;
}
/** resample a polyline evenly along a Catmull-Rom curve */
export function resample(p: ArrayLike<number>, step: number): Float32Array {
  const n = p.length / 2, dense: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const x1 = p[i * 2], z1 = p[i * 2 + 1], x2 = p[i * 2 + 2], z2 = p[i * 2 + 3], i0 = Math.max(0, i - 1), i3 = Math.min(n - 1, i + 2), x0 = p[i0 * 2], z0 = p[i0 * 2 + 1], x3 = p[i3 * 2], z3 = p[i3 * 2 + 1];
    const L = Math.hypot(x2 - x1, z2 - z1), m = Math.max(1, Math.ceil(L / (step * .5)));
    const la = Math.hypot(x1 - x0, z1 - z0) || L, lb = Math.hypot(x3 - x2, z3 - z2) || L, ta = .5 * Math.min(1, L / la), tb = .5 * Math.min(1, L / lb);
    for (let q = 0; q < m; q++) { const t = q / m, t2 = t * t, t3 = t2 * t, h1 = 2 * t3 - 3 * t2 + 1, h2 = -2 * t3 + 3 * t2, h3 = t3 - 2 * t2 + t, h4 = t3 - t2; dense.push(h1 * x1 + h2 * x2 + h3 * (x2 - x0) * ta + h4 * (x3 - x1) * tb, h1 * z1 + h2 * z2 + h3 * (z2 - z0) * ta + h4 * (z3 - z1) * tb); }
  }
  dense.push(p[n * 2 - 2], p[n * 2 - 1]);
  let len = 0; for (let i = 2; i < dense.length; i += 2) len += Math.hypot(dense[i] - dense[i - 2], dense[i + 1] - dense[i - 1]);
  const m = Math.max(1, Math.round(len / step)), out = new Float32Array((m + 1) * 2); let s = 0, k = 2, seg = dense.length > 2 ? Math.hypot(dense[2] - dense[0], dense[3] - dense[1]) : 0;
  for (let i = 0; i <= m; i++) { const d = i / m * len; while (s + seg < d && k < dense.length - 2) { s += seg; k += 2; seg = Math.hypot(dense[k] - dense[k - 2], dense[k + 1] - dense[k - 1]); } const f = seg > 1e-9 ? clamp((d - s) / seg) : 0; out[i * 2] = dense[k - 2] + (dense[k] - dense[k - 2]) * f; out[i * 2 + 1] = dense[k - 1] + (dense[k + 1] - dense[k - 1]) * f; }
  return out;
}
/** The historic trail, [lat, lon]: Platte, Fort Laramie, Casper, Independence Rock, South Pass, Fort Bridger, Soda Springs, Fort Hall, Snake, Boise, Baker, Blue Mountains, The Dalles, Barlow Road, Portland. */
const TRAIL: [number, number][] = [[41.2, -101.4], [41.55, -102.6], [41.86, -103.66], [42.2, -104.55], [42.62, -105.4], [42.82, -106.28], [42.49, -107.13], [42.52, -107.9], [42.37, -108.91], [41.9, -109.6], [41.32, -110.39], [42.1, -110.95], [42.65, -111.6], [43.03, -112.43], [43.45, -112.1], [43.0, -112.7], [42.65, -113.6], [42.58, -114.42], [42.95, -115.3], [43.55, -116.15], [43.8, -116.95], [44.35, -117.25], [44.75, -117.8], [45.32, -118.09], [45.67, -118.79], [45.65, -119.9], [45.6, -121.15], [45.27, -121.55], [45.33, -122.3], [45.5, -122.62]];
const RW = (r: number) => r <= 1 ? .46 : r <= 3 ? .38 : r <= 4 ? .33 : r <= 5 ? .27 : r <= 6 ? .22 : r <= 7 ? .18 : r <= 8 ? .14 : .1;

let cache: { g: Geo; w: World } | null = null;
export function buildWorld(geo: Geo, a: MapAssets): World {
  if (cache?.g === geo) return cache.w;
  const raw = new Float32Array(N); for (let i = 0; i < N; i++) raw[i] = geo.height[i] - 500;
  const elev = raw.slice(), shore = new Float32Array(N); for (let i = 0; i < N; i++) shore[i] = (a.shore[i] - 128) / 8 * CELL;
  const towns = REGIONS.map(r => ({ id: r.id, ...project(r.lat, r.lon), y: 0, r: [2.05, 2.45, 2.8, 2.9][r.size - 1] }));
  /* land under every town, even the ones satellite thinks are bay */
  for (const t of towns) { const R = Math.ceil((t.r + 1) / CELL), ci = Math.round(toI(t.x)), cj = Math.round(toI(t.z)); for (let j = Math.max(0, cj - R); j <= Math.min(H - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(W - 1, ci + R); i++) { const d = Math.hypot((i + .5) * CELL - t.x, (j + .5) * CELL - t.z), k = j * W + i, s = t.r * .78 - d; if (s > shore[k]) { shore[k] = s; if (raw[k] < 12) raw[k] = elev[k] = 12; } } }
  /* water bodies */
  const lab = new Int32Array(N).fill(-1), lakes: World['lakes'] = [], stack = new Int32Array(N); const level: number[] = [], isSea: boolean[] = [];
  for (let s = 0; s < N; s++) {
    if (shore[s] >= 0 || lab[s] >= 0) continue; const id = level.length; let sp = 0, cnt = 0, sum = 0, west = false, sx = 0, sz = 0; stack[sp++] = s; lab[s] = id; const hs: number[] = [];
    while (sp) { const k = stack[--sp], i = k % W, j = (k / W) | 0; cnt++; sum += raw[k]; sx += i; sz += j; if (i === 0) west = true; if (hs.length < 4000) hs.push(raw[k]); if (i > 0 && lab[k - 1] < 0 && shore[k - 1] < 0) lab[stack[sp++] = k - 1] = id; if (i < W - 1 && lab[k + 1] < 0 && shore[k + 1] < 0) lab[stack[sp++] = k + 1] = id; if (j > 0 && lab[k - W] < 0 && shore[k - W] < 0) lab[stack[sp++] = k - W] = id; if (j < H - 1 && lab[k + W] < 0 && shore[k + W] < 0) lab[stack[sp++] = k + W] = id; }
    hs.sort((x, y) => x - y); const sea = (west && cnt > 5000) || hs[hs.length >> 1] < 8; isSea.push(sea); level.push(sea ? 0 : hs[Math.floor(hs.length * .3)]);
    if (!sea) lakes.push({ x: (sx / cnt + .5) * CELL, z: (sz / cnt + .5) * CELL, r: Math.sqrt(cnt / Math.PI) * CELL, n: '' });
  }
  for (let k = 0; k < N; k++) { const l = lab[k]; if (l >= 0) { raw[k] = level[l]; if (!isSea[l]) elev[k] = level[l]; else elev[k] = Math.min(-1, elev[k]); } else if (raw[k] < 6) raw[k] = elev[k] = 6; }
  /* displacement: gentle for the continent, strong for local relief */
  const base = boxBlur(raw, 26, 3), y = new Float32Array(N);
  for (let k = 0; k < N; k++) { let r = raw[k] - base[k]; if (r > 1000) r = 1000 + (r - 1000) * .62; y[k] = base[k] * BASE + (r > 0 ? r * RELIEF * 1.16 : r * RELIEF * .78); }
  { const s = y.slice(); for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i, m = (s[k - 1] + s[k + 1] + s[k - W] + s[k + W]) / 4, d = s[k] - m; if (d > .05) y[k] = s[k] - (d - .05) * .55; } }
  const lakeY: number[] = []; { const s = new Float64Array(level.length), c = new Float64Array(level.length); for (let k = 0; k < N; k++) if (lab[k] >= 0) { s[lab[k]] += y[k]; c[lab[k]]++; } for (let i = 0; i < level.length; i++) lakeY.push(isSea[i] ? 0 : s[i] / c[i]); }
  for (let k = 0; k < N; k++) if (lab[k] >= 0) y[k] = lakeY[lab[k]];
  /* banks never dip below the neighbouring water */
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i; if (lab[k] >= 0) continue; let m = -1e9; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const l = lab[k + q * W + p]; if (l >= 0) m = Math.max(m, lakeY[l]); } if (m > -1e8) y[k] = Math.max(m + .015, Math.min(y[k], m + .5)); else if (shore[k] < 3) y[k] = Math.max(y[k], .03); }
  /* town pads */
  for (const t of towns) {
    let s = 0, c = 0, es = 0; const R = Math.ceil(t.r * 2.1 / CELL), ci = Math.round(toI(t.x)), cj = Math.round(toI(t.z));
    const each = (f: (k: number, d: number) => void) => { for (let j = Math.max(0, cj - R); j <= Math.min(H - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(W - 1, ci + R); i++) f(j * W + i, Math.hypot((i + .5) * CELL - t.x, (j + .5) * CELL - t.z)); };
    each((k, d) => { if (d < t.r && lab[k] < 0) { const w = 1.3 - d / t.r; s += y[k] * w; es += elev[k] * w; c += w; } }); const em = c ? es / c : 10; t.y = Math.max(.12, c ? s / c : .12);
    each((k, d) => { if (lab[k] >= 0) return; const f = 1 - smooth(t.r, t.r * 1.95, d); y[k] += (t.y - y[k]) * f; elev[k] += (em - elev[k]) * f; });
  }
  /* rivers: snap to valley floors, force downhill, carve */
  const at = (x: number, z: number) => bilinear(y, x, z), rivers: Line[] = [], channel = new Float32Array(N).fill(1e9);
  for (const r of geo.vec.rivers) {
    const q = r.p.flat(); let p = resample(q, .16); const n = p.length / 2; if (n < 3) continue; const off = new Float32Array(n), nx = new Float32Array(n), nz = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a0 = Math.max(0, i - 3), b0 = Math.min(n - 1, i + 3); let dx = p[b0 * 2] - p[a0 * 2], dz = p[b0 * 2 + 1] - p[a0 * 2 + 1]; const l = Math.hypot(dx, dz) || 1; nx[i] = -dz / l; nz[i] = dx / l;
      let best = 1e9, bo = 0; for (let o = -.72; o <= .721; o += .12) { const v = at(p[i * 2] + nx[i] * o, p[i * 2 + 1] + nz[i] * o) + Math.abs(o) * .1; if (v < best) { best = v; bo = o; } } off[i] = bo;
    }
    for (let ps = 0; ps < 3; ps++) { const o2 = off.slice(); for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let d = -4; d <= 4; d++) { const j = i + d; if (j < 0 || j >= n) continue; const w = 5 - Math.abs(d); s += o2[j] * w; c += w; } off[i] = s / c; } }
    for (let i = 0; i < n; i++) { const e = Math.min(1, i / 5, (n - 1 - i) / 5); p[i * 2] += nx[i] * off[i] * e; p[i * 2 + 1] += nz[i] * off[i] * e; }
    p = resample(p, .2); const m = p.length / 2, ys = new Float32Array(m); for (let i = 0; i < m; i++) ys[i] = at(p[i * 2], p[i * 2 + 1]);
    const t3 = Math.max(1, m / 3 | 0); let ha = 0, hb = 0; for (let i = 0; i < t3; i++) { ha += ys[i]; hb += ys[m - 1 - i]; }
    if (ha >= hb) for (let i = 1; i < m; i++) ys[i] = Math.min(ys[i], ys[i - 1]); else for (let i = m - 2; i >= 0; i--) ys[i] = Math.min(ys[i], ys[i + 1]);
    if (ha < hb) { p.reverse(); for (let i = 0; i < m * 2; i += 2) { const t = p[i]; p[i] = p[i + 1]; p[i + 1] = t; } ys.reverse(); }
    const w = RW(r.r);
    for (let i = 0; i < m; i++) { const x = p[i * 2], z = p[i * 2 + 1], R = 5, ci = Math.round(toI(x)), cj = Math.round(toI(z)); for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) { const I = ci + c, J = cj + b; if (I < 0 || J < 0 || I >= W || J >= H) continue; const d = Math.hypot((I + .5) * CELL - x, (J + .5) * CELL - z), v = ys[i] - .035 + Math.max(0, d - w * .55) * (.55 + d * .9); const k = J * W + I; if (v < channel[k]) channel[k] = v; } }
    rivers.push({ w, k: r.r, name: r.n, p, y: ys });
  }
  for (let k = 0; k < N; k++) if (lab[k] < 0 && channel[k] < y[k]) y[k] = Math.max(channel[k], .01);
  for (const r of rivers) for (let i = 0; i < r.y!.length; i++) r.y![i] = Math.max(at(r.p[i * 2], r.p[i * 2 + 1]) + .02, r.y![i] - .02);
  /* roads / trail / state lines drape */
  const drape = (l: Line) => { const n = l.p.length / 2; l.y = new Float32Array(n); for (let i = 0; i < n; i++) l.y[i] = at(l.p[i * 2], l.p[i * 2 + 1]); return l; };
  const roads = geo.vec.roads.map(r => drape({ w: r.k ? .11 : .17, k: r.k, name: r.n, p: resample(r.p.flat(), .22) }));
  const states = geo.vec.states.filter(s => s.length > 1).map(s => drape({ w: .07, k: 0, name: '', p: resample(s.flat(), .4) })).filter(l => l.p.length > 4);
  const trail = drape({ w: .13, k: 0, name: 'trail', p: resample(TRAIL.map(([la, lo]) => { const q = project(la, lo); return [q.x, q.z]; }).flat(), .2) });
  /* wander the trail a little so it reads as a wagon track, not a survey line */
  { const nz = makeNoise(1843); for (let i = 0; i < trail.p.length / 2; i++) { const e = Math.min(1, (trail.p.length / 2 - 1 - i) / 12), x = trail.p[i * 2], z = trail.p[i * 2 + 1]; trail.p[i * 2] += (nz.fbm(x * .5, z * .5, 3) - .5) * 1.6 * e; trail.p[i * 2 + 1] += (nz.fbm(x * .5 + 40, z * .5, 3) - .5) * 1.6 * e; } trail.p = resample(trail.p, .2); drape(trail); }
  /* vegetation inputs */
  const green = new Uint8Array(N), px = a.colorPx; for (let k = 0; k < N; k++) { const r = px[k * 4], g = px[k * 4 + 1], b = px[k * 4 + 2]; green[k] = shore[k] < .1 ? 0 : clamp((g - r * .97) / 26) * clamp((140 - g) / 45) * clamp((g - b) / 14) * 255; }
  const keep = new Uint8Array(N), stamp = (x: number, z: number, r: number) => { const R = Math.ceil(r / CELL), ci = Math.round(toI(x)), cj = Math.round(toI(z)); for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) if (i >= 0 && j >= 0 && i < W && j < H && Math.hypot((i + .5) * CELL - x, (j + .5) * CELL - z) <= r) keep[j * W + i] = 1; };
  for (const l of rivers) for (let i = 0; i < l.p.length; i += 2) stamp(l.p[i], l.p[i + 1], l.w * .5 + .08);
  for (const l of roads) for (let i = 0; i < l.p.length; i += 2) stamp(l.p[i], l.p[i + 1], l.w * .5 + .12);
  for (let i = 0; i < trail.p.length; i += 2) stamp(trail.p[i], trail.p[i + 1], .2);
  for (const t of towns) stamp(t.x, t.z, t.r * 1.12);
  /** exact height of the rendered triangle */
  const groundY = (x: number, z: number) => { const u = clamp(toI(x), 0, W - 1.001), v = clamp(toI(z), 0, H - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * W + i, A = y[k], B = y[k + 1], C = y[k + W], D = y[k + W + 1]; return f + g < 1 ? A + (B - A) * f + (C - A) * g : D + (C - D) * (1 - f) + (B - D) * (1 - g); };
  const near = (x: number, z: number) => clamp(Math.round(toI(z)), 0, H - 1) * W + clamp(Math.round(toI(x)), 0, W - 1);
  const w: World = { y, elev, shore, green, keep, rivers, roads, states, trail, lakes, towns, groundY, elevAt: (x, z) => bilinear(elev, x, z), shoreAt: (x, z) => bilinear(shore, x, z), greenAt: (x, z) => green[near(x, z)] / 255, clear: (x, z) => !keep[near(x, z)] };
  cache = { g: geo, w }; return w;
}
