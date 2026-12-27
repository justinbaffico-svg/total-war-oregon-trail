import { createAudio } from '@/audio';
import { SFX } from '@/audio/samples';
import { FLAVORS } from '@/audio/score';
import { renderPart, renderAmbience, renderHandoffs, renderOffline, renderSfx, renderStress } from '@/audio/offline';
import type { FactionId, MusicMood, Sfx } from '@/core/types';

const audio = createAudio(), ui = document.getElementById('ui')!, log = document.getElementById('log')!; let fac: FactionId | undefined;
const MOODS: MusicMood[] = ['menu', 'campaign', 'winter', 'battle', 'siege', 'trail', 'victory', 'defeat', 'silence'];
const group = (t: string) => { const h = document.createElement('h2'); h.textContent = t; const d = document.createElement('div'); ui.append(h, d); return d; };
const btn = (p: HTMLElement, t: string, f: (b: HTMLButtonElement) => void) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { audio.unlock(); f(b); }; p.append(b); return b; };
const solo = (p: HTMLElement, b: HTMLElement) => { p.querySelectorAll('.on').forEach(x => x.classList.remove('on')); b.classList.add('on'); };
const gf = group('Faction flavour'), gm = group('Music'), ga = group('Ambience'), gs = group('Effects'), gv = group('Volumes');
for (const f of [undefined, ...FLAVORS]) btn(gf, f ?? 'none', b => { fac = f as FactionId; solo(gf, b); });
for (const m of MOODS) btn(gm, m, b => { audio.music(m, fac); solo(gm, b); });
for (const k of ['none', 'wind', 'birds', 'battle', 'rain'] as const) for (const l of k === 'none' ? [0] : [.3, 1]) btn(ga, k === 'none' ? k : `${k} ${l}`, b => { audio.ambience(k, l); solo(ga, b); });
for (const s of Object.keys(SFX) as Sfx[]) btn(gs, s, () => audio.sfx(s));
btn(gs, 'battle storm', () => { const L = ['sword', 'hit', 'block', 'gun', 'shoot', 'splat', 'explosion', 'crowdPanic', 'goose'] as Sfx[]; for (let i = 0; i < 120; i++) setTimeout(() => audio.sfx(L[i % L.length], { pan: Math.random() * 2 - 1, vol: .3 + Math.random() * .7 }), i * 40); });
const v = [.7, .5, .8]; ['master', 'music', 'sfx'].forEach((n, i) => { const l = document.createElement('label'), r = document.createElement('input'); r.type = 'range'; r.min = '0'; r.max = '1'; r.step = '.01'; r.value = String(v[i]); r.oninput = () => { v[i] = +r.value; audio.setVolumes(v[0], v[1], v[2]); }; l.append(n + ' ', r); gv.append(l); });

/* ── measurement ── */
function fft(re: Float64Array, im: Float64Array) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]];[im[i], im[j]] = [im[j], im[i]]; } } for (let l = 2; l <= n; l <<= 1) { const a = -2 * Math.PI / l; for (let i = 0; i < n; i += l) for (let k = 0; k < l / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), p = i + k, q = p + l / 2, x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c; re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y; } } }
const dB = (x: number) => +(10 * Math.log10(Math.max(1e-12, x))).toFixed(1);
export function analyse(b: AudioBuffer) {
  const L = b.getChannelData(0), R = b.getChannelData(1), n = L.length, sr = b.sampleRate; let first = -1, peak = 0, e = 0, nan = 0, gap = 0, maxGap = 0, hot = 0, end = 0;
  for (let i = 0; i < n; i++) { const a = L[i], c = R[i]; if (a !== a || c !== c) { nan++; continue; } const m = Math.max(Math.abs(a), Math.abs(c)); if (m > peak) peak = m; if (m > .9) hot++; e += (a * a + c * c) / 2; if (m < .0008) { gap++; if (gap > maxGap) maxGap = gap; } else { if (first < 0) first = i; gap = 0; end = i; } }
  let aw = 0, al = 0; const edges = [0, 120, 300, 1000, 3000, 7000, 22050], band = new Float64Array(6), N = 8192; for (let o = 0; o + N <= n; o += N * (n > 3e5 ? 4 : 1)) { const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = (L[o + i] + R[o + i]) / 2 * (.5 - .5 * Math.cos(2 * Math.PI * i / N)); fft(re, im); for (let k = 1; k < N / 2; k++) { const f = k * sr / N; let j = 0; while (f >= edges[j + 1]) j++; const P = re[k] ** 2 + im[k] ** 2, q = f * f, A = 1.2589 * 148693636 * q * q / ((q + 424.36) * Math.sqrt((q + 11599.29) * (q + 544496.41)) * (q + 148693636)); band[j] += P; aw += P * A * A; al += P; } }
  const T = band.reduce((a, c) => a + c, 0) || 1, seg: number[] = []; for (let o = 0; o + sr * 10 <= n; o += sr * 10) { let s = 0; for (let i = o; i < o + sr * 10; i++) s += L[i] ** 2; seg.push(dB(s / sr / 10)); }
  return { aw: dB(e / Math.max(1, end - first) * aw / (al || 1)), peak: dB(peak * peak), rms: dB(e / n), /** rms over the audible part only */ act: dB(e / Math.max(1, end - first)), len: +((end - first) / sr).toFixed(2), hot, nan, gap: +(maxGap / sr).toFixed(2), bands: [...band].map(x => Math.round(100 * x / T)), seg };
}
function wav(b: AudioBuffer): string { const n = b.length, o = new DataView(new ArrayBuffer(44 + n * 4)), w = (p: number, s: string) => { for (let i = 0; i < s.length; i++) o.setUint8(p + i, s.charCodeAt(i)); }; w(0, 'RIFF'); o.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); o.setUint32(16, 16, true); o.setUint16(20, 1, true); o.setUint16(22, 2, true); o.setUint32(24, b.sampleRate, true); o.setUint32(28, b.sampleRate * 4, true); o.setUint16(32, 4, true); o.setUint16(34, 16, true); w(36, 'data'); o.setUint32(40, n * 4, true); const L = b.getChannelData(0), R = b.getChannelData(1); for (let i = 0; i < n; i++) { o.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); o.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); } const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }
const jobs = { part: (...a: Parameters<typeof renderPart>) => renderPart(...a), mood: (m: MusicMood, f: FactionId | undefined, s: number, sec = 0) => renderOffline(m, f, s, sec), sfx: (s: Sfx, i = 0) => renderSfx(s, i), amb: (k: 'wind', l: number, s: number) => renderAmbience(k, l, s), stress: (s: number) => renderStress(s), handoffs: () => renderHandoffs() };
Object.assign(window, { audio, SFX, bench: async (kind: keyof typeof jobs, args: unknown[], dump = false) => { const t = performance.now(), b = await (jobs[kind] as (...a: unknown[]) => Promise<AudioBuffer>)(...args); const r = { ...analyse(b), ms: Math.round(performance.now() - t), wav: dump ? wav(b) : undefined }; return r; } });
btn(gv, 'measure moods', async () => { for (const m of MOODS.slice(0, 8)) log.textContent += `${m} ${JSON.stringify(analyse(await renderOffline(m, fac, 40)))}\n`; });
