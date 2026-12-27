import * as THREE from 'three';
import type { CampaignSimApi, CampaignViewApi, FactionId, MovePreview, Screen, Selection, SimEvent, Vec2 } from '@/core/types';
import type { Engine } from '@/core/engine';
import { MAP_H, MAP_W, type Geo } from '@/core/geo';
import { bus } from '@/core/bus';
import { clamp, damp, lerp, smooth } from '@/core/math';
import { makePost, type Post } from '@/core/post';
import { settings } from '@/core/settings';
import { FACTION } from '@/data/factions';
import { REGIONS } from '@/data/regions';
import { structureUniforms } from '@/models/structures';
import { assetsNow, loadAssets, type MapAssets } from './assets';
import { Armies, type Token } from './armies';
import { Rig } from './camera';
import { Forest } from './forest';
import { Ambient, naturalEmitters, Particles, Sky } from './fx';
import { U, bakeGround } from './ground';
import { Labels, type Label } from './labels';
import { Ribbons } from './ribbons';
import { buildTable, PAINT, TerrainMesh } from './terrain';
import { Territory } from './territory';
import { Towns } from './towns';
import { buildWorld, type World } from './world';

/** Sun sits in the west and never quite sets. Azimuth is fixed so ridge shadows can be baked as horizon angles. */
const AZ = new THREE.Vector2(-.93, -.12).normalize();
/* per month: winter, spring, summer, autumn */
const SEASON: [number, number, number, number][] = [[1, 0, 0, 0], [.92, .08, 0, 0], [.35, .65, 0, 0], [.05, 1, 0, 0], [0, .9, .1, 0], [0, .35, .65, 0], [0, 0, 1, 0], [0, 0, 1, .08], [0, 0, .35, .7], [.02, 0, 0, 1], [.4, 0, 0, .7], [.92, 0, 0, .1]];
/** snowline km at the north edge / extra km at the south edge */
const SNOW: [number, number][] = [[.25, 1.75], [.4, 1.7], [.95, 1.75], [1.55, 1.55], [2.1, 1.5], [2.75, 1.3], [3.3, 1.2], [3.45, 1.1], [2.9, 1.3], [2.05, 1.5], [1.1, 1.7], [.45, 1.7]];
const ACT: Record<MovePreview['action'], { c: string; t: string }> = { move: { c: '#fff0c4', t: 'March' }, attack: { c: '#ff3b26', t: 'Attack' }, siege: { c: '#ff9420', t: 'Besiege' }, enter: { c: '#9fe07a', t: 'Enter' }, merge: { c: '#8fd0ff', t: 'Join up' }, none: { c: '#b8a68c', t: 'No way through' } };
type Pick = { kind: 'army' | 'agent' | 'region'; id: string; d: number } | { kind: 'tomb'; id: string; i: number; d: number };

export class CampaignView implements Screen, CampaignViewApi {
  selection: Selection = null; /** resolves once the map is on screen */ ready: Promise<void>;
  scene = new THREE.Scene(); rig!: Rig;
  private w: World | null = null; private post: Post | null = null; private sun = new THREE.DirectionalLight('#fff', 4); private hemi = new THREE.HemisphereLight('#fff', '#fff', 1);
  private terrain!: TerrainMesh; private terr!: Territory; private ribbons!: Ribbons; private forest!: Forest; private sky!: Sky; private ambient!: Ambient; private parts!: Particles; private towns!: Towns; private armies!: Armies; private labels!: Labels; private table!: ReturnType<typeof buildTable>; private unbake: (() => void) | null = null;
  private dead = false; private input = true; private waiters: ((dt: number) => void)[] = []; private pendingFocus: { p: Vec2; zoom?: number } | null = null; private intro = true; private offs: (() => void)[] = [];
  private season = new THREE.Vector4(); private sTarget = new THREE.Vector4(); private snow = new THREE.Vector2(); private snowT = new THREE.Vector2(); private month = -1; private playing = 0; private speed = 1;
  private hoverAt: [number, number] | null = null; private hoverT = 0; private hoverKey = ''; private hoverReg: string | null = null; private prev: MovePreview | null = null; private endLabel!: Label; private tombLabel!: Label; private lastTap = { x: 0, y: 0, i: 0, t: 0 }; private q = settings.quality; private mini: { c: HTMLCanvasElement; v: number } | null = null; private relief: Uint8ClampedArray | null = null; private fade = 0; private az = 0;
  constructor(private engine: Engine, private geo: Geo, private sim: CampaignSimApi) {
    const a = assetsNow(); if (a) { this.init(a); this.ready = Promise.resolve(); } else this.ready = loadAssets().then(x => { if (!this.dead) this.init(x); });
  }
  private init(a: MapAssets) {
    const r = this.engine.renderer, w = this.w = buildWorld(this.geo, a); this.unbake = bakeGround(r, w, AZ);
    this.terr = new Territory(r, this.sim, w); this.terrain = new TerrainMesh(w, a.color, this.terr, r.capabilities.getMaxAnisotropy()); this.ribbons = new Ribbons(w); this.forest = new Forest(w, this.terr.u); this.sky = new Sky(w); this.ambient = new Ambient(); this.parts = new Particles(); this.table = buildTable(w);
    this.labels = new Labels(this.engine.canvas); this.towns = new Towns(w, this.labels, this.sim); this.armies = new Armies(w, this.labels, this.sim); this.endLabel = this.labels.add('end', false); this.endLabel.want = false; this.tombLabel = this.labels.add('tomb', false); this.tombLabel.want = false;
    this.armies.onStep = (x, y, z, big) => { const b = U.uSeason.value.x > .5; this.parts.emit(x + (Math.random() - .5) * .25, y + .06, z + (Math.random() - .5) * .25, (Math.random() - .5) * .3, .28 + Math.random() * .2, (Math.random() - .5) * .3, .9, big ? .22 : .15, b ? '#dfe6ee' : '#b99c72'); };
    this.scene.add(this.table.group, this.terrain.group, this.ribbons.group, this.forest.group, this.towns.group, this.armies.group, this.sky.group, this.ambient.mesh, this.parts.mesh, this.sun, this.sun.target, this.hemi);
    this.sun.castShadow = true; this.shadowSize(); this.rig = new Rig(this.engine.canvas, w, { hover: (x, y) => { this.hoverAt = [x, y]; }, leave: () => this.unhover(), tap: (x, y, t) => this.tap(x, y, t), order: (x, y) => this.order(x, y) }, () => this.engine.screen === this && this.input);
    this.post = this.buildPost(); this.resize(innerWidth, innerHeight); this.rig.go(MAP_W / 2 - 8, MAP_H / 2, .04); this.rig.snap(); this.offs.push(bus.on('settings', () => { if (settings.quality !== this.q) { this.q = settings.quality; this.post?.dispose(); this.post = this.buildPost(); this.shadowSize(); this.resize(innerWidth, innerHeight); } }));
    this.refresh(); this.setMonth(this.sim.state.month, true); if (this.selection) { const s = this.selection; this.selection = null; this.select(s); } if (this.pendingFocus) this.focus(this.pendingFocus.p, this.pendingFocus.zoom);
  }
  private buildPost() { return makePost(this.engine.renderer, this.scene, this.rig.cam, { ao: .75, bloom: .55, bloomThreshold: 1.15, tiltShift: 1, saturation: .14, contrast: .14, brightness: .0, vignette: .46 }); }
  private shadowSize() { const s = { low: 1024, medium: 2048, high: 3072, ultra: 4096 }[settings.quality]; this.sun.shadow.map?.dispose(); (this.sun.shadow as { map: unknown }).map = null; this.sun.shadow.mapSize.set(s, s); }

  /* ───────── per frame ───────── */
  update(dt: number, time: number) {
    if (!this.w || !this.post || this.dead) return; const rig = this.rig, w = this.w; dt = Math.min(dt, .05);
    const ws = this.waiters; this.waiters = []; for (const f of ws) f(dt * this.speed);
    rig.enabled = this.input; rig.update(dt); const d = rig.dist, cam = rig.cam; U.uTime.value = time; structureUniforms.uTime.value = time;
    this.seasons(dt, time); this.terr.update(dt * this.speed); this.terrain.update(cam.position); this.forest.update(cam.position); this.towns.update(rig.x, rig.z, this.fade < 1 ? 14 : 6); this.towns.zoom(d);
    this.armies.update(dt * (this.speed > 1 ? 1.6 : 1), d, cam, time); this.parts.update(dt * Math.min(2, this.speed)); this.fade = Math.min(1, this.fade + dt * 1.4);
    U.uHaze.value.x = 1 / (58 + d * 3.3); U.uHaze.value.y = lerp(1, .5, smooth(60, 200, d)); U.uFowOn.value = lerp(1, .42, smooth(70, 210, d));
    const km = w.elevAt(clamp(rig.x, 1, MAP_W - 1), clamp(rig.z, 1, MAP_H - 1)) / 1000, line = this.snow.x + this.snow.y * rig.z / MAP_H + .75 * (1 - smooth(8, 62, rig.x)); this.sky.update(cam.position, rig.focus, d, smooth(-.1, .25, km - line) * smooth(.25, .8, this.season.x), this.engine.h * this.engine.renderer.getPixelRatio());
    if (this.hoverAt && !this.playing && (this.hoverT -= dt) <= 0) { this.hoverT = .045; this.hover(this.hoverAt[0], this.hoverAt[1]); }
    this.marks(dt, d); this.labels.update(cam, d);
    const t = this.post.tilt as unknown as { focusArea: number; feather: number } | null; if (t) { const k = smooth(12, 52, d); t.focusArea = lerp(.66, 1.9, k); t.feather = lerp(.42, .6, k); }
    this.post.vignette.darkness = lerp(.62, .44, this.fade); this.post.bc.brightness = -(1 - this.fade) * .9;
    this.shadows(d); this.post.render(dt);
  }
  private shadows(d: number) {
    const s = this.sun, f = this.rig.focus, half = clamp(d * .66, 10, 118), c = s.shadow.camera, texel = half * 2 / s.shadow.mapSize.x; const fwd = d * .18, fx = f.x + Math.sin(this.rig.yaw) * fwd, fz = f.z - Math.cos(this.rig.yaw) * fwd;
    s.target.position.set(Math.round(fx / (texel * 8)) * texel * 8, 1, Math.round(fz / (texel * 8)) * texel * 8); s.position.copy(s.target.position).addScaledVector(U.uSunDir.value, half + 60); s.target.updateMatrixWorld(); s.updateMatrixWorld();
    if (Math.abs(c.right - half) > half * .03) { c.left = c.bottom = -half; c.right = c.top = half; } c.near = 1; c.far = half * 2 + 120; c.updateProjectionMatrix(); s.shadow.normalBias = texel * 1.1; s.shadow.bias = -.0006; s.shadow.radius = 2.2;
  }
  private setMonth(m: number, now = false) { if (m === this.month && !now) return; this.month = m; this.sTarget.set(...SEASON[m]); this.snowT.set(...SNOW[m]); if (now) { this.season.copy(this.sTarget); this.snow.copy(this.snowT); } }
  private c1 = new THREE.Color(); private c2 = new THREE.Color();
  private mixCol(out: THREE.Color, w: string, sp: string, su: string, au: string, k: number) { const s = this.season, t = s.x + s.y + s.z + s.w || 1; out.setRGB(0, 0, 0); for (const [c, v] of [[w, s.x], [sp, s.y], [su, s.z], [au, s.w]] as const) { this.c1.set(c).multiplyScalar(v / t); out.add(this.c1); } return out.multiplyScalar(k); }
  private seasons(dt: number, time: number) {
    const k = 1 - Math.exp(-1.1 * dt); this.season.lerp(this.sTarget, k); this.snow.lerp(this.snowT, k); U.uSeason.value.copy(this.season); U.uSnowL.value.copy(this.snow); const s = this.season;
    const el = (.50 + .075 * Math.sin(time * .017) - s.x * .13 + s.z * .05), night = clamp(s.x * .62 + s.w * .10); U.uSunDir.value.set(AZ.x * Math.cos(el), Math.sin(el), AZ.y * Math.cos(el)).normalize(); U.uSunTan.value = Math.tan(el); U.uNightL.value = structureUniforms.uNight.value = night; structureUniforms.uWind.value = .02;
    this.mixCol(U.uSunCol.value, '#ffc994', '#ffe0b0', '#ffd598', '#ffc27c', 6.5 - s.x * 1.5); this.mixCol(U.uSkyCol.value, '#8fb2ea', '#a8c8ee', '#a9c4e2', '#a6b6dc', 1.75); this.mixCol(U.uGndCol.value, '#7d86a0', '#8d8262', '#a08058', '#94704c', 1.05); this.mixCol(U.uHazeCol.value, '#93a6c4', '#a9bccb', '#c9b79a', '#c7a78c', .74); this.mixCol(U.uHazeSun.value, '#f3b78c', '#ffd9a0', '#ffc27a', '#ffa862', 1.25); U.uCloud.value = .42 + s.x * .25 + s.y * .2 - s.z * .15;
    this.sun.color.copy(U.uSunCol.value); this.sun.intensity = 1; this.hemi.color.copy(U.uSkyCol.value); this.hemi.groundColor.copy(U.uGndCol.value); this.hemi.intensity = 1;
  }
  /** selection ring, hover ring, destination ring */
  private marks(dt: number, d: number) {
    const s = this.selection, sel = PAINT.uSel.value, hov = PAINT.uHov.value; let on = 0; if (s && s.kind !== 'region') { const t = this.armies.tokens.get(s.id); if (t && !t.hidden) { sel.x = t.x; sel.y = t.z; sel.z = (t.kind === 'agent' ? .7 : 1.25) * this.armies.k; on = 1; PAINT.uSelCol.value.set(t.faction === this.sim.state.player ? '#ffe9a8' : FACTION[t.faction].color); } } sel.w = damp(sel.w, on, 12, dt); hov.w = damp(hov.w, this.hoverRing ? 1 : 0, 14, dt); if (this.hoverRing) { hov.x = this.hoverRing[0]; hov.y = this.hoverRing[1]; hov.z = this.hoverRing[2]; }
    if (this.prev && this.prev.path.length > 1) { const p = this.prev.path[this.prev.path.length - 1]; this.endLabel.pos.set(p.x, this.w!.groundY(p.x, p.z) + .4, p.z); PAINT.uEnd.value.set(p.x, p.z, .55 * (1 + d * .012), 1); } else PAINT.uEnd.value.w = 0;
  }
  private hoverRing: [number, number, number] | null = null;

  /* ───────── picking & orders ───────── */
  private scr(x: number, y: number, z: number, out: THREE.Vector3) { out.set(x, y, z).project(this.rig.cam); out.x = (out.x * .5 + .5) * this.engine.w; out.y = (.5 - out.y * .5) * this.engine.h; return out; }
  private pickAll(px: number, py: number, touch = false): Pick[] {
    const out: Pick[] = [], l = this.labels.hit(px, py), slack = touch ? 30 : 20, upx = this.engine.h / (2 * Math.tan(this.rig.cam.fov * Math.PI / 360)); if (l) { for (const t of this.towns.list) if (t.label === l) out.push({ kind: 'region', id: t.id, d: -1 }); for (const t of this.armies.tokens.values()) if (t.label === l) out.push({ kind: t.kind, id: t.id, d: -2 }); }
    for (const t of this.armies.tokens.values()) { if (t.hidden || out.some(o => o.id === t.id)) continue; const h = this.armies.height(t), y = this.w!.groundY(t.x, t.z); this.scr(t.x, y + h * .4, t.z, _v); if (_v.z > 1) continue; const R = Math.max(slack, h * .55 * upx / this.rig.cam.position.distanceTo(_p.set(t.x, y, t.z))), e = Math.hypot(px - _v.x, py - _v.y) / R; if (e < 1) out.push({ kind: t.kind, id: t.id, d: e * .5 }); }
    const g = this.rig.ground(px, py, _g); if (g) for (const t of this.towns.list) { if (out.some(o => o.id === t.id)) continue; const e = Math.hypot(g.x - t.x, g.z - t.z) / Math.max(t.r * .95, slack / upx * this.rig.dist); this.scr(t.x, t.y + .5, t.z, _v); const f = Math.hypot(px - _v.x, py - _v.y) / Math.max(slack, t.r * .9 * upx / this.rig.dist); const m = Math.min(e, f); if (m < 1) out.push({ kind: 'region', id: t.id, d: .3 + m }); }
    this.armies.tombs.forEach((t, i) => { this.scr(t.x, t.y + .3, t.z, _v); const e = Math.hypot(px - _v.x, py - _v.y); if (_v.z < 1 && e < Math.max(14, .5 * upx / this.rig.dist)) out.push({ kind: 'tomb', id: 't' + i, i, d: .2 + e / 40 }); }); return out.sort((a, b) => a.d - b.d);
  }
  private mine() { const s = this.selection, st = this.sim.state; if (!s) return false; return s.kind === 'army' ? st.armies[s.id]?.faction === st.player : s.kind === 'agent' ? st.chars[s.id]?.faction === st.player : false; }
  /** exact destination for a pointer: snaps to armies, then towns, then bare ground */
  private dest(px: number, py: number, touch = false): { x: number; z: number } | null { const s = this.selection, p = this.pickAll(px, py, touch).find(o => o.kind !== 'tomb' && o.id !== s?.id); if (p?.kind === 'army') { const a = this.sim.state.armies[p.id]; if (a) return { x: a.pos.x, z: a.pos.z }; } if (p?.kind === 'agent') { const c = this.sim.state.chars[p.id]; if (c?.pos) return { ...c.pos }; } if (p?.kind === 'region') { const t = this.towns.by[p.id]; return { x: t.x, z: t.z }; } const g = this.rig.ground(px, py, _g); return g && g.x >= 0 && g.z >= 0 && g.x < MAP_W && g.z < MAP_H ? { x: g.x, z: g.z } : null; }
  private order(px: number, py: number) { if (!this.input || this.playing || !this.mine()) return; const d = this.dest(px, py); if (!d) return; this.clearPreview(); this.parts.burst(d.x, this.w!.groundY(d.x, d.z) + .1, d.z, 8, .9, .5, .10 * (1 + this.rig.dist * .01), '#ffe9a8', true, .6); bus.emit('order', d); }
  private tap(px: number, py: number, touch: boolean) {
    if (!this.input) return; const l = this.pickAll(px, py, touch), now = performance.now(), st = this.sim.state; const tomb = l.find(o => o.kind === 'tomb'); this.showTomb(tomb && 'i' in tomb && l[0] === tomb ? tomb.i : -1); const ents = l.filter(o => o.kind !== 'tomb') as { kind: 'army' | 'agent' | 'region'; id: string }[];
    if (touch && this.mine()) { const f = ents[0], own = f && (f.kind === 'army' ? st.armies[f.id]?.faction === st.player : f.kind === 'region' ? st.regions[f.id]?.owner === st.player : f.kind === 'agent'); if (!own && !(f && f.id === this.selection?.id) && !tomb) { this.order(px, py); return; } }
    const same = Math.hypot(px - this.lastTap.x, py - this.lastTap.y) < 9 && now - this.lastTap.t < 4000; let i = same ? this.lastTap.i + 1 : 0; if (!same && ents.length > 1 && ents[0].id === this.selection?.id) i = 1; this.lastTap = { x: px, y: py, i, t: now }; const e = ents.length ? ents[i % ents.length] : null; this.pickSel(e ? { kind: e.kind, id: e.id } as Selection : null);
  }
  private pickSel(s: Selection) { if (s?.kind === this.selection?.kind && s?.id === this.selection?.id) return; this.select(s); }
  select(s: Selection) {
    this.selection = s; if (this.w) { this.clearPreview(); this.armies.selId = s && s.kind !== 'region' ? s.id : null; const old = this.towns.selId; this.towns.selId = s?.kind === 'region' ? s.id : null; for (const id of [old, this.towns.selId]) if (id) this.towns.sign(this.towns.by[id]); this.terr.select(this.towns.selId); for (const t of this.armies.tokens.values()) { const a = this.sim.state.armies[t.id]; if (a) this.armies.plate(t, a); else t.label.el.classList.toggle('sel', t.id === s?.id); } this.reach(); } bus.emit('select', s);
  }
  private reach() { const s = this.selection, a = s?.kind === 'army' ? this.sim.state.armies[s.id] : null; this.terr.setReach(a && a.faction === this.sim.state.player && a.mp > .05 ? this.sim.reachable(a.id) : null); }
  private unhover() { this.hoverAt = null; this.hoverRing = null; this.clearPreview(); if (this.hoverReg) { this.hoverReg = null; bus.emit('hoverRegion', null); } this.showTomb(-1); this.engine.canvas.style.cursor = ''; }
  private clearPreview() { this.hoverKey = ''; if (this.prev) { this.prev = null; this.ribbons.setPath(null); bus.emit('hoverOrder', null); } if (this.endLabel) this.endLabel.want = false; }
  private hover(px: number, py: number) {
    if (!this.input) { this.clearPreview(); this.hoverRing = null; return; } const l = this.pickAll(px, py), f = l[0]; this.showTomb(f?.kind === 'tomb' ? f.i : -1);
    if (f?.kind === 'region') { const t = this.towns.by[f.id]; this.hoverRing = [t.x, t.z, t.r * 1.12]; } else if (f && f.kind !== 'tomb') { const t = this.armies.tokens.get(f.id)!; this.hoverRing = [t.x, t.z, 1.25 * this.armies.k]; } else this.hoverRing = null; this.engine.canvas.style.cursor = f ? 'pointer' : this.mine() ? 'crosshair' : '';
    const g = this.rig.ground(px, py, _g), reg = f?.kind === 'region' ? f.id : g ? this.sim.regionAt(g.x, g.z) : null; if (reg !== this.hoverReg) { this.hoverReg = reg; bus.emit('hoverRegion', reg); }
    const s = this.selection; if (!s || !this.mine() || this.sim.state.current !== this.sim.state.player || (f && f.id === s.id)) { this.clearPreview(); return; } const d = this.dest(px, py); if (!d) { this.clearPreview(); return; } const key = `${(d.x * 2) | 0},${(d.z * 2) | 0}`; if (key === this.hoverKey) return; this.clearPreview(); this.hoverKey = key; bus.emit('hoverOrder', d);
    if (s.kind !== 'army') return; const m = this.sim.preview(s.id, d); if (!m.path.length || m.action === 'none') { this.prev = null; this.endLabel.want = true; this.endLabel.pos.set(d.x, this.w!.groundY(d.x, d.z) + .3, d.z); this.endLabel.el.style.cssText += ';--e:#5a4a3a;--ef:#f2e6c9'; this.labels.html(this.endLabel, ACT.none.t); return; }
    const t = this.armies.tokens.get(s.id), path = t && Math.hypot(m.path[0].x - t.x, m.path[0].z - t.z) > .05 ? [{ x: t.x, z: t.z }, ...m.path] : m.path, reach = m.reach + (path === m.path ? 0 : 1); this.prev = { ...m, path }; const a = ACT[m.action]; this.ribbons.setPath(path, reach, a.c); PAINT.uEndCol.value.set(a.c); this.endLabel.want = true; this.endLabel.el.style.setProperty('--e', m.action === 'attack' ? '#a3150c' : m.action === 'siege' ? '#e8740c' : '#0b5d43'); this.endLabel.el.style.setProperty('--ef', m.action === 'siege' ? '#21160e' : '#f2e6c9'); this.labels.html(this.endLabel, `${a.t} <span style="opacity:.85">${m.turns <= 1 ? 'this turn' : m.turns + ' turns'}</span>${m.rivers ? `<span style="opacity:.85">, ${m.rivers} ford${m.rivers > 1 ? 's' : ''}</span>` : ''}`);
  }
  private showTomb(i: number) { const l = this.tombLabel; if (i < 0) { l.want = false; return; } const t = this.armies.tombs[i], d = this.armies.tombAt(i); if (!d) return; const esc = (s: string) => s.replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]!); l.want = true; l.pos.set(t.x, t.y + .7, t.z); this.labels.html(l, `<small>Here lies</small><strong>${esc(d.name)}</strong><em>${esc(d.epitaph)}</em>`); }

  /* ───────── api ───────── */
  /** zoom: 0 = whole West .. 1 = ground level. Omit to keep a sensible current zoom. */
  focus(p: Vec2, zoom?: number) {
    if (!this.w) { this.pendingFocus = { p, zoom }; return; } const z = zoom === undefined ? (this.intro ? .62 : Math.max(this.rig.tZoom, .5)) : clamp(zoom, 0, .9); const slow = this.intro && !settings.reducedMotion; this.intro = false; this.rig.go(p.x, p.z, z, slow ? 1.7 : 3.4, slow ? 3.4 : .35); if (settings.reducedMotion) this.rig.snap();
  }
  setInputEnabled(b: boolean) { this.input = b; if (!b && this.w) this.unhover(); }
  resize(w: number, h: number) { if (!this.post) return; this.rig.resize(w, h); this.post.resize(w, h); this.labels.resize(w, h); }
  /** Match the sim. Cheap enough to call after every command. */
  refresh() {
    if (!this.w) return; this.setMonth(this.sim.state.month); this.terr.sync(); this.terr.refreshFog(); this.towns.sync(); this.armies.sync(); this.ambient.set([...naturalEmitters(this.w, this.sim.state.month, this.sim.state.year, PAINT.uFire.value), ...this.towns.emitters()]); this.reach(); this.clearPreview();
  }
  private tick = () => new Promise<number>(r => { if (this.dead) r(1); else this.waiters.push(r); });
  private async wait(s: number) { while (s > 0 && !this.dead) s -= await this.tick(); }
  private seen(p: Vec2) { return this.sim.visible(p.x, p.z); }
  private onScreen(p: Vec2, m = .72) { this.scr(p.x, this.w!.groundY(p.x, p.z), p.z, _v); return _v.z < 1 && Math.abs(_v.x / this.engine.w * 2 - 1) < m && Math.abs(_v.y / this.engine.h * 2 - 1) < m; }
  private look(p: Vec2) { if (this.onScreen(p) && this.rig.dist < 120) return false; this.rig.go(p.x, p.z, clamp(this.rig.tZoom, .5, .8), 5); return true; }
  async play(events: SimEvent[], fast: boolean): Promise<void> {
    await this.ready; if (this.dead || !this.w) return; const st = this.sim.state, me = st.player, w = this.w, V = (p: Vec2, up = 0) => new THREE.Vector3(p.x, w.groundY(p.x, p.z) + up, p.z); this.playing++; this.clearPreview(); this.speed = fast ? 3.2 : 1;
    const T0 = performance.now(), many = events.filter(e => e.t === 'armyMove').length; try {
      for (const e of events) {
        if (this.dead) return; const el = performance.now() - T0; if (el > (fast ? 4500 : 12000)) this.speed = 9; else if (el > (fast ? 2500 : 7000)) this.speed = Math.max(this.speed, 3);
        switch (e.t) {
          case 'armySpawn': { const a = st.armies[e.army]; if (!a) break; const t = this.armies.add(a); if (a.faction === me || this.seen(a.pos)) { this.parts.burst(t.x, w.groundY(t.x, t.z) + .2, t.z, 16, 1.3, .9, .3, '#cdb48a'); await this.wait(.25); } break; }
          case 'armyMove': {
            const a = st.armies[e.army], t = this.armies.tokens.get(e.army) ?? (a ? this.armies.add(a, e.path[0]) : null); if (!t || !e.path.length) break; const own = e.faction === me, vis = own || e.path.some(p => this.seen(p)), end = a ? this.armies.spot(a) : undefined, last = e.path[e.path.length - 1], arrive = end && Math.hypot(end.x - last.x, end.z - last.z) < 5 ? end : undefined; if (!vis) { t.x = (arrive ?? last).x; t.z = (arrive ?? last).z; break; }
            let L = 0; for (let i = 1; i < e.path.length; i++) L += Math.hypot(e.path[i].x - e.path[i - 1].x, e.path[i].z - e.path[i - 1].z); if (!own || !this.onScreen(last, .85)) this.look(own ? last : e.path[e.path.length >> 1]); await this.armies.walk(e.army, e.path, clamp(.35 + L * (own ? .085 : .06), .4, own ? 2.6 : many > 6 ? .9 : 1.4), this.tick, arrive); break;
          }
          case 'agentMove': { const c = st.chars[e.char]; if (!c || !e.path.length) break; if (!this.armies.tokens.has(e.char) && c.pos) this.armies.addAgent(c); if (c.faction === me || this.seen(e.path[e.path.length - 1])) await this.armies.walk(e.char, e.path, 1.1, this.tick); break; }
          case 'agentResult': { const t = this.armies.tokens.get(e.char); if (t && !t.hidden) { this.parts.burst(t.x, w.groundY(t.x, t.z) + 1, t.z, 14, 1.4, .8, .16, e.ok ? '#a9e07a' : '#ff5a3a', true); this.labels.flash('toastlet', V(t, 1.8), e.ok ? 'It worked' : 'It did not work', 1500); await this.wait(.6); } break; }
          case 'battle': if (e.attacker === me || e.defender === me || this.seen(e.at)) { if (this.look(e.at)) await this.wait(.35); await this.clash(e.at, FACTION[e.attacker].color, FACTION[e.defender].color); } break;
          case 'siegeStart': { const t = this.towns.by[e.region]; this.towns.camps(); if (t && this.seen(t)) { this.look(t); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283, x = t.x + Math.cos(a) * t.r * 1.2, z = t.z + Math.sin(a) * t.r * 1.2; this.parts.burst(x, w.groundY(x, z) + .1, z, 3, .5, .8, .26, '#c6ab80'); } this.towns.sign(t); await this.wait(.55); } break; }
          case 'regionTaken': { const t = this.towns.by[e.region]; if (!t) break; if (e.to !== me && e.from !== me && !this.seen(t)) { this.towns.setOwner(e.region, e.to); break; } if (this.look(t)) await this.wait(.4); this.terr.capture(e.region, e.to, t.x, t.z); this.towns.setOwner(e.region, e.to); await this.party(t, e.to); break; }
          case 'built': { const t = this.towns.by[e.region]; if (!t) break; this.towns.spec(t); this.towns.sign(t); if (this.sim.state.regions[e.region]?.owner === me) { for (let i = 0; i < 12; i++) { const a = Math.random() * 6.283, q = Math.random() * t.r * .8; this.parts.burst(t.x + Math.cos(a) * q, t.y + .2, t.z + Math.sin(a) * q, 3, .7, 1, .32, '#d8c39a'); } this.parts.burst(t.x, t.y + .9, t.z, 14, 1.6, .9, .1, '#ffd070', true); if (this.onScreen(t)) await this.wait(.3); } break; }
          case 'armyGone': { const t = this.armies.tokens.get(e.army); if (t) { if (!t.hidden && e.reason !== 'merged') { this.parts.burst(t.x, w.groundY(t.x, t.z) + .4, t.z, 22, 1.5, 1.1, .38, e.reason === 'destroyed' ? '#5e4a40' : '#c6ab80'); } this.armies.remove(e.army); if (!t.hidden) await this.wait(.2); } break; }
          case 'tombstone': { this.armies.syncTombs(); this.parts.burst(e.at.x + .4, w.groundY(e.at.x, e.at.z) + .1, e.at.z + .5, 12, .8, 1, .25, '#9a8a70'); await this.wait(.5); break; }
          case 'levelUp': { const a = Object.values(st.armies).find(q => q.general === e.char), t = a && this.armies.tokens.get(a.id); if (t && t.faction === me) { this.parts.burst(t.x, w.groundY(t.x, t.z) + 1.2, t.z, 20, 1.4, 1, .12, '#ffd86a', true); this.labels.flash('toastlet', V(t, 2), 'Promoted', 1500); await this.wait(.3); } break; }
          case 'turnStart': this.setMonth(st.month); this.terr.refreshFog(); break;
        }
      }
    } finally { this.playing--; if (!this.playing) this.speed = 1; }
    if (!this.dead) this.refresh();
  }
  private async clash(at: Vec2, a: string, b: string) { const k = clamp(this.rig.dist / 26, 1, 2.4); const y = this.w!.groundY(at.x, at.z); this.labels.flash('clash', new THREE.Vector3(at.x, y + 1.4, at.z)); for (let i = 0; i < 5; i++) { const x = at.x + (Math.random() - .5) * 1.8, z = at.z + (Math.random() - .5) * 1.8; this.parts.burst(x, y + .15, z, 9, 1.5, 1, .42, '#b89a72'); this.parts.burst(x, y + .5, z, 9, 2.6 * k, .55, .09 * k, i % 2 ? a : b, true, 1, 4); await this.wait(.17); } await this.wait(.2); }
  private async party(t: { x: number; y: number; z: number; r: number }, f: FactionId) { for (let i = 0; i < 6; i++) { this.parts.firework(t.x + (Math.random() - .5) * t.r * 1.8, t.y + 2.4 + Math.random() * 1.8, t.z + (Math.random() - .5) * t.r * 1.6, i % 3 === 2 ? FACTION[f].accent : FACTION[f].color, clamp(this.rig.dist / 26, .8, 2.6)); await this.wait(.2); } await this.wait(.35); }

  /** region ownership painted over shaded relief, armies and the camera's footprint */
  miniMap(canvas: HTMLCanvasElement) {
    const g = canvas.getContext('2d'); if (!g || !this.w) return; const W = canvas.width, H = canvas.height, sx = W / MAP_W, sz = H / MAP_H, st = this.sim.state;
    if (!this.mini || this.mini.v !== this.terr.version) {
      const c = this.mini?.c ?? document.createElement('canvas'), k = 2; c.width = MAP_W * k; c.height = MAP_H * k; const x = c.getContext('2d')!, im = x.createImageData(c.width, c.height), d = im.data, w = this.w, col = REGIONS.map(r => new THREE.Color().set(FACTION[this.terr.owners[r.id]].color).convertLinearToSRGB()), wild = REGIONS.map(r => this.terr.owners[r.id] === 'wild'), grid = this.sim.regionGrid; this.relief ??= new Uint8ClampedArray(c.width * c.height).map((_, i) => { const X = (i % (MAP_W * k) + .5) / k, Z = ((i / (MAP_W * k) | 0) + .5) / k; return w.shoreAt(X, Z) < 0 ? 0 : clamp(150 + (w.groundY(X - .4, Z - .1) - w.groundY(X + .4, Z + .1)) * -150, 60, 250); });
      const own = (X: number, Z: number) => { const r = grid[clamp(Z | 0, 0, MAP_H - 1) * MAP_W + clamp(X | 0, 0, MAP_W - 1)]; return r === 255 ? -1 : r; }; for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) { const o = j * c.width + i, s = this.relief[o] / 255, X = (i + .5) / k, Z = (j + .5) / k; let R = 27, G = 66, B = 78; if (s) { R = 214 * s; G = 184 * s; B = 134 * s; const r = own(X, Z); if (r >= 0 && !wild[r]) { const q = col[r], f = this.terr.owners[REGIONS[r].id], e = [[.75, 0], [-.75, 0], [0, .75], [0, -.75]].some(([a, b]) => { const n = own(X + a, Z + b); return n < 0 || this.terr.owners[REGIONS[n].id] !== f; }), m = e ? .95 : .62; R = lerp(R, q.r * 255 * (e ? 1 : .4 + s), m); G = lerp(G, q.g * 255 * (e ? 1 : .4 + s), m); B = lerp(B, q.b * 255 * (e ? 1 : .4 + s), m); } } d[o * 4] = R; d[o * 4 + 1] = G; d[o * 4 + 2] = B; d[o * 4 + 3] = 255; } x.putImageData(im, 0, 0); this.mini = { c, v: this.terr.version };
    }
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(this.mini.c, 0, 0, W, H); const u = Math.max(1, W / 240);
    for (const t of this.towns.list) { const cap = FACTION[t.owner].capital === t.id && t.owner !== 'wild'; g.fillStyle = cap ? '#fff6dc' : 'rgba(33,22,14,.8)'; g.beginPath(); g.arc(t.x * sx, t.z * sz, (cap ? 2.1 : 1.2) * u, 0, 7); g.fill(); }
    for (const t of this.armies.tokens.values()) { if (t.hidden || t.kind !== 'army') continue; const X = t.x * sx, Z = t.z * sz, r = (t.faction === st.player ? 3.4 : 2.7) * u; g.beginPath(); g.moveTo(X, Z - r); g.lineTo(X + r, Z); g.lineTo(X, Z + r); g.lineTo(X - r, Z); g.closePath(); g.fillStyle = FACTION[t.faction].color; g.fill(); g.lineWidth = u; g.strokeStyle = t.faction === st.player ? '#fff6dc' : '#1c0f07'; g.stroke(); }
    const r = this.rig, pts = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => { _v.set(a * 2 - 1, 1 - b * 2, .5).unproject(r.cam).sub(r.cam.position).normalize(); const t = _v.y < -.02 ? Math.min(-r.cam.position.y / _v.y, r.dist * 3) : r.dist * 3, h = _v.y < -.02 ? 1 : 1 / Math.hypot(_v.x, _v.z); return [r.cam.position.x + _v.x * t * h, r.cam.position.z + _v.z * t * h]; }); g.beginPath(); pts.forEach(([x, z], i) => i ? g.lineTo(x * sx, z * sz) : g.moveTo(x * sx, z * sz)); g.closePath(); g.lineWidth = 1.5 * u; g.strokeStyle = 'rgba(255,246,220,.95)'; g.stroke(); g.fillStyle = 'rgba(255,246,220,.10)'; g.fill();
  }
  dispose() {
    if (this.dead) return; this.dead = true; for (const f of this.waiters) f(1); this.waiters = []; this.offs.forEach(f => f()); if (!this.w) return; this.engine.canvas.style.cursor = ''; this.rig.dispose(); this.armies.dispose(); this.towns.dispose(); this.labels.dispose(); this.terrain.dispose(); this.ribbons.dispose(); this.forest.dispose(); this.sky.dispose(); this.ambient.dispose(); this.parts.dispose(); this.terr.dispose(); this.table.dispose(); this.unbake?.(); this.sun.shadow.map?.dispose(); this.post?.dispose();
  }
}
const _v = new THREE.Vector3(), _p = new THREE.Vector3(), _g = new THREE.Vector3();
export type { Token };
