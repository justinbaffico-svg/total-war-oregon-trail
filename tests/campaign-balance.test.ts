/** Sixty-turn campaigns, printed so a human can look at them. Knobs: TWOT_SEED, TWOT_DIFF, TWOT_TURNS, TWOT_ONLY=dads, TWOT_LOG=200 (dump the chronicle), TWOT_SKILL=0 (player asleep), TWOT_LONER=1 (player refuses every treaty). */
import { expect, test } from 'vitest';
import { CampaignSim } from '@/campaign/sim';
import { FACTIONS, PLAYABLE } from '@/data/factions';
import { testGeo } from './campaign-geo';
import { check, endTurn, playTurn, tally } from './campaign-bot';
const env = (k: string, d: number) => Number(process.env['TWOT_' + k] ?? d), only = process.env.TWOT_ONLY;
test.each(PLAYABLE.map(f => f.id).filter(f => !only || f === only))('sixty turns as %s', id => {
  const turns = env('TURNS', 60), sim = CampaignSim.create(testGeo(), { player: id, difficulty: env('DIFF', 1) as 1, seed: env('SEED', 7), party: [] }), t = { ...tally(), loner: !!process.env.TWOT_LONER }, st = sim.state, out: string[] = [`=== ${id}`], count = () => { const c: Record<string, number> = {}; for (const r of Object.values(st.regions)) c[r.owner] = (c[r.owner] ?? 0) + 1; return c; };
  const row = () => { const c = count(), me = st.factions[id], inc = sim.income(id).income.reduce((a, b) => a + b.v, 0); out.push(('T' + st.turn).padEnd(4) + FACTIONS.map(x => ` ${x.id.slice(0, 4)}${String(c[x.id] ?? 0).padStart(3)}`).join('') + `  $${Math.round(me.scrip)} ${inc >= 0 ? '+' : ''}${inc} food ${Math.round(me.food)} clout ${Math.round(me.clout)} meter ${Math.round(me.meter)} techs ${me.techs.length} armies ${Object.values(st.armies).filter(a => a.faction === id).map(a => a.units.length).join('/')}`); };
  row(); const first = JSON.stringify(count()); let sum = 0, n = 0, ended = '', biggestAt25 = 0;
  while (n < turns && (st.victory as string) !== 'defeat') { playTurn(sim, t, env('SKILL', 1)); if ((st.victory as string) === 'defeat') break; const a = performance.now(); endTurn(sim, t); sum += performance.now() - a; n++; check(sim); expect(st.pending).toHaveLength(0); if (st.victory !== 'none' && !ended) ended = `${st.victory} on turn ${st.turn}`; if (st.turn === 25) biggestAt25 = Math.max(...FACTIONS.filter(f => f.id !== id && f.id !== 'wild').map(f => count()[f.id] ?? 0)); if (st.turn % 12 === 1) row(); if (st.turn === 31) expect(JSON.stringify(count())).not.toBe(first); }
  out.push(`${ended || 'no ending yet'} | ${(sum / Math.max(1, n)).toFixed(1)} ms per AI round | ${JSON.stringify(t)} | party alive ${st.party.filter(p => p.alive).length}`); if (process.env.TWOT_LOG) out.push(...st.log.slice(-env('LOG', 100)).map(l => `  ${l.turn} [${l.kind}] ${l.text}`)); console.log(out.join('\n'));
  expect(sum / Math.max(1, n)).toBeLessThan(400); expect(biggestAt25).toBeLessThan(26); expect(sim.serialize().length).toBeLessThan(600000);
}, 120000);
