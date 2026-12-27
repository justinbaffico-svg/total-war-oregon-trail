import type { Buf } from './dsp';
import { DRUMS, ONESHOT, PITCHED, pitchedRoot, render, SFX, variants } from './samples';

/** lazily rendered, cached AudioBuffers. `get` always answers synchronously; `prewarm` fills the cache from a worker. */
export class Bank {
  private map = new Map<string, AudioBuffer>(); private w: Worker | null = null; private asked = new Set<string>();
  constructor(readonly rate: number) {}
  private put(key: string, ch: Buf[], sr: number) { const b = new AudioBuffer({ length: ch[0].length, numberOfChannels: ch.length, sampleRate: sr }); ch.forEach((c, i) => b.copyToChannel(c, i)); this.map.set(key, b); return b; }
  get(key: string): AudioBuffer { const h = this.map.get(key); if (h) return h; const r = render(key, this.rate); return this.put(key, r.ch, r.sr); }
  has(key: string) { return this.map.has(key); }
  pitched(inst: string, m: number, v: number): [AudioBuffer, number] { const root = pitchedRoot(inst, m); return [this.get(`p:${inst}:${root}:${v % (PITCHED[inst].vars ?? 1)}`), root]; }
  drum(name: string, v: number) { return this.get(`d:${name}:${v % DRUMS[name].vars}`); }
  prewarm(keys: string[]) {
    try {
      if (!this.w) { this.w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }); this.w.onmessage = (e: MessageEvent<{ key: string; sr: number; ch?: Buf[] }>) => { const d = e.data; if (d.ch && !this.map.has(d.key)) this.put(d.key, d.ch, d.sr); }; this.w.onerror = e => { e.preventDefault?.(); }; }
      for (const key of keys) if (!this.map.has(key) && !this.asked.has(key)) { this.asked.add(key); this.w.postMessage({ key, rate: this.rate }); }
    } catch { /* no workers: everything still renders on demand */ }
  }
}
export const sfxKeys = () => [...Object.keys(SFX).map(s => `s:${s}`), ...Object.keys(ONESHOT).map(s => `x:${s}`)].flatMap(k => Array.from({ length: variants(k) }, (_, i) => `${k}:${i}`));
export const instKeys = (insts: string[]) => insts.flatMap(n => { if (DRUMS[n]) return Array.from({ length: DRUMS[n].vars }, (_, i) => `d:${n}:${i}`); const p = PITCHED[n]; if (!p) return []; const o: string[] = []; for (let m = p.lo; m <= p.hi; m += 3) for (let v = 0; v < (p.vars ?? 1); v++) o.push(`p:${n}:${m}:${v}`); return o; });
