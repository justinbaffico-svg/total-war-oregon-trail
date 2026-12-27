/** Orders on the map: figuring out what a click means, walking there, and what happens on arrival. */
import type { Army, MovePreview, Vec2 } from '@/core/types';
import { MAP_H, MAP_W } from '@/core/geo';
import { FACTION } from '@/data/factions';
import { REGION, REGIONS, REGION_INDEX } from '@/data/regions';
import { getEvent, instantiate, pickEvent } from '@/oregon/effects';
import { ATTACK_R, MAX_UNITS, TOWN_R, type Core } from './core';
import { clash, estimate, startSiege } from './combat';
import { cellOf, dist, type Path } from './nav';
import { mellowed } from './intrigue';

export type Goal = { kind: 'move'; to: Vec2 } | { kind: 'attack'; id: string } | { kind: 'siege'; id: string; mode?: 'assault' | 'surround' } | { kind: 'enter'; id: string } | { kind: 'merge'; id: string };
export function goalAt(S: Core, a: Army, to: Vec2): Goal | { kind: 'none'; id?: string; reason: string } {
  const st = S.state, me = a.faction === st.player; let foe: Army | null = null, own: Army | null = null, bf = ATTACK_R + .4, bo = 1.3;
  let town = ''; REGIONS.forEach((r, i) => { if (dist(S.nav.pos[i], to) < TOWN_R) town = r.id; });
  for (const o of Object.values(st.armies)) { if (o === a || o.inside) continue; const d = dist(o.pos, to); if (S.friends(o.faction, a.faction)) { if (o.faction === a.faction && d < bo) { bo = d; own = o; } } else if (d < bf && (!me || (S.visible(o.pos.x, o.pos.z) && !hidden(S, o)))) { bf = d; foe = o; } }
  const townFirst = town && dist(S.rpos(town), to) <= Math.min(foe ? bf : 9, own ? bo : 9);
  if (townFirst || (town && !foe && !own)) { const o = st.regions[town].owner; if (S.friends(o, a.faction)) return o === a.faction ? { kind: 'enter', id: town } : { kind: 'move', to: S.spot(S.rpos(town), 2.2, Math.atan2(a.pos.x - S.rpos(town).x, a.pos.z - S.rpos(town).z)) }; if (!S.atWar(o, a.faction)) return { kind: 'none', id: town, reason: `You are at peace with ${FACTION[o].short}. Declare war first, like a gentleman.` }; return { kind: 'siege', id: town }; }
  if (foe) return S.atWar(foe.faction, a.faction) || foe.horde ? { kind: 'attack', id: foe.id } : { kind: 'none', id: foe.id, reason: `You are at peace with ${FACTION[foe.faction].short}. Waving is permitted.` };
  if (own) return { kind: 'merge', id: own.id }; return { kind: 'move', to };
}
/** ambushers are invisible to everyone who is not allied with them */
export const hidden = (S: Core, o: Army) => o.stance === 'ambush' && !S.friends(o.faction, S.player);
const goalPos = (S: Core, g: Goal): Vec2 => g.kind === 'move' ? g.to : g.kind === 'attack' || g.kind === 'merge' ? S.state.armies[g.id].pos : S.rpos(g.id);
const reachR = (g: Goal) => g.kind === 'attack' ? ATTACK_R : g.kind === 'siege' ? TOWN_R : g.kind === 'merge' ? 1.1 : g.kind === 'enter' ? .3 : 0;
export function route(S: Core, a: Army, g: Goal): Path | null { const p = goalPos(S, g); return (g.kind === 'siege' || g.kind === 'enter') && a.faction !== S.player ? S.nav.pathToRegion(a.pos, REGION_INDEX[g.id], S.season) : S.nav.path(a.pos, p, S.season); }

export function preview(S: Core, id: string, to: Vec2): MovePreview {
  const none: MovePreview = { path: [], reach: 0, turns: 0, cost: 0, action: 'none', rivers: 0 }, a = S.state.armies[id]; if (!a || !Number.isFinite(to.x) || !Number.isFinite(to.z)) return none; to = { x: Math.min(MAP_W - .01, Math.max(0, to.x)), z: Math.min(MAP_H - .01, Math.max(0, to.z)) };
  const g = goalAt(S, a, to), p = g.kind === 'none' ? S.nav.path(a.pos, to, S.season) : route(S, a, g); if (!p) return none;
  const end = p.pts[p.pts.length - 1], R = g.kind === 'none' ? 0 : reachR(g); let n = p.pts.length - 1; while (n > 1 && dist(p.pts[n - 1], end) <= R) n--; let reach = 0; while (reach < n && p.cost[reach + 1] <= a.mp + 1e-6) reach++; if (reach >= n) reach = p.pts.length - 1;
  const cost = p.cost[n]; return { path: p.pts, reach, cost, turns: cost <= a.mp ? 1 : 1 + Math.ceil((cost - a.mp) / Math.max(1, a.mpMax)), action: g.kind, ...('id' in g && g.id ? { targetId: g.id } : {}), rivers: p.rivers.length };
}

/** March toward a goal as far as movement allows. Returns whether it arrived. */
export function march(S: Core, a: Army, g: Goal): { ok: boolean; reason?: string; arrived?: boolean } {
  const st = S.state, me = a.faction === st.player; if (g.kind !== 'move' && g.kind !== 'siege' && g.kind !== 'enter' && !st.armies[g.id]) return { ok: false, reason: 'They were just here a second ago.' };
  const rival = g.kind === 'siege' ? st.regions[g.id].owner : g.kind === 'attack' ? st.armies[g.id].faction : null; if (rival && mellowed(S, a.faction, rival)) return { ok: false, reason: `Nobody in the army can remember why they were mad at ${FACTION[rival].short}.` };
  const target = goalPos(S, g), R = reachR(g), close = dist(a.pos, target) <= Math.max(R, .05);
  if (close) return arrive(S, a, g); if (a.mp < .2) { return { ok: false, reason: a.stance === 'camp' ? 'They have already put the tents up.' : 'This army is out of gas for the month.' }; }
  const p = route(S, a, g); if (!p) return { ok: false, reason: 'There is no way to get there. The map app would still suggest one.' };
  const from = { ...a.pos }, foes = Object.values(st.armies).filter(o => o !== a && !o.inside && o.units.length && (S.atWar(o.faction, a.faction)) && !(g.kind === 'attack' && g.id === o.id) && !S.friends(o.faction, a.faction)); let i = 0, stop: Army | null = null, arrived = false;
  while (i < p.pts.length - 1) { if (p.cost[i + 1] > a.mp + 1e-6) break; i++; const q = p.pts[i], prev = p.pts[i - 1]; if (dist(q, target) <= R || i === p.pts.length - 1) { arrived = true; break; } for (const o of foes) if (dist(q, o.pos) < ATTACK_R && dist(prev, o.pos) >= ATTACK_R) { stop = o; break; } if (stop) break; }
  if (!i) return { ok: false, reason: 'The next stretch is too steep for what is left of the month.' };
  a.inside = null; if (a.sieging) { a.sieging = null; a.siegeTurns = 0; } const path = p.pts.slice(0, i + 1), end = path[i]; a.pos = { x: end.x, z: end.z }; a.mp = Math.max(0, a.mp - p.cost[i]); a.path = arrived || stop ? null : p.pts.slice(i); S.emit({ t: 'armyMove', army: a.id, path, faction: a.faction });
  const waded = p.rivers.some(k => k <= i), far = dist(from, a.pos);
  if (stop) {
    const visible = S.visible(a.pos.x, a.pos.z); if (stop.stance === 'ambush') { S.log('war', `${a.name} walked straight into ${stop.name}, who were hiding behind a billboard.`, a.pos, stop.faction, me || stop.faction === st.player || visible); clash(S, { att: stop, def: a, ambush: true }); return { ok: true, arrived: false }; }
    a.mp = Math.min(a.mp, 2); if (me) S.log('army', `${a.name} was stopped short by ${stop.name}.`, a.pos, a.faction, true); if (waded && me) roadEvent(S, a, true, far); return { ok: true, arrived: false };
  }
  const r = arrived ? arrive(S, a, g) : { ok: true, arrived: false }; if (me && !st.pending.length && st.armies[a.id]) roadEvent(S, a, waded, far); return { ...r, ok: true, arrived };
}
function arrive(S: Core, a: Army, g: Goal): { ok: boolean; reason?: string; arrived?: boolean } {
  const st = S.state, me = a.faction === st.player; if (g.kind === 'move') return { ok: true, arrived: true };
  if (g.kind === 'enter') { a.inside = g.id; a.sieging = null; a.path = null; a.pos = { ...S.rpos(g.id) }; return { ok: true, arrived: true }; }
  if (g.kind === 'merge') return merge(S, a.id, g.id);
  if (g.kind === 'attack') { const d = st.armies[g.id]; if (!d) return { ok: false, reason: 'They left.' }; if (!me && S.friends(d.faction, a.faction)) return { ok: false }; if (a.stance === 'forcedMarch' && me) return { ok: false, reason: 'They are too winded to fight after a forced march. Change stance first.' }; clash(S, { att: a, def: d }); return { ok: true, arrived: true }; }
  const r = st.regions[g.id]; if (S.friends(r.owner, a.faction)) return { ok: false, reason: 'That is a friendly town. Use the front door.' }; const empty = !r.garrison.length && !S.insideOf(g.id).length, rival = S.besieger(g.id); if (rival && rival !== a && rival.faction !== a.faction && !S.atWar(rival.faction, a.faction)) return { ok: false, reason: `${rival.name} is already besieging it. There is a queue.` };
  if (empty) { clash(S, { att: a, region: g.id }); return { ok: true, arrived: true }; }
  if (me) { startSiege(S, a, g.id, g.mode !== 'surround' && a.stance !== 'forcedMarch'); if (g.mode !== 'surround') { if (a.stance === 'forcedMarch') S.log('army', `${a.name} arrives wheezing and will have to besiege for now.`, a.pos, a.faction, true); else clash(S, { att: a, region: g.id }); } return { ok: true, arrived: true }; }
  const odds = estimate(S, { att: a, region: g.id }), brave = .62 - FACTION[a.faction].ai.aggression * .15 - (a.horde ? .2 : 0); if (g.mode !== 'surround' && odds >= brave) clash(S, { att: a, region: g.id }); else if (odds > .12) startSiege(S, a, g.id); else a.mp = 0; return { ok: true, arrived: true };
}
export function merge(S: Core, fromId: string, toId: string, uids?: string[]): { ok: boolean; reason?: string } {
  const st = S.state, a = st.armies[fromId], b = st.armies[toId]; if (!a || !b || a === b || a.faction !== b.faction) return { ok: false, reason: 'Those two cannot merge.' }; if (dist(a.pos, b.pos) > 2.2 && !(a.inside && a.inside === b.inside)) return { ok: false, reason: 'They need to be standing next to each other.' };
  const pick = uids ? a.units.filter(u => uids.includes(u.uid)) : [...a.units]; if (!pick.length) return { ok: false, reason: 'Nobody volunteered.' }; const room = MAX_UNITS - b.units.length; if (room <= 0) return { ok: false, reason: `${b.name} is full (${MAX_UNITS} units, one restroom).` };
  const whole = pick.length === a.units.length && pick.length <= room; if (uids && pick.length > room) return { ok: false, reason: 'Not enough room in the convoy.' }; const n0 = b.units.length, go = pick.slice(0, room); b.supplies = Math.round((b.supplies * n0 + a.supplies * go.length) / (n0 + go.length)); b.morale = Math.round((b.morale * n0 + a.morale * go.length) / (n0 + go.length)); a.units = a.units.filter(u => !go.includes(u)); b.units.push(...go); b.mp = Math.min(b.mp, a.mp);
  if (whole) { const ga = a.general ? st.chars[a.general] : null, gb = b.general ? st.chars[b.general] : null; if (ga) { if (!gb || ga.role === 'leader') { b.general = ga.id; if (gb) { delete st.chars[gb.id]; S.f(b.faction).pool.unshift(gb); } } else { delete st.chars[ga.id]; S.f(a.faction).pool.unshift(ga); } } if (a.hasParty) b.hasParty = true; S.removeArmy(a, 'merged'); } b.mpMax = S.mpMaxOf(b); if (!whole) a.mpMax = S.mpMaxOf(a); return { ok: true };
}

/** At most one trail event a turn, on roughly two turns in five. */
export function roadEvent(S: Core, a: Army, river: boolean, far: number) {
  const st = S.state; if (st.flags.evTurn === st.turn || st.pending.length) return; if (!S.rng.chance(river ? .8 : far < 4 ? .08 : .38)) return; const region = S.regionAt(a.pos.x, a.pos.z); fire(S, { army: a.id, region, moving: true, river, elevation: Math.round(S.nav.elev[cellOf(a.pos.x, a.pos.z)]), settlement: !!a.inside, ...(region ? { biome: REGION[region].biome } : {}) }); }
export function townEvent(S: Core) { const st = S.state, rs = S.regionsOf(st.player); if (!rs.length || st.turn < 2 || st.flags.evTurn === st.turn || !S.rng.chance(st.flags.evTurn === st.turn - 1 ? .12 : .33)) return; const r = S.rng.pick(rs), a = S.insideOf(r.id).find(x => x.faction === st.player); fire(S, { army: a?.id ?? null, region: r.id, moving: false, settlement: true, biome: REGION[r.id].biome, elevation: Math.round(S.nav.elev[S.nav.cell[REGION_INDEX[r.id]]]) }); }
function fire(S: Core, ctx: Parameters<typeof pickEvent>[1]) { const st = S.state, def = pickEvent(st, ctx, S.rng); if (!def || !getEvent(def.id)) return; st.flags.evTurn = st.turn; S.stat('events'); st.pending.push({ kind: 'event', event: instantiate(def, { state: st, army: ctx.army, region: ctx.region, rng: S.rng }) }); }
