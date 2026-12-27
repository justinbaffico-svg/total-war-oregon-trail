/** The tune book: themes, faction motifs, groove layers, and the long-form arrangement of every mood. Everything is in D. */
import type { FactionId, MusicMood } from '@/core/types';

/* ───────── notation ───────── */
export interface Ev { b: number; i: string; m: number; d: number; v: number; from?: number; stop?: boolean }
interface MelNote { b: number; m: number; d: number }
export interface Chord { root: number; pcs: number[] }
const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const note = (s: string) => { const m = /^([A-G])([#b]?)(\d)$/.exec(s)!; return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1); };
const melody = (s: string): MelNote[] => { let b = 0; const o: MelNote[] = []; for (const w of s.split(/[\s|]+/).filter(Boolean)) { const [n, d] = w.split(':'), D = d ? +d : 1; if (n !== '_') o.push({ b, m: note(n), d: D }); b += D; } return o; };
const Q: Record<string, number[]> = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], '5': [0, 7], sus: [0, 5, 7], '9': [0, 4, 7, 10, 2], m9: [0, 3, 7, 10, 2], '6': [0, 4, 7, 9], dim: [0, 3, 6] };
const cache = new Map<string, Chord>();
const chord = (s: string): Chord => { let c = cache.get(s); if (!c) { const m = /^([A-G])([#b]?)(.*)$/.exec(s)!, root = (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? 11 : 0)) % 12; c = { root, pcs: (Q[m[3]] ?? Q['']).map(x => (x + root) % 12) }; cache.set(s, c); } return c; };
const near = (pc: number, center: number) => { let d = (pc - center) % 12; if (d < -6) d += 12; if (d > 5) d -= 12; return center + d; };
const up = (pc: number, lo: number) => lo + ((pc - lo) % 12 + 12) % 12;
/** ascending chord tones, root at the bottom */
const stack = (c: Chord, lo: number, n: number) => { const o = [up(c.root, lo)]; let m = o[0]; while (o.length < n) { m++; if (c.pcs.includes(m % 12)) o.push(m); } return o; };
const pad = (c: Chord, center: number) => c.pcs.slice(0, 4).map(p => near(p, center)).sort((a, b) => a - b);

/* ───────── themes ───────── */
const MEL: Record<string, MelNote[]> = Object.fromEntries(Object.entries({
  // "The Long Way West": the main theme. A strain rises off the open fifth and falls through the flat seventh.
  A: 'D5:1.5 A4:.5 D5:.5 E5:.5 F#5:1 | E5:1.5 D5:.5 C5:2 | B4:1.5 C5:.5 D5:1 B4:1 | A4:3.5 _:.5 | D5:1.5 A4:.5 D5:.5 E5:.5 F#5:1 | G5:1.5 F#5:.5 E5:1 C5:1 | D5:1.5 B4:.5 A4:.5 B4:.5 C5:1 | D5:3.5 _:.5',
  B: 'F#5:1.5 F#5:.5 A5:1 F#5:1 | G5:1 F#5:.5 E5:.5 D5:2 | F#5:1.5 E5:.5 D5:1 A4:1 | C5:1 B4:.5 C5:.5 A4:2 | F#5:1.5 F#5:.5 A5:1 B5:1 | A5:1 G5:.5 F#5:.5 D5:2 | E5:1.5 F#5:.5 G5:1 E5:1 | E5:3 _:1',
  // river crossing: third strain, minor, always moving
  C: 'D5:.5 F5:.5 A5:1 G5:.5 F5:.5 D5:1 | C5:.5 E5:.5 G5:1 F5:.5 E5:.5 C5:1 | D5:.5 F5:.5 A5:1 C6:.5 A5:.5 F5:1 | G5:1 F5:.5 E5:.5 D5:2 | F5:.5 G5:.5 A5:1 A5:.5 G5:.5 F5:1 | E5:.5 F5:.5 G5:1 G5:.5 F5:.5 E5:1 | D5:1 F5:1 E5:1 C5:1 | D5:3 _:1',
  call: 'D5:1 A5:3 | _:4 | G5:.5 F#5:.5 E5:1 D5:2 | _:4 | D5:1 A5:2 B5:1 | A5:1 F#5:1 D5:2 | C5:1.5 B4:.5 A4:2 | _:4',
  desert: 'D5:3 F5:1 | A5:4 | G5:1.5 F5:.5 D5:2 | C5:4 | D5:2 F5:1 G5:1 | A5:3 C6:1 | A5:1 G5:1 F5:1 C5:1 | D5:4',
  fan: 'D5:.5 D5:.25 D5:.25 F#5:1 A5:2 | G5:.5 F#5:.5 E5:.5 G5:.5 F#5:2 | C5:.5 E5:.5 G5:1 B5:1 G5:1 | A5:4',
  taps: 'A4:1.5 D5:.5 F5:2 | E5:1 D5:1 A4:2 | Bb4:1.5 A4:.5 G4:2 | A4:4',
  breakdown: 'A4:.5 B4:.5 D5:.5 E5:.5 F#5:.5 E5:.5 D5:.5 B4:.5 | A4:.5 D5:.5 F#5:.5 A5:.5 F#5:1 D5:1 | C5:.5 D5:.5 E5:.5 G5:.5 E5:.5 D5:.5 C5:.5 A4:.5 | B4:.5 D5:.5 E5:.5 F#5:.5 D5:2 | A4:.5 B4:.5 D5:.5 E5:.5 F#5:.5 E5:.5 D5:.5 B4:.5 | A5:.5 F#5:.5 A5:.5 B5:.5 A5:1 F#5:1 | G5:.5 E5:.5 C5:.5 E5:.5 G5:.5 F#5:.5 E5:.5 C5:.5 | D5:1 F#5:.5 E5:.5 D5:2',
  // faction airs
  deseret: 'F#4:1 A4:1 B4:1 A4:1 | D5:1 B4:1 A4:2 | C#5:1 B4:.5 C#5:.5 D5:1 A4:1 | E4:1 F#4:1 E4:2 | F#4:1 A4:1 B4:1 A4:1 | D5:1 E5:1 F#5:2 | G5:1 E5:1 D5:.5 C#5:.5 B4:.5 C#5:.5 | D5:3.5 _:.5',
  chaz: 'D5:.5 D5:.5 C5:.5 A4:.5 C5:1 D5:1 | F5:.75 D5:.75 C5:.5 A4:2 | G4:.5 A4:.5 C5:.5 D5:.5 C5:.5 A4:.5 G4:1 | C5:1 A4:.5 G4:.5 A4:2 | D5:.5 D5:.5 C5:.5 A4:.5 C5:1 D5:1 | F5:.75 G5:.75 F5:.5 D5:2 | G5:.5 F5:.5 D5:.5 C5:.5 D5:1 C5:1 | C5:.5 A4:.5 C5:1 D5:2',
  dads: 'D5:1 F#5:.5 E5:.5 D5:1 A4:1 | C5:.5 D5:.5 C5:.5 B4:.5 G4:2 | D5:1 F#5:.5 G5:.5 A5:2 | G5:.5 E5:.5 C5:1 B4:1 D5:1 | A5:1.5 F#5:.5 D5:1 E5:1 | F5:1 E5:.5 C5:.5 E5:2 | G5:1 F#5:.5 G5:.5 B5:1 G5:1 | A5:3 _:1',
  stumptown: 'A5:.5 F#5:.5 D5:.5 F#5:.5 A5:1 _:1 | C#6:.5 A5:.5 F#5:.5 A5:.5 C#6:1 _:1 | B5:.5 D6:.5 B5:.5 G5:.5 A5:.5 B5:.5 G5:1 | A5:3 _:1 | F#5:.5 F#5:.5 D5:.5 F#5:.5 B5:1 A5:1 | G5:.5 B5:.5 A5:.5 G5:.5 D5:1 G5:1 | F#5:.5 D5:.5 F#5:.5 A5:.5 E5:1 C#5:1 | D5:3 _:1',
  tech: 'D5:.75 F5:.75 A5:.5 G5:2 | F5:.75 D5:.75 F5:.5 D5:2 | C5:.75 F5:.75 A5:.5 C6:2 | G5:1.5 F5:.5 E5:2 | A5:.75 G5:.75 F5:.5 D5:2 | Bb5:.75 A5:.75 G5:.5 F5:2 | A5:.75 C6:.75 A5:.5 F5:2 | E5:1 G5:1 C5:2',
  bigsky: 'A4:3 F#4:.5 A4:.5 | D5:4 | B4:2 D5:1 B4:1 | A4:4 | F#5:2.5 E5:.5 D5:1 | B4:2 D5:2 | E5:2 F#5:.5 E5:.5 C#5:1 | D5:4',
  highcmd: 'A4:.5 B4:.5 D5:1.5 B4:.5 A4:1 | G4:.5 A4:.5 C5:1.5 A4:.5 G4:1 | B4:.5 D5:.5 G5:1 F#5:.5 D5:.5 B4:1 | A4:3 _:1 | F#5:.5 E5:.5 D5:1.5 E5:.5 F#5:1 | G5:.5 E5:.5 C5:1 E5:1 D5:.5 C5:.5 | B4:.5 C5:.5 D5:1 G4:1 B4:1 | D5:3 _:1',
  house: 'D5:1 C#5:.5 D5:.5 E5:1 F5:1 | E5:1.5 D5:.5 C5:2 | D5:1 C5:.5 D5:.5 F5:1 D5:1 | C#5:1 E5:1 A4:2 | A5:1 G#5:.5 A5:.5 Bb5:1 A5:1 | G5:1.5 F5:.5 E5:2 | F5:1 E5:.5 D5:.5 Bb4:1 D5:1 | C#5:2 E5:1 A5:1',
  spuds: 'D5:.5 E5:.5 F#5:.5 D5:.5 A4:1 A4:1 | B4:.5 D5:.5 B4:.5 G4:.5 A4:2 | D5:.5 E5:.5 F#5:.5 D5:.5 G5:1 E5:1 | C#5:.5 E5:.5 C#5:.5 A4:.5 E5:2 | D5:.5 E5:.5 F#5:.5 D5:.5 A4:1 A4:1 | B4:.5 D5:.5 G5:.5 F#5:.5 E5:1 D5:1 | C#5:.5 D5:.5 E5:.5 G5:.5 F#5:.5 E5:.5 C#5:1 | D5:2 D5:1 _:1',
  burners: 'D5:.5 _:.5 D5:.5 F5:.5 _:.5 D5:.5 C5:1 | D5:.5 _:.5 D5:.5 F5:.5 G5:1 F5:1 | A5:.5 _:.5 A5:.5 G5:.5 _:.5 F5:.5 D5:1 | C5:1 D5:3 | D5:.5 _:.5 D5:.5 F5:.5 _:.5 D5:.5 C5:1 | D5:.5 _:.5 F5:.5 A5:.5 C6:1 A5:1 | G5:.5 _:.5 F5:.5 D5:.5 _:.5 C5:.5 A4:1 | C5:1 D5:3',
  wyoming: 'D5:4 | _:2 A4:2 | C5:4 | _:4 | D5:2 F5:2 | E5:4 | _:2 C5:2 | D5:4',
}).map(([k, v]) => [k, melody(v)]));
const TA = 'D|C|G|D|D|C|G|D', TB = 'Bm|G|D|Am|Bm|G|C|Asus', TAm = 'Dm|C|Gm|Dm|Dm|C|Bb|Dm', TBm = 'Bb|Gm|Dm|Am|Bb|Gm|C|Asus', TC = 'Dm|C|Dm|Gm|Bb|C|Bb C|Dm';

/* ───────── layers ───────── */
interface Bar { sb: number; n: number; last: boolean; ch: Chord[]; next: Chord; fast: boolean; r: () => number; out: Ev[] }
type Layer = (b: Bar, v: number) => void;
const at = (b: Bar, beat: number) => b.ch.length > 1 && beat >= 2 ? b.ch[1] : b.ch[0];
const e = (b: Bar, beat: number, i: string, m: number, d: number, v: number, stop?: boolean) => { b.out.push({ b: beat, i, m, d, v, stop }); };
/** the banjo's high fifth string: A, unless the harmony holds a B flat */
const fifth = (c: Chord) => c.pcs.includes(10) ? 74 : 69;
const hits = (b: Bar, i: string, beats: number[], v: number, m = 0) => { for (const x of beats) e(b, x, i, m, .5, v * (.88 + .24 * b.r())); };
const strum = (b: Bar, beat: number, i: string, ns: number[], v: number, down = true, d = 2, stop = false, sp = .02) => { const l = down ? ns : [...ns].reverse().slice(0, 3); l.forEach((m, k) => e(b, beat + k * sp, i, m, d, v * (.8 + .2 * (k === l.length - 1 ? 1 : b.r())), stop)); };
const seq = (b: Bar, i: string, ns: number[], idx: number[], step: number, v: number, d = step, acc = 4, stop = false) => idx.forEach((x, k) => { if (x >= 0) e(b, k * step, i, ns[x % ns.length], d, v * (k % acc === 0 ? 1 : .68 + .14 * b.r()), stop); });
const each = (b: Bar, f: (c: Chord, beat: number, len: number) => void) => b.ch.forEach((c, i) => f(c, i * 2, 4 / b.ch.length));
const P16 = Array.from({ length: 16 }, (_, i) => i / 4), P8 = Array.from({ length: 8 }, (_, i) => i / 2);
const L: Record<string, Layer> = {
  pick: (b, v) => { for (const h of [0, 1]) { const n = stack(at(b, h * 2), 43, 6), p = b.r() < .3 ? [0, 3, 4, 3] : h ? [2, 3, 5, 4] : [0, 3, 4, 3]; p.forEach((x, k) => e(b, h * 2 + k * .5, 'gtr', n[x], 2, v * (k ? .55 + .15 * b.r() : .9))); } },
  pickslow: (b, v) => { const n = stack(b.ch[0], 43, 6); [0, 2, 3, 4].slice(0, b.r() < .3 ? 3 : 4).forEach((x, k) => e(b, k, 'gtr', n[x], 4, v * (k ? .55 : .85))); if (b.r() < .4) e(b, 3.5, 'gtr', n[5], 2, v * .45); },
  strum: (b, v) => { const h = (x: number) => stack(at(b, x), 50, 4), r0 = up(b.ch[0].root, 40), c2 = at(b, 2); e(b, 0, 'gtr', r0, 1.5, v * .95); strum(b, 1, 'gtr', h(1), v * .7); if (b.r() < .7) strum(b, 1.5, 'gtr', h(1), v * .38, false); e(b, 2, 'gtr', b.ch.length > 1 ? up(c2.root, 40) : up(c2.pcs[c2.pcs.length > 2 ? 2 : 1], 40), 1.5, v * .8); strum(b, 3, 'gtr', h(3), v * .72); if (b.r() < .8) strum(b, 3.5, 'gtr', h(3), v * .42, false); },
  big: (b, v) => { for (const [x, w, d] of [[0, 1, 1], [1.5, .6, 0], [2, .85, 1], [3, .7, 1], [3.5, .5, 0]] as const) strum(b, x, 'gtr', stack(at(b, x), 40, 6), v * w, !!d); },
  ring: (b, v) => each(b, (c, t) => strum(b, t, 'gtr2', stack(c, 45, 5), v * .8, true, 4, false, .05)),
  roll: (b, v) => { const mk = (c: Chord) => [...stack(c, 55, 4), fifth(c)], p = [0, 2, 4, 1, 3, 4, 0, 2, 4, 1, 3, 4, 0, 3, 2, 4]; if (b.fast) p.slice(0, 8).forEach((x, k) => e(b, k / 2, 'banjo', mk(at(b, k / 2))[x], .5, v * (k % 3 ? .6 : .95))); else p.forEach((x, k) => { if (b.last && k > 12) return; e(b, k / 4, 'banjo', mk(at(b, k / 4))[x], .25, v * ([0, 3, 6, 9, 12, 14].includes(k) ? .9 : .5)); }); },
  roll16: (b, v) => { const mk = (c: Chord) => [...stack(c, 57, 4), fifth(c)]; [0, 2, 4, 1, 3, 4, 0, 2, 4, 1, 3, 4, 0, 3, 2, 4].forEach((x, k) => e(b, k / 4, 'banjo', mk(at(b, k / 4))[x], .25, v * ([0, 3, 6, 9, 12, 14].includes(k) ? .9 : .48))); },
  claw: (b, v) => { for (const x of [0, 2]) { const n = stack(at(b, x), 57, 4); e(b, x, 'banjo', n[(b.r() * 2) | 0], 1, v * .85); strum(b, x + 1, 'banjo', n.slice(1), v * .5, true, 1, false, .015); e(b, x + 1.5, 'banjo', fifth(at(b, x)), .5, v * .5); } },
  bass: (b, v) => { const c = b.ch[0], c2 = at(b, 2), r0 = up(c.root, 28); e(b, 0, 'bass', r0, 1.8, v, true); e(b, 2, 'bass', b.ch.length > 1 ? up(c2.root, 28) : near((c2.root + 7) % 12, r0), 1.5, v * .85, true); if (b.next.root !== c2.root && b.r() < .65) { const t = up(b.next.root, 28); e(b, 3, 'bass', t - 3 + (b.r() < .5 ? 1 : 0), .9, v * .55, true); e(b, 3.5, 'bass', t - 1 - (b.r() < .5 ? 1 : 0), .5, v * .55, true); } },
  walk: (b, v) => { const r0 = up(b.ch[0].root, 28), c = at(b, 2), t = up(b.next.root, 28); [r0, near(b.ch[0].pcs[1], r0 + 4), b.ch.length > 1 ? up(c.root, 28) : near(c.pcs[2] ?? c.root, r0 + 6), t + (b.r() < .5 ? -1 : 1)].forEach((m, k) => e(b, k, 'bass', m, .95, v * (k ? .8 : .95), true)); },
  long: (b, v) => each(b, (c, t, l) => e(b, t, 'bass', up(c.root, 28), l, v)),
  punk: (b, v) => { const st = b.fast ? .5 : .25; for (let x = 0; x < 4; x += st) { const c = at(b, x), r0 = up(c.root, 28), m = b.last && x >= 3 ? r0 + [0, 3, 5, 7][Math.round((x - 3) / st) % 4] : r0; e(b, x, 'ebass', m, st * .9, v * (x % 1 === 0 ? 1 : .78)); } },
  rootrock: (b, v) => { for (const x of [0, 1, 1.5, 2, 3, 3.5]) { const r0 = up(at(b, x).root, 28); e(b, x, 'ebass', x === 3.5 ? r0 + 10 : r0, .5, v * (x % 2 ? .75 : 1)); } },
  dubbass: (b, v) => { const r0 = up(b.ch[0].root, 28), p = b.sb % 2 ? [[.5, 0], [1, 0], [1.75, 7], [2.5, 0], [3, 10], [3.5, 12]] : [[.5, 0], [1.5, 0], [2, 7], [2.5, 5], [3, 4], [3.5, 0]]; for (const [x, k] of p) { let m = r0 + k; if (!b.ch[0].pcs.includes((r0 + 4) % 12) && k === 4) m--; e(b, x, 'ebass', m > 50 ? m - 12 : m, .45, v * .95); } },
  sub: (b, v) => { for (const x of P8) if (x % 1 || b.fast) e(b, x, 'sub', up(at(b, x).root, 31), .42, v * (x % 1 ? 1 : .7)); },
  subhold: (b, v) => each(b, (c, t, l) => e(b, t, 'sub', up(c.root, 31), l * .95, v)),
  brush: (b, v) => { hits(b, 'swish', [1, 3], v * .8); hits(b, 'brush', b.last ? [0, .5, 1, 1.5, 2, 2.5, 2.75, 3, 3.25, 3.5, 3.75] : b.r() < .5 ? [0, .75, 1, 1.5, 2, 2.75, 3, 3.5] : [0, .5, 1, 1.75, 2, 2.5, 3, 3.75], v * .55); },
  kick: (b, v) => hits(b, 'kick', [0, 2], v * .7), kick4: (b, v) => hits(b, 'kick', [0, 1, 2, 3], v * .9),
  train: (b, v) => { for (const x of b.fast ? P8 : P16) hits(b, 'brush', [x], v * (x % 1 === (b.fast ? 0 : .5) ? .4 : .32)); hits(b, 'snare', [1, 3], v * .28); hits(b, 'kick', [0, 2], v * .6); },
  stomp: (b, v) => { hits(b, 'stomp', [0, 2], v); hits(b, 'clap', [1, 3], v * .6); if (b.last) hits(b, 'stomp', [3.5], v * .7); },
  claps: (b, v) => hits(b, 'clap', b.sb % 2 ? [1, 3] : [1, 2.5, 3], v * .7),
  shake: (b, v) => { for (const x of b.fast ? P8 : P16) hits(b, 'shaker', [x], v * (x % 1 === 0 ? .7 : x % .5 === 0 ? .5 : .32)); },
  tamb: (b, v) => hits(b, 'tamb', [1, 3], v * .7), cow: (b, v) => hits(b, 'cowbell', b.last ? [0, 1, 2, 2.5, 3, 3.5] : [0, 1, 2, 3], v * .8), wblock: (b, v) => hits(b, 'block', b.sb % 2 ? [.5, 1.5, 2, 3] : [0, .75, 1.5, 2.5], v * .5),
  rock: (b, v) => { hits(b, 'kick', b.sb % 2 ? [0, 2, 2.5] : [0, 1.5, 2], v); hits(b, 'snare', [1, 3], v * .8); hits(b, 'hat', P8, v * .7); if (b.sb % 4 === 3 && !b.last) hits(b, 'ohat', [3.5], v * .6); fillTom(b, v); },
  punkkit: (b, v) => { const s = b.fast ? 1 : .5; for (let x = 0; x < 4; x += s * 2) { hits(b, 'kick', [x], v); if (b.r() < .4) hits(b, 'kick', [x + s * 1.5], v * .7); if (!b.last || x < 2) hits(b, 'snare', [x + s], v * .75); } hits(b, 'hat', b.fast ? P8 : P8, v * .85); if (b.sb === 0) hits(b, 'crash', [0], v * .6); fillTom(b, v); },
  onedrop: (b, v) => { hits(b, 'kick', [2], v * .95); hits(b, 'snare', [2], v * .3); hits(b, 'hat', [.5, 1, 1.5, 2.5, 3, 3.5], v * .75); hits(b, 'hat', [.75, 2.75], v * .4); if (b.last) hits(b, 'taikoHi', [3, 3.25, 3.75], v * .5, 5); if (b.sb % 4 === 1) hits(b, 'block', [3.5], v * .4); },
  lounge: (b, v) => { hits(b, 'ride', [0, 1, 1.66, 2, 3, 3.66], v * .7); hits(b, 'swish', [1, 3], v * .7); if (b.r() < .4) hits(b, 'kick', [2.66], v * .5); },
  surfkit: (b, v) => { hits(b, 'kick', [0, 2, 2.5], v * .9); hits(b, 'snare', [1, 1.5, 3], v * .7); hits(b, 'ride', P8, v * .55); fillTom(b, v); },
  indie: (b, v) => { hits(b, 'kick', [0, 1, 2, 3], v * .75); hits(b, 'clap', [1, 3], v * .55); hits(b, 'tamb', P8.filter(x => x % 1), v * .5); },
  techno: (b, v) => { hits(b, 'kick', [0, 1, 2, 3], v * .95); hits(b, 'ohat', [.5, 1.5, 2.5, 3.5], v * .5); hits(b, 'clap', [1, 3], v * .55); if (b.last) hits(b, 'snare', [3, 3.25, 3.5, 3.75], v * .5); },
  techlite: (b, v) => { hits(b, 'kick', [0, 2.5], v * .7); hits(b, 'hat', P16, v * .4); hits(b, 'clap', [1, 3], v * .35); },
  war: (b, v) => { const p = b.sb % 2 ? [0, .75, 1.5, 2, 2.75, 3.25] : [0, .75, 1.5, 2, 3]; hits(b, 'taiko', p, v); hits(b, 'taikoHi', b.last ? [1, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75] : [1, 2.5, 3.5, 3.75], v * .6); hits(b, 'rimtk', [.5, 1.25, 2.25, 3], v * .35); },
  wartoms: (b, v) => { for (const x of P16) if (b.r() < .8 || x % 1 === 0) e(b, x, 'tom', x % 1 ? 0 : -4, .3, v * (x % 1 === 0 ? .6 : .22 + .2 * b.r())); },
  march: (b, v) => { hits(b, 'snare', [0, 1, 1.5, 2, 3], v * .5); hits(b, 'snare', [.5, .75, 1.75, 2.5, 2.75, 3.25, 3.5, 3.75], v * .2); },
  half: (b, v) => { hits(b, 'taiko', b.sb % 2 ? [0, .5, 1.75, 3, 3.5] : [0, 1.75, 2.5], v); hits(b, 'stomp', [0, 2], v * .8); hits(b, 'snare', [2], v * .7); hits(b, 'taikoHi', b.last ? [2.5, 2.75, 3, 3.25, 3.5, 3.75] : [2.75, 3.5], v * .5); },
  boom: (b, v) => { if (b.sb % 2 === 0) hits(b, 'taiko', [0], v); else hits(b, 'taiko', [0, 3.5], v * .6); },
  boom2: (b, v) => { hits(b, 'taiko', [0, .5, 2], v); if (b.last) hits(b, 'taikoHi', [2, 2.5, 3, 3.25, 3.5, 3.75], v * .6); },
  timp: (b, v) => { const r0 = up(b.ch[0].root, 36); e(b, 0, 'timp', r0, 2, v * .8); if (b.last) for (const x of [2, 2.5, 3, 3.25, 3.5, 3.75]) e(b, x, 'timp', r0, 1, v * (.3 + x * .12)); },
  heart: (b, v) => { hits(b, 'taiko', [0], v * .7); hits(b, 'taiko', [.5], v * .4); },
  crash: (b, v) => { if (b.sb === 0) hits(b, 'crash', [0], v * .7); },
  swell: (b, v) => { if (b.last) e(b, 0, 'swish', -5, 4, v * .3); },
  chop: (b, v) => { for (const x of [1, 3]) { const n = pad(at(b, x), 66).slice(-2); n.forEach(m => e(b, x, 'fiddle', m, .16, v * .5)); } },
  ost: (b, v) => { const c = b.ch[0], n = [up(c.root, 62), near(c.pcs[2] ?? c.pcs[1], up(c.root, 62) + 7), near(c.pcs[1], up(c.root, 62) + 3)]; seq(b, 'fiddle', n, [0, 0, 1, 0, 2, 0, 1, 2], .5, v * .7, .3); },
  drone: (b, v) => { if (b.sb % 2 === 0) { e(b, 0, 'fiddle', 57, 7.9, v * .45); e(b, 0, 'fiddle', 62, 7.9, v * .5); } },
  power: (b, v) => { each(b, (c, t, l) => { const r0 = up(c.root, 38); for (const k of [0, 7, 12]) { e(b, t, 'dist', r0 + k, l * .8, v * .8); } if (l === 4) for (const [x, d] of [[3, .4], [3.5, .4]]) for (const k of [0, 7]) e(b, x, 'dist', r0 + k, d, v * .7); }); },
  chug: (b, v) => { const st = b.fast ? .5 : .25; for (let x = 0; x < 4; x += st) { const r0 = up(at(b, x).root, 38), a = x === 0 || x === 1.5 || x === 3; for (const k of a ? [0, 7, 12] : [0]) e(b, x, 'dist2', r0 + k, a ? .45 : .13, v * (a ? .8 : .5)); } },
  heavy: (b, v) => { const r0 = up(b.ch[0].root, 38), p: [number, number, number][] = b.sb % 2 ? [[0, 1.4, 0], [1.5, .4, 0], [2, .4, 3], [2.5, .4, 0], [3, .9, -2]] : [[0, 1.4, 0], [1.5, .4, 0], [2, 1.9, 0]]; for (const [x, d, s] of p) for (const k of [0, 7]) e(b, x, 'dist', r0 + s + k, d, v * .85); },
  skank: (b, v) => { for (const x of [.5, 1.5, 2.5, 3.5]) { const n = pad(at(b, x), 64); strum(b, x, 'eg', n, v * (b.r() < .2 ? .5 : .75), x % 2 < 1, .13, true, .008); } },
  bubble: (b, v) => { for (const x of [.5, .75, 1.5, 1.75, 2.5, 2.75, 3.5, 3.75]) for (const m of pad(at(b, x), x % .5 ? 60 : 64).slice(0, 3)) e(b, x, 'organ', m, .14, v * .55); },
  organ: (b, v) => each(b, (c, t, l) => { for (const m of pad(c, 62)) e(b, t, 'organ', m, l * .98, v * .6); }),
  uke: (b, v) => { for (const [x, w, d] of [[0, .9, 1], [1, .75, 1], [1.5, .5, 0], [2.5, .5, 0], [3, .75, 1], [3.5, .5, 0]] as const) strum(b, x, 'uke', pad(at(b, x), 66).concat(near(at(b, x).root, 74)), v * w, !!d, 1, false, .014); },
  gbell: (b, v) => seq(b, 'glock', stack(b.ch[0], 78, 5), b.sb % 2 ? [0, -1, 2, 1, -1, 3, 2, -1] : [2, -1, 1, 0, -1, 1, 3, -1], .5, v * .55, 1),
  arp: (b, v) => { const f = (x: number) => [...stack(at(b, x), 57, 4), up(at(b, x).root, 69)]; [0, 1, 2, 3, 4, 3, 2, 1, 0, 2, 1, 3, 2, 4, 3, 1].forEach((i, k) => e(b, k / 4, 'arp', f(k / 4)[i], .2, v * (k % 3 === 0 ? .85 : .5))); },
  arp8: (b, v) => { [0, 2, 1, 3, 2, 4, 3, 1].forEach((i, k) => e(b, k / 2, 'arp', stack(at(b, k / 2), 57, 5)[i], .4, v * (k % 3 === 0 ? .8 : .5))); },
  choir: (b, v) => each(b, (c, t, l) => { for (const m of pad(c, 58)) e(b, t, 'choir', m, l, v * .62); }),
  choirhi: (b, v) => each(b, (c, t, l) => { for (const m of pad(c, 67).slice(0, 3)) e(b, t, 'choir', m, l, v * .6); }),
  men: (b, v) => { if (b.sb % 2 === 0) { const flat = b.ch[0].pcs.includes(10) || b.next.pcs.includes(10); e(b, 0, 'choir', 38, 7.8, v * .8); e(b, 0, 'choir', flat ? 50 : 45, 7.8, v * .7); } },
  hymn: (b, v) => { for (const x of [0, 1, 2, 3]) { const c = at(b, x), r0 = up(c.root, 40); if (x % 2 === 0) e(b, x, 'choir', r0, 1.9, v * .75); for (const m of pad(c, 57).slice(0, 3)) if (x % 2 === 0) e(b, x, 'choir', m, 1.9, v * .5); } },
  brass: (b, v) => each(b, (c, t, l) => { for (const m of [up(c.root, 38), ...pad(c, 54)]) e(b, t, 'brass', m, l * .92, v * .5); }),
  stabs: (b, v) => { for (const x of b.sb % 2 ? [0, 1.5, 3] : [0, 1.5]) for (const m of [up(at(b, x).root, 43), ...pad(at(b, x), 60)]) e(b, x, 'brass', m, .3, v * .6); },
  lowbrass: (b, v) => { const r0 = up(b.ch[0].root, 33); e(b, 0, 'brass', r0, 2.6, v * .8); e(b, 0, 'brass', r0 + 12, 2.6, v * .55); e(b, 3, 'brass', r0 + 10, .8, v * .6); },
  jaw: (b, v) => { for (const x of b.fast ? P8 : [0, .5, .75, 1, 1.5, 2, 2.5, 2.75, 3, 3.5]) if (x % 1 === 0 || b.r() < .75) e(b, x, 'jaw', 38, .5, v * (x % 1 === 0 ? .8 : .5)); },
  jawslow: (b, v) => { e(b, 0, 'jaw', 38, 1, v * .8); if (b.r() < .6) e(b, 1.5, 'jaw', 38, 1, v * .5); if (b.sb % 2) e(b, 2.5, 'jaw', 38, 1, v * .6); },
  bells: (b, v) => { const n = stack(b.ch[0], 74, 5); for (const x of b.sb % 2 ? [1.5, 3] : [0, 2.5]) if (b.r() < .8) e(b, x, 'bell', n[(b.r() * 5) | 0], 4, v * (.35 + .4 * b.r())); },
  celesta: (b, v) => { const n = stack(b.ch[0], 74, 5); for (const x of [0, 1, 1.5, 2, 3, 3.5]) if (b.r() < .5) e(b, x, 'glock', n[(b.r() * 5) | 0], 2, v * (.3 + .3 * b.r())); },
  toll: (b, v) => { if (b.sb % 4 === 0) e(b, 0, 'bell', 62, 8, v * .9); },
  tack: (b, v) => { for (const x of [0, 2]) { const c = at(b, x), r0 = x && b.ch.length < 2 ? near((c.root + 7) % 12, 43) : up(c.root, 38); e(b, x, 'piano', r0, 1, v * .75); e(b, x, 'piano', r0 + 12, 1, v * .5); for (const m of pad(c, 63)) e(b, x + 1, 'piano', m, .8, v * .5, true); } },
  pianobr: (b, v) => { const n = stack(b.ch[0], 50, 6); seq(b, 'piano', n, [0, 2, 3, 4, 5, 4, 3, 2], .5, v * .6, 3, 8); e(b, 0, 'piano', up(b.ch[0].root, 36), 4, v * .7); },
  pianolow: (b, v) => { const r0 = up(b.ch[0].root, 36); e(b, 0, 'piano', r0, 4, v * .8); e(b, 0, 'piano', r0 + 7, 4, v * .5); if (b.sb % 2) for (const m of pad(b.ch[0], 60)) e(b, 2, 'piano', m, 3, v * .4); },
  vibe: (b, v) => { for (const x of b.sb % 2 ? [.66, 2] : [0, 1.66]) for (const m of pad(at(b, x), 65)) e(b, x, 'vibe', m, 2, v * .45); },
  surfch: (b, v) => { for (const x of P8) for (const m of pad(at(b, x), 57).slice(0, 3)) e(b, x, 'surf', m, .3, v * (x % 1 ? .4 : .6), true); },
  // 8-bit parts
  nbass: (b, v) => { for (const x of P8) { const r0 = up(at(b, x).root, 38); e(b, x, 'tri', x % 1 ? r0 + 12 : x % 2 ? near((r0 + 7) % 12, r0 + 5) : r0, .45, v); } },
  narp: (b, v) => { for (const x of P16) { const n = stack(at(b, x), 62, 4); e(b, x, 'pulse2', n[[0, 1, 2, 3, 2, 1][(x * 4) % 6]], .24, v * .62); } },
  noff: (b, v) => { for (const x of [.5, 1.5, 2.5, 3.5]) for (const m of pad(at(b, x), 65).slice(0, 2)) e(b, x, 'pulse2', m, .3, v * .6); },
  nkit: (b, v) => { hits(b, 'nkick', [0, 2, 2.5], v); hits(b, 'nsnare', b.last ? [1, 2.5, 3, 3.25, 3.5, 3.75] : [1, 3], v * .8); hits(b, 'nhat', P8, v * .7); },
  nlite: (b, v) => { hits(b, 'nkick', [0, 2], v * .8); hits(b, 'nhat', [.5, 1, 1.5, 2.5, 3, 3.5], v * .6); },
};
const fillTom = (b: Bar, v: number) => { if (!b.last) return; for (const [x, m] of [[2.5, 5], [2.75, 5], [3, 0], [3.25, 0], [3.5, -5], [3.75, -5]]) e(b, x, 'tom', m, .3, v * (.6 + x * .1)); };

/* ───────── faction palettes ───────── */
interface Flavor { bpm: number; swing?: number; mel: string; ch: string; lead: string; alt: string; oct?: number; groove: string; light: string; war: string; minor?: boolean; solo: string }
const FL: Record<string, Flavor> = {
  deseret: { bpm: 84, mel: 'deseret', ch: 'D|G D|A D|A|D|G D|Em A|D', lead: 'choir', alt: 'organ', groove: 'hymn organ:.7 bass:.7 choirhi:.35 tamb:.4', light: 'hymn', war: 'war hymn choirhi:.7 bass timp', solo: 'fiddle' },
  chaz: { bpm: 88, mel: 'chaz', ch: 'D5|F5|G5|C5|D5|F5|G5|C5 D5', lead: 'dist2', alt: 'ebass', groove: 'punk punkkit:.75 chug:.6', light: 'punk:.9', war: 'punk punkkit chug power:.6', minor: true, solo: 'dist2' },
  dads: { bpm: 104, mel: 'dads', ch: 'D|C G|D|C G|D|F5 C|G|A', lead: 'dist2', alt: 'piano', groove: 'power:.8 rootrock rock:.8 cow:.7', light: 'cow:.5 strum:.8 rootrock:.7', war: 'war:.8 rock power rootrock cow', solo: 'dist2' },
  stumptown: { bpm: 100, swing: .08, mel: 'stumptown', ch: 'D|F#m|G|A|Bm|G|D A|D', lead: 'glock', alt: 'whistle', oct: 0, groove: 'uke bass:.8 indie:.7 gbell:.5', light: 'uke shake:.5', war: 'war:.8 uke indie bass', solo: 'glock' },
  tech: { bpm: 108, mel: 'tech', ch: 'Dm9|Bbmaj7|F|C|Dm9|Bbmaj7|F|C', lead: 'lead', alt: 'arp', groove: 'arp sub techno:.7', light: 'arp8 subhold:.6', war: 'war:.7 arp sub techno', minor: true, solo: 'lead' },
  bigsky: { bpm: 76, mel: 'bigsky', ch: 'D|D|G|D|Bm|G|A|D', lead: 'harm', alt: 'fiddle', groove: 'pick bass:.7 choir:.3 brush:.5', light: 'pickslow drone:.4', war: 'war big bass drone', solo: 'harm' },
  highcmd: { bpm: 80, swing: .06, mel: 'highcmd', ch: 'D|C|G|D|D|C|G|D', lead: 'eg', alt: 'organ', groove: 'skank dubbass onedrop:.85 bubble:.6', light: 'skank:.7 dubbass:.8 shake:.4', war: 'war:.8 skank dubbass bubble', solo: 'eg' },
  house: { bpm: 112, mel: 'house', ch: 'Dm|C|Bb|A7|Dm|C|Bb|A7', lead: 'surf', alt: 'vibe', groove: 'surfch:.6 walk surfkit:.7', light: 'vibe walk:.8 lounge:.8', war: 'war:.7 surfch walk surfkit', minor: true, solo: 'vibe' },
  spuds: { bpm: 104, mel: 'spuds', ch: 'D|G|D G|A|D|G|A|D', lead: 'fiddle', alt: 'banjo', groove: 'claw bass stomp:.7 jaw:.6', light: 'jaw claw:.6', war: 'war roll bass stomp', solo: 'banjo' },
  jefferson: { bpm: 90, mel: 'breakdown', ch: 'D|D|C|G|D|D|C|D', lead: 'banjo', alt: 'fiddle', groove: 'strum bass train:.7 jaw:.6', light: 'jaw claw:.7', war: 'war roll bass chug:.5', solo: 'fiddle' },
  burners: { bpm: 116, mel: 'burners', ch: 'Dm|Dm|Bb|C|Dm|F|C|Dm', lead: 'lead', alt: 'theremin', groove: 'sub techno arp:.6 wblock', light: 'arp8 heart', war: 'war techno sub arp:.6', minor: true, solo: 'theremin' },
  wyoming: { bpm: 66, mel: 'wyoming', ch: 'Dm|Dm|Am|Am|Dm|F|C|Dm', lead: 'theremin', alt: 'whistle', groove: 'pickslow long men:.5 jawslow:.5', light: 'men', war: 'war men drone', minor: true, solo: 'theremin' },
};

/* ───────── arrangement ───────── */
export interface Section { n: number; ch: string; /** layer[:vel][@startBar] … */ lay: string; mel?: [inst: string, tune: string, oct?: number, vel?: number, harm?: boolean][]; solo?: string; minor?: boolean; tr?: number }
export interface Score { bpm: number; swing: number; trim: number; intro: Section[]; form: (pass: number, r: () => number) => Section[] }
const S = (n: number, ch: string, lay: string, mel?: Section['mel'], o: Partial<Section> = {}): Section => ({ n, ch, lay, mel, ...o });
const one = <T,>(r: () => number, ...a: T[]) => a[Math.floor(r() * a.length)];

/** seasons of the trail: rotating colours for successive passes of the campaign cycle */
const SEASON = [
  { lead: 'fiddle', two: 'whistle', lay: 'roll:.6 shake:.5', solo: 'banjo' },      // spring
  { lead: 'whistle', two: 'harm', lay: 'jaw:.5 shake:.8', solo: 'fiddle' },         // summer, cicada shaker
  { lead: 'harm', two: 'fiddle', lay: 'tack:.45 tamb:.4', solo: 'harm' },           // autumn, tack piano in an empty saloon
];
const MOODS: Record<Exclude<MusicMood, 'silence'>, (f: Flavor | null) => Score> = {
  menu: () => ({ bpm: 72, swing: 0, trim: 1, intro: [], form: (p, r) => [
    S(4, 'D|D|C|D', 'pick:.8 men:.6@2', p ? undefined : [['whistle', 'call', 0, .5]]),
    S(8, TA, 'pick:.9 choir:.3@4 bass:.6@4', [['whistle', 'A', 0, .95]]),
    S(8, TB, 'strum:.8 bass:.8 choir:.4 boom:.5@4 shake:.35@4', [['whistle', 'B', 0, .9], [one(r, 'harm', 'fiddle'), 'B', -12, .4]]),
    S(8, TA, 'strum bass choir:.6 boom:.8 timp:.5@4 stomp:.4@4', [['fiddle', 'A', 0, .95], ['whistle', 'A', 12, .3]]),
    S(8, TB, 'big:.9 bass choir:.8 brass:.8 boom2:.9 timp:.6 roll:.4@4', [['brass', 'B', -12, .8], ['fiddle', 'B', 0, .7]]),
    S(8, TA, 'big bass choirhi:.7 choir:.8 brass:.7 boom2 stomp:.7 roll:.8 crash', [['fiddle', 'A', 0, .9, true], ['whistle', 'A', 12, .5], ['brass', 'A', -12, .6]]),
    S(4, 'D|C|G|D', 'pick:.8 choir:.5 heart:.4', [['whistle', 'call', 0, .6]]),
    S(8, 'Dm|Dm|C|C|Dm|F|C|Dm', 'jawslow:.8 long:.6 men:.7 pickslow:.6 boom:.4@4', [[one(r, 'theremin', 'harm'), 'desert', 0, .8]], { minor: true }),
    S(8, TA, 'pick bass:.7 choir:.5 brush:.4', [[one(r, 'harm', 'fiddle'), 'A', 0, .8]]),
  ] }),
  campaign: f => ({ bpm: f?.bpm ?? 92, swing: f?.swing ?? .04, trim: 1, intro: [], form: (p, r) => {
    const s = SEASON[p % 3], m = !!f?.minor, A = m ? TAm : TA, B = m ? TBm : TB, comp = f && f.bpm > 100 ? 'strum:.8 bass:.8 brush:.6' : 'strum:.85 bass:.85 brush:.7', fl = f ?? { ...FL.jefferson, lead: s.lead };
    return [
      S(4, m ? 'Dm|Dm|C|Dm' : 'D|D|C|D', `${fl.light} ${m ? 'men:.4' : 'pick:.7'} jaw:.5@2`),
      S(8, A, `${comp} ${s.lay}@4`, [[s.lead, 'A', 0, .85]], { minor: m }),
      S(8, fl.ch, fl.groove, [[fl.lead, fl.mel, fl.oct ?? 0, .9]]),
      S(8, B, `${comp} ${s.lay} choir:.3@4`, [[s.lead, 'B', 0, .85], [s.two, 'B', 0, .4, true]], { minor: m }),
      S(8, fl.ch, `${fl.groove} ${p % 2 ? 'claps:.4@4' : 'shake:.4@4'}`, undefined, { solo: p % 2 ? s.solo : fl.solo, minor: m }),
      S(8, m ? 'Dm|Dm|F|C|Dm|Dm|Bb|C' : 'D5|D5|Am|G|D5|D5|C|G', `${p % 2 ? 'pickslow' : 'pick:.8'} long:.6 men:.35`, [[p % 2 ? 'theremin' : s.two, 'desert', 0, .55]], { minor: true, tr: 0 }),
      S(8, A, fl.groove, [[fl.alt === 'arp' || fl.alt === 'ebass' ? fl.lead : fl.alt, 'A', 0, .8]], { minor: m }),
      S(8, fl.ch, `${fl.groove} ${s.lay} crash:.4`, [[fl.lead, fl.mel, fl.oct ?? 0, .85], [s.lead, fl.mel, 0, .45, true]]),
      S(8, A, `${comp} ${s.lay} stomp:.6 choir:.35 roll:.5`, [[s.two, 'A', 0, .85], [s.lead, 'A', 0, .45, true]], { minor: m }),
      S(4, m ? 'Dm|C|Bb|Dm' : 'D|C|G|D', `${fl.light} choir:.3`),
    ]; } }),
  winter: f => ({ bpm: 60, swing: 0, trim: 1, intro: [], form: (p, r) => [
    S(4, 'Dm|Dm|Bb|Dm', 'bells men:.7 celesta:.9 pickslow:.5@2'),
    S(8, TAm, 'pickslow:.8 bells:.6 choir:.25@4', [['harm', 'A', 0, .75]], { minor: true }),
    S(8, f ? f.ch : 'Dm|Dm|C|C|Dm|F|C|Dm', 'long:.6 choir:.35 celesta:.6', [[f ? one(r, 'bell', 'vibe') : 'theremin', f ? f.mel : 'desert', 0, .7]]),
    S(8, TBm, 'pianobr:.55 choir:.3 bells:.5', [['harm', 'B', 0, .65]], { minor: true }),
    S(4, 'Dm|Am|Bb|C', 'toll:.6 men:.5 celesta:.6 heart:.3'),
    S(8, 'Dm|Dm|C|C|Dm|F|C|Dm', 'pickslow:.7 men:.4 bells:.5', [[p % 2 ? 'whistle' : 'theremin', 'desert', 0, .6]]),
  ] }),
  battle: f => ({ bpm: 126, swing: 0, trim: 1, intro: [S(4, 'Dm|Dm|Dm|Dm', 'war men:.6 swell crash')], form: (p, r) => {
    const m = f?.minor, war = f?.war ?? 'war big bass chug:.4';
    return [
      S(8, 'Dm|Dm|C|C|Dm|Dm|Bb|C', 'war roll16 bass:.9 chop:.6@4 crash', undefined, { minor: true }),
      S(8, TAm, 'war roll:.8 bass big:.6 crash:.6', [['fiddle', 'A', 0, 1]], { minor: true }),
      S(8, f ? f.ch : 'Dm|C|Bb|C|Dm|C|Bb|A5', `${war} crash`, [[f?.lead ?? 'fiddle', f?.mel ?? 'C', f?.oct ?? 0, .95]], { minor: !f }),
      S(8, TBm, 'war wartoms:.7 brass ost:.7 bass crash', [['brass', 'B', -12, 1], ['whistle', 'B', 0, .35]], { minor: true }),
      S(4, 'Dm|Dm|Dm|Dm', p % 2 ? 'war:.8 jaw claps:.7' : 'wartoms march jaw:.8 men:.6'),
      S(8, 'Dm|C|Bb|C|Dm|F|Gm|A5', 'war:.8 roll16:.9 bass ost:.6 stabs:.7@4 march:.6@4', undefined, { solo: one(r, 'fiddle', 'banjo'), minor: true }),
      S(8, TC, 'war big:.8 roll:.8 bass choirhi:.5 crash', [['fiddle', 'C', 0, .95], ['brass', 'C', -12, .5]], { minor: true }),
      S(8, f ? f.ch : TAm, `${war} brass:.4 wartoms:.5 crash`, f ? [[f.lead, f.mel, f.oct ?? 0, .8], ['fiddle', f.mel, 0, .75]] : undefined, { solo: f ? undefined : 'fiddle', minor: m }),
      S(4, 'Dm|C|Bb|C', 'half stabs men', undefined),
      S(8, TAm, 'war roll16 bass big:.8 brass:.8 choirhi:.6 wartoms:.6 crash', [['fiddle', 'A', 0, 1, true], ['brass', 'A', -12, .7]], { minor: true }),
    ]; } }),
  siege: f => ({ bpm: 120, swing: 0, trim: 1, intro: [S(4, 'Dm|Dm|Dm|Dm', 'half:.9 lowbrass:.8 swell')], form: (p, r) => {
    const T2 = 'Dm|Dm|C|C|Bb|Bb|Dm|Dm';
    return [
      S(8, 'Dm|Dm|F5|C|Dm|Dm|Bb|C', 'half heavy crash men:.6@4 bass:.7', undefined),
      S(8, TBm, 'half heavy:.7 choir:.8 bass crash', [['brass', 'B', -12, 1]], { minor: true }),
      S(8, T2, 'half ost:.8 lowbrass:.8 men:.6 march:.5@4', undefined, { minor: true }),
      S(8, f ? f.ch : TAm, 'half heavy:.6 bass choirhi:.5 crash', [[f?.lead ?? 'fiddle', f?.mel ?? 'A', f?.oct ?? 0, .9], ['brass', f?.mel ?? 'A', -12, .6]], { minor: !f }),
      S(4, 'Dm|Dm|Bb|C', 'half:.7 jaw toll:.8'),
      S(8, TAm, 'half ost:.6 heavy:.8 brass:.7 bass timp:.7 crash', [['fiddle', 'A', 0, .95], ['brass', 'A', -12, .7]], { minor: true }),
      S(8, 'Dm|C|Bb|A5|Dm|F|Gm|A5', 'half roll:.8 bass chug:.4', undefined, { solo: one(r, 'theremin', 'fiddle', 'dist2'), minor: true }),
      S(8, TBm, 'half heavy:.9 choir choirhi:.6 brass:.8 crash timp', [['fiddle', 'B', 0, .9], ['brass', 'B', -12, .8]], { minor: true }),
    ]; } }),
  trail: () => ({ bpm: 138, swing: 0, trim: 1, intro: [S(2, 'D|A5', 'nbass:.9 nlite noff', [['pulse', 'call', 0, .9]])], form: (p, r) => [
    S(8, TA, 'nbass nlite noff', [['pulse', 'A', 0, .95]]), S(8, TA, 'nbass nkit narp', [['pulse', 'A', 0, .95], ['pulse2', 'A', 0, .5, true]]),
    S(8, TB, 'nbass nkit noff', [['pulse', 'B', 0, .95], ['pulse2', 'B', 0, .5, true]]), S(8, TA, 'nbass nkit narp', [['pulse', 'A', 12, .7]]),
    S(8, TC, 'nbass nkit:.9 noff', [['pulse', 'C', 0, .9]], { minor: true }), S(8, 'Dm|Dm|C|C|Bb|Bb|C|A5', 'nbass:.9 narp', undefined, { minor: true, solo: 'pulse' }),
    S(8, 'D|D|C|G|D|D|C|D', 'nbass nkit noff', [['pulse', 'breakdown', 0, .9]]), S(8, TB, 'nbass narp nkit:.8', [['pulse', 'B', p % 2 ? 12 : 0, .85]]),
    S(8, 'D|D|C|G|D|D|C|D', 'nbass nlite narp:.8', undefined, { solo: 'pulse' }), S(8, TA, 'nbass nkit narp', [['pulse', 'A', 0, .95, true], ['pulse2', 'A', 0, .55, true]]),
  ] }),
  victory: f => ({ bpm: 112, swing: .04, trim: 1, intro: [S(4, 'D|G D|C G|D', 'big timp brass:.9 crash boom2:.8 choir:.6', [['brass', 'fan', 0, 1], ['brass', 'fan', -12, .7], ['fiddle', 'fan', 0, .7]])], form: (p, r) => [
    S(8, 'D|D|C|G|D|D|C|D', 'strum bass train:.8 stomp:.8 roll:.6@4', [[p % 2 ? 'banjo' : 'fiddle', 'breakdown', 0, .95]]),
    S(8, TA, 'strum bass tack:.7 stomp roll:.7', [['fiddle', 'A', 0, .95], ['whistle', 'A', 12, .35]]),
    S(8, f ? f.ch : TB, f ? `${f.groove} claps:.6` : 'big:.8 bass tack stomp', [[f?.lead ?? 'harm', f?.mel ?? 'B', f?.oct ?? 0, .95]]),
    S(8, TB, 'big:.8 bass choir:.5 brass:.5 stomp train:.6', [['brass', 'B', -12, .7], ['whistle', 'B', 0, .7]]),
    S(8, 'D|D|C|G|D|D|C|D', 'claw bass:.7 tack:.6 claps', undefined, { solo: one(r, 'harm', 'banjo', 'fiddle') }),
    S(8, TA, 'big:.8 bass stomp roll tack:.6 choirhi:.4', [['fiddle', 'A', 0, .9, true], ['harm', 'A', 0, .5]]),
    S(4, 'D|C|G|D', 'claw bass:.7 brush:.6'),
  ] }),
  defeat: f => ({ bpm: 64, swing: 0, trim: 1, intro: [S(4, 'Dm|Am|Gm|Dm', 'toll pianolow men:.7 heart:.7', [['harm', 'taps', 0, .9], ['brass', 'taps', -12, .4]])], form: (p, r) => [
    S(8, TAm, 'pianobr:.7 long:.6 choir:.3@4', [['harm', 'A', 0, .8]], { minor: true }),
    S(8, f ? f.ch : TBm, 'pianolow long:.6 choir:.4', [['fiddle', f?.mel ?? 'B', -12 * +(f?.mel !== 'bigsky'), .65]], { minor: true }),
    S(8, TBm, 'pickslow bells:.4 long:.6 men:.4', [['fiddle', 'B', 0, .65], ['harm', 'B', -12, .4]], { minor: true }),
    S(4, 'Dm|Am|Gm|Dm', 'toll:.7 pianolow:.8 heart:.4', [['whistle', 'taps', 0, .6]]),
    S(8, 'Dm|Dm|C|C|Dm|F|C|Dm', 'pianobr:.6 men:.4', [['theremin', 'desert', 0, .5]]),
  ] }),
};
const TRIM: Record<string, number> = { menu: 1, campaign: 1.06, winter: 1.32, battle: .93, siege: 1, trail: 1.2, victory: 1, defeat: 1.24 };
export const scoreFor = (m: Exclude<MusicMood, 'silence'>, f?: FactionId): Score => { const fl = f ? FL[f] ?? null : null, s = MOODS[m](fl); s.trim = TRIM[m] * (f && m === 'campaign' ? FTRIM[f] ?? 1 : 1); return s; };
const FTRIM: Record<string, number> = {};
export const FLAVORS = Object.keys(FL);

/* ───────── performer: turns sections into bars of events ───────── */
/** plucked and struck leads need a push to sit where the bowed and blown ones do */
const LEADV: Record<string, number> = { banjo: 1.9, glock: 1.8, bell: 1.3, eg: 1.7, surf: 1.6, dist2: 1.35, piano: 1.7, uke: 1.8, organ: 1.9, ebass: 1.2 };
const PMAJ = [2, 4, 6, 9, 11], PMIN = [2, 5, 7, 9, 0];
const RHY = [[0, .5, 1, 2, 2.5, 3], [0, 1, 1.5, 2, 3], [.5, 1, 1.5, 2.5, 3], [0, .5, 1, 1.5, 2, 3], [0, .75, 1.5, 2, 2.5, 3.5], [0, 1.5, 2, 3]];
export class Player {
  private sec: Section[]; private si = 0; private bar = 0; private pass = 0; private chords: Chord[][] = []; private lays: { f: Layer; v: number; at: number }[] = []; private motif: number[][] = []; private soloAt = 74; sections = 0;
  constructor(readonly score: Score, private r: () => number, startSection = 0) {
    this.sec = score.intro.length && !startSection ? score.intro : score.form(0, r); if (startSection) { this.pass = Math.floor(startSection / this.sec.length); this.sec = score.form(this.pass, r); this.si = startSection % this.sec.length; } this.sections = startSection; this.open();
  }
  private open() { const s = this.sec[this.si]; this.chords = s.ch.split('|').map(b => b.split(' ').map(chord)); this.lays = s.lay.split(' ').filter(Boolean).map(w => { const m = /^(\w+)(?::([\d.]+))?(?:@(\d+))?$/.exec(w)!; if (!L[m[1]]) throw new Error('audio: unknown layer ' + m[1]); return { f: L[m[1]], v: m[2] ? +m[2] : 1, at: m[3] ? +m[3] : 0 }; }); this.motif = [RHY[Math.floor(this.r() * RHY.length)], RHY[Math.floor(this.r() * RHY.length)]]; }
  /** events of the next bar (beats 0..4) */
  next(): Ev[] {
    const s = this.sec[this.si], n = this.bar, C = this.chords, out: Ev[] = [], b: Bar = { sb: n, n: s.n, last: n === s.n - 1, ch: C[n % C.length], next: C[(n + 1) % C.length][0], fast: this.score.bpm > 100, r: this.r, out };
    for (const l of this.lays) if (n >= l.at) l.f(b, l.v);
    for (const [inst, tune, oct = 0, vel = .9, harm] of s.mel ?? []) this.tune(b, s, inst, tune, oct, vel, !!harm);
    if (s.solo) this.solo(b, s.solo, !!s.minor);
    const sw = this.score.swing; for (const x of out) { if (sw && Math.abs(x.b % 1 - .5) < .01) x.b += sw; }
    if (++this.bar >= s.n) { this.bar = 0; this.sections++; if (++this.si >= this.sec.length) { if (this.sec === this.score.intro) this.sections = 0; else this.pass++; this.si = 0; this.sec = this.score.form(this.pass, this.r); } this.open(); }
    return out;
  }
  private tune(b: Bar, s: Section, inst: string, tune: string, oct: number, vel: number, harm: boolean) {
    const T = MEL[tune], t0 = b.sb * 4, fix = (m: number) => { if (s.minor && !['desert', 'C', 'taps', 'tech', 'chaz', 'house', 'burners', 'wyoming'].includes(tune)) { const p = m % 12; if (p === 6 || p === 11 || p === 1) m--; } return m + oct; };
    const strings = !['fiddle', 'harm', 'whistle', 'theremin', 'choir', 'brass', 'organ', 'lead', 'pulse', 'pulse2'].includes(inst);
    for (let i = 0; i < T.length; i++) {
      const x = T[i]; if (x.b < t0 || x.b >= t0 + 4) continue; let m = fix(x.m), beat = x.b - t0; const p = T[i - 1], leg = p && p.b + p.d === x.b && Math.abs(p.m - x.m) < 8; let from = leg && !harm ? fix(p.m) : undefined;
      if (harm) { const c = at(b, beat); let h = m - 3; while (!c.pcs.includes(((h % 12) + 12) % 12)) h--; m = h; }
      const acc = beat === 0 ? 1 : beat === 2 ? .94 : .86, v = vel * acc * (.95 + .1 * this.r()) * (LEADV[inst] ?? 1);
      /* small ornaments keep the tune from repeating note for note */
      if (!harm && inst === 'fiddle' && x.d >= 1 && this.r() < .16) { const g = m + (this.r() < .5 ? 2 : -2); b.out.push({ b: beat, i: inst, m: g, d: .1, v: v * .7 }); b.out.push({ b: beat + .1, i: inst, m, d: x.d - .13, v, from: g }); continue; }
      if (inst === 'banjo' && x.d >= 1) { b.out.push({ b: beat, i: inst, m, d: x.d, v }); for (let k = .5; k < x.d; k += .5) b.out.push({ b: beat + k, i: inst, m: fifth(at(b, beat + k)), d: .5, v: v * .4 }); continue; }
      if (inst === 'surf' && x.d >= 1) { for (let k = 0; k < x.d - .01; k += .25) b.out.push({ b: beat + k, i: inst, m: m - 12, d: .3, v: v * (k ? .62 : .95) }); continue; }
      if (inst === 'choir' || inst === 'organ') from = undefined;
      b.out.push({ b: beat, i: inst, m, d: strings ? x.d : x.d * (inst === 'brass' ? .92 : .97), v, from });
    }
  }
  private solo(b: Bar, inst: string, minor: boolean) {
    const P = minor ? PMIN : PMAJ, phrase = b.sb % 4, rh = phrase === 3 ? [0, .5, 1] : this.motif[phrase === 1 ? 0 : phrase === 2 ? 1 : 0]; let m = this.soloAt; const step = (k: number) => { const d = Math.sign(k); for (let i = 0; i < Math.abs(k); i++) do m += d; while (!P.includes(((m % 12) + 12) % 12)); };
    rh.forEach((x, k) => { const c = at(b, x); step(this.r() < .15 ? 0 : (this.r() < .5 + (74 - m) * .05 ? 1 : -1) * (this.r() < .75 ? 1 : 2)); let y = m; if (x % 2 === 0 || (phrase === 3 && k === rh.length - 1)) { let best = 99; for (const pc of c.pcs) { const q = near(pc, m); if (Math.abs(q - m) < Math.abs(best - m)) best = q; } y = m = best; } const nx = rh[k + 1] ?? (phrase === 3 ? 3 : 4); if (m > 84) m -= 5; if (m < 64) m += 5; b.out.push({ b: x, i: inst, m: y, d: (nx - x) * .95, v: .8 * (x % 1 ? .85 : 1) * (LEADV[inst] ?? 1) }); }); this.soloAt = m;
  }
}
