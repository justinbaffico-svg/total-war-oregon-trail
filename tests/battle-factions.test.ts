import { describe, expect, it } from 'vitest';
import { FACTIONS } from '@/data/factions';
import { fight, finite, setup, side } from './battle-helpers';

const F = FACTIONS.filter(f => f.startArmy.length), B = ['plains', 'forest', 'alpine', 'redrock', 'playa', 'coast', 'desert'] as const, W = ['clear', 'rain', 'snow', 'fog', 'dust', 'smoke'] as const;
describe('every faction v every other, AI v AI', () => {
  it.each(F.slice(0, -1).map((f, i) => [f.id, i] as const))('%s', (_, i) => {
    for (let j = i + 1; j < F.length; j++) { const [a, b] = (i + j) & 1 ? [F[i], F[j]] : [F[j], F[i]], k = i * 7 + j, { sim, r } = fight(setup(side(a.id, a.startArmy, 'a'), side(b.id, b.startArmy, 'b'), { seed: k, id: a.id + b.id, biome: B[k % 7], weather: W[k % 6], river: k % 4 === 0, siege: k % 5 === 0 ? { walls: (k % 4) as 0 | 1 | 2 | 3, size: ((k % 4) + 1) as 1 | 2 | 3 | 4, arch: b.arch } : null }), { scale: .5 }); const tag = `${a.id} v ${b.id}`;
      expect(sim.phase, tag).toBe('over'); expect(finite(sim), tag).toBe(''); expect(sim.time, tag).toBeLessThan(sim.timeLimit); expect(r.sides[0].lost + r.sides[1].lost, tag).toBeGreaterThan(10); for (const s of r.sides) for (const u of s.units) expect(u.remaining, tag).toBeGreaterThanOrEqual(0); }
  }, 120000);
});
