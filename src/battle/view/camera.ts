import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '@/core/math';
import type { Terrain } from './terrain';

export interface Pose { p: THREE.Vector3; q: THREE.Quaternion; fov: number }
export const newPose = (): Pose => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 45 });
const M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), E = new THREE.Euler();
export function lookPose(o: Pose, px: number, py: number, pz: number, tx: number, ty: number, tz: number, fov: number) { o.p.set(px, py, pz); M.lookAt(o.p, V.set(tx, ty, tz), UP); o.q.setFromRotationMatrix(M); o.fov = fov; }
const V = new THREE.Vector3();
export const MIN_D = 4.2, MAX_D = 330;

/** Orbit-style command camera: continuous from bird's-eye to boots-on-the-ground. dir = (sin yaw, cos yaw). */
export class CommandCam {
  x = 0; z = 0; yaw = 0; d = 90; po = 0; tx = 0; tz = 0; tyaw = 0; td = 90; tpo = 0; private fy = 0; pose = newPose(); lim: number; aspect = 1.6; private lift = 0; /** top of any building or wall over a point, or -999 */ solid: (x: number, z: number) => number = () => -999;
  constructor(private T: Terrain, half: number) { this.lim = half - 6; }
  static pitch(d: number) { return lerp(.055, .3, smooth(3.5, 26, d)) + .36 * smooth(20, 130, d) + .28 * smooth(120, 330, d); }
  get pitch() { return clamp(CommandCam.pitch(this.d) + this.po, .03, 1.45); }
  jump(x: number, z: number, yaw: number, d: number) { this.x = this.tx = x; this.z = this.tz = z; this.yaw = this.tyaw = yaw; this.d = this.td = d; this.po = this.tpo = 0; this.fy = this.T.height(x, z); }
  go(x: number, z: number, d?: number) { this.tx = clamp(x, -this.lim, this.lim); this.tz = clamp(z, -this.lim, this.lim); if (d) this.td = d; }
  pan(right: number, fwd: number) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.go(this.tx - c * right + s * fwd, this.tz + s * right + c * fwd); }
  zoom(k: number, g?: THREE.Vector3 | null) { const o = this.td; this.td = clamp(this.td * k, MIN_D, MAX_D); const r = this.td / o; if (g && k < 1) this.go(g.x + (this.tx - g.x) * r, g.z + (this.tz - g.z) * r); }
  rotate(a: number, p = 0) { this.tyaw += a; this.tpo = clamp(this.tpo + p, -.5, .8); }
  update(dt: number) {
    this.x = damp(this.x, this.tx, 9, dt); this.z = damp(this.z, this.tz, 9, dt); this.yaw = damp(this.yaw, this.tyaw, 10, dt); this.d = damp(this.d, this.td, 8, dt); this.po = damp(this.po, this.tpo, 9, dt); this.fy = damp(this.fy, this.T.height(this.x, this.z), 7, dt);
    const pi = this.pitch, h = this.d * Math.sin(pi), r = this.d * Math.cos(pi), s = Math.sin(this.yaw), c = Math.cos(this.yaw), ty = this.fy + lerp(1.35, 0, smooth(8, 60, this.d)), px = this.x - s * r, pz = this.z - c * r; let py = ty + h, g = this.T.height(px, pz); for (let k = 1; k <= 3; k++) g = Math.max(g, this.T.height(px + s * r * k * .12, pz + c * r * k * .12) - h * k * .12); py = Math.max(py, g + 1.15 + Math.min(1.2, this.d * .02)); this.lift = damp(this.lift, Math.max(0, this.solid(px, pz) + 2.4 - py), 9, dt); py += this.lift;
    lookPose(this.pose, px, py, pz, this.x, ty + (this.aspect < 1 ? -this.d * .03 : 0), this.z, this.aspect < 1 ? 56 : lerp(50, 42, smooth(20, 200, this.d)));
  }
}

/** trauma-style shake + punch, applied after the mode camera */
export class Shaker {
  private t = 0; trauma = 0; private kx = 0; private ky = 0; private kr = 0; private kz = 0; reduced = false;
  add(a: number) { this.trauma = Math.min(1, this.trauma + a); }
  punch(pitch: number, yaw: number, roll: number, fwd = 0) { this.kx += pitch; this.ky += yaw; this.kr += roll; this.kz += fwd; }
  apply(cam: THREE.PerspectiveCamera, dt: number) {
    this.t += dt; this.trauma = Math.max(0, this.trauma - dt * 1.5); const k = Math.exp(-11 * dt); this.kx *= k; this.ky *= k; this.kr *= k; this.kz *= k; if (this.reduced) return; const a = this.trauma * this.trauma, t = this.t * 27;
    E.set(this.kx + a * .035 * (Math.sin(t) + Math.sin(t * 1.7 + 2)), this.ky + a * .03 * (Math.sin(t * 1.2 + 4) + Math.sin(t * 2.1)), this.kr + a * .03 * Math.sin(t * .9 + 1)); cam.quaternion.multiply(Q.setFromEuler(E)); if (this.kz) cam.translateZ(-this.kz); if (a > .001) cam.position.y += a * .12 * Math.sin(t * 1.4);
  }
}
const Q = new THREE.Quaternion();
