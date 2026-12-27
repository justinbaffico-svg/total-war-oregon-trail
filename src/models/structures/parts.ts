import type { ArchStyle } from '@/core/types';
import { type C, DIM, FIRE, Kit, mix, NEON, rgb, shade, TAU, textUnits, type V3, WIN } from './kit';
/** Reusable building parts. Wall parts assume a Kit.side() frame: x along wall, +z outward, y up from wall base. */
export const GLASS = '#33475a', DARK = '#1d1b20', WOOD = '#8f6a43', PLY = '#c9a06a', RUST = '#8a4a2a', STEEL = '#8d979c', CONC = '#a8a39a', WHITE = '#f1ede2', RUBBER = '#26242a', BLUETARP = '#2c6fbd', CAUTION = '#e8740c';
export interface Pal { wall: C[]; roof: C[]; trim: C; accent: C[]; door: C[]; ground: C; ground2: C; path: C; leaf: C }
export const PAL: Record<ArchStyle, Pal> = {
  beehive: { wall: ['#b8583a', '#c9693f', '#dcb583', '#e3c698', '#a94c34'], roof: ['#7d4030', '#94523a', '#6a4a3e'], trim: '#f7ecd2', accent: ['#e8a317', '#f4c04a', '#2b5fb8'], door: ['#2b5fb8', '#f7ecd2', '#7a3b22'], ground: '#c8b684', ground2: '#7fae4a', path: '#d8cba6', leaf: '#5f9a3c' },
  autonomous: { wall: ['#5b6170', '#8a4038', '#47696d', '#6d5478', '#7b7468'], roof: ['#3b3a42', '#4a4750', '#54504e'], trim: '#cfc6b4', accent: ['#d7263d', '#ffcf33', '#35a7a0', '#e86fa8', '#6c4bd1', '#f08a24'], door: ['#d7263d', '#ffcf33', '#35a7a0'], ground: '#5a5860', ground2: '#5d8a44', path: '#434149', leaf: '#4d8c42' },
  suburb: { wall: ['#e8d7b4', '#cbd8d6', '#dcc3a0', '#b7c6d4', '#efe6d3'], roof: ['#75594a', '#5f5a5c', '#87664c'], trim: '#fffaf0', accent: ['#4c9f38', '#ff8a1f', '#c8372d'], door: ['#c8372d', '#2f5d8c', '#3e6b34'], ground: '#74b546', ground2: '#8fcb58', path: '#b9b4a8', leaf: '#4f9a38' },
  timber: { wall: ['#96623a', '#3f625a', '#2f5163', '#b3703e', '#6d4a34'], roof: ['#38463f', '#4b4038', '#2f3d49'], trim: '#e8d6b0', accent: ['#1fb5d6', '#ff5fa2', '#f2b63c', '#5d8a3c'], door: ['#ff5fa2', '#1fb5d6', '#f2b63c'], ground: '#6f8a4a', ground2: '#5a8a40', path: '#8d8676', leaf: '#3f7d3a' },
  glass: { wall: ['#eef1f6', '#dfe5ee', '#f7f7fa'], roof: ['#c9d2de', '#e6eaf1'], trim: '#ffffff', accent: ['#7c5cff', '#c6ff4a', '#38c9d8'], door: ['#7c5cff', '#c6ff4a'], ground: '#c3c6cc', ground2: '#8bbf5a', path: '#dfe1e6', leaf: '#6fae4c' },
  ranch: { wall: ['#96653d', '#845533', '#a5734a'], roof: ['#6b4634', '#53646a', '#7b3a2a'], trim: '#e6d5ac', accent: ['#ff6a13', '#cfe6f5', '#c23a22'], door: ['#5c2f1c', '#c23a22'], ground: '#a99a5c', ground2: '#8f9a4c', path: '#c2a878', leaf: '#5c7a3a' },
  alpine: { wall: ['#f0e8d8', '#e7d6ba', '#8a5a36'], roof: ['#f4f8fd', '#e6eef8'], trim: '#6b3f25', accent: ['#f26b21', '#1f3f77', '#58b04a', '#d33a2c'], door: ['#d33a2c', '#1f3f77', '#58b04a'], ground: '#dde7f0', ground2: '#eef4fa', path: '#b9a78e', leaf: '#2f5e42' },
  casino: { wall: ['#ecd2a4', '#d2546e', '#4b3a78', '#e8b27c', '#2f8f94'], roof: ['#b06a4a', '#6b4a7a', '#d8a860'], trim: '#ffe9b8', accent: ['#ff3ea5', '#ffcf33', '#28e0e8', '#8a4bff', '#ff6a2a'], door: ['#ffcf33', '#ff3ea5'], ground: '#a08a78', ground2: '#5fa04a', path: '#57505c', leaf: '#4f9a4a' },
  farm: { wall: ['#a83a28', '#f0e6d0', '#96301f', '#c8b48a'], roof: ['#6f7a80', '#8a4a34', '#59524c'], trim: '#fbf4e2', accent: ['#c9a26b', '#f2c84b', '#4f7f3a'], door: ['#fbf4e2', '#5b3a1e'], ground: '#b89a5a', ground2: '#8fae45', path: '#a5834f', leaf: '#5f8f3a' },
  backwoods: { wall: ['#6b4c31', '#7d6a50', '#59636a', '#84603c'], roof: ['#4a4f42', '#7a4a34', '#5d6a4a'], trim: '#b9a47a', accent: ['#5b9e95', '#d9b64a', '#c2542c'], door: ['#3f5e3a', '#7a2f22'], ground: '#6b6a42', ground2: '#5f7a3a', path: '#8a714e', leaf: '#3f6a34' },
  playa: { wall: ['#f3e8d2', '#e4d2ae', '#d8c39a'], roof: ['#f3e8d2', '#d23f8c', '#f28a2c', '#2fb0a8', '#7a45c0'], trim: '#8f6a43', accent: ['#d23f8c', '#f28a2c', '#2fb0a8', '#7a45c0', '#ffd23f'], door: ['#d23f8c', '#2fb0a8'], ground: '#e2d4b4', ground2: '#eadfc6', path: '#d3c19c', leaf: '#a8a060' },
  ruin: { wall: ['#a39b8d', '#8f8a80', '#b59f84', '#7f8a8a'], roof: ['#6b6660', '#7c5a48', '#575a5c'], trim: '#c9c1b0', accent: ['#b5532e', '#4f8a8a', '#c9a23a'], door: ['#6b3f2e', '#4f6a6a'], ground: '#8a8274', ground2: '#7c8450', path: '#5f5c5a', leaf: '#6f7d44' },
};
const PI = Math.PI;
/* ───────── wall surfaces ───────── */
/** Four-sided wall body with foundation, siding rows and baked eave shadow. */
export function body(k: Kit, w: number, d: number, h: number, c: C, o: { rows?: number; plinth?: C | false; corner?: C; y?: number; eave?: number; taper?: number } = {}) {
  const y0 = o.y ?? 0, pl = o.plinth === false ? 0 : Math.min(.45, h * .15), rows = o.rows ?? Math.max(2, Math.min(10, Math.round(h / .75))), t = o.taper ?? 1;
  if (pl) k.box(0, y0 - .5, 0, w + .16, pl + .5, d + .16, o.plinth || CONC);
  for (let i = 0; i < 4; i++) k.side(i, w, d, lw => {
    for (let r = 0; r < rows; r++) { const a = pl + (h - pl) * r / rows, b = pl + (h - pl) * (r + 1) / rows, s0 = 1 + (t - 1) * a / h, s1 = 1 + (t - 1) * b / h, x0 = lw / 2 * s0, x1 = lw / 2 * s1, off = (s: number) => (s - 1) * (i % 2 ? w : d) / 2, top = r === rows - 1 ? (o.eave ?? .68) : 1; k.face([[-x0, a, off(s0)], [x0, a, off(s0)], [x1, b, off(s1)], [-x1, b, off(s1)]], c, [c, c, shade(c, top), shade(c, top)]); }
    if (o.corner) k.box(lw / 2 - .02, pl, -.02, .22, h - pl, .22, o.corner, { noTop: true });
  }, y0);
}
export function win(k: Kit, x: number, y: number, w: number, h: number, o: { frame?: C; lit?: number; kind?: 'plain' | 'board' | 'shutter' | 'broken' | 'arch' | 'bare'; acc?: C } = {}) {
  const fr = o.frame ?? WHITE, f = Math.min(.12, w * .12), lit = o.lit ?? .62, g = k.r.chance(lit) ? (k.r.chance(.3) ? DIM : WIN) : 0, gl = shade(GLASS, .8 + k.r.next() * .6);
  if (o.kind === 'board') { k.box(x, y, .02, w + .1, h + .1, .05, DARK); for (let i = 0; i < 3; i++) k.box(x + k.r.range(-.06, .06), y + h * (i + .12) / 3, .07, w + .3, h * .24, .05, shade(PLY, .75 + k.r.next() * .4), { rz: k.r.range(-.12, .12) }); return; }
  if (o.kind !== 'bare') k.box(x, y - f, .02, w + f * 2, h + f * 2, .1, fr);
  const z = o.kind === 'bare' ? .03 : .085;
  k.face([[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z]], gl, [gl, gl, mix(gl, '#a9cfe0', .55), mix(gl, '#a9cfe0', .35)], undefined, g);
  if (o.kind === 'broken') { k.face([[x - w * .3, y + h * .2, z + .01], [x + w * .1, y + h * .1, z + .01], [x + w * .25, y + h * .7, z + .01], [x - w * .1, y + h * .8, z + .01]], DARK); return; }
  if (o.kind === 'bare') return;
  if (w > .7) k.box(x, y, z, .06, h, .03, fr, { noTop: true }); if (h > 1.1) k.box(x, y + h * .52, z, w, .06, .03, fr);
  k.box(x, y - f - .07, .08, w + .34, .09, .24, shade(fr, .92));
  if (o.kind === 'shutter' && o.acc) for (const s of [-1, 1]) k.box(x + s * (w / 2 + f + w * .2), y - .02, .05, w * .34, h + .04, .07, o.acc);
}
export function door(k: Kit, x: number, w: number, h: number, c: C, o: { frame?: C; step?: boolean; light?: boolean } = {}) {
  k.box(x, 0, .02, w + .28, h + .16, .12, o.frame ?? WHITE); k.box(x, .02, .08, w, h, .1, c); k.box(x, h * .56, .14, w * .6, h * .28, .05, GLASS, { g: WIN }); k.box(x + w * .36, h * .44, .14, .09, .09, .1, '#e8c25a');
  if (o.step !== false) k.box(x, -.3, .55, w + .7, .42, 1, CONC); if (o.light) lamp(k, x + w * .85, h * .85, .12);
}
export const lamp = (k: Kit, x: number, y: number, z: number, s = .2) => { k.box(x, y, z, s, s * 1.2, s, '#ffe2a0', { g: .8 }); k.box(x, y + s * 1.2, z, s * 1.4, s * .4, s * 1.4, DARK); };
/** round plate standing proud of a wall */
export const disc = (k: Kit, x: number, y: number, z: number, r: number, th: number, c: C, n = 10, cap?: C) => { k.at(x, y, z, 0, () => k.cyl(0, 0, 0, r, r, th, c, n, { cap }), 1, PI / 2); };
/** evenly placed windows for one storey of the current wall frame; fn picks the kind */
export function winRow(k: Kit, lw: number, y: number, ww: number, wh: number, gap: number, fn: (x: number, i: number) => void) { const n = Math.max(1, Math.floor((lw - gap * .6) / (ww + gap))), st = lw / n; for (let i = 0; i < n; i++) fn(-lw / 2 + st * (i + .5), i); }
export function garage(k: Kit, x: number, w: number, h: number, c: C, o: { open?: boolean } = {}) {
  k.box(x, 0, .02, w + .4, h + .24, .12, WHITE); if (o.open) { k.face([[x - w / 2, 0, .15], [x + w / 2, 0, .15], [x + w / 2, h, .15], [x - w / 2, h, .15]], DARK, undefined, undefined, DIM); k.box(x, h * .82, .16, w, h * .18, .3, c); return; }
  for (let i = 0; i < 4; i++) { k.box(x, h * i / 4 + .02, .1, w, h / 4 - .06, .1, c); if (i === 3) for (let j = 0; j < 4; j++) k.box(x + w * (j - 1.5) / 4.4, h * .8, .17, w * .17, h * .12, .05, GLASS, { g: DIM }); }
}
export function awning(k: Kit, x: number, y: number, w: number, dp: number, c: C, c2: C = WHITE, drop = .7) {
  const n = Math.max(3, Math.round(w / .8)); for (let i = 0; i < n; i++) { const a = x - w / 2 + w * i / n, b = a + w / n, cc = i % 2 ? c2 : c; k.sheet([[a, y - drop, dp], [b, y - drop, dp], [b, y, .05], [a, y, .05]], cc, shade(cc, .6)); k.sheet([[a, y - drop - .28, dp], [b, y - drop - .28, dp], [b, y - drop, dp], [a, y - drop, dp]], shade(cc, .9), undefined, [.03, .03, 0, 0]); }
  for (const s of [-1, 1]) k.tube([x + s * w * .48, y - drop - .1, .05], [x + s * w * .48, y - drop, dp], .03, DARK, 3);
}
export function signBoard(k: Kit, txt: string, x: number, y: number, h: number, bg: C, fg: C, o: { neon?: boolean; frame?: C; w?: number } = {}) {
  if (k.maxText) h = Math.min(h, k.maxText * 7 / (textUnits(txt) + 2.5)); const w = o.w ?? (textUnits(txt) + 2.5) * h / 7; k.box(x, y, .04, w + .16, h + .16, .16, o.frame ?? shade(bg, .55)); k.box(x, y + .08, .14, w, h, .1, bg); k.text(txt, x, y + .08 + h / 7, .255, h * 5 / 7, fg, { g: o.neon ? NEON : 0 }); return w;
}
/** random painted shapes: mural / tags */
export function mural(k: Kit, w: number, h: number, cs: readonly C[], n = 9, z = .035) {
  for (let i = 0; i < n; i++) { const x = k.r.range(-w * .42, w * .42), y = k.r.range(h * .12, h * .8), s = Math.min(w, h) * k.r.range(.1, .3), m = k.r.int(3, 7), a0 = k.r.next() * 6, zz = z + i * .006; const p: V3[] = []; for (let j = 0; j < m; j++) { const a = a0 + j / m * TAU, q = s * k.r.range(.6, 1.1); p.push([Math.max(-w / 2, Math.min(w / 2, x + Math.cos(a) * q)), Math.max(.05, Math.min(h, y + Math.sin(a) * q)), zz]); } k.face(p, k.pick(cs)); }
}
export function plywood(k: Kit, w: number, h: number, n = 3) { for (let i = 0; i < n; i++) k.box(k.r.range(-w * .4, w * .4), k.r.range(.2, h * .7), .02, k.r.range(.8, 1.4), k.r.range(.8, 1.5), .07, shade(PLY, .7 + k.r.next() * .45), { rz: k.r.range(-.18, .18) }); }
/* ───────── roofs ───────── */
/** ridge runs along x (axis 0) or z (axis 1). y = eave height */
export function gable(k: Kit, y: number, w: number, d: number, rh: number, c: C, o: { over?: number; axis?: 0 | 1; wall?: C; th?: number; rows?: number; trim?: C; ridge?: C; end?: number } = {}) {
  if (o.axis) { k.at(0, 0, 0, PI / 2, () => gable(k, y, d, w, rh, c, { ...o, axis: 0 })); return; }
  const ov = o.over ?? .5, th = o.th ?? .18, end = o.end ?? ov * .8, sl = rh / (d / 2), hz = d / 2 + ov, ey = y - ov * sl, L = w / 2 + end, rows = o.rows ?? 4, wall = o.wall ?? WHITE;
  for (const s of [1, -1]) k.at(0, 0, 0, s > 0 ? 0 : PI, () => {
    for (let r = 0; r < rows; r++) { const a = r / rows, b = (r + 1) / rows, l = 0, za = hz * (1 - a), zb = hz * (1 - b), ya = ey + (y + rh - ey) * a + th, yb = ey + (y + rh - ey) * b + th; k.face([[-L, ya + l, za], [L, ya + l, za], [L, yb + l, zb], [-L, yb + l, zb]], shade(c, .86 + a * .2 + (r % 2) * .06)); }
    k.face([[-L, ey, hz], [L, ey, hz], [L, ey + th, hz], [-L, ey + th, hz]], o.trim ?? shade(c, .7)); k.face([[L, ey, hz], [-L, ey, hz], [-L, y + rh, 0], [L, y + rh, 0]], shade(o.trim ?? c, .5));
    k.face([[w / 2, y, d / 2], [w / 2, y, -d / 2], [w / 2, y + rh, 0]], wall, [shade(wall, .92), shade(wall, .92), shade(wall, .7)]);
    for (const q of [1, -1]) k.face(q > 0 ? [[L, ey, hz], [L, y + rh, 0], [L, y + rh + th, 0], [L, ey + th, hz]].reverse() as V3[] : [[-L, ey, hz], [-L, y + rh, 0], [-L, y + rh + th, 0], [-L, ey + th, hz]], o.trim ?? shade(c, .75));
  });
  k.box(0, y + rh + th - .06, 0, L * 2 + .04, .14, .3, o.ridge ?? shade(c, .75));
}
export function hip(k: Kit, y: number, w: number, d: number, rh: number, c: C, o: { over?: number; trim?: C; top?: number } = {}) {
  const ov = o.over ?? .5, a = w / 2 + ov, b = d / 2 + ov, m = Math.min(a, b) * (1 - (o.top ?? 0)), ta = a - m, tb = b - m, th = .18, rows = 3;
  k.box(0, y - .02, 0, a * 2, th, b * 2, o.trim ?? shade(c, .7), { bot: true, noTop: true });
  for (let r = 0; r < rows; r++) { const p = r / rows, q = (r + 1) / rows, r0: V3[] = [], r1: V3[] = []; for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { r0.push([sx * (a + (ta - a) * p), y + th + rh * p, sz * (b + (tb - b) * p)]); r1.push([sx * (a + (ta - a) * q), y + th + rh * q, sz * (b + (tb - b) * q)]); } for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.face([r0[i], r0[j], r1[j], r1[i]], shade(c, .85 + p * .22 + (r % 2) * .06)); } if (r === rows - 1 && o.top) k.face(r1, c); }
}
export function shed(k: Kit, y: number, w: number, d: number, rise: number, c: C, o: { over?: number; wall?: C } = {}) {
  const ov = o.over ?? .4, a = w / 2 + ov, b = d / 2 + ov, th = .16, y0 = y - .05, y1 = y + rise; // high side at -z
  const v: V3[] = [[-a, y0, b], [a, y0, b], [a, y1, -b], [-a, y1, -b]], n = 5;
  for (let i = 0; i < n; i++) { const p = i / n, q = (i + 1) / n, X = (t: number) => -a + 2 * a * t; k.face([[X(p), y0 + th, b], [X(q), y0 + th, b], [X(q), y1 + th, -b], [X(p), y1 + th, -b]], shade(c, i % 2 ? .9 : 1.05)); }
  k.face([...v].reverse(), shade(c, .5)); for (let i = 0; i < 4; i++) { const p = v[i], q = v[(i + 1) % 4]; k.face([p, q, [q[0], q[1] + th, q[2]], [p[0], p[1] + th, p[2]]], shade(c, .72)); }
  if (o.wall) { const W = w / 2, D = d / 2; k.face([[W, y - .1, -D], [-W, y - .1, -D], [-W, y1, -D], [W, y1, -D]], o.wall); k.face([[W, y - .1, D], [W, y - .1, -D], [W, y1 - .1, -D]], o.wall); k.face([[-W, y - .1, -D], [-W, y - .1, D], [-W, y1 - .1, -D]], o.wall); }
}
/** flat roof with parapet */
export function flat(k: Kit, y: number, w: number, d: number, c: C, trim: C, ph = .6) {
  k.box(0, y - .05, 0, w, .12, d, c); for (let i = 0; i < 4; i++) k.side(i, w, d, lw => { k.box(0, 0, -.12, lw + .24, ph, .3, trim); k.box(0, ph, -.12, lw + .4, .12, .46, shade(trim, 1.12)); }, y);
}
export function snowCap(k: Kit, x: number, y: number, z: number, w: number, d: number, h = .25) { k.box(x, y, z, w, h, d, '#f3f7fc', { b: h * .7, top: '#ffffff' }); }
/* ───────── clutter ───────── */
export function solar(k: Kit, x: number, y: number, z: number, ry: number, w = 1.8, d = 1.1, tilt = .5) { k.at(x, y, z, ry, () => { k.box(0, .25, 0, w, .07, d, '#c5ccd2', { rx: tilt, bot: true, top: '#1c3566' }); k.at(0, .25, 0, 0, () => { for (let i = 1; i < 4; i++) k.box(-w / 2 + w * i / 4, .075, 0, .03, .01, d, '#8fb0dd'); k.box(0, .075, 0, w, .01, .03, '#8fb0dd'); }, 1, tilt); k.box(0, 0, -d * .3, w * .8, .5, .06, STEEL); }); }
export function antenna(k: Kit, x: number, y: number, z: number, h: number, kind = 0) {
  k.tube([x, y, z], [x, y + h, z], .045, STEEL, 4, .025); if (kind === 0) for (let i = 0; i < 4; i++) k.tube([x - .5 + i * .06, y + h * (.95 - i * .11), z], [x + .5 - i * .06, y + h * (.95 - i * .11), z], .02, STEEL, 3); else { k.at(x, y + h * .8, z, k.r.next() * 6, () => k.lathe(0, 0, [[.0, 0], [.4, .1], [.62, .32]], '#dfe2e2', 8), 1, .9); }
  k.box(x, y + h, z, .1, .1, .1, '#ff3b2a', { g: .8 });
}
export function acUnit(k: Kit, x: number, y: number, z: number, s = 1) { k.box(x, y, z, 1.1 * s, .8 * s, .9 * s, '#c6c9c6', { b: .06 }); k.cyl(x, y + .8 * s, z, .34 * s, .3 * s, .06, DARK, 8); }
export function chimney(k: Kit, x: number, y: number, z: number, h: number, c: C, s = .7) { k.box(x, y, z, s, h, s, c); k.box(x, y + h, z, s * 1.3, .16, s * 1.3, shade(c, 1.15)); k.cyl(x, y + h + .16, z, s * .25, s * .2, .3, '#6b3a2a', 6); }
export function tank(k: Kit, x: number, y: number, z: number, r: number, h: number, leg: number, c: C) {
  for (const [a, b] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) k.tube([x + a * r * .85, y, z + b * r * .85], [x + a * r * .6, y + leg, z + b * r * .6], r * .07, '#5b4630', 4);
  k.tube([x + r * .8, y + leg * .15, z + r * .8], [x - r * .65, y + leg * .85, z + r * .65], r * .04, '#5b4630', 3); k.tube([x - r * .8, y + leg * .15, z - r * .8], [x + r * .65, y + leg * .85, z - r * .65], r * .04, '#5b4630', 3);
  k.cyl(x, y + leg, z, r, r * .96, h, c, 9, { bot: true }); for (const f of [.2, .75]) k.cyl(x, y + leg + h * f, z, r * 1.04, r * 1.03, h * .06, DARK, 9, { cap: false }); k.cyl(x, y + leg + h, z, r * 1.12, 0, r * .7, shade(c, .7), 9, { bot: true });
}
export function tarp(k: Kit, a: V3, b: V3, c: V3, d: V3, col: C, sag = .3, n = 3) {
  const L = (p: V3, q: V3, t: number): V3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t], P = (u: number, v: number): V3 => { const q = L(L(a, b, u), L(d, c, u), v); q[1] -= sag * 16 * u * (1 - u) * v * (1 - v); return q; };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const s = (u: number, v: number) => .1 * 4 * u * (1 - u) * v * (1 - v) * 4, u0 = i / n, u1 = (i + 1) / n, v0 = j / n, v1 = (j + 1) / n; k.sheet([P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)], shade(col, .9 + k.r.next() * .2), shade(col, .55), [s(u0, v0), s(u1, v0), s(u1, v1), s(u0, v1)]); }
}
/** pole-supported shade tarp */
export function canopy(k: Kit, x: number, z: number, w: number, d: number, h: number, c: C, tilt = .5) { const w2 = w / 2, d2 = d / 2, p: V3[] = [[x - w2, h - tilt, z + d2], [x + w2, h - tilt * .6, z + d2], [x + w2, h, z - d2], [x - w2, h, z - d2]]; tarp(k, p[0], p[1], p[2], p[3], c); for (const q of p) k.tube([q[0], 0, q[2]], [q[0], q[1] + .15, q[2]], .06, WOOD, 4); }
export function laundry(k: Kit, a: V3, b: V3, cs: readonly C[] = ['#e9e4da', '#c8372d', '#3a6ea8', '#e8b23a', '#7bb07a']) { k.cable(a, b, .25, .015, DARK, 7, p => { const w = k.r.range(.25, .42), h = k.r.range(.4, .8), dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, ux = dx / l * w, uz = dz / l * w; k.sheet([[p[0] - ux, p[1] - h, p[2] - uz], [p[0] + ux, p[1] - h, p[2] + uz], [p[0] + ux, p[1], p[2] + uz], [p[0] - ux, p[1], p[2] - uz]], k.pick(cs), undefined, [.12, .12, 0, 0]); }); }
export function lights(k: Kit, a: V3, b: V3, sag = .5, cs: readonly C[] = ['#ffd98a'], n = 9, s = .11) { k.cable(a, b, sag, .014, DARK, n, (p, i) => k.box(p[0], p[1] - s, p[2], s, s, s, cs[i % cs.length], { g: .85, noTop: true })); }
/** cloth banner hanging from a horizontal bar, faces +z */
export function banner(k: Kit, x: number, y: number, z: number, w: number, h: number, c: C, mark: C = WHITE) {
  k.tube([x - w * .6, y, z], [x + w * .6, y, z], .04, WOOD, 4); const a = w / 2, sw = (f: number) => .07 * f * Math.min(1.5, h / 3), o = .02 + w * .012; k.sheet([[x, y - h * .87, z], [x + a, y - h, z], [x + a, y, z], [x - a, y, z], [x - a, y - h, z]], c, undefined, [sw(.87), sw(1), 0, 0, sw(1)]);
  for (const s of [1, -1]) { const p: V3[] = [[x - a * .55, y - h * .45, z + o * s], [x, y - h * .69, z + o * s], [x + a * .55, y - h * .45, z + o * s], [x, y - h * .21, z + o * s]], q = [sw(.45), sw(.69), sw(.45), sw(.21)]; k.face(s > 0 ? p : p.reverse(), mark, undefined, s > 0 ? q : q.reverse()); }
}
/** flag on a pole */
export function flag(k: Kit, x: number, y: number, z: number, h: number, c: C, s = 1, c2: C = shade(c, .75)) { k.part(() => { k.tube([x, y, z], [x, y + h, z], .05 * s, '#d8d2c4', 5, .035 * s); k.ball(x, y + h, z, .1 * s, '#e8c25a', { d: 0 }); const w = 1.7 * s, H = 1.05 * s, t = y + h - .1 * s; for (let i = 0; i < 3; i++) { const a = x + w * i / 3, b = x + w * (i + 1) / 3, q = [0, .12, -.05, .1], sw = (n: number) => n * .07 * s; k.sheet([[a, t - H + i * .03, z + q[i] * s], [b, t - H + (i + 1) * .03, z + q[i + 1] * s], [b, t - i * .03, z + q[i + 1] * s], [a, t - i * .03, z + q[i] * s]], i === 1 ? c2 : c, undefined, [sw(i), sw(i + 1), sw(i + 1), sw(i)]); } }); }
export function crate(k: Kit, x: number, y: number, z: number, s: number, ry = 0, c: C = PLY) { k.at(x, y, z, ry, () => { k.box(0, 0, 0, s, s, s, shade(c, .8)); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(a * s * .45, 0, b * s * .45, s * .16, s * 1.03, s * .16, c); for (let i = 0; i < 4; i++) k.side(i, s, s, () => { for (const yy of [.02, .87]) k.box(0, s * yy, 0, s, s * .13, s * .08, c); }); }); }
export function barrel(k: Kit, x: number, y: number, z: number, c: C, s = 1) { k.lathe(x, z, [[.28 * s, y], [.31 * s, y + .28 * s], [.29 * s, y + .3 * s], [.31 * s, y + .6 * s], [.28 * s, y + .88 * s], [0, y + .88 * s]], (j) => j === 1 || j === 4 ? shade(c, .65) : c, 9); }
export function planter(k: Kit, x: number, z: number, w: number, d: number, leaf: C, y = 0, h = .5) { k.box(x, y, z, w, h, d, WOOD, { top: '#3e2c1e' }); const n = Math.max(2, Math.round(w * d * 1.6)); for (let i = 0; i < n; i++) { const px = x + k.r.range(-.42, .42) * w, pz = z + k.r.range(-.4, .4) * d; k.ball(px, y + h + .12, pz, k.r.range(.18, .34), mix(leaf, k.pick(['#c8502c', '#e8c23a', '#8fc24a', '#5c9a3a']), k.r.next() * .45), { d: 0, sw: .02 }); } }
export function sandbags(k: Kit, x: number, z: number, n: number, rows: number, ry = 0) { k.at(x, 0, z, ry, () => { for (let r = 0; r < rows; r++) for (let i = 0; i < n - r % 2; i++) k.box((i - (n - 1 - r % 2) / 2) * .62, r * .26, 0, .6, .27, .4, shade('#b8a374', .8 + k.r.next() * .3), { b: .1 }); }); }
export function jersey(k: Kit, x: number, z: number, ry = 0, l = 3, c: C = '#c9c4b8', s = 1, stripe?: C) { k.at(x, 0, z, ry, () => { const p: [number, number][] = [[-.3, 0], [.3, 0], [.3, .15], [.14, .42], [.1, 1.02], [-.1, 1.02], [-.14, .42], [-.3, .15]]; k.at(0, 0, 0, PI / 2, () => k.ext(p, 0, l, shade(c, .9), c)); if (stripe) for (let i = 0; i < 4; i++) k.face([[-l * .4 + i * l * .22, .5, .14], [-l * .3 + i * l * .22, .5, .14], [-l * .26 + i * l * .22, .95, .115], [-l * .36 + i * l * .22, .95, .115]], stripe); }, s); }
export function cone(k: Kit, x: number, y: number, z: number, s = 1) { k.box(x, y, z, .42 * s, .05 * s, .42 * s, '#c4560a'); k.cyl(x, y + .05 * s, z, .15 * s, .105 * s, .25 * s, '#f0690f', 8, { cap: false }); k.cyl(x, y + .3 * s, z, .105 * s, .07 * s, .18 * s, '#f6f2e8', 8, { cap: false }); k.cyl(x, y + .48 * s, z, .07 * s, .03 * s, .24 * s, '#f0690f', 8); }
export function tires(k: Kit, x: number, y: number, z: number, n: number) { for (let i = 0; i < n; i++) k.lathe(x + k.r.range(-.05, .05), z + k.r.range(-.05, .05), [[.22, y + i * .24], [.42, y + i * .24], [.46, y + i * .24 + .12], [.42, y + i * .24 + .24], [.22, y + i * .24 + .24], [.2, y + i * .24 + .1]], shade(RUBBER, .9 + i % 2 * .3), 9); }
export function pallet(k: Kit, x: number, y: number, z: number, o: { ry?: number; rx?: number } = {}) { k.at(x, y, z, o.ry ?? 0, () => { for (let i = 0; i < 5; i++) k.box(-.5 + i * .25, .12, 0, .19, .04, 1.1, shade(PLY, .65 + k.r.next() * .45), { bot: true }); for (const q of [-.45, 0, .45]) k.box(0, 0, q, 1.2, .12, .1, shade(PLY, .6)); }, 1, o.rx ?? 0); }
export function container(k: Kit, x: number, y: number, z: number, l: number, h: number, d: number, c: C, ry = 0, o: { txt?: string; doors?: boolean } = {}) {
  k.at(x, y, z, ry, () => { const n = Math.max(3, Math.round(l / .55)); k.box(0, 0, 0, l, h, d, shade(c, .62), { top: shade(c, .95), bot: true });
    for (const s of [1, -1]) k.at(0, 0, 0, s > 0 ? 0 : PI, () => { for (let i = 0; i < n; i++) k.box(-l / 2 + l * (i + .5) / n, h * .06, d / 2 - .02, l / n * .62, h * .88, .1, shade(c, .92 + (i % 2) * .1), { noTop: true }); if (o.txt) k.text(o.txt, 0, h * .35, d / 2 + .1, h * .3, WHITE); });
    for (const s of [1, -1]) { for (const q of [1, -1]) k.box(s * (l / 2 - .05), 0, q * (d / 2 - .05), .16, h + .02, .16, shade(c, .75)); } for (const q of [1, -1]) k.box(0, h - .1, q * (d / 2), l, .14, .1, shade(c, .75));
    if (o.doors !== false) k.at(l / 2, 0, 0, PI / 2, () => { for (const s of [-1, 1]) { k.box(s * d * .23, .1, 0, d * .42, h - .24, .06, c); k.box(s * d * .1, .1, .06, .05, h - .24, .05, '#d5d8d4'); } }); });
}
export function pickets(k: Kit, x0: number, z0: number, x1: number, z1: number, h = 1, c: C = '#fffaf0', step = .28) { const l = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0), n = Math.max(2, Math.round(l / step)); k.at((x0 + x1) / 2, 0, (z0 + z1) / 2, a, () => { for (const y of [.28, .72]) k.box(0, h * y, -.04, l, .07, .04, shade(c, .85)); for (let i = 0; i < n; i++) { const x = -l / 2 + l * (i + .5) / n, w = l / n * .3; k.sheet([[x - w, .02, 0], [x + w, .02, 0], [x + w, h * .84, 0], [x, h, 0], [x - w, h * .84, 0]], c); } }); }
export function umbrella(k: Kit, x: number, y: number, z: number, r: number, h: number, c: C, c2: C = WHITE) { k.tube([x, y, z], [x, y + h, z], .04, WHITE, 4); k.lathe(x, z, [[r, y + h * .8], [0, y + h]], (_, i) => i % 2 ? c2 : c, 8); k.lathe(x, z, [[0, y + h * .96], [r, y + h * .8]], shade(c, .5), 8); }
export function fire(k: Kit, x: number, y: number, z: number, s: number) { const cs = ['#ff5a14', '#ff8a1c', '#ffc23a']; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, r = s * .3 * (i % 2 ? 1 : .5); k.glow(FIRE, () => k.sway(.08 * s, () => k.cyl(x + Math.cos(a) * r, y, z + Math.sin(a) * r, s * .22, 0, s * k.r.range(.7, 1.5), cs[i % 3], 4))); } }
export function campfire(k: Kit, x: number, z: number, s = 1) { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; k.ball(x + Math.cos(a) * .6 * s, .08 * s, z + Math.sin(a) * .6 * s, .17 * s, '#7a746c', { d: 0 }); } for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; k.tube([x + Math.cos(a) * .45 * s, .04, z + Math.sin(a) * .45 * s], [x, .5 * s, z], .06 * s, '#4a3020', 4); } fire(k, x, .1 * s, z, .55 * s); }
export function ladder(k: Kit, x: number, y: number, z: number, h: number, ry = 0) { k.at(x, y, z, ry, () => { for (const s of [-.22, .22]) k.box(s, 0, 0, .07, h, .07, WOOD); for (let i = 1; i < h / .4; i++) k.box(0, i * .4, 0, .42, .05, .05, WOOD); }); }
export function skep(k: Kit, x: number, y: number, z: number, r: number, h: number, c: C = '#e8a92a', n = 12, rows = 7, o: { door?: boolean; g?: number } = {}) {
  const pr: [number, number][] = [], f = (t: number) => Math.pow(1 - Math.pow(t, 2.3), .5); for (let i = 0; i < rows; i++) { const a = i / rows, b = (i + 1) / rows, m = (a + b) / 2, R = r * f(m) * 1.02; pr.push([Math.max(R * .93, r * f(a) * .93), y + h * a], [R * 1.04, y + h * (a + .03)], [R * 1.05, y + h * (m + .01)], [R * .96, y + h * (b - .008)]); } pr.push([0, y + h * 1.0]);
  k.lathe(x, z, pr, (j, i) => shade(c, [.62, 1.05, 1.12, .92][j % 4] * (.95 + (i % 2) * .07)), n, 0); if (o.door !== false) { k.at(x, y, z, 0, () => { k.cyl(0, 0, r * .86, r * .28, r * .28, h * .26, '#3a2412', 8); k.box(0, h * .02, r * 1.13, r * .3, h * .18, .06, '#4a2c14', { g: o.g ?? WIN }); }); }
}
/** faceted geodesic dome */
export function geodome(k: Kit, x: number, y: number, z: number, r: number, c: (i: number) => C, strut: C | null, d = 1, sq = .85) {
  let i = 0; k.at(x, y, z, k.r.next(), () => { k.ball(0, 0, 0, r, () => c(i++), { d, cut: 0, sq: [1, sq, 1] }); if (strut) k.at(0, 0, 0, 0, () => { for (let a = 0; a < 5; a++) { const q = a / 5 * TAU; let p: V3 = [Math.cos(q) * r * 1.01, 0, Math.sin(q) * r * 1.01]; for (let j = 1; j <= 4; j++) { const e = j / 4 * PI / 2, n: V3 = [Math.cos(q + e * .5) * Math.cos(e) * r * 1.02, Math.sin(e) * r * sq * 1.02, Math.sin(q + e * .5) * Math.cos(e) * r * 1.02]; k.tube(p, n, r * .014, strut, 3); p = n; } } k.cyl(0, 0, 0, r * 1.02, r * 1.02, r * .035, strut, 10, { cap: false }); }); });
}
/** rubble mound */
export function rubble(k: Kit, x: number, z: number, r: number, n: number, cs: readonly C[], hh = .5) { for (let i = 0; i < n; i++) { const a = k.r.next() * TAU, q = Math.sqrt(k.r.next()) * r, s = r * k.r.range(.12, .32), px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q; if (i % 3) k.ball(px, s * .2, pz, s, shade(k.pick(cs), .75 + k.r.next() * .4), { d: 0, sq: [1, hh * 1.4, 1], n: .15 }); else k.box(px, -.05, pz, s * 1.8, s * k.r.range(.3, .8), s * 1.1, k.pick(cs), { ry: k.r.next() * 6, rx: k.r.range(-.4, .4), rz: k.r.range(-.4, .4), bot: true }); } }
/* ───────── vehicles (face +Z) ───────── */
export type CarKind = 'sedan' | 'minivan' | 'pickup' | 'suv' | 'bus' | 'kombi';
export function wheel(k: Kit, x: number, y: number, z: number, r: number, w: number) { const s = Math.sign(x) || 1; k.at(x, y, z, s * PI / 2, () => k.at(0, 0, 0, 0, () => { k.cyl(0, -w / 2, 0, r, r, w, RUBBER, 9); k.cyl(0, w / 2, 0, r * .5, r * .45, .03, '#b9bcbd', 6); }, 1, PI / 2)); }
export function car(k: Kit, kind: CarKind, c: C, o: { flat?: boolean; rack?: boolean; lights?: boolean } = {}) {
  const D = { sedan: [4.5, 1.8, .62, .6, -.2, 2.2, .72], minivan: [4.8, 1.95, .7, .85, -.35, 3.5, .84], pickup: [5.3, 1.95, .75, .72, .35, 1.7, .8], suv: [4.7, 1.95, .78, .75, -.35, 2.9, .84], bus: [9.5, 2.5, .95, 1.65, -.4, 8.4, .96], kombi: [4.4, 1.85, .8, .95, -.05, 4, .9] }[kind], [L, W, bh, ch, cz, cl, tt] = D, wr = kind === 'bus' ? .5 : kind === 'pickup' ? .42 : .35, y0 = wr * .7, drk = shade(c, .72);
  // body: hull with chamfered shoulders
  k.box(0, y0, 0, W, bh * .55, L, drk, { b: .08, bot: true }); k.box(0, y0 + bh * .42, 0, W * 1.01, bh * .58, L * .99, c, { b: .14 }); k.box(0, y0 - .02, 0, W * 1.02, .16, L * 1.02, '#3a3a3e', { b: .05 });
  const cy = y0 + bh - .04, f = o.flat ? .55 : 1;
  k.box(0, cy, cz, W * .92, ch * f, cl, GLASS, { tx: .84, tz: tt, noTop: true, g: o.lights ? DIM : 0 }); k.box(0, cy + ch * f - .02, cz, W * .82, .12, cl * tt * 1.03, shade(c, 1.05), { b: .05 });
  const x0 = W * .46 + .005, x1 = W * .46 * .84 + .01; for (const s of [-1, 1]) for (const t of kind === 'bus' || kind === 'minivan' || kind === 'kombi' ? [-1, -.4, .25, 1] : kind === 'pickup' ? [-1, 1] : [-1, -.02, 1]) k.tube([s * x0, cy, cz + t * cl / 2], [s * x1, cy + ch * f, cz + t * cl / 2 * tt], .055, c, 4);
  for (const s of [-1, 1]) { k.box(s * W * .36, y0 + bh * .5, L / 2 - .03, .34, .17, .08, '#fff2cf', { g: o.lights ? .85 : 0 }); k.box(s * W * .38, y0 + bh * .52, -L / 2 + .02, .28, .16, .07, '#c22418'); for (const t of [-1, 1]) wheel(k, s * (W / 2 - .08), wr, t * L * (kind === 'bus' ? .3 : .31), wr, .24); k.box(s * (W * .5 + .06), cy + .02, cz + cl * .42, .16, .12, .08, drk); }
  k.box(0, y0 + bh * .32, L / 2 + .01, W * .45, .16, .06, '#2a2a2e'); k.box(0, y0 + .02, L / 2 + .02, .5, .14, .06, WHITE); k.box(0, y0 + .08, -L / 2 - .02, .5, .14, .06, WHITE);
  if (kind === 'pickup') { k.box(0, cy - .02, -L * .3, W * .82, .02, L * .34, '#3a3a3e'); for (const s of [-1, 1]) k.box(s * W * .45, cy - .02, -L * .3, .1, .16, L * .38, c); k.box(0, cy - .02, -L * .49, W * .9, .16, .1, c); }
  if (kind === 'minivan') { k.box(0, y0 + bh * .62, cz, W * 1.03, .06, cl * .7, '#d8d2c4'); }
  if (kind === 'kombi') { k.box(0, y0 + bh * .55, L / 2 - .02, W * .9, bh * .42, .1, WHITE); k.cyl(0, y0 + bh * .72, L / 2 - .02, .18, .18, .1, c, 8); k.box(0, cy + ch, cz, W * .84, .1, cl * tt, WHITE, { b: .04 }); }
  if (o.rack) { const ry = cy + ch * f + .1; for (const t of [-.3, .3]) k.box(0, ry, cz + t * cl, W * .8, .05, .06, DARK); k.box(-.25, ry + .05, cz + .2, .7, .35, 1, '#7a5636'); k.box(.35, ry + .05, cz - .3, .55, .28, 1.1, '#2f6fb5', { b: .08 }); k.box(.3, ry + .05, cz + .7, .5, .42, .5, '#c8a04a'); tires(k, -.3, ry + .05, cz - .8, 1); }
}
export const pickD = (k: Kit, a: readonly C[]) => rgb(k.pick(a));
