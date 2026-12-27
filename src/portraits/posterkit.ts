import { B, G, L, O, P, Q, T, at, cut, dark, lite, mix, poly, r1, specks } from './kit';
export const CREAM = '#f4e9cd', INK = '#21160e';
/** cream border, title block, lettering */
export function frame(art: string, o: { title: string; size: number; pre?: string; tag: string; bg: string; fg?: string; accent: string; seed: number; tagSize?: number; ls?: number; dy?: number }): string {
  const fg = o.fg ?? CREAM, y = 640;
  return `<svg class="pt-poster" viewBox="0 0 600 800" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${o.title}: ${o.tag}">`
    + (o.dy ? G(`translate(0 ${o.dy})`, art) : art) + Q(o.bg, 0, y, 600, 162) + Q(o.accent, 0, y, 600, 7)
    + specks(o.seed, 600, 650, 260, CREAM, .16) + specks(o.seed + 9, 600, 800, 200, INK, .16)
    + (o.pre ? T(o.pre, 300, y + 32, 14.5, o.accent, { w: 700, ls: 3.500 }) : '')
    + T(o.title, 303, y + 101, o.size, dark(o.bg, .55), { ls: o.ls ?? 1 }) + T(o.title, 300, y + 98, o.size, fg, { ls: o.ls ?? 1 })
    + T(o.tag, 300, y + 126, o.tagSize ?? 19, o.accent, { w: 700, ls: .8 })
    + `<path fill="${CREAM}" fill-rule="evenodd" d="M0 0h600v800H0zM20 20v760h560V20z"/><path fill="none" stroke="${o.bg}" stroke-width="2.500" d="M13 13h574v774H13z"/></svg>`;
}
/** side-on bicycle with rider, wheels on y=0, facing +x. h lifts the whole rider for tall bikes */
export function cyclist(o: { shirt: string; pants: string; skin: string; hat: string; bike: string; hair?: string; h?: number; tie?: string; pack?: string; shoe?: string; phase?: number }): string {
  const u = -(o.h ?? 0), k = (o.phase ?? 0) ? 1 : 0;
  const wheel = (x: number) => `<circle cx="${x}" cy="-25" r="24" fill="none" stroke="${o.bike}" stroke-width="4"/>` + B(o.bike, 1, `M${x - 23} -25h46M${x} -48v46M${x - 16} -41l32 32M${x - 16} -9l32-32`, 'opacity=".7"');
  const foot = k ? [36, -2] : [44, -10], knee = k ? [52, -36 + u] : [58, -46 + u * .8];
  return wheel(0) + wheel(78)
    + (u ? L(o.bike, 4, `M0 -25L30 -25L22 ${-60 + u}M30 -25L66 ${-58 + u}M66 ${-60 + u}L78 -25M22 ${-50 + u}L66 ${-52 + u}M10 -40L70 -46`) : L(o.bike, 4, 'M0 -25L30 -25L22 -60M30 -25L64 -58M20 -52L64 -56L78 -25'))
    + L(o.bike, 4, `M62 ${-66 + u}L72 ${-72 + u}`) + L(o.bike, 5, `M14 ${-62 + u}h16`)
    + L(dark(o.pants, .35), 12, `M24 ${-68 + u}L${knee[0] - 12} ${knee[1] + 12}L24 ${-14 + u * .8}`)
    + L(o.shoe ?? '#1a1412', 7, `M22 ${-10 + u * .8}h10`)
    + (o.pack ? P(o.pack, `M8 ${-116 + u}q-10 4 -8 22l4 18h16l8 -40z`) : '')
    + P(o.shirt, `M14 ${-66 + u}L22 ${-104 + u}Q30 ${-118 + u} 46 ${-112 + u}L52 ${-102 + u}L34 ${-62 + u}z`)
    + P(dark(o.shirt, .22), `M14 ${-66 + u}L22 ${-104 + u}Q24 ${-110 + u} 30 ${-112 + u}L24 ${-64 + u}z`)
    + L(o.pants, 13, `M24 ${-66 + u}L${knee[0]} ${knee[1]}L${foot[0]} ${foot[1] - 8 + u * .8}`) + L(o.shoe ?? '#1a1412', 7, `M${foot[0]} ${foot[1] - 2 + u * .8}h11`)
    + (o.tie ? P(o.tie, `M48 ${-110 + u}L30 ${-101 + u}L2 ${-110 + u}L4 ${-102 + u}L30 ${-93 + u}L50 ${-104 + u}z`) : '')
    + (o.hair ? P(o.hair, `M44 ${-142 + u}q-22 0 -28 18q-6 16 -20 16q18 10 34 -4q16 -8 20 -10z`) : '')
    + O(o.skin, 52, -128 + u, 12, 13) + P(o.skin, `M44 ${-120 + u}l-2 12h12l2 -8z`)
    + P(o.hat, `M36 ${-128 + u}q0 -20 18 -20q16 0 18 16l-6 3z`)
    + L(o.shirt, 10, `M42 ${-104 + u}L50 ${-88 + u}`) + L(o.skin, 7, `M50 ${-88 + u}L68 ${-74 + u}`);
}
export function windows(seed: number, x: number, y: number, w: number, h: number, fill: string, cw = 6, ch = 9, p = .5): string {
  let d = ''; let s = seed * 9301 + 49297; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let yy = y + 6; yy < y + h - ch; yy += ch + 6) for (let xx = x + 5; xx < x + w - cw; xx += cw + 5) if (rnd() < p) d += `M${r1(xx)} ${r1(yy)}h${cw}v${ch}h-${cw}z`;
  return P(fill, d);
}
export { B, G, L, O, P, Q, T, at, cut, dark, lite, mix, poly };
