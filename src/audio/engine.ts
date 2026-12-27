/** Mixer, music transport, sfx voices and ambience. Works on any BaseAudioContext so it can also render offline. */
import type { FactionId, MusicMood, Sfx } from '@/core/types';
import { Band } from './band';
import type { Bank } from './bank';
import { hash, rng } from './dsp';
import { ONESHOT, SFX } from './samples';
import { Player, scoreFor, type Ev } from './score';

export type AmbKind = 'none' | 'wind' | 'birds' | 'battle' | 'rain';
type Mood = Exclude<MusicMood, 'silence'>;
const LOOK = 1.5;
const curve = (v: number) => { const x = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0)); return x ** 1.15; };

export class Mixer {
  readonly musicDry: GainNode; readonly musicWet: GainNode; readonly sfxDry: GainNode; readonly sfxWet: GainNode; private master: GainNode; private duckD: GainNode; private duckW: GainNode; private ducked = 0;
  constructor(readonly c: BaseAudioContext, bank: Bank) {
    const g = (v = 1) => { const x = c.createGain(); x.gain.value = v; return x; };
    this.master = g(); this.musicDry = g(); this.musicWet = g(); this.sfxDry = g(); this.sfxWet = g(); this.duckD = g(); this.duckW = g();
    const rev = c.createConvolver(); rev.normalize = false; rev.buffer = bank.get('ir::'); const ret = g(.85), sum = g();
    this.musicDry.connect(this.duckD).connect(sum); this.musicWet.connect(this.duckW).connect(rev); this.sfxDry.connect(sum); this.sfxWet.connect(rev); rev.connect(ret).connect(sum);
    const glue = c.createDynamicsCompressor(); glue.threshold.value = -14; glue.knee.value = 12; glue.ratio.value = 2.5; glue.attack.value = .012; glue.release.value = .22;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -5; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .09;
    /* last resort: a soft ceiling that can never reach full scale */
    const clip = c.createWaveShaper(), k = new Float32Array(2049); for (let i = 0; i < k.length; i++) { const x = (i / 1024 - 1) * 2, a = Math.abs(x); k[i] = Math.sign(x) * (a < .7 ? a : .7 + .25 * Math.tanh((a - .7) / .25)); } clip.curve = k; const pre = g(.5), mk = g(.52), mk2 = g(1.04); /* undo the makeup gain WebAudio compressors add on their own */
    sum.connect(glue).connect(mk).connect(lim).connect(mk2).connect(pre).connect(clip).connect(this.master).connect(c.destination);
  }
  volumes(master: number, music: number, sfx: number, now = false) { const t = this.c.currentTime, s = (n: GainNode, v: number) => { if (now) n.gain.value = v; else n.gain.setTargetAtTime(v, t, .06); }; s(this.master, curve(master)); s(this.musicDry, curve(music)); s(this.musicWet, curve(music)); s(this.sfxDry, curve(sfx)); s(this.sfxWet, curve(sfx)); }
  duck(depth: number, len: number) { const t = this.c.currentTime; if (t < this.ducked - .1) return; this.ducked = t + Math.min(len, .8); for (const g of [this.duckD, this.duckW]) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(1 - depth, t, .03); g.gain.setTargetAtTime(1, t + Math.min(len, .8), .35); } }
}

/** one playing piece of music */
export class Track {
  private band: Band; private player: Player; private q: { t: number; e: Ev }[] = []; private t0: number; private bars = 0; private spb: number; private endAt = Infinity; private r: () => number; readonly start: number;
  constructor(private c: BaseAudioContext, bank: Bank, mix: Mixer, readonly mood: Mood, readonly faction: FactionId | undefined, seed: number, section: number, fadeIn: number, at = c.currentTime + .12) {
    this.r = rng(seed); const sc = scoreFor(mood, faction); this.player = new Player(sc, this.r, section); this.spb = 60 / sc.bpm; this.start = this.t0 = at; this.band = new Band(c, bank, mix.musicDry, mix.musicWet, this.r);
    for (const g of [this.band.dry, this.band.wet]) { g.gain.setValueAtTime(fadeIn ? .0001 : sc.trim, c.currentTime); if (fadeIn) g.gain.linearRampToValueAtTime(sc.trim, at + fadeIn); }
  }
  get section() { return this.player.sections; }
  get done() { return this.c.currentTime > this.endAt + 3; }
  get stopping() { return this.endAt < Infinity; }
  /** schedule everything up to `until`; if the main thread stalled, slide the clock instead of cramming late notes */
  pump(until: number) {
    until = Math.min(until, this.endAt); const now = this.c.currentTime;
    while (this.t0 + this.bars * 4 * this.spb < until + .1) { const b0 = this.t0 + this.bars++ * 4 * this.spb; for (const e of this.player.next()) this.q.push({ t: b0 + e.b * this.spb, e }); this.q.sort((a, b) => a.t - b.t); }
    if (this.q.length && this.q[0].t < now - .04) { const d = now + .06 - this.q[0].t; this.t0 += d; for (const x of this.q) x.t += d; }
    let i = 0; for (; i < this.q.length && this.q[i].t < until; i++) { const { t, e } = this.q[i]; this.band.play(e.i, Math.max(now + .002, t + (this.r() - .5) * .009), e.m, e.d * this.spb, Math.max(.02, e.v * (.94 + .12 * this.r())), { from: e.from, stop: e.stop }); } if (i) this.q.splice(0, i);
  }
  fadeOut(s: number) { const t = this.c.currentTime; if (this.endAt < t + s) return; this.endAt = t + s; for (const g of [this.band.dry, this.band.wet]) { const v = g.gain.value; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(v, t); g.gain.setTargetAtTime(0, t, s / 3.5); } }
  dispose() { this.band.dispose(); this.q = []; }
}

interface Voice { s: AudioBufferSourceNode; g: GainNode; end: number; pri: number; name: string; t: number }
export const MAX_VOICES = 24;
export class SfxDesk {
  private voices: Voice[] = []; private last = new Map<string, number>(); private recent = new Map<string, number>();
  constructor(private c: BaseAudioContext, private bank: Bank, private mix: Mixer, private r: () => number) {}
  get count() { return this.voices.length; }
  prune() { const t = this.c.currentTime; this.voices = this.voices.filter(v => v.end > t); }
  private kill(v: Voice) { const t = this.c.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, .012); try { v.s.stop(t + .06); } catch { /* already stopped */ } this.voices.splice(this.voices.indexOf(v), 1); }
  play(name: Sfx, o: { vol?: number; pan?: number; rate?: number; variant?: number } = {}): boolean {
    const d = SFX[name]; if (!d) return false; const { c } = this, t = c.currentTime, vol = Math.min(2, Math.max(0, o.vol ?? 1)); if (!(vol > .004)) return false;
    if ((t - (this.last.get(name) ?? -9)) * 1000 < d.gap) return false; this.prune();
    const same = this.voices.filter(v => v.name === name); if (same.length >= d.max) this.kill(same[0]);
    if (this.voices.length >= MAX_VOICES) { const w = this.voices.reduce((a, b) => b.pri < a.pri || (b.pri === a.pri && b.t < a.t) ? b : a); if (w.pri > d.pri) return false; this.kill(w); }
    this.last.set(name, t); let v = o.variant ?? Math.floor(this.r() * d.vars); if (o.variant === undefined && d.vars > 1 && v === this.recent.get(name)) v = (v + 1) % d.vars; this.recent.set(name, v);
    const b = this.bank.get(`s:${name}:${v}`), s = c.createBufferSource(), g = c.createGain(), w = c.createGain(), sp = d.spread ?? .02, rate = Math.min(4, Math.max(.25, (o.rate ?? 1) * (1 + (this.r() * 2 - 1) * sp)));
    s.buffer = b; s.playbackRate.value = rate; g.gain.value = d.vol * vol * (.92 + .16 * this.r()); w.gain.value = d.wet; s.connect(g); let out: AudioNode = g; const pan = Math.min(1, Math.max(-1, o.pan ?? 0));
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; out = g.connect(p); } out.connect(this.mix.sfxDry); if (d.wet) out.connect(w).connect(this.mix.sfxWet);
    s.start(); this.voices.push({ s, g, end: t + b.duration / rate, pri: d.pri, name, t }); if (d.duck && vol > .3) this.mix.duck(d.duck * Math.min(1, vol), b.duration * .5); return true;
  }
}

interface AmbDef { bed: string; vol: number; shots: [name: string, perMin: number][] }
const AMB: Record<Exclude<AmbKind, 'none'>, AmbDef> = {
  wind: { bed: 'wind', vol: .9, shots: [['gust', 5], ['hawk', .7], ['crow', .5]] },
  birds: { bed: 'birds', vol: .5, shots: [['meadowlark', 5], ['chickadee', 4], ['sparrow', 9], ['crow', 1.4], ['hawk', .6]] },
  battle: { bed: 'battle', vol: 1, shots: [['clash', 75], ['shout', 40]] },
  rain: { bed: 'rain', vol: .8, shots: [['drip', 50], ['thunder', 1.6]] },
};
export class Ambience {
  kind: AmbKind = 'none'; private level = 0; private cur: { kind: string; g: GainNode; s: AudioBufferSourceNode } | null = null; private next: number[] = [];
  constructor(private c: BaseAudioContext, private bank: Bank, private mix: Mixer, private r: () => number) {}
  set(kind: AmbKind, level: number) {
    level = Math.min(1, Math.max(0, Number.isFinite(level) ? level : .5)); const { c } = this, t = c.currentTime;
    if (kind !== this.kind) {
      if (this.cur) { const o = this.cur; o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(o.g.gain.value, t); o.g.gain.setTargetAtTime(0, t, .5); o.s.stop(t + 3); this.cur = null; }
      this.kind = kind; this.level = -1; if (kind !== 'none') { const d = AMB[kind], s = c.createBufferSource(), g = c.createGain(); s.buffer = this.bank.get(`a:${d.bed}:`); s.loop = true; g.gain.value = 0; s.connect(g).connect(this.mix.sfxDry); s.start(t, this.r() * s.buffer.duration); this.cur = { kind, g, s }; this.next = d.shots.map(([, m]) => t + (.3 + this.r()) * 40 / m); }
    }
    if (this.cur && kind !== 'none' && Math.abs(level - this.level) > .015) { this.level = level; this.cur.g.gain.setTargetAtTime(AMB[kind].vol * level ** .8, t, .7); }
  }
  pump(until: number) {
    if (this.kind === 'none' || this.level <= .02) return; const d = AMB[this.kind], busy = this.kind === 'battle' ? .25 + this.level : .7 + .3 * this.level;
    d.shots.forEach(([n, perMin], i) => { while (this.next[i] < until) { const t = this.next[i]; if (t >= this.c.currentTime) this.shot(n, t); this.next[i] = Math.max(t, this.c.currentTime) + (.25 + 1.5 * this.r()) * 60 / (perMin * busy); } });
  }
  private shot(n: string, t: number) { const { c } = this, d = ONESHOT[n], s = c.createBufferSource(), g = c.createGain(), w = c.createGain(); s.buffer = this.bank.get(`x:${n}:${Math.floor(this.r() * d.vars)}`); s.playbackRate.value = .93 + .14 * this.r(); const far = .35 + .65 * this.r(); g.gain.value = d.vol * far * Math.min(1, this.level * 1.6); w.gain.value = d.wet * (1.4 - far); s.connect(g); let o: AudioNode = g; if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = this.r() * 1.6 - .8; o = g.connect(p); } o.connect(this.mix.sfxDry); o.connect(w).connect(this.mix.sfxWet); s.start(t); }
}

/** everything together; `tick()` must be called at least once a second while running */
export class AudioEngine {
  readonly mix: Mixer; readonly desk: SfxDesk; readonly amb: Ambience; private tracks: Track[] = []; private resume = new Map<string, number>(); private r: () => number;
  constructor(readonly c: BaseAudioContext, readonly bank: Bank, private seed: number) { this.r = rng(seed); this.mix = new Mixer(c, bank); this.desk = new SfxDesk(c, bank, this.mix, this.r); this.amb = new Ambience(c, bank, this.mix, this.r); }
  get trackInfo() { return this.tracks.map(t => ({ mood: t.mood, faction: t.faction, section: t.section, stopping: t.stopping })); }
  music(m: MusicMood, f?: FactionId, o: { instant?: boolean; section?: number } = {}) {
    if (m === 'menu' || m === 'trail') f = undefined; const cur = this.tracks.find(t => !t.stopping); if (cur ? cur.mood === m && cur.faction === f : m === 'silence') return;
    const sting = m === 'victory' || m === 'defeat', x = m === 'silence' ? 2.2 : sting ? 1.5 : m === 'battle' || m === 'siege' ? 1.6 : 2.3;
    if (cur) { /* pieces that get interrupted (trail events, battles) pick up at the next section rather than from the top */ if (['campaign', 'winter', 'menu'].includes(cur.mood)) this.resume.set(cur.mood + (cur.faction ?? ''), cur.section + 1); cur.fadeOut(x); }
    const live = this.tracks.filter(t => !t.done); while (live.length > 3) { const t = live.shift()!; t.dispose(); this.tracks.splice(this.tracks.indexOf(t), 1); }
    if (m === 'silence') return; const start = o.section ?? this.resume.get(m + (f ?? '')) ?? 0;
    this.tracks.push(new Track(this.c, this.bank, this.mix, m, f, (this.seed ^ hash(m + (f ?? '') + start)) >>> 0, start, o.instant || sting ? 0 : m === 'trail' ? .5 : cur ? x * .7 : .4, this.c.currentTime + (cur && sting ? .35 : .12))); this.tick();
  }
  tick(look = LOOK) { const t = this.c.currentTime + look; for (const k of this.tracks) if (k.done) k.dispose(); else k.pump(t); this.tracks = this.tracks.filter(k => !k.done); this.amb.pump(t); }
}
