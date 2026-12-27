import * as THREE from 'three';
import { Anim, type BattleSimApi, type BUnit, type FactionId } from '@/core/types';
import { FACTION } from '@/data/factions';
import { angDiff, clamp, damp, lerp } from '@/core/math';
import { UnitBatch } from '@/models/units';
import type { Terrain } from './terrain';
import type { SharedU } from './util';

interface Toss { i: number; vx: number; vy: number; vz: number; h: number }
/** slot spacing, mirrors the sim so ghosts match where men will actually stand */
export function spacing(u: BUnit): { s: number; r: number; big: boolean } {
  const m = u.def.model, eng = m.kind === 'engine' || u.def.cat === 'siege', veh = m.kind === 'vehicle', large = veh || (m.kind === 'creature' && u.def.hp >= 900), cav = u.def.cat === 'cavalry', heavy = cav && u.def.hp > 300;
  return eng ? { s: 8, r: 8, big: true } : veh ? { s: 6.5, r: 8, big: true } : large ? { s: 5, r: 6, big: true } : cav ? { s: heavy ? 2.8 : 2.1, r: heavy ? 3.8 : 3, big: true } : { s: 1.05, r: 1.25, big: false };
}
export const defaultWidth = (u: BUnit) => { const m = u.def.model, one = m.kind === 'engine' || m.kind === 'vehicle' || u.def.cat === 'siege' || (m.kind === 'creature' && u.def.hp >= 900), ranks = one ? 1 : u.def.cat === 'cavalry' || u.def.range ? 3 : 4; return Math.max(1, Math.ceil(u.alive / ranks)) * spacing(u).s; };

/** Soldiers: interpolates the 20 Hz sim into per-frame instance transforms, plus tossed bodies and unit colours. */
export class Armies {
  batches: UnitBatch[] = []; x: Float32Array; y: Float32Array; z: Float32Array; r: Float32Array; ux: Float32Array; uz: Float32Array; private px: Float32Array; private py: Float32Array; private pz: Float32Array; private pr: Float32Array; private pt: Float32Array; private pa: Uint8Array; private cx: Float32Array; private cy: Float32Array; private cz: Float32Array; private cr: Float32Array; private ct: Float32Array; private ca: Uint8Array;
  private ox: Float32Array; private oy: Float32Array; private oz: Float32Array; private tosses: Toss[] = []; private lastT = -1; private iv = .05; private clock = 0; private first = true;
  hero = -1; /** hero-mode camera: anyone standing on the boom is hidden */ eye: THREE.Vector3 | null = null; /** extra clear width, and who to keep in view */ eyeW = 0; focus = -1; hover = -1; selected = new Set<number>(); flash = new Float32Array(0); group = new THREE.Group(); heroFreeze = 0; private bannerT = 0;
  /** a networked sim already interpolates its own arrays every frame */ private direct: boolean;
  constructor(scene: THREE.Scene, private sim: BattleSimApi, private T: Terrain, shadows: boolean) {
    this.direct = 'rtt' in sim && !('inner' in sim); const n = sim.soldiers.n, f = () => new Float32Array(n); [this.x, this.y, this.z, this.r, this.px, this.py, this.pz, this.pr, this.pt, this.cx, this.cy, this.cz, this.cr, this.ct, this.ox, this.oy, this.oz, this.flash] = Array.from({ length: 18 }, f); this.pa = new Uint8Array(n); this.ca = new Uint8Array(n);
    this.ux = Float32Array.from(sim.units, u => u.x); this.uz = Float32Array.from(sim.units, u => u.z);
    for (const u of sim.units) { const fd = FACTION[sim.setup.sides[u.side].faction]; this.batches.push(new UnitBatch(scene, u.def.model, u.count, fd.color, fd.accent, { castShadow: shadows })); }
  }
  private grab(first: boolean) { const s = this.sim.soldiers; if (!first) { this.px.set(this.cx); this.py.set(this.cy); this.pz.set(this.cz); this.pr.set(this.cr); this.pt.set(this.ct); this.pa.set(this.ca); } this.cx.set(s.x); this.cy.set(s.y); this.cz.set(s.z); this.cr.set(s.rot); this.ct.set(s.animT); this.ca.set(s.anim); if (first) { this.px.set(s.x); this.py.set(s.y); this.pz.set(s.z); this.pr.set(s.rot); this.pt.set(s.animT); this.pa.set(s.anim); } }
  /** call right after sim.step */
  update(dtSim: number, dt: number, cam: THREE.Camera, time: number) {
    const S = this.sim, s = S.soldiers, n = s.n; let a = 1; this.clock += dtSim;
    if (this.direct && S.phase !== 'deploy') { this.x.set(s.x); this.y.set(s.y); this.z.set(s.z); this.r.set(s.rot); this.ca.set(s.anim); this.ct.set(s.animT); }
    else if (S.phase === 'deploy') { // men hustle to where they are dragged instead of teleporting
      const k = 1 - Math.exp(-7 * dt); if (this.first) { this.x.set(s.x); this.y.set(s.y); this.z.set(s.z); this.r.set(s.rot); }
      for (let i = 0; i < n; i++) { const dx = s.x[i] - this.x[i], dz = s.z[i] - this.z[i]; this.x[i] += dx * k; this.z[i] += dz * k; this.y[i] = this.T.height(this.x[i], this.z[i]); const mv = dx * dx + dz * dz > .3; this.r[i] += angDiff(this.r[i], mv ? Math.atan2(dx, dz) : s.rot[i]) * k * 1.6; this.ca[i] = mv ? Anim.Run : s.anim[i]; this.ct[i] = mv ? time + s.seed[i] : s.animT[i]; }
      this.lastT = -1;
    } else {
      if (this.lastT < 0) { this.grab(true); this.px.set(this.x); this.py.set(this.y); this.pz.set(this.z); this.pr.set(this.r); this.lastT = S.time; this.clock = S.time; if (this.first) this.grab(true); }
      else if (S.time !== this.lastT) { this.iv = clamp(S.time - this.lastT, .008, .3); this.lastT = S.time; this.grab(false); if (this.clock < S.time || this.clock > S.time + this.iv * 2.5) this.clock = S.time; }
      a = clamp((this.clock - this.lastT) / this.iv);
      for (let i = 0; i < n; i++) { const dx = this.cx[i] - this.px[i], dz = this.cz[i] - this.pz[i]; if (dx * dx + dz * dz > 30) { this.x[i] = this.cx[i]; this.y[i] = this.cy[i]; this.z[i] = this.cz[i]; this.r[i] = this.cr[i]; } else { this.x[i] = this.px[i] + dx * a; this.y[i] = this.py[i] + (this.cy[i] - this.py[i]) * a; this.z[i] = this.pz[i] + dz * a; this.r[i] = this.pr[i] + angDiff(this.pr[i], this.cr[i]) * a; } }
    }
    /* bodies in flight */
    for (let k = this.tosses.length - 1; k >= 0; k--) { const t = this.tosses[k], i = t.i; t.vy -= 15 * dtSim; this.ox[i] += t.vx * dtSim; this.oz[i] += t.vz * dtSim; this.oy[i] += t.vy * dtSim; const g = this.T.height(this.x[i] + this.ox[i], this.z[i] + this.oz[i]) - this.y[i]; if (this.oy[i] <= g) { this.oy[i] = g; if (t.vy < -3.5) { t.vy *= -.32; t.vx *= .5; t.vz *= .5; } else { this.tosses.splice(k, 1); } } }
    const dep = S.phase === 'deploy', E = this.eye, H = this.focus, ex = E ? E.x : 0, ez = E ? E.z : 0, bx = E && H >= 0 ? this.x[H] - ex : 0, bz = E && H >= 0 ? this.z[H] - ez : 0, bl = Math.hypot(bx, bz) || 1;
    for (const u of S.units) {
      const b = this.batches[u.index], hl = this.hover === u.index ? .3 : this.selected.has(u.index) ? 0 : 0; let any = false;
      for (let j = 0; j < u.count; j++) {
        const i = u.first + j; let show = s.show[i] === 1; if (show) any = true; if (E && show && i !== H) { const dx = this.x[i] - ex, dz = this.z[i] - ez, k = (dx * bx + dz * bz) / bl, w = Math.abs(dx * bz - dz * bx) / bl; if (k > -.7 && k < bl - .35 && w < .42 + this.eyeW + b.radius + Math.max(0, bl - k) * .1) show = false; } let at: number, an = this.ca[i] as Anim;
        if (dep || a >= 1) at = this.ct[i]; else if (this.ca[i] === this.pa[i] && this.ct[i] >= this.pt[i]) at = lerp(this.pt[i], this.ct[i], a); else { at = this.ct[i] - this.iv * (1 - a); if (at < 0) { an = this.pa[i]; at = this.pt[i] + this.iv * a; } }
        if (this.flash[i] > 0) this.flash[i] = Math.max(0, this.flash[i] - dt * 5);
        const h = i === this.hero ? .09 : Math.max(hl * (an === Anim.Die || an === Anim.Dead ? 0 : 1), this.flash[i]);
        b.set(j, this.x[i] + this.ox[i], this.y[i] + this.oy[i], this.z[i] + this.oz[i], this.r[i], an, at, s.speed[i], s.seed[i], show, h);
      }
      b.commit(cam, time); void any; if (this.first) { this.ux[u.index] = u.x; this.uz[u.index] = u.z; } this.ux[u.index] = damp(this.ux[u.index], u.x, 8, dt); this.uz[u.index] = damp(this.uz[u.index], u.z, 8, dt);
    }
    this.first = false; void this.bannerT;
  }
  toss(i: number, vx: number, vy: number, vz: number) { if (this.tosses.length < 90 && !this.tosses.some(t => t.i === i)) this.tosses.push({ i, vx, vy, vz, h: 0 }); }
  officer(u: BUnit): number { const o = (u as BUnit & { officer?: number }).officer; if (o !== undefined && this.sim.soldiers.hp[o] > 0) return o; const s = this.sim.soldiers; for (let i = u.first; i < u.first + u.count; i++) if (s.hp[i] > 0 && s.show[i]) return i; return u.first; }
  dispose() { for (const b of this.batches) b.dispose(); }
}

/* ───────────── banners ───────────── */
const EMB: Partial<Record<FactionId, (g: CanvasRenderingContext2D) => void>> = {};
/** one standard per unit: pole, waving swallowtail with the faction crest */
export class Banners {
  mesh: THREE.InstancedMesh; private tex: THREE.CanvasTexture; private side: THREE.InstancedBufferAttribute; private bx: Float32Array; private bz: Float32Array; private by: Float32Array; private fall: Float32Array; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private s = new THREE.Vector3(); private mat: THREE.MeshStandardMaterial; private init = false;
  constructor(private sim: BattleSimApi, private A: Armies, private T: Terrain, sh: SharedU) {
    const n = sim.units.length, W = 384, H = 256, c = document.createElement('canvas'); c.width = W * 4; c.height = H; const g = c.getContext('2d')!; this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    const paint = (imgs: (HTMLImageElement | null)[]) => { for (let k = 0; k < 4; k++) { const sd = k & 1, gen = k > 1, f = FACTION[sim.setup.sides[sd].faction]; g.save(); g.translate(k * W, 0); g.clearRect(0, 0, W, H); g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W - 74, H / 2); g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.clip(); g.fillStyle = f.color; g.fillRect(0, 0, W, H); g.fillStyle = f.color2; g.fillRect(0, H - 52, W, 26); g.fillRect(0, 26, W, 12); g.fillStyle = f.accent; g.fillRect(0, H - 26, W, 26); if (gen) { g.strokeStyle = '#ffd86a'; g.lineWidth = 22; g.stroke(); g.setLineDash([9, 7]); g.strokeStyle = '#b8862a'; g.lineWidth = 8; g.stroke(); g.setLineDash([]); } const im = imgs[sd]; if (im) { const h = 206, w = h * (im.width / im.height || .83); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 10; g.drawImage(im, 138 - w / 2, 24, w, h); } else { g.fillStyle = '#f2e6c9'; g.beginPath(); g.arc(138, H / 2 - 6, 58, 0, 7); g.fill(); g.fillStyle = f.color; g.font = '900 74px "National Park",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(f.short[0], 138, H / 2); } g.restore(); } this.tex.needsUpdate = true; };
    paint([null, null]); import('@/portraits').then(async P => { const imgs = await Promise.all([0, 1].map(k => new Promise<HTMLImageElement | null>(r => { const im = new Image(220, 264); im.onload = () => r(im); im.onerror = () => r(null); let svg = P.crestSVG(sim.setup.sides[k as 0 | 1].faction); if (!/<svg[^>]*\swidth=/.test(svg)) svg = svg.replace('<svg', '<svg width="220" height="264"'); im.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(svg); }))); paint(imgs); }).catch(() => { });
    const pole = new THREE.CylinderGeometry(.035, .045, 3.7, 5); pole.translate(0, 1.85, 0); const fin = new THREE.ConeGeometry(.09, .34, 4); fin.translate(0, 3.85, 0); const cloth = new THREE.PlaneGeometry(1.75, 1.12, 14, 5); cloth.translate(.9, 3.02, 0);
    const parts = [pole, fin, cloth], P: number[] = [], N: number[] = [], U: number[] = [], K: number[] = [], I: number[] = []; for (let p = 0; p < 3; p++) { const o = P.length / 3; P.push(...parts[p].attributes.position.array); N.push(...parts[p].attributes.normal.array); U.push(...parts[p].attributes.uv.array); for (let i = 0; i < parts[p].attributes.position.count; i++) K.push(p === 2 ? 1 : 0); I.push(...Array.from(parts[p].index!.array, i => i + o)); parts[p].dispose(); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); geo.setIndex(I); this.side = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); geo.setAttribute('aSide', this.side); sim.units.forEach((u, i) => { this.side.array[i * 2] = u.side + (u.isGeneral ? 2 : 0); this.side.array[i * 2 + 1] = i * 1.7; });
    this.mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .85, alphaTest: .5, map: this.tex });
    const wave = `float wx=aK*uv.x; float wp=uTime*5.2+aSide.y-wx*5.5; float wa=wx*(.16+.05*sin(uTime*1.3+aSide.y)); transformed.z+=aK*wa*(sin(wp)+.4*sin(wp*1.9+uv.y*2.)); transformed.y-=aK*wx*wx*.16+aK*wx*.04*sin(wp*.7); transformed.x-=aK*wx*.07*(1.+cos(wp));`;
    this.mat.onBeforeCompile = s => { s.uniforms.uTime = sh.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aK; attribute vec2 aSide; uniform float uTime; varying float vK;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvK=aK; vMapUv=vec2((uv.x+aSide.x)*.25,uv.y);').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ float wp=uTime*5.2+aSide.y-uv.x*5.5; objectNormal=mix(objectNormal,normalize(vec3(.85*uv.x*cos(wp),0.,1.)),aK); }').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + wave); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK;').replace('#include <map_fragment>', 'if(vK>.5){ vec4 sm=texture2D(map,vMapUv); diffuseColor*=sm; } else diffuseColor.rgb=vec3(.30,.19,.10);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*.07*vK;'); };
    this.mesh = new THREE.InstancedMesh(geo, this.mat, n); this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.name = 'banners'; this.bx = new Float32Array(n); this.by = new Float32Array(n); this.bz = new Float32Array(n); this.fall = new Float32Array(n);
  }
  update(dt: number, cam: THREE.PerspectiveCamera, wind: THREE.Vector2) {
    const S = this.sim, wa = Math.atan2(-wind.y, wind.x);
    for (const u of S.units) {
      const i = u.index, hero = this.A.hero >= 0 && u.first <= this.A.hero && this.A.hero < u.first + u.count, o = hero ? this.A.hero : this.A.officer(u), h = this.A.batches[i].height, side = hero ? .2 : 0, x = this.A.x[o], z = this.A.z[o], k = this.init ? 1 - Math.exp(-9 * dt) : 1, back = this.A.batches[i].radius * .45 + .12, rx = x - Math.sin(this.A.r[o]) * back + Math.cos(this.A.r[o]) * side, rz = z - Math.cos(this.A.r[o]) * back - Math.sin(this.A.r[o]) * side; this.bx[i] += (rx - this.bx[i]) * k; this.bz[i] += (rz - this.bz[i]) * k; this.by[i] += (this.A.y[o] - this.by[i]) * k;
      const down = u.alive <= 0 || u.state === 'shattered' || u.state === 'dead'; this.fall[i] = clamp(this.fall[i] + (down ? dt * 1.8 : -dt * 3)); const f = this.fall[i] * this.fall[i], d = Math.hypot(cam.position.x - x, cam.position.y - this.by[i], cam.position.z - z), sc = hero ? .5 : clamp(d / 62, 1, 2.6) * (u.isGeneral ? 1.22 : 1), base = hero ? h * .55 : Math.max(0, h - 2.6) * (1 - f);
      this.e.set(0, wa, 0); this.q.setFromEuler(this.e); if (f > 0) { this.e.set(f * 1.5, 0, f * .5); this.q.premultiply(Q2.setFromEuler(this.e)); }
      this.m.compose(this.v.set(this.bx[i], this.by[i] + base - (d > 62 ? .2 : 0), this.bz[i]), this.q, this.s.setScalar(this.fall[i] >= 1 && u.alive <= 0 ? sc * .999 : sc)); this.mesh.setMatrixAt(i, this.m); this.side.array[i * 2] = u.side + (u.isGeneral ? 2 : 0);
    }
    this.mesh.castShadow = cam.position.y - this.T.height(cam.position.x, cam.position.z) < 34; this.mesh.instanceMatrix.needsUpdate = true; this.init = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); this.tex.dispose(); this.mesh.dispose(); }
}
const Q2 = new THREE.Quaternion(); void EMB;
