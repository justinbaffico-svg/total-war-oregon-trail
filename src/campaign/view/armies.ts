import * as THREE from 'three';
import { Anim, type Army, type CampaignSimApi, type Character, type FactionId, type ModelSpec, type Vec2 } from '@/core/types';
import { angDiff, clamp, damp, lerp, smooth } from '@/core/math';
import { FACTION } from '@/data/factions';
import { UNIT } from '@/data/units';
import { hash } from '@/core/rng';
import { createFigure } from '@/models/units';
import { buildProp, structureMaterial } from '@/models/structures';
import { GROUND, U, patchLit } from './ground';
import { crestURL, type Label, type Labels } from './labels';
import { resample, type World } from './world';
type Fig = ReturnType<typeof createFigure>;
interface Piece { f: Fig; ox: number; oz: number; s: number; x: number; z: number; rot: number; lead: boolean; anim: number }
export interface Token { id: string; kind: 'army' | 'agent'; faction: FactionId; g: THREE.Group; pieces: Piece[]; banner: THREE.Mesh | null; van: THREE.Object3D | null; x: number; z: number; rot: number; moving: boolean; label: Label; key: string; hidden: boolean; bob: number; shadow?: boolean }
/** Figures are human-size models; the general stands ~1.35 units tall on the map. */
const LEAD = .74, ESC = .50;
const figMats = new WeakMap<THREE.Material, THREE.Material>();
const own = new Set<THREE.Material>();
/** figures share materials with the battle; the campaign needs its own hazed copies */
function adopt(o: THREE.Object3D) { o.traverse(c => { const m = c as THREE.Mesh; if (!m.isMesh) return; const f = (x: THREE.Material) => { if (own.has(x)) return x; let k = figMats.get(x); if (!k) { k = x.clone(); k.onBeforeCompile = x.onBeforeCompile; k.customProgramCacheKey = x.customProgramCacheKey; patchLit(k, { key: 'fig' }); figMats.set(x, k); own.add(k); } return k; }; m.material = Array.isArray(m.material) ? m.material.map(f) : f(m.material); m.castShadow = true; m.receiveShadow = false; m.renderOrder = 14; m.userData.fig = 1; m.frustumCulled = false; }); }

const banners = new Map<FactionId, THREE.ShaderMaterial>(); let cloth: THREE.BufferGeometry | null = null;
function bannerGeo() {
  if (cloth) return cloth; const p: number[] = [], u: number[] = [], ix: number[] = []; const NX = 10, NY = 4; for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { p.push(i / NX * .95, 1.62 + j / NY * .62, 0); u.push(i / NX, j / NY); } for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i; ix.push(a, a + 1, a + NX + 1, a + 1, a + NX + 2, a + NX + 1); }
  const b = p.length / 3; for (const [y, r] of [[0, .03], [2.36, .022]] as const) for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283; p.push(Math.cos(a) * r, y, Math.sin(a) * r); u.push(-1, k / 6); } for (let k = 0; k < 6; k++) { const n = (k + 1) % 6; ix.push(b + k, b + 6 + k, b + n, b + n, b + 6 + k, b + 6 + n); }
  const t = p.length / 3; for (const [x, y, z] of [[0, 2.5, 0], [.07, 2.4, 0], [0, 2.4, .07], [-.07, 2.4, 0], [0, 2.4, -.07], [0, 2.3, 0]]) { p.push(x, y, z); u.push(-2, 0); } for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; ix.push(t, t + 1 + n, t + 1 + k, t + 5, t + 1 + k, t + 1 + n); }
  cloth = new THREE.BufferGeometry(); cloth.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); cloth.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); cloth.setIndex(ix); return cloth;
}
function bannerMat(f: FactionId) {
  let m = banners.get(f); if (m) return m; const d = FACTION[f], c = document.createElement('canvas'); c.width = 256; c.height = 168; const g = c.getContext('2d')!; g.fillStyle = d.color; g.fillRect(0, 0, 256, 168); g.fillStyle = d.color2; g.fillRect(0, 0, 256, 15); g.fillRect(0, 153, 256, 15); g.fillStyle = d.accent; g.fillRect(0, 18, 256, 4); g.fillRect(0, 146, 256, 4); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${i % 2 ? 0 : 255},${i % 2 ? 0 : 255},${i % 2 ? 0 : 255},.035)`; g.fillRect(0, (i * 53) % 168, 256, 1); g.fillRect((i * 97) % 256, 0, 1, 168); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const im = new Image(); im.onload = () => { g.drawImage(im, 128 - 56, 84 - 56, 112, 112); t.needsUpdate = true; }; im.src = crestURL(f);
  m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, tB: { value: t } }, vertexShader: 'varying vec2 vUv; varying vec3 vP; varying float vS; uniform float uTime; void main(){ vUv=uv; vec3 p=position; float s=0.; if(uv.x>=0.){ float a=uv.x, ph=uTime*5.2+modelMatrix[3].x*3.; s=sin(a*7.5-ph)*.6+sin(a*12.-ph*1.5+uv.y*2.)*.3; p.z+=s*.13*a; p.y-=a*a*.10+abs(s)*.02*a; p.x*=.97; } vS=s; vec4 w=modelMatrix*vec4(p,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: GROUND + 'varying vec2 vUv; varying vec3 vP; varying float vS; uniform sampler2D tB; void main(){ vec3 a=vUv.x<-1.5?vec3(.85,.58,.14):vUv.x<0.?vec3(.16,.09,.05):texture2D(tB,vUv).rgb; if(vUv.x>.86&&abs(vUv.y-.5)<(vUv.x-.86)*2.2) discard; float sun=sunAt(vP,texture2D(uA,vP.xz/MAP)); vec3 c=a*(uSunCol*.3183*(.62+.38*vS)*mix(.35,1.,sun)+uSkyCol*.40); gl_FragColor=vec4(atmos(c,vP),1.); }' }); banners.set(f, m); return m;
}
export class Armies {
  group = new THREE.Group(); tokens = new Map<string, Token>(); private vanGeo: THREE.BufferGeometry | null = null; private vanMat: THREE.Material; private tomb: THREE.InstancedMesh; tombs: { x: number; z: number; y: number }[] = []; private tombGeo: THREE.BufferGeometry; private o = new THREE.Object3D(); selId: string | null = null; onStep: ((x: number, y: number, z: number, big: boolean) => void) | null = null; private step = 0;
  constructor(private w: World, private labels: Labels, private sim: CampaignSimApi) { this.vanMat = patchLit(structureMaterial({ snow: 0 }), { key: 'town' }); this.tombGeo = buildProp('tombstone', 2); this.tombGeo.computeBoundingBox(); const h = this.tombGeo.boundingBox!.max.y; this.tombGeo.scale(.62 / h, .62 / h, .62 / h); this.tomb = new THREE.InstancedMesh(this.tombGeo, this.vanMat, 128); this.tomb.count = 0; this.tomb.castShadow = true; this.tomb.frustumCulled = false; this.tomb.renderOrder = 13; this.group.add(this.tomb); }
  /** where a token stands, nudged out of town walls so it can be seen */
  spot(a: { pos?: Vec2; inside?: string | null; sieging?: string | null }): Vec2 {
    const p = a.pos!; const id = a.inside ?? a.sieging; const t = id ? this.w.towns.find(q => q.id === id) : this.w.towns.find(q => Math.hypot(q.x - p.x, q.z - p.z) < q.r * .9); if (!t) { if (this.w.shoreAt(p.x, p.z) > .3) return { x: p.x, z: p.z }; for (let r = .3; r < 2.6; r += .3) for (let i = 0; i < 12; i++) { const x = p.x + Math.cos(i * .5236) * r, z = p.z + Math.sin(i * .5236) * r; if (this.w.shoreAt(x, z) > .3) return { x, z }; } return { x: p.x, z: p.z }; }
    let bx = t.x, bz = t.z, best = -1e9; const want = a.sieging ? 2.5 : .75; for (let i = 0; i < 24; i++) { const an = i / 24 * 6.283, x = t.x + Math.cos(an) * t.r * 1.12, z = t.z + Math.sin(an) * t.r * 1.12; if (this.w.shoreAt(x, z) < .25) continue; const s = -Math.abs(angDiff(want, an)) - Math.abs(this.w.groundY(x, z) - t.y) * 2; if (s > best) { best = s; bx = x; bz = z; } } return { x: bx, z: bz };
  }
  private figs(a: Army): { spec: ModelSpec; s: number }[] { const ids = a.units.map(u => u.def).filter(d => UNIT[d]); if (!ids.length) return []; const lead = UNIT[ids[0]].model, r = [{ spec: { ...lead, ...(lead.kind === 'human' ? { back: 'cape' as const } : {}) }, s: LEAD }], men = a.units.reduce((n, u) => n + u.count, 0), n = men < 160 ? 1 : men < 520 ? 2 : 3, seen = new Set([ids[0]]); const uniq = ids.filter(d => !seen.has(d) && seen.add(d)); for (let i = 0; i < n; i++) { const d = uniq[i] ?? ids[(i + 1) % ids.length]; r.push({ spec: UNIT[d].model, s: ESC }); } return r; }
  private make(id: string, kind: Token['kind'], f: FactionId, key: string, figs: { spec: ModelSpec; s: number }[], party: boolean): Token {
    const g = new THREE.Group(), d = FACTION[f], pieces: Piece[] = [], slots = [[0, 0], [-.62, -.62], [.62, -.66], [0, -1.12]]; figs.forEach((q, i) => { const fg = createFigure(q.spec, d.color, d.color2); adopt(fg.object); fg.object.traverse(o => { o.frustumCulled = false; }); const big = q.spec.kind !== 'human' || (q.spec.mount && q.spec.mount !== 'none'); const box = new THREE.Box3().setFromObject(fg.object), hgt = Math.max(1.2, box.max.y), s = q.s * (hgt > 2.6 ? 2.6 / hgt : q.spec.kind === 'creature' && hgt < 1.5 ? 1.4 : 1); g.add(fg.object); const sl = slots[i] ?? [0, 0]; pieces.push({ f: fg, ox: sl[0] * (big ? 1.15 : 1), oz: sl[1] * (big ? 1.2 : 1), s, x: 0, z: 0, rot: 0, lead: i === 0, anim: -1 }); });
    let banner: THREE.Mesh | null = null, van: THREE.Object3D | null = null; if (kind === 'army') { banner = new THREE.Mesh(bannerGeo(), bannerMat(f)); banner.renderOrder = 15; banner.frustumCulled = false; g.add(banner); }
    if (party) { if (!this.vanGeo) { this.vanGeo = buildProp('wagon', 5, '#8f9f6a'); this.vanGeo.computeBoundingBox(); const b = this.vanGeo.boundingBox!, s = 1.15 / Math.max(b.max.z - b.min.z, b.max.x - b.min.x); this.vanGeo.scale(s, s, s); } const m = new THREE.Mesh(this.vanGeo, this.vanMat); m.castShadow = true; m.renderOrder = 14; m.frustumCulled = false; van = m; g.add(m); }
    this.group.add(g); const label = this.labels.add('army', true); return { id, kind, faction: f, g, pieces, banner, van, x: 0, z: 0, rot: .5, moving: false, label, key, hidden: false, bob: hash(id) % 100 / 16 };
  }
  private drop(t: Token) { t.pieces.forEach(p => p.f.dispose()); this.group.remove(t.g); this.labels.remove(t.label); this.tokens.delete(t.id); }
  remove(id: string) { const t = this.tokens.get(id); if (t) this.drop(t); }
  add(a: Army, at?: Vec2) { const key = a.faction + '|' + this.figs(a).map(f => JSON.stringify(f.spec)).join() + '|' + !!a.hasParty; let t = this.tokens.get(a.id); if (t && t.key !== key) { const { x, z, rot } = t; this.drop(t); t = this.make(a.id, 'army', a.faction, key, this.figs(a), !!a.hasParty); t.x = x; t.z = z; t.rot = rot; this.tokens.set(a.id, t); this.place(t); } else if (!t) { t = this.make(a.id, 'army', a.faction, key, this.figs(a), !!a.hasParty); const p = at ?? this.spot(a); t.x = p.x; t.z = p.z; this.tokens.set(a.id, t); this.place(t); } this.plate(t, a); return t; }
  addAgent(c: Character) { let t = this.tokens.get(c.id); if (!t) { const m: ModelSpec = { kind: 'human', hat: 'cowboy', hair: 'short', top: 'duster', topColor: FACTION[c.faction].color2, bottom: 'jeans', face: 'sunglasses', back: 'backpack', weapon: 'megaphone', offhand: 'none', mount: 'none' }; t = this.make(c.id, 'agent', c.faction, c.faction, [{ spec: m, s: LEAD * .86 }], false); const p = this.spot(c); t.x = p.x + .5; t.z = p.z; this.tokens.set(c.id, t); this.place(t); } this.labels.html(t.label, `<div class="twplate" style="--c:${FACTION[c.faction].color};--c2:${FACTION[c.faction].color2}"><b>${FACTION[c.faction].agent.name}</b></div><div class="gen">${c.name}</div>`); return t; }
  plate(t: Token, a: Army) {
    const d = FACTION[a.faction], s = this.sim.state, men = a.units.reduce((n, u) => n + u.count, 0), mine = a.faction === s.player, gen = a.general ? s.chars[a.general]?.name : '', st = a.sieging ? '⚔' : a.stance === 'camp' ? '⛺' : a.stance === 'forcedMarch' ? '»' : a.stance === 'forage' ? '🍄' : a.stance === 'ambush' && mine ? '◐' : '';
    t.label.pri = 50 + (mine ? 60 : 0) + (a.horde ? 25 : 0) + men / 200 + (this.selId === t.id ? 100 : 0); t.label.el.className = `army${this.selId === t.id ? ' sel' : ''}${t.label.vis ? '' : ' hide'}`;
    this.labels.html(t.label, `<div class="twplate" style="--c:${d.color};--c2:${d.color2}"><i class="crest" style="background-image:url(&quot;${crestURL(a.faction).replace(/'/g, '%27')}&quot;)"></i><b>${men}</b>${st ? `<span class="st">${st}</span>` : ''}</div>${mine ? `<div class="sup${a.supplies < 1 ? ' out' : a.supplies < 35 ? ' low' : ''}"><i style="width:${clamp(a.supplies / 100) * 100}%"></i></div>` : ''}<div class="gen">${gen || a.name}</div>`);
  }
  /** match the sim exactly */
  sync() {
    const s = this.sim.state, live = new Set<string>(); for (const a of Object.values(s.armies)) { live.add(a.id); const t = this.add(a), p = this.spot(a); if (Math.hypot(t.x - p.x, t.z - p.z) > .02) { t.x = p.x; t.z = p.z; this.place(t); } t.moving = false; }
    for (const c of Object.values(s.chars)) if (c.role === 'agent' && c.alive && c.pos) { live.add(c.id); const t = this.addAgent(c), p = this.spot(c); t.x = p.x + .5; t.z = p.z + .2; t.moving = false; this.place(t); }
    for (const t of [...this.tokens.values()]) if (!live.has(t.id)) this.drop(t); this.syncTombs();
  }
  syncTombs() { const l = this.sim.state.tombstones; this.tombs = l.slice(-128).map(t => { const p = this.spot({ pos: { x: t.x, z: t.z } }); return { x: p.x + .4, z: p.z + .5, y: this.w.groundY(p.x + .4, p.z + .5) }; }); this.tombs.forEach((t, i) => { this.o.position.set(t.x, t.y - .03, t.z); this.o.rotation.set(.04, (i * 1.7) % .8 - .4, (i % 3 - 1) * .07); this.o.scale.setScalar(1); this.o.updateMatrix(); this.tomb.setMatrixAt(i, this.o.matrix); }); this.tomb.count = this.tombs.length; this.tomb.instanceMatrix.needsUpdate = true; }
  tombAt(i: number) { const l = this.sim.state.tombstones; return l[l.length - this.tombs.length + i]; }
  private place(t: Token) { const c = Math.cos(t.rot), n = Math.sin(t.rot); for (const p of t.pieces) { p.x = t.x + p.ox * c + p.oz * n; p.z = t.z - p.ox * n + p.oz * c; p.rot = t.rot; } }
  /** walk a token along a path */
  walk(id: string, path: Vec2[], secs: number, tick: (dt: number) => Promise<number>, arrive?: Vec2, cam?: (x: number, z: number) => void): Promise<void> {
    const t = this.tokens.get(id); if (!t || path.length < 1) return Promise.resolve(); const pts = [{ x: t.x, z: t.z }, ...path.slice(path.length > 1 && Math.hypot(path[0].x - t.x, path[0].z - t.z) < 3.2 ? 1 : 0)]; if (arrive) pts[pts.length - 1] = arrive; for (let k = 0; k < 2; k++) for (let i = 1; i < pts.length - 1; i++) pts[i] = { x: (pts[i - 1].x + pts[i].x * 2 + pts[i + 1].x) / 4, z: (pts[i - 1].z + pts[i].z * 2 + pts[i + 1].z) / 4 };
    const r = resample(pts.flatMap(p => [p.x, p.z]), .25), n = r.length / 2; t.moving = true; return (async () => { let e = 0; while (e < secs) { e += await tick(0); const u = clamp(e / secs), q = (smooth(0, 1, u) * .5 + u * .5) * (n - 1), i = Math.min(n - 2, q | 0), f = q - i; if (n < 2) break; const X = lerp(r[i * 2], r[i * 2 + 2], f), Z = lerp(r[i * 2 + 1], r[i * 2 + 3], f), dx = r[i * 2 + 2] - r[i * 2], dz = r[i * 2 + 3] - r[i * 2 + 1]; t.x = X; t.z = Z; if (Math.hypot(dx, dz) > 1e-5) t.rot += angDiff(t.rot, Math.atan2(dx, dz)) * .22; cam?.(X, Z); } t.moving = false; })();
  }
  height(t: Token) { return (t.kind === 'agent' ? 1.25 : 2.1) * this.k; }
  k = 1;
  update(dt: number, dist: number, cam: THREE.Camera, time: number) {
    this.k = lerp(1, 2.35, smooth(24, 170, dist)); const k = this.k, me = this.sim.state.player; this.step += dt; const puff = this.step > .09; if (puff) this.step = 0;
    for (const t of this.tokens.values()) {
      t.hidden = t.faction !== me && !this.sim.visible(t.x, t.z); t.g.visible = !t.hidden; t.label.want = !t.hidden; if (t.hidden) continue; const c = Math.cos(t.rot), n = Math.sin(t.rot); let ly = 0;
      const on = Math.abs(t.x - _c.set(0, 0, 0).setFromMatrixPosition(cam.matrixWorld).x) < dist * 2.2 + 20;
      for (const p of t.pieces) {
        const o = p.f.object; if (!p.lead && dist > 105) { o.visible = false; continue; } o.visible = true; const gx = t.x + (p.ox * c + p.oz * n) * k, gz = t.z + (-p.ox * n + p.oz * c) * k; const f = p.lead ? 60 : 7; p.x = damp(p.x, gx, f, dt); p.z = damp(p.z, gz, f, dt); p.rot += angDiff(p.rot, t.rot) * (1 - Math.exp(-8 * dt)); const y = Math.max(0, this.w.groundY(p.x, p.z)); if (p.lead) ly = y; o.position.set(p.x, y, p.z); o.rotation.y = p.rot; o.scale.setScalar(p.s * k);
        const an = t.moving ? Anim.Run : Anim.Idle; if (an !== p.anim) { p.anim = an; p.f.setAnim(an); } if (on) p.f.update(dt); if (puff && t.moving) this.onStep?.(p.x, y, p.z, p.lead);
      }
      if (t.banner) { const bx = t.x + (.42 * c - .30 * n) * k, bz = t.z + (-.42 * n - .30 * c) * k; t.banner.position.set(bx, this.w.groundY(bx, bz), bz); t.banner.scale.setScalar(k); t.banner.rotation.y = Math.sin(time * .5 + t.bob) * .12 - .15; }
      const sh = dist < 105; if (t.shadow !== sh) { t.shadow = sh; t.g.traverse(o => { if ((o as THREE.Mesh).isMesh && o !== t.banner) o.castShadow = sh; }); }
      if (t.van) { const X = t.x + (-1.15 * c - .55 * n) * k, Z = t.z + (1.15 * n - .55 * c) * k; t.van.position.set(X, this.w.groundY(X, Z) + (t.moving ? Math.abs(Math.sin(time * 13)) * .035 : 0), Z); t.van.rotation.set(0, t.rot, t.moving ? Math.sin(time * 9) * .03 : 0); t.van.scale.setScalar(k); t.van.visible = dist < 150; }
      t.label.pos.set(t.x, ly + (t.kind === 'agent' ? 1.6 : 2.65) * k, t.z); t.label.dy = -(t.label.h || 24) - 2;
    }
  }
  dispose() { for (const t of [...this.tokens.values()]) this.drop(t); this.vanGeo?.dispose(); this.tombGeo.dispose(); this.tomb.dispose(); this.vanMat.dispose(); }
}
const _c = new THREE.Vector3();
