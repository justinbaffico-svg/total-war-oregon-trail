/** Shared state helpers. Every rules module receives a Core and mutates core.state. */
import type { Army, CampaignState, ChainId, Character, FactionId, FactionState, LogEntry, ModKey, Mods, PartyMember, RegionState, Relation, ResourceId, SimEvent, Treaty, UnitInst, Vec2 } from '@/core/types';
import type { Geo } from '@/core/geo';
import { RNG } from '@/core/rng';
import { clamp } from '@/core/math';
import { FACTION, FACTIONS } from '@/data/factions';
import { REGION, REGIONS, REGION_INDEX } from '@/data/regions';
import { CHAIN } from '@/data/buildings';
import { CHAR_TRAIT, CHAR_TRAITS, SKILL, TECH } from '@/data/techs';
import { UNIT, rosterOf } from '@/data/units';
import { GH, GW, Nav, cellOf, cellPos, dist, navFor } from './nav';
import { ARMY_NAMES } from './flavor';

export const MAX_UNITS = 14, BASE_MP = 17.6, ATTACK_R = 1.6, TOWN_R = 2, GARRISON_CAP = 12;
export const POP_CAP = [0, 20, 48, 95, 220], POP_NEED = [0, 0, 14, 38, 80];
export const STANCE_MP: Record<Army['stance'], number> = { normal: 1, forcedMarch: 1.4, camp: .25, forage: .6, ambush: .5 };
/** one of each resource type held gives its bonus */
export const RESOURCE_MODS: Record<ResourceId, Mods> = {
  coffee: { researchPct: .06 }, potatoes: { foodPct: .05 }, timber: { buildCostPct: -.03 }, chips: { incomePct: .03 }, cattle: { foodPct: .04 }, weed: { orderFlat: 2 }, salt: { attritionPct: -.05 }, fish: { foodPct: .03 },
  copper: { recruitCostPct: -.03 }, wine: { cloutFlat: .5 }, uranium: { rangedDmgPct: .03 }, jello: { growthPct: .05 }, snow: { cloutFlat: .5 }, gas: { moveRangePct: .03 }, scrap: { armorFlat: 1 },
};
/** building mods that only matter in their own region */
const LOCAL = new Set<ModKey>(['incomeFlat', 'foodFlat', 'orderFlat', 'growthPct', 'garrisonPct', 'recruitSlots', 'recruitCostPct']);
/** building mods summed over the realm; anything else counts only the best single building */
const SUMMED = new Set<ModKey>(['cloutFlat', 'researchPct', 'tradePct']);
/** general traits and skills that matter to the whole faction rather than the army */
const REALM = new Set<ModKey>(['cloutFlat', 'incomePct', 'diploFlat']);
export const addMods = (o: Mods, m: Mods | undefined, k = 1) => { if (m) for (const key in m) o[key as ModKey] = (o[key as ModKey] ?? 0) + m[key as ModKey]! * k; return o; };
export const other = (t: Treaty): Treaty => t === 'vassal' ? 'overlord' : t === 'overlord' ? 'vassal' : t;
export const militia = (u: UnitInst) => u.uid[0] === 'm';
export const num = (n: number) => Math.round(n).toLocaleString('en-US');

export class Core {
  state: CampaignState; geo: Geo; nav: Nav; rng: RNG; ev: SimEvent[] = []; visDirty = true;
  constructor(geo: Geo, state: CampaignState) { this.geo = geo; this.state = state; this.nav = navFor(geo); this.rng = new RNG(state.rngState); }
  get player() { return this.state.player; }
  get season() { return Nav.season(this.state.month); }
  id(p: string) { const n = Number(this.state.flags.uid ?? 0) + 1; this.state.flags.uid = n; return p + n; }
  emit(e: SimEvent) { this.ev.push(e); this.visDirty = true; }
  log(kind: LogEntry['kind'], text: string, at?: Vec2, faction?: FactionId, toast = false) {
    this.state.log.push({ turn: this.state.turn, kind, text, ...(at ? { at: { x: at.x, z: at.z } } : {}), ...(faction ? { faction } : {}) }); if (this.state.log.length > 400) this.state.log.splice(0, 100);
    if (toast) this.emit({ t: 'toast', kind, text, ...(at ? { at: { x: at.x, z: at.z } } : {}) });
  }
  stat(k: string, v = 1) { this.state.stats[k] = (this.state.stats[k] ?? 0) + v; }

  /* ───────── lookups ───────── */
  f(id: FactionId): FactionState { return this.state.factions[id]; }
  regionsOf(f: FactionId): RegionState[] { const out: RegionState[] = []; for (const r of REGIONS) { const s = this.state.regions[r.id]; if (s.owner === f) out.push(s); } return out; }
  armiesOf(f: FactionId): Army[] { return Object.values(this.state.armies).filter(a => a.faction === f); }
  insideOf(region: string): Army[] { return Object.values(this.state.armies).filter(a => a.inside === region); }
  besieger(region: string): Army | undefined { return Object.values(this.state.armies).find(a => a.sieging === region); }
  rpos(region: string): Vec2 { return this.nav.pos[REGION_INDEX[region]]; }
  regionAt(x: number, z: number): string | null { const i = this.nav.regionIndexAt(x, z); return i === 255 ? null : REGIONS[i].id; }
  ownerAt(p: Vec2): FactionId | null { const r = this.regionAt(p.x, p.z); return r ? this.state.regions[r].owner : null; }
  nearestOwn(pos: Vec2, f: FactionId, except?: string, allies = false): string | null {
    let best: string | null = null, bd = Infinity; const c = this.nav.nearestPassable(cellOf(pos.x, pos.z));
    for (const r of REGIONS) { const o = this.state.regions[r.id].owner; if (r.id === except || !(o === f || (allies && this.friends(o, f)))) continue; const d = this.nav.field(REGION_INDEX[r.id])[c]; if (d < bd) { bd = d; best = r.id; } }
    return best;
  }
  townName(r: string) { return REGION[r]?.name ?? 'nowhere'; }

  /* ───────── relations ───────── */
  rel(a: FactionId, b: FactionId): Relation { return this.f(a).relations[b] ??= { score: 0, treaty: a === 'wild' || b === 'wild' ? 'war' : 'peace', trade: false, since: this.state.turn, truceUntil: 0, mood: [] }; }
  atWar(a: FactionId, b: FactionId) { return a !== b && (a === 'wild' || b === 'wild' || this.rel(a, b).treaty === 'war'); }
  friends(a: FactionId, b: FactionId) { if (a === b) return true; if (a === 'wild' || b === 'wild') return false; const t = this.rel(a, b).treaty; return t === 'alliance' || t === 'vassal' || t === 'overlord'; }
  /** something happened that `a` holds for or against `b` */
  incident(a: FactionId, b: FactionId, v: number, text: string, turns = 12) {
    if (a === b || a === 'wild' || b === 'wild') return; const r = this.rel(a, b); r.score = clamp(r.score + v, -100, 100); const l = r.events ??= [], same = l.find(e => e.text === text);
    if (same) { same.until = this.state.turn + turns; same.v = clamp(same.v + v, -60, 60); } else l.push({ text, v, until: this.state.turn + turns }); if (l.length > 6) l.shift();
  }
  meter(f: FactionId, v: number) { if (FACTION[f].mechanic) { const s = this.f(f); s.meter = clamp(s.meter + v, 0, 100); } }

  /* ───────── the one true modifier aggregator ───────── */
  mods(id: FactionId): Mods {
    const d = FACTION[id], s = this.f(id), S = this.state, o: Mods = addMods({}, d.mods); if (!s) return o;
    for (const t of s.techs) addMods(o, TECH[t]?.mods);
    const m = d.mechanic; if (m) { if (s.meter < 30) addMods(o, m.low, .4 + .6 * (30 - s.meter) / 30); else if (s.meter > 70) addMods(o, m.high, .4 + .6 * (s.meter - 70) / 30); }
    for (const t of s.timedMods) if (t.until > S.turn) addMods(o, t.mods);
    const best: Mods = {}, res = new Set<ResourceId>();
    for (const r of REGIONS) { const rs = S.regions[r.id]; if (rs.owner !== id) continue; if (r.resource) res.add(r.resource);
      for (const c in rs.buildings) { const L = CHAIN[c as ChainId].levels[rs.buildings[c as ChainId]! - 1]; if (!L) continue; for (const k in L.mods) { const key = k as ModKey, v = L.mods[key]!; if (LOCAL.has(key)) continue; if (SUMMED.has(key)) o[key] = (o[key] ?? 0) + v; else if (Math.abs(v) > Math.abs(best[key] ?? 0)) best[key] = v; } } }
    addMods(o, best); for (const r of res) addMods(o, RESOURCE_MODS[r]);
    for (const a of Object.values(S.armies)) if (a.faction === id && a.general) { const g = S.chars[a.general]; if (g?.alive) for (const t of g.traits) { const tm = CHAR_TRAIT[t]?.mods; for (const k in tm) if (REALM.has(k as ModKey)) o[k as ModKey] = (o[k as ModKey] ?? 0) + tm[k as ModKey]!; } }
    if (id === 'tech') o.upkeepPct = (o.upkeepPct ?? 0) + .05 * (S.year - 2031);
    if (id === 'deseret' && S.turn % 7 === 0) addMods(o, { meleeAtkPct: -.08, orderFlat: 3 }); // the day off
    if (id === S.player) { if (S.difficulty === 0) addMods(o, { incomePct: .12, orderFlat: 4, moralePct: .05 }); if (this.partyHas('DJ')) o.cloutFlat = (o.cloutFlat ?? 0) + .5; if (this.partyHas('Mechanic')) o.buildCostPct = (o.buildCostPct ?? 0) - .03; }
    else if (d.playable) o.incomePct = (o.incomePct ?? 0) + [-.1, .05, .22, .45][S.difficulty];
    return o;
  }
  generalMods(g: Character | null | undefined): Mods { const o: Mods = {}; if (!g?.alive) return o; for (const k of g.skills) addMods(o, SKILL[k]?.mods); for (const t of g.traits) addMods(o, CHAR_TRAIT[t]?.mods); for (const k of REALM) delete o[k]; o.moralePct = (o.moralePct ?? 0) + g.level * .01; return o; }
  /** faction + general + party + stance */
  armyMods(a: Army, base?: Mods): Mods {
    const o = addMods({ ...(base ?? this.mods(a.faction)) }, a.general ? this.generalMods(this.state.chars[a.general]) : undefined);
    if (a.hasParty) { if (this.partyHas('Driver')) addMods(o, { moveRangePct: .05 }); if (this.partyHas('Cook')) addMods(o, { attritionPct: -.1 }); if (this.partyHas('DJ')) addMods(o, { moralePct: .04 }); if (this.partyHas('Mechanic')) addMods(o, { siegePct: .06 }); }
    if (a.stance === 'camp') addMods(o, { meleeDefPct: .08, moralePct: .04 }); if (a.stance === 'forcedMarch') addMods(o, { moralePct: -.08 }); return o;
  }
  regionMods(r: RegionState): Mods { const o: Mods = {}; for (const c in r.buildings) { const L = CHAIN[c as ChainId].levels[r.buildings[c as ChainId]! - 1]; if (L) for (const k in L.mods) if (LOCAL.has(k as ModKey)) o[k as ModKey] = (o[k as ModKey] ?? 0) + L.mods[k as ModKey]!; } return o; }
  partyHas(role: PartyMember['role']) { return this.state.party.some(p => p.role === role && p.alive); }

  /* ───────── units & armies ───────── */
  unit(def: string, frac = 1, xp = 0, prefix = 'u'): UnitInst { return { uid: this.id(prefix), def, count: Math.max(1, Math.round(UNIT[def].count * frac)), xp }; }
  unitPower(u: UnitInst) { const d = UNIT[u.def]; return d ? Math.pow(d.cost, .92) * 1.75 * Math.pow(u.count / d.count, .9) * (1 + .06 * u.xp) * (d.tier === 1 && d.cat === 'monster' ? 1.15 : 1) : 0; }
  power(us: UnitInst[]) { let s = 0; for (const u of us) s += this.unitPower(u); return s; }
  armyStrength(a: Army): number {
    const m = this.armyMods(a), g = a.general ? this.state.chars[a.general] : null;
    return Math.round(this.power(a.units) * (1 + (m.moralePct ?? 0) * .6 + (m.dmgPct ?? 0) * .6 + (m.meleeAtkPct ?? 0) * .35 + (m.meleeDefPct ?? 0) * .35 + (m.hpPct ?? 0) * .5 + (m.armorFlat ?? 0) * .008 + (m.rangedDmgPct ?? 0) * .25 + (g ? .03 * g.level : 0)) * (.75 + .25 * a.morale / 100));
  }
  /** defenders of a settlement: garrison plus anyone sheltering inside, walls counted */
  townStrength(region: string) { const r = this.state.regions[region]; let s = this.power(r.garrison); for (const a of this.insideOf(region)) s += this.armyStrength(a); return s * (1 + .22 * (r.buildings.walls ?? 0) + (this.f(r.owner)?.timedMods.some(t => t.until > this.state.turn && t.mods.garrisonPct) ? .25 : 0)); }
  mpMaxOf(a: Army, m = this.armyMods(a)) { let k = 1 + (m.moveRangePct ?? 0); if (a.units.some(u => UNIT[u.def]?.cat === 'siege')) k -= .08; return Math.max(3, BASE_MP * k * STANCE_MP[a.stance]); }
  /** everybody else's finish line; defended accordingly */ trailTown() { return this.player === 'stumptown' ? 'saltlake' : 'portland'; }
  militiaType(f: FactionId, region?: string) { if (region && region === this.trailTown() && f !== 'wild') { const t2 = rosterOf(f).find(u => u.tier === 2 && u.cat === 'infantry'); if (t2) return t2.id; } return (rosterOf(f).find(u => u.req.chain === 'main') ?? UNIT.squatters).id; }
  baseGarrison(r: RegionState) { return Math.max(1, r.buildings.main ?? 1) + ((r.buildings.walls ?? 0) >= 2 ? 1 : 0) + (r.id === this.trailTown() ? 3 : 0); }
  maxArmies(f: FactionId) { return Math.min(8, 2 + Math.floor(this.regionsOf(f).length / 3)); }

  char(f: FactionId, role: Character['role'], o: Partial<Character> = {}): Character {
    const n = FACTION[f].names, r = this.rng, used = new Set(Object.values(this.state.chars).map(c => c.name)); let name = '';
    for (let i = 0; i < 8; i++) { name = `${r.pick(n.first)} ${r.pick(n.last)}${r.chance(.25) ? ' ' + r.pick(n.epithets) : ''}`; if (!used.has(name)) break; }
    const traits = r.shuffle(CHAR_TRAITS.map(t => t.id)).slice(0, r.chance(.45) ? 2 : 1), level = o.level ?? 1;
    return { id: this.id('c'), name, faction: f, role, level, xp: 0, skillPoints: Math.max(1, level - 1), skills: [], traits: role === 'agent' ? [] : traits, age: r.int(24, 61), seed: r.int(1, 1e9), alive: true, loyalty: 70, ...o };
  }
  army(f: FactionId, pos: Vec2, units: UnitInst[], general: Character | null, o: Partial<Army> = {}): Army {
    const names = ARMY_NAMES[f], used = new Set(this.armiesOf(f).map(a => a.name)), free = names.filter(n => !used.has(n));
    if (general) this.state.chars[general.id] = general;
    const a: Army = { id: this.id('a'), faction: f, name: free.length ? this.rng.pick(free) : `${this.rng.pick(names)} ${this.rng.int(2, 99)}`, general: general?.id ?? null, units, pos: { x: pos.x, z: pos.z }, mp: 0, mpMax: BASE_MP, stance: 'normal', supplies: 100, morale: 75, inside: null, sieging: null, siegeTurns: 0, path: null, ...o };
    this.state.armies[a.id] = a; a.mpMax = this.mpMaxOf(a); if (o.mp == null) a.mp = a.mpMax; this.emit({ t: 'armySpawn', army: a.id }); return a;
  }
  removeArmy(a: Army, reason: 'destroyed' | 'merged' | 'disbanded' | 'retreat') { if (!this.state.armies[a.id]) return; delete this.state.armies[a.id]; delete this.state.flags['tgt:' + a.id]; this.emit({ t: 'armyGone', army: a.id, at: { ...a.pos }, reason }); }
  /** a passable point about `d` units from `p`, roughly in direction `dir` */
  spot(p: Vec2, d: number, dir = this.rng.range(0, 6.283)): Vec2 {
    const home = this.nav.field(0); let best: Vec2 | null = null, bs = Infinity;
    for (let i = 0; i < 16; i++) { const a = dir + i * .3927, q = { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d }; if (q.x < 1 || q.z < 1 || q.x > GW - 1 || q.z > GH - 1) continue; const c = cellOf(q.x, q.z); if (!this.nav.passable(c) || !(home[c] < Infinity)) continue; const s = Math.min(i, 16 - i) + this.nav.base[c]; if (s < bs) { bs = s; best = q; } }
    return best ?? cellPos(this.nav.nearestPassable(cellOf(p.x, p.z)));
  }
  giveXp(c: Character | null | undefined, xp: number) {
    if (!c?.alive) return; c.xp += Math.round(xp); while (c.level < 10 && c.xp >= 100 * c.level) { c.xp -= 100 * c.level; c.level++; c.skillPoints++; if (c.faction === this.player) { this.emit({ t: 'levelUp', char: c.id }); this.log('army', `${c.name} reached level ${c.level} and will not stop bringing it up.`, undefined, c.faction, true); } }
  }

  /** the turn number in which `target` next begins its month, seen from inside `actor`'s turn */
  nextMonth(actor: FactionId, target: FactionId) { const o = [this.player, ...ALL.filter(f => f !== this.player)]; return this.state.turn + (o.indexOf(target) > o.indexOf(actor) ? 0 : 1); }

  /* ───────── fog ───────── */
  private vis = new Uint8Array(GW * GH);
  visible(x: number, z: number): boolean {
    if (this.visDirty) this.look(); return x >= 0 && z >= 0 && x < GW && z < GH && this.vis[cellOf(x, z)] === 1;
  }
  private look() {
    this.visDirty = false; const v = this.vis.fill(0), S = this.state, me = S.player, G = this.nav.regionGrid, mine = REGIONS.map(r => this.friends(S.regions[r.id].owner, me) || Number(S.flags['spy:' + r.id] ?? 0) > S.turn);
    for (let c = 0; c < v.length; c++) if (G[c] !== 255 && mine[G[c]]) v[c] = 1;
    const disc = (p: Vec2, R: number) => { const x0 = Math.max(0, (p.x - R) | 0), x1 = Math.min(GW - 1, (p.x + R) | 0), z1 = Math.min(GH - 1, (p.z + R) | 0); for (let z = Math.max(0, (p.z - R) | 0); z <= z1; z++) for (let x = x0; x <= x1; x++) if ((x - p.x) ** 2 + (z - p.z) ** 2 <= R * R) v[z * GW + x] = 1; };
    REGIONS.forEach((r, i) => { if (mine[i]) disc(this.nav.pos[i], 17); }); for (const a of Object.values(S.armies)) if (this.friends(a.faction, me)) disc(a.pos, 13); for (const c of Object.values(S.chars)) if (c.alive && c.pos && c.faction === me) disc(c.pos, 10);
  }
  dist = dist;
}
export const ALL = FACTIONS.map(f => f.id);
