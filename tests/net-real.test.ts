/** Bandwidth and agreement with the real battle simulation. */
import { expect, it } from 'vitest';
import { BattleSim } from '@/battle/sim';
import { SnapDecoder, SnapEncoder, describe as describeSim } from '@/net/codec';
import { DEFAULT_OPTS } from '@/net/shared';
import { PRESETS, buildArmy, buildSetup } from '@/online/rules';

for (const [mode, scale] of [['field', .75], ['field', 1], ['siege', 1]] as const) it(`real ${mode} battle at scale ${scale} fits the wire`, () => {
  const setup = buildSetup({ id: 't', seed: 7, opts: { ...DEFAULT_OPTS, mode, region: mode === 'siege' ? 'boise' : 'bakercity' }, playerSide: null, armies: [{ faction: 'dads', name: '', units: buildArmy('dads', 6000) }, { faction: 'stumptown', name: '', units: buildArmy('stumptown', 6000, PRESETS[2]) }] });
  const sim = new BattleSim(setup, { scale, localSide: null, ai: [true, true] }), enc = new SnapEncoder(sim), dec = new SnapDecoder(describeSim(sim, 1)); sim.begin(); let bytes = 0, sec = 0, peak = 0, win = 0, winner = -1, worst = 0; const per: number[] = [];
  for (let t = 0; t < 900 && winner < 0; t += .1) {
    sim.step(.1); const ev = sim.drain(), b = enc.encode({ stamp: t * 1000, ready: [true, true], deployLeft: 0, key: false }, ev), s = dec.decode(b)!; bytes += b.length; win += b.length; sec += .1; if (per.length < sec - 1) { per.push(win); peak = Math.max(peak, win); win = 0; }
    const S = sim.soldiers; for (let i = 0; i < S.n; i += 7) if (S.show[i]) { worst = Math.max(worst, Math.abs(s.x[i] - S.x[i]), Math.abs(s.z[i] - S.z[i])); expect(s.flags[i] & 15).toBe(S.anim[i]); } for (const e of s.events) if (e.t === 'end') winner = e.winner; dec.recycle(s);
  }
  console.log(`real ${mode} x${scale}: ${sim.soldiers.n} soldiers, ${sec.toFixed(0)} s, mean ${(bytes / sec / 1024).toFixed(1)} KB/s, peak second ${(peak / 1024).toFixed(1)} KB, winner ${winner}`);
  expect(winner).toBe(sim.result().winner); expect(worst).toBeLessThan(.2); expect(bytes / sec / 1024).toBeLessThan(60);
});
