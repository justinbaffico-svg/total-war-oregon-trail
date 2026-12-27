import * as THREE from 'three';
import { RNG } from '@/core/rng';
/** Tiny flat-shaded geometry builder: everything ends up as one non-indexed, vertex-coloured BufferGeometry. */
export type V3 = [number, number, number];
export type C = string | V3;
const cache = new Map<string, V3>(), tc = new THREE.Color();
/** any colour → linear rgb triple */
export function rgb(c: C): V3 { if (typeof c !== 'string') return c; let v = cache.get(c); if (!v) { tc.set(c); v = [tc.r, tc.g, tc.b]; cache.set(c, v); } return v; }
export const mix = (a: C, b: C, t: number): V3 => { const p = rgb(a), q = rgb(b); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; };
export const shade = (a: C, f: number): V3 => { const p = rgb(a); return [p[0] * f, p[1] * f, p[2] * f]; };
/** glow attribute encoding: 0 none · (0,.5] window that lights warm at night · (.5,1) neon tinted by its own colour · 1 fire/always on */
export const WIN = .5, DIM = .28, NEON = .9, FIRE = 1;
export interface BoxO { ry?: number; rx?: number; rz?: number; /** top scale */ t?: number; tx?: number; tz?: number; /** chamfer */ b?: number; bot?: boolean; noTop?: boolean; top?: C; g?: number; s?: number }
const PI = Math.PI;
/* 3×5 pixel font, rows top→bottom, 3 bits each */
const F: Record<string, string> = { A: '25755', B: '65656', C: '34443', D: '65556', E: '74647', F: '74644', G: '34553', H: '55755', I: '72227', J: '11152', K: '55655', L: '44447', M: '57755', N: '65555', O: '25552', P: '65644', Q: '25563', R: '65655', S: '34216', T: '72222', U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222', Z: '71247', '0': '75557', '1': '26227', '2': '61247', '3': '61216', '4': '55711', '5': '74616', '6': '34757', '7': '71122', '8': '75757', '9': '75716', '!': '22202', '?': '61202', '-': '00700', '.': '00002', '$': '36763', '%': '51245', '+': '02720', "'": '22000', '/': '11244', ':': '02020', '*': '52725', '&': '25253' };
/** wider glyphs: [width, rows…] */
const F2: Record<string, number[]> = { N: [4, 9, 13, 11, 9, 9], M: [5, 17, 27, 21, 17, 17], W: [5, 17, 17, 21, 27, 17] };
/** text width in fifths of the letter height */
export const textUnits = (s: string) => { let n = -1; for (const c of s.toUpperCase()) n += (F2[c]?.[0] ?? 3) + 1; return n; };

export class Kit {
  P: number[] = []; N: number[] = []; K: number[] = []; G: number[] = []; S: number[] = [];
  private m = new THREE.Matrix4(); private st: THREE.Matrix4[] = []; private flip = false;
  r: RNG; /** current glow / sway for emitted faces */ g = 0; s = 0; /** per-face brightness jitter */ jit = .05;
  constructor(seed = 1) { this.r = new RNG((seed * 2654435761) >>> 0 || 1); }
  /** first triangle of every primitive, so whole parts can be culled for miniatures */ B: number[] = []; private nest = 0;
  mark() { if (!this.nest) this.B.push(this.P.length / 9); }
  /** group several primitives as one part (culled together or not at all) */
  part(fn: () => void) { this.mark(); this.nest++; fn(); this.nest--; return this; }
  /** widest lettering allowed, metres */ maxText = 0;
  get tris() { return this.P.length / 9; }
  /** run fn in a child frame */
  at(x: number, y: number, z: number, ry: number, fn: () => void, sc: number | V3 = 1, rx = 0, rz = 0) {
    this.st.push(this.m.clone());
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), s = typeof sc === 'number' ? new THREE.Vector3(sc, sc, sc) : new THREE.Vector3(...sc);
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, s)); this.flip = this.m.determinant() < 0; fn(); this.m = this.st.pop()!; this.flip = this.m.determinant() < 0; return this;
  }
  /** wall-local frame: i 0:+z 1:+x 2:-z 3:-x; local x runs along the wall, +z is outward, y=0 at base */
  side(i: number, w: number, d: number, fn: (lw: number) => void, y = 0) { const odd = i % 2 === 1, a = i * PI / 2, r = (odd ? w : d) / 2; return this.at(Math.sin(a) * r, y, Math.cos(a) * r, a, () => fn(odd ? d : w)); }
  glow(g: number, fn: () => void) { const o = this.g; this.g = g; fn(); this.g = o; return this; }
  sway(s: number, fn: () => void) { const o = this.s; this.s = s; fn(); this.s = o; return this; }
  pick<T>(a: readonly T[]): T { return this.r.pick(a); }
  /** convex polygon, counter-clockwise seen from outside. cols = optional per-vertex colours, sw = per-vertex sway */
  face(p: V3[], c: C, cols?: C[], sw?: number[], g = this.g) {
    const e = this.m.elements, q: V3[] = p.map(v => [e[0] * v[0] + e[4] * v[1] + e[8] * v[2] + e[12], e[1] * v[0] + e[5] * v[1] + e[9] * v[2] + e[13], e[2] * v[0] + e[6] * v[1] + e[10] * v[2] + e[14]]);
    const j = 1 + (this.r.next() - .5) * 2 * this.jit, base = rgb(c), n = q.length;
    for (let i = 1; i < n - 1; i++) {
      const ia = 0, ib = this.flip ? i + 1 : i, ic = this.flip ? i : i + 1, a = q[ia], b = q[ib], d = q[ic];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-12) continue; nx /= l; ny /= l; nz /= l;
      for (const k of [ia, ib, ic]) { const v = q[k], cl = cols ? rgb(cols[k]) : base; this.P.push(v[0], v[1], v[2]); this.N.push(nx, ny, nz); this.K.push(cl[0] * j, cl[1] * j, cl[2] * j); this.G.push(g); this.S.push(sw ? sw[k] : this.s); }
    }
  }
  /** double-sided polygon */
  sheet(p: V3[], c: C, back: C = c, sw?: number[], g = this.g) { this.mark(); this.face(p, c, undefined, sw, g); this.face([...p].reverse(), back, undefined, sw && [...sw].reverse(), g); }
  /** box: x,z centre, y base */
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: C, o: BoxO = {}) {
    if (o.ry || o.rx || o.rz) { const { ry = 0, rx = 0, rz = 0, ...rest } = o; this.at(x, y, z, ry, () => this.box(0, 0, 0, w, h, d, c, rest), 1, rx, rz); return this; }
    this.mark(); const og = this.g, os = this.s; if (o.g !== undefined) this.g = o.g; if (o.s !== undefined) this.s = o.s;
    const a = w / 2, b = d / 2, ta = a * (o.tx ?? o.t ?? 1), tb = b * (o.tz ?? o.t ?? 1), ct = o.top ?? c;
    if (o.b) {
      const e = Math.min(o.b, a * .9, b * .9, h * .45), ring = (hx: number, hz: number, yy: number, k: number): V3[] => [[x - hx + k, yy, z + hz], [x + hx - k, yy, z + hz], [x + hx, yy, z + hz - k], [x + hx, yy, z - hz + k], [x + hx - k, yy, z - hz], [x - hx + k, yy, z - hz], [x - hx, yy, z - hz + k], [x - hx, yy, z + hz - k]];
      const f = (h - e) / h, r0 = ring(a, b, y, e), r1 = ring(a + (ta - a) * f, b + (tb - b) * f, y + h - e, e), r2 = ring(ta - e, tb - e, y + h, e * .4);
      for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; this.face([r0[i], r0[j], r1[j], r1[i]], c); this.face([r1[i], r1[j], r2[j], r2[i]], mix(c, ct, .5)); }
      this.face(r2, ct); if (o.bot) this.face([...r0].reverse(), c);
    } else {
      const v: V3[] = [[x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], [x - a, y, z - b], [x - ta, y + h, z + tb], [x + ta, y + h, z + tb], [x + ta, y + h, z - tb], [x - ta, y + h, z - tb]];
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.face([v[i], v[j], v[j + 4], v[i + 4]], c); }
      if (!o.noTop) this.face([v[4], v[5], v[6], v[7]], ct); if (o.bot) this.face([v[3], v[2], v[1], v[0]], c);
    }
    this.g = og; this.s = os; return this;
  }
  /** vertical (tapered) cylinder with base at y */
  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, c: C, n = 8, o: { cap?: C | false; bot?: boolean; a?: number; open?: boolean } = {}) {
    this.mark(); const a0 = o.a ?? PI / n, p = (r: number, yy: number, i: number): V3 => [x + Math.sin(a0 + i / n * 2 * PI) * r, yy, z + Math.cos(a0 + i / n * 2 * PI) * r];
    for (let i = 0; i < n; i++) { if (r1 < 1e-4) this.face([p(r0, y, i), p(r0, y, i + 1), [x, y + h, z]], c); else if (r0 < 1e-4) this.face([[x, y, z], p(r1, y + h, i + 1), p(r1, y + h, i)], c); else this.face([p(r0, y, i), p(r0, y, i + 1), p(r1, y + h, i + 1), p(r1, y + h, i)], c); if (o.open && r1 > 1e-4) this.face([p(r0, y, i + 1), p(r0, y, i), p(r1, y + h, i), p(r1, y + h, i + 1)], shade(c, .6)); }
    if (r1 > 1e-4 && o.cap !== false && !o.open) this.face(Array.from({ length: n }, (_, i) => p(r1, y + h, i)), o.cap || c);
    if (o.bot && r0 > 1e-4) this.face(Array.from({ length: n }, (_, i) => p(r0, y, n - i)), c);
    return this;
  }
  /** surface of revolution; prof = [radius, y][] bottom → top. col may vary per band */
  lathe(x: number, z: number, prof: [number, number][], c: C | ((i: number, j: number) => C), n = 10, a0 = PI / n) {
    this.mark(); const p = (r: number, yy: number, i: number): V3 => [x + Math.sin(a0 + i / n * 2 * PI) * r, yy, z + Math.cos(a0 + i / n * 2 * PI) * r];
    for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) {
      const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], cc = typeof c === 'function' ? c(j, i) : c;
      if (r0 < 1e-4 && r1 < 1e-4) continue;
      if (r1 < 1e-4) this.face([p(r0, y0, i), p(r0, y0, i + 1), [x, y1, z]], cc); else if (r0 < 1e-4) this.face([[x, y0, z], p(r1, y1, i + 1), p(r1, y1, i)], cc); else this.face([p(r0, y0, i), p(r0, y0, i + 1), p(r1, y1, i + 1), p(r1, y1, i)], cc);
    }
    return this;
  }
  /** strut between two points */
  tube(a: V3, b: V3, r: number, c: C, n = 4, r1 = r, cap = false) {
    this.mark(); const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); if (l < 1e-6) return this; d.divideScalar(l);
    const u = Math.abs(d.y) > .95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), s = new THREE.Vector3().crossVectors(u, d).normalize(), t = new THREE.Vector3().crossVectors(d, s);
    const p = (o: V3, rr: number, i: number): V3 => { const k = (i + .5) / n * 2 * PI, cs = Math.cos(k) * rr, sn = Math.sin(k) * rr; return [o[0] + s.x * cs + t.x * sn, o[1] + s.y * cs + t.y * sn, o[2] + s.z * cs + t.z * sn]; };
    for (let i = 0; i < n; i++) { if (r1 < 1e-4) this.face([p(a, r, i), p(a, r, i + 1), b], c); else this.face([p(a, r, i), p(a, r, i + 1), p(b, r1, i + 1), p(b, r1, i)], c); }
    if (cap) { this.face(Array.from({ length: n }, (_, i) => p(b, r1, i)), c); this.face(Array.from({ length: n }, (_, i) => p(a, r, n - i)), c); }
    return this;
  }
  path(pts: V3[], r: number, c: C, n = 4) { for (let i = 0; i < pts.length - 1; i++) this.tube(pts[i], pts[i + 1], r, c, n); return this; }
  /** hanging cable between two points */
  cable(a: V3, b: V3, sag: number, r: number, c: C, n = 6, each?: (p: V3, i: number) => void) {
    const pts: V3[] = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); }
    if (r > 0) this.path(pts, r, c, 3); if (each) pts.forEach((p, i) => i > 0 && i < n && each(p, i)); return this;
  }
  /** faceted ball / boulder. noise displaces verts, d = subdivision, sq = xyz scale, col(ny, y) can shade by height */
  ball(x: number, y: number, z: number, r: number, c: C | ((ny: number) => C), o: { d?: number; sq?: V3; n?: number; cut?: number; sw?: number } = {}) {
    this.mark(); const { v, f } = ico(o.d ?? 1), sq = o.sq ?? [1, 1, 1], nz = o.n ?? 0, seed = this.r.next() * 100, q = v.map((p): V3 => { const k = r * (1 + nz * (Math.sin(p[0] * 3.1 + seed) * Math.cos(p[1] * 3.7 + seed * 1.7) + Math.sin(p[2] * 4.3 + seed * .6) * .7) * .8); return [x + p[0] * k * sq[0], y + Math.max(p[1], o.cut ?? -2) * k * sq[1], z + p[2] * k * sq[2]]; });
    for (const t of f) { const ny = (v[t[0]][1] + v[t[1]][1] + v[t[2]][1]) / 3; if (o.cut !== undefined && ny < o.cut - .1) continue; this.face([q[t[0]], q[t[1]], q[t[2]]], typeof c === 'function' ? c(ny) : c, undefined, o.sw ? [o.sw, o.sw, o.sw] : undefined); }
    return this;
  }
  /** extrude a simple polygon (CCW in xy) along z, centred on z */
  ext(poly: [number, number][], z: number, d: number, c: C, sideC: C = c, back = true) {
    this.mark(); const pts = poly.map(p => new THREE.Vector2(p[0], p[1])); if (THREE.ShapeUtils.area(pts) < 0) { pts.reverse(); }
    const z1 = z + d / 2, z0 = z - d / 2, n = pts.length;
    for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) { const [a, b, e] = t.map(i => pts[i]); this.face([[a.x, a.y, z1], [b.x, b.y, z1], [e.x, e.y, z1]], c); if (back) this.face([[e.x, e.y, z0], [b.x, b.y, z0], [a.x, a.y, z0]], c); }
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; this.face([[a.x, a.y, z0], [b.x, b.y, z0], [b.x, b.y, z1], [a.x, a.y, z1]], sideC); }
    return this;
  }
  /** pixel lettering facing +z, centred on x, baseline y; size = letter height */
  text(s: string, x: number, y: number, z: number, size: number, c: C | ((i: number) => C), o: { g?: number; th?: number; vert?: boolean; miss?: number } = {}) {
    this.mark(); this.nest++; if (this.maxText && !o.vert) size = Math.min(size, this.maxText * 5 / textUnits(s)); const u = size / 5, S = s.toUpperCase(), og = this.g; this.g = o.g ?? 0; let cur = x - textUnits(s) * u / 2;
    [...S].forEach((ch, i) => {
      const wide = F2[ch], f = F[ch], W = wide?.[0] ?? 3, x0 = o.vert ? x - W / 2 * u : cur, y0 = o.vert ? y + (S.length - 1 - i) * 6 * u : y; cur += (W + 1) * u; if ((!f && !wide) || (o.miss && this.r.chance(o.miss))) return; const cc = typeof c === 'function' ? c(i) : c;
      for (let r = 0; r < 5; r++) { const b = wide ? wide[r + 1] : +f[r], on = (q: number) => b >> (W - 1 - q) & 1; for (let k = 0; k < W;) { if (!on(k)) { k++; continue; } let e = k; while (e < W && on(e)) e++; const xa = x0 + k * u, xb = x0 + e * u, ya = y0 + (4 - r) * u, yb = ya + u; if (o.th) this.box((xa + xb) / 2, ya, z + o.th / 2, xb - xa, u, o.th, cc); else this.face([[xa, ya, z], [xb, ya, z], [xb, yb, z], [xa, yb, z]], cc); k = e; } }
    }); this.g = og; this.nest--; return this;
  }
  /** append another geometry built by this module */
  add(g: THREE.BufferGeometry, x = 0, y = 0, z = 0, ry = 0, sc = 1) {
    this.mark(); this.at(x, y, z, ry, () => {
      const p = g.getAttribute('position').array, n = g.getAttribute('normal').array, c = g.getAttribute('color').array, gl = g.getAttribute('glow').array, sw = g.getAttribute('sway').array, e = this.m.elements, k = Math.hypot(e[0], e[1], e[2]);
      for (let i = 0; i < p.length; i += 3) { const a = p[i], b = p[i + 1], d = p[i + 2], u = n[i], v = n[i + 1], w = n[i + 2]; this.P.push(e[0] * a + e[4] * b + e[8] * d + e[12], e[1] * a + e[5] * b + e[9] * d + e[13], e[2] * a + e[6] * b + e[10] * d + e[14]); this.N.push((e[0] * u + e[4] * v + e[8] * w) / k, (e[1] * u + e[5] * v + e[9] * w) / k, (e[2] * u + e[6] * v + e[10] * w) / k); this.K.push(c[i], c[i + 1], c[i + 2]); this.G.push(gl[i / 3]); this.S.push(sw[i / 3] * k); }
    }, sc); return this;
  }
  /** bake ground-contact AO and return geometry. ao = height over which it fades, lo = brightness at the ground */
  done(ao = 3, lo = .58, y0 = 0): THREE.BufferGeometry {
    const P = this.P, K = this.K, G = this.G;
    if (ao > 0) for (let i = 0; i < P.length; i += 3) { if (G[i / 3] > .55) continue; const t = Math.min(1, Math.max(0, (P[i + 1] - y0) / ao)), s = t * (2 - t), f = lo + (1 - lo) * s, under = this.N[i + 1] < -.3 ? .72 : 1; K[i] *= f * under; K[i + 1] *= (f - (1 - f) * .05) * under; K[i + 2] *= (f + (1 - f) * .12) * under; }
    const g = new THREE.BufferGeometry(), a = (n: string, d: number[], s: number) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(d), s));
    a('position', P, 3); a('normal', this.N, 3); a('color', K, 3); a('glow', G, 1); a('sway', this.S, 1); g.userData.parts = this.B; g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
const icos: { v: V3[]; f: V3[] }[] = [];
function ico(d: number) {
  if (icos[d]) return icos[d];
  const g = new THREE.IcosahedronGeometry(1, 0), p = g.getAttribute('position'), v: V3[] = [], f: V3[] = [], key = new Map<string, number>();
  const id = (a: V3) => { const l = Math.hypot(...a), n: V3 = [a[0] / l, a[1] / l, a[2] / l], k = n.map(q => q.toFixed(4)).join(); let i = key.get(k); if (i === undefined) { i = v.length; v.push(n); key.set(k, i); } return i; };
  const mid = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const sub = (a: V3, b: V3, c: V3, n: number) => { if (!n) { f.push([id(a), id(b), id(c)]); return; } const nn = (q: V3): V3 => { const l = Math.hypot(...q); return [q[0] / l, q[1] / l, q[2] / l]; }, ab = nn(mid(a, b)), bc = nn(mid(b, c)), ca = nn(mid(c, a)); sub(a, ab, ca, n - 1); sub(b, bc, ab, n - 1); sub(c, ca, bc, n - 1); sub(ab, bc, ca, n - 1); };
  for (let i = 0; i < p.count; i += 3) sub([p.getX(i), p.getY(i), p.getZ(i)], [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)], [p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)], d);
  return icos[d] = { v, f };
}
export const TAU = PI * 2;
