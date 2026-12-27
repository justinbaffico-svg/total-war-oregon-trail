/** The month: player's leftovers, every AI faction, then the world, then the player's paperwork. Resumable at any pending. */
import type { Army, FactionId } from '@/core/types';
import { FACTION, FACTIONS } from '@/data/factions';
import { MONTHS } from '@/data/regions';
import { tickParty } from '@/oregon/effects';
import { foreign, manage, schemes, spawnGeese, think } from './ai';
import { capture } from './combat';
import { type Core } from './core';
import { relationsTick } from './diplomacy';
import { beginTurn, total } from './economy';
import { goalAt, march, townEvent } from './movement';
import { factionCheck, victoryCheck } from './victory';
import { dist } from './nav';

const order = (S: Core) => FACTIONS.map(f => f.id).filter(f => f !== S.player);
const setTodo = (S: Core, ids: string[]) => { S.state.flags.todo = ids.join(','); };
const popTodo = (S: Core): string | null => { const l = String(S.state.flags.todo ?? '').split(',').filter(Boolean); if (!l.length) return null; const id = l.shift()!; setTodo(S, l); return id; };

export function advance(S: Core) {
  const st = S.state; if (st.victory === 'defeat' || st.pending.length) return; const seq = order(S);
  if (st.current === st.player) { st.current = seq[0]; st.flags.stage = 'auto'; setTodo(S, S.armiesOf(st.player).filter(a => a.path?.length).map(a => a.id)); }
  for (let guard = 0; guard < 4000; guard++) {
    if (st.pending.length || (st.victory as string) === 'defeat') return;
    if (st.flags.stage === 'auto') { const id = popTodo(S); if (!id) { st.flags.stage = 'begin'; continue; } const a = st.armies[id]; if (a?.path?.length && a.mp > .3) { const g = goalAt(S, a, a.path[a.path.length - 1]); if (g.kind === 'none') a.path = null; else march(S, a, g); } continue; }
    const f = st.current;
    if (st.flags.stage === 'begin') { st.flags.stage = 'armies'; setTodo(S, []); if (!S.f(f).alive) continue; if (f !== 'wild') S.emit({ t: 'factionTurn', faction: f }); beginTurn(S, f); sieges(S, f); manage(S, f); foreign(S, f); schemes(S, f); setTodo(S, S.armiesOf(f).map(a => a.id)); continue; }
    const id = popTodo(S); if (id) { const a = st.armies[id]; if (a && a.faction === f) think(S, a); continue; }
    factionCheck(S); const next = seq[seq.indexOf(f) + 1]; st.flags.stage = 'begin'; if (next) { st.current = next; continue; }
    st.current = st.player; world(S); playerMonth(S); return;
  }
}
/** Besieged towns run out of snacks. */
function sieges(S: Core, f: FactionId) {
  for (const a of S.armiesOf(f)) { if (!a.sieging) { a.siegeTurns = 0; continue; } const r = S.state.regions[a.sieging]; if (!S.atWar(r.owner, f) || dist(a.pos, S.rpos(r.id)) > 3.5) { a.sieging = null; a.siegeTurns = 0; continue; } a.siegeTurns++;
    const hold = 4 + (r.buildings.walls ?? 0) + (r.buildings.farm ? 1 : 0) + (r.id === S.trailTown() ? 6 : 0); if (a.siegeTurns >= hold) { S.log('war', `${S.townName(r.id)} has run out of everything but opinions and opens the gates to ${a.name}.`, S.rpos(r.id), f, f === S.player || r.owner === S.player); capture(S, r.id, a); } }
}
function world(S: Core) {
  const st = S.state; st.turn++; st.month = (st.month + 1) % 12; if (st.month === 0) st.year++;
  for (const f of FACTIONS) relationsTick(S, f.id); if (st.month === 7) hordeUp(S); if (st.month === 9) hordeHome(S); if (st.month === 6) S.log('event', 'The desert is humming. Black Rock City has started ordering glitter in bulk.', S.rpos('blackrock'), 'burners', true);
  if (st.turn > 4 && S.rng.chance(.07) && S.armiesOf('wild').length < 5) spawnGeese(S); for (const k of Object.keys(st.flags)) if (/^(rebel|tgt|did|fled|slow):[a-z]?\d+$/.test(k) && !st.armies[k.split(':')[1]] && !st.chars[k.split(':')[1]]) delete st.flags[k];
}
const enemies = (S: Core) => FACTIONS.map(f => f.id).filter(f => f !== 'burners' && f !== 'wild' && !FACTION.burners.likes.includes(f) && S.f(f).alive);
function hordeUp(S: Core) {
  const st = S.state, b = S.f('burners'), year = st.year - 2031, n = 2 + (year > 0 ? 1 : 0); b.alive = true; for (const f of enemies(S)) for (const [x, y] of [['burners', f], [f, 'burners']] as const) { const r = S.rel(x, y); r.treaty = 'war'; r.trade = false; r.since = st.turn; }
  for (let i = 0; i < n; i++) { const size = 6 + Math.min(6, year * 2) + st.difficulty, us = Array.from({ length: Math.min(14, size) }, (_, k) => S.unit(k % 7 === 6 ? 'mutant_vehicle' : k % 3 === 2 ? 'fire_spinners' : 'ravers', 1, Math.min(3, year))), g = S.char('burners', 'general', { level: 2 + year, skillPoints: 0 }); S.army('burners', S.spot(S.rpos('blackrock'), 3.5, i * 2.1), us, g, { horde: true, morale: 95 }); }
  S.log('war', `It is August. ${n} Playa Hordes are pouring out of Black Rock City on stilts. Hide your couches.`, S.rpos('blackrock'), 'burners', true);
}
function hordeHome(S: Core) {
  const st = S.state; let gone = 0; for (const a of S.armiesOf('burners')) if (a.horde) { if (a.general) delete st.chars[a.general]; S.removeArmy(a, 'disbanded'); gone++; }
  for (const r of S.regionsOf('burners')) if (r.id !== 'blackrock') { for (const a of S.insideOf(r.id)) if (a.faction === 'burners') S.removeArmy(a, 'disbanded'); r.owner = 'wild'; r.recruit = []; r.queue = null; r.garrison = [S.unit('squatters', .7), S.unit('ravers', .5), S.unit('raccoons', .8)]; r.damage = Math.max(r.damage, 20); S.emit({ t: 'regionTaken', region: r.id, from: 'burners', to: 'wild' }); }
  for (const f of enemies(S)) { for (const [x, y] of [['burners', f], [f, 'burners']] as const) { const r = S.rel(x, y); r.treaty = 'peace'; r.since = st.turn; } } for (const a of Object.values(st.armies) as Army[]) if (a.sieging && st.regions[a.sieging].owner === 'burners' && a.faction !== 'wild') { a.sieging = null; a.siegeTurns = 0; }
  S.log('event', gone ? 'October. The Horde has gone home to shake the dust out of everything they own.' : 'October. There was not enough of the Horde left to clean up after itself.', S.rpos('blackrock'), 'burners', true); factionCheck(S);
}
function playerMonth(S: Core) {
  const st = S.state, me = st.player; S.emit({ t: 'turnStart', turn: st.turn }); if ((st.victory as string) === 'defeat') return; const rep = beginTurn(S, me), net = total(rep.income); sieges(S, me);
  const wagon = S.armiesOf(me).find(a => a.hasParty); if (wagon) { const home = S.ownerAt(wagon.pos) === me, t = tickParty(st, S.rng, { army: wagon, resting: !!wagon.inside || wagon.stance === 'camp' || (home && wagon.stance === 'normal'), attrition: S.armyMods(wagon).attritionPct ?? 0 }); rep.notes.push(...t.notes); for (const d of t.deaths) { st.pending.push({ kind: 'epitaph', name: d.name, cause: d.cause, at: { ...wagon.pos } }); S.stat('partyDeaths'); } }
  st.report = rep; S.log('economy', `${MONTHS[st.month]} ${st.year}: ${net >= 0 ? 'made' : 'lost'} ${Math.abs(net).toLocaleString('en-US')} scrip.`, undefined, me); if (net < 0 && S.f(me).scrip < -net * 3) S.log('economy', 'At this rate you will be paying the troops in coupons.', undefined, me, true);
  const f = S.f(me); f.explored = [...new Set([...(f.explored ?? []), ...Object.keys(st.regions).filter(r => { const p = S.rpos(r); return S.visible(p.x, p.z); })])]; factionCheck(S); victoryCheck(S); if (!st.pending.length && st.victory !== 'defeat') townEvent(S); // one interruption at a time
}
