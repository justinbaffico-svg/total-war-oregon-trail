/** Skeleton solver + clip baking. Poses are authored as sparse keyframes, limbs are solved with IK, and every frame of every clip is written to a float texture the vertex shader reads. */
import * as THREE from 'three';
import { Anim } from '@/core/types';
import type { V3 } from './build';
export const HB = { root: 0, hips: 1, chest: 2, head: 3, uaL: 4, laL: 5, uaR: 6, laR: 7, ulL: 8, llL: 9, ulR: 10, llR: 11, ftL: 12, ftR: 13, hR: 14, hL: 15, prop: 16, back: 17, bob: 18 } as const;
export const HN = 19;
export const J = { hipY: .84, waist: .10, neck: .42, shX: .215, shY: .31, ua: .25, la: .275, lgX: .1, lgY: -.02, ul: .37, ll: .365, ankle: .09 };
/* ── maths ── */
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = v3(1, 1, 1), TV = v3();
export const setTR = (m: THREE.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, order: THREE.EulerOrder = 'YXZ') => m.compose(TV.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, order)), ONE);
export const TR = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => setTR(new THREE.Matrix4(), x, y, z, rx, ry, rz);
const X = v3(), Y = v3(), Z = v3(), t1 = v3(), t2 = v3(), t3 = v3(), el = v3();
/** matrix at p with +Y along dir, +Z as close to `up` as possible */
export function aim(m: THREE.Matrix4, p: THREE.Vector3, dir: THREE.Vector3, up: THREE.Vector3) {
  Y.copy(dir).normalize(); Z.copy(up).addScaledVector(Y, -up.dot(Y)); if (Z.lengthSq() < 1e-5) { Z.set(.01, .02, 1).addScaledVector(Y, -Y.z); if (Z.lengthSq() < 1e-4) Z.set(1, 0, 0).addScaledVector(Y, -Y.x); } Z.normalize(); X.crossVectors(Y, Z); m.makeBasis(X, Y, Z).setPosition(p);
}
/** 2-bone IK. Writes both segment matrices (joint at origin, limb along -Y). Returns reached end in `end`. */
export function ik2(a: THREE.Vector3, target: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, sign: 1 | -1, m1: THREE.Matrix4, m2: THREE.Matrix4, end: THREE.Vector3) {
  const d = t1.copy(target).sub(a); let L = d.length(); const mx = (l1 + l2) * .9995, mn = Math.abs(l1 - l2) + .02; if (L < 1e-5) { d.set(0, -1, 0); L = mn; } d.normalize(); L = Math.min(mx, Math.max(mn, L)); end.copy(a).addScaledVector(d, L);
  const n = t2.crossVectors(d, pole); if (n.lengthSq() < 1e-6) n.set(1, 0, 0); n.normalize(); const pp = t3.crossVectors(n, d).normalize(), c = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), s = Math.sqrt(Math.max(0, 1 - c * c));
  el.copy(a).addScaledVector(d, l1 * c).addScaledVector(pp, l1 * s);
  const bas = (m: THREE.Matrix4, p: THREE.Vector3, q: THREE.Vector3) => { Y.copy(p).sub(q).normalize(); X.copy(n).multiplyScalar(sign); Z.crossVectors(X, Y); m.makeBasis(X, Y, Z).setPosition(p); }; bas(m1, a, el); bas(m2, el, end);
}
/* ── human pose ── (character's left is +X, right hand is -X) */
export interface Pose {
  /** whole-body tumble applied last: x y z rx ry rz */ rt: number[];
  /** hips position (absolute) + rotation */ hp: number[]; hr: number[]; cr: number[]; nr: number[];
  /** right hand (chest space), weapon axis, weapon top */ rh: number[]; wd: number[]; wu: number[];
  /** weapon axis in world instead of chest (0..1) */ wr: number[];
  lh: number[]; ld: number[]; lu: number[]; /** left hand target in body space with weight in [3] */ lw: number[]; rw: number[];
  /** two-hand weight, grip distance along weapon */ th: number[];
  /** ankles absolute: x y z pitch yaw */ fl: number[]; fr: number[]; /** knee spread */ kn: number[]; /** elbow lift L,R */ eb: number[];
  /** prop: scale, offset along weapon axis; [2..4] free position with weight [5] */ ps: number[]; /** cape swing, headgear sway */ cp: number[];
}
export const REST: Pose = { rt: [0, 0, 0, 0, 0, 0], hp: [0, .825, 0], hr: [0, 0, 0], cr: [0, 0, 0], nr: [0, 0, 0], rh: [-.31, -.17, .07], wd: [0, -.15, 1], wu: [0, 1, 0], wr: [0], lh: [.31, -.17, .07], ld: [0, -.15, 1], lu: [0, 1, 0], lw: [0, 0, 0, 0], rw: [0, 0, 0, 0], th: [0, .35], fl: [.12, .09, 0, 0, .18], fr: [-.12, .09, 0, 0, -.18], kn: [0], eb: [0, 0], ps: [1, 0, 0, 0, 0, 0], cp: [.12, 0] };
export type P = Partial<Pose>;
export const over = (a: Pose, ...b: (P | undefined)[]): Pose => Object.assign({}, a, ...b) as Pose;
export function lerpP(a: Pose, b: Pose, t: number): Pose { const o = {} as Record<string, number[]>; for (const k in a) { const x = (a as never as Record<string, number[]>)[k], y = (b as never as Record<string, number[]>)[k]; o[k] = x === y ? x : x.map((v, i) => v + ((y[i] ?? v) - v) * t); } return o as never as Pose; }
export const smooth = (t: number) => t * t * (3 - 2 * t), snap = (t: number) => 1 - (1 - t) ** 3, accel = (t: number) => t * t, back = (t: number) => { const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; }, lin = (t: number) => t, bounce = (t: number) => t < .7 ? (t / .7) ** 2 : 1 - .16 * Math.sin((t - .7) / .3 * Math.PI);
export type Key = [number, P, ((t: number) => number)?];
/** piecewise keyframes; each key overrides `base` */
export function kf(base: Pose, keys: Key[], t: number): Pose {
  if (t <= keys[0][0]) return over(base, keys[0][1]); for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const a = keys[i - 1], b = keys[i]; return lerpP(over(base, a[1]), over(base, b[1]), (b[2] ?? smooth)((t - a[0]) / (b[0] - a[0]))); } return over(base, keys[keys.length - 1][1]);
}
const HS = new THREE.Vector3(1.13, 1.1, 1.13), FT = new THREE.Vector3(1.12, 1, 1.1), FS = new THREE.Vector3(1.14, 1.14, 1.14), RM = new THREE.Matrix4(), H = new THREE.Matrix4(), CH = new THREE.Matrix4(), TM = new THREE.Matrix4(), RC = new THREE.Matrix4(), sh = v3(), tg = v3(), en = v3(), pole = v3(), wd = v3(), wu = v3(), rhp = v3(), dv = v3(), dw = v3();
/** long-armed, slope-shouldered variant for the woods */
export const APE = { on: false };
/** solve a pose into 19 matrices at out[off..]; pre = placement (crew, sasquatch scale) */
export function solveHuman(p: Pose, out: THREE.Matrix4[], off = 0, pre?: THREE.Matrix4) {
  const o = (i: number) => out[off + i], shX = APE.on ? .27 : J.shX, shY = APE.on ? .29 : J.shY, ua = APE.on ? .29 : J.ua, la = APE.on ? .34 : J.la; setTR(RM, p.rt[0], p.rt[1], p.rt[2], p.rt[3], p.rt[4], p.rt[5]); if (pre) RM.premultiply(pre);
  setTR(H, p.hp[0], p.hp[1], p.hp[2], p.hr[0], p.hr[1], p.hr[2]); CH.multiplyMatrices(H, setTR(TM, 0, J.waist, 0, p.cr[0], p.cr[1], p.cr[2])); RC.extractRotation(CH);
  o(HB.root).identity(); o(HB.hips).copy(H); o(HB.chest).copy(CH); o(HB.head).multiplyMatrices(CH, setTR(TM, 0, J.neck, .012, p.nr[0], p.nr[1], p.nr[2])); o(HB.head).scale(HS); o(HB.bob).multiplyMatrices(o(HB.head), setTR(TM, 0, .37, -.01, p.cp[1], 0, 0)); o(HB.back).multiplyMatrices(CH, setTR(TM, 0, .35, -.12, p.cp[0], 0, 0));
  // legs
  for (const s of [1, -1] as const) {
    const f = s > 0 ? p.fl : p.fr; sh.set(s * J.lgX, J.lgY, 0).applyMatrix4(H); tg.set(f[0], f[1], f[2]); pole.set(Math.sin(f[4]) * .8 + s * p.kn[0], .0, 1).applyAxisAngle(t1.set(1, 0, 0), 0); pole.x += Math.sin(p.hr[1]) * .5; pole.addScaledVector(dv.set(0, 0, 1).transformDirection(H), .8);
    ik2(sh, tg, J.ul, J.ll, pole, -1, o(s > 0 ? HB.ulL : HB.ulR), o(s > 0 ? HB.llL : HB.llR), en); setTR(o(s > 0 ? HB.ftL : HB.ftR), en.x, en.y, en.z, f[3], f[4], 0).scale(FT);
  }
  // right arm + weapon
  const dir = (a: number[], w: number, d: THREE.Vector3) => { d.set(a[0], a[1], a[2]).normalize(); dw.copy(d).transformDirection(RC); return d.lerp(dw, 1 - w).normalize(); };
  sh.set(-shX, shY, 0).applyMatrix4(CH); tg.set(p.rh[0], p.rh[1], p.rh[2]).applyMatrix4(CH); if (p.rw[3]) tg.lerp(dv.set(p.rw[0], p.rw[1], p.rw[2]), p.rw[3]);
  pole.set(-.55 - p.eb[1], -.5 + p.eb[1] * 1.4, -.75).transformDirection(RC); ik2(sh, tg, ua, la, pole, 1, o(HB.uaR), o(HB.laR), rhp); dir(p.wd, p.wr[0], wd); dir(p.wu, p.wr[0], wu); aim(o(HB.hR), rhp, wd, wu);
  // left arm
  sh.set(shX, shY, 0).applyMatrix4(CH); tg.set(p.lh[0], p.lh[1], p.lh[2]).applyMatrix4(CH); if (p.lw[3]) tg.lerp(dv.set(p.lw[0], p.lw[1], p.lw[2]), p.lw[3]); if (p.th[0]) tg.lerp(dv.copy(rhp).addScaledVector(wd, p.th[1]), p.th[0]);
  pole.set(.55 + p.eb[0], -.5 + p.eb[0] * 1.4, -.75).transformDirection(RC); ik2(sh, tg, ua, la, pole, 1, o(HB.uaL), o(HB.laL), en); const w0 = wd.clone(), u0 = wu.clone(); dir(p.ld, p.wr[0] * (1 - p.th[0]), wd); dir(p.lu, 0, wu); if (p.th[0]) { wd.lerp(w0, p.th[0]).normalize(); wu.lerp(u0, p.th[0]).normalize(); } aim(o(HB.hL), en, wd, wu);
  // prop
  const pr = o(HB.prop), sc = Math.max(.0001, p.ps[0]); pr.copy(o(HB.hR)); tg.set(0, p.ps[1], 0).applyMatrix4(pr); if (p.ps[5]) tg.lerp(dv.set(p.ps[2], p.ps[3], p.ps[4]), p.ps[5]); pr.setPosition(tg); pr.scale(dv.set(sc, sc, sc));
  for (let i = 0; i < HN; i++) o(i).premultiply(RM);
}
/* ── clips ── */
export interface Clip { row: number; n: number; fps: number; dur: number; /** seconds of non-repeating lead-in (= dur for one-shots) */ intro: number; /** metres per cycle; 0 = time driven */ stride: number }
export interface ClipSpec { dur: number; fps?: number; intro?: number; stride?: number; /** t in seconds, or 0..1 phase for stride clips */ f: (t: number, ph: number, out: THREE.Matrix4[]) => void }
export type ClipSet = Partial<Record<number, ClipSpec[]>>;
export interface Baked { tex: THREE.DataTexture; clips: Clip[][]; bones: number; rest: THREE.Matrix4[]; key: string }
const bakedCache = new Map<string, Baked>();
export function bake(key: string, bones: number, set: () => ClipSet): Baked {
  const hit = bakedCache.get(key); if (hit) return hit; const S = set(), out = Array.from({ length: bones }, () => new THREE.Matrix4()), clips: Clip[][] = []; let rows = 0;
  const FB = (a: number) => a === Anim.Dead ? Anim.Die : a === Anim.Run ? Anim.Walk : a === Anim.Flee ? Anim.Run : a === Anim.Climb ? Anim.Walk : a === Anim.Brace || a === Anim.Shoot || a === Anim.Hit || a === Anim.Cheer ? Anim.Idle : Anim.Idle;
  for (let a = 0; a < 12; a++) { const v = S[a]; if (!v || a === Anim.Dead) continue; clips[a] = v.map(c => { const dur = c.stride ? 1 : c.dur, fps = c.stride ? c.fps ?? 24 : c.fps ?? 30, n = Math.max(2, Math.round(dur * fps)), r: Clip = { row: rows, n, fps: n / dur, dur, intro: c.intro ?? 0, stride: c.stride ?? 0 }; rows += n + 1; return r; }); }
  for (let k = 0; k < 3; k++) for (let a = 0; a < 12; a++) clips[a] ??= clips[FB(a)];
  const w = bones * 3, data = new Float32Array(w * rows * 4); let rest: THREE.Matrix4[] = [];
  for (let a = 0; a < 12; a++) { const v = S[a]; if (!v || a === Anim.Dead) continue;
    v.forEach((c, vi) => { const k = clips[a][vi]; for (let i = 0; i <= k.n; i++) { const t = i / k.n * k.dur; for (const m of out) m.identity(); c.f(t, i / k.n, out); if (a === Anim.Idle && vi === 0 && i === 0) rest = out.map(m => m.clone()); let p = (k.row + i) * w * 4; for (let b = 0; b < bones; b++) { const e = out[b].elements; data[p] = e[0]; data[p + 1] = e[4]; data[p + 2] = e[8]; data[p + 3] = e[12]; data[p + 4] = e[1]; data[p + 5] = e[5]; data[p + 6] = e[9]; data[p + 7] = e[13]; data[p + 8] = e[2]; data[p + 9] = e[6]; data[p + 10] = e[10]; data[p + 11] = e[14]; p += 12; } } }); }
  const tex = new THREE.DataTexture(data, w, rows, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  const r: Baked = { tex, clips, bones, rest, key }; bakedCache.set(key, r); return r;
}
export { type V3 };
