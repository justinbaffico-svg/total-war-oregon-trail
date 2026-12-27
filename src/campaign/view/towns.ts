import * as THREE from 'three';
import type { CampaignSimApi, FactionId } from '@/core/types';
import { FACTION } from '@/data/factions';
import { REGION, REGIONS } from '@/data/regions';
import { hash, RNG } from '@/core/rng';
import { buildProp, buildSettlement, structureMaterial } from '@/models/structures';
import { Emit, type Emitter } from './fx';
import { patchLit } from './ground';
import { crestURL, type Label, type Labels } from './labels';
import type { World } from './world';
export interface Town { id: string; x: number; y: number; z: number; r: number; mesh: THREE.Mesh | null; key: string; want: string; label: Label; level: number; camp: THREE.InstancedMesh | null; owner: FactionId }
/** visible radius of the settlement plate per level */
const PLATE = [1.5, 1.95, 2.4, 2.8], LIFT = .05;
/** Miniature cities: geometry from models/structures, rebuilt a few milliseconds per frame when they grow or change hands. */
export class Towns {
  group = new THREE.Group(); list: Town[] = []; by: Record<string, Town> = {}; mat: THREE.Material; private tent: THREE.BufferGeometry; private nCamps = 0;
  constructor(w: World, private labels: Labels, private sim: CampaignSimApi, private w2: World = w) {
    this.mat = patchLit(structureMaterial({ snow: 0 }), { key: 'town' }); this.tent = buildProp('tent', 3); this.tent.computeBoundingBox(); const b = this.tent.boundingBox!, s = .42 / Math.max(b.max.x - b.min.x, b.max.z - b.min.z); this.tent.scale(s, s, s);
    for (const t of w.towns) { const l = labels.add('town', true); l.pos.set(t.x, t.y + .05, t.z + t.r * .98); const o: Town = { id: t.id, x: t.x, y: t.y, z: t.z, r: t.r, mesh: null, key: '', want: '', label: l, level: 1, camp: null, owner: 'wild' }; this.list.push(o); this.by[t.id] = o; }
  }
  setOwner(id: string, f: FactionId) { const t = this.by[id]; if (t) { t.owner = f; this.spec(t); this.sign(t); } }
  sync() { for (const t of this.list) { t.owner = this.sim.state.regions[t.id]?.owner ?? 'wild'; this.spec(t); this.sign(t); } this.camps(); }
  spec(t: Town) { const s = this.sim.state.regions[t.id], d = REGION[t.id]; t.level = Math.max(1, Math.min(4, s?.buildings.main ?? d.size)); t.r = PLATE[t.level - 1]; t.label.pos.z = t.z + t.r * 1.02; const walls = Math.min(3, s?.buildings.walls ?? 0), f = FACTION[t.owner]; t.want = `${t.level}|${walls}|${f.arch}|${f.color}`; }
  private strength(id: string) { const s = this.sim.state; let n = 0; for (const u of s.regions[id]?.garrison ?? []) n += u.count; for (const a of Object.values(s.armies)) if (a.inside === id) for (const u of a.units) n += u.count; return n; }
  sign(t: Town) {
    const s = this.sim.state, r = s.regions[t.id], d = REGION[t.id], cap = FACTION[t.owner].capital === t.id && t.owner !== 'wild', mine = t.owner === s.player, seen = mine || this.sim.visible(t.x, t.z), sg = Object.values(s.armies).find(a => a.sieging === t.id);
    t.label.el.className = `town${cap ? ' cap' : ''}${mine ? ' mine' : ''}${t.label.vis ? '' : ' hide'}${this.selId === t.id ? ' sel' : ''}`; t.label.pri = (cap ? 60 : 0) + (mine ? 30 : 0) + t.level * 4 + d.size + (sg ? 40 : 0) + (this.selId === t.id ? 100 : 0);
    this.labels.html(t.label, `<div class="post"></div><div class="post"></div><div class="twsign"><i class="crest" style="background-image:url(&quot;${crestURL(t.owner).replace(/'/g, '%27')}&quot;)"></i><span class="nm">${d.name}</span>${seen ? `<span class="gar">${this.strength(t.id)}</span>` : ''}</div><div class="twsub"><span class="pips">${[1, 2, 3, 4].map(i => `<i class="${i <= t.level ? 'on' : ''}"></i>`).join('')}</span><span class="nick">${d.nick}</span>${sg ? '<span class="twflag">Siege</span>' : ''}${mine && r?.queue ? `<span class="twflag b">Building ${r.queue.turns}</span>` : ''}</div>`);
  }
  selId: string | null = null;
  /** ring of tents around anything under siege */
  camps() {
    const by = new Map<string, FactionId>(); for (const a of Object.values(this.sim.state.armies)) if (a.sieging) by.set(a.sieging, a.faction); this.nCamps = by.size;
    for (const t of this.list) { const f = by.get(t.id); if (t.camp) { this.group.remove(t.camp); t.camp.dispose(); t.camp = null; } if (!f) continue; const n = 26, m = new THREE.InstancedMesh(this.tent, this.mat, n), o = new THREE.Object3D(), r = new RNG(hash(t.id)), c = new THREE.Color(FACTION[f].color).lerp(new THREE.Color('#fff'), .45); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r.range(-.07, .07), R = t.r * r.range(1.12, 1.34), x = t.x + Math.cos(a) * R, z = t.z + Math.sin(a) * R; o.position.set(x, this.w2.groundY(x, z), z); o.rotation.y = r.next() * 6.28; o.scale.setScalar(this.w2.shoreAt(x, z) < .1 ? 0 : r.range(.8, 1.25)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c); } m.castShadow = true; m.frustumCulled = false; m.renderOrder = 12; this.group.add(m); t.camp = m; }
  }
  emitters(): Emitter[] {
    const out: Emitter[] = []; for (const t of this.list) { const r = new RNG(hash(t.id) + 3), n = Math.min(3, 1 + (t.level >> 1)); for (let i = 0; i < n; i++) { const a = r.next() * 6.283, d = t.r * r.range(.2, .62); out.push({ x: t.x + Math.cos(a) * d, y: t.y + .28, z: t.z + Math.sin(a) * d, kind: Emit.Smoke, s: r.range(.5, .8) }); }
      if (t.camp) for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + .4, x = t.x + Math.cos(a) * t.r * 1.24, z = t.z + Math.sin(a) * t.r * 1.24, y = this.w2.groundY(x, z); out.push({ x, y, z, kind: Emit.Fire, s: .22 }, { x, y: y + .15, z, kind: Emit.Smoke, s: .6, color: '#6e655c' }); } } return out;
  }
  private k = 1;
  /** towns swell slightly in the overview so landmarks still read */
  zoom(d: number) { const k = 1 + .55 * Math.min(1, Math.max(0, (d - 105) / 110)); if (Math.abs(k - this.k) < .012 && !(k === 1 && this.k !== 1)) return; this.k = k; for (const t of this.list) if (t.mesh) { t.mesh.scale.setScalar(k); t.mesh.updateMatrix(); t.mesh.updateMatrixWorld(true); } }
  /** spend a little time building whatever is stale, nearest first */
  update(fx: number, fz: number, budget = 7) {
    const t0 = performance.now(); let any = false; do { let b: Town | null = null, bd = 1e9; for (const t of this.list) if (t.key !== t.want) { const d = Math.hypot(t.x - fx, t.z - fz) + (t.mesh ? 40 : 0); if (d < bd) { bd = d; b = t; } } if (!b) break; this.build(b); any = true; } while (performance.now() - t0 < budget); return any;
  }
  private build(t: Town) {
    const [lv, wl] = t.want.split('|'), f = FACTION[t.owner], d = REGION[t.id], g = buildSettlement({ region: t.id, level: +lv, arch: f.arch, walls: +wl, landmark: d.landmark, seed: hash(t.id), color: f.color }); t.key = t.want;
    if (t.mesh) { t.mesh.geometry.dispose(); t.mesh.geometry = g; } else { const m = t.mesh = new THREE.Mesh(g, this.mat); m.position.set(t.x, t.y + LIFT, t.z); m.castShadow = m.receiveShadow = true; m.renderOrder = 12; m.scale.setScalar(this.k); m.updateMatrix(); m.matrixAutoUpdate = false; m.updateMatrixWorld(true); this.group.add(m); }
    g.computeBoundingSphere();
  }
  dispose() { for (const t of this.list) { t.mesh?.geometry.dispose(); t.camp?.dispose(); } this.tent.dispose(); this.mat.dispose(); }
}
export const REGION_COUNT = REGIONS.length;
