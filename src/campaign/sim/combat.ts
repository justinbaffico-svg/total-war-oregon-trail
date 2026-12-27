/** Turning map collisions into battles, and battles into consequences. */
import type { Army, BattleResult, BattleSetup, Biome, Character, FactionId, Mods, SideSetup, UnitInst, Vec2, Weather } from '@/core/types';
import { elevation, NAV_H, NAV_RIVER, NAV_W } from '@/core/geo';
import { clamp } from '@/core/math';
import { FACTION } from '@/data/factions';
import { REGION, REGION_INDEX } from '@/data/regions';
import { UNIT } from '@/data/units';
import { addMods, num, type Core } from './core';
import { autoResolve, winChance } from './autoresolve';
import { cellOf, dist } from './nav';
import { factionCheck } from './victory';
import { wildUnits } from './setup';
import { BATTLE_WORDS, DEATHS_FIELD } from './flavor';
import { isMountain } from './economy';

const FIELD_MAX = 16;
export const parseId = (id: string) => { const [n, att, def, region] = id.split('|'); return { n, att, def: def || null, region: region || null }; };

function weather(S: Core, p: Vec2, biome: Biome): Weather {
  const m = S.state.month, r = S.rng.next(), cold = m === 11 || m <= 1, el = S.nav.elev[cellOf(p.x, p.z)];
  if (Number(S.state.flags.powder ?? 0) >= S.state.turn && isMountain(S, p)) return 'snow'; if ((cold || m === 10 || m === 2) && el > (cold ? 900 : 1500) && r < .55) return 'snow';
  if ((biome === 'rainforest' || biome === 'coast') && r < (m >= 5 && m <= 8 ? .15 : .55)) return r < .1 ? 'fog' : 'rain'; if (m >= 6 && m <= 8 && (biome === 'forest' || biome === 'rainforest') && r > .72) return 'smoke';
  if ((biome === 'playa' || biome === 'desert' || biome === 'sagebrush') && r < .22) return 'dust'; return r < .1 ? 'rain' : r < .15 ? 'fog' : 'clear';
}
function nearRiver(S: Core, p: Vec2) { const x = p.x * 2 | 0, z = p.z * 2 | 0; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const X = x + i, Z = z + j; if (X >= 0 && Z >= 0 && X < NAV_W && Z < NAV_H && S.geo.nav[Z * NAV_W + X] & NAV_RIVER) return true; } return false; }

export interface Clash { att: Army; def?: Army; region?: string; ambush?: boolean }
export function makeSetup(S: Core, c: Clash, final = true): BattleSetup {
  const st = S.state, at = c.region ? S.rpos(c.region) : { x: c.def!.pos.x, z: c.def!.pos.z }, region = c.region ?? S.regionAt(at.x, at.z) ?? 'burns', rd = REGION[region], r = st.regions[region], defF = c.region ? r.owner : c.def!.faction;
  const cell = cellOf(at.x, at.z), terr = S.nav.terrain[cell]; let biome: Biome = rd.biome; if (!c.region) { if (terr === 6) biome = 'alpine'; else if (terr === 4 && (biome === 'plains' || biome === 'farmland' || biome === 'sagebrush' || biome === 'desert')) biome = 'forest'; else if (terr === 3 && (biome === 'forest' || biome === 'farmland')) biome = 'desert'; }
  const strongest = (us: UnitInst[], keep = 0) => us.length <= FIELD_MAX ? us : [...us.slice(0, keep), ...us.slice(keep).map((u, i) => ({ u, i, p: S.unitPower(u) })).sort((a, b) => b.p - a.p).slice(0, FIELD_MAX - keep).sort((a, b) => a.i - b.i).map(x => x.u)];
  const cp = <T,>(x: T): T => JSON.parse(JSON.stringify(x)), side = (f: FactionId, name: string, g: Character | null, us: UnitInst[], mods: Mods, morale: number): SideSetup => ({ faction: f, name, general: g?.alive ? cp(g) : null, units: cp(us), mods: tidy(mods), morale: Math.round(morale), isPlayer: f === st.player });
  const chr = (a: Army) => a.general ? st.chars[a.general] ?? null : null, am = S.armyMods(c.att); if (c.ambush) addMods(am, { moralePct: .1, chargePct: .25, meleeAtkPct: .08 }); const attacker = side(c.att.faction, c.att.name, chr(c.att), strongest(c.att.units, 1), am, c.att.morale);
  let defender: SideSetup;
  if (c.region) {
    const inside = S.insideOf(c.region).sort((a, b) => S.armyStrength(b) - S.armyStrength(a)), lead = inside[0], dm = lead ? S.armyMods(lead) : S.mods(defF), g = (S.regionMods(r).garrisonPct ?? 0) + (dm.garrisonPct ?? 0); addMods(dm, { meleeDefPct: .3 * g, moralePct: .12 * g, hpPct: .15 * g }); const siege = S.besieger(c.region);
    defender = side(defF, lead ? lead.name : `${rd.name} Garrison`, lead ? chr(lead) : null, strongest([...inside.flatMap(a => a.units), ...r.garrison], lead ? 1 : 0), dm, clamp((lead ? lead.morale : 45 + r.order * .4) - (siege ? siege.siegeTurns * 6 : 0), 10, 100));
  } else { const dm = S.armyMods(c.def!); defender = side(defF, c.def!.name, chr(c.def!), strongest(c.def!.units, 1), dm, c.def!.morale); }
  const ps = c.att.faction === st.player ? 0 : defF === st.player ? 1 : null, sieged = c.region ? { walls: Math.min(3, r.buildings.walls ?? 0) as 0 | 1 | 2 | 3, size: (r.buildings.main ?? 1) as 1 | 2 | 3 | 4, arch: FACTION[defF].arch, ...(rd.landmark ? { landmark: rd.landmark } : {}) } : null;
  return { id: `${final ? S.id('b') : 'est'}|${c.att.id}|${c.region ? '' : c.def!.id}|${c.region ?? ''}`, seed: final ? S.rng.int(1, 2 ** 31 - 1) : 12345 + st.turn * 77 + (cell % 999), sides: [attacker, defender], region, at, biome, elevation: Math.round(elevation(S.geo, at.x, at.z)), month: st.month, weather: final ? weather(S, at, biome) : 'clear', hour: final ? S.rng.pick([7, 9, 11, 14, 16, 18, 19]) : 12, river: !c.region && nearRiver(S, at), siege: sieged, playerSide: ps, difficulty: st.difficulty };
}
const tidy = (m: Mods): Mods => { const o: Mods = {}; for (const k in m) { const v = Math.round(m[k as keyof Mods]! * 1e4) / 1e4; if (v) o[k as keyof Mods] = v; } return o; };
/** quick look before leaping: attacker win chance */
export const estimate = (S: Core, c: Clash, runs = 5) => winChance(makeSetup(S, c, false), runs);

/** Fight it now, or put it to the player. */
export function clash(S: Core, c: Clash) {
  const st = S.state, r = c.region ? st.regions[c.region] : null;
  if (r && !r.garrison.length && !S.insideOf(c.region!).length) { capture(S, c.region!, c.att); return; }
  if (!c.att.units.length) { S.removeArmy(c.att, 'destroyed'); return; } if (c.def && !c.def.units.length) { S.removeArmy(c.def, 'destroyed'); return; }
  c.att.path = null; const setup = makeSetup(S, c), defF = setup.sides[1].faction;
  if (c.att.faction === 'highcmd' || defF === 'highcmd') S.meter('highcmd', -1); if (c.att.faction === 'deseret' && S.ownerAt(setup.at) !== 'deseret') S.meter('deseret', -3);
  if (setup.playerSide === null) { applyBattle(S, setup, autoResolve(setup)); return; }
  const p0 = winChance(setup, 14), odds = setup.playerSide === 0 ? p0 : 1 - p0, fled = c.def && Number(st.flags['fled:' + c.def.id] ?? 0) === st.turn;
  st.pending.push({ kind: 'battle', setup, canRetreat: setup.playerSide === 0 ? !c.ambush : !c.region && !fled && !c.ambush, odds });
}
export function playerRetreat(S: Core, setup: BattleSetup) {
  const st = S.state, x = parseId(setup.id), mine = st.armies[setup.playerSide === 0 ? x.att : x.def ?? '']; if (!mine) return 'Nobody was there to retreat, which counts.';
  if (setup.playerSide === 0) { if (x.region) { startSiege(S, mine, x.region); return `${mine.name} settles in around ${S.townName(x.region)} with lawn chairs. The siege begins.`; } mine.morale = Math.max(5, mine.morale - 5); mine.mp = 0; return `${mine.name} remembers something urgent in the other direction.`; }
  for (const u of mine.units) u.count = Math.max(1, Math.round(u.count * .95)); mine.morale = Math.max(5, mine.morale - 15); st.flags['fled:' + mine.id] = st.turn; retreat(S, mine, st.armies[x.att]?.pos ?? mine.pos, 7); return `${mine.name} withdraws in good order, mostly.`;
}
export function startSiege(S: Core, a: Army, region: string, quiet = false) {
  if (a.sieging === region) return; const was = S.besieger(region); if (was && was !== a && was.faction !== a.faction && S.atWar(was.faction, a.faction)) return; a.sieging = region; a.siegeTurns = 0; a.path = null; a.mp = 0; S.emit({ t: 'siegeStart', army: a.id, region }); const o = S.state.regions[region].owner;
  if (!quiet && (a.faction === S.player || o === S.player || S.visible(a.pos.x, a.pos.z))) S.log('war', `${a.name} is besieging ${S.townName(region)}.`, S.rpos(region), a.faction, o === S.player && a.faction !== S.player);
}
/** Fall back toward friendly land. Returns false if there was nowhere to go. */
export function retreat(S: Core, a: Army, from: Vec2, d = 8): boolean {
  a.sieging = null; a.siegeTurns = 0; a.path = null; const start = { ...a.pos }, home = S.nearestOwn(a.pos, a.faction, a.inside ?? undefined, true); a.inside = null; let path: Vec2[] | null = null;
  if (home) { const p = S.nav.pathToRegion(a.pos, REGION_INDEX[home], S.season); if (p) { let i = 1; while (i < p.pts.length - 1 && dist(p.pts[i], start) < d) i++; const e = p.pts[i]; if (dist(e, from) > dist(start, from) - 1 || dist(e, from) > 4) { path = p.pts.slice(0, i + 1); if (dist(e, S.rpos(home)) < 1.5 && S.state.regions[home].owner === a.faction) { a.inside = home; path.push(S.rpos(home)); } } } }
  if (!path) { const e = S.spot(a.pos, Math.min(d, 6), Math.atan2(a.pos.x - from.x, a.pos.z - from.z)); path = [start, e]; }
  const e = path[path.length - 1]; a.pos = { x: e.x, z: e.z }; a.mp = 0; S.emit({ t: 'armyMove', army: a.id, path, faction: a.faction }); return true;
}

/** Apply a finished battle, real or auto. Tolerates sloppy results: unknown uids are ignored, counts are clamped. */
export function applyBattle(S: Core, setup: BattleSetup, res: BattleResult) {
  const st = S.state, x = parseId(setup.id), att = st.armies[x.att], region = x.region, town = region ? st.regions[region] : null, defs = region ? S.insideOf(region) : [st.armies[x.def ?? '']].filter(Boolean), win = res.winner === 0 ? 0 : 1, wF = setup.sides[win].faction, lF = setup.sides[win ? 0 : 1].faction;
  const where: Record<string, UnitInst[]> = {}; for (const a of [att, ...defs]) if (a) for (const u of a.units) where[u.uid] = a.units; if (town) for (const u of town.garrison) where[u.uid] = town.garrison;
  const kills = [0, 0], lost = [0, 0];
  res.sides.forEach((sr, s) => { const frac = sr.units.length ? sr.units.reduce((t, u) => t + (u.kills || 0), 0) / sr.units.length : 0;
    for (const ur of sr.units) { const list = where[ur.uid], u = list?.find(v => v.uid === ur.uid); if (!u) continue; const rem = Number.isFinite(ur.remaining) ? clamp(Math.round(ur.remaining), 0, u.count) : u.count; lost[s] += u.count - rem; kills[s] += ur.kills || 0; const full = UNIT[u.def].count; u.count = rem;
      if (rem < Math.max(1, full * .07)) { list.splice(list.indexOf(u), 1); continue; } if ((ur.kills || 0) > frac && S.rng.chance(.75) || (s === win && S.rng.chance(.3))) u.xp = Math.min(9, u.xp + 1); } });
  const me = setup.playerSide; if (me !== null) { S.stat(win === me ? 'battlesWon' : 'battlesLost'); S.stat('kills', lost[me ? 0 : 1]); S.stat('losses', lost[me]); if (res.heroKills) S.stat('heroKills', res.heroKills); }
  const text = (`${setup.sides[win].name} ${S.rng.pick(BATTLE_WORDS)} ${setup.sides[win ? 0 : 1].name} ${region ? (defs.length ? `at ${S.townName(region)}` : '') : `near ${S.townName(setup.region)}`}. Losses: ${num(lost[win])} against ${num(lost[win ? 0 : 1])}.`).replace(/ +\./, '.');
  S.emit({ t: 'battle', at: { ...setup.at }, attacker: setup.sides[0].faction, defender: setup.sides[1].faction, winner: win, text, ...(region ? { region } : {}) }); if (me !== null || S.visible(setup.at.x, setup.at.z)) S.log('war', text, setup.at, wF);
  // meters, clout, reputation
  const p0 = S.power(setup.sides[win].units), p1 = S.power(setup.sides[win ? 0 : 1].units), underdog = p0 < p1 * .95, easy = p0 > p1 * 1.6;
  S.f(wF).clout = Math.min(200, S.f(wF).clout + (underdog ? 5 : easy ? 1 : 3)); for (const [f, won] of [[wF, true], [lF, false]] as const) { if (f === 'chaz') S.meter(f, won ? 8 : -9); if (f === 'stumptown') S.meter(f, won ? (underdog ? 9 : easy ? -4 : 1) : 1); if (f === 'tech' && !won) S.meter(f, -8); }
  if (setup.sides[win].units.some(u => UNIT[u.def]?.traits.includes('loot'))) S.f(wF).scrip += Math.round(lost[win ? 0 : 1] * .6);
  S.incident(lF, wF, -4, 'Beat us in a battle', 10);
  // people
  const armyFor = [att, defs.slice().sort((a, b) => S.armyStrength(b) - S.armyStrength(a)).find(a => a.general && a.general === setup.sides[1].general?.id) ?? defs[0]];
  res.sides.forEach((sr, s) => { const a = armyFor[s], g = setup.sides[s].general && st.chars[setup.sides[s].general!.id]; if (!g) return; const doomed = !!a && !a.units.length; if (g.alive && (sr.generalDead || (doomed && s !== win && S.rng.chance(.35)))) killChar(S, g, S.rng.pick(DEATHS_FIELD), a?.pos ?? setup.at); else S.giveXp(g, (s === win ? 55 : 28) * clamp(S.power(setup.sides[s ? 0 : 1].units) / Math.max(1, S.power(setup.sides[s].units)), .3, 2) * (1 + (setup.sides[s].mods.xpPct ?? 0)) + 10); });
  // bodies
  const losers = win === 0 ? defs : [att], victor = win === 0 ? att : defs[0];
  if (win === 0 && region && town && att) for (const u of town.garrison.splice(0)) void u; // the garrison goes home and pretends it was never in the garrison
  for (const a of losers) { if (!a) continue; a.morale = Math.max(5, a.morale - 22); if (a === att && a.inside && a.units.length) { a.mp = 0; continue; } const start = setup.sides[win ? 0 : 1].units.length, frac = S.power(a.units) / Math.max(1, S.power(setup.sides[win ? 0 : 1].units)); if (!a.units.length || (frac < .12 && a.units.length <= Math.max(1, start / 3))) { wipe(S, a); continue; } const from = victor?.pos ?? setup.at; retreat(S, a, a === att && region ? S.rpos(region) : from); if (!a.inside && !S.nearestOwn(a.pos, a.faction, undefined, true) && a.faction !== 'wild' && !a.horde && S.rng.chance(.5)) wipe(S, a); }
  if (victor && st.armies[victor.id]) { victor.morale = Math.min(100, victor.morale + (underdog ? 14 : 8)); if (!victor.units.length) wipe(S, victor); else if (victor === att) { att.mp = Math.min(att.mp, att.mpMax * .25); if (!region && x.def && !st.armies[x.def]) att.pos = { ...att.pos }; } }
  for (const a of win === 0 ? [att] : defs) if (a && st.armies[a.id] && !a.units.length) wipe(S, a);
  if (win === 1 && att && st.armies[att.id]) att.sieging = null;
  if (win === 0 && region && att && st.armies[att.id]) capture(S, region, att); else if (win === 0 && region && town) { town.garrison.push(S.unit(S.militiaType(town.owner), .4, 0, 'm')); }
  factionCheck(S);
}
/** An army ceases to exist. The Wagon Party walks home instead. */
export function wipe(S: Core, a: Army) {
  const st = S.state, party = a.hasParty; const gen = a.general ? st.chars[a.general] : null, at = { ...a.pos }; S.removeArmy(a, 'destroyed'); if (a.faction === st.player || S.visible(at.x, at.z)) S.log('war', `${a.name} is no more.`, at, a.faction, a.faction === st.player);
  if (!party) { if (gen?.alive) { if (gen.role === 'leader' || S.rng.chance(.6)) S.f(a.faction).pool.unshift(gen); else killChar(S, gen, S.rng.pick(DEATHS_FIELD), at); if (gen.alive) delete st.chars[gen.id]; } return; }
  for (const m of st.party) if (m.alive && S.rng.chance(.22)) { m.alive = false; m.health = 0; const cause = S.rng.pick(DEATHS_FIELD); st.pending.push({ kind: 'epitaph', name: m.name, cause, at }); S.log('death', `${m.name} has died of ${cause}.`, at, st.player, true); } else if (m.alive) m.health = Math.max(12, m.health - 30);
  const home = S.nearestOwn(at, a.faction); if (!home) return; const g = gen?.alive ? gen : null, n = S.army(a.faction, S.rpos(home), [S.unit(S.militiaType(a.faction), .5)], g, { name: a.name, inside: home, hasParty: true, morale: 35, supplies: 60, mp: 0 });
  S.log('army', `The survivors walked back to ${S.townName(home)} and would rather not talk about it.`, n.pos, a.faction, true);
}
export function killChar(S: Core, c: Character, cause: string, at: Vec2) {
  if (!c.alive) return; c.alive = false; const st = S.state, mine = c.faction === st.player, led = Object.values(st.armies).filter(a => a.general === c.id); for (const a of led) a.general = null;
  if (mine) { st.pending.push({ kind: 'epitaph', name: c.name, cause, at: { x: at.x, z: at.z } }); S.log('death', `${c.name} has died of ${cause}.`, at, c.faction, true); }
  if (c.role === 'leader') { const h = S.char(c.faction, 'leader', { level: 2, loyalty: 100 }); st.chars[h.id] = h; if (led[0]) led[0].general = h.id; else { delete st.chars[h.id]; S.f(c.faction).pool.unshift(h); } S.log('death', `${h.name} now leads ${FACTION[c.faction].name}, having been standing closest.`, at, c.faction, mine || S.visible(at.x, at.z)); }
}

export function capture(S: Core, region: string, a: Army) {
  const st = S.state, r = st.regions[region], from = r.owner, to = a.faction, me = to === st.player; for (const o of S.insideOf(region)) if (!S.friends(o.faction, to)) retreat(S, o, S.rpos(region), 6); for (const o of Object.values(st.armies)) if (o.sieging === region) { o.sieging = null; o.siegeTurns = 0; }
  r.owner = to; r.garrison = []; r.recruit = []; r.queue = null; r.damage = Math.min(100, r.damage + 14); r.order = from === 'wild' ? 42 : 34; r.tax = 2; st.flags['conq:' + region] = st.turn - (from === 'wild' ? 5 : 0); if ((r.buildings.walls ?? 0) > 0 && S.rng.chance(.35)) { r.buildings.walls!--; if (!r.buildings.walls) delete r.buildings.walls; }
  const p = S.rpos(region); if (dist(a.pos, p) > .05) S.emit({ t: 'armyMove', army: a.id, path: [{ ...a.pos }, { ...p }], faction: to }); a.pos = { ...p }; a.inside = region; a.sieging = null; a.siegeTurns = 0; a.path = null; a.mp = Math.min(a.mp, a.mpMax * .2);
  S.emit({ t: 'regionTaken', region, from, to }); if (to === 'tech') { S.meter(to, 12); st.flags['grew:tech'] = st.turn; } S.f(to).clout = Math.min(200, S.f(to).clout + 3); if (from !== 'wild') { S.incident(from, to, -22, `Took ${S.townName(region)}`, 30); if (to !== 'burners') for (const o of Object.keys(st.factions) as FactionId[]) if (o !== to && o !== from && o !== 'wild' && FACTION[o].likes.includes(from)) S.incident(o, to, -6, `Attacked our friends`, 14); }
  if (me || from !== 'wild' || S.visible(p.x, p.z) || REGION[region].size >= 3) S.log('war', me ? `${S.townName(region)} is yours. The locals have questions about parking.` : from === st.player ? `${FACTION[to].short} took ${S.townName(region)} from you. They are already rearranging the furniture.` : `${FACTION[to].short} took ${S.townName(region)} from ${from === 'wild' ? 'nobody in particular' : FACTION[from].short}.`, p, to, me || from === st.player || (REGION[region].size >= 3 && from !== 'wild'));
  if (me) { S.stat('regionsTaken'); st.pending.push({ kind: 'captured', region, from, options: ['occupy', 'loot', 'raze'] }); } else if (to === 'burners' || (from !== 'wild' && S.rng.chance(FACTION[to].ai.greed * .3))) settle(S, region, 'loot'); factionCheck(S);
}
export function settle(S: Core, region: string, how: 'occupy' | 'loot' | 'raze'): string {
  const st = S.state, r = st.regions[region], f = r.owner, s = S.f(f), L = r.buildings.main ?? 1, d = REGION[region]; if (how !== 'occupy' && f === 'house') S.meter(f, 9);
  if (how === 'occupy') { if (f === 'chaz') S.meter(f, 3); return `${d.name} is occupied. A sign-in sheet has been put out.`; }
  if (how === 'loot') { const v = Math.round(d.wealth * (2.2 + L * .7)); s.scrip += v; r.damage = Math.min(100, r.damage + 32); r.order = Math.max(8, r.order - 16); r.pop *= .9; const c = S.rng.pick(['market', 'culture', 'farm', 'library'] as const); if (r.buildings[c]) { r.buildings[c]!--; if (!r.buildings[c]) delete r.buildings[c]; } if (f !== 'burners') for (const o of S.regionsOf(f)) if (o !== r) o.order = Math.max(0, o.order - 1); return `Looted ${num(v)} scrip from ${d.name}, plus a truly baffling number of lamps.`; }
  const v = Math.round(d.wealth * (3 + L * 1.3)); s.scrip += v; const main = Math.max(1, L - 1); r.buildings = { main }; r.pop = Math.max(3, r.pop * .5); r.damage = 75; for (const o of Object.keys(st.factions) as FactionId[]) if (o !== f) S.incident(o, f, -9, `Razed ${d.name}`, 24);
  for (const a of S.insideOf(region)) { a.inside = null; a.pos = S.spot(S.rpos(region), 2.6); S.emit({ t: 'armyMove', army: a.id, path: [S.rpos(region), a.pos], faction: a.faction }); } r.owner = 'wild'; r.garrison = wildUnits(S, region, 2).map(u => ({ ...u, count: Math.max(1, Math.round(u.count * .5)) })); r.recruit = []; r.queue = null; S.emit({ t: 'regionTaken', region, from: f, to: 'wild' });
  return `${d.name} has been sold for parts: ${num(v)} scrip. The raccoons have the deed now.`;
}
