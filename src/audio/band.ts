/** The players. One Band per playing piece of music: its own dry/wet faders so pieces can crossfade. */
import type { Bank } from './bank';
import { mtof } from './dsp';
import { DRUMS, PITCHED } from './samples';

export interface NoteOpts { /** glide in from this midi note */ from?: number; /** cut ringing strings after dur */ stop?: boolean }
interface Chan { in: GainNode; g: number }
type Fx = (c: BaseAudioContext, out: AudioNode) => AudioNode;
const biq = (c: BaseAudioContext, type: BiquadFilterType, f: number, q = .7, gain = 0) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain; return b; };
const chain = (...n: AudioNode[]) => { for (let i = 0; i + 1 < n.length; i++) n[i].connect(n[i + 1]); return n[0]; };
const formants = (list: [number, number, number][], dry: number, lp: number): Fx => (c, out) => { const i = c.createGain(); for (const [f, q, g] of list) { const v = c.createGain(); v.gain.value = g; chain(i, biq(c, 'bandpass', f, q), v, out); } const d = c.createGain(); d.gain.value = dry; chain(i, biq(c, 'lowpass', lp, .5), d, out); return i; };
let shape: Float32Array<ArrayBuffer> | null = null;
const amp: Fx = (c, out) => { if (!shape) { shape = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; shape[i] = Math.tanh(x * 7 + .25) * .82 - .2; } } const w = c.createWaveShaper(); w.curve = shape; w.oversample = '2x'; return chain(biq(c, 'highpass', 110), w, biq(c, 'highpass', 90), biq(c, 'peaking', 750, .8, 4), biq(c, 'peaking', 2300, 1, 3), biq(c, 'lowpass', 4300, .8), out); };
const wobble = (rate: number, depth: number): Fx => (c, out) => { const g = c.createGain(), l = c.createOscillator(), d = c.createGain(); g.gain.value = 1 - depth / 2; d.gain.value = depth / 2; l.frequency.value = rate; chain(l, d); d.connect(g.gain); l.start(); g.connect(out); return g; };

/** gain, pan, reverb send, insert */
const CH: Record<string, [number, number, number, Fx?]> = {
  gtr: [.34, -.3, .14], gtr2: [.34, .32, .14], banjo: [.4, .34, .12], bass: [.62, 0, .03], ebass: [.5, 0, .02], uke: [.34, -.28, .14], eg: [.38, .3, .16], surf: [.36, .22, .42, wobble(6.2, .5)], dist: [.13, -.22, .1, amp], dist2: [.13, .3, .2, amp],
  piano: [.34, -.18, .16], glock: [.2, .3, .35], bell: [.26, -.1, .5], vibe: [.26, .22, .3], jaw: [.36, -.12, .14], timp: [.36, 0, .3],
  drums: [.6, 0, .07], war: [.62, 0, .24], perc: [.5, .18, .1], nes: [.3, 0, .03],
  fiddle: [.2, .16, .26, formants([[290, 3, .6], [520, 3, .5], [1150, 2, .55], [2600, 1.6, .6]], .4, 5200)], harm: [.2, -.14, .32, formants([[620, 2, .7], [1500, 1.6, .9], [2700, 2, .5]], .45, 4200)],
  whistle: [.2, .06, .5], theremin: [.16, -.2, .55], choir: [.18, 0, .5, formants([[640, 4, 1.1], [1060, 5, .8], [2650, 6, .4]], .28, 900)], brass: [.15, -.08, .32], organ: [.14, -.24, .18, wobble(6.4, .16)],
  pulse: [.34, .12, .06], pulse2: [.26, -.3, .06], tri: [.17, 0, .02], arp: [.12, -.25, .2], lead: [.17, .15, .28], sub: [.14, 0, .01],
};
const DRUMCH: Record<string, string> = { taiko: 'war', taikoHi: 'war', rimtk: 'war', stomp: 'war', tom: 'drums', nkick: 'nes', nsnare: 'nes', nhat: 'nes', clap: 'perc', cowbell: 'perc', shaker: 'perc', tamb: 'perc', block: 'perc', brush: 'drums', swish: 'drums' };
const DRUMV: Record<string, number> = { kick: .62, taiko: .6, taikoHi: .85, rimtk: 1.1, tom: .8, stomp: .75, hat: .5, ohat: .42, ride: .5, crash: .42, brush: 1, swish: .75, snare: .85, clap: 1.1, cowbell: .6, shaker: .9, tamb: .85, nhat: .4, nkick: .8 };
const DRUMPAN: Record<string, number> = { hat: .25, ohat: .25, ride: -.35, crash: -.25, taikoHi: .3, rimtk: -.35, tom: .2, clap: -.1, cowbell: .1, shaker: -.4, tamb: .4, nhat: .2, nsnare: -.1 };
const waves = new WeakMap<BaseAudioContext, Record<string, PeriodicWave>>();
const wave = (c: BaseAudioContext, k: string) => {
  let m = waves.get(c); if (!m) { m = {}; waves.set(c, m); } if (m[k]) return m[k];
  const N = 28, re = new Float32Array(N), im = new Float32Array(N);
  for (let n = 1; n < N; n++) im[n] = k === 'p25' ? Math.sin(Math.PI * n * .25) / n : k === 'p12' ? Math.sin(Math.PI * n * .125) / n : k === 'reed' ? (n % 2 ? 1 : .62) / n ** .85 * (n > 14 ? .4 : 1) : k === 'organ' ? ([0, 1, .9, .55, .5, 0, .3, 0, .28] as number[])[n] ?? 0 : /* whistle */ ([0, 1, .06, .015] as number[])[n] ?? 0;
  return (m[k] = c.createPeriodicWave(re, im));
};

export class Band {
  readonly dry: GainNode; readonly wet: GainNode; private chans = new Map<string, Chan>(); private rr = 0; private lfos: AudioNode[] = [];
  constructor(readonly c: BaseAudioContext, private bank: Bank, dry: AudioNode, wet: AudioNode, private rnd: () => number) { this.dry = c.createGain(); this.wet = c.createGain(); this.dry.connect(dry); this.wet.connect(wet); }
  dispose() { this.dry.disconnect(); this.wet.disconnect(); this.chans.clear(); }
  private chan(n: string): Chan {
    let h = this.chans.get(n); if (h) return h; const { c } = this, [g, pan, wet, fx] = CH[n], out = c.createGain(), pre = c.createGain(), s = c.createGain(); s.gain.value = wet;
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; chain(out, p, this.dry); p.connect(s); } else { out.connect(this.dry); out.connect(s); } s.connect(this.wet);
    pre.connect(fx ? fx(c, out) : out); h = { in: pre, g }; if (n.startsWith('dist')) { out.gain.value = g; h.g = .42; } this.chans.set(n, h); return h;
  }
  private sample(b: AudioBuffer, t: number, v: number, dst: AudioNode, rate = 1, stop = 0, pan?: number) {
    const { c } = this, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = v; s.connect(g);
    if (pan !== undefined && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; chain(g, p, dst); } else g.connect(dst);
    s.start(t); if (stop > 0 && stop < b.duration / rate) { g.gain.setValueAtTime(v, t + stop); g.gain.setTargetAtTime(0, t + stop, .035); s.stop(t + stop + .25); }
  }
  /** v: 0..1 velocity */
  play(inst: string, t: number, m: number, dur: number, v: number, o: NoteOpts = {}) {
    if (DRUMS[inst]) { const ch = this.chan(DRUMCH[inst] ?? 'drums'); this.sample(this.bank.drum(inst, this.rr++ + (this.rnd() * 3 | 0)), t, v * ch.g * (DRUMV[inst] ?? 1), ch.in, (m ? 2 ** (m / 12) : 1) * (.985 + this.rnd() * .03), 0, DRUMPAN[inst]); return; }
    const base = inst.replace(/2$/, ''); if (PITCHED[base]) { const ch = this.chan(CH[inst] ? inst : base), [b, root] = this.bank.pitched(base, m, this.rr++); this.sample(b, t, v * ch.g, ch.in, 2 ** ((m - root) / 12), o.stop || base === 'dist' || base === 'ebass' ? dur : 0); return; }
    this.sustain(inst, t, m, dur, v, o);
  }
  private osc(type: OscillatorType | PeriodicWave, f: number, t: number, end: number, dst: AudioNode, det = 0) { const o = this.c.createOscillator(); if (typeof type === 'string') o.type = type as OscillatorType; else o.setPeriodicWave(type); o.frequency.value = f; o.detune.value = det; o.connect(dst); o.start(t); o.stop(end); return o; }
  private vib(targets: OscillatorNode[], t: number, end: number, rate: number, cents: number, delay: number) { const g = this.c.createGain(); g.gain.setValueAtTime(0, t); g.gain.setValueAtTime(0, t + delay); g.gain.linearRampToValueAtTime(cents, t + delay + .25); this.osc('sine', rate, t, end, g); for (const x of targets) g.connect(x.detune); }
  private sustain(inst: string, t: number, m: number, dur: number, v: number, o: NoteOpts) {
    const { c } = this, ch = this.chan(inst === 'reedhi' ? 'harm' : inst), f = mtof(m), g = c.createGain(), G = g.gain, V = v * ch.g, slide = (x: OscillatorNode, k: number, s: number) => { if (o.from === undefined || o.from === m) return; x.frequency.setValueAtTime(mtof(o.from) * k, t); x.frequency.exponentialRampToValueAtTime(f * k, t + Math.min(s, dur * .5)); };
    const env = (a: number, sus: number, r: number) => { a = Math.min(a, dur * .5); G.setValueAtTime(0, t); G.linearRampToValueAtTime(V, t + a); G.linearRampToValueAtTime(V * sus, t + Math.max(a + .01, dur)); G.setTargetAtTime(0, t + Math.max(a + .01, dur), r); return t + dur + r * 6; };
    g.connect(ch.in);
    switch (inst) {
      case 'fiddle': { const long = dur > .3, e = env(long ? .07 : .022, long ? .85 : .5, long ? .07 : .035), lp = biq(c, 'lowpass', 2200 + v * 3400, .6); lp.connect(g); const a = this.osc('sawtooth', f, t, e, lp, -3), b = this.osc('sawtooth', f, t, e, lp, 4); slide(a, 1, .07); slide(b, 1, .08); if (long) this.vib([a, b], t, e, 5.4 + this.rnd() * .6, 13, .16); if (o.from === undefined && long) { a.detune.setValueAtTime(-55, t); a.detune.linearRampToValueAtTime(-3, t + .08); } this.breath(t, e, Math.min(6000, f * 5), 1.1, .1, g); break; }
      case 'harm': { const e = env(.05, .9, .06), w = wave(c, 'reed'), a = this.osc(w, f, t, e, g, -5), b = this.osc(w, f, t, e, g, 6); const bend = dur > .7 && this.rnd() < .45 ? -120 : -35; for (const x of [a, b]) { x.detune.setValueAtTime(bend, t); x.detune.linearRampToValueAtTime(x === a ? -5 : 6, t + (bend < -100 ? .2 : .06)); } if (dur > .5) this.vib([a, b], t, e, 5, 9, .3); this.breath(t, e, 2400, .8, .06, g); break; }
      case 'whistle': { const e = env(.055, .88, .07), a = this.osc(wave(c, 'wh'), f, t, e, g); slide(a, 1, .08); if (o.from === undefined) { a.detune.setValueAtTime(-90, t); a.detune.linearRampToValueAtTime(0, t + .07); } if (dur > .4) this.vib([a], t, e, 5.3, 22, .18); this.breath(t, e, f, 14, .5, g); break; }
      case 'theremin': { const e = env(.12, .9, .14), a = this.osc('sine', f, t, e, g), h = c.createGain(); h.gain.value = .13; h.connect(g); const b = this.osc('triangle', f * 2, t, e, h); slide(a, 1, .24); slide(b, 2, .24); this.vib([a, b], t, e, 5.9, 32, .1); break; }
      case 'choir': { const e = env(Math.min(.55, dur * .4), .95, .3); for (const d of [-9, 8]) { const x = this.osc('sawtooth', f, t, e, g, d + this.rnd() * 4 - 2); this.vib([x], t, e, 4.6 + this.rnd(), 9, .2); } break; }
      case 'brass': { const e = env(dur > 1 ? .16 : .035, dur > 1 ? 1 : .6, .09), lp = biq(c, 'lowpass', 300, .9); lp.frequency.setValueAtTime(f * 1.4, t); lp.frequency.linearRampToValueAtTime(Math.min(6500, f * (3.5 + v * 5)), t + (dur > 1 ? dur * .6 : .06)); lp.frequency.linearRampToValueAtTime(f * 2.4, t + dur + .1); lp.connect(g); const xs = [this.osc('sawtooth', f, t, e, lp, -6), this.osc('sawtooth', f, t, e, lp, 7)]; for (const x of xs) { x.frequency.setValueAtTime(f * .97, t); x.frequency.linearRampToValueAtTime(f, t + .05); } break; }
      case 'organ': { const e = env(.012, 1, .03); this.osc(wave(c, 'organ'), f, t, e, g); break; }
      case 'pulse': case 'pulse2': { G.setValueAtTime(V, t); G.linearRampToValueAtTime(V * .55, t + Math.min(dur, .3)); const e = t + Math.max(.03, dur * .92); G.setValueAtTime(V * .5, e - .004); G.linearRampToValueAtTime(0, e); const x = this.osc(wave(c, inst === 'pulse' ? 'p25' : 'p12'), f, t, e + .01, g); if (dur > .35) this.vib([x], t, e, 6, 18, .16); break; }
      case 'tri': { G.setValueAtTime(V, t); const e = t + dur * .88; G.setValueAtTime(V, e - .004); G.linearRampToValueAtTime(0, e); this.osc('triangle', f, t, e + .01, g); break; }
      case 'arp': { const e = env(.004, .25, .05), lp = biq(c, 'lowpass', 900, 5); lp.frequency.setValueAtTime(900 + v * 4200, t); lp.frequency.exponentialRampToValueAtTime(500, t + .22); lp.connect(g); this.osc('sawtooth', f, t, e, lp, -4); this.osc('square', f, t, e, lp, 5); break; }
      case 'lead': { const e = env(.012, .8, .06), lp = biq(c, 'lowpass', 2600, 2); lp.connect(g); const a = this.osc('sawtooth', f, t, e, lp, -7), b = this.osc('sawtooth', f, t, e, lp, 7); slide(a, 1, .05); slide(b, 1, .05); if (dur > .4) this.vib([a, b], t, e, 5.5, 12, .2); break; }
      case 'sub': { const e = env(.006, .7, .04), lp = biq(c, 'lowpass', 750, 1.5); lp.connect(g); this.osc('sawtooth', f, t, e, lp); this.osc('sine', f, t, e, g); break; }
      default: g.disconnect();
    }
  }
  /** bow scrape, reed air, whistle breath */
  private breath(t: number, e: number, f: number, q: number, amt: number, dst: AudioNode) { const s = this.c.createBufferSource(); s.buffer = this.bank.get('noise::'); s.loop = true; const g = this.c.createGain(); g.gain.value = amt; chain(s, biq(this.c, 'bandpass', f, q), g, dst); s.start(t, this.rnd() * 1.8); s.stop(e); }
}
