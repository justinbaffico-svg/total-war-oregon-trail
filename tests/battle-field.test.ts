import { describe, expect, it } from 'vitest';
import type { Biome } from '@/core/types';
import { makeField } from '@/battle/sim/field';
import { BUILDING, DEEP, GROUND, Nav, NAV_N } from '@/battle/sim/nav';
import { setup, side } from './battle-helpers';

const A = side('dads', ['cargo_shorts'], 'a'), B = side('tech', ['unpaid_interns'], 'b');
const BIOMES: Biome[] = ['rainforest', 'forest', 'plains', 'desert', 'redrock', 'alpine', 'playa', 'coast', 'sagebrush', 'farmland'];
describe('battlefield', () => {
  it('is deterministic and seed dependent', () => {
    const mk = (seed: number) => makeField(setup(A, B, { seed, river: true, siege: { walls: 3, size: 3, arch: 'suburb', landmark: 'needle' } })), a = mk(5), b = mk(5), c = mk(6);
    expect(Buffer.from(a.heights.buffer).equals(Buffer.from(b.heights.buffer))).toBe(true); expect(JSON.stringify([a.trees, a.structures, a.props, a.walls, a.roads])).toBe(JSON.stringify([b.trees, b.structures, b.props, b.walls, b.roads])); expect(JSON.stringify(a.trees)).not.toBe(JSON.stringify(c.trees));
  });
  it.each(BIOMES)('%s: finite, and the attacker can reach the defender', biome => {
    for (const river of [false, true]) for (const siege of [null, { walls: 2 as const, size: 4 as const, arch: 'glass' as const }]) for (let seed = 1; seed < 5; seed++) {
      const f = makeField(setup(A, B, { seed, biome, river, siege })); expect(f.heights.length).toBe(257 * 257); expect(f.heights.every(Number.isFinite)).toBe(true);
      const nav = new Nav(f), fl = new Uint16Array(NAV_N * NAV_N), g = f.capture ?? { x: 0, z: 150 }, from = { x: 0, z: 0 }; nav.nearestFree(0, -170, GROUND | DEEP | BUILDING, from); const goal = nav.nearestFree(g.x, g.z, GROUND | DEEP | BUILDING, { x: 0, z: 0 });
      nav.flow(fl, goal.x, goal.z, GROUND | DEEP | BUILDING | 4 | 8, 30, 0, from.x, from.z); expect(fl[nav.ncell(from.x, from.z)], `${biome} river=${river} siege=${!!siege} seed=${seed}`).toBeLessThan(65535);
    }
  });
  it('sieges have a closed wall ring, a gate on the road and a plaza', () => {
    for (const size of [1, 2, 3, 4] as const) { const f = makeField(setup(A, B, { siege: { walls: 3, size, arch: 'casino' } })), W = f.walls; W.forEach((w, i) => { const n = W[(i + 1) % W.length]; expect(Math.hypot(w.bx - n.ax, w.bz - n.az)).toBeLessThan(.01); expect(w.id).toBe(i); }); expect(W.filter(w => w.gate).length).toBe(size >= 3 ? 2 : 1); expect(W.some(w => w.tower)).toBe(true); expect(f.capture).toBeTruthy(); expect(f.structures.some(s => s.kind === 'landmark')).toBe(true); expect(f.structures.length).toBeGreaterThan(14); }
    expect(makeField(setup(A, B, { siege: { walls: 0, size: 2, arch: 'farm' } })).walls).toHaveLength(0);
  });
});
