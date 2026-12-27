import * as THREE from 'three';
import type { Engine } from '@/core/engine';
import { makePost, type Post } from '@/core/post';
import { settings } from '@/core/settings';
import type { FactionId, Screen, UnitDef } from '@/core/types';
import { FACTION } from '@/data/factions';
import { rosterOf, UNIT } from '@/data/units';
import { createFigure } from '@/models/units';
import { at, box, C, disposeTree, merge, motes, paint, posterSky, solid, type Motes } from './diorama';

/** Best-looking trio for the group shot: the big thing at the back, then a rider, then somebody on foot. */
export function signature(f: FactionId): UnitDef[] {
  const r = rosterOf(f), big = [...r].filter(d => d.cat === 'monster' || d.cat === 'siege').sort((a, b) => b.tier - a.tier)[0], cav = [...r].filter(d => d.cat === 'cavalry').sort((a, b) => b.tier - a.tier)[0], foot = [...r].filter(d => d.model.kind === 'human' && d.cat !== 'cavalry').sort((a, b) => b.tier - a.tier);
  return [big, cav, foot[0], foot[1], ...r].filter((d, i, a) => d && a.indexOf(d) === i).slice(0, 5);
}
type Fig = ReturnType<typeof createFigure>;
/** A sawn log turntable in front of a sunburst in the faction's own colours. Drag to spin. */
export class SelectScene implements Screen {
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(28, 1, .1, 1200);
  private post: Post; private table = new THREE.Group(); private figs: Fig[] = []; private sky; private ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; private spin = .5; private vel = 0; private drag: number | null = null; private pop = 1; private dust: Motes; private rim: THREE.DirectionalLight; private off: (() => void)[] = []; private hills: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  /** where the turntable sits on screen: fraction of width / height, and how much of the height it may use */
  frame = { x: .5, y: .55, size: 1 };
  constructor(engine: Engine) {
    const s = this.scene, sd = new THREE.Vector3(.06, .10, -1); this.sky = posterSky({ top: '#0f5068', mid: '#ee8f45', low: '#ffc766', sun: '#fff0b8', sunDir: sd, rays: .9, bands: 8, sunSize: .13, gain: 1.15 }); s.add(this.sky);
    const key = new THREE.DirectionalLight('#ffd9a2', 3.6); key.position.set(5, 9, 8); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -7, right: 7, top: 8, bottom: -5, near: 1, far: 30 }); key.shadow.normalBias = .03; key.shadow.radius = 5; this.rim = new THREE.DirectionalLight('#ffffff', 3.4); this.rim.position.set(-5, 5, -8); s.add(key, this.rim, new THREE.HemisphereLight('#ffe8c8', '#6a4a3a', 1.7));
    let sdv = 9; const r = () => (sdv = (sdv * 16807) % 2147483647) / 2147483647, g: THREE.BufferGeometry[] = [], add = (x: THREE.BufferGeometry, c: string, j = .12) => g.push(paint(x, c, j, r));
    add(at(new THREE.CylinderGeometry(3.6, 3.75, .7, 40), 0, -.35, 0), '#5b3a22', .35); add(at(new THREE.CylinderGeometry(3.42, 3.42, .04, 48), 0, .0, 0), '#c79a62', .05); for (const [a, c] of [[3.05, '#a87a48'], [2.6, '#c79a62'], [2.2, '#a87a48'], [1.72, '#c79a62'], [1.3, '#ad804c'], [.8, '#c79a62'], [.35, '#9a6d3e']] as [number, string][]) add(at(new THREE.CylinderGeometry(a, a, .04, 44), 0, .004 + (3.4 - a) * .004, 0), c, .05);
    const log = new THREE.Mesh(merge(g), solid()); log.receiveShadow = true; this.table.add(log); this.ring = new THREE.Mesh(new THREE.TorusGeometry(3.68, .09, 6, 64).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: .5 })); this.ring.position.y = -.02; this.table.add(this.ring); s.add(this.table);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(46, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8d6a3c', roughness: 1 })); ground.position.y = -.7; ground.receiveShadow = true; s.add(ground);
    for (let k = 0; k < 3; k++) { const pts: number[] = [], z = -70 + k * 17, W = 240, n = 26, y = (i: number) => (9 - k * 2.6) * (.35 + .65 * Math.abs(Math.sin(i * 1.7 + k * 2.1) * Math.cos(i * .63 + k))) + (i % 2 ? 1.3 : 0); for (let i = 0; i < n; i++) { const x0 = -W / 2 + i * W / n, x1 = x0 + W / n; pts.push(x0, -3, z, x1, -3, z, x1, y(i + 1), z, x0, -3, z, x1, y(i + 1), z, x0, y(i), z); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); const m = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); this.hills.push(m); s.add(m); }
    void box; this.dust = motes(60, .05, C('#ffe0a0').multiplyScalar(2.2), THREE.AdditiveBlending, (p, v) => { p.set((Math.random() - .5) * 12, Math.random() * 5, (Math.random() - .5) * 7); v.set(-.15, .06, 0); return 4 + Math.random() * 5; }, .55); s.add(this.dust.points);
    this.post = makePost(engine.renderer, s, this.camera, { ao: .5, bloom: .3, bloomThreshold: 1.3, saturation: .24, contrast: .14, vignette: .36 });
    const c = engine.canvas, on = <K extends keyof HTMLElementEventMap>(t: EventTarget, k: K, f: (e: PointerEvent) => void) => { t.addEventListener(k, f as EventListener); this.off.push(() => t.removeEventListener(k, f as EventListener)); };
    on(c, 'pointerdown', e => { this.drag = e.clientX; }); on(window, 'pointermove', e => { if (this.drag == null) return; const d = e.clientX - this.drag; this.drag = e.clientX; this.spin += d * .011; this.vel = d * .5; }); on(window, 'pointerup', () => { this.drag = null; }); on(window, 'pointercancel', () => { this.drag = null; });
    this.resize(innerWidth, innerHeight);
  }
  show(f: FactionId, only?: string) {
    const F = FACTION[f]; for (const x of this.figs) { this.table.remove(x.object); x.dispose(); } this.figs = [];
    const a = C(F.color), u = this.sky.material.uniforms, hsl = { h: 0, s: 0, l: 0 }; a.getHSL(hsl); u.a.value.setHSL(hsl.h, hsl.s * .75, .13); u.b.value.setHSL(hsl.h, Math.min(.9, hsl.s * .95), .34); u.c.value.setHSL(hsl.h + .02, Math.min(.85, hsl.s), .62); u.s.value.copy(C('#fff0c4')); this.hills.forEach((m, i) => m.material.color.setHSL(hsl.h, hsl.s * .55, .22 - i * .055)); this.ring.material.color.copy(a); this.rim.color.copy(a).lerp(C('#ffffff'), .5);
    const list = only ? [UNIT[only]].filter(Boolean) : signature(f).slice(0, 4), spots: [number, number, number, number][] = only ? [[0, 0, 0, 1.7]] : [[.5, -1.05, .35, 1.05], [-1.75, .55, -.25, 1.3], [.55, 1.85, .1, 1.6], [2.2, 1.05, .45, 1.5]];
    list.forEach((d, i) => { try { const fig = createFigure(d.model, F.color, F.color2), o = fig.object; const b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3()), [x, z, ry, k] = spots[i], lim = only ? 4.1 : i === 0 ? 4.4 : i === 1 ? 2.8 : 2.6, m = Math.max(sz.x, sz.y, sz.z * .8) || 1; o.scale.multiplyScalar(Math.min(k, lim / m) * (only && m < 2.4 ? 1.15 : 1)); o.position.set(x, .04, z); o.rotation.y = ry; o.traverse(q => { (q as THREE.Mesh).castShadow = true; (q as THREE.Mesh).receiveShadow = true; }); fig.setAnim(0); this.table.add(o); this.figs.push(fig); } catch (e) { console.warn('figure', d.id, e); } });
    if (only) this.figs[0]?.setAnim(UNIT[only].range ? 4 : 3); this.spin = only ? .5 : .28; this.vel = 0; this.pop = 0;
  }
  resize(w: number, h: number) { this.camera.aspect = w / h; this.post.resize(w, h); this.layout(); }
  layout() { const c = this.camera, w = innerWidth, h = innerHeight; c.setViewOffset(w, h, (.5 - this.frame.x) * w, (.55 - this.frame.y) * h, w, h); c.updateProjectionMatrix(); }
  update(dt: number, t: number) {
    const still = settings.reducedMotion; if (this.drag == null) { this.vel *= Math.exp(-dt * 3); this.spin += this.vel * dt + (still ? 0 : dt * .16); } this.pop = Math.min(1, this.pop + dt * 2.6); const e = 1 - Math.pow(1 - this.pop, 3), d = 15.5 / this.frame.size;
    this.table.rotation.y = this.spin - (1 - e) * 1.4; this.figs.forEach((f, i) => { f.object.position.y = .04 + (still ? 0 : (1 - e) * (1.2 + i * .4)); f.update(dt); });
    this.camera.position.set(0, 3.1 + d * .06, d); this.camera.lookAt(0, 1.45, 0); this.sky.position.copy(this.camera.position); this.sky.material.uniforms.t.value = still ? 0 : t * 2; this.dust.update(dt, t); this.post.render(dt);
  }
  dispose() { this.off.forEach(f => f()); this.figs.forEach(f => f.dispose()); this.dust.dispose(); disposeTree(this.scene); this.post.dispose(); }
}
