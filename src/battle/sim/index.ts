/**
 * Battle simulation. Pure TS, fixed 20 Hz, deterministic for a given setup + options + order stream.
 * Facing dir = (sin f, cos f). `captureProgress` and the 'capture' event's pct are 0..1.
 * Missile event `arc` = apex height in metres above the straight line from start to end (0 = flat).
 */
import { Anim } from '@/core/types';
import type { AbilityId, BUnit, BattleEvent, BattleField, BattleOrder, BattleResult, BattleSetup, BattleSimApi, Formation, HeroInput, HeroState, SideResult, Soldiers, Rect, Missile } from '@/core/types';
import { RNG, hash } from '@/core/rng';
import { angDiff, clamp } from '@/core/math';
import { UNIT } from '@/data/units';
import { FACTION } from '@/data/factions';
import { makeField } from './field';
import { BUILDING, DEEP, GATE, GROUND, NAV_N, Nav, SLOW, WALL } from './nav';
import { FIRE_MISSILE, MISSILE_ARC, MISSILE_SPEED, Ord, Unit } from './unit';
import { ABILITY_INFO, cast } from './abilities';
import { SideAI, deploySide } from './ai';
import { BARKS } from './barks';
export { ABILITY_INFO, type AbilityInfo } from './abilities';
export { makeField } from './field';

export const DT = 1 / 20;
const THINK = 5, TD = DT * THINK, HC = 2, HN = 350, HH = 350;
const MISSILES = Object.keys(MISSILE_SPEED) as Missile[], MI: Record<string, number> = Object.fromEntries(MISSILES.map((m, i) => [m, i]));
const MAXM = 4096;
/* ── tuning ── */
const K_MELEE = .185, K_MISSILE = .35, K_WALL = .5, AURA = 40, CAPTURE_TIME = 60;
const newInput = (): HeroInput => ({ mx: 0, mz: 0, yaw: 0, run: false, attack: false, heavy: false, block: false, dodge: false, shoot: false, aimX: 0, aimY: 0, aimZ: 0, special: false });
export interface Zone { kind: 'smoke' | 'bbq' | 'fire'; x: number; z: number; r: number; t: number; side: 0 | 1; unit: number }
interface HeroRt { act: 'none' | 'light' | 'heavy' | 'dodge'; t: number; hit: boolean; combo: number; comboT: number; dx: number; dz: number; shootCd: number; pAtk: boolean; pHeavy: boolean; pDodge: boolean; pSpecial: boolean; queued: boolean; hurtT: number; followT: number }

export class BattleSim implements BattleSimApi {
  field: BattleField; soldiers: Soldiers; units: Unit[] = []; phase: 'deploy' | 'fight' | 'over' = 'deploy'; time = 0; balance = .5; captureProgress = 0; timeLimit = 1200;
  localSide: 0 | 1 | null; ai: [boolean, boolean]; heroes: [HeroState | null, HeroState | null] = [null, null]; inputs: [HeroInput, HeroInput] = [newInput(), newInput()]; ready: [boolean, boolean] = [false, false];
  rng: RNG; nav: Nav; zones: Zone[] = []; tick = 0; winner: 0 | 1 | null = null; heroKills = 0; generalDead: [boolean, boolean] = [false, false]; generalUnit: [Unit | null, Unit | null] = [null, null];
  /** walls with no attacker way in yet */ breaches = 0;
  private brains: [SideAI, SideAI]; private events: BattleEvent[] = []; private acc = 0; private hrt: [HeroRt | null, HeroRt | null] = [null, null]; private barkCd = 0; private routedAll: [number, number] = [0, 0]; private endT = 0; private flowBudget = 2; private capT = 0; private tenseT = 0;
  /* soldier-private SoA */
  private vx: Float32Array; private vz: Float32Array; ox: Float32Array; oz: Float32Array; private tgt: Int32Array; private cool: Float32Array; private wind: Float32Array; private load: Float32Array; ey: Float32Array; private vy: Float32Array; private kx: Float32Array; private kz: Float32Array;
  private down: Float32Array; private slow: Float32Array; private burn: Float32Array; private ram: Float32Array; private hitT: Float32Array; private lost: Uint8Array; private boss: Uint8Array; private sepX: Float32Array; private sepZ: Float32Array; private radA: Float32Array; private sideA: Uint8Array;
  private head = new Int32Array(HN * HN).fill(-1); private nxt: Int32Array;
  /* missiles */
  private mn = 0; private mt = new Float32Array(MAXM); private mx = new Float32Array(MAXM); private my = new Float32Array(MAXM); private mz = new Float32Array(MAXM); private md = new Float32Array(MAXM); private ms = new Float32Array(MAXM); private mu = new Int16Array(MAXM); private mk = new Uint8Array(MAXM); private mw = new Int16Array(MAXM); private mh = new Uint8Array(MAXM);
  private wSpeed = 1; private wRange = 1; private wSpread = 1; private ringLen: number[] = []; private ringTot = 0;
  private tmp = { x: 0, z: 0 }; private scratch: number[] = []; private sx: number[] = []; private sz: number[] = []; private rows: number[] = [];

  constructor(public setup: BattleSetup, opts: { scale?: number; localSide?: 0 | 1 | null; ai?: [boolean, boolean] } = {}) {
    const scale = opts.scale ?? 1; this.localSide = opts.localSide !== undefined ? opts.localSide : setup.playerSide; this.ai = opts.ai ?? [this.localSide !== 0, this.localSide !== 1];
    this.rng = new RNG(setup.seed ^ hash(setup.id) ^ 0x5eed); this.field = makeField(setup); this.nav = new Nav(this.field);
    if (setup.weather === 'snow') this.wSpeed = .88; this.wRange = { clear: 1, rain: .85, snow: .9, dust: .75, fog: .62, smoke: .8 }[setup.weather]; this.wSpread = { clear: 1, rain: 1.25, snow: 1.15, dust: 1.35, fog: 1.3, smoke: 1.2 }[setup.weather];
    let first = 0;
    for (const side of [0, 1] as const) {
      const S = setup.sides[side]; let bonus = 0; if (setup.playerSide !== null && this.ai[side] && side !== setup.playerSide) bonus = [-.08, 0, .04, .08][setup.difficulty];
      S.units.forEach((inst, k) => {
        const def = UNIT[inst.def]; if (!def || inst.count <= 0) return; const raw = inst.count * scale, count = Math.max(1, def.count <= 8 ? Math.ceil(raw - 1e-6) : Math.round(raw));
        const u = new Unit(this.units.length, side, def, inst, S, first, count, bonus); if (k === 0 && S.general) { u.isGeneral = u.general = true; this.generalUnit[side] = u; } this.units.push(u); first += count;
      });
    }
    const n = first, F = () => new Float32Array(n);
    this.soldiers = { n, x: F(), y: F(), z: F(), rot: F(), speed: F(), anim: new Uint8Array(n), animT: F(), hp: F(), unit: new Uint16Array(n), seed: F(), show: new Uint8Array(n).fill(1) };
    this.vx = F(); this.vz = F(); this.ox = F(); this.oz = F(); this.tgt = new Int32Array(n).fill(-1); this.cool = F(); this.wind = F(); this.load = F(); this.ey = F(); this.vy = F(); this.kx = F(); this.kz = F(); this.down = F(); this.slow = F(); this.burn = F(); this.ram = F(); this.hitT = F(); this.lost = new Uint8Array(n); this.boss = new Uint8Array(n); this.radA = F(); this.sepX = F(); this.sepZ = F(); this.sideA = new Uint8Array(n); this.nxt = new Int32Array(n);
    for (const u of this.units) { for (let i = u.first; i < u.first + u.count; i++) { this.soldiers.unit[i] = u.index; this.radA[i] = u.rad; this.sideA[i] = u.side; this.soldiers.seed[i] = this.rng.next(); this.soldiers.animT[i] = this.rng.range(0, 3); this.load[i] = this.rng.range(.2, 1) * u.sReload * .5; this.cool[i] = this.rng.next(); if (u.isGeneral && i === u.officer) this.boss[i] = 1; this.soldiers.hp[i] = this.maxHp(i); } this.setMask(u); }
    for (const w of this.field.walls) { this.ringLen.push(this.ringTot); this.ringTot += Math.hypot(w.bx - w.ax, w.bz - w.az); }
    this.brains = [new SideAI(this, 0), new SideAI(this, 1)]; deploySide(this, 0); deploySide(this, 1); this.updateBalance();
  }

  /* ───────────── public API ───────────── */
  begin() { if (this.phase !== 'deploy') return; this.phase = 'fight'; this.ready[0] = this.ready[1] = true; const r = this.setup.siege; this.emit({ t: 'announce', text: r ? 'The siege begins. Tip your engineers.' : 'Battle joined. Stretch first.', tone: 'info' }); for (const s of [0, 1] as const) { const u = this.generalUnit[s] ?? this.units.find(q => q.side === s); if (u) this.bark(u, this.rng.pick(FACTION[u.def.faction].lines.war), true); } }
  step(dt: number) { this.acc = Math.min(this.acc + dt, .8); while (this.acc >= DT - 1e-9) { this.acc -= DT; this.fixed(); } }
  drain() { const e = this.events; this.events = []; return e; }
  emit(e: BattleEvent) { if (this.events.length < 6000) this.events.push(e); }
  concede(side: 0 | 1) { if (this.phase === 'over') return; if (this.phase === 'deploy') this.phase = 'fight'; this.finish((1 - side) as 0 | 1, 'The other side has left to beat traffic.'); }
  bark(u: Unit, text: string, force = false) { if (!force && (this.barkCd > 0 || u.barkT > this.time)) return; this.barkCd = 4; u.barkT = this.time + 14; this.emit({ t: 'bark', unit: u.index, text }); }
  maxHp(i: number) { const u = this.units[this.soldiers.unit[i]]; return u.hpMax * (this.boss[i] ? u.hpMax > 900 ? 1.6 : 4 : 1); }
  isHero(i: number) { return this.heroes[0]?.soldier === i || this.heroes[1]?.soldier === i; }

  order(o: BattleOrder, side: 0 | 1) {
    if (this.phase === 'over') return; const U = this.units;
    const own = (ids: number[], any = false) => ids.map(i => U[i]).filter(u => u && u.side === side && (any ? !u.gone && u.alive > 0 : u.steady && !u.possessed));
    switch (o.t) {
      case 'move': { const us = own(o.units); if (us.length && Number.isFinite(o.x) && Number.isFinite(o.z)) this.moveGroup(us, o.x, o.z, o.facing, o.width, o.run, !!o.queue); break; }
      case 'attack': { const t = U[o.target]; if (!t || t.side === side || t.gone || t.alive <= 0) return; for (const u of own(o.units)) this.attack(u, t, o.run ?? true); break; }
      case 'attackWall': { const w = this.field.walls[o.wall]; if (!w || w.broken || side === 1) return; for (const u of own(o.units)) this.attackWall(u, o.wall); break; }
      case 'halt': for (const u of own(o.units)) this.halt(u); break;
      case 'formation': for (const u of own(o.units, true)) { if (u.engine) continue; u.formation = o.formation; u.post = -1; this.setMask(u); if (u.steady) this.reslot(u); if (this.phase === 'deploy') this.snap(u); } break;
      case 'toggle': for (const u of own(o.units, true)) { if (o.what === 'running') { u.runPref = !u.running; u.running = u.orderRun = u.runPref; } else u[o.what] = !u[o.what]; } break;
      case 'ability': { const u = U[o.unit]; if (u && u.side === side) cast(this, u, o.id, o.x, o.z); break; }
      case 'place': { const u = U[o.unit]; if (this.phase !== 'deploy' || !u || u.side !== side || !Number.isFinite(o.x + o.z + o.facing + o.width)) return; this.place(u, o.x, o.z, o.facing, o.width); break; }
      case 'withdraw': for (const u of own(o.units)) { const e = u.near >= 0 ? U[u.near] : null; let dx = 0, dz = side ? 1 : -1; if (e) { const d = Math.hypot(u.x - e.x, u.z - e.z) || 1; dx = (u.x - e.x) / d * .6; dz = (u.z - e.z) / d * .6 + dz * .5; } const x = clamp(u.x + dx * 75, -320, 320), z = clamp(u.z + dz * 75, -320, 320); this.moveTo(u, x, z, Math.atan2(-dx, -dz), u.width, true); u.ord = Ord.Withdraw; } break;
    }
  }

  /* ───────────── orders (also used by the AI) ───────────── */
  private limit(u: Unit, w: number) { const ranks1 = Math.max(1, u.alive) * u.spacing; return clamp(w, u.spacing * (u.large || u.engine ? 1 : Math.min(3, u.alive)), Math.max(u.spacing, u.large || u.engine ? ranks1 : ranks1 / 1.5)); }
  moveTo(u: Unit, x: number, z: number, facing: number | undefined, width: number | undefined, run: boolean, queue = false) {
    x = clamp(x, -338, 338); z = clamp(z, -338, 338); const f = facing ?? (Math.hypot(x - u.x, z - u.z) > 12 ? Math.atan2(x - u.x, z - u.z) : u.af), w = this.limit(u, width ?? u.width);
    if (queue && (u.ord === Ord.Move || u.ord === Ord.Attack)) { if (u.queue.length < 12) u.queue.push({ x, z, facing: f, width: w, run }); return; }
    if (!queue) u.queue.length = 0; u.ord = Ord.Move; u.auto = false; u.target = null; u.wallTarget = -1; u.bash = -1; u.shoot = -1; u.shootWall = -1; u.orderRun = run; u.ordT = this.time;
    this.leavePost(u); let want = -1;
    if (u.side === 1 && u.foot && (this.setup.siege?.walls ?? 0) >= 2) { const q = this.nearWall(x, z, 5); if (q >= 0) { want = q; const w0 = this.field.walls[q], L = Math.hypot(w0.bx - w0.ax, w0.bz - w0.az); u.gx = x; u.gz = z; const nx = (w0.bz - w0.az) / L, nz = -(w0.bx - w0.ax) / L; x -= nx * 6; z -= nz * 6; } }
    this.setMask(u); if (!u.T.flying) { this.nav.nearestFree(x, z, u.mask, this.tmp); x = this.tmp.x; z = this.tmp.z; }
    u.postWant = want; u.gx = x; u.gz = z; u.gf = f; u.width = w; u.dest = { x, z, facing: f }; this.route(u, true);
    if (this.time - u.slotsAt > .3 || Math.abs(u.effW - w) > 2) this.face(u, Math.hypot(x - u.ax, z - u.az) > 14 ? Math.atan2(u.wx - u.ax, u.wz - u.az) : f);
    if (this.phase === 'deploy') this.place(u, x, z, f, w);
  }
  private moveGroup(us: Unit[], x: number, z: number, facing: number | undefined, width: number | undefined, run: boolean | undefined, queue: boolean) {
    if (us.length === 1) { const u = us[0]; this.moveTo(u, x, z, facing, width, run ?? u.running, queue); return; }
    let cx = 0, cz = 0, sf = 0, cf = 0; for (const u of us) { const q = queue && u.queue.length ? u.queue[u.queue.length - 1] : queue && u.ord === Ord.Move ? { x: u.gx, z: u.gz, facing: u.gf } : { x: u.x, z: u.z, facing: u.af }; cx += q.x; cz += q.z; sf += Math.sin(q.facing); cf += Math.cos(q.facing); } cx /= us.length; cz /= us.length;
    const cur = Math.atan2(sf, cf), f = facing ?? (Math.hypot(x - cx, z - cz) > 15 ? Math.atan2(x - cx, z - cz) : cur);
    if (width !== undefined && width > 5) { // drag a line: units share the frontage, keeping their left-to-right order and existing depth lines
      const sinF = Math.sin(f), cosF = Math.cos(f), lat = (u: Unit) => (u.x - cx) * cosF - (u.z - cz) * sinF, front = us.filter(u => !u.engine && !(u.ranged && u.foot)), back = us.filter(u => !front.includes(u)), rowsN = front.length && back.length && width < us.length * 14 ? [front, back] : [us];
      rowsN.forEach((row, r) => { row.sort((a, b) => lat(a) - lat(b) || a.index - b.index); let tot = 0; for (const u of row) tot += u.defaultWidth(u.alive); let at = -width / 2; const gap = Math.min(4, width / row.length * .12); for (const u of row) { const w = u.defaultWidth(u.alive) / tot * width, m = at + w / 2; at += w; this.moveTo(u, x + cosF * m - sinF * r * 16, z - sinF * m - cosF * r * 16, f, Math.max(3, w - gap), run ?? u.running, queue); } }); return;
    }
    const da = angDiff(cur, f), flip = Math.abs(da) > 2.2, c = Math.cos(da), s = Math.sin(da); // wheel the arrangement; for an about-face keep places instead of crossing over
    for (const u of us) { const q = queue && u.queue.length ? u.queue[u.queue.length - 1] : queue && u.ord === Ord.Move ? { x: u.gx, z: u.gz } : u, rx = q.x - cx, rz = q.z - cz, nx = flip ? rx : rx * c + rz * s, nz = flip ? rz : -rx * s + rz * c; this.moveTo(u, x + nx, z + nz, f, undefined, run ?? u.running, queue); }
  }
  attack(u: Unit, t: Unit, run = true, auto = false) { if (u.ord === Ord.Attack && u.target === t.index) { u.auto = u.auto && auto; u.orderRun = run; return; } u.ord = Ord.Attack; u.target = t.index; u.auto = auto; u.orderRun = run; u.queue.length = 0; u.dest = null; u.wallTarget = -1; u.shootWall = -1; u.ordT = this.time; u.bash = -1; if (!(u.post >= 0 && u.canShoot)) { this.leavePost(u); this.setMask(u); } }
  attackWall(u: Unit, id: number) { this.leavePost(u); u.queue.length = 0; u.dest = null; u.target = null; u.wallTarget = id; u.ord = Ord.Wall; u.orderRun = true; u.shoot = -1; u.shootWall = -1; u.ordT = this.time; u.auto = false; u.bash = -1; this.setMask(u); }
  halt(u: Unit) { u.ord = Ord.None; u.target = null; u.dest = null; u.queue.length = 0; u.auto = false; u.wallTarget = -1; u.bash = -1; u.shootWall = -1; u.aspd = 0; u.avx = u.avz = 0; if (u.post < 0 && u.steady) { u.ax = u.x; u.az = u.z; this.reslot(u); } }
  place(u: Unit, x: number, z: number, facing: number, width: number) {
    const R: Rect = this.field.deploy[u.side]; x = clamp(x, R.x0, R.x1); z = clamp(z, R.z0, R.z1); this.leavePost(u); u.ord = Ord.None; u.dest = null; this.setMask(u); u.width = this.limit(u, width); u.af = u.gf = facing;
    const q = u.side === 1 && u.foot && (this.setup.siege?.walls ?? 0) >= 2 ? this.nearWall(x, z, 8) : -1; if (q >= 0) { this.setPost(u, q, x, z); this.snap(u); return; }
    this.nav.nearestFree(x, z, u.mask, this.tmp); u.ax = this.tmp.x; u.az = this.tmp.z; this.reslot(u); this.snap(u);
  }
  private snap(u: Unit) {
    const S = this.soldiers, s = Math.sin(u.af), c = Math.cos(u.af); let cx = 0, cz = 0;
    for (let i = u.first; i < u.first + u.count; i++) {
      let x = u.ax + this.ox[i] * c + this.oz[i] * s, z = u.az - this.ox[i] * s + this.oz[i] * c; if (u.post < 0 && this.nav.bits(x, z) & (GROUND | BUILDING | DEEP | WALL | GATE)) { this.nav.nearestFree(x, z, GROUND | BUILDING | DEEP | WALL | GATE, this.tmp); x = this.tmp.x + this.soldiers.seed[i] * 2 - 1; z = this.tmp.z + ((S.seed[i] * 97) % 1) * 2 - 1; }
      S.x[i] = x; S.z[i] = z; S.rot[i] = u.af; this.vx[i] = this.vz[i] = 0; this.ey[i] = this.standY(u, x, z); S.y[i] = this.groundY(x, z) + this.ey[i]; cx += x; cz += z;
    }
    u.x = cx / u.count; u.z = cz / u.count; u.facing = u.af;
  }

  /* ── walls: posts and lookups ── */
  nearWall(x: number, z: number, max: number, gateOnly = false) { let b = -1, bd = max; for (const w of this.field.walls) { if (w.broken || (gateOnly && !w.gate)) continue; const dx = w.bx - w.ax, dz = w.bz - w.az, t = clamp(((x - w.ax) * dx + (z - w.az) * dz) / (dx * dx + dz * dz)), d = Math.hypot(w.ax + dx * t - x, w.az + dz * t - z); if (d < bd) { bd = d; b = w.id; } } return b; }
  /** stand along the wall walk, centred on (x,z) */
  setPost(u: Unit, id: number, x: number, z: number) {
    const W = this.field.walls, w = W[id], dx = w.bx - w.ax, dz = w.bz - w.az, L = Math.hypot(dx, dz), t = clamp(((x - w.ax) * dx + (z - w.az) * dz) / (L * L)); u.post = id; u.postWant = -1; u.mask = GROUND | BUILDING; u.ax = w.ax + dx * t; u.az = w.az + dz * t; u.af = u.gf = Math.atan2(dz / L, -dx / L); u.facing = u.af;
    const S = this.soldiers, list = this.alive(u), n = list.length, s0 = this.ringLen[id] + L * t, sn = Math.sin(u.af), cs = Math.cos(u.af); list.sort((a, b) => ((S.x[a] - u.ax) * dx + (S.z[a] - u.az) * dz) - ((S.x[b] - u.ax) * dx + (S.z[b] - u.az) * dz) || a - b);
    const gap = 1.05, two = n * gap > 46;
    for (let k = 0; k < n; k++) {
      let s = s0 + ((two ? k >> 1 : k) - (two ? n / 2 : n) / 2) * gap; s = ((s % this.ringTot) + this.ringTot) % this.ringTot; let q = 0; while (q < W.length - 1 && this.ringLen[q + 1] <= s) q++; const g = W[q], ux = g.bx - g.ax, uz = g.bz - g.az, l = Math.hypot(ux, uz), v = (s - this.ringLen[q]) / l, off = two ? (k & 1 ? -.55 : .55) : 0;
      const px = g.ax + ux * v + uz / l * off - u.ax, pz = g.az + uz * v - ux / l * off - u.az, i = list[k]; this.ox[i] = px * cs - pz * sn; this.oz[i] = px * sn + pz * cs;
    }
    u.slotsAt = this.time; u.slotsDead = u.count - u.alive;
  }
  leavePost(u: Unit) { if (u.post < 0) return; const w = this.field.walls[u.post], L = Math.hypot(w.bx - w.ax, w.bz - w.az); u.post = -1; u.ax -= (w.bz - w.az) / L * 5; u.az += (w.bx - w.ax) / L * 5; this.setMask(u); this.reslot(u); }
  setMask(u: Unit) {
    const lvl = this.setup.siege?.walls ?? 0; if (u.T.flying) { u.mask = GROUND; return; }
    let m = GROUND | BUILDING | DEEP; if (lvl && !(u.foot && (lvl === 1 || (u.T.climber && u.side === 0)) || (u.T.climber && u.side === 0 && !u.large))) m |= u.side === 0 ? WALL | GATE : WALL; if (u.side === 1 && lvl && u.mask && u.post >= 0) m = GROUND | BUILDING; u.mask = m;
  }
  damageWall(id: number, dmg: number, u: Unit | null) {
    const w = this.field.walls[id]; if (!w || w.broken) return; const was = w.hp; w.hp = Math.max(0, w.hp - dmg); const mx = (w.ax + w.bx) / 2, mz = (w.az + w.bz) / 2;
    if (w.hp <= 0) {
      w.broken = true; this.nav.breakWall(id); this.breaches++; this.emit({ t: 'wall', wall: id, x: mx, z: mz, broken: true }); const def = this.localSide === 1; this.emit({ t: 'announce', text: w.gate ? 'The gate is down! It was a pull, not a push.' : 'The wall is down! That was load-bearing.', tone: this.localSide === null ? 'info' : def ? 'bad' : 'good' }); if (u) this.bark(u, this.rng.pick(['Door is open!', 'We will send someone to fix that.', 'Knock knock.']));
      for (const q of this.units) if (q.side === 1) { this.shock(q, 5); if (q.post >= 0) { let near = false; for (let i = q.first; i < q.first + q.count; i++) if (this.soldiers.hp[i] > 0) { const d = this.segDist(id, this.soldiers.x[i], this.soldiers.z[i]); if (d < 1.4) { near = true; this.knock(i, this.rng.range(-2, 2), this.rng.range(-3, 3), 1, 2); this.hurt(i, 45, u, false, true); } } if (near && q.post === id) { this.leavePost(q); } } }
    } else if (Math.floor(was / w.hpMax * 4) !== Math.floor(w.hp / w.hpMax * 4)) this.emit({ t: 'wall', wall: id, x: mx, z: mz, broken: false });
  }
  segDist(id: number, x: number, z: number) { const w = this.field.walls[id], dx = w.bx - w.ax, dz = w.bz - w.az, t = clamp(((x - w.ax) * dx + (z - w.az) * dz) / (dx * dx + dz * dz)); return Math.hypot(w.ax + dx * t - x, w.az + dz * t - z); }
  private standY(u: Unit, x: number, z: number) { if (!this.ringTot || u.T.flying) return 0; const k = this.nav.cell(x, z); if (k < 0 || !(this.nav.pass[k] & (WALL | GATE))) return 0; const b = this.nav.pass[k]; if (b & u.mask && u.post < 0) return 0; if (b & GATE && u.side === 1 && u.post < 0) return 0; return this.field.walls[this.nav.wallId[k]].height; }
  private groundY(x: number, z: number) { const h = this.field.heightAt(x, z), w = this.field.waterY; return w !== null && h < w - 1.1 ? w - 1.1 : h; }

  /* ───────────── formations ───────────── */
  private alive(u: Unit) { const L = this.scratch; L.length = 0; const hero = this.heroes[u.side]?.soldier ?? -1; for (let i = u.first; i < u.first + u.count; i++) if (this.soldiers.hp[i] > 0 && !this.lost[i] && i !== hero) L.push(i); return L; }
  /** Recompute slots at the current anchor and hand each soldier the closest-ranked one. */
  reslot(u: Unit) {
    if (u.post >= 0) { this.setPost(u, u.post, u.ax, u.az); return; }
    const L = this.alive(u), n = L.length; u.slotsAt = this.time; u.slotsDead = u.count - u.alive; if (!n) return;
    const { sx, sz, rows } = this; sx.length = sz.length = rows.length = 0; const tight = u.has('testudo') ? .8 : 1, F = u.formation, k = F === 'loose' ? 1.9 : F === 'mob' ? 1.15 : 1, sp = u.spacing * k * tight, rs = u.rankSpacing * (F === 'loose' ? 1.5 : F === 'mob' ? 1.1 : 1) * tight;
    if (F === 'wedge') { let left = n, r = 0; while (left > 0) { const c = Math.min(left, r * 2 + 1); rows.push(c); left -= c; r++; } }
    else { const w = Math.min(u.width, u.effW); let files = F === 'column' ? (u.large || u.engine ? 1 : u.cav ? 2 : 4) : F === 'square' ? Math.ceil(Math.sqrt(n)) : Math.max(1, Math.round(w / (u.spacing * (F === 'loose' ? 1.25 : 1)))); files = Math.min(files, n); for (let left = n; left > 0; left -= files) rows.push(Math.min(files, left)); }
    let q = 0; const depth = (rows.length - 1) * rs; for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r]; c++, q++) { let x = (c - (rows[r] - 1) / 2) * sp, z = depth / 2 - r * rs; if (F === 'mob') { x += Math.sin(q * 12.9898) * sp * .6; z += Math.cos(q * 78.233) * rs * .7; } sx.push(x); sz.push(z); }
    const S = this.soldiers, s = Math.sin(u.af), c = Math.cos(u.af), fw = (i: number) => (S.x[i] - u.ax) * s + (S.z[i] - u.az) * c, rt = (i: number) => (S.x[i] - u.ax) * c - (S.z[i] - u.az) * s;
    L.sort((a, b) => fw(b) - fw(a) || a - b); let at = 0; for (let r = 0; r < rows.length; r++) { const part = L.slice(at, at + rows[r]).sort((a, b) => rt(a) - rt(b) || a - b); for (let j = 0; j < part.length; j++) { this.ox[part[j]] = sx[at + j]; this.oz[part[j]] = sz[at + j]; } at += rows[r]; }
    // officer front and centre; the general stands in the middle where it is safer
    const o = u.officer; if (S.hp[o] > 0 && n > 3 && u.foot) { const row = u.isGeneral ? rows.length >> 1 : 0; let k0 = 0; for (let r = 0; r < row; r++) k0 += rows[r]; const m = k0 + (rows[row] >> 1); for (const i of L) if (this.ox[i] === sx[m] && this.oz[i] === sz[m]) { this.ox[i] = this.ox[o]; this.oz[i] = this.oz[o]; break; } this.ox[o] = sx[m]; this.oz[o] = sz[m]; }
  }
  /** turn the formation: big turns re-rank in place instead of wheeling */
  private face(u: Unit, f: number) { if (Math.abs(angDiff(u.af, f)) > 1.3) { u.af = f; this.reslot(u); } else if (u.slotsDead !== u.count - u.alive || this.time - u.slotsAt > 1) this.reslot(u); }

  /* ───────────── main step ───────────── */
  private fixed() {
    const S = this.soldiers; this.tick++;
    if (this.phase === 'deploy') { for (let i = 0; i < S.n; i++) S.animT[i] += DT; return; }
    this.time += DT; if (this.barkCd > 0) this.barkCd -= DT; this.flowBudget = Math.min(3, this.flowBudget + .5);
    this.buildHash(); const U = this.units, t = this.tick;
    for (const u of U) if ((t + u.index) % THINK === 0) this.think(u);
    if (this.phase === 'fight') { if (this.ai[0]) this.brains[0].update(t); if (this.ai[1]) this.brains[1].update(t + 7); }
    for (const u of U) this.anchor(u);
    for (const s of [0, 1] as const) if (this.heroes[s]) this.heroStep(s);
    for (const u of U) if (!u.gone) this.stepUnit(u);
    this.stepMissiles(); if (t % THINK === 0) this.stepZones(); if (t % 10 === 0) this.stepObjectives();
  }
  private buildHash() {
    const { head, nxt } = this, S = this.soldiers; head.fill(-1); for (let i = 0; i < S.n; i++) { if (S.hp[i] <= 0 || this.lost[i]) continue; const cx = ((S.x[i] + HH) / HC) | 0, cz = ((S.z[i] + HH) / HC) | 0; if (cx < 0 || cz < 0 || cx >= HN || cz >= HN) { nxt[i] = -1; continue; } const c = cz * HN + cx; nxt[i] = head[c]; head[c] = i; }
  }
  /** nearest enemy soldier within r that i could plausibly reach */
  private findEnemy(i: number, side: number, r: number, dy = 2.3) {
    const S = this.soldiers, RA = this.radA, SD = this.sideA, x = S.x[i], z = S.z[i], cx = ((x + HH) / HC) | 0, cz = ((z + HH) / HC) | 0, R = Math.ceil(r / HC); let b = -1, bd = r * r;
    for (let ring = 0; ring <= R; ring++) {
      if (b >= 0 && (ring - 1) * HC * ((ring - 1) * HC) > bd) break;
      for (let j = -ring; j <= ring; j++) { const zz = cz + j; if (zz < 0 || zz >= HN) continue; const edge = j === -ring || j === ring; for (let k = -ring; k <= ring; k += edge ? 1 : 2 * ring || 1) { const xx = cx + k; if (xx < 0 || xx >= HN) continue; for (let q = this.head[zz * HN + xx]; q >= 0; q = this.nxt[q]) { if (SD[q] === side) continue; const dx = S.x[q] - x, dz = S.z[q] - z; let d = Math.sqrt(dx * dx + dz * dz) - RA[q]; d = d < 0 ? 0 : d; if (d * d < bd && Math.abs(S.y[q] - S.y[i]) < dy + (RA[q] > 1.2 ? 1 : 0)) { bd = d * d; b = q; } } } }
    }
    return b;
  }

  /* ───────────── unit brain, 4 Hz ───────────── */
  private think(u: Unit) {
    if (u.gone) return; const S = this.soldiers, U = this.units, over = this.phase === 'over';
    let n = 0, cx = 0, cz = 0; for (let i = u.first; i < u.first + u.count; i++) if (S.hp[i] > 0 && !this.lost[i]) { n++; cx += S.x[i]; cz += S.z[i]; }
    if (!n) { if (u.alive <= 0) u.state = 'dead'; u.gone = true; u.ord = Ord.None; u.dest = null; u.target = null; return; }
    u.x = cx / n; u.z = cz / n; let sp = 0; for (let i = u.first; i < u.first + u.count; i += 3) if (S.hp[i] > 0 && !this.lost[i]) sp = Math.max(sp, Math.abs(S.x[i] - u.x) + Math.abs(S.z[i] - u.z)); u.spread = sp * .75 + 1;
    if (S.hp[u.officer] <= 0 && !u.isGeneral) for (let i = u.first; i < u.first + u.count; i++) if (S.hp[i] > 0 && !this.lost[i]) { u.officer = i; break; }
    /* timers, buffs */
    u.meleeT -= TD; u.shotT -= TD; u.chargeT = Math.max(0, u.chargeT - TD); u.chargeCd -= TD; u.kiteT -= TD; u.sinceHit += TD; for (const a of u.abilities) { if (a.cd > 0) a.cd = Math.max(0, a.cd - TD); if (a.active > 0) a.active = Math.max(0, a.active - TD); }
    this.applyBuffs(u);
    const flee = u.state === 'routing' || u.state === 'shattered';
    /* surroundings */
    let near = -1, nd = 1e9, friendRout = 0, inspire = 0, medic = 0, fear = 0, annoy = 0, genNear = false, support = 0, threat = 0;
    for (const q of U) {
      if (q === u || q.gone || q.alive <= 0) continue; const d = Math.hypot(q.x - u.x, q.z - u.z), e = Math.max(0, d - (q.spread + u.spread) * .55);
      if (q.side === u.side) { if (e < 40 && (q.state === 'routing' || q.state === 'shattered')) friendRout += e < 18 ? 1 : .5; if (q.steady) { if (q.T.inspiring && e < 28) inspire++; if (q.T.medic && e < 22) medic++; if (e < 22) support++; if (q.isGeneral && !this.generalDead[u.side] && d < AURA + u.spread * .5) genNear = true; } }
      else if (q.steady) { if (q.T.fearsome && e < 12) fear++; if (q.T.annoying && e < 15) annoy++; if (e < 15) threat++; if (e < nd && !(q.hidden && e > 35)) { nd = e; near = q.index; } }
    }
    const eh = this.heroes[1 - u.side]; if (eh) { const e = Math.max(0, Math.hypot(S.x[eh.soldier] - u.x, S.z[eh.soldier] - u.z) - u.spread * .8); if (e < nd) { nd = e; near = eh.unit; } } // a lone hero counts as the enemy
    if (u.isGeneral && !this.generalDead[u.side]) genNear = true;
    u.near = near; u.nearD = nd; if (!u.steady) { this.thinkRout(u, nd); return; }
    /* healing traits */
    if (medic || u.T.regenerate || u.T.medic || (this.zones.length && this.zoneAt(u.x, u.z, 'bbq', u.side))) { const h = ((medic || u.T.medic ? .9 : 0) + (u.T.regenerate ? .9 : 0) + (this.zoneAt(u.x, u.z, 'bbq', u.side) ? 1.5 : 0)) * TD * (u.large ? 6 : 1); for (let i = u.first; i < u.first + u.count; i++) if (S.hp[i] > 0 && !this.isHero(i)) { const m = this.maxHp(i); if (S.hp[i] < m) S.hp[i] = Math.min(m, S.hp[i] + h); } }
    /* fatigue */
    const moving = u.aspd > .5, fast = u.aspd > u.walk * 1.35, heat = this.setup.weather === 'smoke' || this.setup.biome === 'desert' ? 1.15 : 1;
    let df = u.meleeT > 0 ? .42 : fast ? (u.foot ? .5 : .2) : moving ? .04 : -.7; if (df > 0) df *= heat * (u.T.frenzy ? .85 : 1) * (this.setup.weather === 'snow' && !u.T.snow ? 1.2 : 1); if (u.vehicle || u.engine) df *= .3; u.fatigue = clamp(u.fatigue + df * TD, 0, 100);
    /* hidden */
    u.hidden = !!u.T.stealth && u.meleeT <= 0 && u.shotT <= 0 && u.sinceHit > 4 && !fast;
    /* morale */
    const lossF = 1 - u.alive / u.count, dm = u.T.disciplined ? .6 : u.T.skittish ? 1.35 : 1, stout = u.T.unbreakable || u.T.drunk;
    const decay = Math.exp(-TD / 9); u.recent *= decay; u.recentK *= decay; u.flankAcc *= decay; u.hitAcc *= decay;
    let m = u.m0 - 68 * Math.pow(lossF, 1.15) - Math.min(20, u.recent / u.count * 125) * (u.T.disciplined ? .75 : 1) + Math.min(12, u.recentK / u.count * 70) - u.fatigue * .1 + u.bMorale;
    if (u.hitAcc > 3 && u.formation !== 'square') m -= clamp(u.flankAcc / u.hitAcc) * 32 * dm; if (!stout) m -= Math.min(2, fear) * 6 * dm * (u.T.fearsome ? .4 : 1); m -= Math.min(2, annoy) * 4; m -= Math.min(3, friendRout) * 3.5 * dm; m += Math.min(2, inspire) * 6 + (genNear ? 9 : 0) + Math.min(3, support) * 1.5 - Math.max(0, threat - support - 1) * 4 * dm;
    if (this.generalDead[u.side]) m -= 7; m += clamp((this.balance - .5) * (u.side ? -1 : 1) * 18, -7, 7); if (this.setup.siege && u.side === 1) m += 6; if (u.T.snow && this.setup.weather === 'snow') m += 5;
    u.morale += clamp(m - u.morale, -4 * TD, 2.5 * TD); if (u.morale > 100) u.morale = 100;
    if (u.T.unbreakable) u.morale = Math.max(18, u.morale); if (u.has('brave')) u.morale = Math.max(14, u.morale); if (u.morale < 0) u.morale = 0;
    if (u.morale < 11 && !u.noRout && !over && !u.T.unbreakable) { this.rout(u); return; }
    if (over) { u.state = 'idle'; return; }
    this.decide(u, nd);
    /* keep ranks filled */
    const dead = u.count - u.alive; if (dead !== u.slotsDead && this.time - u.slotsAt > (u.meleeT > 0 ? 3 : 1.5)) this.reslot(u);
    /* report */
    u.facing = u.af; u.running = u.ord === Ord.None ? u.runPref : u.orderRun; u.state = u.meleeT > 0 ? 'fighting' : u.shotT > 0 ? 'shooting' : u.aspd > .2 || (u.lag > 2.5 && u.ord !== Ord.None) ? 'moving' : 'idle';
    const E = u.effects; E.length = 0; for (const b of u.buffs) E.push(b.label); if (u.hidden) E.push('Hidden'); if (genNear) E.push('Inspired by the Boss'); if (medic) E.push('Being Bandaged'); if (u.chargeT > 0) E.push('Charging'); if (u.braced) E.push('Braced'); if (u.fatigue > 70) E.push('Exhausted'); else if (u.fatigue > 45) E.push('Winded'); if (fear && !stout) E.push('Rattled'); if (u.flankAcc > 3 && u.flankAcc / u.hitAcc > .4) E.push('Flanked'); if (u.post >= 0) E.push('On the Wall'); if (u.ranged && u.ammo <= 0) E.push('Out of Ammo');
    u.statusText = u.morale < 22 ? 'Wavering' : u.frozen ? u.buffs.find(b => b.frozen)?.label : u.bash >= 0 ? 'Knocking on the gate' : u.state === 'fighting' ? 'Fighting' : u.state === 'shooting' ? 'Shooting' : u.state === 'moving' ? u.charging ? 'Charging' : u.orderRun ? 'Running' : 'Marching' : undefined;
  }
  private applyBuffs(u: Unit) {
    let a = 1, d = 1, g = 1, s = 1, c = 1, r = 1, mi = 1, tk = 1, mo = 0; u.noRout = u.noShoot = u.frozen = u.spooked = false;
    for (let i = u.buffs.length - 1; i >= 0; i--) { const b = u.buffs[i]; b.t -= TD; if (b.t <= 0) { u.buffs.splice(i, 1); b.after?.(u); } }
    for (const b of u.buffs) { a *= b.atk ?? 1; d *= b.def ?? 1; g *= b.dmg ?? 1; s *= b.speed ?? 1; c *= b.charge ?? 1; r *= b.reload ?? 1; mi *= b.missile ?? 1; tk *= b.taken ?? 1; mo += b.morale ?? 0; if (b.noRout) u.noRout = true; if (b.noShoot) u.noShoot = true; if (b.frozen) u.frozen = true; if (b.spooked) u.spooked = true; }
    if (this.zones.length) { const z = this.zoneAt(u.x, u.z, 'smoke'); if (z) { u.noRout = u.noShoot = true; mi *= .15; s *= .85; } const q = this.zoneAt(u.x, u.z, 'bbq'); if (q) { mi *= .5; r *= .8; if (q.side === u.side) mo += 6; else { a *= .8; } } }
    if (u.formation === 'wedge') { c *= 1.25; d *= .92; } else if (u.formation === 'square') { s *= .6; d *= 1.12; a *= .92; } else if (u.formation === 'loose') { a *= .94; mi *= .9; } else if (u.formation === 'column') { s *= 1.12; d *= .85; } else if (u.formation === 'mob') { a *= 1.05; d *= .9; }
    if (u.T.frenzy && u.meleeT > 0) { a *= 1.06 + (1 - u.alive / u.count) * .25; g *= 1.04; } if (u.isGeneral && !this.generalDead[u.side]) a *= 1.05;
    const f = u.fatigue; const tired = 1 - Math.max(0, f - 20) * .0028; a *= tired; d *= tired; s *= 1 - Math.max(0, f - 30) * .0026; if (!u.T.snow) s *= this.wSpeed; else if (this.setup.weather === 'snow') a *= 1.08;
    if (u.near >= 0 && u.nearD < 12 && this.units[u.near].T.annoying) { a *= .93; }
    u.mAtk = a; u.mDef = d; u.mDmg = g; u.mSpeed = s; u.mCharge = c; u.mReload = r; u.mMissile = mi; u.mTaken = tk; u.bMorale = mo;
  }
  shock(u: Unit, v: number) { if (u.T.unbreakable) v *= .3; else if (u.T.disciplined) v *= .75; else if (u.T.skittish) v *= 1.3; if (u.T.drunk) v *= .6; u.morale = Math.max(u.T.unbreakable ? 18 : 0, u.morale - v); }
  zoneAt(x: number, z: number, kind: Zone['kind'], side?: number) { for (const q of this.zones) if (q.kind === kind && (side === undefined || q.side === side) && (q.x - x) * (q.x - x) + (q.z - z) * (q.z - z) < q.r * q.r) return q; return null; }

  private decide(u: Unit, nd: number) {
    const U = this.units; if (u.possessed) { this.follow(u); return; }
    u.braced = (u.spear || !!u.T.antiCav) && u.aspd < .4 && !u.frozen && !u.cav && u.post < 0;
    if (u.frozen) { u.aspd = 0; return; }
    if (u.spooked) { if (this.route(u, false)) return; }
    /* target upkeep */
    if (u.ord === Ord.Attack) {
      const t = u.target !== null ? U[u.target] : null, stale = !t || t.gone || t.alive <= 0 || t.state === 'shattered' || (t.state === 'routing' && !u.cav && !(u.canShoot && nd > 60));
      if (stale) {
        const next = this.nearestFoe(u, u.auto ? 26 : 45); u.charging = false; if (next && !u.canShoot) { const auto = u.auto; u.ord = Ord.None; this.attack(u, next, true, true); u.auto = auto || true; }
        else if (u.queue.length) { const w = u.queue.shift()!; const rest = u.queue; u.queue = []; this.moveTo(u, w.x, w.z, w.facing, w.width, w.run); u.queue = rest; } else this.halt(u);
      }
    }
    const mover = u.vehicle && u.ranged;
    /* auto engage */
    if (u.ord === Ord.None && !u.guard && u.post < 0 && !u.engine && (!u.canShoot || mover) && nd < (u.cav ? 22 : 14) && u.near >= 0) this.attack(u, U[u.near], true, true);
    if (u.auto && u.ord === Ord.Attack && u.canShoot && !mover) this.halt(u);
    /* skirmishers keep their distance */
    if (u.canShoot && u.skirmish && u.post < 0 && u.kiteT <= 0 && u.meleeT <= 0 && nd < 24 && u.near >= 0 && u.ord !== Ord.Withdraw && U[u.near].meleeRole && U[u.near].meleeT <= 0) {
      const e = U[u.near], d = Math.hypot(u.x - e.x, u.z - e.z) || 1; let dx = (u.x - e.x) / d, dz = (u.z - e.z) / d; const home = u.side ? 1 : -1; dz += home * .5; const x = u.x + dx * 40, z = u.z + dz * 40;
      if (Math.abs(x) < 320 && Math.abs(z) < 320 && this.nav.clearLine(u.x, u.z, x, z, u.mask)) { const ord = u.ord, tg = u.target; this.moveTo(u, x, z, Math.atan2(-dx, -dz), u.width, true); u.kiteT = 7; if (ord === Ord.Attack && tg !== null) u.auto = false; }
    }
    /* shooting */
    u.shoot = -1; if (u.ranged && u.ammo > 0 && !u.noShoot && (u.meleeT <= 0 || u.vehicle) && u.ord !== Ord.Withdraw) {
      if (u.ord === Ord.Wall && (u.engine || u.vehicle)) { u.shootWall = this.wallRange(u, u.wallTarget) ? u.wallTarget : -1; }
      else if (u.ord === Ord.Attack && u.target !== null && this.canHit(u, U[u.target])) u.shoot = u.target;
      else if (u.fireAtWill && (u.ord !== Ord.Move || mover) && !(u.ord === Ord.Attack && !u.auto && !mover)) u.shoot = this.pickShot(u);
    }
    /* acquisition radius */
    const moveOnly = u.ord === Ord.Move || u.ord === Ord.Withdraw; u.chase = !moveOnly; u.acq = moveOnly ? u.reach + .5 : u.ord === Ord.Attack ? (u.canShoot && !mover ? 3 : 9) : u.guard || u.canShoot || u.post >= 0 ? u.reach + 1.5 : 6; if (nd > 26) u.acq = 0;
    /* paths */
    this.route(u, false); this.squeeze(u);
    /* charge */
    if (u.ord === Ord.Attack && u.target !== null && !u.canShoot && !u.engine && u.meleeT <= 0) { const t = U[u.target], d = Math.hypot(t.x - u.x, t.z - u.z) - (t.spread + u.spread) * .5; if (!u.charging && u.chargeCd <= 0 && d < (u.cav || u.large ? 45 : 26) && d > 3) { u.charging = true; u.chargeCd = 18; this.emit({ t: 'charge', unit: u.index, x: u.x, z: u.z }); const B = BARKS[u.def.id]; this.bark(u, B && this.rng.chance(.55) ? this.rng.pick(B) : this.rng.pick(FACTION[u.def.faction].lines.charge)); if (t.T.skittish) this.shock(t, u.cav || u.large ? 12 : 6); if (u.T.fearsome) this.shock(t, 4); } }
  }
  nearestFoe(u: Unit, max: number) { let b: Unit | null = null, bd = max; for (const q of this.units) if (q.side !== u.side && q.steady) { const d = Math.hypot(q.x - u.x, q.z - u.z) - (q.spread + u.spread) * .5; if (d < bd) { bd = d; b = q; } } return b; }
  private wallRange(u: Unit, id: number) { const w = this.field.walls[id]; return !!w && !w.broken && Math.hypot((w.ax + w.bx) / 2 - u.x, (w.az + w.bz) / 2 - u.z) < this.rangeOf(u) * .97; }
  rangeOf(u: Unit) { return u.sRange * (u.def.range! > 60 ? this.wRange : Math.min(1, this.wRange + .15)) * (u.post >= 0 ? 1.12 : 1); }
  /** line of sight + range from unit to unit */
  canHit(u: Unit, t: Unit) {
    if (t.gone || t.alive <= 0) return false; const dx = t.x - u.x, dz = t.z - u.z, d = Math.hypot(dx, dz); if (d > this.rangeOf(u) + 6 || (u.engine && d < 28)) return false; if (t.hidden && d > 55) return false; if (this.zones.length && this.zoneAt(t.x, t.z, 'smoke')) return false;
    const arc = MISSILE_ARC[u.def.missile!], y0 = this.field.heightAt(u.x, u.z) + 1.7 + (u.post >= 0 ? this.field.walls[u.post].height : u.large ? 1.2 : 0), y1 = this.field.heightAt(t.x, t.z) + 1.2 + (t.post >= 0 ? this.field.walls[t.post].height : 0);
    for (let k = 1; k < 8; k++) { const f = k / 8, x = u.x + dx * f, z = u.z + dz * f, y = y0 + (y1 - y0) * f + arc * d * 4 * f * (1 - f); if (this.field.heightAt(x, z) > y + .4) return false; if (arc < .1) { const b = this.nav.bits(x, z); if (b & BUILDING && this.field.heightAt(x, z) + 6 > y) return false; } }
    if (arc < .1 && this.ringTot && t.post < 0 && u.post < 0 && !this.nav.clearLine(u.x, u.z, t.x, t.z, WALL | GATE)) return false; return true;
  }
  private pickShot(u: Unit) { const U = this.units, cur = u.shotT > 0 && u.target === null ? u.shoot : -1; let b = -1, bs = -1e9; for (const t of U) { if (t.side === u.side || t.gone || t.alive <= 0) continue; const d = Math.hypot(t.x - u.x, t.z - u.z); if (d > this.rangeOf(u) + 6) continue; let s = -d / 40 + Math.min(1, t.alive / 40); if (!t.steady) s -= 3; if (t.meleeT > 0) s -= 1.2; if (t.def.armor > 30) s -= u.T.armorPiercing ? -.5 : .8; if (t.T.shielded) s -= .6; if (t.large) s += u.T.antiLarge || u.T.armorPiercing ? 1 : -.3; if (t.ranged && t.foot) s += .4; if (t.index === cur) s += .6; if (t.post >= 0) s -= .5; if (s > bs && this.canHit(u, t)) { bs = s; b = t.index; } } return b; }

  /** Work out where the anchor should steer. Returns true while under way. */
  private route(u: Unit, fresh: boolean): boolean {
    let gx = u.ax, gz = u.az, go = false; const U = this.units;
    if (u.ord === Ord.Move || u.ord === Ord.Withdraw || u.ord === Ord.Follow) { gx = u.gx; gz = u.gz; go = true; }
    else if (u.ord === Ord.Attack && u.target !== null) {
      const t = U[u.target]; gx = t.x; gz = t.z; go = true; const d = Math.hypot(gx - u.ax, gz - u.az);
      if (u.canShoot && u.post >= 0) go = false; else if (u.canShoot && !u.vehicle) { if (this.canHit(u, t) && d < this.rangeOf(u) * .93) go = false; else if (u.engine && d < 28) go = false; }
      else if (u.meleeT <= 0 && t.aspd > 1) { const lead = Math.min(1.6, d / Math.max(3, u.run)); gx += t.avx * lead; gz += t.avz * lead; }
    } else if (u.ord === Ord.Wall && u.wallTarget >= 0) {
      const w = this.field.walls[u.wallTarget]; if (w.broken) { this.halt(u); return false; } const L = Math.hypot(w.bx - w.ax, w.bz - w.az); gx = (w.ax + w.bx) / 2 + (w.bz - w.az) / L * 5; gz = (w.az + w.bz) / 2 - (w.bx - w.ax) / L * 5; go = true;
      if (u.canShoot && (u.engine || u.vehicle)) { if (this.wallRange(u, u.wallTarget)) go = false; } else if (!w.gate && !(u.large || u.T.wallbreaker) && w.height > 2) { const g = this.nearWall(gx, gz, 1e9, true); if (g >= 0) { u.wallTarget = g; } else { this.halt(u); return false; } }
      if (go && Math.hypot(gx - u.ax, gz - u.az) < 16 && !u.canShoot) { u.bash = u.wallTarget; }
    }
    if (!go) { u.wx = u.ax; u.wz = u.az; u.direct = true; u.aspd = 0; u.bash = u.ord === Ord.Attack ? -1 : u.bash; if (u.ord === Ord.Attack && u.target !== null) this.aim(u, U[u.target].x, U[u.target].z); return false; }
    if (u.ord !== Ord.Wall) u.bash = -1; const nav = this.nav;
    if (u.T.flying || nav.clearLine(u.ax, u.az, gx, gz, u.mask)) { u.wx = gx; u.wz = gz; u.direct = true; return true; }
    /* flow field */
    const moved = Math.hypot(gx - u.flowX, gz - u.flowZ), dist = Math.hypot(gx - u.ax, gz - u.az), old = u.flowVer !== nav.version || moved > Math.max(7, dist * .2); let mask = u.mask; if (this.wantsUp(u) && nav.isInside(u.ax, u.az)) mask &= ~(WALL | GATE);
    if (!u.flow || ((old || u.needFlow) && (fresh || this.time - u.flowT > 1.2) && this.flowBudget >= 1)) {
      this.flowBudget -= 1; u.flow ??= new Uint16Array(NAV_N * NAV_N); const gs = u.engine ? 0 : u.large ? 14 : 34, ws = u.large || (u.T.wallbreaker && !u.engine) ? 70 : (this.setup.siege?.walls === 1 && !u.engine) ? 24 : 0; nav.nearestFree(gx, gz, mask & (GROUND | BUILDING | DEEP), this.tmp); nav.flow(u.flow, this.tmp.x, this.tmp.z, mask, gs, ws, u.ax, u.az); u.flowVer = nav.version; u.flowX = gx; u.flowZ = gz; u.flowT = this.time; u.needFlow = false;
    }
    u.direct = false; let c = nav.ncell(u.ax, u.az), px = u.ax, pz = u.az, block = -1; if (u.flow[c] === 65535) { nav.nearestFree(u.ax, u.az, mask, this.tmp); c = nav.ncell(this.tmp.x, this.tmp.z); px = this.tmp.x; pz = this.tmp.z; if (u.flow[c] === 65535) { u.wx = u.flowVer === nav.version && u.flowT > this.time - 3 ? u.ax : gx; u.wz = u.wx === u.ax ? u.az : gz; if (this.time - u.flowT > 3) u.needFlow = true; return true; } }
    for (let k = 0; k < 5; k++) { const n = nav.next(u.flow, c, mask); if (n === c) break; if (nav.np[n] & mask & (WALL | GATE)) { block = nav.nwall[n]; break; } c = n; const x = nav.cx(c), z = nav.cz(c); if (k > 1 && !nav.clearLine(u.ax, u.az, x, z, mask)) break; px = x; pz = z; }
    u.wx = px; u.wz = pz; if (block >= 0 && !this.field.walls[block].broken) { u.bash = block; if (Math.hypot(px - u.ax, pz - u.az) < 5) { u.wx = u.ax; u.wz = u.az; } } return true;
  }
  /** attackers inside town may take the stairs up to a garrisoned wall */
  private wantsUp(u: Unit) { return this.ringTot > 0 && u.side === 0 && u.foot && u.ord === Ord.Attack && u.target !== null && this.units[u.target].post >= 0; }
  private aim(u: Unit, x: number, z: number) { if (u.post >= 0) return; const f = Math.atan2(x - u.ax, z - u.az), d = Math.abs(angDiff(u.af, f)); if (d > .5) { u.gf = f; u.hasFacing = true; if (d > 1.3) this.face(u, f); } }
  /** narrow the formation when the way ahead is tight */
  private squeeze(u: Unit) {
    if (u.T.flying || u.large && u.alive < 2 || u.post >= 0) return; let w = u.width; if (u.aspd > .3 || !u.direct) { const f = Math.atan2(u.wx - u.ax, u.wz - u.az), c = Math.cos(f), s = Math.sin(f); for (const a of [2, 9]) { const px = u.ax + s * a, pz = u.az + c * a; let l = 0, r = 0; for (; l < u.width / 2; l += 2) if (this.nav.bits(px + c * l, pz - s * l) & (GROUND | BUILDING | DEEP | WALL | GATE) & (u.mask | WALL)) break; for (; r < u.width / 2; r += 2) if (this.nav.bits(px - c * r, pz + s * r) & (GROUND | BUILDING | DEEP | WALL | GATE) & (u.mask | WALL)) break; w = Math.min(w, Math.max(6, 2 * Math.min(l, r) || 6, (l + r) * .8)); } } else if (this.ringTot || this.field.river) { const c = Math.cos(u.af), s = Math.sin(u.af); let l = 0, r = 0; for (; l < u.width / 2; l += 2) if (this.nav.bits(u.ax + c * l, u.az - s * l) & (GROUND | BUILDING | DEEP | WALL)) break; for (; r < u.width / 2; r += 2) if (this.nav.bits(u.ax - c * r, u.az + s * r) & (GROUND | BUILDING | DEEP | WALL)) break; w = Math.min(w, Math.max(8, (l + r))); }
    if (Math.abs(w - u.effW) > u.width * .22 + 1 && this.time - u.slotsAt > 1.2) { u.effW = w; this.reslot(u); }
  }

  /* ── hero's unit tags along ── */
  private follow(u: Unit) {
    const h = this.heroes[u.side], S = this.soldiers; if (!h) return; const x = S.x[h.soldier], z = S.z[h.soldier], yaw = this.inputs[u.side].yaw, d = Math.hypot(x - u.ax, z - u.az); u.ord = d > 7 ? Ord.Follow : Ord.None; u.gx = x - Math.sin(yaw) * 5; u.gz = z - Math.cos(yaw) * 5; u.gf = yaw; u.orderRun = d > 14 || Math.hypot(this.inputs[u.side].mx, this.inputs[u.side].mz) > .1;
    u.shoot = u.canShoot && u.fireAtWill && !u.noShoot && u.meleeT <= 0 ? this.pickShot(u) : -1; u.braced = u.spear && u.aspd < .4; u.chase = true; u.acq = u.nearD > 26 ? 0 : 9; if (this.ringTot) this.leavePost(u); this.route(u, false); if (u.ord === Ord.None && Math.abs(angDiff(u.af, yaw)) > .9 && this.time - u.slotsAt > 1.5) this.face(u, yaw); this.squeeze(u);
    if (u.nearD < 16 && u.near >= 0 && u.chargeCd <= 0 && u.aspd > 1) { u.charging = true; u.chargeCd = 18; this.emit({ t: 'charge', unit: u.index, x: u.x, z: u.z }); }
  }

  /* ───────────── routs ───────────── */
  rout(u: Unit) {
    if (!u.steady) return; if (u.possessed) this.possess(u.side, null); u.routs++; const shat = u.routs >= 3 || u.alive / u.count < .2 || this.routedAll[u.side] > 0; u.state = shat ? 'shattered' : 'routing'; u.routT = 0; this.leavePost(u); u.ord = Ord.None; u.queue.length = 0; u.dest = null; u.target = null; u.shoot = -1; u.shootWall = -1; u.bash = -1; u.charging = false; u.chargeT = 0; u.acq = 0; u.mask = GROUND | BUILDING; u.aspd = 0;
    this.emit({ t: shat ? 'shatter' : 'rout', unit: u.index }); this.bark(u, this.rng.pick(FACTION[u.def.faction].lines.rout)); u.statusText = shat ? 'Gone home' : 'Routing'; for (const q of this.units) if (q.side === u.side && q !== u && q.steady && Math.hypot(q.x - u.x, q.z - u.z) < 45 + q.spread * .4) this.shock(q, q.T.disciplined ? 1.5 : 3);
    if (u.near >= 0) { const e = this.units[u.near]; if (e.nearD < 20) e.morale = Math.min(100, e.morale + 6); }
  }
  private thinkRout(u: Unit, nd: number) {
    u.routT += TD; u.effects.length = 0; u.effects.push(u.state === 'shattered' ? 'Shattered' : 'Routing'); u.fatigue = Math.min(100, u.fatigue + .2 * TD); u.running = true; u.ax = u.x; u.az = u.z; if (this.phase === 'over') { u.state = 'shattered'; return; }
    if (u.state === 'routing') { let r = nd > 45 ? 2.6 : nd > 25 ? .6 : -.6; if (this.generalUnit[u.side]?.steady && !this.generalDead[u.side] && Math.hypot(this.generalUnit[u.side]!.x - u.x, this.generalUnit[u.side]!.z - u.z) < AURA + 15) r += 1.5; u.morale = clamp(u.morale + r * TD, 0, 60); if (u.alive / u.count < .15) { u.state = 'shattered'; this.emit({ t: 'shatter', unit: u.index }); } else if (u.routT > 7 && u.morale > 24 && nd > 22 || u.noRout && u.routT > 3) this.rallyUnit(u); }
  }
  rallyUnit(u: Unit) { if (u.state !== 'routing') return; u.state = 'idle'; u.morale = Math.max(u.morale, 30); u.ax = u.x; u.az = u.z; u.af = u.side ? Math.PI : 0; u.add({ id: 'brave', label: 'Rallied', t: 10, morale: 6 }); this.setMask(u); this.nav.nearestFree(u.ax, u.az, u.mask, this.tmp); u.ax = this.tmp.x; u.az = this.tmp.z; this.reslot(u); this.emit({ t: 'rally', unit: u.index }); this.bark(u, this.rng.pick(['Okay. Okay. We are back.', 'We were just getting the car.', 'Nobody saw that.', 'Regrouping! Hydrating!'])); }
  spook(u: Unit, x: number, z: number, t: number) { if (!u.steady || u.possessed) return; const d = Math.hypot(u.x - x, u.z - z) || 1; this.moveTo(u, u.x + (u.x - x) / d * 45, u.z + (u.z - z) / d * 45, undefined, u.width, true); u.ord = Ord.Withdraw; u.auto = true; u.add({ id: 'spooked', label: 'Spooked', t, spooked: true, speed: 1.15 }); }

  /* ───────────── anchor movement ───────────── */
  private anchor(u: Unit) {
    if (u.gone || !u.steady || u.frozen || this.phase === 'over') { u.avx = u.avz = 0; u.aspd = 0; return; }
    const under = u.ord === Ord.Move || u.ord === Ord.Attack || u.ord === Ord.Wall || u.ord === Ord.Withdraw || u.ord === Ord.Follow, dx = u.wx - u.ax, dz = u.wz - u.az, d = Math.hypot(dx, dz), arriving = u.ord === Ord.Move || u.ord === Ord.Withdraw;
    const turnRate = (u.vehicle || u.engine ? .9 : 2.2) / (1 + (u.formation === 'column' ? 4 : Math.min(u.width, u.effW)) * .035);
    if (!under || d < .25) {
      u.avx = u.avz = 0; u.aspd = 0;
      if (under && arriving && Math.hypot(u.gx - u.ax, u.gz - u.az) < 1.2) {
        const f = u.gf; if (u.postWant >= 0 && !this.field.walls[u.postWant].broken) { this.halt(u); const w = this.field.walls[u.postWant], q = this.nearWall(u.gx, u.gz, 12); this.setPost(u, q >= 0 ? q : w.id, u.gx, u.gz); return; }
        if (u.effW < u.width) { u.effW = u.width; } this.face(u, f); u.hasFacing = true; if (u.queue.length) { const w = u.queue.shift()!, rest = u.queue; u.queue = []; this.moveTo(u, w.x, w.z, w.facing, w.width, w.run); u.queue = rest; } else { u.ord = Ord.None; u.dest = null; u.orderRun = false; if (u.spooked) u.auto = false; }
      }
      if (u.hasFacing) { const a = angDiff(u.af, u.gf), k = turnRate * DT; if (Math.abs(a) <= k) { u.af = u.gf; u.hasFacing = false; } else u.af += Math.sign(a) * k; } return;
    }
    const eng = u.meleeT > 0 && !arriving; if (eng && u.ord === Ord.Attack && d < 9 && !u.vehicle) { u.avx = u.avz = 0; u.aspd = 0; return; } const near = u.ord === Ord.Attack && u.target !== null ? Math.hypot(this.units[u.target].x - u.ax, this.units[u.target].z - u.az) - (this.units[u.target].spread + u.spread) * .5 : 1e9;
    const run = u.ord === Ord.Withdraw || u.spooked || u.orderRun && (u.fatigue < 60 || near < 40 || u.ord !== Ord.Attack) || (u.ord === Ord.Attack && !u.canShoot && near < (u.cav || u.large ? 70 : 30));
    let v = (run ? u.run : u.walk) * u.mSpeed; const lagK = clamp(1.35 - u.lag / (u.large ? 14 : 8), .12, 1); v *= lagK; if (eng) { v *= u.vehicle ? .5 : .16; if (near < -u.spread * .3 && u.ord === Ord.Attack) v = 0; } if (u.bash >= 0 && this.segDist(u.bash, u.ax, u.az) < 6) v = 0;
    const b = this.nav.bits(u.ax, u.az); if (b & SLOW && !u.T.climber && !u.T.flying) v *= .72; if (arriving && u.direct && d < 4) v = Math.min(v, Math.max(.8, d * 1.4));
    const f = Math.atan2(dx, dz), hold = u.direct && Math.hypot(u.gx - u.ax, u.gz - u.az) < 14 && arriving && u.formation !== 'column', want = hold ? u.gf : f, a = angDiff(u.af, want);
    if (Math.abs(a) > 1.5 && this.time - u.slotsAt > .8 && !eng) { u.af = want; this.reslot(u); } else { const k = turnRate * DT; u.af += clamp(a, -k, k); if (!hold && Math.abs(a) > .7) v *= .45; }
    const st = Math.min(d, v * DT); u.avx = dx / d * st / DT; u.avz = dz / d * st / DT; u.ax += dx / d * st; u.az += dz / d * st; u.aspd = v;
  }

  /* ───────────── soldiers ───────────── */
  private setAnim(i: number, a: Anim) { const S = this.soldiers; if (S.anim[i] !== a) { S.anim[i] = a; S.animT[i] = 0; } }
  private stepUnit(u: Unit) {
    const S = this.soldiers, U = this.units, { x: X, z: Z, y: Y, rot: R, hp: HP, anim: AN, animT: AT } = S, { ox, oz, vx, vz, tgt, cool, wind, ey, vy, kx, kz, down, radA: RA, sepX, sepZ } = this, hot = u.meleeT > 0, sn = Math.sin(u.af), cs = Math.cos(u.af), hero = this.heroes[u.side]?.soldier ?? -1, tick = this.tick, over = this.phase === 'over', flee = u.state === 'routing' || u.state === 'shattered';
    const vr = u.run * u.mSpeed, vw = u.walk * u.mSpeed, T = u.T, pass = this.nav.pass, rad = u.rad, fear = u.nearD < 40, moving = u.aspd > .3, tU = u.target !== null ? U[u.target] : null, enemyF = u.near >= 0 ? Math.atan2(U[u.near].x - u.x, U[u.near].z - u.z) : u.af; let lag = 0, lagN = 0;
    const doShoot = (u.shoot >= 0 || u.shootWall >= 0) && !u.frozen && !u.noShoot && !over && (!moving || u.vehicle) && u.ammo > 0, sU = u.shoot >= 0 ? U[u.shoot] : null, wantUp = this.wantsUp(u);
    for (let i = u.first, end = u.first + u.count; i < end; i++) {
      AT[i] += DT;
      if (HP[i] <= 0) { // ragdoll-lite
        if (AN[i] === Anim.Die) { if (kx[i] || kz[i] || ey[i] > 0) this.ballistic(i, .94); if (AT[i] > 1.2) { AN[i] = Anim.Dead; AT[i] = 0; ey[i] = 0; Y[i] = this.field.heightAt(X[i], Z[i]); S.speed[i] = 0; } } continue;
      }
      if (this.lost[i]) continue; cool[i] -= DT; if (this.ram[i] > 0) this.ram[i] -= DT; if (this.slow[i] > 0) this.slow[i] -= DT; if (this.hitT[i] > 0) this.hitT[i] -= DT;
      if (this.burn[i] > 0) { this.burn[i] -= DT; if ((tick + i) % 10 === 0) { this.hurt(i, 1.6, null, false, true); if (HP[i] <= 0) continue; } }
      if (i === hero) continue;
      if (down[i] > 0) { down[i] -= DT; this.ballistic(i, .9); this.setAnim(i, Anim.Hit); S.speed[i] = 0; vx[i] = vz[i] = 0; continue; }
      let x = X[i], z = Z[i], px = 0, pz = 0;
      /* neighbours */
      const hx = ((x + HH) / HC) | 0, hz = ((z + HH) / HC) | 0, big = rad > 1, spd = S.speed[i], rr = big ? Math.ceil((rad + 1) / HC) : 1, ramming = (u.cav || u.large) && spd > 4.2 && !flee && !over;
      if (!big && !ramming && ((tick + i) & 1 || (spd < .05 && !hot && (tick + i) & 6))) { px = sepX[i]; pz = sepZ[i]; if (spd < .05 && !hot) px = pz = 0; } // neighbours every other tick, resting ranks every eighth
      else { for (let jz = hz - rr; jz <= hz + rr; jz++) { if (jz < 0 || jz >= HN) continue; for (let jx = hx - rr; jx <= hx + rr; jx++) { if (jx < 0 || jx >= HN) continue; for (let j = this.head[jz * HN + jx]; j >= 0; j = this.nxt[j]) {
        if (j === i || HP[j] <= 0) continue; const dx = x - X[j], dz = z - Z[j], r = rad + RA[j], d2 = dx * dx + dz * dz; if (d2 >= r * r) continue; const q = U[S.unit[j]]; const dy = Y[j] - Y[i]; if (dy > 2.2 || dy < -2.2) continue;
        if (ramming && q.side !== u.side && this.ram[j] <= 0 && down[j] <= 0) { this.impact(i, u, j, q); if (HP[i] <= 0 || HP[j] <= 0) continue; }
        const d = Math.sqrt(d2) || .01, push = r - d; if (big && q.rad < 1) { if (j !== hero) { const k = push * .6 / d; X[j] -= dx * k; Z[j] -= dz * k; } continue; }
        const w = q.mass / (u.mass + q.mass) * (q.side === u.side && moving ? .55 : .8) * push / d; px += dx * w; pz += dz * w;
      } } }
      if (HP[i] <= 0) continue; const pl = Math.sqrt(px * px + pz * pz); if (pl > .22) { px *= .22 / pl; pz *= .22 / pl; } if (!big && !ramming) { px *= .62; pz *= .62; } sepX[i] = px; sepZ[i] = pz; }
      /* intent */
      let dvx = 0, dvz = 0, face = u.af, max = vw * 1.15, t = tgt[i], act: Anim = Anim.Idle; const up = wantUp && this.nav.isInside(x, z), mask = up ? GROUND | BUILDING : u.mask;
      if (over && !flee) { if (u.side === this.winner) act = Anim.Cheer; t = -1; wind[i] = 0; }
      else if (flee) {
        const home = u.side ? 1 : -1; let fx = (S.seed[i] - .5) * .5, fz = home; if (u.near >= 0 && u.nearD < 40) { const e = U[u.near], ex = x - e.x, ez = z - e.z, d = Math.hypot(ex, ez) || 1; fx += ex / d * .9; fz += ez / d * .5; } const l = Math.hypot(fx, fz) || 1; max = vr * 1.02; dvx = fx / l * max; dvz = fz / l * max; act = Anim.Flee; face = Math.atan2(dvx, dvz);
        if (Math.abs(z) > 341 || Math.abs(x) > 341) { this.lost[i] = 1; S.show[i] = 0; u.escaped++; continue; }
      } else {
        /* target */
        if (t >= 0 && (HP[t] <= 0 || this.lost[t] || U[S.unit[t]].side === u.side)) t = -1;
        if (u.acq > 0 && !u.frozen && (tick + i) % 6 === 0) { const f = this.findEnemy(i, u.side, u.acq + (t >= 0 ? .5 : 0), T.flying ? 6 : 2.3); if (f >= 0 && this.ringTot && !up && this.nav.pass[this.nav.cell((x + X[f]) / 2, (z + Z[f]) / 2)] & (WALL | GATE) & mask) t = -1; else t = f; } else if (u.acq <= 0) t = -1; if (t >= 0 && !u.possessed && Math.abs(u.ax + ox[i] * cs + oz[i] * sn - x) + Math.abs(u.az - ox[i] * sn + oz[i] * cs - z) > (u.foot ? 32 : 50)) t = -1;
        if (u.frozen) { t = -1; wind[i] = 0; }
        const sx = u.ax + ox[i] * cs + oz[i] * sn, sz = u.az - ox[i] * sn + oz[i] * cs, ex = sx - x, ez = sz - z, sd = Math.hypot(ex, ez);
        if (t >= 0) {
          const tx = X[t] - x, tz = Z[t] - z, d = Math.hypot(tx, tz) || .01, tu = U[S.unit[t]], reach = u.reach + tu.rad + (this.heroes[tu.side]?.soldier === t ? .7 : 0); face = Math.atan2(tx, tz);
          if (wind[i] > 0) { wind[i] -= DT; if (wind[i] <= 0) { if (u.large && !u.vehicle) this.sweep(i, u, face); else if (d < reach + .9 && Math.abs(Y[t] - Y[i]) < 3) this.strike(i, u, t, tu); } }
          if (u.vehicle && !u.possessed) { // keep rolling through the crowd, swing wide, come back
            const fwx = Math.sin(R[i]), fwz = Math.cos(R[i]), ahead = (fwx * tx + fwz * tz) / d; max = vr; if (d < 9 && ahead < .2) { dvx = fwx * max; dvz = fwz * max; } else { dvx = tx / d * max; dvz = tz / d * max; } face = R[i]; if (cool[i] <= 0 && d < reach) this.swing(i, u);
          } else if (d <= reach) { if (cool[i] <= 0 && wind[i] <= 0) this.swing(i, u); act = AN[i] === Anim.Attack && AT[i] < .75 ? Anim.Attack : u.braced ? Anim.Brace : Anim.Idle; if (d < reach * .6 && !u.large) { dvx = -tx / d * .3; dvz = -tz / d * .3; } }
          else if (u.chase) { max = vr * (u.cav || u.large ? 1 : .85); dvx = tx / d * max; dvz = tz / d * max; } else t = -1;
        }
        if (t < 0) {
          wind[i] = 0; const bash = u.bash >= 0 ? this.field.walls[u.bash] : null;
          if (bash && !bash.broken && this.segDist(u.bash, x, z) < 24) {
            const k = .06 + S.seed[i] * .88, L = Math.hypot(bash.bx - bash.ax, bash.bz - bash.az), nx = (bash.bz - bash.az) / L, nz = -(bash.bx - bash.ax) / L, mx = bash.ax + (bash.bx - bash.ax) * k, mz = bash.az + (bash.bz - bash.az) * k, sgn = (x - mx) * nx + (z - mz) * nz >= 0 ? 1 : -1, wx = mx + nx * sgn * (2 + rad) - x, wz = mz + nz * sgn * (2 + rad) - z, d = Math.hypot(wx, wz) || .01; face = Math.atan2(-nx * sgn, -nz * sgn);
            if (this.segDist(u.bash, x, z) < 2.6 + rad * 1.4) { if (cool[i] <= 0) { this.swing(i, u); wind[i] = 0; this.damageWall(u.bash, u.sDmg * u.mDmg * (u.large ? .42 : T.wallbreaker ? .4 : u.cav ? .07 : .085) * (bash.gate ? 1 : .55), u); this.emit({ t: 'hit', x: x + Math.sin(face) * 1.2, y: Y[i] + 1.2, z: z + Math.cos(face) * 1.2, heavy: u.large, block: true }); } act = AN[i] === Anim.Attack && AT[i] < .75 ? Anim.Attack : Anim.Idle; } else { max = vw * 1.3; dvx = wx / d * max; dvz = wz / d * max; }
          } else if (!u.frozen) {
            lag += sd; lagN++;
            if ((tick + i) % 16 === 0) this.stuckCheck(i, u, sx, sz, sd, mask);
            if (this.stray[i] && u.flow) { const c = this.nav.ncell(x, z), n = this.nav.next(u.flow, c, mask); if (n !== c && u.flow[c] !== 65535) { const wx = this.nav.cx(n) - x, wz = this.nav.cz(n) - z, d = Math.hypot(wx, wz) || 1; max = vr; dvx = wx / d * max; dvz = wz / d * max; } else { dvx = ex / (sd || 1) * vr; dvz = ez / (sd || 1) * vr; } face = Math.atan2(dvx, dvz); }
            else if (sd > .12 || moving) { max = (sd > 2.5 || u.aspd > vw * 1.2 ? vr * 1.08 : Math.max(vw * 1.2, u.aspd * 1.2)); dvx = u.avx + ex * 1.7; dvz = u.avz + ez * 1.7; const l = Math.hypot(dvx, dvz); if (l > max) { dvx *= max / l; dvz *= max / l; } if (l > .7 && (sd > 1.2 || moving)) face = Math.atan2(dvx, dvz); }
            if (!moving && sd < 1.5) { act = u.braced && fear ? Anim.Brace : Anim.Idle; if (doShoot) { face = sU ? Math.atan2(sU.x - x, sU.z - z) : Math.atan2((this.field.walls[u.shootWall].ax + this.field.walls[u.shootWall].bx) / 2 - x, (this.field.walls[u.shootWall].az + this.field.walls[u.shootWall].bz) / 2 - z); } else if (u.nearD < 12) face = enemyF; }
          }
        }
        if (doShoot && (t < 0 || u.vehicle) && (this.load[i] -= DT * u.mReload) <= 0 && (u.vehicle || sd < 3 || u.post >= 0)) { if (sU ? this.fire(i, u, sU) : this.fireWall(i, u, u.shootWall)) { this.load[i] = u.sReload * this.rng.range(.88, 1.14); this.setAnim(i, Anim.Shoot); AT[i] = 0; } else this.load[i] = .5; }
        if (AN[i] === Anim.Shoot && AT[i] < .7 && t < 0) act = Anim.Shoot; if (T.drunk && !u.vehicle) { dvx += Math.sin(this.time * 1.7 + S.seed[i] * 40) * .5; dvz += Math.cos(this.time * 1.3 + S.seed[i] * 60) * .5; }
      }
      tgt[i] = t;
      /* locomotion */
      const cell = this.nav.cell(x, z), bits = cell < 0 ? GROUND : pass[cell]; let k = this.slow[i] > 0 ? .62 : 1; if (bits & SLOW && !T.climber && !T.flying) k *= .7; if (bits & DEEP) k *= .5; const wantY = bits & (WALL | GATE) ? this.standY(u, x, z) || (up ? this.field.walls[this.nav.wallId[cell]].height : 0) : 0, climbing = wantY > ey[i] + .4; if (climbing) k *= u.side === 1 || up ? .5 : wantY < 2 ? .4 : .14; if (k !== 1) { dvx *= k; dvz *= k; }
      let dl = Math.hypot(dvx, dvz);
      if (dl > .3 && !(bits & mask & (GROUND | BUILDING))) { const p = 1.6 + rad * .8, qx = dvx / dl, qz = dvz / dl; if (this.nav.bits(x + qx * p, z + qz * p) & mask) { const sg = (S.seed[i] * 7 | 0) & 1 ? 1 : -1; for (let q = 1; q <= 4; q++) { const a = (q > 2 ? 1.45 : .8) * (q & 1 ? sg : -sg), c = Math.cos(a), s = Math.sin(a), nx = qx * c + qz * s, nz = -qx * s + qz * c; if (!(this.nav.bits(x + nx * p, z + nz * p) & mask)) { dvx = nx * dl; dvz = nz * dl; break; } } } }
      if (u.vehicle || u.engine) { const a = dl > .2 ? angDiff(R[i], Math.atan2(dvx, dvz)) : angDiff(R[i], face), tr = (u.engine ? .9 : 2.1) * DT; R[i] += clamp(a, -tr, tr); const f = dl > .2 ? Math.max(.12, Math.cos(a)) * dl : 0; dvx = Math.sin(R[i]) * f; dvz = Math.cos(R[i]) * f; }
      else { const a = angDiff(R[i], face), tr = (u.cav ? 5 : 9) * DT; R[i] += clamp(a, -tr, tr); }
      const acc = (u.vehicle || u.engine ? 5 : u.cav ? 8 : 14) * DT, ax = dvx - vx[i], az = dvz - vz[i], al = Math.hypot(ax, az), ak = al > acc ? acc / al : 1; vx[i] += ax * ak; vz[i] += az * ak;
      if (bits & BUILDING && !T.flying) for (const q of this.field.structures) { const ex = x - q.x, ez = z - q.z, ox1 = q.w / 2 + 1.2 - Math.abs(ex), oz1 = q.d / 2 + 1.2 - Math.abs(ez); if (ox1 > 0 && oz1 > 0) { if (ox1 < oz1) px += (ex < 0 ? -1 : 1) * .12; else pz += (ez < 0 ? -1 : 1) * .12; break; } } // step out of the drywall
      let nx = x + vx[i] * DT + px, nz = z + vz[i] * DT + pz; const nb = this.nav.bits(nx, nz) & mask;
      if (nb && !(bits & mask)) { if (!(this.nav.bits(nx, z) & mask)) { nz = z; vz[i] *= .3; } else if (!(this.nav.bits(x, nz) & mask)) { nx = x; vx[i] *= .3; } else { nx = x; nz = z; vx[i] *= .2; vz[i] *= .2; } }
      nx = clamp(nx, -347, 347); nz = clamp(nz, -347, 347); X[i] = nx; Z[i] = nz; const sp = Math.hypot(vx[i], vz[i]); S.speed[i] = sp;
      /* height */
      if (wantY > ey[i]) ey[i] = Math.min(wantY, ey[i] + (u.side === 1 || up ? 4 : 1.25) * DT); else if (wantY < ey[i]) { ey[i] = Math.max(wantY, ey[i] - 7 * DT); } const fly = T.flying && (moving || flee) ? 1.6 : 0; if (fly || T.flying) { ey[i] += (fly - ey[i]) * .1; } if (sp > .02 || ey[i] > 0 || (tick + i) % 32 === 0) Y[i] = this.groundY(nx, nz) + ey[i];
      /* pose */
      if (climbing && u.side === 0 && wantY > 2 && !up) act = Anim.Climb; else if (act === Anim.Idle || (act !== Anim.Attack && act !== Anim.Shoot && act !== Anim.Cheer && sp > 1)) { if (AN[i] === Anim.Attack && AT[i] < .6) act = Anim.Attack; else if (sp > .45) act = flee ? Anim.Flee : sp > u.walk * 1.45 ? Anim.Run : Anim.Walk; else if (this.hitT[i] > 0) act = Anim.Hit; }
      this.setAnim(i, act);
    }
    u.lag = lagN ? lag / lagN : 0;
  }
  private get stray() { return this._stray ??= new Uint8Array(this.soldiers.n); } private _stray?: Uint8Array;
  private stuckCheck(i: number, u: Unit, sx: number, sz: number, sd: number, mask: number) { const S = this.soldiers; if (sd < 7) { this.stray[i] = 0; return; } const b = !this.nav.clearLine(S.x[i], S.z[i], sx, sz, mask); this.stray[i] = b ? 1 : 0; if (b && (!u.flow || u.flowVer !== this.nav.version || Math.hypot(u.flowX - u.ax, u.flowZ - u.az) > 40 && u.ord === Ord.None) && this.flowBudget >= 1 && this.time - u.flowT > 2) { this.flowBudget--; u.flow ??= new Uint16Array(NAV_N * NAV_N); this.nav.flow(u.flow, u.ax, u.az, u.mask, u.engine ? 0 : 34, 0, S.x[i], S.z[i]); u.flowVer = this.nav.version; u.flowX = u.ax; u.flowZ = u.az; u.flowT = this.time; } }
  private ballistic(i: number, drag: number) {
    const S = this.soldiers; const x = S.x[i] + this.kx[i] * DT, z = S.z[i] + this.kz[i] * DT; if (this.nav.bits(x, z) & (GROUND | BUILDING | WALL)) { this.kx[i] = this.kz[i] = 0; } else { S.x[i] = clamp(x, -346, 346); S.z[i] = clamp(z, -346, 346); }
    if (this.ey[i] > 0 || this.vy[i] > 0) { this.vy[i] -= 11 * DT; this.ey[i] += this.vy[i] * DT; if (this.ey[i] <= 0) { this.ey[i] = 0; this.vy[i] = 0; } } else { this.kx[i] *= drag; this.kz[i] *= drag; if (Math.abs(this.kx[i]) + Math.abs(this.kz[i]) < .1) this.kx[i] = this.kz[i] = 0; } S.y[i] = this.groundY(S.x[i], S.z[i]) + this.ey[i];
  }
  /** throw a soldier; t = seconds on the floor */
  knock(i: number, vx: number, vz: number, up: number, t: number) { if (this.isHero(i)) return; this.kx[i] = vx; this.kz[i] = vz; this.vy[i] = up; if (this.ey[i] <= 0) this.ey[i] = .01; this.down[i] = Math.max(this.down[i], t); if (t > .4 || this.rng.chance(.6)) this.wind[i] = 0; this.tgt[i] = -1; }

  /* ───────────── combat ───────────── */
  private swing(i: number, u: Unit) { const S = this.soldiers; S.anim[i] = Anim.Attack; S.animT[i] = 0; this.wind[i] = u.large ? .45 : .32; this.cool[i] = (u.large ? 1.7 : u.cav ? 1.75 : u.rad < .36 ? 1.15 : 1.9) * this.rng.range(.85, 1.2) / Math.sqrt(u.mAtk); u.meleeT = 1.6; }
  /** one melee swing: roll to hit, roll damage */
  private strike(i: number, u: Unit, j: number, q: Unit) {
    const S = this.soldiers; q.meleeT = Math.max(q.meleeT, 1.2); if (this.isHero(j)) { if (this.hrt[q.side]!.hurtT > .12 && this.rng.chance(.5)) this.hitHero(q.side, u.sDmg * .5 * u.mDmg, S.x[i], S.z[i], u); return; }
    if (u.charging) { u.charging = false; u.chargeT = 8; this.surprise(i, q); } const ang = Math.abs(angDiff(S.rot[j], Math.atan2(S.x[i] - S.x[j], S.z[i] - S.z[j]))), uang = Math.abs(angDiff(q.af, Math.atan2(S.x[i] - S.x[j], S.z[i] - S.z[j]))), square = q.formation === 'square'; const dir = square ? 1 : ang > 2.1 ? .4 : ang > 1.1 ? .68 : 1;
    q.hitAcc++; if (uang > 1.25 && !square) q.flankAcc += uang > 2.2 ? 1.3 : .8; u.hidden = false;
    const chg = u.chargeT > 0 ? u.sCharge * u.mCharge * u.chargeT / 8 * (q.braced && (u.cav || u.large) ? .15 : q.braced ? .6 : 1) : 0, h = clamp((S.y[i] - S.y[j]) * .06, -.15, .15), rout = !q.steady;
    let A = u.sAtk * u.mAtk + chg * .45, D = q.sDef * q.mDef * dir * (this.down[j] > 0 ? .3 : 1); if (u.T.antiCav && q.cav) A += 14; if (q.T.antiCav && u.cav && dir === 1) D += 10; if (u.T.antiLarge && q.large) A += 12;
    const p = rout ? .8 : clamp(.33 + (A - D) * .008 + h, .07, .88); if (!this.rng.chance(p)) { if (this.rng.chance(.1)) this.emit({ t: 'hit', x: (S.x[i] + S.x[j]) / 2, y: S.y[j] + 1.2, z: (S.z[i] + S.z[j]) / 2, heavy: false, block: true }); return; }
    this.meleeHit(i, u, j, q, this.rng.range(.8, 1.2) * (dir < 1 ? 1.3 : 1) * (1 + h) * (rout ? 1.4 : 1), chg);
  }
  /** a charge that lands on the side or rear of a formation */
  private surprise(i: number, q: Unit) { if (q.formation === 'square') return; const S = this.soldiers, a = Math.abs(angDiff(q.af, Math.atan2(S.x[i] - q.x, S.z[i] - q.z))); if (a > 1.1) this.shock(q, a > 2.1 ? 14 : 8); }
  private meleeHit(i: number, u: Unit, j: number, q: Unit, mult: number, chg: number) {
    let d = (u.sDmg * u.mDmg + chg * .5) * mult * K_MELEE; if (q.cav && u.T.antiCav) d *= 2; if (q.large && u.T.antiLarge) d *= 2; else if (q.cav && u.T.antiLarge) d *= 1.35; if (u.spear && q.large) d *= 1.25; d *= this.armor(u, q);
    if (u.T.slowing) this.slow[j] = 3; if (u.T.fire) this.burn[j] = 4; if (u.T.loot && this.rng.chance(.1)) u.morale = Math.min(100, u.morale + .3); const S = this.soldiers;
    if (this.hurt(j, d, u, u.large, false) && (u.large || chg > 25)) { const a = Math.atan2(S.x[j] - S.x[i], S.z[j] - S.z[i]), k = u.large ? 6 : 3; this.kx[j] = Math.sin(a) * k; this.kz[j] = Math.cos(a) * k; this.vy[j] = k * .55; this.ey[j] = Math.max(this.ey[j], .05); }
  }
  private armor(u: Unit | null, q: Unit) { const a = q.sArmor * (u?.T.armorPiercing ? .35 : 1); return 100 / (100 + a * 1.6); }
  /** big creatures swat everything in front */
  private sweep(i: number, u: Unit, f: number) {
    const S = this.soldiers, x = S.x[i], z = S.z[i], hx = ((x + HH) / HC) | 0, hz = ((z + HH) / HC) | 0; let n = 0;
    for (let jz = Math.max(0, hz - 3); jz <= Math.min(HN - 1, hz + 3) && n < 5; jz++) for (let jx = Math.max(0, hx - 3); jx <= Math.min(HN - 1, hx + 3) && n < 5; jx++) for (let j = this.head[jz * HN + jx]; j >= 0 && n < 5; j = this.nxt[j]) {
      const q = this.units[S.unit[j]]; if (q.side === u.side || S.hp[j] <= 0) continue; const dx = S.x[j] - x, dz = S.z[j] - z, d = Math.hypot(dx, dz); if (d > u.reach + q.rad + .8 || Math.abs(S.y[j] - S.y[i]) > 3.5 || Math.abs(angDiff(f, Math.atan2(dx, dz))) > 1.15) continue; n++;
      this.strike(i, u, j, q); if (S.hp[j] > 0 && q.mass < 3 && this.rng.chance(.45)) this.knock(j, dx / (d + .1) * 5, dz / (d + .1) * 5, 2.6, 1.2);
    }
  }
  /** something heavy at speed meets something in the way */
  private impact(i: number, u: Unit, j: number, q: Unit) {
    const S = this.soldiers, sp = S.speed[i], f = R2(this.vx[i], this.vz[i]), a = Math.atan2(S.x[j] - S.x[i], S.z[j] - S.z[i]); if (Math.abs(angDiff(f, a)) > 1.4) return; this.ram[j] = .9; u.meleeT = 1.6; q.meleeT = Math.max(q.meleeT, 1.2); if (u.charging) { u.charging = false; u.chargeT = 8; this.surprise(i, q); }
    if (this.isHero(j)) { this.hitHero(q.side, 18 + u.sCharge * .4, S.x[i], S.z[i], u); return; }
    const k = clamp(sp / u.run, .3, 1.3), front = Math.abs(angDiff(S.rot[j], Math.atan2(S.x[i] - S.x[j], S.z[i] - S.z[j]))) < 1.15; q.hitAcc += .5; if (!front && q.formation !== 'square') q.flankAcc += .7;
    if (q.braced && front && q.mass < 3) { // stuck on the pointy end
      this.hurt(i, q.sDmg * q.mDmg * (q.T.antiCav ? 2.4 : 1.4) * (u.large ? 1.6 : 1) * k * this.armor(q, u), q, true, false); const s = u.large ? .72 : .12; this.vx[i] *= s; this.vz[i] *= s; if (u.large && this.rng.chance(.4)) this.knock(j, Math.sin(a) * 4, Math.cos(a) * 4, 2, 1); return;
    }
    const base = (u.sCharge * u.mCharge * .8 + (u.large ? u.sDmg * .3 : u.sDmg * .2)) * (u.large ? .42 : 1.1) * k * u.mDmg * (q.formation === 'square' ? .6 : 1) * this.armor(u, q) * (u.T.antiLarge && q.large ? 1.6 : 1); const big = q.mass >= 3;
    const kill = this.hurt(j, base * this.rng.range(.7, 1.2), u, u.large, false), sd = Math.sin(f + (this.rng.next() - .5) * 1.6), cd = Math.cos(f + (this.rng.next() - .5) * 1.6), v = sp * (u.large ? .75 : .45); if (kill || (!big && this.rng.chance(u.large ? .9 : .6))) { if (kill) { this.kx[j] = sd * v; this.kz[j] = cd * v; this.vy[j] = u.large ? 5.6 : 3.2; this.ey[j] = Math.max(.05, this.ey[j]); } else this.knock(j, sd * v, cd * v, u.large ? 3.2 : 2, u.large ? 1.5 : 1.1); }
    const drag = big ? .55 : u.large ? .955 : .86; this.vx[i] *= drag; this.vz[i] *= drag; if (u.T.fearsome || u.large) this.shock(q, .25);
  }
  /** Apply damage. Returns true if it killed. */
  hurt(j: number, d: number, src: Unit | null, heavy: boolean, quiet: boolean): boolean {
    const S = this.soldiers; if (S.hp[j] <= 0 || this.lost[j] || !(d > 0)) return false; const q = this.units[S.unit[j]];
    if (this.isHero(j)) { if (src || quiet) this.hitHero(q.side, d * .5, S.x[j], S.z[j] - 1, src); return false; }
    S.hp[j] -= d * q.mTaken; q.sinceHit = 0; if (!quiet) { this.hitT[j] = .25; if (heavy || this.rng.chance(.4)) this.emit({ t: 'hit', x: S.x[j], y: S.y[j] + 1.1, z: S.z[j], heavy, block: false }); }
    if (S.hp[j] > 0) return false; this.kill(j, src, heavy); return true;
  }
  private kill(j: number, src: Unit | null, heavy: boolean) {
    const S = this.soldiers, q = this.units[S.unit[j]]; if (S.anim[j] === Anim.Die || S.anim[j] === Anim.Dead) return; S.hp[j] = 0; S.anim[j] = Anim.Die; S.animT[j] = 0; S.speed[j] = 0; this.kx[j] = this.vx[j] * .4; this.kz[j] = this.vz[j] * .4; this.wind[j] = 0; q.alive--; q.recent++; if (src && src.side !== q.side) { src.kills++; src.recentK += q.count > 12 ? 1 : 80 / q.count * .6; if (src.T.loot && this.rng.chance(.08)) { src.fatigue = Math.max(0, src.fatigue - 2); if (src.ranged) { src.ammoF += .3; } } }
    this.emit({ t: 'death', soldier: j, x: S.x[j], y: S.y[j], z: S.z[j], heavy });
    if (this.boss[j]) { this.boss[j] = 0; this.generalDead[q.side] = true; q.isGeneral = false; const ch = this.setup.sides[q.side].general; this.emit({ t: 'announce', text: `${ch?.name ?? 'The general'} is down! ${q.side === this.localSide ? 'Nobody panic. Too late.' : 'Their succession plan was a sticky note.'}`, tone: this.localSide === null ? 'info' : q.side === this.localSide ? 'bad' : 'good' }); for (const u of this.units) if (u.side === q.side) this.shock(u, u === q ? 18 : 10); else u.morale = Math.min(100, u.morale + 5); }
    if (q.alive <= 0) { q.state = 'dead'; if (q.possessed) this.possess(q.side, null); }
  }

  /* ───────────── missiles ───────────── */
  private addMissile(u: Unit, i: number, x: number, y: number, z: number, dmg: number, splash: number, wall: number, hero = false) {
    if (this.mn >= MAXM) return; const S = this.soldiers, k = u.def.missile!, y0 = S.y[i] + (u.large ? 2.4 : u.engine ? 2.2 : u.cav ? 2 : 1.45), d = Math.hypot(x - S.x[i], z - S.z[i]), dur = Math.max(.06, d / MISSILE_SPEED[k]), m = this.mn++; this.mt[m] = dur; this.mx[m] = x; this.my[m] = y; this.mz[m] = z; this.md[m] = dmg; this.ms[m] = splash; this.mu[m] = u.index; this.mk[m] = MI[k]; this.mw[m] = wall; this.mh[m] = hero ? 1 : 0;
    this.emit({ t: 'missile', kind: k, x0: S.x[i] + Math.sin(S.rot[i]) * .6, y0, z0: S.z[i] + Math.cos(S.rot[i]) * .6, x1: x, y1: y, z1: z, dur, arc: MISSILE_ARC[k] * d * (hero ? .4 : 1), splash, side: u.side });
  }
  private fire(i: number, u: Unit, t: Unit): boolean {
    const S = this.soldiers; let j = -1; for (let k = 0; k < 6; k++) { const q = t.first + Math.floor(this.rng.next() * t.count); if (S.hp[q] > 0 && !this.lost[q]) { j = q; break; } } if (j < 0) return false; let x = S.x[j], z = S.z[j]; const d = Math.hypot(x - S.x[i], z - S.z[i]); if (d > this.rangeOf(u) * 1.12 + 6) return false;
    const k = u.def.missile!, dur = d / MISSILE_SPEED[k]; x += this.vx[j] * dur * .85; z += this.vz[j] * dur * .85; const sg = (.3 + d * (u.engine ? .02 : .0125)) * this.wSpread * (u.T.drunk ? 1.6 : 1) * (this.zones.length && (this.zoneAt(t.x, t.z, 'bbq') || this.zoneAt(u.x, u.z, 'bbq')) ? 2.2 : 1) * (u.aspd > 2 ? 1.6 : 1); x += this.rng.gauss() * sg; z += this.rng.gauss() * sg;
    const y = S.y[j] > this.field.heightAt(S.x[j], S.z[j]) + 1 ? S.y[j] + .8 : this.field.heightAt(x, z) + .8, wet = FIRE_MISSILE.has(k) && this.setup.weather === 'rain' ? .6 : 1, h = 1 + clamp((S.y[i] - y) * .015, -.12, .2); this.addMissile(u, i, x, y, z, u.sMissile * u.mDmg * K_MISSILE * wet * h * (u.engine ? t.large || t.engine ? 1.3 : 1.05 : u.def.splash ? u.def.splash >= 3 ? .38 : .5 : 1), u.def.splash ?? 0, -1); this.spend(u); return true;
  }
  private fireWall(i: number, u: Unit, id: number): boolean { const w = this.field.walls[id]; if (!w || w.broken) return false; const t = this.rng.range(.2, .8), x = w.ax + (w.bx - w.ax) * t, z = w.az + (w.bz - w.az) * t; this.addMissile(u, i, x, this.field.heightAt(x, z) + w.height * this.rng.range(.3, .9), z, u.sMissile * u.mDmg * K_WALL * (u.T.wallbreaker ? 1 : .12), u.def.splash ?? 0, id); this.spend(u); return true; }
  private spend(u: Unit) { u.ammoF -= 1 / Math.max(1, u.alive); u.ammo = Math.max(0, Math.ceil(u.ammoF - 1e-6)); u.shotT = Math.max(u.shotT, u.sReload * .7); u.hidden = false; if (u.ammo <= 0) this.bark(u, this.rng.pick(['We are out! Throwing feelings now!', 'Empty! Somebody Venmo us some ammo!', 'That was the last one, folks!'])); }
  private stepMissiles() {
    const S = this.soldiers, U = this.units;
    for (let m = this.mn - 1; m >= 0; m--) {
      if ((this.mt[m] -= DT) > 0) continue; const x = this.mx[m], y = this.my[m], z = this.mz[m], u = U[this.mu[m]], splash = this.ms[m], dmg = this.md[m], w = this.mw[m], kind = MISSILES[this.mk[m]], hero = this.mh[m] === 1, r = splash > 0 ? splash : hero ? 1.5 : .85;
      let best = -1, bd = 1e9; const hx = ((x + HH) / HC) | 0, hz = ((z + HH) / HC) | 0, R = Math.ceil((r + 1.6) / HC); let hits = 0;
      for (let jz = Math.max(0, hz - R); jz <= Math.min(HN - 1, hz + R); jz++) for (let jx = Math.max(0, hx - R); jx <= Math.min(HN - 1, hx + R); jx++) for (let j = this.head[jz * HN + jx], nj = -1; j >= 0; j = nj) {
        nj = this.nxt[j]; if (S.hp[j] <= 0) continue; const q = U[S.unit[j]], d = Math.max(0, Math.hypot(S.x[j] - x, S.z[j] - z) - q.rad); if (d > r || Math.abs(S.y[j] + .8 - y) > 3 + splash * .4) continue; const friend = q.side === u.side; if (friend && (hero || this.isHero(j))) continue;
        if (splash > 0) { if (friend && this.rng.chance(.6)) continue; hits++; this.missileHit(j, q, u, dmg * (1 - .6 * d / r) * (friend ? .35 : 1) / (1 + (hits - 1) * .45), x, z, splash, kind, hero); } else { const e = d + (friend ? .5 : 0); if (e < bd) { bd = e; best = j; } }
      }
      if (best >= 0) { const q = U[S.unit[best]]; this.missileHit(best, q, u, dmg * (q.side === u.side ? .35 : 1), x, z, 0, kind, hero); }
      if (w >= 0) this.damageWall(w, dmg, u); else if (splash >= 5 && this.ringTot) { const n = this.nearWall(x, z, 3); if (n >= 0 && u.side === 0) this.damageWall(n, dmg * (u.T.wallbreaker ? .6 : .1), u); }
      this.emit({ t: 'impact', kind, x, y, z, splash }); const l = --this.mn; if (m !== l) { this.mt[m] = this.mt[l]; this.mx[m] = this.mx[l]; this.my[m] = this.my[l]; this.mz[m] = this.mz[l]; this.md[m] = this.md[l]; this.ms[m] = this.ms[l]; this.mu[m] = this.mu[l]; this.mk[m] = this.mk[l]; this.mw[m] = this.mw[l]; this.mh[m] = this.mh[l]; }
    }
  }
  private missileHit(j: number, q: Unit, u: Unit, dmg: number, x: number, z: number, splash: number, kind: Missile, hero: boolean) {
    const S = this.soldiers, front = Math.abs(angDiff(S.rot[j], Math.atan2(u.x - S.x[j], u.z - S.z[j]))) < 1.2; let d = dmg * this.armor(u, q) * q.mMissile; if (q.T.shielded && front) d *= .45; if (q.post >= 0) d *= .45; if (q.large && u.T.antiLarge) d *= 1.8; if (q.T.flying) d *= .8; q.hitAcc += .15;
    if (u.T.slowing || kind === 'air') this.slow[j] = 3; if (u.T.fire || FIRE_MISSILE.has(kind)) this.burn[j] = Math.max(this.burn[j], splash > 0 ? 1.8 : 4); if (u.T.fearsome && q.side !== u.side) this.shock(q, .08); const heavy = splash >= 4 || hero, dead = this.hurt(j, d, u, heavy, !hero && splash <= 0 && this.rng.chance(.6));
    const push = kind === 'air' ? 1.8 : splash >= 4 ? 5.5 : hero ? 5 : 0; if (push && (dead || (q.mass < 3 && (kind === 'air' ? this.rng.chance(.12) : true)))) { const from = splash ? Math.atan2(S.x[j] - x, S.z[j] - z) : Math.atan2(S.x[j] - u.x, S.z[j] - u.z); if (dead) { this.kx[j] = Math.sin(from) * push; this.kz[j] = Math.cos(from) * push; this.vy[j] = push * .7; this.ey[j] = Math.max(.05, this.ey[j]); } else this.knock(j, Math.sin(from) * push * .6, Math.cos(from) * push * .6, push * .4, 1.1); }
    if (dead && hero) this.heroKill(u.side, 1);
  }
  private stepZones() {
    for (let k = this.zones.length - 1; k >= 0; k--) { const q = this.zones[k]; q.t -= TD; if (q.t <= 0) { this.zones.splice(k, 1); continue; } if (q.kind !== 'fire' || q.t > ABILITY_INFO.molotovs.active) continue; const S = this.soldiers, src = this.units[q.unit]; for (const u of this.units) { if (u.gone || Math.hypot(u.x - q.x, u.z - q.z) > q.r + u.spread + 4) continue; let n = 0; for (let i = u.first; i < u.first + u.count; i++) if (S.hp[i] > 0 && (S.x[i] - q.x) ** 2 + (S.z[i] - q.z) ** 2 < q.r * q.r) { n++; this.hurt(i, (u.side === q.side ? .7 : 1.9) * (u.large ? 4 : 1), u.side === q.side ? null : src, false, true); this.burn[i] = 1.5; } if (n > 3) this.shock(u, .5); } }
  }

  /* ───────────── hero ───────────── */
  /** officers remember how hurt and tired they were when you left */ private heroMemo = new Map<number, { hp: number; st: number; t: number }>();
  possess(side: 0 | 1, unit: number | null): boolean {
    const cur = this.heroes[side], S = this.soldiers; if (cur) { const u = this.units[cur.unit]; if (unit === cur.unit) return true; u.possessed = false; if (S.hp[cur.soldier] > 0) { this.heroMemo.set(cur.soldier, { hp: cur.hp / cur.hpMax, st: cur.stamina, t: this.time }); S.hp[cur.soldier] = Math.max(this.maxHp(cur.soldier) * .05, Math.min(this.maxHp(cur.soldier), cur.hp / cur.hpMax * this.maxHp(cur.soldier))); this.tgt[cur.soldier] = -1; this.ey[cur.soldier] = Math.max(0, S.y[cur.soldier] - this.field.heightAt(S.x[cur.soldier], S.z[cur.soldier])); } this.heroes[side] = null; this.hrt[side] = null; if (u.steady) this.halt(u); }
    if (unit === null) return true; const u = this.units[unit]; if (!u || u.side !== side || !u.steady || this.phase === 'over' || u.engine) return false;
    let i = u.officer; if (S.hp[i] <= 0 || this.lost[i]) { i = -1; for (let k = u.first; k < u.first + u.count; k++) if (S.hp[k] > 0 && !this.lost[k]) { i = k; break; } if (i < 0) return false; u.officer = i; }
    const hpMax = Math.round(u.hpMax * (u.large ? 1.8 : u.cav ? 5 : 6) * (this.boss[i] ? 1.25 : 1)); const memo = this.heroMemo.get(i), rest = memo ? this.time - memo.t : 0, frac = memo ? Math.min(1, memo.hp + rest * .01) : Math.max(.6, S.hp[i] / this.maxHp(i)); this.heroes[side] = { soldier: i, unit, hp: Math.max(1, Math.round(hpMax * frac)), hpMax, stamina: memo ? Math.min(100, memo.st + rest * 10) : 100, combo: 0, kills: 0, specialCd: u.abilities[0]?.cd ?? 0 }; this.hrt[side] = { act: 'none', t: 0, hit: false, combo: 0, comboT: 0, dx: 0, dz: 0, shootCd: 0, pAtk: false, pHeavy: false, pDodge: false, pSpecial: false, queued: false, hurtT: 9, followT: 0 };
    u.possessed = true; u.queue.length = 0; u.dest = null; u.target = null; this.leavePost(u); this.setMask(u); this.down[i] = 0; this.tgt[i] = -1; const I = this.inputs[side]; Object.assign(I, newInput()); I.yaw = S.rot[i]; return true;
  }
  private heroStep(side: 0 | 1) {
    const h = this.heroes[side]!, r = this.hrt[side]!, I = this.inputs[side], S = this.soldiers, i = h.soldier, u = this.units[h.unit]; if (S.hp[i] <= 0) { this.possess(side, null); return; }
    S.hp[i] = this.maxHp(i); r.t += DT; r.comboT -= DT; r.shootCd -= DT; r.hurtT += DT; h.specialCd = u.abilities[0]?.cd ?? 0; if (r.hurtT > 5) h.hp = Math.min(h.hpMax, h.hp + h.hpMax * .02 * DT);
    const over = this.phase === 'over', ml = Math.hypot(I.mx, I.mz), mx = ml > .05 ? I.mx / Math.max(1, ml) : 0, mz = ml > .05 ? I.mz / Math.max(1, ml) : 0, atk = I.attack && !r.pAtk, hvy = I.heavy && !r.pHeavy, dod = I.dodge && !r.pDodge, spc = I.special && !r.pSpecial; r.pAtk = I.attack; r.pHeavy = I.heavy; r.pDodge = I.dodge; r.pSpecial = I.special;
    const mounted = u.cav, veh = u.large, blocking = I.block && r.act === 'none' && h.stamina > 0 && !veh; let busy = r.act !== 'none', spd = 0, dx = mx, dz = mz, face = I.yaw, anim: Anim = Anim.Idle;
    if (atk && busy && r.act === 'light') r.queued = true;
    if (dod && r.act !== 'dodge' && h.stamina >= 20 && !over) { r.act = 'dodge'; r.t = 0; h.stamina -= 22; const f = ml > .05 ? Math.atan2(mx, mz) : I.yaw + Math.PI; r.dx = Math.sin(f); r.dz = Math.cos(f); busy = true; }
    else if (!busy && !over) {
      if (hvy && h.stamina >= 15) { r.act = 'heavy'; r.t = 0; r.hit = false; h.stamina -= 28; busy = true; S.anim[i] = Anim.Attack; S.animT[i] = 0; }
      else if ((atk || r.queued || (I.attack && !blocking)) && !I.block) { r.act = 'light'; r.t = 0; r.hit = false; r.queued = false; r.combo = r.comboT > 0 ? (r.combo + 1) % 3 : 0; h.combo = r.combo + 1; h.stamina = Math.max(0, h.stamina - 4); busy = true; S.anim[i] = Anim.Attack; S.animT[i] = 0; }
      else if (I.shoot && r.shootCd <= 0 && u.ranged) { r.shootCd = clamp(u.sReload * .17, .35, 1.6); S.rot[i] = Math.atan2(I.aimX - S.x[i], I.aimZ - S.z[i]); this.addMissile(u, i, I.aimX, I.aimY, I.aimZ, Math.max(75, u.sMissile * 2.6) * u.mDmg, Math.max(u.def.splash ?? 0, 0), -1, true); S.anim[i] = Anim.Shoot; S.animT[i] = 0; }
    }
    if (spc && !over) { const a = u.abilities.find(q => q.cd <= 0); if (a) cast(this, u, a.id, S.x[i] + Math.sin(I.yaw) * 18, S.z[i] + Math.cos(I.yaw) * 18) || cast(this, u, a.id); }
    const base = veh ? Math.max(6, u.run * .7) : mounted ? Math.max(5.5, u.run * .7) : 5.5, sprint = veh || mounted ? u.run * 1.25 : 8, running = I.run && h.stamina > 2 && ml > .05;
    if (r.act === 'dodge') { spd = mounted || veh ? 14 : 10 * (1 - r.t); dx = r.dx; dz = r.dz; anim = Anim.Run; if (r.t > .45) r.act = 'none'; }
    else if (r.act === 'light') { const d = [.4, .4, .56][r.combo], at = [.14, .14, .22][r.combo]; spd = r.t < at ? 4.5 : 1.8; if (ml < .05) { dx = Math.sin(I.yaw); dz = Math.cos(I.yaw); spd = r.t < at ? 2.6 : 0; } anim = Anim.Attack; if (!r.hit && r.t >= at) { r.hit = true; this.heroSwing(side, I.yaw, 2.7 + (mounted ? .9 : veh ? 2 : 0) + (u.spear ? .6 : 0), [1.15, 1.15, 1.7][r.combo], [3, 3, 6][r.combo], [1, 1.1, 1.7][r.combo], [2.6, 3, 7.5][r.combo], r.combo === 2); } if (r.t > d) { r.act = 'none'; r.comboT = .5; } }
    else if (r.act === 'heavy') { spd = r.t < .4 ? 1.5 : 0; if (r.t < .4) { dx = Math.sin(I.yaw); dz = Math.cos(I.yaw); } anim = Anim.Attack; if (!r.hit && r.t >= .4) { r.hit = true; this.heroSwing(side, I.yaw, 3.6 + (mounted ? .9 : veh ? 2 : 0), 1.9, 14, 2.6, 11, true); } if (r.t > .8) r.act = 'none'; }
    else { spd = ml > .05 ? (running ? sprint : base) * Math.max(.35, Math.min(1, ml)) : 0; if (blocking) { spd *= .45; anim = Anim.Brace; } else if (spd > .3) anim = running || spd > 4 ? Anim.Run : Anim.Walk; if (S.anim[i] === Anim.Shoot && S.animT[i] < .45) anim = Anim.Shoot; if (spd > .3 && !blocking && anim !== Anim.Shoot) face = Math.atan2(dx, dz); if (over && this.winner === side) anim = Anim.Cheer; }
    if (running && r.act === 'none' && !veh) h.stamina -= (mounted ? 5 : 9) * DT; else if (r.act === 'none') h.stamina += (blocking ? 7 : 24) * DT; h.stamina = clamp(h.stamina, 0, 100);
    spd *= u.T.snow ? 1 : this.wSpeed; const b0 = this.nav.bits(S.x[i], S.z[i]); if (b0 & SLOW) spd *= .8; const acc = (veh || mounted ? 14 : 40) * DT, ax = dx * spd - this.vx[i], az = dz * spd - this.vz[i], al = Math.hypot(ax, az), k = al > acc ? acc / al : 1; this.vx[i] += ax * k; this.vz[i] += az * k;
    const mask = u.mask; let nx = S.x[i] + this.vx[i] * DT, nz = S.z[i] + this.vz[i] * DT; // bodies are soft; walls are not
    const hx = ((nx + HH) / HC) | 0, hz = ((nz + HH) / HC) | 0, sp = Math.hypot(this.vx[i], this.vz[i]); for (let jz = Math.max(0, hz - 1); jz <= Math.min(HN - 1, hz + 1); jz++) for (let jx = Math.max(0, hx - 1); jx <= Math.min(HN - 1, hx + 1); jx++) for (let j = this.head[jz * HN + jx]; j >= 0; j = this.nxt[j]) { if (j === i || S.hp[j] <= 0) continue; const q = this.units[S.unit[j]], ex = nx - S.x[j], ez = nz - S.z[j], rr = u.rad + q.rad, d = Math.hypot(ex, ez) || .01; if (d >= rr) continue; if ((veh || mounted) && q.side !== side && sp > 4.5 && this.ram[j] <= 0 && this.down[j] <= 0) { S.speed[i] = sp; const was = S.hp[j]; this.impact(i, u, j, q); if (was > 0 && S.hp[j] <= 0) this.heroKill(side, 1); } const p = (rr - d) / d, w = r.act === 'dodge' ? .1 : clamp(q.mass / (q.mass + u.mass * 2.5), .1, .9); nx += ex * p * w; nz += ez * p * w; if (q.mass < 8) { S.x[j] -= ex * p * (1 - w) * .7; S.z[j] -= ez * p * (1 - w) * .7; } }
    if (this.nav.bits(nx, nz) & mask && !(b0 & mask)) { if (!(this.nav.bits(nx, S.z[i]) & mask)) nz = S.z[i]; else if (!(this.nav.bits(S.x[i], nz) & mask)) nx = S.x[i]; else { nx = S.x[i]; nz = S.z[i]; this.vx[i] = this.vz[i] = 0; } }
    S.x[i] = clamp(nx, -345, 345); S.z[i] = clamp(nz, -345, 345); S.speed[i] = sp; const wy = this.standY(u, nx, nz); this.ey[i] += clamp(wy - this.ey[i], -8 * DT, 3 * DT); S.y[i] = this.groundY(S.x[i], S.z[i]) + this.ey[i] + (r.act === 'dodge' && !mounted && !veh ? Math.sin(Math.min(1, r.t / .45) * Math.PI) * .35 : 0);
    const turn = (veh ? 4 : mounted ? 7 : 16) * DT, da = angDiff(S.rot[i], face); S.rot[i] += clamp(da, -turn, turn); this.setAnim(i, anim);
  }
  private heroSwing(side: 0 | 1, yaw: number, reach: number, half: number, max: number, mult: number, push: number, heavy: boolean) {
    const h = this.heroes[side]!, S = this.soldiers, i = h.soldier, u = this.units[h.unit], x = S.x[i], z = S.z[i], hx = ((x + HH) / HC) | 0, hz = ((z + HH) / HC) | 0; let n = 0, kills = 0; u.meleeT = 1.6; u.hidden = false;
    const L = this.scratch; L.length = 0; for (let jz = Math.max(0, hz - 4); jz <= Math.min(HN - 1, hz + 4); jz++) for (let jx = Math.max(0, hx - 4); jx <= Math.min(HN - 1, hx + 4); jx++) for (let j = this.head[jz * HN + jx]; j >= 0; j = this.nxt[j]) { const q = this.units[S.unit[j]]; if (q.side === side || S.hp[j] <= 0 || Math.abs(S.y[j] - S.y[i]) > 3) continue; const dx = S.x[j] - x, dz = S.z[j] - z, d = Math.hypot(dx, dz) - q.rad; if (d > reach || (d > .9 && Math.abs(angDiff(yaw, Math.atan2(dx, dz))) > half)) continue; L.push(j); }
    L.sort((a, b) => (S.x[a] - x) ** 2 + (S.z[a] - z) ** 2 - (S.x[b] - x) ** 2 - (S.z[b] - z) ** 2 || a - b);
    for (const j of L) { if (n >= max) break; n++; const q = this.units[S.unit[j]], dx = S.x[j] - x, dz = S.z[j] - z, d = Math.hypot(dx, dz) || 1; q.meleeT = Math.max(q.meleeT, 1.5); const dmg = (40 + u.sDmg * 1.1) * mult * (h.stamina < 4 ? .75 : 1) * Math.sqrt(this.armor(u, q)) * this.rng.range(.9, 1.15), dead = this.hurt(j, dmg, u, heavy, true), kb = push / Math.sqrt(q.mass); this.emit({ t: 'hit', x: S.x[j], y: S.y[j] + 1.2, z: S.z[j], heavy, block: false }); if (dead) { kills++; this.kx[j] = dx / d * kb * 1.3; this.kz[j] = dz / d * kb * 1.3; this.vy[j] = Math.min(6.5, kb * .6); this.ey[j] = Math.max(this.ey[j], .05); } else if (q.mass < 8) this.knock(j, dx / d * kb, dz / d * kb, heavy ? kb * .55 : 1.4, heavy ? 1.4 : .34); this.shock(q, dead ? .9 : .3); }
    if (kills) this.heroKill(side, kills);
  }
  private heroKill(side: 0 | 1, n: number) { const h = this.heroes[side]; if (!h) return; h.kills += n; if (side === (this.setup.playerSide ?? this.localSide ?? 0)) this.heroKills += n; const u = this.units[h.unit]; u.morale = Math.min(100, u.morale + n * .8); this.emit({ t: 'heroKill', n: h.kills }); if (h.kills === 25 || h.kills === 60 || h.kills === 120) this.emit({ t: 'announce', text: h.kills === 25 ? 'Twenty-five! HR would like a word.' : h.kills === 60 ? 'Sixty! They are writing a folk song.' : 'One hundred and twenty! The folk song is finished.', tone: 'good' }); }
  private hitHero(side: 0 | 1, dmg: number, x: number, z: number, src: Unit | null) {
    const h = this.heroes[side], r = this.hrt[side]; if (!h || !r) return; const S = this.soldiers, i = h.soldier; if (r.act === 'dodge' && r.t < .38) return; const I = this.inputs[side]; r.hurtT = 0;
    if (I.block && r.act === 'none' && h.stamina > 0 && Math.abs(angDiff(I.yaw, Math.atan2(x - S.x[i], z - S.z[i]))) < 1.15) { h.stamina = Math.max(0, h.stamina - 3 - dmg * .12); dmg *= .1; this.emit({ t: 'hit', x: S.x[i], y: S.y[i] + 1.2, z: S.z[i], heavy: false, block: true }); }
    dmg *= this.armor(src, this.units[h.unit]); h.hp -= dmg; this.emit({ t: 'heroHit', dmg }); if (h.hp > 0) return; h.hp = 0; const u = this.units[h.unit]; u.possessed = false; this.heroes[side] = null; this.hrt[side] = null; this.kill(i, src, true); this.shock(u, 25); for (const q of this.units) if (q.side === side && q !== u && Math.hypot(q.x - u.x, q.z - u.z) < 60) this.shock(q, 8); if (u.steady) this.halt(u); this.emit({ t: 'heroDead' });
  }

  /* ───────────── objectives ───────────── */
  private updateBalance() { const s = [0, 0]; for (const u of this.units) if (u.alive > 0 && !u.gone) s[u.side] += u.def.cost * Math.pow(u.alive / u.count, .8) * (u.steady ? .45 + .55 * clamp(u.morale / Math.max(30, u.m0)) : .06) * Math.min(1, u.campaignCount / u.def.count); this.balance = s[0] + s[1] > 0 ? s[0] / (s[0] + s[1]) : .5; }
  strength(side: 0 | 1) { let s = 0; for (const u of this.units) if (u.side === side && u.steady) s += u.def.cost * u.alive / u.count; return s; }
  private stepObjectives() {
    this.updateBalance(); if (this.phase !== 'fight') return; const steady = [0, 0], routing = [0, 0]; for (const u of this.units) { if (u.steady) steady[u.side]++; else if (u.state === 'routing' && !u.gone) routing[u.side]++; }
    for (const s of [0, 1] as const) { // the whole army has seen enough
      if (!this.routedAll[s] && steady[s] > 0) { const mine = this.strength(s), theirs = this.strength((1 - s) as 0 | 1); let start = 0; for (const u of this.units) if (u.side === s) start += u.def.cost; if (mine < start * .16 && theirs > mine * 2.6) { this.routedAll[s] = 1; this.emit({ t: 'announce', text: s === this.localSide ? 'Your army has collectively remembered other plans.' : 'Their whole army is leaving. Validate their parking.', tone: this.localSide === null ? 'info' : s === this.localSide ? 'bad' : 'good' }); for (const u of this.units) if (u.side === s && u.steady && !u.T.unbreakable) this.rout(u); } }
    }
    const c = this.field.capture; if (c) { let a = 0, d = 0; for (const u of this.units) if (u.steady && !u.engine) { const e = Math.hypot(u.x - c.x, u.z - c.z); if (e < c.r + 4) { if (u.side === 0) a++; else d++; } } const was = this.captureProgress; if (a && !d) this.captureProgress = Math.min(1, was + .5 / CAPTURE_TIME); else if (!a) this.captureProgress = Math.max(0, was - .5 / CAPTURE_TIME * .5); if (was === 0 && this.captureProgress > 0) this.emit({ t: 'announce', text: 'The plaza is being taken! Someone has already renamed it.', tone: this.localSide === null ? 'info' : this.localSide === 0 ? 'good' : 'bad' }); this.capT++; if (this.captureProgress !== was && this.capT % 2 === 0) this.emit({ t: 'capture', pct: this.captureProgress, side: 0 }); if (this.captureProgress >= 1) { this.finish(0, 'The plaza has fallen. New management.'); return; } }
    if (!steady[0] || !steady[1]) { this.endT += .5; if (this.endT > (routing[steady[0] ? 1 : 0] ? 3 : 1)) this.finish(steady[0] ? 0 : 1, steady[0] || steady[1] ? 'The field is won. Someone find the car keys.' : 'Everybody left. Technically a win.'); } else this.endT = 0;
    if (this.time > this.timeLimit) this.finish(1, 'Time is up. The defenders win on a technicality.');
  }
  private finish(w: 0 | 1, text: string) {
    if (this.phase === 'over') return; this.phase = 'over'; this.winner = w; this.balance = w === 0 ? Math.max(.5, this.balance) : Math.min(.5, this.balance); this.emit({ t: 'announce', text, tone: this.localSide === null ? 'info' : w === this.localSide ? 'good' : 'bad' }); let best: Unit | null = null; for (const u of this.units) { if (u.side !== w && !u.gone && u.alive > 0) { u.state = 'shattered'; u.mask = GROUND | BUILDING; u.post = -1; } if (u.side === w && u.steady && (!best || u.kills > best.kills)) best = u; if (u.side === w) { u.ord = Ord.None; u.dest = null; u.target = null; } }
    if (best) this.bark(best, this.rng.pick(FACTION[best.def.faction].lines.victory), true); this.emit({ t: 'end', winner: w }); this.sealed = this.result();
  }
  /** the score is frozen at the winning tick, whatever happens on the field afterwards */ private sealed: BattleResult | null = null;
  result(): BattleResult {
    if (this.sealed) return this.sealed;
    const w = this.winner ?? (this.balance >= .5 ? 0 : 1); let mvp: Unit | null = null; const sides = [0, 1].map(s => { const r: SideResult = { units: [], generalDead: this.generalDead[s as 0 | 1], lost: 0, kills: 0 }; const mine = this.units.filter(u => u.side === s); for (const inst of this.setup.sides[s].units) { const u = mine.find(q => q.uid === inst.uid); if (!u) { r.units.push({ uid: inst.uid, remaining: inst.count, kills: 0 }); continue; } const remaining = u.alive > 0 ? clamp(Math.round(u.alive / u.count * inst.count), 1, inst.count) : 0, kills = Math.round(u.kills * u.campaignCount / u.count); r.units.push({ uid: inst.uid, remaining, kills }); r.lost += inst.count - remaining; if (s === w && (!mvp || u.kills * u.def.count ** -.2 > mvp.kills * mvp.def.count ** -.2)) mvp = u; } return r; }) as [SideResult, SideResult];
    sides[0].kills = sides[1].lost; sides[1].kills = sides[0].lost; return { id: this.setup.id, winner: w, seconds: Math.round(this.time), sides, heroKills: this.heroKills, mvp: (mvp as Unit | null)?.uid };
  }
}
const R2 = (x: number, z: number) => Math.atan2(x, z);
