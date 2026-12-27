/** Tiny low-poly modelling kit. One authoring pass yields both LODs: in the far pass profiles are simplified, segments halved and tiny parts dropped. */
import * as THREE from 'three';
export type RGB = [number, number, number]; export type Col = string | RGB; export type V3 = [number, number, number];
/** per-instance tinting channel, resolved in the vertex shader */
export const M = { Fixed: 0, Skin: 1, Hair: 2, Top: 3, Bottom: 4, Team: 5, Trim: 6, OptGlasses: 7, OptBeard: 8, HairA: 9, HairB: 10, Sparkle: 11, Denim: 12 } as const;
const cache = new Map<string, RGB>(), tc = new THREE.Color();
export function C(c: Col): RGB { if (typeof c !== 'string') return c; let r = cache.get(c); if (!r) { tc.set(c); cache.set(c, r = [tc.r, tc.g, tc.b]); } return r; }
export const mul = (c: Col, k: number): RGB => { const [r, g, b] = C(c); return [r * k, g * k, b * k]; };
export const mix = (a: Col, b: Col, t: number): RGB => { const x = C(a), y = C(b); return [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]; };
export const lite = (c: Col, t = .25) => mix(c, [1, 1, 1], t); export const dark = (c: Col, t = .4) => mul(c, 1 - t);
export const lum = (c: Col) => { const [r, g, b] = C(c); return Math.sqrt(r * .3 + g * .59 + b * .11); };
/** hue-aware accent that stays visible on top of c */
export const contrast = (c: Col): Col => lum(c) > .55 ? '#2a2622' : '#efe6d2';
export type ColArg = Col | Col[] | ((u: number, v: number, i: number, j: number) => Col);
/** ring: [y, rx, rz?, cx?, cz?] */
export type Ring = [number, number, number?, number?, number?];
interface St { bone: number; mask: number; gloss: number; emis: number; flut: number; smooth: number; grad: number; ao: number }
const FONT: Record<string, string> = {
  A: '00 03 14 23 20|02 22', B: '00 04 14 23 12 02|12 21 10 00', C: '23 14 03 01 10 21', D: '00 04 14 23 21 10 00', E: '20 00 04 24|02 12', F: '00 04 24|02 12', G: '24 04 00 20 22 12', H: '00 04|20 24|02 22', I: '10 14', J: '24 21 10 01', K: '00 04|24 02 20', L: '04 00 20', M: '00 04 12 24 20', N: '00 04 20 24', O: '01 03 14 23 21 10 01', P: '00 04 14 23 12 02', Q: '01 03 14 23 21 10 01|11 20', R: '00 04 14 23 12 02|12 20', S: '24 04 02 22 20 00', T: '10 14|04 24', U: '04 01 10 21 24', V: '04 10 24', W: '04 00 12 20 24', X: '00 24|04 20', Y: '04 12 24|12 10', Z: '04 24 00 20',
  '0': '01 03 14 23 21 10 01', '1': '03 14 10', '2': '03 14 23 00 20', '3': '04 24 12 21 10 00', '4': '04 02 22|24 20', '5': '24 04 02 12 21 10 00', '6': '14 03 01 10 21 12 02', '7': '04 24 10', '8': '12 03 14 23 12 01 10 21 12', '9': '22 02 04 24 20', '!': '14 12|10 11', '?': '03 14 23 12 11', '-': '02 22', '+': '02 22|11 13', '%': '00 24', '.': '10 11',
};
export class Builder {
  P: number[] = []; N: number[] = []; K: number[] = []; D: number[] = []; AO: number[] = [];
  st: St = { bone: 0, mask: 0, gloss: 0, emis: 0, flut: 0, smooth: .62, grad: .16, ao: 1 };
  m = new THREE.Matrix4(); private stack: THREE.Matrix4[] = []; private rs = 1; tag = '';
  /** far-pass: drop parts smaller than this */ minSize = .11; tol = .03;
  hi: boolean;
  /** 0 hero close-up, 1 battle mid, 2 far */ constructor(public lod: 0 | 1 | 2) { this.hi = lod === 0; if (lod === 2) { this.minSize = .19; this.tol = .075; } }
  get tris() { return this.P.length / 9; }
  rnd() { this.rs = (this.rs * 16807) % 2147483647; return this.rs / 2147483647; }
  /** scoped state */
  s(o: Partial<St>, f: () => void) { const p = this.st; this.st = { ...p, ...o }; f(); this.st = p; }
  on(bone: number, f: () => void) { this.s({ bone }, f); }
  /** scoped transform (translate, euler XYZ, scale) */
  in(x: number, y: number, z: number, rx: number, ry: number, rz: number, f: () => void, sc: number | V3 = 1) {
    const s = typeof sc === 'number' ? new THREE.Vector3(sc, sc, sc) : new THREE.Vector3(...sc);
    this.stack.push(this.m); this.m = this.m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), s)); f(); this.m = this.stack.pop()!;
  }
  det(f: () => void) { if (this.hi) f(); }
  /** barrel along +Z: rings [z, rx, ry, cy?]. u=0 is the belly */
  barrel(r: [number, number, number, number?][], seg: number, col: ColArg, o: { sq?: number; cap?: boolean | [boolean, boolean] } = {}) { this.in(0, 0, 0, Math.PI / 2, 0, 0, () => this.lathe(r.map(([z, x, y, c = 0]) => [z, x, y, 0, -c] as Ring), seg, col, o)); }
  /** core: indexed verts to faceted-soft triangles */
  mesh(V: number[], F: number[], col: (f: number, v: number) => RGB, flutAt?: (v: number) => number) {
    const n = V.length / 3, W = new Float32Array(V.length), e = this.m.elements, st = this.st; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < n; i++) {
      const a = V[i * 3], b = V[i * 3 + 1], c = V[i * 3 + 2], x = e[0] * a + e[4] * b + e[8] * c + e[12], y = e[1] * a + e[5] * b + e[9] * c + e[13], z = e[2] * a + e[6] * b + e[10] * c + e[14];
      W[i * 3] = x; W[i * 3 + 1] = y; W[i * 3 + 2] = z; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    }
    if (!this.hi && Math.max(x1 - x0, y1 - y0, z1 - z0) < this.minSize) return;
    const S = new Float32Array(V.length), nf = F.length / 3, FN = new Float32Array(F.length);
    for (let f = 0; f < nf; f++) {
      const a = F[f * 3] * 3, b = F[f * 3 + 1] * 3, c = F[f * 3 + 2] * 3, ux = W[b] - W[a], uy = W[b + 1] - W[a + 1], uz = W[b + 2] - W[a + 2], vx = W[c] - W[a], vy = W[c + 1] - W[a + 1], vz = W[c + 2] - W[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); if (l < 1e-9) continue;
      for (const i of [a, b, c]) { S[i] += nx; S[i + 1] += ny; S[i + 2] += nz; } FN[f * 3] = nx / l; FN[f * 3 + 1] = ny / l; FN[f * 3 + 2] = nz / l;
    }
    const dy = Math.max(y1 - y0, .02), sm = this.hi ? st.smooth : Math.max(st.smooth, .75);
    for (let f = 0; f < nf; f++) {
      const nx = FN[f * 3], ny = FN[f * 3 + 1], nz = FN[f * 3 + 2]; if (nx === 0 && ny === 0 && nz === 0) continue; const j = 1 + (this.rnd() - .5) * .07;
      for (let k = 0; k < 3; k++) {
        const v = F[f * 3 + k], i = v * 3; let sx = S[i], sy = S[i + 1], sz = S[i + 2]; const l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
        const d = sx * nx + sy * ny + sz * nz, w = d > .55 ? sm : 0; let ax = nx + (sx - nx) * w, ay = ny + (sy - ny) * w, az = nz + (sz - nz) * w; const q = Math.hypot(ax, ay, az) || 1; ax /= q; ay /= q; az /= q;
        this.P.push(W[i], W[i + 1], W[i + 2]); this.N.push(ax, ay, az);
        const g = (1 - st.grad + st.grad * 1.35 * ((W[i + 1] - y0) / dy)) * j, c = col(f, v); this.K.push(c[0] * g, c[1] * g, c[2] * g);
        this.D.push(st.bone, st.mask, st.emis > 0 ? 128 + Math.min(127, Math.round(st.emis * 127)) : Math.round(Math.min(1, st.gloss) * 127), Math.round(255 * Math.min(1, flutAt ? flutAt(v) : st.flut))); this.AO.push(st.ao);
      }
    }
  }
  seg(n: number) { return this.hi ? n : this.lod === 1 ? Math.max(4, Math.min(8, Math.round(n * .62))) : Math.max(3, Math.min(5, Math.round(n * .38))); }
  /** Surface of revolution along Y with elliptical / squarish rings. a=0 faces +Z. */
  lathe(rings: Ring[], seg: number, col: ColArg, o: { sq?: number; ph?: number; cap?: boolean | [boolean, boolean]; arc?: [number, number] } = {}) {
    const isArr = Array.isArray(col) && typeof col[0] !== 'number'; let ki = rings.map((_, i) => i); if (!this.hi && rings.length > 3 && this.tol > 0) { const k = simplify(rings, this.tol); if (isArr && (col as Col[]).length === rings.length) col = (col as Col[]).filter((_, i) => k.has(i)); rings = rings.filter((_, i) => k.has(i)); ki = ki.filter(i => k.has(i)); } seg = o.arc ? (this.hi ? seg : Math.max(3, Math.round(seg * (this.lod === 1 ? .6 : .35)))) : this.seg(seg);
    const V: number[] = [], F: number[] = [], nr = rings.length, ph = o.ph ?? 0, ex = 2 / (o.sq ?? 2), arc = o.arc, sn = arc ? seg + 1 : seg;
    const fat = this.hi || arc ? 1 : Math.sqrt(Math.PI / (seg / 2 * Math.sin(2 * Math.PI / seg))) ** .85;
    for (const [y, rx0, rz0 = rx0, cx = 0, cz = 0] of rings) for (let j = 0; j < sn; j++) { const rx = rx0 * fat, rz = rz0 * fat;
      const a = arc ? arc[0] + (arc[1] - arc[0]) * j / seg : ph + j / seg * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      V.push(cx + rx * Math.sign(s) * Math.abs(s) ** ex, y, cz + rz * Math.sign(c) * Math.abs(c) ** ex);
    }
    const fc: [number, number][] = [];
    for (let i = 0; i < nr - 1; i++) for (let j = 0; j < seg; j++) { const a = i * sn + j, b = i * sn + (j + 1) % sn, c = a + sn, d = b + sn; F.push(a, b, d, a, d, c); fc.push([i, j], [i, j]); }
    if (!arc) { const cp = o.cap ?? true, c0 = Array.isArray(cp) ? cp[0] : cp, c1 = Array.isArray(cp) ? cp[1] : cp;
      for (const [on, r] of [[c0, 0], [c1, nr - 1]] as [boolean, number][]) if (on && Math.max(rings[r][1], rings[r][2] ?? rings[r][1]) > (this.lod === 2 ? .085 : .004)) { const [y, , , cx = 0, cz = 0] = rings[r], ci = V.length / 3; V.push(cx, y, cz); for (let j = 0; j < seg; j++) { const a = r * sn + j, b = r * sn + (j + 1) % sn; if (r) F.push(a, b, ci); else F.push(b, a, ci); fc.push([Math.min(r, nr - 2), j]); fc.length = F.length / 3; } } }
    const fn = typeof col === 'function' ? col : null, arr = Array.isArray(col) && typeof col[0] !== 'number' ? col as Col[] : null, one = fn || arr ? null : C(col as Col), cc = arr?.map(C);
    this.mesh(V, F, (f, v) => { if (one) return one; if (cc) return cc[Math.min(cc.length - 1, Math.floor(v / sn) >= nr ? (v === nr * sn && o.cap !== false && !(Array.isArray(o.cap) && !o.cap[0]) ? 0 : cc.length - 1) : Math.floor(v / sn))]; const [i, j] = fc[f]; return C(fn!((j + .5) / seg, nr > 2 ? i / (nr - 2) : 0, ki[i], j)); });
  }
  ball(r: number | V3, col: ColArg, seg = 8, rings = 5, o: { sq?: number } = {}) { const [x, y, z] = typeof r === 'number' ? [r, r, r] : r; const R: Ring[] = [], n = this.hi ? rings : this.lod === 1 ? Math.max(3, Math.round(rings * .6)) : 3; for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * i / n; R.push([Math.sin(a) * y, Math.cos(a) * x, Math.cos(a) * z]); } R[0][1] = R[0][2] = R[n][1] = R[n][2] = .001; const t = this.tol; this.tol = 0; this.lathe(R, seg, col, o); this.tol = t; }
  /** cylinder from y=0 to y=h */
  cyl(r0: number, r1: number, h: number, col: ColArg, seg = 8, o: { ph?: number; cap?: boolean | [boolean, boolean] } = {}) { this.lathe([[0, r0], [h, r1]], seg, col, o); }
  /** soft limb: capsule-ish from y=0 down to y=-h */
  limb(r0: number, r1: number, h: number, col: ColArg, seg = 8, bulge = 0, sq = 2.3) { const e0 = r0 * .75, e1 = r1 * .75; this.lathe([[-h - e1, r1 * .5], [-h, r1], [-h * .45, (r0 + r1) / 2 + bulge], [0, r0], [e0, r0 * .55]], seg, col, { sq }); }
  /** chamfered box centred at origin; tx/tz taper the top */
  box(w: number, h: number, d: number, col: Col | ((face: number) => Col), bev = 0, tx = 1, tz = 1) {
    const x = w / 2, y = h / 2, z = d / 2, F: number[] = [], V: number[] = [], q = (a: number, b: number, c: number, e: number) => F.push(a, b, c, a, c, e); bev = Math.min(bev, x * .9, y * .9, z * .9);
    const fc: number[] = [];
    if (!this.hi || bev <= 0) {
      for (const sy of [-1, 1]) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) V.push(sx * x * (sy > 0 ? tx : 1), sy * y, sz * z * (sy > 0 ? tz : 1));
      q(3, 2, 6, 7); q(1, 0, 4, 5); q(2, 1, 5, 6); q(0, 3, 7, 4); q(4, 7, 6, 5); q(0, 1, 2, 3); for (let i = 0; i < 12; i++) fc.push(i >> 1);
      // split verts per face so box edges stay crisp
      const V2: number[] = [], F2: number[] = []; for (let i = 0; i < F.length; i++) { V2.push(V[F[i] * 3], V[F[i] * 3 + 1], V[F[i] * 3 + 2]); F2.push(i); }
      this.mesh(V2, F2, f => C(typeof col === 'function' ? col(fc[f]) : col)); return;
    }
    // 8 corners x 3 inset points
    const id = (sx: number, sy: number, sz: number, a: number) => ((sx > 0 ? 1 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 4 : 0)) * 3 + a;
    for (const sz of [-1, 1]) for (const sy of [-1, 1]) for (const sx of [-1, 1]) for (let a = 0; a < 3; a++) { const px = x - (a === 0 ? 0 : bev), py = y - (a === 1 ? 0 : bev), pz = z - (a === 2 ? 0 : bev); V.push(sx * px * (sy > 0 ? tx : 1), sy * py, sz * pz * (sy > 0 ? tz : 1)); }
    const Q = (a: number, b: number, c: number, e: number, f: number) => { q(a, b, c, e); fc.push(f, f); };
    for (const s of [1, -1]) { Q(id(-1, -1, s, 2), id(1, -1, s, 2), id(1, 1, s, 2), id(-1, 1, s, 2), s > 0 ? 0 : 1); Q(id(s, -1, -1, 0), id(s, 1, -1, 0), id(s, 1, 1, 0), id(s, -1, 1, 0), s > 0 ? 2 : 3); Q(id(-1, s, -1, 1), id(-1, s, 1, 1), id(1, s, 1, 1), id(1, s, -1, 1), s > 0 ? 4 : 5); }
    for (const s of [1, -1]) for (const t of [1, -1]) { Q(id(-1, s, t, 1), id(1, s, t, 1), id(1, s, t, 2), id(-1, s, t, 2), s > 0 ? 4 : t > 0 ? 0 : 1); Q(id(s, -1, t, 0), id(s, 1, t, 0), id(s, 1, t, 2), id(s, -1, t, 2), t > 0 ? 0 : 1); Q(id(s, t, -1, 0), id(s, t, 1, 0), id(s, t, 1, 1), id(s, t, -1, 1), t > 0 ? 4 : 5); }
    for (const a of [1, -1]) for (const c of [1, -1]) for (const d2 of [1, -1]) { F.push(id(a, c, d2, 0), id(a, c, d2, 1), id(a, c, d2, 2)); fc.push(c > 0 ? 4 : 5); }
    // fix winding: outward from centre
    for (let f = 0; f < F.length; f += 3) { const a = F[f] * 3, b = F[f + 1] * 3, c = F[f + 2] * 3, ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2]; if ((uy * vz - uz * vy) * (V[a] + V[b] + V[c]) + (uz * vx - ux * vz) * (V[a + 1] + V[b + 1] + V[c + 1]) + (ux * vy - uy * vx) * (V[a + 2] + V[b + 2] + V[c + 2]) < 0) { const t = F[f + 1]; F[f + 1] = F[f + 2]; F[f + 2] = t; } }
    this.mesh(V, F, f => C(typeof col === 'function' ? col(fc[f] ?? 0) : col));
  }
  /** swept tube through points */
  tube(pts: V3[], r: number | ((t: number) => number), col: ColArg, seg = 6, closed = false) {
    if (!this.hi && pts.length > 3 && !closed) pts = simplifyPts(pts, this.tol * 1.4); if (!this.hi && closed && pts.length > 8) pts = pts.filter((_, i) => i % 2 === 0);
    const n = pts.length, rf = typeof r === 'function' ? r : () => r as number, V: number[] = [], F: number[] = []; seg = this.hi ? seg : this.lod === 1 ? Math.min(4, seg) : 3;
    const up = new THREE.Vector3(), t = new THREE.Vector3(), a = new THREE.Vector3(), c = new THREE.Vector3(), nrm = new THREE.Vector3(), bi = new THREE.Vector3(); let first = true;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q0 = pts[closed ? (i + n - 1) % n : Math.max(0, i - 1)], q1 = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]; t.set(q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]).normalize();
      if (first) { up.set(Math.abs(t.y) > .9 ? 1 : 0, Math.abs(t.y) > .9 ? 0 : 1, 0); first = false; } nrm.copy(up).addScaledVector(t, -up.dot(t)).normalize(); up.copy(nrm); bi.crossVectors(t, nrm); const R = rf(i / Math.max(1, n - 1));
      for (let j = 0; j < seg; j++) { const an = j / seg * Math.PI * 2; a.copy(nrm).multiplyScalar(Math.cos(an) * R); c.copy(bi).multiplyScalar(Math.sin(an) * R).add(a); V.push(p[0] + c.x, p[1] + c.y, p[2] + c.z); }
    }
    const ns = closed ? n : n - 1, fc: number[] = []; for (let i = 0; i < ns; i++) for (let j = 0; j < seg; j++) { const A = i * seg + j, B = i * seg + (j + 1) % seg, i2 = (i + 1) % n, D = i2 * seg + (j + 1) % seg, E = i2 * seg + j; F.push(A, B, D, A, D, E); fc.push(i, i); }
    if (!closed && this.lod < 2) for (const i of [0, n - 1]) { const ci = V.length / 3; V.push(...pts[i]); for (let j = 0; j < seg; j++) { const A = i * seg + j, B = i * seg + (j + 1) % seg; if (i) F.push(A, B, ci); else F.push(B, A, ci); fc.push(Math.min(i, n - 2)); } }
    const fn = typeof col === 'function' ? col : null, arr = Array.isArray(col) && typeof col[0] !== 'number' ? col as Col[] : null, one = fn || arr ? null : C(col as Col);
    this.mesh(V, F, (f, v) => one ?? (arr ? C(arr[Math.min(arr.length - 1, Math.floor(v / seg))]) : C(fn!(0, fc[f] / Math.max(1, ns - 1), fc[f], 0))));
  }
  /** straight rod between two points */
  rod(a: V3, b: V3, r: number, col: Col, seg = 6, r2 = r) { this.tube([a, b], t => r + (r2 - r) * t, col, seg); }
  /** wheel-like ring around the X axis */
  torus(R: number, r: number, col: ColArg, sR = 14, sr = 6, squash = 1) { const p: V3[] = []; if (!this.hi) { this.in(0, 0, 0, 0, 0, Math.PI / 2, () => { this.lathe([[-r * squash, R + r * .7], [r * squash, R + r * .7]], 7, Array.isArray(col) && typeof col[0] !== 'number' ? (col as Col[])[0] : typeof col === 'function' ? col(0, 0, 0, 0) : col as Col); }); return; } for (let i = 0; i < sR; i++) { const a = i / sR * Math.PI * 2; p.push([0, Math.cos(a) * R, Math.sin(a) * R]); } this.in(0, 0, 0, 0, 0, 0, () => this.tube(p, r, col, sr, true), [squash, 1, 1]); }
  /** ring in the XY plane */
  torusZ(R: number, r: number, col: Col, n = 10) { if (!this.hi && R < .1) return; this.tube(Array.from({ length: n }, (_, i) => [Math.cos(i / n * Math.PI * 2) * R, Math.sin(i / n * Math.PI * 2) * R, 0] as V3), r, col, 4, true); }
  /** polygon in XY extruded along Z, centred */
  plate(poly: [number, number][], depth: number, col: Col, side: Col = mul(col, .8), hole?: [number, number][]) {
    const pts = poly.map(p => new THREE.Vector2(p[0], p[1])); if (THREE.ShapeUtils.isClockWise(pts)) pts.reverse(); const holes = hole ? [hole.map(p => new THREE.Vector2(p[0], p[1]))] : []; const tr = THREE.ShapeUtils.triangulateShape(pts, holes), all = [...pts, ...holes.flat()], n = all.length, V: number[] = [], F: number[] = [], z = depth / 2;
    for (const p of all) V.push(p.x, p.y, z); for (const p of all) V.push(p.x, p.y, -z); for (const [a, b, c] of tr) { F.push(a, b, c, c + n, b + n, a + n); } const nf = F.length / 3;
    const loop = (L: THREE.Vector2[]) => { for (let i = 0; i < L.length; i++) { const p = L[i], q = L[(i + 1) % L.length], k = V.length / 3; V.push(p.x, p.y, -z, q.x, q.y, -z, q.x, q.y, z, p.x, p.y, z); F.push(k, k + 1, k + 2, k, k + 2, k + 3); } }; if (depth > .001) { loop(pts); holes.forEach(loop); }
    const c = C(col), s = C(side); this.mesh(V, F, f => f < nf ? c : s);
  }
  /** parametric cloth; flut = flutter weight by v */
  sheet(nu: number, nv: number, fn: (u: number, v: number) => V3, col: (u: number, v: number) => Col, flut = 0) {
    if (!this.hi) { const q = this.lod === 1 ? .5 : .25; nu = Math.max(this.lod === 1 ? 2 : 1, Math.round(nu * q)); nv = Math.max(1, Math.round(nv * q)); } const V: number[] = [], F: number[] = [], fc: Col[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) V.push(...fn(i / nu, j / nv)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; F.push(a, c, d, a, d, b); const k = col((i + .5) / nu, (j + .5) / nv); fc.push(k, k); }
    this.mesh(V, F, f => C(fc[f]), flut ? v => flut * Math.floor(v / (nu + 1)) / nv : undefined);
  }
  /** stroke text in the XY plane, facing +Z, centred. size = cap height */
  text(str: string, size: number, col: Col, weight = .62) {
    if (!this.hi) return; const u = size / 4, adv = 2.9, w = (str.length * adv - .9) * u; let x = -w / 2; const V: number[] = [], F: number[] = [];
    for (const ch of str) { for (const s of (FONT[ch] ?? '').split('|')) { const p = s.trim().split(' ').filter(Boolean).map(q => [x + +q[0] * u, (+q[1] - 2) * u]); for (let i = 0; i < p.length - 1; i++) { const [ax, ay] = p[i], [bx, by] = p[i + 1], l = Math.hypot(bx - ax, by - ay) || 1, dx = (bx - ax) / l * u * weight * .5, dy = (by - ay) / l * u * weight * .5, k = V.length / 3; V.push(ax - dx + dy, ay - dy - dx, 0, bx + dx + dy, by + dy - dx, 0, bx + dx - dy, by + dy + dx, 0, ax - dx - dy, ay - dy + dx, 0); F.push(k, k + 1, k + 2, k, k + 2, k + 3); } } x += adv * u; }
    const c = C(col); this.s({ grad: 0, ao: 0 }, () => this.mesh(V, F, () => c));
  }
  /** mirror a construction across x: f(+1) then f(-1) */
  both(f: (s: 1 | -1) => void) { f(1); f(-1); }
  /** voxel ambient occlusion in the reference pose, then pack */
  finish(rest: THREE.Matrix4[], aoScale = 1): THREE.BufferGeometry {
    const n = this.P.length / 3, W = new Float32Array(n * 3), WN = new Float32Array(n * 3), v = new THREE.Vector3(); let box = new THREE.Box3();
    for (let i = 0; i < n; i++) { const m = rest[this.D[i * 4]] ?? rest[0]; v.set(this.P[i * 3], this.P[i * 3 + 1], this.P[i * 3 + 2]).applyMatrix4(m); W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z; box.expandByPoint(v); v.set(this.N[i * 3], this.N[i * 3 + 1], this.N[i * 3 + 2]).transformDirection(m); WN[i * 3] = v.x; WN[i * 3 + 1] = v.y; WN[i * 3 + 2] = v.z; }
    const size = box.getSize(new THREE.Vector3()), cs = Math.max(.035, Math.max(size.x, size.y, size.z) / 74), nx = Math.ceil(size.x / cs) + 3, ny = Math.ceil(size.y / cs) + 3, nz = Math.ceil(size.z / cs) + 3, vox = new Uint8Array(nx * ny * nz), o = box.min, at = (x: number, y: number, z: number) => { const i = ((x - o.x) / cs + 1) | 0, j = ((y - o.y) / cs + 1) | 0, k = ((z - o.z) / cs + 1) | 0; return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : i + nx * (j + ny * k); };
    if (this.lod < 2) for (let f = 0; f < n; f += 3) { if (this.AO[f] < 1) continue; const a = f * 3, L = Math.max(Math.hypot(W[a + 3] - W[a], W[a + 4] - W[a + 1], W[a + 5] - W[a + 2]), Math.hypot(W[a + 6] - W[a], W[a + 7] - W[a + 1], W[a + 8] - W[a + 2]), Math.hypot(W[a + 6] - W[a + 3], W[a + 7] - W[a + 4], W[a + 8] - W[a + 5])), k = Math.min(24, Math.ceil(L / cs * 1.4)); for (let i = 0; i <= k; i++) for (let j = 0; j <= k - i; j++) { const p = i / k, q = j / k, r = 1 - p - q, id = at(W[a] * r + W[a + 3] * p + W[a + 6] * q, W[a + 1] * r + W[a + 4] * p + W[a + 7] * q, W[a + 2] * r + W[a + 5] * p + W[a + 8] * q); if (id >= 0) vox[id] = 1; } }
    const dirs: V3[] = []; for (let i = 0; i < 14; i++) { const y = 1 - (i + .5) / 7, r = Math.sqrt(1 - y * y), a = i * 2.39996; dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
    const pos = new Float32Array(this.P), nor = new Int8Array(n * 4), col = new Uint8Array(n * 4), dat = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = W[i * 3], y = W[i * 3 + 1], z = W[i * 3 + 2], ax = WN[i * 3], ay = WN[i * 3 + 1], az = WN[i * 3 + 2]; let occ = 0, tot = 0;
      if (this.lod < 2 && this.AO[i] > 0) for (const [dx, dy, dz] of dirs) { const d = dx * ax + dy * ay + dz * az; if (d < .25) continue; tot += d; for (const s of [1.9, 3.1, 4.8]) { const id = at(x + ax * cs * .7 + dx * cs * s, y + ay * cs * .7 + dy * cs * s, z + az * cs * .7 + dz * cs * s); if (id >= 0 && vox[id]) { occ += d * (1.25 - s * .16); break; } } }
      const ground = Math.min(1, .72 + y * 1.4), k = (1 - .62 * aoScale * (tot ? occ / tot : .12)) * (.86 + .14 * ay) * ground * 1.06;
      for (let c = 0; c < 3; c++) { col[i * 4 + c] = Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, this.K[i * 3 + c] * k)))); nor[i * 4 + c] = Math.round(this.N[i * 3 + c] * 127); }
    }
    dat.set(this.D); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aDat', new THREE.BufferAttribute(dat, 4)); box = box.clone(); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); return g;
  }
}
/** drop profile rings that barely change the silhouette */
function simplify(r: Ring[], tol: number): Set<number> {
  const keep = new Set([0, r.length - 1]), go = (a: number, b: number) => { let m = tol, k = -1; for (let i = a + 1; i < b; i++) { const t = (r[i][0] - r[a][0]) / ((r[b][0] - r[a][0]) || 1), L = (q: number) => { const A = r[a][q] ?? (q === 2 ? r[a][1] : 0), B = r[b][q] ?? (q === 2 ? r[b][1] : 0), X = r[i][q] ?? (q === 2 ? r[i][1] : 0); return Math.abs(X - (A + (B - A) * t)); }; const d = Math.max(L(1), L(2), L(3), L(4)) + (t < 0 || t > 1 ? 1 : 0); if (d > m) { m = d; k = i; } } if (k > 0) { keep.add(k); go(a, k); go(k, b); } }; go(0, r.length - 1); return keep;
}
function simplifyPts(p: V3[], tol: number): V3[] {
  const keep = new Set([0, p.length - 1]), go = (a: number, b: number) => { let m = tol, k = -1; const A = p[a], B = p[b], L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) || 1; for (let i = a + 1; i < b; i++) { const q = p[i], t = Math.max(0, Math.min(1, ((q[0] - A[0]) * (B[0] - A[0]) + (q[1] - A[1]) * (B[1] - A[1]) + (q[2] - A[2]) * (B[2] - A[2])) / (L * L))), d = Math.hypot(q[0] - A[0] - (B[0] - A[0]) * t, q[1] - A[1] - (B[1] - A[1]) * t, q[2] - A[2] - (B[2] - A[2]) * t); if (d > m) { m = d; k = i; } } if (k > 0) { keep.add(k); go(a, k); go(k, b); } }; go(0, p.length - 1); return p.filter((_, i) => keep.has(i));
}
export { FONT };
