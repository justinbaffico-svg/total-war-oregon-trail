/** Procedural unit models: instanced crowds, single figures, portraits, projectiles. */
import * as THREE from 'three';
import { Anim, type Missile, type ModelSpec } from '@/core/types';
import { settings } from '@/core/settings';
import { Builder } from './build';
import { missileGeo } from './gear';
import { clock, unitMaterials } from './material';
import { getModel, type Built } from './models';
import type { Clip } from './rig';
export { renderUnitIcon } from './icon';
export { getModel } from './models';
const F = 12, BLEND = .14, ONCE = 2.6, REPEAT = 1.7;
const frac = (x: number) => x - Math.floor(x), hash = (s: number, k: number) => frac(Math.sin(s * 91.7 + k * 17.31) * 43758.5453);
/** row in the pose texture for a clip at time t (s) or phase */
function rowOf(c: Clip, t: number, phase: number, anim: number, seed: number): number {
  if (c.stride) return c.row + frac(phase) * c.n;
  if (c.intro >= c.dur) { if (t > ONCE && (anim === Anim.Attack || anim === Anim.Shoot)) t = t % REPEAT; return c.row + Math.min(t, c.dur) * c.fps * .99999; }
  if (c.intro > 0) return c.row + (t < c.intro ? t : c.intro + (t - c.intro) % (c.dur - c.intro)) * c.fps;
  return c.row + ((t + seed * 13.7) % c.dur) * c.fps;
}
function instanced(g: THREE.BufferGeometry, buf: THREE.InstancedInterleavedBuffer) {
  const o = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]);
  o.setAttribute('iA', new THREE.InterleavedBufferAttribute(buf, 4, 0)); o.setAttribute('iB', new THREE.InterleavedBufferAttribute(buf, 4, 4)); o.setAttribute('iC', new THREE.InterleavedBufferAttribute(buf, 4, 8)); o.instanceCount = 0; o.boundingBox = g.boundingBox; o.boundingSphere = g.boundingSphere; return o;
}
const PV = new THREE.Matrix4();
export class UnitBatch {
  height: number; radius: number; /** triangles submitted last commit (debug) */ stats = { hero: 0, near: 0, far: 0, tris: 0 };
  private b: Built; private mats: ReturnType<typeof unitMaterials>; private bufs: THREE.InstancedInterleavedBuffer[]; private meshes: THREE.Mesh<THREE.InstancedBufferGeometry>[]; private n = 0; private now = 0;
  private px; private py; private pz; private pr; private seed; private hl; private row; private prev; private bt; private ph; private at; private spd; private fl; private sc; private an; private vr; private on; private rt;
  constructor(private scene: THREE.Scene, model: ModelSpec, public capacity: number, teamColor: string, trimColor: string, opts?: { castShadow?: boolean }) {
    const b = this.b = getModel(model), f = () => new Float32Array(capacity); this.height = b.height; this.radius = b.radius; this.mats = unitMaterials(b.baked, teamColor, trimColor, b.crew);
    this.bufs = [0, 1, 2].map(() => { const q = new THREE.InstancedInterleavedBuffer(new Float32Array(capacity * F), F); q.setUsage(THREE.DynamicDrawUsage); return q; });
    this.meshes = [b.hi, b.mid, b.lo].map((g, i) => { const m = new THREE.Mesh(instanced(g, this.bufs[i]), this.mats.mat); m.frustumCulled = false; m.castShadow = opts?.castShadow ?? true; m.receiveShadow = true; m.customDepthMaterial = this.mats.depth; m.matrixAutoUpdate = false; m.visible = false; m.name = 'units'; scene.add(m); return m; });
    this.px = f(); this.py = f(); this.pz = f(); this.pr = f(); this.seed = f(); this.hl = f(); this.row = f(); this.prev = f(); this.bt = f().fill(-9); this.ph = f(); this.at = f(); this.spd = f(); this.fl = f(); this.sc = f(); this.an = new Uint8Array(capacity).fill(255); this.vr = new Uint8Array(capacity); this.rt = f().fill(1); this.on = new Uint8Array(capacity);
  }
  set(i: number, x: number, y: number, z: number, rot: number, anim: Anim, animT: number, speed: number, seed: number, show: boolean, highlight = 0): void {
    if (i >= this.capacity) return; if (!show) { this.on[i] = 0; return; } if (i >= this.n) this.n = i + 1; const clips = this.b.baked.clips; this.on[i] = 1; const a0 = this.an[i], fresh = a0 === 255;
    if (fresh) { this.ph[i] = hash(seed, 9); this.sc[i] = this.b.scale * (1 + (hash(seed, 8) * 2 - 1) * this.b.vary); } else {
      const dx = x - this.px[i], dz = z - this.pz[i], d = Math.sqrt(dx * dx + dz * dz), dt = animT - this.at[i]; let go = d; if (d < 1e-4) go = anim === a0 && dt > 0 && dt < .5 ? speed * dt : 0; else if (d > 4) go = 0; else if (dx * Math.sin(rot) + dz * Math.cos(rot) < -.35 * d) go = -d; const st = clips[anim][0].stride; if (st) this.ph[i] += go / (st * this.sc[i]);
    }
    if (anim !== a0 || (animT < this.at[i] - .05 && (anim === Anim.Attack || anim === Anim.Shoot || anim === Anim.Hit))) { /* chained swings (hero combos) come faster than the clip: catch the contact frame up */ this.rt[i] = anim === Anim.Attack && a0 === Anim.Attack && this.at[i] < .7 ? 2.1 : anim === Anim.Attack && highlight >= 1 ? 1.7 : 1; if (!fresh && !(anim === Anim.Dead && a0 === Anim.Die)) { this.prev[i] = this.row[i]; this.bt[i] = this.now; } const n = clips[anim].length; this.vr[i] = anim === Anim.Attack ? (this.vr[i] + 1 + (hash(seed, 11 + this.vr[i]) * (n - 1) | 0)) % n : anim === Anim.Dead ? hash(seed, 12 + Anim.Die) * n : hash(seed, 12 + anim) * n; this.an[i] = anim; }
    const v = this.vr[i], cs = clips[anim], c = cs[v < cs.length ? v : 0]; this.row[i] = anim === Anim.Dead ? c.row + c.n - .001 : rowOf(c, animT * this.rt[i], this.ph[i], anim, seed);
    this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.pr[i] = rot; this.at[i] = animT; this.spd[i] = speed; this.seed[i] = seed; this.hl[i] = highlight; this.fl[i] = anim === Anim.Hit && animT < .1 ? .55 * (1 - animT * 10) : 0;
  }
  commit(camera: THREE.Camera, time: number): void {
    this.now = time; clock.value = time % 3600; camera.updateMatrixWorld(); PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); const e = PV.elements, pe = camera.projectionMatrix.elements, ortho = pe[15] === 1, R = Math.max(this.height, this.radius) * 1.15 + .4, hy = this.height * .5;
    const thr = settings.quality === 'low' ? .12 : settings.quality === 'medium' ? .07 : .048, nearW = Math.min(2.6, this.height) * pe[5] / 2 / thr, heroW = Math.min(2.6, this.height) * pe[5] / 2 / (settings.quality === 'low' ? .5 : settings.quality === 'medium' ? .24 : .14), Z = this.bufs[0].array as Float32Array, A = this.bufs[1].array as Float32Array, B = this.bufs[2].array as Float32Array; let nz = 0, na = 0, nb = 0;
    // |row| lengths turn the clip-space test into a sphere test
    const kx = Math.hypot(e[0], e[4], e[8]) * R + R, ky = Math.hypot(e[1], e[5], e[9]) * R + R;
    for (let i = 0; i < this.n; i++) {
      if (!this.on[i]) continue; const x = this.px[i], y = this.py[i], z = this.pz[i], cy = y + hy, w = e[3] * x + e[7] * cy + e[11] * z + e[15]; if (!ortho && w < -R) continue;
      const aw = w > 0 ? w : 0, cx = e[0] * x + e[4] * cy + e[8] * z + e[12], c2 = e[1] * x + e[5] * cy + e[9] * z + e[13]; if (cx > aw + kx || -cx > aw + kx || c2 > aw + ky || -c2 > aw + ky) continue;
      const lv = ortho ? (heroW > 1 ? 0 : nearW > 1 ? 1 : 2) : w < heroW ? 0 : w < nearW || this.hl[i] > 0 ? 1 : 2, D = lv === 0 ? Z : lv === 1 ? A : B, o = (lv === 0 ? nz++ : lv === 1 ? na++ : nb++) * F, bl = 1 - (time - this.bt[i]) / BLEND;
      D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = this.pr[i]; D[o + 4] = this.row[i]; D[o + 5] = this.prev[i]; D[o + 6] = bl > 0 ? (bl > 1 ? 1 : bl) : 0; D[o + 7] = this.seed[i]; D[o + 8] = this.hl[i]; D[o + 9] = this.sc[i]; D[o + 10] = this.spd[i]; D[o + 11] = this.fl[i];
    }
    for (let k = 0; k < 3; k++) { const c = k === 0 ? nz : k === 1 ? na : nb, q = this.bufs[k], m = this.meshes[k]; m.visible = c > 0; m.geometry.instanceCount = c; if (c) { q.clearUpdateRanges(); q.addUpdateRange(0, c * F); q.needsUpdate = true; } } this.stats.hero = nz; this.stats.near = na; this.stats.far = nb; this.stats.tris = nz * this.b.triHi + na * this.b.triMid + nb * this.b.triLo;
  }
  dispose(): void { for (const m of this.meshes) { this.scene.remove(m); m.geometry.dispose(); } this.mats.mat.dispose(); this.mats.depth.dispose(); }
}
export interface Figure { object: THREE.Object3D; setAnim(a: Anim): void; update(dt: number): void; dispose(): void; /** scrub: exact time within the current anim */ seek(t: number, variant?: number): void; setHighlight(v: number): void; speed: number; height: number }
/** One character for map pieces, menus, turntables. Loops attacks/deaths so it always has something to do. */
export function createFigure(model: ModelSpec, teamColor: string, trimColor: string, opts: { seed?: number; lod?: 0 | 1 | 2; castShadow?: boolean } = {}): Figure {
  const b = getModel(model), mats = unitMaterials(b.baked, teamColor, trimColor, b.crew), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(F), F), seed = opts.seed ?? .37, g = instanced(opts.lod === 2 ? b.lo : opts.lod ? b.mid : b.hi, buf); buf.setUsage(THREE.DynamicDrawUsage); g.instanceCount = 1; const bb = g.boundingBox!.clone(); bb.min.multiplyScalar(b.scale); bb.max.multiplyScalar(b.scale); g.boundingBox = bb; g.boundingSphere = new THREE.Sphere(bb.getCenter(new THREE.Vector3()), bb.getSize(new THREE.Vector3()).length() * .75 + 1);
  const m = new THREE.Mesh(g, mats.mat), d = buf.array as Float32Array; m.castShadow = opts.castShadow ?? true; m.receiveShadow = true; m.customDepthMaterial = mats.depth; m.name = 'figure'; let anim: Anim = Anim.Idle, t = 0, ph = 0, v = 0, bl = 0;
  const write = () => { const cs = b.baked.clips[anim], c = cs[v % cs.length]; d[4] = anim === Anim.Dead ? c.row + c.n - .001 : rowOf(c, t, ph, anim, seed); d[6] = Math.max(0, bl); d[7] = seed; d[9] = b.scale; d[10] = c.stride ? fig.speed || (anim === Anim.Walk ? 2.2 : 5) : 0; buf.needsUpdate = true; };
  const pickV = () => { const n = b.baked.clips[anim].length; v = anim === Anim.Attack || anim === Anim.Die ? (v + 1) % n : Math.floor(hash(seed, 12 + anim) * n); };
  const fig: Figure = { object: m, speed: 0, height: b.height, setAnim(a) { if (a === anim) return; d[5] = d[4]; bl = 1; anim = a; t = 0; pickV(); write(); }, update(dt) { t += dt; bl -= dt / .16; clock.value += 0; const c = b.baked.clips[anim][v % b.baked.clips[anim].length]; if (c.stride) ph += (fig.speed || c.stride * (anim === Anim.Walk ? 1.35 : 1.75)) * dt / c.stride; if (anim === Anim.Attack || anim === Anim.Shoot || anim === Anim.Hit) { if (c.intro >= c.dur && t > c.dur + .25) { t = 0; if (anim === Anim.Attack) { d[5] = d[4]; bl = .6; pickV(); } } } write(); }, seek(T, vv) { t = T; bl = 0; if (vv !== undefined) v = vv; const c = b.baked.clips[anim][v % b.baked.clips[anim].length]; if (c.stride) ph = T; write(); }, setHighlight(x) { d[8] = x; buf.needsUpdate = true; }, dispose() { g.dispose(); mats.mat.dispose(); mats.depth.dispose(); m.removeFromParent(); } }; write(); return fig;
}
/** wind / sparkle clock for scenes that only use createFigure */
export function tickUnitClock(time: number) { clock.value = time % 3600; }
const missiles = new Map<Missile, THREE.BufferGeometry>();
/** vertex-coloured (attribute `color`), roughly real size, nose toward +Z. Returns a fresh clone safe to dispose. */
export function createMissileMesh(kind: Missile): THREE.BufferGeometry {
  let g = missiles.get(kind); if (!g) { const b = new Builder(0); missileGeo(b, kind); const n = b.P.length / 3, c = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) { const e = b.D[((i / 3) | 0) * 4 + 2]; c[i] = b.K[i] * (e > 127 ? 1 + (e - 128) / 60 : 1); } g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b.N), 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeBoundingSphere(); g.computeBoundingBox(); missiles.set(kind, g); } return g.clone();
}
