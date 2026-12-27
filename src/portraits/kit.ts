/** Flat-ink drawing kit: everything returns SVG strings. No gradients or filters; light and shade are separate inks, like a silkscreen. */
import { RNG } from '@/core/rng';
export { RNG };
let n = 0;
export const uid = () => 'k' + (++n).toString(36);
const hx = (c: string) => { const v = c.length === 4 ? c.replace(/[^#]/g, m => m + m) : c; return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16)); };
export const mix = (a: string, b: string, t: number) => { const A = hx(a), B = hx(b); return '#' + A.map((x, i) => Math.round(x + (B[i] - x) * t).toString(16).padStart(2, '0')).join(''); };
export const dark = (c: string, t = .3) => mix(c, '#1a1020', t);
export const lite = (c: string, t = .3) => mix(c, '#fff3d6', t);
export const r1 = (v: number) => Math.round(v * 10) / 10;

export const P = (fill: string, d: string, x = '') => `<path fill="${fill}" d="${d}"${x && ' ' + x}/>`;
export const L = (stroke: string, w: number, d: string, x = '') => `<path fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${d}"${x && ' ' + x}/>`;
/** butt-ended line */
export const B = (stroke: string, w: number, d: string, x = '') => `<path fill="none" stroke="${stroke}" stroke-width="${w}" d="${d}"${x && ' ' + x}/>`;
export const O = (fill: string, x: number, y: number, r: number, ry = r, e = '') => `<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(r)}" ry="${r1(ry)}" fill="${fill}"${e && ' ' + e}/>`;
export const Q = (fill: string, x: number, y: number, w: number, h: number, rx = 0) => `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}"${rx ? ` rx="${rx}"` : ''} fill="${fill}"/>`;
export const G = (tr: string, ...k: string[]) => `<g transform="${tr}">${k.join('')}</g>`;
export const at = (x: number, y: number, s: number, ...k: string[]) => G(`translate(${r1(x)} ${r1(y)}) scale(${s})`, ...k);
export const flip = (x: number, y: number, s: number, ...k: string[]) => G(`translate(${r1(x)} ${r1(y)}) scale(${-s} ${s})`, ...k);
export const poly = (pts: number[][]) => 'M' + pts.map(p => r1(p[0]) + ' ' + r1(p[1])).join('L') + 'z';
/** silhouette d in ink, with `inner` clipped inside it */
export const cut = (fill: string, d: string, ...inner: string[]) => { const i = uid(); return `<clipPath id="${i}"><path d="${d}"/></clipPath><path fill="${fill}" d="${d}"/><g clip-path="url(#${i})">${inner.join('')}</g>`; };
export const T = (s: string, x: number, y: number, size: number, fill: string, o: { w?: number; ls?: number; a?: string; x?: string } = {}) =>
  `<text x="${x}" y="${y}" font-family="'National Park',Overpass,sans-serif" font-weight="${o.w ?? 800}" font-size="${size}" letter-spacing="${o.ls ?? 0}" text-anchor="${o.a ?? 'middle'}" fill="${fill}"${o.x ? ' ' + o.x : ''}>${s}</text>`;

/** stepped flat sky from a (top) to b (horizon) */
export function sky(cols: string[], w: number, y0: number, y1: number, steps = 7): string {
  let s = ''; const h = (y1 - y0) / steps;
  for (let i = 0; i < steps; i++) { const t = i / (steps - 1) * (cols.length - 1), k = Math.min(cols.length - 2, Math.floor(t)); s += Q(mix(cols[k], cols[k + 1], t - k), 0, y0 + i * h - .5, w, h + 1); }
  return s;
}
/** concentric glow, outermost first */
export function rings(x: number, y: number, r0: number, step: number, cols: string[]): string { return cols.map((c, i) => O(c, x, y, r0 + step * (cols.length - 1 - i))).join(''); }
export function rays(x: number, y: number, r: number, k: number, fill: string, op = 1, a0 = 0): string {
  let d = ''; for (let i = 0; i < k; i++) { const a = a0 + i / k * Math.PI * 2, b = a + Math.PI / k; d += `M${x} ${y}L${r1(x + Math.cos(a) * r)} ${r1(y + Math.sin(a) * r)}L${r1(x + Math.cos(b) * r)} ${r1(y + Math.sin(b) * r)}z`; }
  return P(fill, d, `opacity="${op}"`);
}
/** jagged silhouette filling down to base */
export function ridge(fill: string, seed: number, w: number, y: number, amp: number, base: number, k = 14): string {
  const r = new RNG(seed), pts: number[][] = [[-5, base]]; let up = r.chance(.5);
  for (let i = 0; i <= k; i++) { const x = -5 + i / k * (w + 10); pts.push([x + r.range(-.25, .25) * w / k, y + (up ? -1 : 1) * amp * r.range(.25, 1)]); up = !up || r.chance(.15); }
  pts.push([w + 5, base]); return P(fill, poly(pts));
}
export function hills(fill: string, w: number, base: number, pts: [number, number][]): string {
  let d = `M-5 ${base}L-5 ${pts[0][1]}`; let [px, py] = [-5, pts[0][1]];
  for (const [x, y] of pts) { const m = (px + x) / 2; d += `C${r1(m)} ${r1(py)} ${r1(m)} ${r1(y)} ${r1(x)} ${r1(y)}`; [px, py] = [x, y]; }
  return P(fill, d + `L${w + 5} ${py}L${w + 5} ${base}z`);
}
/** the WPA mountain: lit face, shadow face split by a zigzag spine, gullies, two-tone snow. sun: -1 left, 1 right */
export function peak(cx: number, top: number, w: number, base: number, c: { lit: string; shade: string; snow?: string; snowShade?: string }, seed: number, o: { snow?: number; sun?: number; lean?: number } = {}): string {
  const r = new RNG(seed), h = base - top, sun = o.sun ?? -1, k = 7, lx: number[][] = [], rx: number[][] = [], sp: number[][] = [[cx, top]];
  for (let i = 1; i <= k; i++) {
    const t = i / k, j = i === k ? 0 : 1, e = .5 * Math.pow(t, .92);
    lx.push([cx - w * e + j * r.range(-.028, .028) * w, top + h * t + j * r.range(-.03, .03) * h]);
    rx.push([cx + w * e + j * r.range(-.028, .028) * w, top + h * t + j * r.range(-.03, .03) * h]);
    sp.push([cx + (o.lean ?? .06) * w * t * -sun + (i % 2 ? -1 : 1) * w * .035 * (1 + t) * r.range(.5, 1.1), top + h * t]);
  }
  const body = poly([[cx, top], ...rx, ...[...lx].reverse()]), side = sun < 0 ? rx : lx, lit = sun < 0 ? lx : rx;
  let g = P(c.shade, poly([...sp, ...[...side].reverse()]));
  // gullies: shadow slivers down the lit face, light slivers down the dark one
  for (let i = 1; i < k; i++) {
    const a = sp[i], b = lit[Math.min(k - 1, i + 1)], m = r.range(.3, .62), x = a[0] + (b[0] - a[0]) * m, y = a[1] + h * r.range(.02, .07);
    g += P(c.shade, poly([[x, y], [x + sun * w * .015 + (b[0] - a[0]) * .13, y + h * r.range(.16, .3)], [x + (b[0] - a[0]) * .36, y + h * r.range(.24, .36)]]));
    const d = side[Math.min(k - 1, i)], x2 = a[0] + (d[0] - a[0]) * r.range(.35, .7);
    g += P(mix(c.shade, c.lit, .28), poly([[x2, a[1]], [x2 + (d[0] - a[0]) * .1, a[1] + h * .22], [x2 + (d[0] - a[0]) * .3, a[1] + h * .3]]));
  }
  if (c.snow) {
    const f = o.snow ?? .42, zig = (dir: number, amp: number) => { const z: number[][] = []; const m = 6; for (let i = 0; i <= m; i++) z.push([cx + dir * w * .5 * f * 1.25 * (1 - i / m), top + h * f * (.62 + .38 * (i / m)) + (i % 2 ? 1 : -1) * h * amp * r.range(.5, 1)]); return z; };
    const L1 = zig(sun < 0 ? -1 : 1, .06), D1 = zig(sun < 0 ? 1 : -1, .055);
    g += P(c.snow, poly([[cx, top - 2], [cx + sun * w * f * .75, top + h * f * .5], ...L1, ...sp.filter(p => p[1] < top + h * f).reverse()]));
    g += P(c.snowShade ?? mix(c.snow, c.shade, .4), poly([[cx, top - 2], [cx - sun * w * f * .75, top + h * f * .5], ...D1, ...sp.filter(p => p[1] < top + h * f).reverse()]));
  }
  return cut(c.lit, body, g);
}
/** tiered conifer; with lit, one side catches the sun */
export function fir(x: number, base: number, h: number, w: number, fill: string, lit?: string, sun = -1): string {
  const k = Math.max(4, Math.round(h / 22)), R: number[][] = [], Lf: number[][] = [];
  for (let i = 0; i < k; i++) { const y0 = base - h + h * .93 * (i + 1) / k, ww = w / 2 * (.16 + .84 * (i + 1) / k); R.push([x + ww, y0 + h * .02], [x + ww * .42, y0 - h * .012]); Lf.push([x - ww, y0 + h * .02], [x - ww * .42, y0 - h * .012]); }
  const all = poly([[x, base - h], ...R, [x + w * .06, base], [x - w * .06, base], ...Lf.reverse()]);
  if (!lit) return P(fill, all);
  return P(fill, all) + P(lit, sun < 0 ? poly([[x, base - h], [x + w * .02, base - h * .5], [x - w * .04, base - h * .1], ...Lf.filter((_, i) => i < Lf.length)]) : poly([[x, base - h], ...R, [x + w * .04, base - h * .1], [x - w * .02, base - h * .5]]));
}
export function firs(seed: number, x0: number, x1: number, base: number, h: number, k: number, fill: string, lit?: string): string {
  const r = new RNG(seed); let s = ''; for (let i = 0; i < k; i++) { const hh = h * r.range(.6, 1.1); s += fir(x0 + (x1 - x0) * (i + r.range(-.3, .3)) / Math.max(1, k - 1), base + r.range(-3, 5), hh, hh * r.range(.36, .46), fill, lit); } return s;
}
/** streamlined poster cloud: stacked lozenges with a flat keel */
export function cloud(x: number, y: number, w: number, fill: string, under?: string): string {
  const h = w * .085; let s = '';
  const bars: [number, number, number][] = [[-.5, 0, 1], [-.36, -1, .66], [-.16, -2, .42], [-.42, 1, .55], [.02, 1, .36]];
  for (const [a, b, c] of bars) s += Q(b > 0 && under ? under : fill, x + a * w, y + b * h * .94, c * w, h, r1(h / 2) as number);
  return s;
}
/** little rain of ink specks and dropouts so big flats feel printed */
export function specks(seed: number, w: number, h: number, k: number, fill: string, op: number): string {
  const r = new RNG(seed); let d = ''; for (let i = 0; i < k; i++) { const s = r1(r.range(.5, 1.7)); d += `M${r.int(0, w)} ${r.int(0, h)}h${s}v${s}h-${s}z`; } return P(fill, d, `opacity="${op}"`);
}
