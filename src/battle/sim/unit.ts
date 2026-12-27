/** Runtime unit state. Implements the public BUnit contract plus sim-private fields. */
import type { AbilityId, BUnit, Formation, Missile, SideSetup, Trait, UnitDef, UnitInst } from '@/core/types';
import { clamp } from '@/core/math';

export const enum Ord { None, Move, Attack, Wall, Withdraw, Follow }

/** Timed modifier. Multipliers default to 1, additive to 0. */
export interface Buff {
  id: string; label: string; t: number;
  atk?: number; def?: number; dmg?: number; speed?: number; charge?: number; reload?: number; missile?: number /* incoming missile dmg */; taken?: number;
  morale?: number /* steady offset */; noRout?: boolean; noShoot?: boolean; frozen?: boolean; spooked?: boolean; after?: (u: Unit) => void;
}
export interface Waypoint { x: number; z: number; facing: number; width: number; run: boolean }

export const MISSILE_SPEED: Record<Missile, number> = { arrow: 42, bolt: 60, bullet: 260, potato: 40, molotov: 20, casserole: 38, book: 24, card: 42, frisbee: 27, coffee: 40, laser: 900, firework: 48, water: 38, football: 28, can: 34, chip: 42, snowball: 24, nail: 110, sound: 150, kombucha: 22, golfball: 70, drone: 24, rock: 34, shirt: 40, brisket: 42, ski: 80, air: 40 };
/** apex height as a fraction of distance; 0 = flat trajectory, needs line of sight */
export const MISSILE_ARC: Record<Missile, number> = { arrow: .16, bolt: .05, bullet: 0, potato: .16, molotov: .28, casserole: .34, book: .2, card: .05, frisbee: .06, coffee: .24, laser: 0, firework: .26, water: .07, football: .2, can: .14, chip: .28, snowball: .2, nail: 0, sound: .02, kombucha: .28, golfball: .06, drone: .22, rock: .16, shirt: .16, brisket: .28, ski: .08, air: 0 };
export const FIRE_MISSILE = new Set<Missile>(['molotov', 'firework', 'brisket']);

export class Unit implements BUnit {
  uid: string; first: number; alive: number; x = 0; z = 0; facing = 0; width = 20; formation: Formation = 'line'; morale: number; fatigue = 0; ammo: number; kills = 0; xp: number;
  state: BUnit['state'] = 'idle'; running = false; fireAtWill = true; guard = false; skirmish = false; target: number | null = null; dest: BUnit['dest'] = null; isGeneral = false; possessed = false;
  abilities: BUnit['abilities']; effects: string[] = []; statusText?: string;
  /* ── private ── */
  T: Record<Trait, boolean>; campaignCount: number;
  ranged: boolean; cav: boolean; vehicle: boolean; engine: boolean; large: boolean; foot: boolean; spear: boolean;
  rad: number; mass: number; reach: number; walk: number; run: number; hpMax: number; m0: number;
  /* stats after mods */ sAtk: number; sDef: number; sDmg: number; sArmor: number; sCharge: number; sRange: number; sMissile: number; sReload: number; ammoMax: number;
  /* aggregated buffs, refreshed in think() */ mAtk = 1; mDef = 1; mDmg = 1; mSpeed = 1; mCharge = 1; mReload = 1; mMissile = 1; mTaken = 1; bMorale = 0; noRout = false; noShoot = false; frozen = false; spooked = false;
  buffs: Buff[] = [];
  /* anchor: the formation's own frame */ ax = 0; az = 0; af = 0; avx = 0; avz = 0; aspd = 0; lag = 0; effW = 20;
  ord: Ord = Ord.None; auto = false; gx = 0; gz = 0; gf = 0; hasFacing = false; queue: Waypoint[] = []; wx = 0; wz = 0; direct = true; wallTarget = -1; bash = -1; post = -1; postWant = -1; wantPost = false; orderRun = false; runPref = false;
  flow: Uint16Array | null = null; flowVer = -1; flowX = 1e9; flowZ = 1e9; flowT = -99; mask = 0; needFlow = false;
  meleeT = 0; shotT = 0; chargeT = 0; charging = false; chargeCd = 0; braced = false; shoot = -1; shootWall = -1; nearD = 1e9; near = -1; spread = 10; acq = 6; chase = true;
  ammoF = 0; recent = 0; recentK = 0; flankAcc = 0; hitAcc = 0; routs = 0; routT = 0; gone = false; escaped = 0; slotsAt = -9; slotsDead = 0; officer: number; general = false; kiteT = 0; barkT = 0; ordT = 0; stillT = 0; hidden = false; sinceHit = 99; formLock = 0;

  constructor(public index: number, public side: 0 | 1, public def: UnitDef, inst: UnitInst, S: SideSetup, first: number, public count: number, bonus: number) {
    this.uid = inst.uid; this.first = first; this.alive = count; this.campaignCount = Math.max(1, inst.count); this.xp = inst.xp; this.officer = first;
    const t = {} as Record<Trait, boolean>; for (const k of def.traits) t[k] = true; this.T = t;
    const m = S.mods, p = (k: keyof typeof m) => 1 + (m[k] ?? 0), kind = def.model.kind, X = inst.xp;
    this.vehicle = kind === 'vehicle'; this.engine = kind === 'engine' || def.cat === 'siege'; this.large = this.vehicle || (kind === 'creature' && def.hp >= 900); this.cav = def.cat === 'cavalry'; this.ranged = !!def.range; this.spear = def.cat === 'spear'; this.foot = !this.vehicle && !this.engine && !this.cav && !this.large;
    const small = kind === 'creature' && !this.large;
    this.rad = this.engine ? 1.7 : this.vehicle ? 2 : this.large ? 1.5 : this.cav ? .72 : small ? .34 : .38; this.mass = this.engine ? 14 : this.vehicle ? 16 : this.large ? 9 : this.cav ? 3 : small ? .7 : 1;
    if (this.cav && def.hp > 300) { this.rad = 1; this.mass = 5; }
    this.reach = (this.vehicle ? 1.6 : this.large ? 2 : this.cav ? 1.2 : .95) + (this.spear ? .8 : 0) + this.rad;
    const fast = def.speed > 4, sp = def.speed * p('speedPct') * (t.skirmish ? 1.05 : 1); this.walk = fast ? sp * .5 : sp; this.run = fast ? sp * 1.3 : sp * 2; if (this.engine) this.run = sp * 1.3;
    this.hpMax = def.hp * p('hpPct') * (t.drunk ? 1.08 : 1);
    this.m0 = clamp(def.morale * p('moralePct') * (1 + bonus) + (S.morale - 70) * .15 + X, 15, 110); this.morale = Math.min(100, this.m0);
    this.sAtk = def.atk * p('meleeAtkPct') * (1 + bonus) + X * .9; this.sDef = def.def * p('meleeDefPct') * (1 + bonus) + X * .9; this.sDmg = def.dmg * p('dmgPct'); this.sArmor = Math.max(0, def.armor + (m.armorFlat ?? 0)); this.sCharge = def.charge * p('chargePct');
    this.sRange = (def.range ?? 0) * p('rangePct'); this.sMissile = (def.missileDmg ?? 0) * p('rangedDmgPct') * (1 + X * .02); this.sReload = def.reload ?? 5; this.ammoMax = this.ammo = this.ammoF = Math.round((def.ammo ?? 0) * p("ammoPct"));
    this.abilities = def.abilities.map((id: AbilityId) => ({ id, cd: 0, active: 0 })); this.skirmish = !!t.skirmish && this.ranged;
    this.width = this.effW = this.defaultWidth();
  }
  get spacing() { return this.engine ? 8 : this.vehicle ? 6.5 : this.large ? 5 : this.cav ? (this.rad >= 1 ? 2.8 : 2.1) : 1.05; }
  get rankSpacing() { return this.engine ? 8 : this.vehicle ? 8 : this.large ? 6 : this.cav ? (this.rad >= 1 ? 3.8 : 3) : 1.25; }
  defaultWidth(n = this.count) { const ranks = this.large || this.engine ? 1 : this.cav ? 3 : this.ranged ? 3 : 4; return Math.max(1, Math.ceil(n / ranks)) * this.spacing; }
  /** steady = still fighting for its side */
  get steady() { return this.alive > 0 && !this.gone && this.state !== 'routing' && this.state !== 'shattered' && this.state !== 'dead'; }
  get canShoot() { return this.ranged && this.ammo > 0; }
  get meleeRole() { return !this.engine && !this.canShoot; }
  has(id: string) { for (const b of this.buffs) if (b.id === id) return true; return false; }
  add(b: Buff) { for (let i = 0; i < this.buffs.length; i++) if (this.buffs[i].id === b.id) { this.buffs[i] = b; return; } this.buffs.push(b); }
}
