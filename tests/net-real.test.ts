/** Bandwidth and agreement with the real battle simulation. */
import { afterEach, expect, it, vi } from 'vitest';
import { BattleSim } from '@/battle/sim';
import { SnapDecoder, SnapEncoder, checkInit, describe as describeSim, type BattleInit } from '@/net/codec';
import { makeField } from '@/battle/sim/field';
import { HostSession, RemoteBattleSim, type Peer } from '@/net/remote';
import { DEFAULT_OPTS } from '@/net/shared';
import { PRESETS, buildArmy, buildSetup } from '@/online/rules';

for (const [mode, scale] of [['field', .75], ['field', 1], ['siege', 1]] as const) it(`real ${mode} battle at scale ${scale} fits the wire`, () => {
  const setup = buildSetup({ id: 't', seed: 7, opts: { ...DEFAULT_OPTS, mode, region: mode === 'siege' ? 'boise' : 'bakercity' }, playerSide: null, armies: [{ faction: 'dads', name: '', units: buildArmy('dads', 6000) }, { faction: 'stumptown', name: '', units: buildArmy('stumptown', 6000, PRESETS[2]) }] });
  const sim = new BattleSim(setup, { scale, localSide: null, ai: [true, true] }), enc = new SnapEncoder(sim), dec = new SnapDecoder(describeSim(sim, 'm1')); sim.begin(); let bytes = 0, sec = 0, peak = 0, win = 0, winner = -1, worst = 0; const per: number[] = [];
  for (let t = 0; t < 900 && winner < 0; t += .1) {
    sim.step(.1); const ev = sim.drain(), b = enc.encode({ stamp: t * 1000, ready: [true, true], deployLeft: 0, key: false }, ev), s = dec.decode(b)!; bytes += b.length; win += b.length; sec += .1; if (per.length < sec - 1) { per.push(win); peak = Math.max(peak, win); win = 0; }
    const S = sim.soldiers; for (let i = 0; i < S.n; i += 7) if (S.show[i]) { worst = Math.max(worst, Math.abs(s.x[i] - S.x[i]), Math.abs(s.z[i] - S.z[i])); expect(s.flags[i] & 15).toBe(S.anim[i]); } for (const e of s.events) if (e.t === 'end') winner = e.winner; dec.recycle(s);
  }
  console.log(`real ${mode} x${scale}: ${sim.soldiers.n} soldiers, ${sec.toFixed(0)} s, mean ${(bytes / sec / 1024).toFixed(1)} KB/s, peak second ${(peak / 1024).toFixed(1)} KB, winner ${winner}`);
  expect(winner).toBe(sim.result().winner); expect(worst).toBeLessThan(.2); expect(bytes / sec / 1024).toBeLessThan(60);
});

afterEach(() => { vi.useRealTimers(); });
it('the guest reaches the same verdict and the same casualty list by itself, however the battle ends', { timeout: 240_000 }, () => {
  vi.useFakeTimers({ toFake: ['performance'] }); let kinds = 0;
  for (const [seed, mode, f, g] of [[1, 'field', 'dads', 'tech'], [2, 'field', 'bigsky', 'chaz'], [3, 'field', 'house', 'deseret'], [4, 'siege', 'highcmd', 'spuds'], [5, 'siege', 'dads', 'burners'], [6, 'field', 'wild', 'stumptown']] as const) {
    const setup = buildSetup({ id: 't' + seed, seed, opts: { ...DEFAULT_OPTS, mode, walls: 1, scale: .5 }, playerSide: null, armies: [{ faction: f, name: '', units: buildArmy(f, 6000) }, { faction: g, name: '', units: buildArmy(g, mode === 'siege' ? 3000 : 6000) }] }), field = makeField(setup); let raw: unknown, guest: RemoteBattleSim | null = null, hostSays = -1, guestSays: number | null = -1;
    const sim = new BattleSim(setup, { scale: .5, localSide: 0, ai: [true, true] }), host = new HostSession(sim, { json: d => { if ((d as Peer).t === 'init') raw = d; else guest?.onJson(d as Peer); }, bin: b => guest?.onBin(b), backlog: () => 0 }, { match: 'm', ticker: false, deploySeconds: 0, onEnd: r => { hostSays = r.winner; } });
    const init = checkInit(raw, setup, .5, 'm', field.walls.length); expect(typeof init, String(init)).toBe('object'); guest = new RemoteBattleSim(setup, init as BattleInit, { json: d => host.onJson(d as Peer), bin: b => host.onBin(b), backlog: () => 0 }, { side: 1, field, onEnd: (_, v) => { guestSays = v; } }); host.onJson({ t: 'loaded' });
    for (let k = 0; k < 14000 && (sim.phase as string) !== 'over'; k++) { vi.advanceTimersByTime(95); host.step(0); guest.step(0); host.drain(); guest.drain(); } (host as unknown as { send(t: number): void }).send(performance.now()); for (let k = 0; k < 20; k++) { vi.advanceTimersByTime(95); guest.step(0); }
    const a = host.result(), b = guest.result(); console.log(`seed ${seed} ${mode}: winner ${a.winner} in ${a.seconds}s, guest says ${guestSays}, capture ${sim.captureProgress.toFixed(2)}, lost ${a.sides.map(s => s.lost)} / ${b.sides.map(s => s.lost)}`); expect(guestSays).toBe(a.winner); void hostSays; kinds |= 1 << a.winner;
    expect(b.sides.map(s => s.units.map(u => u.remaining))).toEqual(a.sides.map(s => s.units.map(u => u.remaining))); expect(b.sides.map(s => s.generalDead)).toEqual(a.sides.map(s => s.generalDead)); expect(b.sides.map(s => s.units.map(u => u.kills))).toEqual(a.sides.map(s => s.units.map(u => u.kills))); host.dispose();
  }
  expect(kinds).toBe(3);
});
