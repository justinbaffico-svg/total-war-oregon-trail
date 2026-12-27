import type { BattleEvent, BattleSetup, FactionId, SideSetup } from '@/core/types';
import { UNIT } from '@/data/units';
import { BattleSim } from '@/battle/sim';

export const side = (faction: FactionId, units: string[], tag: string): SideSetup => ({ faction, name: tag, general: { id: tag + 'g', name: 'Captain ' + tag, faction, role: 'general', level: 1, xp: 0, skillPoints: 0, skills: [], traits: [], age: 40, seed: 1, alive: true, loyalty: 50 }, units: units.map((def, i) => ({ uid: tag + i, def, count: UNIT[def].count, xp: 0 })), mods: {}, morale: 70, isPlayer: false });
export const setup = (a: SideSetup, b: SideSetup, o: Partial<BattleSetup> = {}): BattleSetup => ({ id: 'test', seed: 11, sides: [a, b], region: 'boise', at: { x: 0, z: 0 }, biome: 'plains', elevation: 0, month: 5, weather: 'clear', hour: 12, river: false, siege: null, playerSide: null, difficulty: 1, ...o });
/** AI v AI to the end */
export function fight(s: BattleSetup, opts: { scale?: number } = {}) { const sim = new BattleSim(s, { localSide: null, ...opts }), ev: BattleEvent[] = []; sim.begin(); while (sim.phase !== 'over' && sim.time < sim.timeLimit + 5) { sim.step(.25); for (const e of sim.drain()) if (e.t !== 'missile' && e.t !== 'impact' && e.t !== 'hit' && e.t !== 'death') ev.push(e); } return { sim, ev, r: sim.result() }; }
export const finite = (sim: BattleSim) => { const S = sim.soldiers; for (const k of ['x', 'y', 'z', 'rot', 'hp', 'speed', 'animT'] as const) for (let i = 0; i < S.n; i++) if (!Number.isFinite(S[k][i])) return `${k}[${i}]`; return ''; };
