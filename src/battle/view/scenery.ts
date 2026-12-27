import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BattleField, BattleSetup, PropKind, TreeKind, WallSeg } from '@/core/types';
import { FACTION } from '@/data/factions';
import { RNG } from '@/core/rng';
import { clamp, smooth } from '@/core/math';
import { buildLandmark, buildProp, buildStructure, buildTree, buildWall, foliageMaterial, structureMaterial, structureUniforms } from '@/models/structures';
import type { Env } from './env';
import type { Terrain } from './terrain';
import type { Vfx } from './vfx';
import { Q_IDX, type Quality, type SharedU } from './util';

const BG: Record<Env['bg'], [TreeKind, number][]> = { alpine: [['fir', 6], ['pine', 2]], forest: [['fir', 5], ['pine', 3]], hills: [['oak', 3], ['sage', 3]], mesa: [['sage', 7], ['joshua', 2], ['rock', 1]], buttes: [['sage', 6], ['redrock', 1], ['pine', 1]], flat: [], coast: [['oak', 3], ['palm', 2]] };
interface TreeSet { near: THREE.InstancedMesh; far: THREE.InstancedMesh; m: THREE.Matrix4[]; x: Float32Array; z: Float32Array; c: THREE.Color[]; leafy: boolean }
interface Fall { mesh: THREE.Mesh; w: WallSeg; t: number; rub: THREE.Mesh; y: number; dir: number }

export class Scenery {
  group = new THREE.Group(); private sets: TreeSet[] = []; private lx = 1e9; private lz = 1e9; private wallGeo: (THREE.BufferGeometry | null)[] = []; private wallMesh: THREE.Mesh | null = null; private range: [number, number][] = []; private broken: boolean[] = []; private falls: Fall[] = []; private wallHit: number[] = [];
  private low = false; /** extra clearance so canopies never swallow the camera */ clear = 0; townFires: { x: number; y: number; z: number; s: number }[] = []; private lod: number; tops: { x: number; z: number; r: number; y: number }[] = []; private own: THREE.Material[] = [];
  constructor(private F: BattleField, private S: BattleSetup, private T: Terrain, private env: Env, q: Quality) {
    this.lod = [25, 55, 95, 150][Q_IDX[q]]; const mat = structureMaterial(), rng = new RNG(F.seed ^ 0x51f3), at = (g: THREE.BufferGeometry, x: number, y: number, z: number, r: number, s = 1) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, r), new THREE.Vector3(s, s, s)));
    structureUniforms.uNight.value = Math.max(env.night, smooth(.2, .06, env.sunDir.y) * .75, env.wet * .35); structureUniforms.uWind.value = clamp(env.wind.length() * .8, .5, 3.4); structureUniforms.uSnow.value = env.snow > .3 ? env.snow : 0;
    /* buildings and props: two merged meshes, two draw calls */
    const G: THREE.BufferGeometry[] = [], P: THREE.BufferGeometry[] = [], arch = S.siege?.arch ?? ({ farmland: 'farm', plains: 'farm', playa: 'playa', alpine: 'alpine', forest: 'backwoods', rainforest: 'timber', coast: 'suburb' } as const)[S.biome as 'plains'] ?? 'ranch', dc = FACTION[S.sides[1].faction].color, muted = ['#8a4a38', '#5d6b73', '#7a6a4a', '#6a4f3c', '#4f6350'];
    for (const s of F.structures) {
      const y = Math.min(T.height(s.x - s.w / 2, s.z - s.d / 2), T.height(s.x + s.w / 2, s.z - s.d / 2), T.height(s.x - s.w / 2, s.z + s.d / 2), T.height(s.x + s.w / 2, s.z + s.d / 2), T.height(s.x, s.z)) - .12;
      if (s.kind === 'landmark' && S.siege?.landmark) { const g = buildLandmark(S.siege.landmark, dc); g.computeBoundingBox(); const b = g.boundingBox!, foot = Math.max(b.max.x - b.min.x, b.max.z - b.min.z), k = Math.min(1.25, 27 / foot, 74 / b.max.y); G.push(at(g, s.x, y, s.z, Math.PI, k)); this.tops.push({ x: s.x, z: s.z, r: foot * k / 2, y: y + b.max.y * k }); continue; }
      G.push(at(buildStructure(s.kind, arch, s.w, s.d, s.h, s.seed, S.siege ? dc : muted[s.seed % 5]), s.x, y, s.z, S.siege ? (s.seed % 6 ? Math.PI : 0) : (s.seed & 1) * Math.PI)); this.tops.push({ x: s.x, z: s.z, r: s.r, y: y + s.h });
    }
    const roadYaw = (x: number, z: number) => { let b = 1e9, a = 0; for (const r of F.roads) for (let i = 1; i < r.length; i++) { const p = r[i - 1], n = r[i], d = (p.x + n.x) / 2 - x, e = (p.z + n.z) / 2 - z, k = d * d + e * e; if (k < b) { b = k; a = Math.atan2(n.x - p.x, n.z - p.z); } } return { a, d: Math.sqrt(b) }; };
    const poles: THREE.Vector3[] = [], cars = ['#b8453a', '#4a6f8a', '#d9d2c0', '#6e7a4c', '#c99a3a', '#3f4247', '#8c5a3c'];
    for (const p of F.props) {
      const ry = roadYaw(p.x, p.z), r0 = new RNG(p.seed), align = ry.d < 26 && (p.kind === 'car' || p.kind === 'bus' || p.kind === 'rv' || p.kind === 'powerline'), sign = p.kind === 'sign_highway' || p.kind === 'billboard' || p.kind === 'sign_trail';
      const yaw = p.kind === 'fence' ? 0 : p.kind === 'powerline' ? ry.a : align ? ry.a + (r0.chance(.5) ? Math.PI : 0) + r0.range(-.5, .5) * (r0.chance(.3) ? 2.2 : .5) : sign ? ry.a + (p.z > 0 ? 0 : Math.PI) + r0.range(-.15, .15) : p.kind === 'streetlight' ? (p.x > 0 ? -1 : 1) * Math.PI / 2 : r0.range(0, 6.28), y = T.height(p.x, p.z) - .03;
      const g = buildProp(p.kind, p.seed, p.kind === 'car' ? r0.pick(cars) : undefined); if (p.kind === 'powerline') { g.computeBoundingBox(); poles.push(new THREE.Vector3(p.x, y + g.boundingBox!.max.y * .95, p.z)); } P.push(at(g, p.x, y, p.z, yaw));
    }
    for (const [list, name] of [[G, 'structures'], [P, 'props']] as const) if (list.length) { const g = mergeGeometries(list, false); if (!g) { console.warn('merge failed', name); continue; } for (const x of list) x.dispose(); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.name = name; this.group.add(m); }
    if (poles.length > 1) { const v: number[] = [], c0 = new THREE.Vector3(); poles.sort((a, b) => a.z - b.z); for (let i = 1; i < poles.length; i++) { const a = poles[i - 1], b = poles[i]; if (a.distanceTo(b) > 70 || rng.chance(.12)) continue; for (const o of [-1.1, 0, 1.1]) { let px = a.x + o, py = a.y, pz = a.z; for (let k = 1; k <= 10; k++) { const t = k / 10; c0.lerpVectors(a, b, t); const y = c0.y - 4 * t * (1 - t) * 2.2; v.push(px, py, pz, c0.x + o, y, c0.z); px = c0.x + o; py = y; pz = c0.z; } } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); const lm = new THREE.LineBasicMaterial({ color: 0x15120f, transparent: true, opacity: .7 }); this.own.push(lm); this.group.add(new THREE.LineSegments(g, lm)); }
    this.buildTrees(q, rng); this.buildWalls(arch as never);
    /* a besieged town is already smouldering */
    if (S.siege) for (const s of F.structures) if (s.kind !== 'landmark' && rng.chance(.09)) this.townFires.push({ x: s.x + rng.range(-1, 1), y: T.height(s.x, s.z) + s.h * .72, z: s.z + rng.range(-1, 1), s: rng.range(1.1, 1.9) });
  }

  private buildTrees(q: Quality, rng: RNG) {
    const F = this.F, T = this.T, qi = Q_IDX[q], fol = foliageMaterial(), by = new Map<string, { x: number; z: number; s: number; r: number }[]>(), V = 3, hard = new Set<TreeKind>(['rock', 'redrock']);
    for (const t of F.trees) { const k = t.kind + '|' + (Math.abs(Math.round(t.x * 13 + t.z * 7)) % V); (by.get(k) ?? by.set(k, []).get(k)!).push({ x: t.x, z: t.z, s: t.s, r: rng.range(0, 6.28) }); }
    const M = (a: { x: number; z: number; s: number; r: number }, sink: number) => new THREE.Matrix4().compose(new THREE.Vector3(a.x, T.height(a.x, a.z) - sink, a.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rng.range(-.04, .04), a.r, rng.range(-.04, .04))), new THREE.Vector3(a.s, a.s * rng.range(.88, 1.16), a.s));
    const tint = (k: TreeKind) => { const c = new THREE.Color(1, 1, 1), v = rng.range(.78, 1.14); return hard.has(k) ? c.setRGB(v, v, v) : c.setRGB(v * rng.range(.9, 1.16), v, v * rng.range(.82, 1.02)); };
    for (const [key, list] of by) { const [kind, v] = key.split('|') as [TreeKind, string], mat = hard.has(kind) ? structureMaterial() : fol, mk = (lod: 0 | 1) => { const m = new THREE.InstancedMesh(buildTree(kind, lod, +v * 977 + 5), mat, list.length); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.setColorAt(0, WHITE); this.group.add(m); return m; }; this.sets.push({ near: mk(0), far: mk(1), m: list.map(a => M(a, .12)), x: Float32Array.from(list, a => a.x), z: Float32Array.from(list, a => a.z), c: list.map(() => tint(kind)), leafy: !hard.has(kind) && kind !== 'sage' && kind !== 'cactus' }); }
    /* woods and scrub beyond the playable edge */
    const bg = BG[this.env.bg], n = Math.round([500, 1500, 3200, 5200][qi] * ({ forest: 1, alpine: .85, hills: .28, mesa: .5, buttes: .4, flat: 0, coast: .4 })[this.env.bg]); if (!n || !bg.length) return; const H = F.size / 2, lists = new Map<TreeKind, THREE.Matrix4[]>(), cl = [] as [number, number][]; for (let i = 0; i < 60; i++) { const a = rng.range(0, 6.283), r = H + 30 + Math.pow(rng.next(), 1.4) * 620; cl.push([Math.sin(a) * r * 1.15, Math.cos(a) * r * 1.15]); }
    for (let i = 0, g = 0; i < n && g < n * 6; g++) { let x: number, z: number; if (this.env.bg === 'forest' || this.env.bg === 'alpine' ? rng.chance(.35) : rng.chance(.6)) { const a = rng.range(0, 6.283), r = H + Math.pow(rng.next(), 1.6) * 640; x = Math.sin(a) * r * 1.25; z = Math.cos(a) * r * 1.25; } else { const c = rng.pick(cl); x = c[0] + rng.gauss() * 46; z = c[1] + rng.gauss() * 46; } if (Math.abs(x) < H + 1 && Math.abs(z) < H + 1) continue; const y = T.height(x, z); if (F.waterY !== null && y < F.waterY + 1) continue; if (Math.abs(T.height(x + 5, z) - y) + Math.abs(T.height(x, z + 5) - y) > 8) continue; let rd = 1e9; for (const r of F.roads) for (const e of [r[0], r[r.length - 1]]) if (Math.max(Math.abs(e.x), Math.abs(e.z)) > H - 4) rd = Math.min(rd, Math.abs(e.z) > H - 4 ? (Math.sign(z) === Math.sign(e.z) ? Math.abs(x - e.x) : 99) : (Math.sign(x) === Math.sign(e.x) ? Math.abs(z - e.z) : 99)); if (rd < 9) continue; const k = rng.weighted(bg, b => b[1])[0]; (lists.get(k) ?? lists.set(k, []).get(k)!).push(M({ x, z, s: rng.range(.85, 1.5), r: rng.range(0, 6.28) }, .3)); i++; }
    for (const [k, l] of lists) { const m = new THREE.InstancedMesh(buildTree(k, 1, 77), hard.has(k) ? structureMaterial() : fol, l.length); l.forEach((x, i) => { m.setMatrixAt(i, x); m.setColorAt(i, tint(k)); }); m.receiveShadow = false; m.frustumCulled = false; m.name = 'bgtrees'; this.group.add(m); }
  }

  private buildWalls(arch: Parameters<typeof buildWall>[0]) {
    const F = this.F, lvl = Math.max(1, this.S.siege?.walls ?? 1), G: THREE.BufferGeometry[] = []; if (!F.walls.length) return; let off = 0;
    for (const w of F.walls) { const g = buildWall(arch, Math.hypot(w.bx - w.ax, w.bz - w.az), w.height, lvl, w.gate ? 'gate' : w.tower ? 'tower' : 'wall').applyMatrix4(this.wallM(w)); const n = g.attributes.position.count; this.range.push([off, n]); off += n; G.push(g); this.wallGeo.push(g); this.broken.push(false); this.wallHit.push(0); }
    const m = mergeGeometries(G, false); if (!m) { console.warn('wall merge failed'); return; } this.wallMesh = new THREE.Mesh(m, structureMaterial()); this.wallMesh.castShadow = this.wallMesh.receiveShadow = true; this.wallMesh.name = 'walls'; this.group.add(this.wallMesh); F.walls.forEach((w, i) => { if (w.broken) this.breakWall(i, null, true); });
  }
  private wallM(w: WallSeg) { const x = (w.ax + w.bx) / 2, z = (w.az + w.bz) / 2, y = Math.min(this.T.height(w.ax, w.az), this.T.height(w.bx, w.bz), this.T.height(x, z)) - .25; return new THREE.Matrix4().makeRotationY(Math.atan2(w.bz - w.az, -(w.bx - w.ax))).setPosition(x, y, z); }
  private breakWall(i: number, fx: Vfx | null, instant = false) {
    if (this.broken[i] || !this.wallMesh) return; this.broken[i] = true; const w = this.F.walls[i], [o, n] = this.range[i], p = this.wallMesh.geometry.attributes.position as THREE.BufferAttribute; for (let k = o; k < o + n; k++) p.setXYZ(k, w.ax, -80, w.az); p.addUpdateRange(o * 3, n * 3); p.needsUpdate = true;
    const lvl = Math.max(1, this.S.siege?.walls ?? 1), L = Math.hypot(w.bx - w.ax, w.bz - w.az), M = this.wallM(w), rub = new THREE.Mesh(buildWall(this.S.siege?.arch ?? 'ruin', L, w.height, lvl, 'rubble'), structureMaterial()); rub.applyMatrix4(M); rub.castShadow = rub.receiveShadow = true; this.group.add(rub);
    if (instant) return; const g = this.wallGeo[i]!; g.applyMatrix4(M.clone().invert()); const mesh = new THREE.Mesh(g, structureMaterial()); mesh.applyMatrix4(M); mesh.castShadow = true; this.group.add(mesh); rub.scale.y = .05; this.falls.push({ mesh, w, t: 0, rub, y: mesh.position.y, dir: Math.random() < .5 ? 1 : -1 });
    if (fx) { const y = this.T.height((w.ax + w.bx) / 2, (w.az + w.bz) / 2); for (let k = 0; k < 10; k++) { const t = k / 9, x = w.ax + (w.bx - w.ax) * t, z = w.az + (w.bz - w.az) * t; const fc = FACTION[this.S.sides[1].faction]; for (let j = 0; j < 9; j++) fx.rubble(x, y + Math.random() * w.height, z, 1, 7, [fc.color, '#a59a88', fc.accent, '#7a5a3c', fc.color2][(Math.random() * 5) | 0], 1.3); for (let j = 0; j < 15; j++) fx.p(j & 1, x, y + Math.random() * w.height * .8, z, (Math.random() - .5) * 15, 1 + Math.random() * 3.5, (Math.random() - .5) * 15, 3.5 + Math.random() * 3.5, 3, 10, this.env.dust, .6, { lit: true, drag: 1.5, g: -.05 }); } fx.onShake(.9, (w.ax + w.bx) / 2, (w.az + w.bz) / 2); }
  }
  wallShake(i: number) { this.wallHit[i] = 1; }
  /** ray vs. standing wall segments for order picking */
  pickWall(ro: THREE.Vector3, rd: THREE.Vector3, maxD: number): number {
    let best = -1, bd = maxD; this.F.walls.forEach((w, i) => { if (w.broken) return; const nx = w.bz - w.az, nz = -(w.bx - w.ax), L = Math.hypot(nx, nz) || 1, den = (rd.x * nx + rd.z * nz) / L; if (Math.abs(den) < 1e-3) return; const t = ((w.ax - ro.x) * nx + (w.az - ro.z) * nz) / L / den; if (t < 0 || t > bd) return; const x = ro.x + rd.x * t, y = ro.y + rd.y * t, z = ro.z + rd.z * t, u = ((x - w.ax) * (w.bx - w.ax) + (z - w.az) * (w.bz - w.az)) / (L * L), g = this.T.height(w.ax, w.az); if (u > -.05 && u < 1.05 && y > g - 1 && y < g + w.height + 1) { bd = t; best = i; } }); return best;
  }
  update(dt: number, t: number, cam: THREE.Vector3, fx: Vfx) {
    structureUniforms.uTime.value = t;
    const low = cam.y - this.T.height(cam.x, cam.z) < 16; if (Math.hypot(cam.x - this.lx, cam.z - this.lz) > (low ? .5 : 5) || low !== this.low) { this.low = low; this.lx = cam.x; this.lz = cam.z; for (const s of this.sets) { let a = 0, b = 0; const hi = Math.max(0, cam.y - 45); for (let i = 0; i < s.m.length; i++) { const d = Math.hypot(s.x[i] - cam.x, s.z[i] - cam.z) + hi; if (low && s.leafy && d - hi < 5.6 + this.clear) continue; const m = d < this.lod ? s.near : s.far, k = d < this.lod ? a++ : b++; m.setMatrixAt(k, s.m[i]); m.setColorAt(k, s.c[i]); } for (const [m, c] of [[s.near, a], [s.far, b]] as const) { m.count = c; m.visible = c > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } } }
    for (let i = 0; i < this.F.walls.length; i++) if (this.F.walls[i].broken && !this.broken[i]) this.breakWall(i, fx);
    for (let i = this.falls.length - 1; i >= 0; i--) { const f = this.falls[i]; f.t += dt; const k = Math.min(1, f.t / 1.15), e = k * k; f.mesh.position.y = f.y - e * f.w.height * 1.15; f.mesh.rotateX(f.dir * dt * .32 * k); f.mesh.rotateZ((Math.random() - .5) * .012); f.rub.scale.y = Math.min(1, .05 + e); if (k >= 1) { this.group.remove(f.mesh); f.mesh.geometry.dispose(); f.rub.scale.y = 1; this.falls.splice(i, 1); } }
  }
  dispose() { this.group.traverse(o => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); }); for (const g of this.wallGeo) g?.dispose(); for (const m of this.own) m.dispose(); structureUniforms.uSnow.value = 0; structureUniforms.uNight.value = 0; }
}
const UP = new THREE.Vector3(0, 1, 0), WHITE = new THREE.Color(1, 1, 1);
