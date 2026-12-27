/** Faster-than-realtime renders of the real engine, for the dev harness and automated loudness checks. */
import type { FactionId, MusicMood, Sfx } from '@/core/types';
import { Bank } from './bank';
import { Band } from './band';
import { rng } from './dsp';
import { AudioEngine, Mixer, type AmbKind } from './engine';
import { Player } from './score';

const bank = new Bank(44100);
async function run(seconds: number, begin: (e: AudioEngine) => void, step?: (e: AudioEngine, t: number) => void, seed = 7): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(2, Math.ceil(seconds * 44100), 44100), e = new AudioEngine(c, bank, seed); e.mix.volumes(1, 1, 1, true); begin(e); e.tick(2);
  for (let t = 1; t < seconds; t++) void c.suspend(t).then(() => { step?.(e, t); e.tick(2); return c.resume(); });
  return c.startRendering();
}
export const renderOffline = (mood: MusicMood, faction: FactionId | undefined, seconds: number, section = 0) => run(seconds, e => e.music(mood, faction, { instant: true, section: section || undefined }));
export const renderSfx = (s: Sfx, variant = 0, seconds = 4) => run(seconds + 1, () => {}, (e, t) => { if (t === 1) e.desk.play(s, { variant }); });
export const renderAmbience = (k: AmbKind, level: number, seconds: number) => run(seconds, e => e.amb.set(k, level));
/** worst case: full battle music, bed and a storm of overlapping effects */
export const renderStress = (seconds: number) => { const L: Sfx[] = ['explosion', 'gun', 'sword', 'hit', 'charge', 'wallBreak', 'crowdCheer', 'goose', 'war', 'bass', 'splat', 'fire', 'horn']; return run(seconds, e => { e.music('battle', 'chaz', { instant: true }); e.amb.set('battle', 1); }, (e, t) => { for (let i = 0; i < 13; i++) e.desk.play(L[(i + t) % L.length], { vol: 1.2, pan: i / 6 - 1 }); }); };
/** the campaign/trail/battle hand-offs, one every 5 s */
export const renderHandoffs = () => { const M: [MusicMood, FactionId?][] = [['campaign', 'deseret'], ['trail'], ['campaign', 'deseret'], ['battle', 'deseret'], ['victory', 'deseret'], ['silence']]; return run(32, e => e.music(...M[0]), (e, t) => { if (t % 5 === 0 && M[t / 5]) e.music(...M[t / 5]); }); };
/** a single layer stack or lead line in isolation, for balancing the band */
export async function renderPart(lay: string, mel?: [string, string, number?, number?], ch = 'D|C|G|D', bpm = 92, bars = 8, minor = false) {
  const s = bars * 240 / bpm + 1, c = new OfflineAudioContext(2, Math.ceil(s * 44100), 44100), mix = new Mixer(c, bank), r = rng(5), band = new Band(c, bank, mix.musicDry, mix.musicWet, r), p = new Player({ bpm, swing: 0, trim: 1, intro: [], form: () => [{ n: bars, ch, lay, mel: mel ? [mel] : undefined, minor }] }, r);
  for (let b = 0; b < bars; b++) for (const e of p.next()) band.play(e.i, .1 + (b * 4 + e.b) * 60 / bpm, e.m, e.d * 60 / bpm, e.v, { from: e.from, stop: e.stop }); return c.startRendering();
}
