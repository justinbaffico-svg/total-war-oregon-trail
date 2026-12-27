/** Caulk the minivan and float it. Dodge rocks, logs, couches and Kyles. Land on the right bank. */
import { RNG } from '@/core/rng';
import type { Game, Shell } from './arcade';
import { noise, rand } from './px';

export interface RiverOpts { seed?: number; seconds?: number; month?: number; /** launched from a trail event (no replay button) */ event?: boolean }
type Kind = 'rock' | 'log' | 'couch' | 'tuber' | 'whirl' | 'geese' | 'caulk' | 'cooler';
interface Thing { k: Kind; x: number; d: number; vx: number; vd: number; r: number; w: number; t: number; hit: boolean; c: string }
interface Lost { x: number; y: number; vx: number; t: number; c: string }
const DMG: Partial<Record<Kind, number>> = { rock: 17, log: 13, couch: 11, tuber: 7, geese: 8 };
const YELL: Partial<Record<Kind, string[]>> = { rock: ['ROCK', 'THAT WAS A ROCK', 'STILL A ROCK'], log: ['LOG', 'TIMBER'], couch: ["SOMEBODY'S COUCH", 'SECTIONAL', 'IT RECLINES'], tuber: ['KYLE!', 'HEY MAN', 'MY DRINK'], geese: ['HONK', 'HONK HONK'] };
const LOOT = ['2 sets of clothing', 'the good cooler', '31 pounds of jerky', 'one (1) flip-flop', 'the aux cord', 'the paper map', 'a box of spare lids', "somebody's retainer", 'the spare spare tire', 'the emergency kayak'];

export class River implements Game {
  over = false; hull = 100; x: number; dist = 0; time: number; things: Thing[] = []; coolers = 0; hits = 0; landed: 'clean' | 'rough' | 'sunk' | null = null; lost: string[] = [];
  private g; private rng: RNG; private vx = 0; private total: number; private nextRow = 150; private inv = 0; private seed: number; private bags: Lost[] = []; private bankT = 0; private sink = 0; private told = false; private winter: boolean; private tilt = 0; private lastGap = .5;
  constructor(private s: Shell, o: RiverOpts) { this.g = s.px; this.seed = o.seed ?? (Math.random() * 1e9) | 0; this.rng = new RNG(this.seed); this.time = this.total = o.seconds ?? 25; this.winter = o.month != null && (o.month <= 1 || o.month === 11); this.x = this.mid(0) - this.half(0) * .5; }
  get vy() { return this.g.h * .76; }
  private u() { return Math.min(1, 1 - this.time / this.total); }
  private speed() { return 68 + this.u() * 62; }
  mid(d: number) { const w = this.g.w, a = Math.max(0, Math.min(w * .16, w / 2 - this.half(d) - 10)); return w / 2 + (noise(d / 150, this.seed % 991) - .5) * 2 * a * Math.min(1, d / 200); }
  half(d: number) { const base = Math.min(82, this.g.w * .39), k = Math.min(1, d / 2400); return base * (1 - k * .24) + (noise(d / 90, (this.seed % 991) + 7) - .5) * 14; }
  private row() {
    const d = this.dist + this.vy + 30, u = this.u(), r = this.rng, m = this.mid(d), hw = this.half(d) - 6, lanes = 5; this.lastGap = Math.max(0, Math.min(1, this.lastGap + r.range(-.45, .45))); const gap = Math.round(this.lastGap * (lanes - 1)), n = u < .2 ? 1 : u < .55 ? r.int(1, 2) : r.chance(.35) ? 3 : 2, free = r.shuffle([0, 1, 2, 3, 4].filter(l => l !== gap));
    for (let i = 0; i < n; i++) {
      const x = m - hw + (free[i] + .5 + r.range(-.2, .2)) / lanes * hw * 2, k = r.weighted<[Kind, number]>([['rock', 4], ['log', 1 + u * 3], ['couch', 1.7], ['tuber', 2.2], ['whirl', u > .35 ? 1.1 : 0], ['geese', .8]], q => q[1])[0], big = r.range(.8, 1.25);
      this.things.push({ k, x, d: d + r.range(-12, 12), vx: k === 'log' ? r.range(-9, 9) : k === 'tuber' ? r.range(-12, 12) : k === 'geese' ? r.range(-8, 8) : 0, vd: k === 'log' ? 14 : k === 'couch' ? 18 : k === 'tuber' ? 24 : k === 'geese' ? 10 : 0, r: { rock: 8 * big, log: 4, couch: 7, tuber: 6, whirl: 15, geese: 6, caulk: 6, cooler: 6 }[k], w: k === 'log' ? 13 : k === 'couch' ? 10 : 0, t: r.range(0, 6), hit: false, c: r.pick(['h', 'y', 'o', 'L', 'P']) });
    }
    if (r.chance(.34)) this.things.push({ k: r.chance(this.hull < 60 ? .65 : .3) ? 'caulk' : 'cooler', x: m - hw + (gap + .5) / lanes * hw * 2, d, vx: 0, vd: 8, r: 6, w: 0, t: 0, hit: false, c: 'w' });
    this.nextRow = this.dist + 80 - u * 20;
  }
  private ouch(n: number, yell: string) { this.hull = Math.max(0, this.hull - n); this.s.shake(4 + n * .35); this.s.pop(this.x, this.vy - 24, yell, n > 12 ? 'o' : 'Y'); this.s.sfx(n > 12 ? 'hit' : 'splash', { vol: .8 }); this.s.sfx('splash', { vol: .5 }); this.s.puff(this.x, this.vy - 8, 18, 'wSs', 80, 40); if (n >= 7) { this.hits++; this.s.stop(.05); const left = LOOT.filter(l => !this.lost.includes(l)); if (left.length && this.rng.chance(.75)) { const l = this.rng.pick(left); this.lost.push(l); this.bags.push({ x: this.x, y: this.vy, vx: this.rng.range(-26, 26), t: 0, c: this.rng.pick(['r', 'm', 'G', 'P']) }); } } }
  update(dt: number) {
    const s = this.s, on = (...k: string[]) => k.some(q => s.keys.has(q));
    if (this.sink > 0) { this.sink += dt; if (this.sink > 1.5) this.over = true; if (this.rng.chance(dt * 20)) s.puff(this.x + this.rng.range(-8, 8), this.vy, 2, 'wS', 20, 20); return; }
    this.time -= dt; this.inv -= dt; let a = +on('d', 'ArrowRight') - +on('a', 'ArrowLeft'); if (s.pointer.down) a = Math.max(-1, Math.min(1, (s.pointer.x - this.x) / 14));
    const paddle = on('w', 'ArrowUp') ? 1.18 : on('s', 'ArrowDown') ? .8 : 1; this.dist += this.speed() * paddle * dt; this.vx += (a * 122 - this.vx) * Math.min(1, dt * 3.6); this.tilt += (this.vx / 122 * .3 - this.tilt) * Math.min(1, dt * 7); this.x += this.vx * dt;
    if (this.dist > this.nextRow && this.time > 2.6) this.row(); if (!this.told && this.time < 4.5) { this.told = true; s.banner('LAND ON THE RIGHT BANK'); s.sfx('horn', { vol: .5 }); }
    const m = this.mid(this.dist), hw = this.half(this.dist) - 9; if (Math.abs(this.x - m) > hw) { const side = Math.sign(this.x - m); this.x = m + side * hw; this.vx = -side * 40; if ((this.bankT -= dt) <= 0) { this.bankT = .5; if (!(this.time < 2.2 && side > 0)) this.ouch(4, this.rng.pick(['BANK', 'MUD', 'PROPERTY LINE'])); } } else this.bankT = 0;
    for (const o of this.things) {
      o.t += dt; o.d += o.vd * dt; o.x += o.vx * dt + (o.k === 'tuber' ? Math.sin(o.t * 2) * 10 * dt : 0); const om = this.mid(o.d), oh = this.half(o.d) - o.r - 4; if (Math.abs(o.x - om) > oh) { o.x = om + Math.sign(o.x - om) * oh; o.vx *= -1; }
      const y = this.vy - (o.d - this.dist), dx = this.x - o.x, dy = this.vy - 6 - y;
      if (o.k === 'whirl') { const d = Math.hypot(dx, dy); if (d < 34) { this.vx += -dx / Math.max(6, d) * 210 * dt * (1 - d / 40); if (d < 9 && !o.hit && this.inv <= 0) { o.hit = true; this.inv = .8; this.vx = this.rng.pick([-1, 1]) * 150; this.ouch(12, 'WHEEEE'); } } continue; }
      if (o.hit || Math.abs(dx) > o.r + o.w + 7 || Math.abs(dy) > o.r + 13) continue;
      if (o.k === 'caulk') { o.hit = true; o.d = -999; const b = Math.min(100, this.hull + 16) - this.hull; this.hull += b; s.pop(this.x, this.vy - 24, 'MORE CAULK', 'L'); s.sfx('build', { vol: .6 }); s.puff(this.x, this.vy - 8, 10, 'wW', 40); }
      else if (o.k === 'cooler') { o.hit = true; o.d = -999; this.coolers++; s.pop(this.x, this.vy - 24, 'FREE COOLER', 'y'); s.sfx('coin', { vol: .7 }); }
      else if (this.inv <= 0) { o.hit = true; this.inv = .7; this.vx += Math.sign(dx || 1) * 95; o.vx = -Math.sign(dx || 1) * 30; if (o.k === 'geese') s.sfx('goose'); if (o.k === 'couch' || o.k === 'tuber') s.sfx('honk', { vol: .3 }); this.ouch(DMG[o.k]!, this.rng.pick(YELL[o.k]!)); }
    }
    this.things = this.things.filter(o => o.d > this.dist - 60); for (const b of this.bags) { b.t += dt; b.x += b.vx * dt; b.y += this.speed() * .55 * dt; } this.bags = this.bags.filter(b => b.y < this.g.h + 10);
    if (this.hull < 55 && this.rng.chance(dt * (60 - this.hull) * .25)) s.puff(this.x + this.rng.range(-6, 6), this.vy - 6, 1, 'S', 16, 34);
    if (this.hull <= 0) { this.sink = .01; this.landed = 'sunk'; s.sfx('explosion', { vol: .5 }); s.banner('THE MINIVAN IS NOW A SUBMARINE'); return; }
    if (this.time <= 0) { this.time = 0; const right = this.x - m > hw * .3; this.landed = right ? 'clean' : 'rough'; if (!right) this.ouch(10, 'WRONG BANK'); else s.sfx('crowdCheer', { vol: .6 }); this.over = true; }
  }
  private van(x: number, y: number) {
    const g = this.g, c = g.c, t = this.s.time, bob = Math.sin(t * 4) * .8, k = this.sink > 0 ? Math.max(0, 1 - this.sink / 1.4) : 1; if (k <= 0) return; if (this.inv > 0 && (t * 14 | 0) % 2 && !this.sink) c.globalAlpha = .55;
    c.save(); c.translate(Math.round(x), Math.round(y + bob)); c.rotate(this.tilt + (this.sink ? this.sink * 2 : 0)); c.scale(k, k); const R = (a: number, b: number, w: number, h: number, p: string) => g.r(a, b, w, h, p);
    R(-11, -16, 22, 1, 'w'); R(-12, -14, 2, 26, 'S'); R(10, -14, 2, 26, 'S'); R(-9, -20, 18, 36, 'k'); R(-8, -21, 16, 36, 'x'); R(-7, -20, 14, 6, 'W'); R(-7, -14, 14, 3, 'b'); R(-7, -14, 4, 1, 's'); R(-7, -21, 3, 2, 'Y'); R(4, -21, 3, 2, 'Y');
    for (let i = 0; i < 22; i++) { const q = 7 + Math.round(Math.sin(i / 21 * Math.PI) * 1.6); R(-q, -10 + i, q * 2, 1, i % 6 === 3 ? 'n' : 'w'); R(q - 3, -10 + i, 3, 1, i % 6 === 3 ? 'm' : 'N'); } R(-7, 12, 14, 2, 'X'); R(-7, 13, 3, 2, 'r'); R(4, 13, 3, 2, 'r');
    const p = Math.sin(t * 7) * 4; R(-16, -4 + p, 6, 2, 'm'); R(-18, -6 + p, 3, 5, 'n'); R(10, -4 - p, 6, 2, 'm'); R(15, -6 - p, 3, 5, 'n'); if (this.hull < 40) R(-3, -3, 7, 2, 'k'); if (this.hull < 70) R(-5, 6, 4, 2, 'k'); c.restore(); c.globalAlpha = 1;
  }
  private thing(o: Thing, y: number) {
    const g = this.g, t = this.s.time + o.t, b = Math.sin(t * 3) * 1; const x = o.x;
    switch (o.k) {
      case 'rock': g.oval(x, y + o.r * .5, o.r + 4 + Math.sin(t * 5), o.r * .5, 'S'); g.rock(x, y + o.r * .6, o.r); for (let i = 0; i < 3; i++) g.r(x - o.r + i * o.r * .8, y + o.r + 2 + i % 2 * 2, 4, 1, 'w'); break;
      case 'log': g.r(x - 15, y - 3 + b, 30, 7, 'M'); g.r(x - 15, y - 3 + b, 30, 2, 'n'); g.r(x - 15, y - 1 + b, 30, 3, 'm'); g.disc(x + 15, y + b, 3, 'N'); g.r(x - 6, y - 6 + b, 2, 3, 'm'); g.r(x - 17, y + 4 + b, 34, 1, 'w'); break;
      case 'couch': g.r(x - 13, y - 8 + b, 26, 6, 'm'); g.r(x - 13, y - 3 + b, 26, 7, 'o'); g.r(x - 13, y - 6 + b, 4, 10, 'n'); g.r(x + 9, y - 6 + b, 4, 10, 'n'); g.r(x - 1, y - 3 + b, 1, 6, 'm'); g.r(x - 15, y + 4 + b, 30, 1, 'w'); if (o.c === 'h' || o.c === 'y') { g.person(x + 4, y + 1 + b, { shirt: 'B', arms: o.hit ? 'up' : 'down' }); } else { g.r(x - 6, y - 6 + b, 5, 3, 'k'); g.r(x - 2, y - 8 + b, 3, 3, 'k'); g.dot(x, y - 9 + b, 'k'); } break;
      case 'tuber': g.disc(x, y + b, 8, 'k'); g.disc(x, y + b, 7, o.c); g.disc(x, y + b, 3, 's'); g.r(x - 3, y - 3 + b, 6, 6, 'N'); g.r(x - 2, y - 6 + b, 5, 4, 'N'); g.r(x - 2, y - 7 + b, 5, 2, 'M'); g.r(x - 2, y - 5 + b, 5, 1, 'k'); g.r(x + 5, y - 5 + b - (o.hit ? 6 : 0), 2, 4, 'r'); break;
      case 'whirl': g.oval(x, y, 18, 12, 'b'); g.oval(x, y, 14, 9, 'B'); for (let i = 0; i < 44; i++) { const a = i * .42 + t * 5, r = i * .42; g.r(x + Math.cos(a) * r, y + Math.sin(a) * r * .7, 3, 1, i % 4 ? 'S' : 'w'); } g.oval(x, y, 4, 3, 'b'); g.oval(x, y, 2, 1, 'k'); break;
      case 'geese': for (let i = 0; i < 3; i++) g.beast('goose', x - 8 + i * 8, y + 7 + b + (i % 2) * 3, o.vx < 0 ? -1 : 1, 0, { scale: i ? .7 : 1 }); break;
      case 'caulk': g.disc(x, y + b, 8 + Math.sin(t * 4), 'S'); g.r(x - 2, y - 7 + b, 5, 12, 'w'); g.r(x - 2, y - 3 + b, 5, 3, 'r'); g.r(x, y - 10 + b, 1, 3, 'y'); break;
      case 'cooler': g.disc(x, y + b, 8 + Math.sin(t * 4), 'S'); g.r(x - 6, y - 4 + b, 12, 8, 'r'); g.r(x - 6, y - 5 + b, 12, 3, 'w'); g.r(x - 3, y - 7 + b, 6, 1, 'x'); break;
    }
  }
  draw() {
    const g = this.g, { w, h } = g, t = this.s.time, bank = this.winter ? 'w' : 'l', dark = this.winter ? 'W' : 'G', sand = this.winter ? 'S' : 'N', seed = this.seed % 997; g.r(0, 0, w, h, 'B');
    const D = Math.floor(this.dist);
    for (let y = 0; y < h; y += 5) { const k = Math.floor((D * .55 + (h - y)) / 5); for (let i = 0; i < 4; i++) { const x = noise(k * 7.3 + i * 13.1, seed + i) * w; g.r(x, y + ((D * .55) % 5), 4 + noise(k + i * 3, 5) * 9, 1, (k + i) % 5 ? 's' : 'S'); } }
    for (let y = 0; y < h; y++) { const d = this.dist + this.vy - y, m = this.mid(d), q = this.half(d), l = Math.round(m - q), r = Math.round(m + q), f = Math.sin(d * .2 + t * 3) * 1.2; g.r(0, y, l, 1, bank); g.r(r, y, w - r, 1, bank); g.r(l - 5, y, 5, 1, sand); g.r(r, y, 5, 1, sand); g.r(l, y, 2 + f, 1, 'w'); g.r(r - 2 - f, y, 2 + f, 1, 'w'); g.r(l + 3 + f, y, 3, 1, 's'); g.r(r - 6 - f, y, 3, 1, 's'); if ((Math.floor(d) % 7) === 0) { g.r(noise(Math.floor(d) * .7, seed) * Math.max(0, l - 8), y, 3, 1, dark); g.r(r + 7 + noise(Math.floor(d) * .7, seed + 1) * (w - r), y, 3, 1, dark); } }
    const ground: { y: number; f: () => void }[] = [], gapD = 15, s0 = Math.floor((this.dist + this.vy - h - 40) / gapD), s1 = Math.ceil((this.dist + this.vy + 40) / gapD);
    for (let i = s0; i <= s1; i++) for (const sd of [0, 1]) for (let j = 0; j < 2; j++) {
      const d = (i + rand(i, seed + sd * 7 + j) * .8) * gapD, y = this.vy - (d - this.dist), n = rand(i * 2 + j, seed + 20 + sd), q = rand(i * 2 + j, seed + 40 + sd), dir = sd ? 1 : -1, edge = this.mid(d) + dir * this.half(d), room = sd ? w - edge : edge, x = edge + dir * (12 + q * Math.max(20, room)); if (x < -10 || x > w + 10) continue;
      ground.push({ y, f: () => { if (n > .955) { g.tri(x, y - 13, 22, 13, 'oPrB'[q * 4 | 0]); g.r(x - 1, y - 6, 3, 6, 'k'); } else if (n > .93) g.fire(x, y, this.s.time + q * 9, .8); else if (n < .05) g.person(x, y, { shirt: 'royB'[i & 3], hat: q > .5 ? 'M' : undefined, arms: 'up', dir: -dir }); else if (n < .075) g.beast('deer', x, y, -dir, 0); else if (n < .1) g.beast('bear', x, y, -dir, 0); else if (n < .2) g.rock(x, y, 4 + q * 5); else if (n < .34 && !this.winter) g.round(x, y, 6 + q * 4); else if (n < .84) g.fir(x, y, 18 + q * 18, 'g', this.winter ? 'w' : 'G', this.winter); } });
    }
    if (this.time < 4) { const d = this.dist + this.time * this.speed(), y = this.vy - (d - this.dist) - 8, x = this.mid(d) + this.half(d); ground.push({ y: y + 6, f: () => { g.r(x - 30, y - 4, 44, 14, 'm'); for (let i = 0; i < 44; i += 6) g.r(x - 30 + i, y - 4, 1, 14, 'M'); g.r(x - 30, y + 10, 2, 5, 'M'); g.r(x - 12, y + 10, 2, 5, 'M'); g.r(x - 6, y - 30, 2, 26, 'M'); g.r(x - 26, y - 36, 42, 13, 'g'); g.text('LANDING', x - 5, y - 26, 'w', 11); g.person(x + 4, y + 4, { shirt: 'o', hat: 'M', arms: 'up', dir: -1 }); } }); }
    for (const o of this.things) { const y = this.vy - (o.d - this.dist); if (y > -30 && y < h + 30) o.k === 'whirl' ? this.thing(o, y) : ground.push({ y, f: () => this.thing(o, y) }); }
    for (const b of this.bags) ground.push({ y: b.y, f: () => { g.r(b.x - 4, b.y - 3, 8, 6, b.c); g.r(b.x - 1, b.y - 5, 3, 2, 'k'); g.r(b.x - 6, b.y + 3, 12, 1, 'w'); } });
    ground.push({ y: this.vy + 4, f: () => { for (let i = 0; i < 6; i++) { const y = this.vy + 16 + i * 5; g.r(this.x - 8 - i * 1.6, y, 3, 1, 'S'); g.r(this.x + 6 + i * 1.6, y, 3, 1, 'S'); } this.van(this.x, this.vy); } });
    ground.sort((a, b) => a.y - b.y); for (const q of ground) q.f(); this.s.drawFx();
  }
  hud(): [string, string, string] { const n = Math.ceil(this.hull / 10); return [`Caulk ${'█'.repeat(n)}${'░'.repeat(10 - n)}`, this.coolers ? `Coolers ${this.coolers}` : '', `0:${String(Math.max(0, Math.ceil(this.time))).padStart(2, '0')}`]; }
  get score() { return this.landed === 'sunk' ? Math.min(.15, .15 * this.u()) : Math.max(0, Math.min(1, this.hull / 100 * .82 + Math.min(.12, this.coolers * .04) + (this.landed === 'clean' ? .06 : 0))); }
  end() {
    const l = this.lost.length > 5 ? [...this.lost.slice(0, 4), `${this.lost.length - 4} other things nobody will admit to packing`] : this.lost, list = l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0] ?? '';
    const lines = this.landed === 'sunk' ? ['The minivan tipped over while floating. Technically it was never a boat. It was a dream, and eleven tubes of caulk.'] : this.landed === 'clean' ? [this.hits ? 'You had some trouble, but you made it to the other side.' : 'You floated a minivan across a river without touching one single thing. Nobody at home will believe you.'] : ['You made it to the bank. It was the bank you started from. You carried the minivan around, and no one will speak of it.'];
    if (list) lines.push(`Lost to the river: ${list}.`); if (this.coolers) lines.push(`Coolers rescued: ${this.coolers}. None of them are yours. All of them are yours.`); lines.push(`Caulk remaining: ${Math.round(this.hull)}%.`);
    return { title: this.landed === 'sunk' ? 'It Did Not Float' : this.landed === 'clean' ? 'You Have Crossed the River' : 'You Have Crossed Some of the River', lines };
  }
}
