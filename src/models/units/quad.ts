/** Parametric four-legged animal: gaits with planted hooves, rearing, grazing, falling over. */
import * as THREE from 'three';
import { Anim } from '@/core/types';
import { accel, bounce, ik2, setTR, smooth, snap, v3, type ClipSet, type V3 } from './rig';
const { sin, cos, PI, max, min, abs } = Math, TAU = PI * 2;
export const QB = { body: 0, neck: 1, head: 2, tail: 3, FLu: 4, FLl: 5, FRu: 6, FRl: 7, BLu: 8, BLl: 9, BRu: 10, BRl: 11, x: 12 } as const; export const QN = 13;
export interface QuadSpec {
  bodyY: number; zF: number; zB: number; wF: number; wB: number; /** hip attach, body-local y */ yF: number; yB: number; uF: number; lF: number; uB: number; lB: number;
  neck: V3; neckLen: number; neckA: number; headA: number; tail: V3; tailA: number; walk: number; run: number; stW: number; stR: number; lift: number; bob: number;
  gait?: 'horse' | 'hop' | 'bear' | 'scurry'; /** bear/raccoon hind knees forward */ plant?: boolean; lieY: number; rear: number; ridden?: boolean; graze?: boolean; elbowBack?: boolean; headN?: number;
}
export interface QState { p: number[]; r: number[]; neck: number; neckY: number; head: number; tail: number; tailY: number; feet: V3[]; root: number[]; x: number }
const BM = new THREE.Matrix4(), NM = new THREE.Matrix4(), T = new THREE.Matrix4(), RT = new THREE.Matrix4(), a = v3(), tg = v3(), pole = v3(), en = v3(), ax = v3();
export function solveQuad(q: QuadSpec, s: QState, out: THREE.Matrix4[], off: number, pre?: THREE.Matrix4): THREE.Matrix4 {
  const o = (i: number) => out[off + i]; setTR(BM, s.p[0], q.bodyY + s.p[1], s.p[2], s.r[0], s.r[1], s.r[2]); o(0).copy(BM); NM.multiplyMatrices(BM, setTR(T, q.neck[0], q.neck[1], q.neck[2], s.neck, s.neckY, 0)); o(1).copy(NM); o(2).multiplyMatrices(NM, setTR(T, 0, q.neckLen, 0, s.head - s.neck, s.neckY * .4, 0)); o(3).multiplyMatrices(BM, setTR(T, q.tail[0], q.tail[1], q.tail[2], s.tail, s.tailY, 0)); o(12).copy(o(2));
  for (let i = 0; i < 4; i++) { const f = i < 2, sg = i % 2 ? -1 : 1, fw = f ? !q.elbowBack : !!q.plant; a.set(sg * (f ? q.wF : q.wB), f ? q.yF : q.yB, f ? q.zF : q.zB).applyMatrix4(BM); tg.set(...s.feet[i]); pole.set(sg * .08, 0, fw ? 1 : -1).transformDirection(BM); ik2(a, tg, f ? q.uF : q.uB, f ? q.lF : q.lB, pole, fw ? -1 : 1, o(4 + i * 2), o(5 + i * 2), en); }
  setTR(RT, s.root[0], s.root[1], s.root[2], s.root[3], s.root[4], s.root[5]); if (pre) RT.premultiply(pre); for (let i = 0; i < QN; i++) o(i).premultiply(RT); void ax; return BM.premultiply(RT);
}
function hoof(q: QuadSpec, ph: number, S: number, st: number, x: number, z: number, lift: number): V3 { ph -= Math.floor(ph); if (ph < st) return [x, 0, z + S * st * (.5 - ph / st)]; const u = (ph - st) / (1 - st), e = smooth(u); return [x, lift * sin(PI * u) ** .8, z + S * st * (e - .5)]; }
export function quadState(q: QuadSpec, A: Anim, v: number, t: number, ph: number): QState {
  const rest = (dy = 0): V3[] => [[q.wF, dy, q.zF + .02], [-q.wF, dy, q.zF - .03], [q.wB, dy, q.zB - .06], [-q.wB, dy, q.zB + .02]], s: QState = { p: [0, 0, 0], r: [0, 0, 0], neck: q.neckA, neckY: 0, head: q.headA, tail: q.tailA, tailY: 0, feet: rest(), root: [0, 0, 0, 0, 0, 0], x: 0 }, al = TAU * ph, len = q.zF - q.zB;
  /** pitch about the hind feet */ const rear = (r: number, flail = 0) => { s.r[0] = -r; s.p[1] += sin(r) * len * .5; s.p[2] += -(1 - cos(r)) * len * .5 - sin(r) * .1; const c = cos(r), n = sin(r); for (const i of [0, 1]) { const z = q.zF, y = -q.bodyY + .25 * min(1, r * 2); s.feet[i] = [s.feet[i][0], q.bodyY + s.p[1] + y * c + z * n + .12 * flail * sin(t * 14 + i * PI), s.p[2] + z * c - y * n * .4 + .16 * flail * cos(t * 14 + i * PI) + .1 * min(1, r * 2)]; } };
  switch (A) {
    case Anim.Walk: case Anim.Run: case Anim.Flee: {
      const run = A !== Anim.Walk, S = run ? q.run : q.walk, st = run ? q.stR : q.stW, L = q.lift * (run ? 1.35 : 1), P = q.gait === 'hop' ? [.46, .5, 0, .04] : run ? [.46, .58, 0, .12] : q.gait === 'bear' ? [.25, .75, 0, .5] : [0, .5, .5, 0]; s.feet = [hoof(q, ph + P[0], S, st, q.wF * .85, q.zF, L), hoof(q, ph + P[1], S, st, -q.wF * .85, q.zF, L), hoof(q, ph + P[2], S, st, q.wB * .85, q.zB, L), hoof(q, ph + P[3], S, st, -q.wB * .85, q.zB, L)];
      if (run || q.gait === 'hop') { const k = q.gait === 'hop' ? 1.9 : 1; s.p[1] = q.bob * k * (.4 + cos(al - 1.9)) - q.bob * .2; s.r[0] = .13 * k * sin(al - .5); s.neck = q.neckA + .24 + .13 * sin(al + .4); s.head = q.headA - .16 + .06 * sin(al + .8); s.tail = q.tailA + .75 + .16 * sin(al); if (A === Anim.Flee) s.neck -= .3; }
      else { s.p[1] = q.bob * .55 * cos(al * 2 - .7); s.r[0] = .02 * sin(al * 2); s.r[2] = .03 * sin(al); s.neck = q.neckA + .06 + .06 * sin(al * 2 + .6); s.head = q.headA + .05 * sin(al * 2); s.tail = q.tailA + .35; s.tailY = .22 * sin(al); } break;
    }
    case Anim.Attack: {
      const w = t < .27 ? smooth(t / .27) : t < .42 ? 1 - accel((t - .27) / .15) : 0, h = t < .27 ? 0 : t < .42 ? accel((t - .27) / .15) : t < .6 ? 1 : 1 - smooth(min(1, (t - .6) / .4));
      if (v === 1) { s.neck = q.neckA - .45 * w + .75 * h; s.head = q.headA - .3 * w + .75 * h; s.p[2] = -.12 * w + .26 * h; s.r[0] = -.08 * w + .12 * h; s.p[1] = -.05 * h; s.neckY = v === 1 ? .3 * h * sin(t * 18) : 0; } else { const r = q.rear * (v === 2 ? .7 : 1) * (t < .27 ? w : t < .5 ? 1 - accel((t - .27) / .23) : 0); if (r > .01) rear(r, .7); s.neck = q.neckA - .2 * w + .4 * h; s.head = q.headA - .15 * w + .3 * h; s.p[2] += .14 * h; } s.tail = q.tailA + .6 * max(w, h); break;
    }
    case Anim.Cheer: { const r = q.rear * .8 * max(0, sin(TAU * t)); if (r > .01) rear(r, .5); s.neck = q.neckA - .2; s.head = q.headA - .45; s.tail = q.tailA + .5; s.tailY = .3 * sin(TAU * t * 2); break; }
    case Anim.Hit: { const k = sin(PI * min(1, t / .5)); s.p[2] = -.1 * k; s.r[2] = .1 * k; s.neck = q.neckA - .4 * k; s.head = q.headA - .3 * k; break; }
    case Anim.Brace: { const k = smooth(min(1, t / .35)); s.p[1] = -.07 * k * q.bodyY; s.neck = q.neckA + .35 * k; s.head = q.headA + .4 * k; s.p[2] = -.06 * k; break; }
    case Anim.Die: { const sd = v & 1 ? 1 : -1, k = min(1, t / .75), e = accel(k), f = bounce(min(1, k * 1.0)); s.p[1] = -.12 * snap(min(1, t / .25)) * q.bodyY; s.root = [-sd * .1 * e, q.lieY * e, 0, 0, 0, sd * (PI / 2) * f]; s.neck = q.neckA + .5 * e; s.head = q.headA + .25 * e; s.tail = q.tailA; const kick = max(0, 1 - max(0, t - .75) / .4) * (t > .7 ? 1 : 0); s.feet = rest().map((p, i) => [p[0] * .8, p[1] + (.06 + .12 * (i % 2)) * q.bodyY * e + .06 * kick * sin(t * 26 + i), p[2] + (i < 2 ? .14 : -.1) * q.bodyY * e] as V3); break; }
    default: { const w = sin(TAU * t / 4), b2 = sin(TAU * t / 2); s.p[1] = .006 * b2; s.neck = q.neckA + .035 * w; s.neckY = .22 * sin(TAU * t / 4 + .8); s.head = q.headA + .05 * b2; s.tailY = .35 * max(0, sin(TAU * t / 2)) * sin(TAU * t * 1.5); if (v === 1 && q.graze) { const g = smooth(max(0, min(1, w * 1.6 + .5))); s.neck = q.neckA + 1.15 * g; s.head = q.headA + .75 * g + .06 * sin(TAU * t * 1.5) * g; s.neckY = .15 * w; } if (v === 2) { const g = max(0, sin(TAU * t / 4)); s.feet[0] = [q.wF, .2 * g * abs(sin(TAU * t)) * q.bodyY, q.zF + .02 - .16 * g * cos(TAU * t)]; s.neck -= .12 * g; } }
  } return s;
}
/** clips for free-roaming animals */
export function quadClips(q: QuadSpec, off = 0, frames = 24): ClipSet {
  const C = (dur: number, A: Anim, v: number, x: object = {}) => ({ dur, ...x, f: (t: number, ph: number, o: THREE.Matrix4[]) => { solveQuad(q, quadState(q, A, v, t, ph), o, off); } });
  return { [Anim.Idle]: [0, 1, 2].map(v => C(4, Anim.Idle, v, { fps: 12 })), [Anim.Walk]: [C(1, Anim.Walk, 0, { stride: q.walk, fps: frames })], [Anim.Run]: [C(1, Anim.Run, 0, { stride: q.run, fps: frames })], [Anim.Flee]: [C(1, Anim.Flee, 0, { stride: q.run, fps: frames })], [Anim.Attack]: [0, 1, 2].map(v => C(1, Anim.Attack, v, { fps: 34, intro: 1 })), [Anim.Brace]: [C(2.35, Anim.Brace, 0, { fps: 16, intro: 2.35 })], [Anim.Hit]: [C(.5, Anim.Hit, 0, { intro: .5 })], [Anim.Die]: [0, 1].map(v => C(1.2, Anim.Die, v, { intro: 1.2 })), [Anim.Cheer]: [C(1, Anim.Cheer, 0, { fps: 24 })] };
}
