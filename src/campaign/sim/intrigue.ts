/** Agents and faction powers: everything that is not technically a battle. */
import type { AgentAction, Army, Character, FactionId, RegionState, UnitInst } from '@/core/types';
import { clamp } from '@/core/math';
import { FACTION } from '@/data/factions';
import { REGIONS, REGION_INDEX } from '@/data/regions';
import { UNIT } from '@/data/units';
import { CHAIN } from '@/data/buildings';
import type { ChainId } from '@/core/types';
import { MAX_UNITS, num, type Core } from './core';
import { killChar } from './combat';
import { AGENT_MP, finishBuilding, isMountain, rebel } from './economy';
import { AGENT_TEXT, POWER_TEXT, fill } from './flavor';
import { dist } from './nav';

type Out = { ok: boolean; reason?: string; text?: string };
const no = (reason: string): Out => ({ ok: false, reason });
export const AGENT_COST = 350, AGENT_CLOUT = 10, ACTION_CLOUT: Record<AgentAction, number> = { spy: 3, sabotage: 8, convert: 8, charm: 6, assassinate: 15 };
export const agentsOf = (S: Core, f: FactionId) => Object.values(S.state.chars).filter(c => c.role === 'agent' && c.faction === f && c.alive);
export const maxAgents = (S: Core, f: FactionId) => Math.min(4, 1 + Math.floor(S.regionsOf(f).length / 6));

export function hireAgent(S: Core, f: FactionId, region: string): Out {
  const r = S.state.regions[region], s = S.f(f); if (!r || r.owner !== f) return no('You do not run that town.'); if (agentsOf(S, f).length >= maxAgents(S, f)) return no('You already employ as many deniable people as you can deny.'); if (s.scrip < AGENT_COST) return no(`Needs ${AGENT_COST} scrip.`); if (s.clout < AGENT_CLOUT) return no(`Needs ${AGENT_CLOUT} clout.`);
  s.scrip -= AGENT_COST; s.clout -= AGENT_CLOUT; const c = S.char(f, 'agent', { skillPoints: 0, pos: { ...S.rpos(region) }, mp: AGENT_MP }); S.state.chars[c.id] = c; S.visDirty = true; return { ok: true, text: `${c.name} (${FACTION[f].agent.name}) is on the payroll, off the books.` };
}
export function moveAgent(S: Core, id: string, to: { x: number; z: number }): Out {
  const c = S.state.chars[id]; if (!c?.alive || !c.pos) return no('That agent has gone dark.'); const p = S.nav.path(c.pos, to, 0); if (!p) return no('Even spies cannot get there.'); const mp = c.mp ?? 0; let i = 0; while (i < p.pts.length - 1 && p.cost[i + 1] <= mp + 1e-6) i++; if (!i) return no('Out of bus money until next month.');
  c.mp = mp - p.cost[i]; c.pos = { x: p.pts[i].x, z: p.pts[i].z }; S.emit({ t: 'agentMove', char: c.id, path: p.pts.slice(0, i + 1) }); return { ok: true };
}
export function agentOdds(S: Core, c: Character, action: AgentAction, r?: RegionState, a?: Army): number {
  let p = { spy: .82, sabotage: .55, convert: .55, charm: .6, assassinate: .32 }[action] + c.level * .05; const tf = r?.owner ?? a?.faction;
  if (r && r.owner !== c.faction) p -= .04 * (r.buildings.walls ?? 0) + Math.max(0, r.order - 55) * .003; if (a) p -= ((a.general && S.state.chars[a.general]?.level) || 0) * .025; if (r && r.owner === c.faction) p += .3;
  if (tf && tf !== c.faction && agentsOf(S, tf).some(o => o.pos && c.pos && dist(o.pos, c.pos) < 6)) p -= .12; if (c.faction === 'deseret' && action === 'convert') p += .12; if (c.faction === 'house' && action === 'spy') p += .12; if (c.faction === 'bigsky' && action === 'sabotage') p += .12; if (c.faction === 'highcmd' && action === 'charm') p += .1; if (c.faction === 'dads' && action === 'convert') p += .06; return clamp(p, .05, .95);
}
export function agentAct(S: Core, id: string, action: AgentAction, region?: string, army?: string): Out {
  const st = S.state, c = st.chars[id]; if (!c?.alive || !c.pos) return no('That agent has gone dark.'); const f = c.faction, s = S.f(f); if (st.flags['did:' + id] === st.turn) return no('They have already done something suspicious this month.');
  const a = army ? st.armies[army] : undefined, r = region ? st.regions[region] : undefined; if (!a && !r) return no('They need a target. Any target.'); const at = a ? a.pos : S.rpos(region!), tf = a ? a.faction : r!.owner, own = tf === f; if (dist(at, c.pos) > 3.2) return no('Too far away. Binoculars only do so much.');
  if (own && action !== 'convert') return no('That is your own side. Probably ask nicely.'); if (action === 'convert' && !r) return no('You convert towns, not traffic.'); if (S.friends(tf, f) && !own && action !== 'spy' && action !== 'charm') return no('They are your friends. For now.'); if (action === 'assassinate' && !(a?.general ?? (r && S.insideOf(region!).find(x => x.general)))) return no('There is nobody important here.'); if (action === 'charm' && tf === 'wild') return no('You cannot charm a raccoon. People have tried.');
  if (s.clout < ACTION_CLOUT[action]) return no(`Needs ${ACTION_CLOUT[action]} clout.`); s.clout -= ACTION_CLOUT[action]; st.flags['did:' + id] = st.turn; c.mp = 0;
  const p = agentOdds(S, c, action, r, a), ok = S.rng.chance(p), town = r ? S.townName(r.id) : a!.name, words = { who: c.name, town, army: a?.name ?? town }; let text = '', extra = '';
  if (ok) {
    text = S.rng.pick(AGENT_TEXT[action][0]); c.xp += 45;
    if (action === 'spy') { const rid = r?.id ?? S.regionAt(at.x, at.z); if (rid) st.flags['spy:' + rid] = st.turn + 5; extra = r ? ` Garrison strength ${num(S.townStrength(r.id))}, order ${Math.round(r.order)}.` : ` Army strength ${num(S.armyStrength(a!))}, supplies ${Math.round(a!.supplies)}.`; S.visDirty = true; }
    else if (action === 'sabotage') { if (r) { r.damage = Math.min(100, r.damage + 30); if (r.queue) { r.queue.turns += 2; extra = ' Construction is delayed.'; } else { const cs = (Object.keys(r.buildings) as ChainId[]).filter(k => k !== 'main'); if (cs.length && S.rng.chance(.45)) { const k = S.rng.pick(cs); r.buildings[k]!--; if (!r.buildings[k]) delete r.buildings[k]; extra = ` The ${CHAIN[k].name} lost a level.`; } } } else { a!.supplies = Math.max(0, a!.supplies - 35); a!.mp *= .4; st.flags['slow:' + a!.id] = S.nextMonth(f, tf); extra = ' Their supplies are ruined.'; } }
    else if (action === 'convert') { if (own) r!.order = Math.min(100, r!.order + 14); else { r!.order = Math.max(0, r!.order - 20); if (r!.owner !== 'wild' && r!.order < 18 && S.rng.chance(.5)) rebel(S, r!); if (r!.owner === 'wild' && r!.garrison.length > 1) { r!.garrison.pop(); extra = ' Part of the garrison wandered off.'; } } }
    else if (action === 'charm') { S.incident(tf, f, 14, 'That lovely visitor', 12); if (a) a.morale = Math.max(5, a.morale - 12); }
    else { const v = st.chars[(a ?? S.insideOf(region!).find(x => x.general)!).general!]; if (v) { extra = ` ${v.name} is gone.`; killChar(S, v, 'extremely natural causes', at); } }
  } else { const caught = action !== 'charm' && !own && S.rng.chance(action === 'assassinate' ? .4 : .22); text = S.rng.pick(AGENT_TEXT[action][caught ? 2 : 1]); c.xp += 15; if (!own) S.incident(tf, f, action === 'assassinate' ? -20 : -8, 'Caught your agent snooping', 14); if (caught && S.rng.chance(.5)) { extra = ' They will not be coming back.'; killChar(S, c, 'being extremely noticed', c.pos); } }
  while (c.level < 8 && c.xp >= 70 * c.level) { c.xp -= 70 * c.level; c.level++; if (f === st.player) S.emit({ t: 'levelUp', char: c.id }); } text = fill(text, words) + extra; if (f === st.player || tf === st.player) S.log('event', text, at, f, f !== st.player); S.emit({ t: 'agentResult', char: c.id, ok, text }); return { ok: true, text };
}

/* ───────── powers ───────── */
export interface PowerArgs { region?: string; army?: string; faction?: FactionId }
export function power(S: Core, f: FactionId, id: string, o: PowerArgs): Out {
  const st = S.state, s = S.f(f), d = FACTION[f].powers.find(p => p.id === id); if (!d) return no('That is somebody else’s trick.'); if ((s.powers[id] ?? 0) > st.turn) { const n = s.powers[id] - st.turn; return no(`Ready again in ${n} month${n === 1 ? '' : 's'}.`); } if (s.clout < d.clout) return no(`Needs ${d.clout} clout. You have ${Math.floor(s.clout)}.`);
  const r = o.region ? st.regions[o.region] : undefined, tf = o.faction ?? (r && r.owner !== f ? r.owner : undefined), needFac = () => !tf || tf === f || tf === 'wild' || !S.f(tf).alive, words: Record<string, string | number> = { town: r ? S.townName(r.id) : '', fac: tf ? FACTION[tf].short : '' }; let key = id;
  const enemyArmies = () => Object.values(st.armies).filter(a => a.horde ? a.faction !== f : S.atWar(a.faction, f));
  switch (id) {
    case 'potluck': for (const a of S.armiesOf(f)) { a.supplies = Math.min(100, a.supplies + 25); a.morale = Math.min(100, a.morale + 15); } break;
    case 'missionaries': { if (!r || r.owner === f) return no('Pick a town that borders yours.'); if (!S.nav.neighbors[REGION_INDEX[r.id]].some(j => st.regions[REGIONS[j].id].owner === f)) return no('Too far to cycle. Pick a town that borders yours.'); r.order = Math.max(0, r.order - 25); if (r.owner !== 'wild') { S.incident(r.owner, f, -10, 'The visitors on bicycles', 10); if (r.order < 25) rebel(S, r); } else if (r.garrison.length > 1) r.garrison.splice(1, Math.ceil(r.garrison.length / 3)); break; }
    case 'assembly': S.meter(f, 30); for (const a of S.armiesOf(f)) a.mp *= .5; break;
    case 'strike': if (needFac()) return no('Pick a faction to strike against.'); S.f(tf!).timedMods.push({ mods: { incomePct: -10 }, until: S.nextMonth(f, tf!) + 1, label: 'General Strike' }); S.incident(tf!, f, -14, 'Organized our workers', 12); break;
    case 'hoa': { if (needFac()) return no('Pick a faction to fine.'); const n = Math.min(600, Math.floor(S.f(tf!).scrip)); S.f(tf!).scrip -= n; s.scrip += n; words.n = num(n); S.incident(tf!, f, -18, 'The trash can incident', 14); break; }
    case 'costco': if (!r || r.owner !== f || !r.queue) return no('Pick one of your towns with something under construction.'); finishBuilding(S, r); break;
    case 'coffee': { const a = o.army ? st.armies[o.army] : undefined; if (!a || a.faction !== f) return no('Pick one of your armies.'); a.mpMax = S.mpMaxOf(a); a.mp = a.mpMax; words.army = a.name; break; }
    case 'review': if (!r || r.owner === f) return no('Pick a rival city to review.'); r.order = Math.max(0, r.order - 30); r.pop *= .93; st.flags['review:' + r.id] = st.turn + 4; S.incident(r.owner, f, -12, 'That review', 14); break;
    case 'raise': s.scrip += 2500; S.meter(f, -15); break;
    case 'acquihire': { const t = o.army ? st.armies[o.army] : undefined, foes = (t ? [t] : enemyArmies()).filter(a => a.faction !== f && a.units.length > 1), mine = S.armiesOf(f).filter(a => a.units.length < MAX_UNITS); if (!mine.length) return no('You have no army with an open headcount.'); let b: [Army, Army] | null = null, bd = 60; for (const e of foes) for (const m of mine) { const x = dist(e.pos, m.pos); if (x < bd) { bd = x; b = [e, m]; } } if (!b) return no('No enemy army close enough to poach from.'); const u: UnitInst = b[0].units.splice(S.rng.int(1, b[0].units.length - 1), 1)[0]; b[1].units.push(u); words.unit = UNIT[u.def].name; words.army = b[1].name; S.incident(b[0].faction, f, -10, 'Poached our people', 12); break; }
    case 'posted': { const foes = enemyArmies().filter(a => S.ownerAt(a.pos) === f); if (!foes.length) return no('Nobody is trespassing right now. Enjoy it.'); let n = 0; for (const a of foes) for (const u of a.units) { const k = Math.min(u.count - 1, Math.round(u.count * .12)); u.count -= k; n += k; } words.n = num(n); break; }
    case 'hunkerdown': s.timedMods.push({ mods: { garrisonPct: .6 }, until: st.turn + 4, label: 'Hunkered Down' }); break;
    case 'powderday': st.flags.powder = f === st.player ? st.turn : st.turn + 1; st.flags.powderBy = f; for (const a of Object.values(st.armies)) if (isMountain(S, a.pos)) { if (a.faction === f) a.mp = Math.min(a.mpMax * 1.5, a.mp + a.mpMax * .5); else if (S.atWar(a.faction, f)) a.mp *= .5; } break;
    case 'hotbox': if (needFac()) return no('Pick a faction to mellow out.'); st.flags[`hotbox:${tf}:${f}`] = st.turn + 2; for (const a of S.armiesOf(tf!)) if (a.sieging && st.regions[a.sieging].owner === f) { a.sieging = null; a.siegeTurns = 0; } break;
    case 'double': { if (s.scrip < 1500) return no('The table minimum is 1,500 scrip.'); const win = S.rng.chance(clamp(.5 + (s.meter - 50) * .003, .3, .68)); s.scrip += win ? 1500 : -1500; S.meter(f, win ? 14 : -14); key = win ? 'double_win' : 'double_lose'; break; }
    case 'comp': if (needFac()) return no('Pick a faction to spoil.'); S.incident(tf!, f, 35, 'That suite', 16); break;
    default: return no('Nobody remembers how that one works.');
  }
  s.clout -= d.clout; s.powers[id] = st.turn + d.cooldown; const text = fill(POWER_TEXT[key] ?? d.name, words); if (f === st.player || tf === st.player || (r && r.owner === st.player)) S.log('event', f === st.player ? text : `${FACTION[f].short} used ${d.name}. ${text}`, r ? S.rpos(r.id) : undefined, f, true); return { ok: true, text };
}
/** Regional Hotbox and similar: may `a` start a fight with `b` this turn? */
export const mellowed = (S: Core, a: FactionId, b: FactionId) => Number(S.state.flags[`hotbox:${a}:${b}`] ?? 0) > S.state.turn;
