/** Campaign navigation: 240x192 cost grid derived from nav.bin, A*, distance fields, region borders. Pure functions of Geo, cached per Geo. */
import type { Vec2 } from '@/core/types';
import { MAP_H, MAP_W, NAV_RIVER, NAV_ROAD, NAV_W, elevation, project, type Geo } from '@/core/geo';
import { REGIONS } from '@/data/regions';

export const GW = MAP_W, GH = MAP_H, GN = GW * GH;
const ROAD = .5, RIVER = 2.2;
/** by Terrain enum; ocean, lake and peak are walls */
const TERRAIN_COST = [Infinity, Infinity, 1, 1.15, 1.5, 1.6, 3, Infinity];
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];

export const cellOf = (x: number, z: number) => Math.min(GH - 1, Math.max(0, z | 0)) * GW + Math.min(GW - 1, Math.max(0, x | 0));
export const cellPos = (c: number): Vec2 => ({ x: c % GW + .5, z: (c / GW | 0) + .5 });
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

/** Binary heap over typed arrays, reused between searches. */
class Heap {
  k = new Float64Array(1 << 17); v = new Int32Array(1 << 17); n = 0;
  push(key: number, val: number) {
    if (this.n >= this.k.length) { const k = new Float64Array(this.k.length * 2), v = new Int32Array(this.k.length * 2); k.set(this.k); v.set(this.v); this.k = k; this.v = v; }
    const { k, v } = this; let i = this.n++;
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  topKey = 0;
  pop(): number {
    const { k, v } = this, out = v[0]; this.topKey = k[0]; const key = k[--this.n], val = v[this.n], n = this.n; let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= key) break; k[i] = k[c]; v[i] = v[c]; i = c; }
    k[i] = key; v[i] = val; return out;
  }
}
const heap = new Heap();

export interface Path { pts: Vec2[]; /** cumulative cost at each point */ cost: number[]; /** point indices at which the path wades into a river off-road */ rivers: number[] }

export class Nav {
  /** summer cost per cell */ base = new Float32Array(GN); terrain = new Uint8Array(GN); road = new Uint8Array(GN); /** off-road river cell */ river = new Uint8Array(GN); elev = new Float32Array(GN);
  regionGrid = new Uint8Array(GN).fill(255);
  /** settlement position / cell per region index */ pos: Vec2[] = []; cell: number[] = []; neighbors: number[][] = [];
  private byWinter: Record<number, Float32Array> = {}; private fields: (Float32Array | undefined)[] = [];
  private g = new Float64Array(GN); private from = new Int32Array(GN); private stamp = new Int32Array(GN); private tick = 0;

  constructor(geo: Geo) {
    for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) {
      const c = z * GW + x; let sum = 0, ok = 0, road = 0, river = 0; const cnt = [0, 0, 0, 0, 0, 0, 0, 0];
      for (let s = 0; s < 4; s++) {
        const v = geo.nav[(z * 2 + (s >> 1)) * NAV_W + x * 2 + (s & 1)], t = v & 15; cnt[t]++;
        if (v & NAV_ROAD) road++; if (v & NAV_RIVER) river++; if (TERRAIN_COST[t] < 99) { ok++; sum += TERRAIN_COST[t]; }
      }
      let best = 0; for (let t = 1; t < 8; t++) if (cnt[t] > cnt[best]) best = t;
      this.terrain[c] = best; this.elev[c] = elevation(geo, x + .5, z + .5);
      if (road) { this.road[c] = 1; this.base[c] = ROAD; } else { this.base[c] = ok >= 2 ? sum / ok : Infinity; if (river && ok) { this.river[c] = 1; if (ok < 2) this.base[c] = 1.6; } }
    }
    for (const r of REGIONS) { const p = project(r.lat, r.lon); this.pos.push(p); const c = cellOf(p.x, p.z); this.cell.push(c); this.base[c] = ROAD; this.road[c] = 1; this.river[c] = 0; if (this.terrain[c] < 2) this.terrain[c] = 2; }
    this.connect(); this.borders();
  }

  /** Dig every settlement out to the road network (Salt Lake City is not an island, whatever it says). */
  private connect() {
    const hub = this.cell[0], tough = Float32Array.from(this.base, v => v < 99 ? v : 40);
    const f = this.flood([hub], tough, null), reach = this.flood([hub], this.base, null);
    for (const c0 of this.cell) { if (reach[c0] < Infinity) continue;
      let c = c0, guard = 0; while (c !== hub && guard++ < 4000) {
        if (!(this.base[c] < 99)) { this.base[c] = 1.4; this.road[c] = 1; }
        let b = c, bv = f[c]; for (let k = 0; k < 8; k++) { const n = this.step(c, k); if (n >= 0 && f[n] < bv) { bv = f[n]; b = n; } }
        if (b === c) break; c = b;
      }
    }
  }
  private step(c: number, k: number) { const x = c % GW + DX[k], z = (c / GW | 0) + DZ[k]; return x < 0 || z < 0 || x >= GW || z >= GH ? -1 : z * GW + x; }
  /** cost of moving between neighbours, Infinity if walled off. Symmetric. */
  private edge(a: number, b: number, k: number, C: Float32Array) {
    const cb = C[b], ca = C[a]; if (!(cb < 999)) return Infinity;
    let e = ((ca < 999 ? ca : 3) + cb) * .5;
    if (k < 4) return this.river[a] !== this.river[b] ? e + RIVER / 2 : e;
    const p = a + DX[k], q = a + DZ[k] * GW; if (!(C[p] < 999) && !(C[q] < 999)) return Infinity;
    e *= 1.41421356; if (this.river[a] !== this.river[b]) e += RIVER / 2; else if (!this.river[a] && this.river[p] && this.river[q]) e += RIVER; return e;
  }
  private wades(a: number, b: number) { if (!this.river[a] && this.river[b]) return true; const dx = b % GW - a % GW, dz = (b / GW | 0) - (a / GW | 0); return !!(dx && dz && !this.river[a] && !this.river[b] && this.river[a + dx] && this.river[a + dz * GW]); }

  /** Dijkstra flood. `owner` (optional) receives the index of the nearest source. */
  private flood(src: number[], C: Float32Array, owner: Uint8Array | null, limit = Infinity) {
    const d = new Float32Array(GN).fill(Infinity); heap.n = 0;
    src.forEach((c, i) => { d[c] = 0; if (owner) owner[c] = i; heap.push(0, c); });
    while (heap.n) { const c = heap.pop(), gc = heap.topKey; if (gc > d[c] + 1e-4 || gc > limit) continue;
      for (let k = 0; k < 8; k++) { const n = this.step(c, k); if (n < 0) continue; const e = d[c] + this.edge(c, n, k, C); if (e < d[n] - 1e-5) { d[n] = e; if (owner) owner[n] = owner[c]; heap.push(e, n); } }
    }
    return d;
  }

  private borders() {
    const C = new Float32Array(GN); for (let c = 0; c < GN; c++) { const t = this.terrain[c]; C[c] = t === 0 && !this.road[c] ? Infinity : t === 1 ? 2.2 : t === 7 ? 4.5 : t === 6 ? 2.6 : t === 5 ? 1.5 : t === 4 ? 1.3 : 1; if (this.river[c]) C[c] += 1.2; }
    const own = this.regionGrid; this.flood(this.cell, C, own);
    const adj = REGIONS.map(() => new Map<number, number>());
    for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) { const c = z * GW + x, a = own[c]; if (a === 255) continue;
      for (const n of [x + 1 < GW ? c + 1 : -1, z + 1 < GH ? c + GW : -1]) if (n >= 0 && own[n] !== 255 && own[n] !== a) { const b = own[n]; adj[a].set(b, (adj[a].get(b) ?? 0) + 1); adj[b].set(a, (adj[b].get(a) ?? 0) + 1); } }
    this.neighbors = adj.map(m => [...m].filter(([, n]) => n >= 3).map(([i]) => i).sort((a, b) => a - b));
  }

  /** 0 summer, 1 shoulder, 2 winter */
  static season(month: number) { return month === 11 || month <= 1 ? 2 : month === 10 || month === 2 ? 1 : 0; }
  costs(season: number): Float32Array {
    if (!season) return this.base;
    return this.byWinter[season] ??= Float32Array.from(this.base, (v, c) => v * (1 + Math.min(1.6, Math.max(0, (this.elev[c] - 1100) / 900)) * (this.road[c] ? .45 : 1) * season * .5));
  }
  passable(c: number) { return this.base[c] < 999; }
  nearestPassable(c: number): number {
    if (this.passable(c)) return c; const x = c % GW, z = c / GW | 0;
    for (let r = 1; r < 40; r++) { let b = -1, bd = 1e9; for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; const X = x + dx, Z = z + dz; if (X < 0 || Z < 0 || X >= GW || Z >= GH) continue; const n = Z * GW + X, d = dx * dx + dz * dz; if (this.passable(n) && d < bd && this.field(0)[n] < Infinity) { bd = d; b = n; } } if (b >= 0) return b; }
    return this.cell[0];
  }
  /** summer travel cost from every cell to a settlement (lazy, cached) */
  field(region: number) { return this.fields[region] ??= this.flood([this.cell[region]], this.base, null); }
  /** summer travel cost between two settlements */
  between(a: number, b: number) { return this.field(b)[this.cell[a]]; }

  /** cells within `mp` of a position */
  flow(from: Vec2, mp: number, season: number): Set<number> {
    const c = this.nearestPassable(cellOf(from.x, from.z)), d = this.flood([c], this.costs(season), null, mp), s = new Set<number>(); for (let i = 0; i < GN; i++) if (d[i] <= mp) s.add(i); return s;
  }
  /** Cheap path to a settlement by walking its distance field downhill. */
  pathToRegion(from: Vec2, region: number, season: number): Path | null {
    const f = this.field(region); let c = this.nearestPassable(cellOf(from.x, from.z)); if (!(f[c] < Infinity)) return null; const cells = [c]; let guard = 0;
    while (c !== this.cell[region] && guard++ < 2000) { let b = -1, bv = Infinity; for (let k = 0; k < 8; k++) { const n = this.step(c, k); if (n < 0) continue; const e = f[n] + this.edge(c, n, k, this.base); if (f[n] < f[c] && e < bv) { bv = e; b = n; } } if (b < 0) return null; cells.push(c = b); }
    return this.finish(cells, from, this.pos[region], season);
  }
  path(from: Vec2, to: Vec2, season: number): Path | null {
    const C = this.costs(season), s = this.nearestPassable(cellOf(from.x, from.z)), tRaw = cellOf(to.x, to.z), t = this.nearestPassable(tRaw), tx = t % GW, tz = t / GW | 0, { g, from: par, stamp } = this, T = ++this.tick;
    const h = (c: number) => { const dx = Math.abs(c % GW - tx), dz = Math.abs((c / GW | 0) - tz); return (Math.max(dx, dz) + .41421356 * Math.min(dx, dz)) * ROAD; };
    heap.n = 0; g[s] = 0; stamp[s] = T; par[s] = -1; heap.push(h(s), s); let found = s === t;
    while (heap.n && !found) { const c = heap.pop(), gc = g[c]; if (heap.topKey > gc + h(c) + 1e-6) continue; if (c === t) { found = true; break; }
      for (let k = 0; k < 8; k++) { const n = this.step(c, k); if (n < 0) continue; const e = gc + this.edge(c, n, k, C); if (e < (stamp[n] === T ? g[n] : Infinity) - 1e-9) { g[n] = e; stamp[n] = T; par[n] = c; heap.push(e + h(n), n); } }
    }
    if (!found) return null; const cells: number[] = []; for (let c = t; c !== -1; c = par[c]) cells.push(c); cells.reverse(); return this.finish(cells, from, t === tRaw ? to : cellPos(t), season);
  }
  /** cells -> smoothed world path with cumulative costs */
  private finish(cells: number[], from: Vec2, to: Vec2, season: number): Path {
    const C = this.costs(season), cost = [0], rivers: number[] = []; let pts = cells.map(cellPos);
    for (let i = 1; i < cells.length; i++) { const a = cells[i - 1], b = cells[i], dx = b % GW - a % GW, dz = (b / GW | 0) - (a / GW | 0); let k = 0; while (DX[k] !== dx || DZ[k] !== dz) k++; cost.push(cost[i - 1] + this.edge(a, b, k, C)); if (this.wades(a, b)) rivers.push(i); }
    pts[0] = { x: from.x, z: from.z };
    if (cells.length === 1) { pts.push({ x: to.x, z: to.z }); cost.push(Math.max(.05, dist(from, to) * Math.min(3, C[cells[0]]))); } else pts[pts.length - 1] = { x: to.x, z: to.z };
    for (let pass = 0; pass < 2; pass++) pts = pts.map((p, i) => { if (!i || i === pts.length - 1) return p; const a = pts[i - 1], b = pts[i + 1], q = { x: a.x * .25 + p.x * .5 + b.x * .25, z: a.z * .25 + p.z * .5 + b.z * .25 }; return this.passable(cellOf(q.x, q.z)) ? q : p; });
    return { pts, cost, rivers };
  }
  regionIndexAt(x: number, z: number) { return x < 0 || z < 0 || x >= GW || z >= GH ? 255 : this.regionGrid[cellOf(x, z)]; }
}
const cache = new WeakMap<Geo, Nav>();
export const navFor = (g: Geo): Nav => { let n = cache.get(g); if (!n) cache.set(g, n = new Nav(g)); return n; };
