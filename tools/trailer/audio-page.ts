/** Renders the whole soundtrack offline with the game's own band, mixer and effects desk. */
import { Bank } from '@/audio/bank'; import { Band } from '@/audio/band'; import { rng } from '@/audio/dsp'; import { Ambience, Mixer, SfxDesk } from '@/audio/engine'; import { Player } from '@/audio/score';
type Fx = { t: number; s: string; vol?: number; pan?: number; rate?: number; variant?: number };
const bank = new Bank(48000);
(window as never as { render: unknown }).render = async (score: never, seconds: number, fx: Fx[], amb: [number, string, number][], vol: [number, number]) => {
  const c = new OfflineAudioContext(2, Math.ceil(seconds * 48000), 48000), mix = new Mixer(c, bank), r = rng(11), band = new Band(c, bank, mix.musicDry, mix.musicWet, r), desk = new SfxDesk(c, bank, mix, rng(3)), am = new Ambience(c, bank, mix, rng(4)), S = score as { bpm: number; intro: { n: number }[]; form?: unknown };
  mix.volumes(1, vol[0], vol[1], true); S.form = () => S.intro; const p = new Player(S as never, r), spb = 60 / S.bpm, bars = S.intro.reduce((a, s) => a + s.n, 0);
  for (let b = 0; b < bars; b++) for (const e of p.next()) band.play(e.i, .004 + (b * 4 + e.b) * spb, e.m, e.d * spb, e.v, { from: e.from, stop: e.stop });
  /* effects start on 1/100 s steps so the desk can duck and limit voices exactly as it does in the game */
  const at = new Map<number, (() => void)[]>(), add = (t: number, f: () => void) => { const k = Math.max(0, Math.round(t * 100)); at.set(k, [...(at.get(k) ?? []), f]); };
  for (const x of fx) add(x.t, () => desk.play(x.s as never, x)); for (const [t, k, l] of amb) add(t, () => am.set(k as never, l)); for (let t = 0; t < seconds; t++) add(t + .005, () => am.pump(c.currentTime + 1.5));
  for (const [k, f] of at) { if (k === 0) f.forEach(g => g()); else if (k / 100 < seconds) void c.suspend(k / 100).then(() => { f.forEach(g => g()); return c.resume(); }); }
  const b = await c.startRendering(), n = b.length, o = new Float32Array(n * 2), L = b.getChannelData(0), R = b.getChannelData(1); for (let i = 0; i < n; i++) { o[i * 2] = L[i]; o[i * 2 + 1] = R[i]; } const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s);
};
