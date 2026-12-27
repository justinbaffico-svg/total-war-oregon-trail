import type { AudioApi, FactionId, MusicMood, Sfx } from '@/core/types';
import { Bank, instKeys, sfxKeys } from './bank';
import { AudioEngine, type AmbKind } from './engine';

const CORE = ['gtr', 'bass', 'banjo', 'kick', 'snare', 'brush', 'swish', 'taiko', 'taikoHi', 'rimtk', 'stomp', 'clap', 'shaker', 'tom', 'crash', 'timp', 'jaw', 'nkick', 'nsnare', 'nhat', 'piano', 'glock', 'bell'];
/** The whole soundtrack, synthesized. Safe to call anywhere: without WebAudio it is a silent no-op. */
export function createAudio(): AudioApi {
  let ctx: AudioContext | null = null, eng: AudioEngine | null = null, dead = false, timer = 0, want: { m: MusicMood; f?: FactionId } = { m: 'silence' }, amb: { k: AmbKind; l: number } = { k: 'none', l: 0 }, vol: [number, number, number] = [.7, .5, .8];
  let early: { s: Sfx; o?: Parameters<AudioApi['sfx']>[1]; at: number }[] = []; const hidden = () => typeof document !== 'undefined' && document.hidden;
  const guard = (f: () => void) => { try { f(); } catch (e) { console.debug('audio', e); } };
  const running = () => !!ctx && ctx.state === 'running';
  const apply = () => { if (!eng) return; eng.mix.volumes(...vol); eng.music(want.m, want.f); eng.amb.set(amb.k, amb.l); };
  const tick = () => { if (eng && running()) guard(() => eng!.tick()); };
  const wake = () => { if (!ctx || hidden() || running() || ctx.state === 'closed') return; const p = ctx.resume(); p?.then?.(started, () => {}); };
  const started = () => { if (!running()) return; guard(() => { apply(); const n = performance.now(); for (const e of early) if (n - e.at < 450) eng!.desk.play(e.s, e.o); early = []; }); if (!timer) timer = setInterval(tick, 150) as unknown as number; };
  const boot = () => {
    if (ctx || dead || typeof window === 'undefined') return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!AC) { dead = true; return; }
    try {
      ctx = new AC({ latencyHint: 'interactive' }); const bank = new Bank(ctx.sampleRate); eng = new AudioEngine(ctx, bank, (Date.now() ^ (Math.random() * 1e9)) >>> 0); eng.mix.volumes(...vol, true);
      ctx.onstatechange = () => { if (running()) started(); };
      /* iOS only opens the tap for a source started inside a real gesture */
      const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start();
      /* pointerdown is not an activation on touch screens and calls can interrupt the session, so keep listening */
      for (const e of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, wake, { capture: true, passive: true });
      document.addEventListener('visibilitychange', () => { if (!ctx || ctx.state === 'closed') return; if (hidden()) void ctx.suspend().catch(() => {}); else wake(); }); addEventListener('pageshow', wake);
      bank.prewarm([...instKeys(CORE), 'a:wind:', 'a:birds:', 'a:battle:', ...sfxKeys()]);
    } catch (e) { dead = true; ctx = null; eng = null; console.debug('audio unavailable', e); }
  };
  return {
    unlock() { guard(() => { boot(); if (running()) started(); else wake(); }); },
    music(m, f) { want = { m, f }; if (running()) guard(() => eng!.music(m, f)); },
    sfx(s, o) { if (dead || !ctx) return; if (running()) guard(() => { eng!.desk.play(s, o); }); else if (!hidden() && early.length < 3) early.push({ s, o, at: performance.now() }); },
    ambience(k, l = .5) { amb = { k, l }; if (running()) guard(() => eng!.amb.set(k, l)); },
    setVolumes(a, b, c) { vol = [a, b, c]; if (eng) guard(() => eng!.mix.volumes(a, b, c)); },
  };
}
