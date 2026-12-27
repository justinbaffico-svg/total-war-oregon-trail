/** Tiny pixel-art toolkit: one palette, string sprites, dithered skies, noise ridges. Browser only. */
export const PAL: Record<string, string> = {
  k: '#0b1210', K: '#1b2b2a', X: '#46524f', x: '#8b9791', w: '#f4efda', W: '#c9d6d2',
  g: '#1f4a34', G: '#357a3f', l: '#6fb04a', L: '#b6d860',
  b: '#16304f', B: '#2f6ea3', s: '#6db4d6', S: '#b9e2ec',
  M: '#3f2417', m: '#7a4727', n: '#b98050', N: '#e3bb82',
  r: '#a8281f', o: '#e8740c', y: '#f4c247', Y: '#fbe79a',
  p: '#4b2f6b', P: '#8a5aa8', h: '#e582b4', a: '#33ff66',
};
export const col = (c: string) => PAL[c] ?? c;

export interface Beast { w: number; h: number; rows: string[]; legs: { x: number[]; len: number; w: number; c: string } }
const beast = (art: string, x: number[], len: number, w: number, c: string): Beast => { const rows = art.split('\n').filter(r => r.trim().length); return { rows, w: Math.max(...rows.map(r => r.length)), h: rows.length + len, legs: { x, len, w, c } }; };

export const BEASTS = {
  rabbit: beast(`
.......n.n.
.......n.n.
.......nnn.
..nnnn.nnkn
.nnnnnnnnnn
wwnnnnnnnn.
.wnnnnnnn..`, [2, 7], 2, 2, 'n'),
  jackalope: beast(`
.....w.w..w.w
.....www..www
......wn.nw..
.......n.n...
.......nnn...
..nnnn.nnkn..
.nnnnnnnnnnn.
wwnnnnnnnnn..
.wnnnnnnnn...`, [2, 7], 2, 2, 'n'),
  deer: beast(`
...............N..N.N..
...............NN.NNN..
.................NNN...
................nnnn...
................nnknn..
................nnnnnk.
...............nnnn....
..............nnnn.....
wnnnnnnnnnnnnnnnnn.....
wnnnnnnnnnnnnnnnnn.....
.nnnnnnnnnnnnnnnn......
.nnnnnnnnnnnnnnnn......
.mnnNNNNNNNnnnnm.......
..mm......nnnnm........`, [2, 5, 11, 14], 7, 1, 'm'),
  elk: beast(`
.............N..N...N..N....
.............NN.NN.NN.NN....
..............NNNNNNNNN.....
................NN.NN.......
.................MMMM.......
.................MMkMM......
................MMMMMMk.....
...............MMMMM........
..............MMMMM.........
NnnnnnnnnnnnnnMMMMM.........
NnnnnnnnnnnnnnnMMMM.........
NnnnnnnnnnnnnnnnMM..........
.nnnnnnnnnnnnnnnnn..........
.nnnnnnnnnnnnnnnnn..........
.mnnnNNNNNNnnnnnm...........
..mmm......mnnnm............`, [2, 5, 11, 14], 8, 2, 'M'),
  bison: beast(`
............MMMMMM..........
..........MMMMMMMMMM........
........MMMMMMMMMMMMM.......
.....mmmMMMMMMMMMMMMMM......
...mmmmmmMMMMMMMMMMMMMMw....
..mmmmmmmmMMMMMMMMMMMMMMw...
.mmmmmmmmmMMMMMMMMMMMMMMMw..
.mmmmmmmmmMMMMMMMMMMMMwMMM..
m.mmmmmmmmMMMMMMMMMMMMMMMM..
m.mmmmmmmmMMMMMMMMMMMMMMMMk.
m.mmmmmmmmMMMMMMMMMMMMMMMk..
..mmmmmmmmMMMMMMMMM.MMMMM...
..mmm.mmmmmMMMMMMM...MMM....
..mm.......MMMMMM.....M.....`, [3, 6, 12, 15], 6, 2, 'M'),
  bear: beast(`
....................MM..MM.
....................MMMMMM.
.......MMMMMM......MMMMMMM.
....MMMMMMMMMMMMMMMMMMwMMnn
...MMMMMMMMMMMMMMMMMMMMMnnk
..MMMMMMMMMMMMMMMMMMMMMMMn.
..MMMMMMMMMMMMMMMMMMMMMM...
..MMMMMMMMMMMMMMMMMMMM.....
..mMMMMMMMMMMMMMMMMM.......
..mmMMMMMMMMMMMMMMMM.......
..mmmMMMMMMMMMMMMMM........`, [3, 7, 12, 15], 5, 3, 'M'),
  goose: beast(`
..........kkk..
.........kkkkk.
.........kwwkxx
.........kww...
.........kk....
.........kk....
..mmmm..mkk....
.mmmmmmmmnnk...
mmMMmmmmmnnn...
kmMMMMmmnnnw...
..mmmmmnnww....
...wwwwwww.....`, [5, 8], 3, 1, 'X'),
  sasquatch: beast(`
......MMMM......
.....MMMMMM.....
.....MMNNNN.....
.....MMkNkN.....
....MMMNNNN.....
...MMMMMMMMM....
..MMMMMMMMMMMM..
.MMMMMMMMMMMMMM.
.MMMMMMMMMMMMMMM
MMM.MMMMMMMM.MMM
MMM.mMMMMMMm..MM
MM..MMMMMMMM..MM
MM..MMmMMMMM..MM
MM..MMMMMmMM..MM
nn..MMMMMMMM..nn
....MMMMMMMM....
....MMMmMMMM....
....MMMMMMMM....`, [4, 9], 9, 3, 'M'),
  raccoon: beast(`
..........X..X
..........xxxx
...........kkw
XxXxxxxxxxxxxk
kXxxxxxxxxxxx.
X.xxxxxxxxxx..
..xxxxxxxxx...`, [3, 9], 2, 1, 'k'),
} satisfies Record<string, Beast>;
export type BeastId = keyof typeof BEASTS;

const cache = new Map<string, HTMLCanvasElement>();
function bake(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) { let c = cache.get(key); if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); cache.set(key, c); } return c; }

const hash2 = (n: number, s: number) => { let h = Math.imul(n | 0, 374761393) ^ Math.imul(s | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const noise = (x: number, s: number) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash2(i, s) * (1 - u) + hash2(i + 1, s) * u; };
export const rand = hash2;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export class Px {
  c: CanvasRenderingContext2D;
  constructor(public canvas: HTMLCanvasElement, public w: number, public h: number) { canvas.width = w; canvas.height = h; this.c = canvas.getContext('2d')!; this.c.imageSmoothingEnabled = false; }
  size(w: number, h: number) { this.w = this.canvas.width = w; this.h = this.canvas.height = h; this.c.imageSmoothingEnabled = false; }
  r(x: number, y: number, w: number, h: number, c: string) { this.c.fillStyle = PAL[c] ?? c; this.c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  dot(x: number, y: number, c: string) { this.c.fillStyle = PAL[c] ?? c; this.c.fillRect(Math.round(x), Math.round(y), 1, 1); }
  line(x0: number, y0: number, x1: number, y1: number, c: string, t = 1) { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); this.c.fillStyle = PAL[c] ?? c; for (let i = 0; i <= n; i++) this.c.fillRect(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), t, t); }
  disc(cx: number, cy: number, r: number, c: string) { this.c.fillStyle = PAL[c] ?? c; for (let y = -Math.ceil(r); y <= r; y++) { const w = Math.sqrt(Math.max(0, r * r - y * y)); if (w > 0) this.c.fillRect(Math.round(cx - w), Math.round(cy + y), Math.round(w * 2), 1); } }
  oval(cx: number, cy: number, rx: number, ry: number, c: string) { this.c.fillStyle = PAL[c] ?? c; for (let y = -Math.ceil(ry); y <= ry; y++) { const k = 1 - (y * y) / (ry * ry); if (k > 0) { const w = rx * Math.sqrt(k); this.c.fillRect(Math.round(cx - w), Math.round(cy + y), Math.round(w * 2), 1); } } }
  tri(cx: number, y: number, w: number, h: number, c: string) { this.c.fillStyle = PAL[c] ?? c; for (let i = 0; i < h; i++) { const k = (i + 1) / h * w / 2; this.c.fillRect(Math.round(cx - k), Math.round(y + i), Math.max(1, Math.round(k * 2)), 1); } }
  /** vertical ordered-dither gradient through palette stops */
  sky(stops: string, y0 = 0, y1 = this.h) {
    const w = this.w, h = Math.max(1, Math.round(y1 - y0)), img = bake(`sky:${stops}:${w}:${h}`, w, h, c => {
      const d = c.createImageData(w, h), rgb = [...stops].map(s => { const v = parseInt(col(s).slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; });
      for (let y = 0; y < h; y++) { const p = y / Math.max(1, h - 1) * (rgb.length - 1); for (let x = 0; x < w; x++) { const i = Math.min(rgb.length - 1, Math.floor(p + (BAYER[(y & 3) * 4 + (x & 3)] + .5) / 16)), o = (y * w + x) * 4; d.data[o] = rgb[i][0]; d.data[o + 1] = rgb[i][1]; d.data[o + 2] = rgb[i][2]; d.data[o + 3] = 255; } }
      c.putImageData(d, 0, 0);
    });
    this.c.drawImage(img, 0, Math.round(y0));
  }
  /** jagged mountain silhouette with a lit side and optional snow */
  ridge(seed: number, base: number, amp: number, c: string, scroll = 0, o: { snow?: string; lit?: string; scale?: number; soft?: boolean } = {}) {
    const sc = o.scale ?? 1, H = (x: number) => { const u = (x + scroll) / (34 * sc); return (o.soft ? noise(u * .7, seed) * .8 + noise(u * 2, seed + 9) * .2 : (1 - Math.abs(noise(u, seed) * 2 - 1)) * .7 + noise(u * 3.1, seed + 5) * .22 + noise(u * 9, seed + 7) * .08) * amp; };
    for (let x = 0; x < this.w; x++) { const h = H(x), y = Math.round(base - h); this.r(x, y, 1, this.h - y, c); if (o.lit && H(x + 2) < h - .2) this.r(x, y, 1, Math.min(h * .5, 3 + noise((x + scroll) / 3, seed) * h * .5), o.lit); if (o.snow && h > amp * .55) this.r(x, y, 1, (h - amp * .55) * (.5 + noise((x + scroll) / 2, seed + 2) * .7) + 1, o.snow); }
  }
  ground(y: number, c: string, specks: string, scroll = 0, seed = 1, density = .05) {
    this.r(0, y, this.w, this.h - y, c);
    for (let j = 0; y + 2 + j * 3 < this.h; j++) { const v = 1 + j * .12, off = Math.floor(scroll * v); for (let x = 0; x < this.w; x++) { const u = x + off; if (hash2(u, seed + j * 31) < density) this.r(x, y + 2 + j * 3, 1 + (hash2(u, j + 77) * 3 | 0), 1, specks[(hash2(u, j + 3) * specks.length) | 0]); } }
  }
  stars(n: number, y1: number, t: number, seed = 4) { for (let i = 0; i < n; i++) { const tw = Math.sin(t * 2 + i * 1.7); this.dot(hash2(i, seed) * this.w, hash2(i, seed + 1) * y1, tw > .6 ? 'w' : i % 5 ? 's' : 'Y'); } }
  cloud(x: number, y: number, c: string, s = 1) { this.oval(x, y, 11 * s, 3 * s, c); this.oval(x - 5 * s, y - 2 * s, 5 * s, 3 * s, c); this.oval(x + 3 * s, y - 3 * s, 6 * s, 4 * s, c); }
  fir(x: number, y: number, h: number, c = 'g', lit = 'G', snow = false) { this.r(x, y - h * .16, 1, h * .16 + 1, 'M'); const k = 3; for (let i = 0; i < k; i++) { const ty = y - h + i * h * .24, tw = h * (.26 + i * .13), th = h * .38; this.tri(x + .5, ty, tw, th, c); this.c.fillStyle = PAL[snow ? 'w' : lit]; for (let j = 0; j < th; j += snow ? 1 : 2) { const hw = (j + 1) / th * tw / 2; this.c.fillRect(Math.round(x + .5 - hw), Math.round(ty + j), Math.max(1, Math.round(hw * (snow ? .7 : .4))), 1); } } }
  round(x: number, y: number, r: number, c = 'G', lit = 'l') { this.r(x - 1, y - r * .9, 2, r * .9, 'M'); this.disc(x, y - r * 1.5, r, c); this.disc(x - r * .3, y - r * 1.8, r * .5, lit); }
  cactus(x: number, y: number, h: number) { this.r(x, y - h, 3, h, 'G'); this.r(x, y - h, 1, h, 'l'); this.r(x - 4, y - h * .6, 4, 2, 'G'); this.r(x - 4, y - h * .85, 2, h * .3, 'G'); this.r(x + 3, y - h * .45, 4, 2, 'G'); this.r(x + 5, y - h * .75, 2, h * .35, 'G'); }
  rock(x: number, y: number, s: number, c = 'X', lit = 'x') { this.oval(x, y - s * .4, s, s * .6, c); this.oval(x - s * .25, y - s * .6, s * .5, s * .28, lit); }
  /** Beast standing with feet at (x centre, y). dir 1 = right. phase drives legs. state 'dead' is upside down, legs up. */
  beast(id: BeastId, x: number, y: number, dir = 1, phase = 0, o: { dead?: boolean; flash?: boolean; scale?: number; blur?: boolean; outline?: boolean } = {}) {
    const b: Beast = BEASTS[id], line = !!o.outline && !o.blur, still = phase === 0, f = still ? 0 : 1 + (((phase % 1) + 1) % 1 * 4 | 0), bw = b.w + 2, bh = b.h + 1;
    const img = bake(`b:${id}:${f}:${o.flash ? 1 : 0}:${o.blur ? 1 : 0}:${line ? 1 : 0}`, bw, bh, c => {
      const put = (px: number, py: number, w: number, h: number, k: string) => { c.fillStyle = o.flash ? '#fff' : col(k); c.fillRect(px, py, w, h); };
      const top = b.rows.length, L = b.legs, sw = [[0, 0], [2, -2], [0, 0], [-2, 2], [0, 0]][f], lift = [[0, 0], [0, 1], [0, 1], [1, 0], [1, 0]][f];
      L.x.forEach((lx, i) => { const k = i % 2, dx = L.len > 2 ? sw[k] : Math.sign(sw[k]), n = L.len - lift[k]; for (let j = 0; j < n; j++) put(lx + 1 + Math.round(dx * j / Math.max(1, L.len - 1)), top + j - 1, L.w, 2, k ? L.c : L.c); });
      b.rows.forEach((r, yy) => { for (let xx = 0; xx < r.length; xx++) if (r[xx] !== '.') put(xx + 1, yy, 1, 1, r[xx]); });
      if (line) { const d = c.getImageData(0, 0, bw, bh), a = (x: number, y: number) => x >= 0 && y >= 0 && x < bw && y < bh && d.data[(y * bw + x) * 4 + 3] > 0; c.fillStyle = PAL.k; for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (!a(x, y) && (a(x - 1, y) || a(x + 1, y) || a(x, y - 1) || a(x, y + 1))) c.fillRect(x, y, 1, 1); }
    }), s = o.scale ?? 1, w = bw * s, h = bh * s, c = this.c;
    c.save(); c.translate(Math.round(x), Math.round(y)); c.scale(dir < 0 ? -1 : 1, o.dead ? -1 : 1);
    if (o.blur) { c.globalAlpha = .34; for (const [dx, dy] of [[-1.5, 0], [1.5, 0], [0, -1], [0, 1], [0, 0]]) c.drawImage(img, -w / 2 + dx, (o.dead ? 0 : -h) + dy, w, h); }
    else c.drawImage(img, Math.round(-w / 2), o.dead ? 0 : Math.round(-h), w, h);
    c.restore();
  }
  /** Side-view covered minivan, facing right. y = road level. Roughly 46x30. */
  van(x: number, y: number, t = 0, o: { dir?: number; body?: string; dark?: string; float?: boolean; bounce?: boolean; lights?: boolean } = {}) {
    const c = this.c, body = o.body ?? 'x', dark = o.dark ?? 'X', roll = o.bounce && Math.sin(t * 17) > .5 ? -1 : 0;
    c.save(); c.translate(Math.round(x), Math.round(y) + roll); if ((o.dir ?? 1) < 0) { c.translate(46, 0); c.scale(-1, 1); }
    const R = (a: number, b: number, w: number, h: number, k: string) => { c.fillStyle = PAL[k] ?? k; c.fillRect(a, b, w, h); };
    // canvas bonnet over the roof rack
    for (let i = 0; i < 27; i++) { const h = Math.round(Math.sqrt(1 - ((i - 13) / 13.6) ** 2) * 10); R(4 + i, -21 - h, 1, h + 1, i % 7 === 3 ? 'n' : i < 6 ? 'N' : 'w'); } R(3, -21, 29, 1, 'm');
    R(6, -26, 2, 5, 'N'); R(28, -27, 2, 6, 'k');
    // body
    R(3, -20, 29, 2, body); R(2, -18, 32, 7, body); R(34, -16, 3, 5, body); R(1, -11, 44, 6, body); R(37, -12, 6, 1, body);
    R(1, -7, 44, 2, dark); R(4, -17, 8, 6, 'b'); R(14, -17, 8, 6, 'b'); R(24, -17, 8, 6, 'b'); R(33, -15, 3, 4, 'b'); R(32, -17, 1, 6, 'b');
    R(5, -16, 2, 1, 's'); R(15, -16, 2, 1, 's'); R(25, -16, 3, 1, 's'); R(13, -10, 1, 4, dark); R(23, -10, 1, 4, dark); R(14, -9, 8, 1, dark); R(43, -10, 2, 2, 'y'); R(1, -10, 1, 3, 'r');
    // stick-figure family
    R(5, -13, 1, 2, 'w'); R(7, -13, 1, 2, 'w'); R(9, -12, 1, 1, 'w');
    if (o.lights) { c.globalAlpha = .22; for (let i = 0; i < 18; i++) R(45 + i * 2, -10 - (i >> 1), 2, 4 + i, 'Y'); c.globalAlpha = 1; }
    c.translate(0, -roll);
    if (!o.float) for (const wx of [9, 36]) { R(wx - 3, -7, 7, 7, 'k'); R(wx - 4, -6, 9, 5, 'k'); R(wx - 1, -5, 3, 3, 'x'); const a = ((t * 14) | 0) % 4; R(wx + [-1, 1, 1, -1][a], -5 + [0, 0, 2, 2][a], 1, 1, 'k'); }
    else { R(-1, -5, 48, 1, 'w'); for (let i = 0; i < 48; i += 3) R(i - 1, -4 + ((i / 3 + (t * 4 | 0)) % 2), 2, 1, 'S'); }
    c.restore();
  }
  /** 8x17ish person, feet at y */
  person(x: number, y: number, o: { dir?: number; phase?: number; shirt?: string; pants?: string; hat?: string; skin?: string; arms?: 'down' | 'up' | 'out'; hair?: string } = {}) {
    const p = o.phase ?? 0, f = p ? Math.sin(p * Math.PI * 2) : 0, sk = o.skin ?? 'N', d = o.dir ?? 1, sh = o.shirt ?? 'r', pa = o.pants ?? 'B';
    x = Math.round(x); y = Math.round(y); this.r(x - 2 + (f > .3 ? -1 : 0), y - 5, 2, f > .3 ? 4 : 5, pa); this.r(x + (f < -.3 ? 1 : 0), y - 5, 2, f < -.3 ? 4 : 5, pa); this.r(x - 2, y - 11, 4, 6, sh); this.r(x - 2, y - 15, 4, 4, sk); this.dot(x + (d > 0 ? 1 : -2), y - 14, 'k'); this.r(x - 2, y - 16, 4, 1, o.hair ?? 'M');
    if (o.hat) { this.r(x - 4, y - 16, 8, 1, o.hat); this.r(x - 2, y - 18, 4, 2, o.hat); }
    if (o.arms === 'up') { this.r(x - 4, y - 15, 1, 5, sk); this.r(x + 3, y - 15, 1, 5, sk); } else if (o.arms === 'out') this.r(d > 0 ? x + 2 : x - 6, y - 10, 4, 1, sk); else { this.r(x - 3, y - 11, 1, 5, sk); this.r(x + 2, y - 11, 1, 5, sk); }
  }
  tomb(x: number, y: number, s = 1) { this.disc(x, y - 16 * s, 8 * s, 'x'); this.r(x - 8 * s, y - 16 * s, 16 * s, 16 * s, 'x'); this.r(x + 6 * s, y - 16 * s, 2 * s, 16 * s, 'X'); this.r(x - 5 * s, y - 15 * s, 9 * s, s, 'X'); this.r(x - 4 * s, y - 12 * s, 7 * s, s, 'X'); this.r(x - 5 * s, y - 9 * s, 9 * s, s, 'X'); }
  text(s: string, x: number, y: number, c: string, size = 8, align: CanvasTextAlign = 'center') { this.c.font = `${size}px VT323, monospace`; this.c.textAlign = align; this.c.textBaseline = 'alphabetic'; this.c.fillStyle = PAL[c] ?? c; this.c.fillText(s, Math.round(x), Math.round(y)); }
  smoke(x: number, y: number, t: number, c = 'x', n = 6) { for (let i = 0; i < n; i++) { const u = (t * .35 + i / n) % 1; this.c.globalAlpha = (1 - u) * .7; this.disc(x + Math.sin(u * 6 + i) * 3 + u * 8, y - u * 26, 1 + u * 3.5, c); } this.c.globalAlpha = 1; }
  fire(x: number, y: number, t: number, s = 1) { this.line(x - 7 * s, y, x + 6 * s, y - 2, 'm', 2); this.line(x + 6 * s, y, x - 6 * s, y - 2, 'M', 2); for (let i = -4; i <= 4; i++) { const h = (6 - Math.abs(i) * 1.1 + Math.sin(t * 9 + i * 2.3) * 2.2 + Math.sin(t * 15 + i) * 1.2) * s; if (h <= 0) continue; this.r(x + i * s, y - 1 - h * 1.6, s, h * 1.6, 'o'); this.r(x + i * s, y - 1 - h, s, h, 'y'); if (Math.abs(i) < 2) this.r(x + i * s, y - 1 - h * .5, s, h * .5, 'Y'); } const e = (t * .8) % 1; this.dot(x + Math.sin(t * 3) * 4, y - 12 - e * 22, 'o'); this.dot(x - 3 + Math.sin(t * 2.2) * 5, y - 10 - ((t * .6 + .4) % 1) * 26, 'y'); }
}
