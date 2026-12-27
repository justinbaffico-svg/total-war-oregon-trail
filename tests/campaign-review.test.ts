/** Regressions from the pre-launch review. */
import { expect, test } from 'vitest';
import { CampaignSim } from '@/campaign/sim';
import { BattleSim } from '@/battle/sim';
import { FACTION } from '@/data/factions';
import { UNIT } from '@/data/units';
import type { BattleSetup, FactionId } from '@/core/types';
import * as G from './campaign-geo';
const geo = (Object.values(G).find(v => typeof v === 'function') as () => never)();
const make = (p: FactionId = 'dads') => CampaignSim.create(geo, { player: p, difficulty: 1, seed: 7, party: ['A', 'B', 'C', 'D', 'E'] });
test('cancelling recruitment never makes money', () => {
  const s = make(), me = s.state.factions.dads, a = Object.values(s.state.armies).find(x => x.hasParty)!;
  s.issue({ t: 'skill', char: a.general!, skill: 'coupon' }); s.issue({ t: 'skill', char: a.general!, skill: 'coupon' });
  for (const r of s.recruitable('roseville').filter(x => x.ok)) { const before = me.scrip; expect(s.issue({ t: 'recruit', region: 'roseville', unit: r.def.id }).ok).toBe(true); s.issue({ t: 'cancelRecruit', region: 'roseville', index: 0 }); expect(me.scrip).toBeLessThan(before); }
});
test('conquest waits for the captured-town decision', () => {
  const s = make(), ids = Object.keys(s.state.regions); for (const id of ids.slice(0, 26)) s.state.regions[id].owner = 'dads'; const last = ids[25];
  s.state.pending.push({ kind: 'captured', region: last, from: 'wild', options: ['occupy', 'loot', 'raze'] }); const n = Object.values(s.state.regions).filter(r => r.owner === 'dads').length;
  s.issue({ t: 'captured', option: 'raze' }); expect(Object.values(s.state.regions).filter(r => r.owner === 'dads').length).toBe(n - 1); expect(s.state.victory).toBe(n - 1 >= 26 ? 'conquest' : 'none');
});
test('a stranded wagon party joins another army', () => {
  const s = make(), a = Object.values(s.state.armies).find(x => x.hasParty)!; a.hasParty = false; s.issue({ t: 'stance', army: a.id, stance: 'camp' }); expect(Object.values(s.state.armies).some(x => x.faction === 'dads' && x.hasParty)).toBe(true);
});
test('hero wounds persist and results freeze at the winning tick', () => {
  const side = (f: FactionId, me: boolean) => ({ faction: f, name: f, general: null, mods: {}, morale: 80, isPlayer: me, units: FACTION[f].startArmy.map((d, i) => ({ uid: f + i, def: d, count: UNIT[d].count, xp: 0 })) });
  const setup: BattleSetup = { id: 't', seed: 3, sides: [side('dads', true), side('chaz', false)], region: 'boise', at: { x: 0, z: 0 }, biome: 'plains', elevation: 500, month: 5, weather: 'clear', hour: 12, river: false, siege: null, playerSide: 0, difficulty: 1 };
  const b = new BattleSim(setup, { scale: .5 }); b.begin(); b.step(.05); expect(b.possess(0, 1)).toBe(true); b.heroes[0]!.hp = 1; b.heroes[0]!.stamina = 1; b.possess(0, null); expect(b.possess(0, 1)).toBe(true); expect(b.heroes[0]!.hp / b.heroes[0]!.hpMax).toBeLessThan(.1); expect(b.heroes[0]!.stamina).toBeLessThan(20); b.possess(0, null);
  b.concede(1); const r = JSON.stringify(b.result()); for (let i = 0; i < 200; i++) b.step(.05); expect(JSON.stringify(b.result())).toBe(r);
});
