/** Collision bits (2 m cells) and flow-field path finding (4 m cells). */
import type { BattleField, WallSeg } from '@/core/types';
import { COST_CELL, COST_N } from './field';

/** ground = cliffs / solid rock / map edge */
export const GROUND = 1, SLOW = 2, WALL = 4, GATE = 8, BUILDING = 16, DEEP = 32;
const HALF = COST_CELL * COST_N / 2;
export const NAV_CELL = 4, NAV_N = COST_N >> 1;
const NN = NAV_N * NAV_N, INF = 65535;
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];

export class Nav {
  /** fine grid: bits per 2 m cell */ pass = new Uint8Array(COST_N * COST_N); wallId = new Int16Array(COST_N * COST_N).fill(-1);
  /** coarse grid: bits per 4 m cell */ np = new Uint8Array(NN); nwall = new Int16Array(NN).fill(-1);
  /** 1 = inside the wall ring */ inside = new Uint8Array(NN);
  /** bumped whenever passability changes */ version = 1;
  private bHead = new Int32Array(256); private eCell = new Int32Array(NN * 8); private eNext = new Int32Array(NN * 8);

  constructor(private field: BattleField) {
    const C = COST_N, f = field;
    for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
      const x = (i + .5) * COST_CELL - HALF, z = (j + .5) * COST_CELL - HALF, c = f.costAt(x, z); let b = c === 2 ? GROUND : c === 1 ? SLOW : 0;
      if (c === 2 && f.waterY !== null && f.heightAt(x, z) < f.waterY - .5 && i > 1 && j > 1 && i < C - 2 && j < C - 2) b = DEEP; this.pass[j * C + i] = b;
    }
    for (const s of f.structures) this.rect(s.x - s.w / 2, s.z - s.d / 2, s.x + s.w / 2, s.z + s.d / 2, k => { this.pass[k] = BUILDING; });
    for (const w of f.walls) this.stampWall(w);
    for (let j = 0; j < NAV_N; j++) for (let i = 0; i < NAV_N; i++) this.coarse(i, j);
    if (f.walls.length) for (let j = 0; j < NAV_N; j++) for (let i = 0; i < NAV_N; i++) { // even-odd test against the ring
      const x = (i + .5) * NAV_CELL - HALF, z = (j + .5) * NAV_CELL - HALF; let c = false; for (const w of f.walls) if ((w.az > z) !== (w.bz > z) && x < (w.bx - w.ax) * (z - w.az) / (w.bz - w.az) + w.ax) c = !c; this.inside[j * NAV_N + i] = c ? 1 : 0;
    }
  }
  private rect(x0: number, z0: number, x1: number, z1: number, f: (k: number) => void) { const C = COST_N; for (let j = Math.max(0, Math.floor((z0 + HALF) / 2)); j <= Math.min(C - 1, Math.floor((z1 + HALF) / 2)); j++) for (let i = Math.max(0, Math.floor((x0 + HALF) / 2)); i <= Math.min(C - 1, Math.floor((x1 + HALF) / 2)); i++) f(j * C + i); }
  private stampWall(w: WallSeg) {
    const L = Math.hypot(w.bx - w.ax, w.bz - w.az), dx = (w.bx - w.ax) / L, dz = (w.bz - w.az) / L;
    for (let t = 0; t <= L; t += .7) for (let o = -1; o <= 1; o += 1) { const k = this.cell(w.ax + dx * t - dz * o, w.az + dz * t + dx * o); if (k < 0 || this.wallId[k] >= 0) continue; this.wallId[k] = w.id; this.pass[k] = (this.pass[k] & ~(WALL | GATE | GROUND | DEEP)) | (w.gate ? GATE : WALL); }
  }
  private coarse(i: number, j: number) {
    const C = COST_N; let g = 0, d = 0, b = 0, s = 0, w = -1, bits = 0;
    for (let q = 0; q < 4; q++) { const k = (j * 2 + (q >> 1)) * C + i * 2 + (q & 1), p = this.pass[k]; if (p & GROUND) g++; if (p & DEEP) d++; if (p & BUILDING) b++; if (p & SLOW) s++; if (p & (WALL | GATE)) { bits |= p & (WALL | GATE); w = this.wallId[k]; } }
    if (bits & WALL) bits = WALL; if (g + d + b >= 2) bits |= g >= d && g >= b ? GROUND : d >= b ? DEEP : BUILDING; if (s >= 2) bits |= SLOW;
    const n = j * NAV_N + i; this.np[n] = bits; this.nwall[n] = w;
  }
  /** Remove a broken segment. Rubble stays slow. */
  breakWall(id: number) {
    const C = COST_N; for (let k = 0; k < this.wallId.length; k++) if (this.wallId[k] === id) { this.wallId[k] = -1; this.pass[k] = (this.pass[k] & ~(WALL | GATE)) | SLOW; this.coarse((k % C) >> 1, ((k / C) | 0) >> 1); }
    this.version++;
  }
  cell(x: number, z: number) { const i = ((x + HALF) / COST_CELL) | 0, j = ((z + HALF) / COST_CELL) | 0; return x < -HALF || z < -HALF || i >= COST_N || j >= COST_N ? -1 : j * COST_N + i; }
  bits(x: number, z: number) { const k = this.cell(x, z); return k < 0 ? GROUND : this.pass[k]; }
  ncell(x: number, z: number) { let i = ((x + HALF) / NAV_CELL) | 0, j = ((z + HALF) / NAV_CELL) | 0; i = i < 0 ? 0 : i >= NAV_N ? NAV_N - 1 : i; j = j < 0 ? 0 : j >= NAV_N ? NAV_N - 1 : j; return j * NAV_N + i; }
  cx(n: number) { return (n % NAV_N + .5) * NAV_CELL - HALF; }
  cz(n: number) { return (((n / NAV_N) | 0) + .5) * NAV_CELL - HALF; }
  isInside(x: number, z: number) { return this.inside[this.ncell(x, z)] === 1; }
  clearLine(x0: number, z0: number, x1: number, z1: number, mask: number) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 3); for (let k = 1; k <= n; k++) { const t = k / n; if (this.np[this.ncell(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)] & mask) return false; } return true;
  }
  /** nearest nav cell centre without `mask` bits (spiral) */
  nearestFree(x: number, z: number, mask: number, out: { x: number; z: number }) {
    const n = this.ncell(x, z); if (!(this.np[n] & mask)) { out.x = x; out.z = z; return out; }
    const ci = n % NAV_N, cj = (n / NAV_N) | 0; let b = -1, bd = 1e9;
    for (let r = 1; r < 30 && b < 0; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const I = ci + i, J = cj + j; if (I < 1 || J < 1 || I >= NAV_N - 1 || J >= NAV_N - 1) continue; const m = J * NAV_N + I; if (this.np[m] & mask) continue; const d = i * i + j * j; if (d < bd) { bd = d; b = m; } }
    if (b >= 0) { out.x = this.cx(b); out.z = this.cz(b); } else { out.x = x; out.z = z; } return out;
  }
  /** Dijkstra from the goal (Dial buckets). gateSoft / wallSoft > 0 lets the route pass through intact gates / walls at that extra cost. Stops a little after reaching `from`. */
  flow(out: Uint16Array, gx: number, gz: number, mask: number, gateSoft: number, wallSoft: number, fx: number, fz: number) {
    const { bHead, eCell, eNext, np } = this; out.fill(INF); bHead.fill(-1); let ec = 0, pending = 0, limit = INF;
    const start = this.ncell(fx, fz), g = this.ncell(gx, gz); out[g] = 0; eCell[0] = g; eNext[0] = -1; bHead[0] = 0; ec = 1; pending = 1;
    for (let d = 0; pending > 0 && d < limit; d++) {
      const b = d & 255;
      while (bHead[b] >= 0) {
        const e = bHead[b]; bHead[b] = eNext[e]; pending--; const c = eCell[e]; if (out[c] !== d) continue; if (c === start) limit = Math.min(limit, d + 70);
        const ci = c % NAV_N, cj = (c / NAV_N) | 0;
        for (let q = 0; q < 8; q++) {
          const i = ci + DX[q], j = cj + DZ[q]; if (i < 0 || j < 0 || i >= NAV_N || j >= NAV_N) continue; const n = j * NAV_N + i, p = np[n]; let cost = q < 4 ? 2 : 3; if (p & SLOW) cost += cost >> 1;
          if (p & mask) { if (p & mask & (GROUND | BUILDING | DEEP)) continue; if (p & GATE & mask) { if (!gateSoft) continue; cost += gateSoft; } else if (p & WALL & mask) { if (!wallSoft) continue; cost += wallSoft; } } else if (p & WALL) cost += 14; // climbing takes a while
          if (q >= 4 && ((np[cj * NAV_N + i] | np[j * NAV_N + ci]) & mask)) continue;
          const nd = d + cost; if (nd < out[n] && ec < eCell.length) { out[n] = nd; eCell[ec] = n; const nb = nd & 255; eNext[ec] = bHead[nb]; bHead[nb] = ec++; pending++; }
        }
      }
    }
  }
  /** neighbour with the lowest distance, or the cell itself */
  next(fl: Uint16Array, c: number, mask: number) {
    let b = c, bd = fl[c]; const ci = c % NAV_N, cj = (c / NAV_N) | 0;
    for (let q = 0; q < 8; q++) { const i = ci + DX[q], j = cj + DZ[q]; if (i < 0 || j < 0 || i >= NAV_N || j >= NAV_N) continue; const n = j * NAV_N + i; if (fl[n] >= bd) continue; if (q >= 4 && ((this.np[cj * NAV_N + i] | this.np[j * NAV_N + ci]) & mask)) continue; b = n; bd = fl[n]; }
    return b;
  }
}
