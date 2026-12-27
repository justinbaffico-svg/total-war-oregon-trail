import * as THREE from 'three';
import { MAP_H, MAP_W } from '@/core/geo';
import { angDiff, clamp, damp, lerp, smooth } from '@/core/math';
import { settings } from '@/core/settings';
import type { World } from './world';
export interface RigEvents { hover(x: number, y: number): void; leave(): void; tap(x: number, y: number, touch: boolean): void; order(x: number, y: number): void }
const NEAR = 9.5;
/** Total War style camera. zoom 0 = the whole West, 1 = boots on the ground. */
export class Rig {
  cam = new THREE.PerspectiveCamera(34, 1.6, .5, 900); zoom = .5; tZoom = .5; x = MAP_W / 2; z = MAP_H / 2; tx = this.x; tz = this.z; yaw = 0; tYaw = 0; focus = new THREE.Vector3(); dist = 80; enabled = true; far = 215; moved = 0;
  private fy = 0; private keys = new Set<string>(); private ptr = new Map<number, { x: number; y: number; x0: number; y0: number; b: number; t: number; g: THREE.Vector3 | null }>(); private dragging = false; private pinch: { d: number; a: number; cx: number; cy: number } | null = null; private hoverXY: [number, number] | null = null; private long = 0; private off: (() => void)[] = []; private vx = 0; private vz = 0; private fly = 0; private ramp = 0; private rampLen = .3;
  constructor(private el: HTMLCanvasElement, private w: World, private ev: RigEvents, private active: () => boolean) {
    const on = <K extends keyof HTMLElementEventMap>(t: EventTarget, k: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { t.addEventListener(k, f as EventListener, o); this.off.push(() => t.removeEventListener(k, f as EventListener, o)); };
    on(el, 'contextmenu', e => { if (this.active()) e.preventDefault(); });
    on(el, 'pointerdown', e => this.down(e)); on(window, 'pointermove', e => this.move(e)); on(window, 'pointerup', e => this.up(e, false)); on(window, 'pointercancel', e => this.up(e, true));
    on(el, 'pointerleave', () => { this.hoverXY = null; this.ev.leave(); });
    on(el, 'wheel', e => { if (!this.active() || !this.enabled) return; e.preventDefault(); const d = clamp(e.deltaY * (e.deltaMode ? 24 : 1), -160, 160); this.zoomAt(-d * (e.ctrlKey ? .0052 : .00125), e.clientX, e.clientY); }, { passive: false });
    on(window, 'keydown', e => { if (!this.active() || !this.enabled || e.metaKey || e.ctrlKey || e.altKey) return; const t = e.target as HTMLElement | null; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return; this.keys.add(e.code); });
    on(window, 'keyup', e => this.keys.delete(e.code)); on(window, 'blur' as never, () => { this.keys.clear(); this.ptr.clear(); this.pinch = null; });
  }
  private distOf(z: number) { return NEAR * Math.pow(this.far / NEAR, 1 - z); }
  /** metres-free height above which the diorama is seen */
  private pitchOf(z: number) { return lerp(.40, 1.10, smooth(1.02, .28, z)); }
  /** pointer → point on terrain */
  ground(px: number, py: number, out = new THREE.Vector3()): THREE.Vector3 | null {
    const r = this.el.getBoundingClientRect(), o = this.cam.position, d = _d.set((px - r.left) / r.width * 2 - 1, -(py - r.top) / r.height * 2 + 1, .5).unproject(this.cam).sub(o).normalize(); if (d.y > -.01) return null;
    let t = Math.max(0, (11 - o.y) / d.y), prev = t; const tEnd = (-.2 - o.y) / d.y, st = Math.max(.12, (tEnd - t) / 260);
    for (; t <= tEnd + st; t += st) { const y = o.y + d.y * t; if (y <= this.w.groundY(o.x + d.x * t, o.z + d.z * t)) { let a = prev, b = t; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (o.y + d.y * m <= this.w.groundY(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; } return out.set(o.x + d.x * b, o.y + d.y * b, o.z + d.z * b); } prev = t; }
    return out.set(o.x + d.x * tEnd, 0, o.z + d.z * tEnd);
  }
  private plane(px: number, py: number, y: number, out: THREE.Vector3) { const r = this.el.getBoundingClientRect(), o = this.cam.position; _d.set((px - r.left) / r.width * 2 - 1, -(py - r.top) / r.height * 2 + 1, .5).unproject(this.cam).sub(o).normalize(); if (_d.y > -.03) return null; return out.copy(o).addScaledVector(_d, (y - o.y) / _d.y); }
  private zoomAt(dz: number, px: number, py: number) {
    const z0 = this.tZoom, z1 = clamp(z0 + dz); this.tZoom = z1; this.fly = 0; if (z1 === z0) return; const g = this.ground(px, py, _g); if (!g) return; const k = 1 - this.distOf(z1) / this.distOf(z0); this.tx += (clamp(g.x, 0, MAP_W) - this.tx) * k * (dz > 0 ? 1 : .55); this.tz += (clamp(g.z, 0, MAP_H) - this.tz) * k * (dz > 0 ? 1 : .55); this.bound();
  }
  private bound() { const f = smooth(.42, 0, this.tZoom), cx = MAP_W / 2, cz = MAP_H / 2 + 15, hx = lerp(cx - 2, 12, f), hz = lerp(cz - 3, 8, f); const asp = this.cam.aspect < 1 ? 1 : 0; this.tx = clamp(this.tx, cx - Math.max(hx, asp * 88), cx + Math.max(hx, asp * 88)); this.tz = clamp(this.tz, cz - hz, cz + hz); }
  private down(e: PointerEvent) {
    if (!this.active()) return; if (e.button === 1) e.preventDefault(); this.el.focus?.({ preventScroll: true }); const g = this.ground(e.clientX, e.clientY); this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, b: e.button, t: performance.now(), g }); try { this.el.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    this.moved = 0; this.fly = 0; this.vx = this.vz = 0; if (this.ptr.size === 1) this.dragging = false; else { this.dragging = true; this.startPinch(); }
    clearTimeout(this.long); if (e.pointerType === 'touch' && this.ptr.size === 1) this.long = window.setTimeout(() => { const p = this.ptr.get(e.pointerId); if (p && !this.dragging && this.enabled) { this.dragging = true; navigator.vibrate?.(18); this.ev.order(p.x, p.y); } }, 480);
  }
  private startPinch() { const [a, b] = [...this.ptr.values()]; if (!b) { this.pinch = null; return; } this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; }
  private move(e: PointerEvent) {
    if (!this.active()) return; const p = this.ptr.get(e.pointerId); if (e.pointerType !== 'touch') { if (e.target === this.el || p) this.hoverXY = [e.clientX, e.clientY]; else if (this.hoverXY) { this.hoverXY = null; this.ev.leave(); } }
    if (!p) { if (e.pointerType !== 'touch' && e.target === this.el && this.enabled) this.ev.hover(e.clientX, e.clientY); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y, px = p.x, py = p.y; p.x = e.clientX; p.y = e.clientY; const thr = e.pointerType === 'touch' ? 11 : 5; if (!this.dragging && Math.hypot(p.x - p.x0, p.y - p.y0) > thr) { this.dragging = true; clearTimeout(this.long); }
    if (!this.dragging || !this.enabled) return;
    if (this.ptr.size >= 2 && this.pinch) { const o = this.pinch; this.startPinch(); const n = this.pinch!; this.pan(o.cx, o.cy, n.cx, n.cy); if (o.d > 0) this.zoomAt(Math.log(n.d / o.d) / Math.log(this.far / NEAR), n.cx, n.cy); this.tYaw -= clamp(angDiff(o.a, n.a), -.3, .3); this.zoom = damp(this.zoom, this.tZoom, 30, .016); return; }
    if (p.b === 1) { this.tYaw += dx * .006; this.tZoom = clamp(this.tZoom + dy * -.0011); } else if (p.b === 0) this.pan(px, py, p.x, p.y);
  }
  private pan(x0: number, y0: number, x1: number, y1: number) { const a = this.plane(x0, y0, this.fy, _a), b = this.plane(x1, y1, this.fy, _b); if (!a || !b) return; const lim = this.dist * .5, dx = clamp(a.x - b.x, -lim, lim), dz = clamp(a.z - b.z, -lim, lim); const ox = this.tx, oz = this.tz; this.tx += dx; this.tz += dz; this.bound(); this.x += this.tx - ox; this.z += this.tz - oz; this.vx = this.vx * .6 + (this.tx - ox) * .4; this.vz = this.vz * .6 + (this.tz - oz) * .4; }
  private up(e: PointerEvent, cancel: boolean) {
    const p = this.ptr.get(e.pointerId); if (!p) return; this.ptr.delete(e.pointerId); clearTimeout(this.long); if (this.ptr.size >= 2) this.startPinch(); else this.pinch = null; if (!this.active() || cancel || !this.enabled) return;
    if (this.dragging) { if (!this.ptr.size && p.b === 0 && Math.hypot(this.vx, this.vz) > .002 * this.dist) { this.tx += this.vx * 7; this.tz += this.vz * 7; this.bound(); } return; }
    if (p.b === 0) this.ev.tap(e.clientX, e.clientY, e.pointerType === 'touch'); else if (p.b === 2) this.ev.order(e.clientX, e.clientY);
  }
  go(x: number, z: number, zoom?: number, slow = 3.2, ease = .35) { this.ramp = 0; this.rampLen = ease; this.tx = x; this.tz = z; if (zoom !== undefined) this.tZoom = clamp(zoom); this.fly = slow; this.bound(); }
  snap() { this.x = this.tx; this.z = this.tz; this.zoom = this.tZoom; this.yaw = this.tYaw; this.fy = this.w.groundY(this.x, this.z); }
  resize(w: number, h: number) { this.cam.aspect = w / h; const t = Math.tan(this.cam.fov * Math.PI / 360); this.far = clamp(Math.max(MAP_W * 1.02 / (2 * t * this.cam.aspect), MAP_H * .98 / (2 * t)), 200, 340); this.cam.updateProjectionMatrix(); this.bound(); }
  update(dt: number) {
    const k = this.enabled ? this.keys : _none, has = (...c: string[]) => c.some(x => k.has(x)); let mx = +has('KeyD', 'ArrowRight') - +has('KeyA', 'ArrowLeft'), mz = +has('KeyS', 'ArrowDown') - +has('KeyW', 'ArrowUp'); const rot = +has('KeyE') - +has('KeyQ');
    if (settings.edgeScroll && this.enabled && this.hoverXY && !this.ptr.size) { const [x, y] = this.hoverXY, m = 10; if (x < m) mx--; if (x > innerWidth - m) mx++; if (y < m) mz--; if (y > innerHeight - m) mz++; }
    if (mx || mz) { this.fly = 0; const s = this.dist * .85 * dt * (has('ShiftLeft', 'ShiftRight') ? 2 : 1) / Math.hypot(mx, mz), c = Math.cos(this.yaw), n = Math.sin(this.yaw); this.tx += (mx * c - mz * n) * s; this.tz += (mz * c + mx * n) * s; this.bound(); }
    this.tYaw += rot * dt * 1.5; if (!rot && !this.ptr.size && Math.abs(angDiff(this.tYaw, 0)) < .06) this.tYaw = damp(this.tYaw, Math.round(this.tYaw / 6.283185) * 6.283185, 3, dt);
    this.ramp += dt; const rk = this.fly ? Math.pow(clamp(this.ramp / this.rampLen), 2.2) : 1, f = (this.fly || 9) * rk; this.x = damp(this.x, this.tx, f, dt); this.z = damp(this.z, this.tz, f, dt); this.zoom = damp(this.zoom, this.tZoom, (this.fly || 7) * rk, dt); this.yaw = damp(this.yaw, this.tYaw, 9, dt); this.dist = this.distOf(this.zoom);
    this.fy = damp(this.fy, this.w.groundY(this.x, this.z), 5, dt); const p = this.pitchOf(this.zoom), h = Math.sin(p) * this.dist, b = Math.cos(p) * this.dist, lift = lerp(.6, 0, smooth(.9, .5, this.zoom));
    this.focus.set(this.x, this.fy + lift, this.z); const c = this.cam.position; c.set(this.x - Math.sin(this.yaw) * b, this.fy + lift + h, this.z + Math.cos(this.yaw) * b);
    let g = -9; for (const [q, v] of _near) g = Math.max(g, this.w.groundY(c.x + q, c.z + v)); if (c.y < g + 1.5) c.y = g + 1.5; this.cam.lookAt(this.focus); this.cam.near = Math.max(.2, this.dist * .04); this.cam.far = this.dist * 5 + 420; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
  }
  dispose() { this.off.forEach(f => f()); clearTimeout(this.long); }
}
const _d = new THREE.Vector3(), _g = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _none = new Set<string>(), _near = [[0, 0], [.8, 0], [-.8, 0], [0, .8], [0, -.8]];
