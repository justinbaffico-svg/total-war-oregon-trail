import type { FactionId } from '@/core/types';
import { FACTION } from '@/data/factions';
import type { Core } from './core';
import { dist } from './nav';

export const CONQUEST = 26, /** the trail ending also wants a real country behind the wagon */ TRAIL_MIN = 8, trailGoal = (S: Core) => S.trailTown();
export function factionCheck(S: Core) {
  const st = S.state; for (const id of Object.keys(st.factions) as FactionId[]) {
    const f = st.factions[id]; if (id === 'wild') continue; const has = S.regionsOf(id).length > 0 || S.armiesOf(id).length > 0;
    if (f.alive && !has) { if (id === 'burners' && st.month < 10) continue; f.alive = false; for (const o of Object.keys(st.factions) as FactionId[]) { const r = st.factions[o].relations[id], q = f.relations[o]; if (r) { r.trade = false; if (r.treaty !== 'war') r.treaty = 'peace'; } if (q) { q.trade = false; if (q.treaty !== 'war') q.treaty = 'peace'; } } S.emit({ t: 'factionDead', faction: id }); S.log('death', id === st.player ? 'Your people have dissolved into the landscape.' : `${FACTION[id].name} has been discontinued.`, undefined, id, true); }
    else if (!f.alive && has) f.alive = true;
  }
  victoryCheck(S);
}
export function victoryCheck(S: Core) {
  const st = S.state, me = st.player; if (st.victory !== 'none') return; const n = S.regionsOf(me).length;
  if (!n && !S.armiesOf(me).length) { st.victory = 'defeat'; st.winner = null; for (const id of Object.keys(st.factions) as FactionId[]) if (id !== 'wild' && (!st.winner || S.regionsOf(id).length > S.regionsOf(st.winner).length)) st.winner = id; S.emit({ t: 'gameOver', victory: 'defeat' }); S.log('death', 'You have died of dysentery, strategically.', undefined, me); return; }
  // a wagon party that lost its army joins whichever column is still standing, leader first
  if (st.party.some(p => p.alive) && !S.armiesOf(me).some(a => a.hasParty)) { const a = S.armiesOf(me).filter(a => a.units.length && !a.horde).sort((x, y) => Number(st.chars[y.general ?? '']?.role === 'leader') - Number(st.chars[x.general ?? '']?.role === 'leader') || S.armyStrength(y) - S.armyStrength(x))[0]; if (a) { a.hasParty = true; S.log('army', `The wagon party has caught up with ${a.name}.`, a.pos, me, true); } }
  if (st.pending.some(p => p.kind === 'captured')) return; // decide what happens to the town first
  if (n >= CONQUEST) { st.victory = 'conquest'; st.winner = me; S.log('info', 'Twenty-six regions. That is, legally, most of it.', undefined, me); S.emit({ t: 'gameOver', victory: 'conquest' }); return; }
  const goal = trailGoal(S); if (n >= TRAIL_MIN && st.regions[goal].owner === me && st.party.some(p => p.alive) && S.armiesOf(me).some(a => a.hasParty && (a.inside === goal || dist(a.pos, S.rpos(goal)) < 2.5))) { st.victory = 'trail'; st.winner = me; S.log('info', `The wagon rolls into ${S.townName(goal)}. End of the trail. There is a line.`, S.rpos(goal), me); S.emit({ t: 'gameOver', victory: 'trail' }); }
}
