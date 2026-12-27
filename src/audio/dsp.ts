/** Pure-JS synthesis toolkit. No WebAudio, no DOM: runs on the main thread, in the worker and in Node. */
export type Buf = Float32Array<ArrayBuffer>;
export const TAU = Math.PI * 2;
export const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
export function rng(seed: number): () => number { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** topology-preserving state variable filter; `set` at control rate, `run` per sample. bp has unity peak gain. */
export class Svf {
  private a = 0; private b = 0; private g = .1; private k = 1; private h = 1; lp = 0; bp = 0; hp = 0;
  constructor(private sr: number, f = 1000, q = .7) { this.set(f, q); }
  set(f: number, q: number) { this.g = Math.tan(Math.PI * Math.min(Math.max(f, 10), this.sr * .45) / this.sr); this.k = 1 / q; this.h = 1 / (1 + this.g * (this.g + this.k)); }
  run(x: number) { const { g, k } = this, hp = (x - (g + k) * this.a - this.b) * this.h, bp = g * hp + this.a, lp = g * bp + this.b; this.a = g * hp + bp; this.b = g * bp + lp; this.hp = hp; this.bp = bp * k; this.lp = lp; }
}

/** a mono canvas that layers are mixed into */
export class Canvas {
  d: Buf; constructor(public sr: number, public dur: number, public r: () => number) { this.d = new Float32Array(Math.ceil(sr * dur)); }
  rnd(a: number, b: number) { return a + (b - a) * this.r(); }
  add(src: Buf, at = 0, vol = 1) { const o = Math.max(0, Math.round(at * this.sr)), n = Math.min(src.length, this.d.length - o); for (let i = 0; i < n; i++) this.d[o + i] += src[i] * vol; return this; }
}
export interface Env { at?: number; dur: number; vol?: number; /** attack s */ a?: number; /** exponential decay time constant; omitted = sustained */ tau?: number; /** release (last seconds) */ rel?: number }
const env = (e: Env) => { const a = e.a ?? .002, tau = e.tau ?? 0, rel = e.rel ?? Math.min(.02, e.dur * .3), v = e.vol ?? 1, dur = e.dur; return (t: number) => (t < a ? t / a : tau ? Math.exp(-(t - a) / tau) : 1) * (t > dur - rel ? Math.max(0, (dur - t) / rel) : 1) * v; };
const blep = (p: number, dp: number) => { if (p < dp) { const t = p / dp; return t + t - t * t - 1; } if (p > 1 - dp) { const t = (p - 1) / dp; return t * t + t + t + 1; } return 0; };
export type Wave = 'sine' | 'saw' | 'square' | 'tri';
/** f may glide to f1 (exponentially, over `glide` s or the whole length) or be a function of time */
export function tone(c: Canvas, e: Env & { f: number | ((t: number) => number); f1?: number; glide?: number; wave?: Wave; vib?: number; vibR?: number; lp?: number; lp1?: number; q?: number; drive?: number }) {
  const { sr } = c, o = Math.round((e.at ?? 0) * sr), n = Math.min(Math.floor(e.dur * sr), c.d.length - o), en = env(e), w = e.wave ?? 'sine', fl = e.lp ? new Svf(sr) : null; let ph = 0;
  const f0 = typeof e.f === 'number' ? e.f : 0, r = e.f1 && f0 ? Math.log(e.f1 / f0) : 0, gl = e.glide ?? e.dur; let f = f0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    if ((i & 15) === 0) { f = typeof e.f === 'function' ? e.f(t) : r ? f0 * Math.exp(r * Math.min(1, t / gl)) : f0; if (e.vib) f *= 1 + e.vib * Math.sin(TAU * (e.vibR ?? 5.5) * t); if (fl) fl.set(e.lp1 ? e.lp! * (e.lp1 / e.lp!) ** (t / e.dur) : e.lp!, e.q ?? .8); }
    const dp = f / sr; ph += dp; if (ph >= 1) ph -= 1;
    let x = w === 'sine' ? Math.sin(TAU * ph) : w === 'saw' ? 2 * ph - 1 - blep(ph, dp) : w === 'square' ? (ph < .5 ? 1 : -1) + blep(ph, dp) - blep((ph + .5) % 1, dp) : 4 * Math.abs(ph - .5) - 1;
    if (e.drive) x = Math.tanh(x * e.drive); if (fl) { fl.run(x); x = fl.lp; } c.d[o + i] += x * en(t);
  } return c;
}
export function noise(c: Canvas, e: Env & { type?: 'lp' | 'bp' | 'hp'; f: number | ((t: number) => number); f1?: number; q?: number }) {
  const { sr, r } = c, o = Math.round((e.at ?? 0) * sr), n = Math.min(Math.floor(e.dur * sr), c.d.length - o), en = env(e), k = e.type ?? 'bp', s = new Svf(sr), q = e.q ?? 1, f0 = typeof e.f === 'number' ? e.f : 0;
  for (let i = 0; i < n; i++) { const t = i / sr; if ((i & 31) === 0) s.set(typeof e.f === 'function' ? e.f(t) : e.f1 ? f0 * (e.f1 / f0) ** (t / e.dur) : f0, q); s.run(r() * 2 - 1); c.d[o + i] += s[k] * en(t); } return c;
}
/** struck resonator: [freq, amp, decay tau] partials */
export function modes(c: Canvas, at: number, vol: number, parts: [number, number, number][]) {
  const { sr } = c, o = Math.round(at * sr);
  for (const [f, a, tau] of parts) { if (f > sr * .46) continue; const n = Math.min(c.d.length - o, Math.ceil(tau * 7 * sr)), w = TAU * f / sr, d = Math.exp(-1 / (tau * sr)), k = 2 * d * Math.cos(w), d2 = d * d; let y1 = 0, y2 = -Math.sin(w) * a * vol; y2 = 0; let y = Math.sin(w) * a * vol; for (let i = 0; i < n; i++) { c.d[o + i] += y; y2 = y1; y1 = y; y = k * y1 - d2 * y2; } } return c;
}
export interface PluckOpts { bright: number; /** 0 = no loss, .5 = classic averaging */ damp: number; t60: number; pick?: number; body?: [number, number, number][]; dry?: number; hp?: number; thump?: number }
/** Karplus-Strong string with fractional tuning, pick position comb and body resonances */
export function pluck(sr: number, f: number, dur: number, p: PluckOpts, r: () => number): Buf {
  const n = Math.ceil(sr * dur), d = new Float32Array(n), per = sr / f - p.damp; let L = Math.floor(per - .1); const fr = per - L, ap = (1 - fr) / (1 + fr), ring = new Float32Array(L);
  let a = 0, b = 0, m = 0; for (let i = 0; i < L; i++) { a += p.bright * (r() * 2 - 1 - a); b += p.bright * (a - b); ring[i] = b; m += b; } m /= L; let pk = 1e-6; for (let i = 0; i < L; i++) { ring[i] -= m; pk = Math.max(pk, Math.abs(ring[i])); }
  const pp = Math.max(1, Math.floor(L * (p.pick ?? .15))), ex = ring.slice(); for (let i = 0; i < L; i++) ring[i] = (ex[i] - .8 * ex[(i - pp + L) % L]) / pk;
  const g = 10 ** (-3 / (p.t60 * f)); let prev = 0, ax = 0, ay = 0, q = 0;
  for (let i = 0; i < n; i++) { const x = ring[q], l = (1 - p.damp) * x + p.damp * prev; prev = x; const y = ap * (l - ay) + ax; ax = l; ay = y; ring[q] = y * g; if (++q >= L) q = 0; d[i] = x; }
  if (p.body || p.hp) { const fs = (p.body ?? []).map(([bf, bq]) => new Svf(sr, bf, bq)), gs = (p.body ?? []).map(x => x[2]), hp = new Svf(sr, p.hp ?? 30, .7), dry = p.dry ?? 1; for (let i = 0; i < n; i++) { let y = d[i] * dry; for (let j = 0; j < fs.length; j++) { fs[j].run(d[i]); y += fs[j].bp * gs[j]; } hp.run(y); d[i] = hp.hp; } }
  if (p.thump) { const c = { sr, d, r, dur } as Canvas; noise(c, { dur: .03, tau: .006, vol: p.thump, f: 900, q: .6 }); }
  fade(d, sr, Math.min(.25, dur * .25)); return d;
}
export function fade(d: Buf, sr: number, s: number) { const n = Math.min(d.length, Math.floor(s * sr)), o = d.length - n; for (let i = 0; i < n; i++) d[o + i] *= 1 - i / n; for (let i = 0; i < Math.min(16, d.length); i++) d[i] *= i / 16; return d; }
export type Vowel = 'a' | 'e' | 'i' | 'o' | 'u' | 'A';
const V: Record<Vowel, [number, number, number]> = { a: [760, 1250, 2600], e: [500, 1850, 2500], i: [310, 2250, 3000], o: [470, 860, 2450], u: [330, 760, 2300], A: [860, 1650, 2550] };
/** formant voice: f0 curve through `f`, vowels morph over the note */
export function vox(c: Canvas, e: Env & { f: number[]; v: Vowel[]; size?: number; rough?: number; breath?: number }) {
  const { sr, r } = c, o = Math.round((e.at ?? 0) * sr), n = Math.min(Math.floor(e.dur * sr), c.d.length - o), en = env(e), F = [new Svf(sr), new Svf(sr), new Svf(sr)], sz = e.size ?? 1, rough = e.rough ?? .1, br = e.breath ?? .05; let ph = r(), f = e.f[0], jit = 0, sub = 1;
  const at = (arr: number[], u: number) => { const x = u * (arr.length - 1), i = Math.min(arr.length - 2, Math.floor(x)); return arr.length === 1 ? arr[0] : arr[i] + (arr[i + 1] - arr[i]) * (x - i); }, vv = [0, 1, 2].map(k => e.v.map(x => V[x][k] * sz));
  for (let i = 0; i < n; i++) {
    if ((i & 31) === 0) { const u = i / n; jit += (r() * 2 - 1) * .3 - jit * .1; f = at(e.f, u) * (1 + jit * rough * .12); for (let k = 0; k < 3; k++) F[k].set(at(vv[k], u), 5 + k * 2); }
    const dp = f / sr; ph += dp; if (ph >= 1) { ph -= 1; sub = 1 - (sub === 1 ? rough * .7 : 0); }
    const x = (2 * ph - 1 - blep(ph, dp)) * sub + (r() * 2 - 1) * br; F[0].run(x); F[1].run(x); F[2].run(x); c.d[o + i] += (F[0].bp + F[1].bp * .75 + F[2].bp * .4) * en(i / sr);
  } return c;
}
/** normalise peak, strip DC, soften tail */
export function finish(d: Buf, sr: number, peak = .9, tail = .02): Buf { const h = new Svf(sr, 28, .7); let m = 1e-6; for (let i = 0; i < d.length; i++) { h.run(d[i]); d[i] = h.hp; m = Math.max(m, Math.abs(h.hp)); } const g = peak / m; for (let i = 0; i < d.length; i++) d[i] *= g; return fade(d, sr, tail); }
export function drive(d: Buf, k: number) { const n = Math.tanh(k); for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * k) / n; return d; }
/** make a buffer loop seamlessly by crossfading its tail into its head */
export function loopify(d: Buf, sr: number, x: number): Buf { const n = Math.floor(x * sr), L = d.length - n, o = d.slice(0, L); for (let i = 0; i < n; i++) { const u = i / n; o[i] = d[i] * Math.sqrt(u) + d[L + i] * Math.sqrt(1 - u); } return o; }
