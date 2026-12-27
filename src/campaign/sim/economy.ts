/** Money, food, growth, order, construction, recruitment, research, supplies. */
import type { Army, ChainId, FactionId, Mods, RegionState, TurnReport, UnitDef, Vec2 } from '@/core/types';
import { clamp } from '@/core/math';
import { CHAINS, CHAIN, levelName } from '@/data/buildings';
import { FACTION } from '@/data/factions';
import { REGION } from '@/data/regions';
import { TECH, TECHS } from '@/data/techs';
import { UNIT, rosterOf } from '@/data/units';
import { GARRISON_CAP, POP_CAP, POP_NEED, militia, num, type Core } from './core';
import { cellOf } from './nav';
import { DESERT_NOTES, REBEL_NAMES, REBEL_TEXT, RESEARCH_IDLE } from './flavor';

export const AGENT_MP = 22, TAX = [0, .6, 1, 1.35], TAX_ORDER = [14, 7, 0, -14], TAX_NAME = ['none', 'low', 'normal', 'punitive'], GROCERY_PRICE = 3;
const foodSeason = (m: number) => m >= 6 && m <= 9 ? 1.25 : m === 11 || m <= 1 ? .75 : 1;
export const foodCap = (S: Core, f: FactionId) => 600 + S.regionsOf(f).length * 150;

export function regionIncome(S: Core, r: RegionState, fm: Mods): number {
  const d = REGION[r.id], L = r.buildings.main ?? 1, local = S.regionMods(r);
  const v = (d.wealth * .7 * (.7 + .3 * clamp(r.pop / POP_CAP[L])) + (local.incomeFlat ?? 0) * .85) * (.4 + .6 * clamp(r.order / 60)) * TAX[r.tax] * (1 - Math.min(.7, r.damage / 130)) * Math.max(0, 1 + (fm.incomePct ?? 0));
  return S.besieger(r.id) ? v * .2 : v;
}
export function tradeValue(S: Core, a: FactionId, b: FactionId, m: Mods) {
  const base = (f: FactionId) => { let s = 0; for (const r of S.regionsOf(f)) s += REGION[r.id].wealth * .6 + (r.buildings.market ?? 0) * 70; return s; }; const at = S.f(a).timedMods.some(t => t.until > S.state.turn && (t.mods.incomePct ?? 0) <= -5) ? 0 : 1;
  return Math.min(320, 25 + .11 * Math.sqrt(base(a) * base(b))) * Math.max(.2, 1 + (m.tradePct ?? 0)) * at;
}
export function upkeepOf(S: Core, f: FactionId, m: Mods) {
  let army = 0, town = 0; for (const a of S.armiesOf(f)) if (!a.horde) { const am = S.armyMods(a, m); let s = 0; for (const u of a.units) s += UNIT[u.def]?.upkeep ?? 0; army += s * Math.max(.3, 1 + (am.upkeepPct ?? 0)) * (a.stance === 'camp' ? .85 : 1); }
  for (const r of S.regionsOf(f)) for (const u of r.garrison) if (!militia(u)) town += (UNIT[u.def]?.upkeep ?? 0) * .4 * Math.max(.3, 1 + (m.upkeepPct ?? 0)); return { army, town };
}
/** Exactly what the next economy tick will pay out, so the HUD forecast is honest. */
export function report(S: Core, f: FactionId, m = S.mods(f)): TurnReport {
  const rs = S.regionsOf(f), st = S.f(f), income: TurnReport['income'] = [], food: TurnReport['food'] = [], notes: string[] = [];
  let gross = 0; for (const r of rs) gross += regionIncome(S, r, m); income.push({ label: 'Taxes and commerce', v: Math.round(gross) }); if (m.incomeFlat) income.push({ label: 'Odd jobs', v: Math.round(m.incomeFlat) });
  for (const o in st.relations) if (st.relations[o as FactionId]!.trade && S.f(o as FactionId).alive) income.push({ label: `Trade with ${FACTION[o as FactionId].short}`, v: Math.round(tradeValue(S, f, o as FactionId, m)) });
  for (const o in st.relations) { const t = st.relations[o as FactionId]!.treaty; if (t === 'vassal') income.push({ label: `Tribute from ${FACTION[o as FactionId].short}`, v: Math.round(S.regionsOf(o as FactionId).length * 60) }); else if (t === 'overlord') income.push({ label: `Tribute to ${FACTION[o as FactionId].short}`, v: -rs.length * 60 }); }
  const sprawl = Math.min(.5, Math.max(0, rs.length - 8) * .024); if (sprawl) income.push({ label: 'Mileage reimbursement (sprawl)', v: -Math.round(gross * sprawl) });
  const up = upkeepOf(S, f, m); if (up.army) income.push({ label: 'Army upkeep', v: -Math.round(up.army) }); let blocks = 0; for (const r of rs) for (const c in r.buildings) blocks += r.buildings[c as ChainId]!; if (blocks) income.push({ label: 'Building maintenance', v: -blocks * 14 }); if (up.town) income.push({ label: 'Garrison upkeep', v: -Math.round(up.town) });
  const season = foodSeason(S.state.month); let grown = 0, eaten = 0, camp = 0;
  for (const r of rs) { const loc = S.regionMods(r); grown += (REGION[r.id].food * .55 * season + (loc.foodFlat ?? 0)) * (1 - Math.min(.7, r.damage / 130)); eaten += r.pop * .28; camp += r.garrison.length; }
  let mouths = 0; for (const a of S.armiesOf(f)) if (!a.horde) mouths += a.units.length * 4; mouths += camp;
  food.push({ label: 'Farms and pantries', v: Math.round(grown * Math.max(.2, 1 + (m.foodPct ?? 0))) }); if (m.foodFlat) food.push({ label: 'Foraging', v: Math.round(m.foodFlat) }); food.push({ label: 'Civilians, who eat', v: -Math.round(eaten) }); if (mouths) food.push({ label: 'Army snacks', v: -Math.round(mouths * (f === 'highcmd' ? 1.25 : 1)) });
  const net = food.reduce((s, x) => s + x.v, 0), short = -(st.food + net); if (short > 0) income.push({ label: 'Emergency groceries', v: -Math.round(short * GROCERY_PRICE) });
  if (st.food + net < 60 && net < 0) notes.push(short > 0 ? 'The pantry is empty. Groceries are being bought at resort prices.' : 'The pantry is nearly bare.');
  for (const r of rs) if (r.order < 30) notes.push(`${S.townName(r.id)} is restless (order ${Math.round(r.order)}).`); if (!st.research) notes.push(RESEARCH_IDLE);
  return { income, food, notes };
}
export const total = (l: { v: number }[]) => l.reduce((s, x) => s + x.v, 0);

export function researchRate(S: Core, f: FactionId, m = S.mods(f)) { const rs = S.regionsOf(f); return (5 + 1.1 * Math.min(12, rs.length) + rs.filter(r => (r.buildings.main ?? 1) >= 3).length) * Math.max(.2, 1 + (m.researchPct ?? 0)); }

/** Everything that happens to a faction when its month begins. Returns the report that was applied. */
export function beginTurn(S: Core, f: FactionId): TurnReport {
  const s = S.f(f), st = S.state, m = S.mods(f), rep = report(S, f, m), wild = f === 'wild';
  if (!wild) {
    const net = total(rep.food), cash = total(rep.income), before = s.scrip; let famine = false;
    s.food = Math.min(foodCap(S, f), s.food + net); s.scrip += cash; if (s.food < 0) { s.food = 0; famine = before + cash < 0; }
    if (s.scrip < 0) { const broke = -s.scrip; s.scrip = 0; for (const a of S.armiesOf(f)) a.morale = Math.max(5, a.morale - 12); if (broke > 150) desert(S, f, broke, rep.notes); }
    if (famine) { rep.notes.push('There is no food and no money for food. Tempers are short.'); for (const r of S.regionsOf(f)) { r.order = Math.max(0, r.order - 8); r.pop = Math.max(2, r.pop * .97); } for (const a of S.armiesOf(f)) a.supplies = Math.max(0, a.supplies - 25); }
    s.clout = clamp(s.clout + 2 + (m.cloutFlat ?? 0) - Math.max(0, s.clout - 80) * .05, 0, 200); if (f === st.player) S.stat('scripEarned', Math.max(0, cash));
    mechanicTick(S, f, net); research(S, f, m);
  }
  for (const r of S.regionsOf(f)) regionTick(S, r, m, rep);
  for (const a of S.armiesOf(f)) armyTick(S, a, m, rep); for (const c of Object.values(st.chars)) if (c.role === 'agent' && c.faction === f && c.alive) c.mp = AGENT_MP;
  s.timedMods = s.timedMods.filter(t => t.until > st.turn); refreshPool(S, f); return rep;
}
function desert(S: Core, f: FactionId, owed: number, notes: string[]) {
  for (const a of S.armiesOf(f).sort((x, y) => y.units.length - x.units.length)) while (owed > 0 && a.units.length > 1) { const i = a.units.reduce((b, u, k) => k && UNIT[u.def].upkeep > (UNIT[a.units[b].def].upkeep || 0) * (b ? 1 : 0) ? k : b, 1), u = a.units.splice(i, 1)[0]; owed -= UNIT[u.def].upkeep * 6; const t = `${UNIT[u.def].name} quit ${a.name} over unpaid wages.`; notes.push(t); if (f === S.player) S.log('economy', t, a.pos, f, true); if (owed > 0 && a.units.length <= 1) break; }
}
/** Per-turn half of each faction's unique meter. Battle, build and capture hooks live where those things happen. */
function mechanicTick(S: Core, f: FactionId, foodNet: number) {
  const rs = S.regionsOf(f), st = S.state, foes = Object.values(st.armies).filter(a => !a.horde ? S.atWar(a.faction, f) : a.faction !== f), intruders = foes.filter(a => S.ownerAt(a.pos) === f).length, m0 = S.f(f).meter, wars = Object.entries(S.f(f).relations).filter(([k, r]) => k !== 'wild' && r!.treaty === 'war' && S.f(k as FactionId).alive).length; const avgTax = rs.length ? rs.reduce((t, r) => t + r.tax, 0) / rs.length : 2;
  S.meter(f, (50 - m0) * .07); // everything regresses to the mean, especially vibes
  switch (f) {
    case 'deseret': S.meter(f, clamp(foodNet / 30, -5, 2.6)); for (const r of rs) if (S.besieger(r.id)) S.meter(f, -4); break;
    case 'chaz': S.meter(f, avgTax < 1.5 ? 2.5 : avgTax > 2.2 ? -7 : -1); S.meter(f, Math.min(3, rs.filter(r => r.buildings.culture).length * .8)); if (rs.length > 10) S.meter(f, -(rs.length - 10) * .7); break;
    case 'dads': S.meter(f, Math.min(4, rs.filter(r => r.order > 70).length * .7)); S.meter(f, -3 * intruders); if (st.month >= 6 && st.month <= 8) S.meter(f, -4); break;
    case 'stumptown': { S.meter(f, 2.5); const most = Object.keys(FACTION).filter(x => x !== 'wild').every(x => x === f || S.regionsOf(x as FactionId).length < rs.length); if (most) S.meter(f, -6); break; }
    case 'tech': S.meter(f, Number(st.flags['grew:tech'] ?? 0) >= st.turn - 1 ? 0 : -3); break;
    case 'bigsky': { const foreign = Object.values(st.armies).filter(a => a.faction !== f && !a.inside && S.ownerAt(a.pos) === f).length, treaties = Object.values(S.f(f).relations).filter(r => r!.trade || ['nap', 'alliance', 'vassal', 'overlord'].includes(r!.treaty)).length; S.meter(f, avgTax < 1.5 ? 3 : avgTax > 2.2 ? -4 : 0); S.meter(f, foreign ? -Math.min(3, foreign) : 3); S.meter(f, -1.5 * treaties); break; }
    case 'highcmd': S.meter(f, wars ? -2.5 * wars : 2.5); if (rs.some(r => REGION[r.id].resource === 'weed' || REGION[r.id].resource === 'snow')) S.meter(f, 1.5); S.meter(f, -3 * S.armiesOf(f).filter(a => a.stance === 'forcedMarch').length); break;
    case 'house': S.meter(f, S.rng.range(-13, 13) ); for (const r of rs) if (S.besieger(r.id)) S.meter(f, -5); break;
  }
}
function research(S: Core, f: FactionId, m: Mods) {
  const s = S.f(f); if (!s.research) return; const t = TECH[s.research.id]; if (!t) { s.research = null; return; }
  s.research.progress += researchRate(S, f, m); if (s.research.progress < t.cost) return;
  s.techs.push(t.id); s.research = null; if (f === 'tech') S.meter(f, 8);
  if (f === S.player) { S.emit({ t: 'tech', id: t.id }); S.log('info', `Discovered ${t.name}. ${t.blurb}`, undefined, f); }
}
export const techOk = (S: Core, f: FactionId, id: string) => { const t = TECH[id], s = S.f(f); return !!t && !s.techs.includes(id) && t.req.every(r => s.techs.includes(r)); };
export const techsOpen = (S: Core, f: FactionId) => TECHS.filter(t => techOk(S, f, t.id));

/* ───────── regions ───────── */
export function orderTarget(S: Core, r: RegionState, m: Mods): number {
  const st = S.state, loc = S.regionMods(r), n = S.regionsOf(r.owner).length, conq = Number(st.flags['conq:' + r.id] ?? -99), inside = S.insideOf(r.id).filter(a => a.faction === r.owner);
  let t = 54 + TAX_ORDER[r.tax] + (loc.orderFlat ?? 0) + (m.orderFlat ?? 0) + Math.min(10, r.garrison.length * 1.6) - Math.max(0, 26 - (st.turn - conq) * 2.6) - Math.min(14, Math.max(0, n - 9)) - r.damage * .12;
  if (inside.length) { t += 7; for (const a of inside) { const g = a.general && st.chars[a.general]; if (g && g.traits.includes('eldest')) t += 3; } } if (r.owner === 'bigsky') t += [5, 3, -4, -8][r.tax]; if (S.besieger(r.id)) t -= 14; return clamp(t, 0, 100);
}
function regionTick(S: Core, r: RegionState, m: Mods, rep: TurnReport) {
  const st = S.state, wild = r.owner === 'wild', me = r.owner === st.player, sieged = !!S.besieger(r.id), L = r.buildings.main ?? 1, loc = S.regionMods(r);
  if (r.damage > 0) r.damage = Math.max(0, r.damage - (sieged ? 0 : 8));
  // growth
  const stalled = Number(st.flags['review:' + r.id] ?? 0) > st.turn, g = sieged || stalled ? 0 : 1.6 * Math.max(.1, 1 + (m.growthPct ?? 0) + (loc.growthPct ?? 0)) * (r.order > 65 ? 1.25 : r.order < 35 ? .4 : 1) * (1 - Math.pow(clamp(r.pop / POP_CAP[L]), 3));
  r.growth = Math.round(g * 100) / 100; r.pop = Math.min(POP_CAP[L], r.pop * (1 + g / 100) + g * .15);
  if (wild) { if (!sieged && r.garrison.length < 3 + L * 2 && S.rng.chance(.2)) r.garrison.push(S.unit(S.rng.pick(['squatters', 'karens', 'raccoons', 'garden_archers']), S.rng.range(.7, 1))); for (const u of r.garrison) heal(S, u, .06); r.order = 50; return; }
  // order
  r.order = clamp(r.order + clamp((orderTarget(S, r, m) - r.order) * .3, -9, 7), 0, 100);
  if (r.order < 20 && !sieged && Number(st.flags['reb:' + r.id] ?? 0) <= st.turn && S.rng.chance(.3 + (20 - r.order) * .02)) rebel(S, r);
  // militia and healing
  if (!sieged) { const mil = r.garrison.filter(militia).length; if (mil < S.baseGarrison(r) && r.order > 25 && S.rng.chance(.6)) r.garrison.push(S.unit(S.militiaType(r.owner, r.id), 1, 0, 'm')); for (const u of r.garrison) heal(S, u, .12); }
  else { const siege = S.besieger(r.id)!; if (siege.siegeTurns >= 2) for (const u of r.garrison) u.count = Math.max(1, Math.round(u.count * .92)); }
  // construction
  if (r.queue && !sieged && --r.queue.turns <= 0) finishBuilding(S, r);
  // recruitment
  if (!sieged) { let slots = recruitSlots(S, r); for (const q of r.recruit) if (slots-- > 0) q.turns--; for (const q of r.recruit.filter(q => q.turns <= 0)) { if (r.garrison.length >= GARRISON_CAP) { q.turns = 1; continue; } r.recruit.splice(r.recruit.indexOf(q), 1); const b = r.buildings.barracks ?? 0; r.garrison.push(S.unit(q.unit, 1, b >= 3 ? 2 : b >= 2 ? 1 : 0)); if (me) { S.emit({ t: 'recruited', region: r.id, unit: q.unit }); rep.notes.push(`${UNIT[q.unit].name} reported for duty in ${S.townName(r.id)}.`); } } }
}
export function heal(S: Core, u: { def: string; count: number }, k: number) { const n = UNIT[u.def]?.count ?? u.count; if (u.count < n) u.count = Math.min(n, u.count + (n <= 12 ? (S.rng.chance(k * n) ? 1 : 0) : Math.max(1, Math.round(n * k)))); }
export function finishBuilding(S: Core, r: RegionState) {
  const c = r.queue!.chain; r.queue = null; const lvl = (r.buildings[c] ?? 0) + 1; r.buildings[c] = lvl; if (r.owner === 'dads') S.meter('dads', 5); if (r.owner === 'deseret' && c === 'farm') S.meter('deseret', 8); if (r.owner === 'chaz' && c === 'culture') S.meter('chaz', 4);
  if (r.owner === S.player) { S.emit({ t: 'built', region: r.id, chain: c, level: lvl }); S.log('city', `${S.townName(r.id)} finished building: ${levelName(c, lvl, r.owner)}.`, S.rpos(r.id), r.owner); S.stat('built'); }
}
export function rebel(S: Core, r: RegionState) {
  const at = S.spot(S.rpos(r.id), 3.6), L = r.buildings.main ?? 1, late = Math.min(3, S.state.turn / 18 | 0), units = []; for (let i = 0; i < 2 + L + late; i++) units.push(S.unit(S.rng.pick(['squatters', 'squatters', 'karens', 'garden_archers', 'raccoons']), S.rng.range(.75, 1)));
  const a = S.army('wild', at, units, null, { name: S.rng.pick(REBEL_NAMES) }); r.order = 34; S.state.flags['reb:' + r.id] = S.state.turn + 6; S.state.flags['rebel:' + a.id] = r.id;
  S.log('war', `${S.townName(r.id)} ${S.rng.pick(REBEL_TEXT)}.`, at, r.owner, r.owner === S.player);
}
export const recruitSlots = (S: Core, r: RegionState) => 1 + (S.regionMods(r).recruitSlots ?? 0);

export function recruitCost(S: Core, r: RegionState, u: UnitDef, m: Mods) { let k = 1 + (m.recruitCostPct ?? 0) + (S.regionMods(r).recruitCostPct ?? 0); for (const a of S.insideOf(r.id)) if (a.general) k += Math.min(0, S.generalMods(S.state.chars[a.general]).recruitCostPct ?? 0); return Math.round(u.cost * Math.max(.5, k) / 5) * 5; }
export function recruitable(S: Core, region: string): { def: UnitDef; ok: boolean; reason?: string; cost: number; turns: number }[] {
  const r = S.state.regions[region]; if (!r) return []; const f = r.owner, m = S.mods(f), s = S.f(f), full = r.recruit.length >= recruitSlots(S, r) + 3, sieged = !!S.besieger(region);
  return rosterOf(f).sort((a, b) => a.tier - b.tier || a.cost - b.cost).map(def => {
    const cost = recruitCost(S, r, def, m), have = r.buildings[def.req.chain] ?? 0; let reason: string | undefined;
    if (have < def.req.level) reason = `Needs ${levelName(def.req.chain, def.req.level, f)}`; else if (sieged) reason = 'Nobody can get through the siege'; else if (full) reason = 'The recruiting line is out the door'; else if (r.garrison.length + r.recruit.length >= GARRISON_CAP) reason = 'The barracks are full'; else if (r.order < 15) reason = 'Nobody here will sign anything'; else if (s.scrip < cost) reason = 'Not enough scrip';
    return { def, ok: !reason, reason, cost, turns: def.tier <= 2 ? 1 : def.tier === 3 ? 2 : 3 };
  });
}
export function buildable(S: Core, region: string): { chain: ChainId; level: number; cost: number; turns: number; ok: boolean; reason?: string }[] {
  const r = S.state.regions[region]; if (!r) return []; const f = r.owner, m = S.mods(f), s = S.f(f), main = r.buildings.main ?? 1, used = Object.keys(r.buildings).filter(c => c !== 'main' && r.buildings[c as ChainId]).length, out: ReturnType<typeof buildable> = [];
  for (const c of CHAINS) {
    const level = (r.buildings[c.id] ?? 0) + 1, L = CHAIN[c.id].levels[level - 1]; if (!L) continue; const cost = Math.round(L.cost * Math.max(.4, 1 + (m.buildCostPct ?? 0)) / 10) * 10; let reason: string | undefined;
    if (r.queue) reason = 'The crew is already busy (one person working, five watching)'; else if (S.besieger(region)) reason = 'Hard to pour concrete during a siege'; else if (c.id === 'main' && r.pop < POP_NEED[level]) reason = `Needs ${POP_NEED[level]}k people`; else if (c.id !== 'main' && level > main) reason = `Needs a bigger settlement (${levelName('main', level, f)})`; else if (c.id !== 'main' && level === 1 && used >= main + 2) reason = 'No free lots. Upgrade the settlement or demolish something'; else if (s.scrip < cost) reason = 'Not enough scrip';
    out.push({ chain: c.id, level, cost, turns: L.turns, ok: !reason, reason });
  }
  return out;
}

/* ───────── armies ───────── */
function armyTick(S: Core, a: Army, m: Mods, rep: TurnReport) {
  const st = S.state, am = S.armyMods(a, m), me = a.faction === st.player, land = S.ownerAt(a.pos), home = !!land && S.friends(land, a.faction), att = Math.max(.15, 1 + (am.attritionPct ?? 0));
  const c = cellOf(a.pos.x, a.pos.z), hard = 1 + (S.season === 2 && S.nav.elev[c] > 1500 ? .7 : 0) + (S.nav.terrain[c] === 3 && st.month >= 5 && st.month <= 8 ? .35 : 0);
  if (a.faction === 'wild' || a.horde) { a.supplies = 100; a.morale = Math.min(80, a.morale + 5); for (const u of a.units) heal(S, u, .03); }
  else if (home || a.inside) { a.supplies = Math.min(100, a.supplies + (a.inside ? 45 : 28)); a.morale = clamp(a.morale + (a.inside ? 8 : 5) + (a.stance === 'camp' ? 5 : 0), 0, 100); if (!a.sieging) { let k = a.inside ? .16 : .08; if (a.stance === 'camp') k += .06; if (a.faction === 'chaz') k += .05; if (a.units.some(u => UNIT[u.def]?.traits.includes('medic'))) k += .04; if (S.f(a.faction).food <= 0) k *= .3; for (const u of a.units) heal(S, u, k); } }
  else {
    const d = a.stance === 'forage' ? 3 : a.stance === 'camp' ? 8 : a.stance === 'forcedMarch' ? 18 : 12; a.supplies = Math.max(0, a.supplies - d * att * hard); a.morale = clamp(a.morale + (a.supplies < 25 ? -7 : a.morale < 60 ? 2 : -1), 0, 100);
    if (a.supplies < 20) { const k = (a.supplies <= 0 ? .085 : .03) * att * hard; let lost = 0; for (const u of a.units) { const n = Math.min(u.count - 1, Math.round(u.count * k * S.rng.range(.5, 1.5))); u.count -= n; lost += n; } if (me && lost > 0) { const t = `${a.name} lost ${lost} to hunger and worse. ${S.rng.pick(DESERT_NOTES)}`; rep.notes.push(t); S.log('army', t, a.pos, a.faction, true); } }
  }
  if (a.stance === 'forcedMarch') a.morale = Math.max(5, a.morale - 4); a.mpMax = S.mpMaxOf(a, am); a.mp = a.mpMax;
  if (Number(st.flags.powder ?? 0) >= st.turn && isMountain(S, a.pos)) { const by = st.flags.powderBy as FactionId; if (S.atWar(by, a.faction)) a.mp *= .5; else if (by === a.faction) a.mp *= 1.5; }
  if (st.flags['slow:' + a.id] != null) { if (Number(st.flags['slow:' + a.id]) === st.turn) a.mp *= .4; delete st.flags['slow:' + a.id]; }
  const g = a.general ? st.chars[a.general] : null; if (g && a.supplies > 0) S.giveXp(g, 6);
}
export const isMountain = (S: Core, p: Vec2) => { const c = cellOf(p.x, p.z), r = S.regionAt(p.x, p.z); return S.nav.elev[c] > 1700 || S.nav.terrain[c] === 6 || (!!r && REGION[r].biome === 'alpine'); };
export function refreshPool(S: Core, f: FactionId) { if (f === 'wild') return; const s = S.f(f); if (s.pool.length < 3 || (s.pool.length < 5 && S.state.turn % 6 === 0)) s.pool.push(S.char(f, 'general', { level: 1 + (S.rng.chance(.3) ? 1 : 0) + (S.state.turn > 25 ? 1 : 0) })); }
export const hireCost = (level: number) => 300 + 150 * level;
