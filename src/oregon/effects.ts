/**
 * Trail events: picking, instantiating and resolving. Pure TS (no DOM, no Math.random), used by campaign-sim.
 *
 *   const def = pickEvent(state, { army: id, moving: true, river, biome, elevation }, rng);      // marks it as seen in state.flags
 *   if (def) state.pending.push({ kind: 'event', event: instantiate(def, { state, army: id, region }) });
 *   // later, on { t: 'choose', index, score }:
 *   const r = resolveChoice(state, { army, region }, getEvent(inst.def)!, index, score, rng);
 *   // r.text = story, r.notes = ["+200 scrip", ...], r.deaths = party members who need an epitaph pending
 *
 * Unit conventions for Fx: `losses.pct` is a fraction (.08 = 8%), `mp` with |v| <= 1 is a fraction of mpMax,
 * `xp` is chevrons, supplies / morale / order / meter are points on a 0..100 scale.
 */
import type { Army, Biome, CampaignState, FactionId, FactionState, Fx, ModKey, Mods, PartyMember, RegionState, TrailEventDef, TrailEventInst } from '@/core/types';
import { RNG, hash } from '@/core/rng';
import { FACTION } from '@/data/factions';
import { MONTHS, REGION } from '@/data/regions';
import { UNIT } from '@/data/units';
import { TRAIL_EVENTS } from './events';

export interface Death { name: string; cause: string }
export interface FxContext {
  state: CampaignState;
  /** Army / region ids, or the objects themselves. */
  army?: string | Army | null; region?: string | RegionState | null;
  /** defaults to state.player */ faction?: FactionId;
  /** party member the story is about: ailments and deaths land on them first */ subject?: string;
  rng?: RNG;
  /** applyFx appends to this when provided */ deaths?: Death[];
}
export interface EventContext {
  army?: string | Army | null; region?: string | RegionState | null; faction?: FactionId;
  /** the army is on the march (default false) */ moving?: boolean;
  /** crossing a major river: ONLY river events are eligible */ river?: boolean;
  /** defaults to the region's biome */ biome?: Biome;
  /** metres; defaults to 0 */ elevation?: number;
  /** defaults to army.inside != null */ settlement?: boolean;
}
export interface ChoiceResult { text: string; notes: string[]; deaths: Death[]; outcome: number }
/** `when` plus an Oregon-only extension: regions limits an event to specific region ids. */
export type When = TrailEventDef['when'] & { regions?: string[] };

export const ARMY_CAP = 20;
const COOLDOWN = 14;
const SEEN = 'ev:';
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const num = (n: number) => Math.round(Math.abs(n)).toLocaleString('en-US');
const plus = (n: number, what: string) => `${n < 0 ? '−' : '+'}${num(n)} ${what}`;

let byId: Record<string, TrailEventDef> | null = null;
export const getEvent = (id: string): TrailEventDef | undefined => (byId ??= Object.fromEntries(TRAIL_EVENTS.map(e => [e.id, e])))[id];

const armyOf = (s: CampaignState, a: FxContext['army']): Army | undefined => (a ? typeof a === 'string' ? s.armies[a] : a : undefined);
const regionOf = (s: CampaignState, r: FxContext['region']): RegionState | undefined => (r ? typeof r === 'string' ? s.regions[r] : r : undefined);
const idOf = (x: string | { id: string } | null | undefined) => (x ? typeof x === 'string' ? x : x.id : undefined);
export const living = (s: CampaignState): PartyMember[] => (s.party ?? []).filter(p => p.alive);
export const healthWord = (p: PartyMember) => (!p.alive ? 'deceased' : p.health >= 65 ? 'good' : p.health >= 35 ? 'fair' : p.health >= 15 ? 'poor' : 'very poor');

/* ───────────── text ───────────── */
/** The unlucky one. Stable for a given event and turn, so setup and punchline name the same person. */
export function subjectFor(s: CampaignState, defId: string): string | undefined {
  const p = living(s); return p.length ? p[hash(defId + ':' + s.turn + ':' + s.seed) % p.length].name : undefined;
}
/** Placeholders: {driver} {mechanic} {cook} {medic} {dj} {anyone} {other} {leader} {army} {region} {nick} {month} */
export function fillText(s: CampaignState, text: string, c: { army?: FxContext['army']; region?: FxContext['region']; faction?: FactionId; subject?: string }): string {
  if (!text.includes('{')) return text;
  const alive = living(s), f = FACTION[c.faction ?? s.player], rid = idOf(c.region), who = c.subject ?? alive[0]?.name ?? 'Somebody';
  const role = (r: PartyMember['role']) => { const p = s.party?.find(x => x.role === r && x.alive); return p?.name ?? alive.find(x => x.name !== who)?.name ?? alive[0]?.name ?? 'Somebody'; };
  const out = text.replace(/\{(\w+)\}/g, (m, k: string) => {
    switch (k) {
      case 'driver': return role('Driver'); case 'mechanic': return role('Mechanic'); case 'cook': return role('Cook'); case 'medic': return role('Medic'); case 'dj': return role('DJ');
      case 'anyone': return who;
      case 'other': return alive.find(x => x.name !== who)?.name ?? 'A passing stranger';
      case 'leader': return f?.leader.name ?? 'Management';
      case 'army': return armyOf(s, c.army)?.name ?? 'the army';
      case 'region': return (rid && REGION[rid]?.name) || 'the middle of nowhere';
      case 'nick': return (rid && REGION[rid]?.nick) || 'Nowhere in Particular';
      case 'month': return MONTHS[s.month] ?? 'the current month';
      default: return m;
    }
  });
  return out.replace(/(^|[.!?]\s+|["“]|\n)([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());
}

/* ───────────── picking ───────────── */
// Morale, supplies and healing are garnish and quietly do nothing without an army; these are the ones the text leans on.
const ARMY_FX = new Set<Fx['t']>(['mp', 'losses', 'xp']);
const PARTY_FX = new Set<Fx['t']>(['ailment', 'partyDeath']);
const uses = (d: TrailEventDef, set: Set<Fx['t']>) => d.choices.some(c => c.outcomes.some(o => o.fx.some(f => set.has(f.t))));
export const needsArmy = (d: TrailEventDef) => !!(d.when.armyMoving || d.when.river || d.when.hasParty || d.when.elevationMin != null) || uses(d, ARMY_FX);
const partyMemo = new Map<string, boolean>();
/** True if the event has party effects or names a party member anywhere in its copy. */
export const needsParty = (d: TrailEventDef) => { let v = partyMemo.get(d.id); if (v == null) partyMemo.set(d.id, v = !!d.when.hasParty || uses(d, PARTY_FX) || /\{(driver|mechanic|cook|medic|dj|anyone|other)\}/.test(JSON.stringify(d))); return v; };

export function eligible(state: CampaignState, ctx: EventContext, d: TrailEventDef): boolean {
  const w = d.when as When, army = armyOf(state, ctx.army), rid = idOf(ctx.region) ?? army?.inside ?? undefined, biome = ctx.biome ?? (rid ? REGION[rid]?.biome : undefined);
  const party = !!army?.hasParty && living(state).length > 0, settled = ctx.settlement ?? !!army?.inside, f = ctx.faction ?? state.player;
  if (!!w.river !== !!ctx.river) return false;
  if (needsArmy(d) && !army) return false;
  if (needsParty(d) && !party) return false;
  if (w.armyMoving && !ctx.moving) return false;
  if (w.biomes && !(biome && w.biomes.includes(biome))) return false;
  if (w.months && !w.months.includes(state.month)) return false;
  if (w.factions && !w.factions.includes(f)) return false;
  if (w.elevationMin != null && (ctx.elevation ?? 0) < w.elevationMin) return false;
  if (w.minTurn != null && state.turn < w.minTurn) return false;
  if (w.settlement != null && w.settlement !== settled) return false;
  if (w.regions && !(rid && w.regions.includes(rid))) return false;
  return true;
}
/** Weighted pick of an eligible event. Marks it in state.flags so it does not repeat for a while. Null if nothing fits. */
export function pickEvent(state: CampaignState, ctx: EventContext, rng: RNG): TrailEventDef | null {
  const ok = TRAIL_EVENTS.filter(d => eligible(state, ctx, d)); if (!ok.length) return null;
  const seen = (d: TrailEventDef) => { const t = state.flags[SEEN + d.id]; return typeof t === 'number' ? t : null; };
  let pool = ok.filter(d => { const t = seen(d); return t == null || state.turn - t >= COOLDOWN; });
  if (!pool.length) { const oldest = Math.min(...ok.map(d => seen(d) ?? -1)); pool = ok.filter(d => (seen(d) ?? -1) === oldest); }
  // Narrow events (faction, region, biome, season) would otherwise drown in the general pool.
  const w = (d: TrailEventDef) => { const x = d.when as When; return d.weight * (x.regions ? 5 : 1) * (x.factions ? 2 : 1) * (x.months ? 1.5 : 1) * (seen(d) == null ? 1 : .3); };
  const d = rng.weighted(pool, w); state.flags[SEEN + d.id] = state.turn; return d;
}
export function instantiate(def: TrailEventDef, ctx: FxContext): TrailEventInst {
  const c = { ...ctx, subject: ctx.subject ?? subjectFor(ctx.state, def.id) }, t = (x: string) => fillText(ctx.state, x, c);
  return {
    def: def.id, army: idOf(ctx.army), region: idOf(ctx.region), title: t(def.title), text: t(def.text), art: def.art,
    choices: def.choices.map(o => ({ label: t(o.label), ...(o.hint ? { hint: t(o.hint) } : {}), ...(o.minigame ? { minigame: o.minigame } : {}) })),
  };
}

/* ───────────── effects ───────────── */
/** mods where a smaller number is the good direction */
const INVERTED = new Set<ModKey>(['recruitCostPct', 'upkeepPct', 'buildCostPct', 'attritionPct']);
const modValue = (m: Mods) => Object.entries(m).reduce((n, [k, v]) => n + (INVERTED.has(k as ModKey) ? -1 : 1) * v! / (k.endsWith('Flat') ? 6 : .12), 0);
/** Rough "how good was that" of one outcome, used to bend odds with a minigame score. */
export const goodness = (fx: Fx[]) => fx.reduce((n, f) => {
  switch (f.t) {
    case 'scrip': return n + f.v / 300; case 'food': return n + f.v / 60; case 'clout': return n + f.v / 8; case 'meter': return n + f.v / 10;
    case 'supplies': return n + f.v / 18; case 'armyMorale': return n + f.v / 12; case 'order': return n + f.v / 10; case 'mp': return n + f.v * 1.5;
    case 'losses': return n - f.pct * 12; case 'ailment': return n - 1.2; case 'partyDeath': return n - 4; case 'heal': return n + 1;
    case 'relation': return n + f.v / 15; case 'unit': return n + 1.5; case 'timed': return n + clamp(modValue(f.mods), -2, 2); case 'xp': return n + f.v * .8;
  }
}, 0);

function kill(ctx: FxContext, m: PartyMember, cause: string): string {
  m.alive = false; m.health = 0; m.ailment = null; ctx.deaths?.push({ name: m.name, cause });
  ctx.state.log?.push({ turn: ctx.state.turn, kind: 'death', text: `${m.name} has died of ${cause}.`, ...(armyOf(ctx.state, ctx.army) ? { at: { ...armyOf(ctx.state, ctx.army)!.pos } } : {}), faction: ctx.state.player });
  return `${m.name} has died of ${cause}.`;
}
const victim = (ctx: FxContext, rng: RNG) => { const p = living(ctx.state); return p.find(x => x.name === ctx.subject) ?? (p.length ? rng.pick(p) : undefined); };
export const fallbackRng = (s: CampaignState) => new RNG(hash(`${s.seed}:${s.turn}:${s.rngState}`));

/** Applies effects in place and returns short human-readable notes. Party deaths are also appended to ctx.deaths. */
export function applyFx(ctx: FxContext, fx: Fx[]): string[] {
  const { state: s } = ctx, id = ctx.faction ?? s.player, me: FactionState | undefined = s.factions[id], army = armyOf(s, ctx.army), rng = ctx.rng ?? fallbackRng(s), notes: string[] = [];
  const homeRegion = () => { const r = regionOf(s, ctx.region); if (r?.owner === id) return r; const cap = s.regions[FACTION[id]?.capital]; return cap?.owner === id ? cap : Object.values(s.regions).find(x => x.owner === id); };
  const bump = <K extends string>(o: Record<K, number>, k: K, v: number, lo: number, hi: number, what: string) => { const before = o[k]; o[k] = clamp(before + v, Math.min(lo, before), Math.max(hi, before)); const d = o[k] - before; if (Math.abs(d) >= .5) notes.push(plus(d, what)); };
  for (const f of fx) switch (f.t) {
    case 'scrip': if (me) bump(me, 'scrip', f.v, 0, Infinity, 'scrip'); break;
    case 'food': if (me) bump(me, 'food', f.v, 0, Infinity, 'food'); break;
    case 'clout': if (me) bump(me, 'clout', f.v, 0, Infinity, 'clout'); break;
    case 'meter': if (me) bump(me, 'meter', f.v, 0, 100, FACTION[id]?.mechanic?.meter ?? 'mood'); break;
    case 'supplies': if (army) bump(army, 'supplies', f.v, 0, 100, 'supplies'); break;
    case 'armyMorale': if (army) bump(army, 'morale', f.v, 0, 100, 'army morale'); break;
    case 'order': { const r = homeRegion(); if (r) bump(r, 'order', f.v, 0, 100, `order in ${REGION[r.id]?.name ?? 'town'}`); break; }
    case 'mp': if (army) { const v = Math.abs(f.v) <= 1 ? f.v * army.mpMax : f.v, before = army.mp; army.mp = clamp(before + v, 0, Math.max(before, army.mpMax * 1.25)); if (army.mp < before - .01) notes.push('The army loses time.'); else if (army.mp > before + .01) notes.push('The army makes good time.'); } break;
    case 'losses': if (army) {
      const pct = clamp(f.pct > 1 ? f.pct / 100 : f.pct, 0, .9); let n = 0;
      for (const u of army.units) { const lost = Math.min(u.count - 1, Math.round(u.count * pct * rng.range(.6, 1.4))); if (lost > 0) { u.count -= lost; n += lost; } }
      if (n > 0) notes.push(`−${num(n)} soldiers`);
    } break;
    case 'ailment': { const m = victim(ctx, rng); if (!m) break; m.health = Math.round(clamp(m.health - rng.range(18, 32), 0, 100)); if (m.health <= 0) notes.push(kill(ctx, m, f.name)); else { m.ailment = f.name; notes.push(`${m.name} has ${f.name}.`); } break; }
    case 'partyDeath': { const m = victim(ctx, rng); if (m) notes.push(kill(ctx, m, f.cause)); break; }
    case 'heal': { let any = false; for (const m of living(s)) { if (m.ailment || m.health < 100) any = true; m.ailment = null; m.health = Math.min(100, m.health + 35); } if (any) notes.push('The party feels better.'); break; }
    case 'relation': {
      const other = s.factions[f.with]; if (f.with === id || !me || !other || other.alive === false) break;
      const blank = () => ({ score: 0, treaty: 'peace' as const, trade: false, since: s.turn, truceUntil: 0, mood: [] });
      for (const [a, b] of [[me, f.with], [other, id]] as [FactionState, FactionId][]) { const r = (a.relations[b] ??= blank()); r.score = clamp(r.score + f.v, -100, 100); }
      notes.push(plus(f.v, `relations with ${FACTION[f.with].short}`)); break;
    }
    case 'unit': {
      const d = UNIT[f.def]; if (!d) break; const n = (typeof s.flags.evUid === 'number' ? s.flags.evUid : 0) + 1; s.flags.evUid = n;
      const u = { uid: `ev${n}`, def: d.id, count: d.count, xp: 0 }, r = homeRegion();
      if (army && army.units.length < ARMY_CAP) { army.units.push(u); notes.push(`${d.name} joined the army.`); }
      else if (r) { r.garrison.push(u); notes.push(`${d.name} joined the garrison in ${REGION[r.id]?.name ?? 'town'}.`); }
      break;
    }
    case 'timed': if (me) { me.timedMods.push({ mods: { ...f.mods }, until: s.turn + f.turns, label: f.label }); notes.push(`${f.label} (${f.turns} month${f.turns === 1 ? '' : 's'})`); } break;
    case 'xp': if (army) { for (const u of army.units) u.xp = clamp(u.xp + f.v, 0, 9); notes.push('The army gained experience.'); } break;
  }
  return notes;
}

/** Outcome probabilities for a choice after bending by a minigame score (0..1, .5 is neutral). Sums to 1. */
export function odds(choice: TrailEventDef['choices'][number], score?: number): number[] {
  const os = choice.outcomes, base = os.map(o => Math.max(0, o.p)); let w = base;
  if (score != null && Number.isFinite(score) && os.length > 1) {
    const g = os.map(o => goodness(o.fx)), lo = Math.min(...g), hi = Math.max(...g);
    if (hi > lo) w = base.map((p, i) => p * Math.exp(3.6 * (clamp(score, 0, 1) - .5) * ((g[i] - lo) / (hi - lo) * 2 - 1)));
  }
  const sum = w.reduce((a, b) => a + b, 0) || 1; return w.map(x => x / sum);
}
export function resolveChoice(state: CampaignState, ctx: Omit<FxContext, 'state'> | EventContext, def: TrailEventDef, choiceIndex: number, score: number | undefined, rng: RNG): ChoiceResult {
  const ch = def.choices[clamp(Math.floor(Number.isFinite(choiceIndex) ? choiceIndex : 0), 0, def.choices.length - 1)], p = odds(ch, score);
  let r = rng.next(), k = 0; while (k < p.length - 1 && (r -= p[k]) > 0) k++;
  const o = ch.outcomes[k], deaths: Death[] = [], fx: FxContext = { state, army: ctx.army, region: ctx.region, faction: ctx.faction, subject: ('subject' in ctx ? ctx.subject : undefined) ?? subjectFor(state, def.id), rng, deaths };
  const text = fillText(state, o.text, fx), notes = applyFx(fx, o.fx); return { text, notes, deaths, outcome: k };
}

/**
 * Optional monthly upkeep for the wagon party: illness drains, rest and the Medic help, empty supplies cause dysentery.
 * Call once per player turn with the party's army. Push an epitaph pending for each death.
 */
export function tickParty(state: CampaignState, rng: RNG, o: { army?: string | Army | null; resting?: boolean; attrition?: number } = {}): { notes: string[]; deaths: Death[] } {
  const army = armyOf(state, o.army), notes: string[] = [], deaths: Death[] = [], ctx: FxContext = { state, army, rng, deaths }, medic = living(state).some(p => p.role === 'Medic' && !p.ailment), hungry = !!army && army.supplies < 15, k = Math.max(0, 1 + (o.attrition ?? 0));
  for (const m of living(state)) {
    if (m.ailment) {
      m.health = Math.round(clamp(m.health - rng.range(4, 15) * k * (hungry ? 1.5 : 1), 0, 100));
      if (m.health <= 0) notes.push(kill(ctx, m, m.ailment));
      else if (rng.chance(.34 + (medic ? .16 : 0) + (o.resting ? .25 : 0))) { notes.push(`${m.name} has recovered from ${m.ailment}.`); m.ailment = null; m.health = Math.min(100, m.health + 12); }
    } else if (hungry && rng.chance(.22 * k)) { m.ailment = 'dysentery'; m.health = Math.max(1, m.health - 15); notes.push(`${m.name} has dysentery.`); }
    else m.health = Math.min(100, m.health + (o.resting ? 16 : hungry ? 0 : 8));
  }
  return { notes, deaths };
}
