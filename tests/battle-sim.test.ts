import { describe, expect, it } from 'vitest';
import { Anim } from '@/core/types';
import type { AbilityId, BattleEvent } from '@/core/types';
import { UNITS } from '@/data/units';
import { ABILITY_INFO, BattleSim } from '@/battle/sim';
import { fight, finite, setup, side } from './battle-helpers';

const L = (id: string, n: number) => Array(n).fill(id) as string[];
/** both seats, several seeds; returns A's win rate and average losses */
function series(a: string[], b: string[], seeds = 4) { let win = 0, n = 0, la = 0, lb = 0; for (let s = 1; s <= seeds; s++) for (const flip of [false, true]) { const A = side('dads', a, 'a'), B = side('bigsky', b, 'b'), { r } = fight(setup(flip ? B : A, flip ? A : B, { seed: s, id: 's' + s })); const ia = flip ? 1 : 0; n++; if (r.winner === ia) win++; la += r.sides[ia].lost; lb += r.sides[1 - ia].lost; } return { rate: win / n, la: la / n, lb: lb / n }; }

describe('battle sim', () => {
  it('is deterministic', () => { const run = () => { const { sim, r } = fight(setup(side('deseret', ['bicycle_elders', 'ward_militia', 'food_storage_slingers'], 'a'), side('chaz', ['black_bloc', 'umbrella_phalanx', 'molotov_mixologists'], 'b'))); return JSON.stringify(r) + sim.soldiers.x.join(); }; expect(run()).toBe(run()); });
  it('mirrored fight is about fair', () => { const r = series(L('cargo_shorts', 3), L('cargo_shorts', 3), 6); expect(r.rate).toBeGreaterThan(.2); expect(r.rate).toBeLessThan(.8); });
  it('spears beat cavalry head on', () => { const r = series(['posted_signs'], ['rodeo_circuit']); expect(r.rate).toBeGreaterThan(.8); });
  it('cavalry smashes ranged', () => { const r = series(['rodeo_circuit'], ['youth_coaches']); expect(r.rate).toBeGreaterThan(.8); expect(r.la).toBeLessThan(r.lb); });
  it('a charge into the rear breaks a unit sooner than one from the front', () => {
    const go = (rear: boolean, seed: number) => { const s = new BattleSim(setup(side('dads', ['mower_cavalry'], 'a'), side('bigsky', ['ranch_hands'], 'b'), { seed, id: 'f' + seed }), { localSide: 0, ai: [false, false] }); s.order({ t: 'place', unit: 1, x: 0, z: 150, facing: rear ? 0 : Math.PI, width: 20 }, 1); s.begin(); s.order({ t: 'toggle', units: [1], what: 'guard' }, 1); s.order({ t: 'attack', units: [0], target: 1 }, 0); let hit = 0; for (let k = 0; k < 6000 && s.units[1].steady; k++) { s.step(.05); if (!hit && s.units[1].meleeT > 0) hit = s.time; } return s.time - hit; };
    let front = 0, rear = 0; for (let k = 1; k < 6; k++) { front += go(false, k); rear += go(true, k); } process.stdout.write(`cavalry charge breaks infantry in: front ${(front / 5).toFixed(0)} s, rear ${(rear / 5).toFixed(0)} s\n`); expect(rear).toBeLessThan(front);
  });
  it('siege engines breach and the attacker can win', () => {
    const { r, ev, sim } = fight(setup(side('dads', ['mower_cavalry', 'smoker_cannon', 'smoker_cannon', 'cargo_shorts', 'cargo_shorts', 'grill_sergeants', 'grill_sergeants', 'hoa_board', 'youth_coaches', 'garage_technical'], 'a'), side('tech', ['vest_guard', 'unpaid_interns', 'laser_pointers', 'laser_pointers'], 'b'), { siege: { walls: 3, size: 3, arch: 'glass', landmark: 'goldengate' } }));
    expect(ev.some(e => e.t === 'wall' && e.broken)).toBe(true); expect(sim.breaches).toBeGreaterThan(0); expect(r.winner).toBe(0); expect(finite(sim)).toBe('');
  });
  it('infantry can force a gate without engines', () => { const { sim } = fight(setup(side('bigsky', L('ranch_hands', 8), 'a'), side('tech', ['unpaid_interns', 'laser_pointers'], 'b'), { siege: { walls: 2, size: 2, arch: 'ranch' } })); expect(sim.field.walls.some(w => w.gate && w.broken)).toBe(true); expect(sim.winner).toBe(0); });
  it('holding the plaza for 60 s wins', () => {
    const s = new BattleSim(setup(side('dads', ['cargo_shorts'], 'a'), side('tech', ['unpaid_interns'], 'b'), { siege: { walls: 0, size: 1, arch: 'suburb' } }), { localSide: 0, ai: [false, false] }); s.begin(); const c = s.field.capture!; s.order({ t: 'move', units: [1], x: 250, z: 300, run: true }, 1); for (let i = 0; i < 500; i++) s.step(.1); s.units[1].guard = true; s.order({ t: 'move', units: [0], x: c.x, z: c.z - 14, run: true }, 0); const ev: BattleEvent[] = []; for (let i = 0; i < 2600 && s.phase !== 'over'; i++) { s.step(.1); ev.push(...s.drain()); } expect(ev.some(e => e.t === 'capture')).toBe(true); expect(s.captureProgress).toBe(1); expect(s.result().winner).toBe(0);
  });
  it('orders: move, width, queue, formation, halt, ownership and deploy clamp', () => {
    const s = new BattleSim(setup(side('dads', ['cargo_shorts', 'rake_wall', 'youth_coaches'], 'a'), side('tech', ['unpaid_interns'], 'b')), { localSide: 0, ai: [false, false] }), R = s.field.deploy[0];
    s.order({ t: 'place', unit: 0, x: 999, z: 999, facing: 0, width: 30 }, 0); expect(s.units[0].x).toBeLessThanOrEqual(R.x1 + 1); expect(s.units[0].z).toBeLessThanOrEqual(R.z1 + 3); s.begin(); const x0 = s.units[3].x; s.order({ t: 'move', units: [3], x: 0, z: 0 }, 0); expect(s.units[3].dest).toBeNull();
    const gap = Math.hypot(s.units[1].x - s.units[2].x, s.units[1].z - s.units[2].z); s.order({ t: 'move', units: [1, 2], x: 0, z: -60, facing: 0, run: true }, 0); s.order({ t: 'move', units: [1, 2], x: 30, z: -40, facing: 0, queue: true }, 0); for (let i = 0; i < 1000; i++) s.step(.1); expect(Math.hypot((s.units[1].x + s.units[2].x) / 2 - 30, (s.units[1].z + s.units[2].z) / 2 + 40)).toBeLessThan(6); expect(Math.abs(Math.hypot(s.units[1].x - s.units[2].x, s.units[1].z - s.units[2].z) - gap)).toBeLessThan(6); expect(Math.abs(s.units[3].x - x0)).toBeLessThan(1);
    for (const f of ['line', 'loose', 'column', 'wedge', 'square', 'mob'] as const) { s.order({ t: 'formation', units: [0, 1], formation: f }, 0); for (let i = 0; i < 40; i++) s.step(.1); expect(s.units[0].formation).toBe(f); } s.order({ t: 'halt', units: [1] }, 0); expect(s.units[1].dest).toBeNull(); expect(finite(s)).toBe('');
  });
  it('every ability is usable', () => {
    for (const id of Object.keys(ABILITY_INFO) as AbilityId[]) {
      const def = UNITS.find(u => u.abilities.includes(id))!; expect(def, id).toBeTruthy(); const s = new BattleSim(setup(side('dads', [def.id, 'cargo_shorts'], 'a'), side('bigsky', ['rodeo_circuit', 'ranch_hands', 'grizzly'], 'b')), { localSide: 0, ai: [false, false] }); s.begin(); s.drain();
      const u = s.units[0]; for (const e of s.units) if (e.side === 1) { const dx = u.x - e.x + e.index * 6 - 18, dz = u.z + 24 - e.z; for (let k = e.first; k < e.first + e.count; k++) { s.soldiers.x[k] += dx; s.soldiers.z[k] += dz; } e.ax += dx; e.az += dz; e.guard = true; } for (let i = 0; i < 6; i++) s.step(.05); s.drain();
      s.order({ t: 'ability', unit: 0, id }, 0); const ev = s.drain(), hit = ev.find(e => e.t === 'ability'); expect(hit, id).toMatchObject({ t: 'ability', id }); expect(ev.some(e => e.t === 'bark'), id).toBe(true); expect(u.abilities.find(a => a.id === id)!.cd).toBeGreaterThan(0); for (let i = 0; i < 200; i++) s.step(.1); expect(finite(s), id).toBe('');
      s.order({ t: 'ability', unit: 0, id }, 0); if (u.abilities.find(a => a.id === id)!.cd > 0) expect(s.drain().some(e => e.t === 'ability' && e.id === id && e.unit === 0)).toBe(false);
    }
  });
  it('a hero carves through a crowd, and can die', () => {
    const s = new BattleSim(setup(side('dads', ['cargo_shorts'], 'a'), side('bigsky', ['ranch_hands', 'ranch_hands'], 'b')), { localSide: 0, ai: [false, true] }); s.begin(); expect(s.possess(0, 1)).toBe(false); expect(s.possess(0, 0)).toBe(true); const I = s.inputs[0], S = s.soldiers, ev: BattleEvent[] = []; let best = 0, lived = 0;
    for (let i = 0; i < 4000 && s.heroes[0]; i++) { const h = s.heroes[0]!, x = S.x[h.soldier], z = S.z[h.soldier]; let b = -1, bd = 1e9; for (let j = 0; j < S.n; j++) if (s.units[S.unit[j]].side === 1 && S.hp[j] > 0 && S.show[j]) { const d = Math.hypot(S.x[j] - x, S.z[j] - z); if (d < bd) { bd = d; b = j; } } if (b < 0) break; const dx = S.x[b] - x, dz = S.z[b] - z; I.yaw = Math.atan2(dx, dz); I.mx = bd > 1.6 ? dx / bd : 0; I.mz = bd > 1.6 ? dz / bd : 0; I.run = bd > 12; I.attack = bd < 3 && i % 4 < 2; I.heavy = bd < 3 && i % 90 === 0; I.dodge = i % 70 === 0 && bd < 4; I.block = false; best = Math.max(best, h.kills); s.step(.05); ev.push(...s.drain()); lived = s.time; }
    expect(best).toBeGreaterThan(8); expect(ev.some(e => e.t === 'heroKill')).toBe(true); expect(finite(s)).toBe(''); process.stdout.write(`hero: ${best} kills, hp ${Math.round(s.heroes[0]?.hp ?? 0)}, hits taken ${ev.filter(e => e.t === 'heroHit').length}, stood ${lived.toFixed(0)} s, ${s.heroes[0] ? 'alive' : 'dead'}\n`);
    const h2 = new BattleSim(setup(side('dads', ['cargo_shorts'], 'a'), side('bigsky', ['ranch_hands'], 'b')), { localSide: 0, ai: [false, false] }); h2.begin(); h2.possess(0, 0); h2.hurt(h2.heroes[0]!.soldier, 1e6, h2.units[1], false, false); expect(h2.heroes[0]).toBeNull(); expect(h2.drain().some(e => e.t === 'heroDead')).toBe(true); expect(h2.units[0].possessed).toBe(false);
  });
  it('concede, result and scaling report campaign counts', () => { const s = new BattleSim(setup(side('dads', ['cargo_shorts', 'garage_technical'], 'a'), side('tech', ['unpaid_interns'], 'b')), { localSide: 0, scale: .5 }); expect(s.units[0].count).toBe(40); expect(s.units[1].count).toBe(3); s.begin(); s.concede(0); const r = s.result(); expect(r.winner).toBe(1); expect(r.sides[0].units.map(u => u.remaining)).toEqual([80, 5]); expect(s.soldiers.anim.every(a => a <= Anim.Climb)).toBe(true); });
  it('perf: 2,800 soldiers in melee', () => {
    const a = [...L('ward_militia', 9), ...L('food_storage_slingers', 5), 'twelve_passenger'], b = [...L('black_bloc', 11), ...L('picket_line', 3), 'art_bus'], s = new BattleSim(setup(side('deseret', a, 'a'), side('chaz', b, 'b'), { biome: 'forest', siege: null }), { localSide: null, scale: 1.12 }); s.begin(); let n = 0, tot = 0, worst = 0, peak = 0; const w: number[] = [];
    while (s.phase !== 'over' && s.time < 180) { const t0 = performance.now(); s.step(.05); const dt = performance.now() - t0; n++; tot += dt; worst = Math.max(worst, dt); w.push(dt); if (n % 100 === 0) { peak = Math.max(peak, w.reduce((q, v) => q + v, 0) / w.length); w.length = 0; } s.drain(); }
    process.stdout.write(`perf: ${s.soldiers.n} soldiers, avg ${(tot / n).toFixed(2)} ms/step, busiest 5 s avg ${peak.toFixed(2)} ms, worst single ${worst.toFixed(1)} ms\n`); expect(s.soldiers.n).toBeGreaterThan(2600); expect(tot / n).toBeLessThan(12);
  });
});
