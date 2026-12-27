/** The daily challenge has to be a fight, not a formality, in either direction. */
import { expect, it } from 'vitest';
import { BattleSim } from '@/battle/sim';
import { dailyChallenge, scoreBattle } from '@/online/rules';
import { SCORE_CAP } from '@/net/shared';

it('dailies run to a result under the real sim, and both sides win some', { timeout: 300_000 }, () => {
  const N = +(process.env.DAILIES ?? 10), wins = [0, 0], start = Date.parse('2027-01-04T12:00:00Z'); /* a robot plays your side, so a person should do better */
  for (let i = 0; i < N; i++) {
    const day = new Date(start + i * 864e5).toISOString().slice(0, 10), d = dailyChallenge(day), sim = new BattleSim(d.setup, { scale: .5, localSide: 0, ai: [true, true] }); sim.begin(); for (let t = 0; t < 1300 && sim.phase !== 'over'; t += .5) { sim.step(.5); sim.drain(); }
    const r = sim.result(), s = scoreBattle(r, d.setup); wins[r.winner]++; expect(sim.phase).toBe('over'); expect(s).toBeGreaterThanOrEqual(0); expect(s).toBeLessThanOrEqual(SCORE_CAP.daily); console.log(`${day} ${r.winner ? 'loss' : 'WIN '} ${String(r.seconds).padStart(4)}s kept ${Math.round(100 - 100 * r.sides[0].lost / (r.sides[0].lost + r.sides[0].units.reduce((n, u) => n + u.remaining, 0)))}% score ${s}  ${d.title}`);
  }
  console.log('robot record', wins); if (N >= 10) { expect(wins[0]).toBeGreaterThan(0); expect(wins[1]).toBeGreaterThan(0); }
});
