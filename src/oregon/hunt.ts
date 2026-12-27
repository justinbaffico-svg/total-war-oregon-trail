/** The hunting minigame. You can carry 100 pounds. You will shoot more than 100 pounds. */
import type { Biome } from '@/core/types';
import { RNG } from '@/core/rng';
import type { Game, Shell } from './arcade';
import { BEASTS, type BeastId } from './px';

export interface HuntOpts { seed?: number; month?: number; biome?: Biome; seconds?: number; ammo?: number; /** launched from a trail event (no replay button) */ event?: boolean }
type Kind = Exclude<BeastId, 'raccoon'>;
interface Spec { lbs: number; hp: number; walk: number; run: number; shy: number; name: string; many: string }
const SPEC: Record<Kind, Spec> = {
  rabbit: { lbs: 4, hp: 1, walk: 30, run: 76, shy: 34, name: 'rabbit', many: 'rabbits' }, jackalope: { lbs: 7, hp: 1, walk: 70, run: 104, shy: 60, name: 'jackalope (alleged)', many: 'jackalopes (alleged)' },
  deer: { lbs: 140, hp: 1, walk: 27, run: 90, shy: 52, name: 'deer', many: 'deer' }, elk: { lbs: 520, hp: 2, walk: 23, run: 72, shy: 44, name: 'elk', many: 'elk' },
  bison: { lbs: 1100, hp: 4, walk: 18, run: 84, shy: 20, name: 'bison', many: 'bison' }, bear: { lbs: 460, hp: 3, walk: 22, run: 68, shy: 58, name: 'bear', many: 'bears' },
  goose: { lbs: 12, hp: 1, walk: 18, run: 78, shy: 26, name: 'goose', many: 'geese' }, sasquatch: { lbs: 0, hp: 99, walk: 15, run: 46, shy: 0, name: 'sasquatch', many: 'sasquatches' },
};
type State = 'walk' | 'graze' | 'flee' | 'charge' | 'stampede' | 'dead' | 'wave';
interface Animal { k: Kind; x: number; y: number; vx: number; vy: number; dir: number; st: State; t: number; hp: number; ph: number; flash: number; gone?: boolean; zig: number }
interface Obst { k: 'tree' | 'fir' | 'cactus' | 'rock' | 'car' | 'couch' | 'sign'; x: number; y: number; rx: number; h: number; c: string }
interface Shot { x: number; y: number; vx: number; vy: number; t: number }
type Ground = 'snow' | 'sand' | 'grass' | 'forest' | 'prairie';
const CARRY = 100;

export class Hunt implements Game {
  over = false; pounds = 0; kills: Partial<Record<Kind, number>> = {}; time: number; ammo: number; shots = 0; x: number; y: number; animals: Animal[] = []; stun = 0;
  private g; private rng: RNG; private obst: Obst[] = []; private bullets: Shot[] = []; private dir = 1; private ax = 1; private ay = 0; private ph = 0; private cool = 0; private flash = 0; private spawn = .6; private total: number; private ground: Ground; private month: number;
  private heavy = false; private stampeded = false; private squatch: number; private streak = 0; private streakT = 0; private outT = 0; private safe = 0; private why = 'time'; private seed: number; private tufts: { x: number; y: number }[] = [];
  constructor(private s: Shell, o: HuntOpts) {
    this.g = s.px; this.seed = o.seed ?? (Math.random() * 1e9) | 0; this.rng = new RNG(this.seed); this.month = o.month ?? this.rng.int(0, 11); this.time = this.total = o.seconds ?? 45; this.ammo = o.ammo ?? 24;
    const winter = this.month <= 1 || this.month === 11, b = o.biome;
    this.ground = b === 'desert' || b === 'playa' || b === 'redrock' ? 'sand' : winter ? 'snow' : b === 'forest' || b === 'rainforest' || b === 'alpine' ? 'forest' : b === 'plains' || b === 'sagebrush' || b === 'farmland' ? 'prairie' : b ? 'grass' : this.rng.pick(['grass', 'sand', 'forest', 'prairie'] as Ground[]);
    this.x = this.g.w / 2; this.y = this.g.h * .66; this.squatch = this.rng.chance(.4) ? this.total * this.rng.range(.3, .65) : -1; this.layout();
  }
  get top() { return Math.round(this.g.h * .25); }
  private layout() {
    const { w, h } = this.g, r = this.rng, kinds: Obst['k'][] = this.ground === 'sand' ? ['cactus', 'cactus', 'rock', 'cactus', 'rock'] : this.ground === 'prairie' ? ['tree', 'rock', 'rock', 'sign'] : ['fir', 'fir', 'tree', 'rock', 'fir'];
    this.obst = []; this.tufts = Array.from({ length: Math.round(w * h / 900) }, () => ({ x: r.range(0, w), y: r.range(this.top + 6, h) }));
    const add = (k: Obst['k']) => { for (let i = 0; i < 24; i++) { const rx = { tree: 5, fir: 5, cactus: 4, rock: 7, car: 15, couch: 11, sign: 4 }[k], x = r.range(18, w - 18), y = r.range(this.top + 14, h - 10); if (Math.hypot(x - this.x, y - this.y) < 34 || this.obst.some(q => Math.hypot(q.x - x, (q.y - y) * 1.5) < q.rx + rx + 13)) continue; this.obst.push({ k, x, y, rx, h: { tree: 26, fir: 32, cactus: 22, rock: 9, car: 13, couch: 10, sign: 16 }[k], c: r.pick(['r', 'B', 'G', 'P', 'o']) }); return; } };
    add('car'); add('couch'); if (r.chance(.6)) add('car'); const n = Math.round(w * h / 9500); for (let i = 0; i < n; i++) add(r.pick(kinds)); this.obst.sort((a, b) => a.y - b.y);
  }
  resize() { this.x = this.g.w / 2; this.y = this.g.h * .66; this.layout(); }
  private box(a: Animal) { const b = BEASTS[a.k]; return { cx: a.x, cy: a.y - b.h / 2, rx: b.w / 2, ry: b.h / 2 }; }
  private add(k: Kind, x: number, y: number, dir: number, st: State = 'walk') { const sp = SPEC[k]; this.animals.push({ k, x, y, dir, vx: dir * (st === 'stampede' ? sp.run : sp.walk), vy: 0, st, t: this.rng.range(.8, 3), hp: sp.hp, ph: this.rng.next() + .01, flash: 0, zig: this.rng.range(0, 6) }); }
  private director(dt: number) {
    const u = 1 - this.time / this.total, r = this.rng, live = this.animals.filter(a => a.st !== 'dead').length, flock = this.animals.some(a => a.k === 'goose' && a.st !== 'dead');
    if (this.squatch > 0 && this.total - this.time > this.squatch) { this.squatch = -1; const d = r.chance(.5) ? 1 : -1; this.add('sasquatch', d > 0 ? -14 : this.g.w + 14, this.top + 12, d); }
    if (!this.stampeded && u > .58) { this.stampeded = true; const d = r.chance(.5) ? 1 : -1, y = r.range(this.top + 34, this.g.h - 22); for (let i = 0; i < 6; i++) this.add('bison', (d > 0 ? -20 : this.g.w + 20) - d * i * 26, y + ((i % 3) - 1) * 13, d, 'stampede'); this.s.banner('STAMPEDE'); this.s.sfx('charge', { vol: .8 }); }
    if ((this.spawn -= dt) > 0 || live > 5 + u * 6) return; this.spawn = r.range(.9, 1.7) * (1 - u * .45);
    const d = r.chance(.5) ? 1 : -1, x = d > 0 ? -16 : this.g.w + 16, y = r.range(this.top + 20, this.g.h - 8), winter = this.ground === 'snow', sand = this.ground === 'sand';
    const k = r.weighted<[Kind, number]>([['rabbit', 5 - u * 2], ['deer', 4], ['elk', sand ? .3 : 1 + u * 1.5], ['bison', u < .15 ? .2 : sand ? .4 : 1.1], ['bear', u < .22 || winter ? 0 : sand ? .3 : 1.1 + u], ['goose', u < .12 || flock ? 0 : 1.1 + u * .8], ['jackalope', .5 + u * .8 + (sand ? .8 : 0)]], q => q[1])[0];
    if (k === 'goose') { const n = r.int(3, 5); for (let i = 0; i < n; i++) this.add('goose', x - d * i * 11, Math.min(this.g.h - 4, y + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 7), d); } else this.add(k, x, y, d);
  }
  tap(x: number, y: number) { const dx = x - this.x, dy = y - (this.y - 9), m = Math.hypot(dx, dy) || 1; this.ax = dx / m; this.ay = dy / m; this.fire(); }
  private assist() {
    let best: Animal | null = null, bd = .42; for (const a of this.animals) { if (a.st === 'dead') continue; const b = this.box(a), dx = b.cx - this.x, dy = b.cy - (this.y - 9), m = Math.hypot(dx, dy) || 1, ang = Math.acos(Math.max(-1, Math.min(1, (dx * this.ax + dy * this.ay) / m))) + m / 2600; if (ang < bd) { bd = ang; best = a; } }
    if (best) { const b = this.box(best), dx = b.cx - this.x, dy = b.cy - (this.y - 9), m = Math.hypot(dx, dy) || 1; return [dx / m, dy / m]; } return [this.ax, this.ay];
  }
  private fire(dx = this.ax, dy = this.ay) {
    if (this.cool > 0 || this.stun > 0 || this.over) return; if (this.ammo <= 0) { this.s.sfx('click'); this.s.pop(this.x, this.y - 22, 'click', 'x'); this.cool = .3; return; }
    this.ammo--; this.shots++; this.cool = .3; this.flash = .07; this.dir = dx < 0 ? -1 : 1; const gx = this.x + dx * 10, gy = this.y - 9 + dy * 8; this.bullets.push({ x: gx, y: gy, vx: dx * 430, vy: dy * 430, t: 0 });
    this.s.sfx('gun', { vol: .7, rate: this.rng.range(.92, 1.1), pan: this.x / this.g.w * 2 - 1 }); this.s.shake(3); this.s.puff(gx, gy, 5, 'yYw', 34, 4); this.x -= dx * 1.5;
    for (const a of this.animals) if (a.st === 'walk' || a.st === 'graze') if (Math.hypot(a.x - this.x, a.y - this.y) < 95 && a.k !== 'bison' && a.k !== 'sasquatch' && a.k !== 'goose') this.scare(a);
  }
  private scare(a: Animal) { const sp = SPEC[a.k]; if (a.k === 'bear') { a.st = 'charge'; return; } const dx = a.x - this.x, dy = a.y - this.y, m = Math.hypot(dx, dy) || 1; a.st = 'flee'; a.vx = (dx / m || a.dir) * sp.run; a.vy = dy / m * sp.run * .5; if (Math.abs(a.vx) < sp.run * .5) a.vx = Math.sign(a.vx || a.dir) * sp.run * .6; a.dir = a.vx < 0 ? -1 : 1; }
  private hit(a: Animal) {
    const sp = SPEC[a.k], b = this.box(a); if (a.k === 'sasquatch') { if (a.st === 'wave') return; a.st = 'wave'; a.t = 1.6; this.ammo += 6; this.s.pop(a.x, a.y - 34, 'HE CAUGHT IT', 'Y'); this.s.sfx('bell', { vol: .5 }); setTimeout(() => { if (!this.over) this.s.pop(this.x, this.y - 26, '+6 BULLETS. HE IS SORRY', 'L'); }, 900); return; }
    a.hp--; a.flash = .09; const fluff = a.k === 'goose' ? 'wWkm' : a.k === 'rabbit' || a.k === 'jackalope' ? 'wNn' : 'nmN'; this.s.puff(b.cx, b.cy, a.k === 'goose' ? 16 : 9, fluff, 46);
    if (a.hp > 0) { this.s.sfx('hit', { vol: .6 }); if (a.k === 'bison' || a.k === 'bear') a.st = 'charge'; else this.scare(a); return; }
    a.st = 'dead'; a.t = 0; a.vx = a.vy = 0; this.pounds += sp.lbs; this.kills[a.k] = (this.kills[a.k] ?? 0) + 1; this.streak = this.streakT > 0 ? this.streak + 1 : 1; this.streakT = 2.2; this.s.stop(sp.lbs > 300 ? .09 : .045); this.s.shake(sp.lbs > 300 ? 7 : 4); this.s.sfx(a.k === 'goose' ? 'goose' : 'splat', { vol: .7 }); this.s.pop(a.x, b.cy - b.ry - 2, `+${sp.lbs.toLocaleString('en-US')} LBS`, 'Y');
    if (this.streak >= 2) this.s.pop(this.x, this.y - 22, ['DOUBLE', 'TRIPLE', 'TOO MUCH MEAT', 'SIR'][Math.min(3, this.streak - 2)], 'h');
    if (a.k === 'jackalope') { this.ammo += 3; this.s.pop(a.x, b.cy + 8, '+3 BULLETS', 'L'); }
    if (a.k === 'goose') { let mad = 0; for (const q of this.animals) if (q.k === 'goose' && q.st !== 'dead') { q.st = 'charge'; mad++; } if (mad) { this.s.banner('THE GEESE SAW THAT'); this.s.sfx('goose', { rate: .8 }); } }
    if (!this.heavy && this.pounds > CARRY) { this.heavy = true; this.s.banner('YOU CAN ONLY CARRY 100 LBS'); }
  }
  private hurt(a: Animal, secs: number, line: string) { if (this.safe > 0) return; this.stun = a.k === 'goose' ? .35 : 1; this.safe = this.stun + .9; this.time = Math.max(0, this.time - secs); this.s.shake(9); this.s.sfx(a.k === 'goose' ? 'goose' : 'hit', { vol: .9 }); this.s.pop(this.x, this.y - 24, line, 'o'); this.s.pop(this.x, this.y - 12, `−${secs} SEC`, 'o'); this.s.puff(this.x, this.y - 6, 14, 'NnWw', 60); this.x += Math.sign(this.x - a.x || 1) * 12; }
  update(dt: number) {
    const { w, h } = this.g, K = this.s.keys, on = (...k: string[]) => k.some(q => K.has(q)), s = this.s; this.time -= dt; this.cool -= dt; this.flash -= dt; this.streakT -= dt; this.safe -= dt;
    if (this.stun > 0) this.stun -= dt; else {
      let mx = +on('d', 'ArrowRight') - +on('a', 'ArrowLeft') + s.stick.x, my = +on('s', 'ArrowDown') - +on('w', 'ArrowUp') + s.stick.y; const m = Math.hypot(mx, my);
      if (m > .15) { if (m > 1) { mx /= m; my /= m; } this.x += mx * 64 * dt; this.y += my * 50 * dt; this.ph += dt * 2.4; if (Math.abs(mx) > .1) this.dir = mx < 0 ? -1 : 1; if (s.time - s.pointer.seen > 1.2 || s.pointer.touch) { this.ax = mx / Math.max(m > 1 ? 1 : m, .01); this.ay = my / Math.max(m > 1 ? 1 : m, .01); const q = Math.hypot(this.ax, this.ay) || 1; this.ax /= q; this.ay /= q; } } else this.ph = 0;
      if (!s.pointer.touch && s.time - s.pointer.seen < 1.2) { const dx = s.pointer.x - this.x, dy = s.pointer.y - (this.y - 9), q = Math.hypot(dx, dy) || 1; this.ax = dx / q; this.ay = dy / q; this.dir = dx < 0 ? -1 : 1; if (s.pointer.down) this.fire(); }
      if (on(' ')) { const [dx, dy] = this.assist(); this.fire(dx, dy); }
    }
    this.x = Math.max(7, Math.min(w - 7, this.x)); this.y = Math.max(this.top + 12, Math.min(h - 3, this.y));
    for (const q of this.obst) { const dx = (this.x - q.x) / (q.rx + 3), dy = (this.y - q.y) / 5, m = Math.hypot(dx, dy); if (m < 1 && m > 0) { this.x = q.x + dx / m * (q.rx + 3); this.y = q.y + dy / m * 5; } }
    this.director(dt);
    for (const a of this.animals) {
      const sp = SPEC[a.k]; a.t -= dt; a.flash -= dt; const dx = this.x - a.x, dy = this.y - a.y, d = Math.hypot(dx, dy) || 1;
      if (a.st === 'dead') continue; if (a.st === 'wave') { if (a.t <= 0) { a.st = 'walk'; a.vx = a.dir * sp.run; a.t = 99; } continue; }
      if (a.st === 'graze') { if (a.t <= 0) { a.st = 'walk'; a.t = this.rng.range(1.5, 4); } } else if (a.st === 'walk') { a.x += a.vx * dt; a.y += Math.sin(a.zig += dt) * 3 * dt; if (a.t <= 0 && a.k !== 'sasquatch' && a.k !== 'jackalope' && a.x > w * .16 && a.x < w * .84) { a.st = 'graze'; a.t = this.rng.range(.8, 2.6); } }
      if (a.k === 'jackalope') a.y += Math.sin(a.zig += dt * 7) * 60 * dt;
      if ((a.st === 'walk' || a.st === 'graze') && d < sp.shy && sp.shy) { if (a.k === 'bison') { a.st = 'charge'; } else if (a.k === 'goose') { a.st = 'charge'; this.s.sfx('goose', { vol: .5 }); } else { this.scare(a); if (a.k === 'bear') this.s.pop(a.x, a.y - 22, 'BEAR', 'o'); } }
      if (a.st === 'flee') { a.x += a.vx * dt; a.y += a.vy * dt; if (a.y < this.top + 14 || a.y > h - 3) a.vy *= -1; }
      if (a.st === 'stampede') { a.x += a.vx * dt; if (this.rng.chance(dt * 14)) this.s.puff(a.x - a.dir * 12, a.y, 1, 'nN', 14, 12); }
      if (a.st === 'charge') { const v = sp.run * (a.k === 'goose' ? 1 : .95); a.vx += (dx / d * v - a.vx) * Math.min(1, dt * (a.k === 'bison' ? 1.3 : 3.2)); a.vy += (dy / d * v - a.vy) * Math.min(1, dt * (a.k === 'bison' ? 1.3 : 3.2)); a.x += a.vx * dt; a.y += a.vy * dt; if (Math.abs(a.vx) > 6) a.dir = a.vx < 0 ? -1 : 1; }
      a.ph += dt * (a.st === 'walk' ? 1.3 : a.st === 'graze' ? 0 : 3.4);
      const rx = BEASTS[a.k].w / 2; if ((a.st === 'charge' || a.st === 'stampede') && Math.abs(dx) < rx + 1 && Math.abs(dy) < 8) { if (a.k === 'goose') { this.hurt(a, 1, this.rng.pick(['HONK', 'PECKED', 'SHAME'])); a.vx = -dx / d * 90; a.vy = -dy / d * 60; } else this.hurt(a, 3, a.k === 'bear' ? 'MAULED' : 'TRAMPLED'); }
      if (a.x < -40 - (a.st === 'stampede' ? 170 : 0) || a.x > w + 40 + (a.st === 'stampede' ? 170 : 0)) a.gone = true;
      a.y = Math.max(this.top + (a.k === 'sasquatch' ? 10 : 14), Math.min(h - 2, a.y));
    }
    const pad = s.pointer.touch ? 5 : 2;
    for (const b of this.bullets) for (let i = 0; i < 4 && b.t < 9; i++) {
      b.x += b.vx * dt / 4; b.y += b.vy * dt / 4; b.t += dt / 4; if (b.x < -8 || b.x > w + 8 || b.y < this.top - 26 || b.y > h + 8) { b.t = 9; break; }
      for (const q of this.obst) if (Math.abs(b.x - q.x) < q.rx * .8 && b.y < q.y + 1 && b.y > q.y - q.h && Math.abs(q.y - this.y) > 1) { b.t = 9; this.s.puff(b.x, b.y, 6, q.k === 'car' ? 'wyx' : q.k === 'couch' ? 'wW' : 'mnG', 30); this.s.sfx(q.k === 'car' ? 'glass' : 'block', { vol: .3 }); if (q.k === 'car') this.s.pop(q.x, q.y - 14, this.rng.pick(['DEDUCTIBLE', 'BONK', 'SORRY']), 'x'); break; }
      if (b.t >= 9) break; for (const a of this.animals) { if (a.st === 'dead') continue; const e = this.box(a); if (((b.x - e.cx) / (e.rx + pad)) ** 2 + ((b.y - e.cy) / (e.ry + pad)) ** 2 < 1) { b.t = 9; this.hit(a); break; } }
    }
    this.bullets = this.bullets.filter(b => b.t < 9); this.animals = this.animals.filter(a => !a.gone);
    if (this.ammo <= 0) { this.outT += dt; if (this.outT > 2.2) { this.over = true; this.why = 'ammo'; } } else this.outT = 0;
    if (this.time <= 0) { this.time = 0; this.over = true; }
  }
  private obstacle(q: Obst) {
    const g = this.g, snow = this.ground === 'snow'; g.c.globalAlpha = .25; g.oval(q.x + 2, q.y, q.rx + 3, 3, 'k'); g.c.globalAlpha = 1;
    if (q.k === 'fir') g.fir(q.x, q.y, 34, 'g', 'G', snow); else if (q.k === 'tree') snow ? g.fir(q.x, q.y, 28, 'g', 'G', true) : this.ground === 'forest' ? g.round(q.x, q.y, 9, 'g', 'k') : g.round(q.x, q.y, 9); else if (q.k === 'cactus') g.cactus(q.x - 1, q.y, 22); else if (q.k === 'rock') g.rock(q.x, q.y, 8);
    else if (q.k === 'sign') { g.r(q.x, q.y - 14, 2, 14, 'M'); g.r(q.x - 9, q.y - 19, 20, 8, 'm'); g.text('NO', q.x + 1, q.y - 12, 'w', 9); }
    else if (q.k === 'couch') { const x = q.x - 14, y = q.y; g.r(x + 1, y - 2, 3, 3, 'k'); g.r(x + 24, y - 2, 3, 3, 'k'); g.r(x + 2, y - 15, 24, 9, 'p'); g.r(x + 3, y - 14, 10, 7, 'P'); g.r(x + 15, y - 14, 10, 7, 'P'); g.r(x + 3, y - 14, 10, 1, 'h'); g.r(x + 15, y - 14, 10, 1, 'h'); g.r(x + 3, y - 7, 22, 6, 'p'); g.r(x + 4, y - 7, 9, 2, 'h'); g.r(x + 15, y - 7, 9, 2, 'h'); g.r(x, y - 10, 4, 9, 'P'); g.r(x + 24, y - 10, 4, 9, 'P'); g.r(x, y - 10, 4, 1, 'h'); g.r(x + 24, y - 10, 4, 1, 'h'); }
    else { const x = q.x - 16, y = q.y; g.r(x, y - 8, 32, 6, q.c); g.r(x + 6, y - 14, 18, 7, q.c); g.r(x + 8, y - 12, 6, 5, 'k'); g.r(x + 16, y - 12, 6, 5, 'k'); g.r(x + 9, y - 12, 2, 2, 's'); g.disc(x + 7, y - 2, 3, 'k'); g.r(x + 22, y - 2, 6, 2, 'X'); g.r(x + 13, y - 7, 5, 3, 'm'); g.r(x + 28, y - 7, 3, 2, 'Y'); for (let i = 0; i < 5; i++) g.line(x + i * 8, y + 1, x + i * 8 + (i % 2 ? 1 : -1), y - 4, 'G'); if (snow) g.r(x + 6, y - 15, 18, 2, 'w'); }
  }
  private hunter() {
    const g = this.g, { x, y } = this; if (this.safe > 0 && this.stun <= 0 && (this.safe * 12 | 0) % 2) return; g.c.globalAlpha = .28; g.oval(x + 1, y, 7, 2.4, 'k'); g.c.globalAlpha = 1;
    if (this.stun > .3) { g.r(x - 8, y - 5, 15, 4, 'o'); g.r(x + 6, y - 6, 4, 4, 'N'); for (let i = 0; i < 3; i++) { const a = this.s.time * 6 + i * 2.1; g.dot(x + 6 + Math.cos(a) * 7, y - 10 + Math.sin(a) * 2, 'Y'); } return; }
    for (const [a, b] of [[-1, 0], [1, 0], [0, -1]]) g.person(x + a, y + b, { shirt: 'k', pants: 'k', hat: 'k', skin: 'k', hair: 'k', dir: this.dir, phase: this.ph, arms: 'out' });
    g.person(x, y, { shirt: 'o', pants: 'b', hat: 'o', dir: this.dir, phase: this.ph, skin: 'N', arms: 'out' }); g.line(x + this.ax * 2, y - 9 + this.ay * 2, x + this.ax * 12, y - 9 + this.ay * 11, 'k'); g.line(x + this.ax * 1, y - 8 + this.ay * 1, x + this.ax * 5, y - 8 + this.ay * 5, 'm');
    if (this.flash > 0) { const fx = x + this.ax * 15, fy = y - 9 + this.ay * 14; g.disc(fx, fy, 4, 'y'); g.disc(fx, fy, 2, 'w'); }
  }
  draw() {
    const g = this.g, T = this.top, t = this.s.time, G = this.ground, seed = this.seed % 97;
    const [sky, far, near, floor, specks] = { snow: ['BsSW', 'B', 'X', 'w', 'WSW'], sand: ['Bshoy', 'r', 'o', 'N', 'nnY'], grass: ['BssY', 'B', 'G', 'l', 'GLy'], forest: ['bBsL', 'B', 'g', 'G', 'glg'], prairie: ['BsSY', 'P', 'n', 'L', 'lyn'] }[G];
    g.sky(sky, 0, T + 2); g.ridge(seed + 3, T + 2, T * .8, far, 0, { snow: G === 'sand' ? undefined : 'w', lit: G === 'sand' ? 'o' : 's' }); g.ridge(seed + 8, T + 2, T * .24, near, 0, { soft: true });
    g.ground(T, floor, specks, 0, seed, .05); if (G === 'forest' || G === 'snow') for (let i = 0; i * 13 < g.w + 10; i++) g.fir(i * 13 + (i * 7 % 5), T + 3 + (i * 5 % 4), 16 + (i * 11 % 9), 'g', 'G', G === 'snow');
    const blade = G === 'snow' ? 'S' : G === 'sand' ? 'n' : 'g'; for (const q of this.tufts) { const sw = Math.round(Math.sin(t * 2 + q.x * .1)); g.line(q.x, q.y, q.x - 2 + sw, q.y - 3, blade); g.line(q.x + 1, q.y, q.x + 2 + sw, q.y - 4, blade); }
    const list: { y: number; f: () => void }[] = this.obst.map(q => ({ y: q.y, f: () => this.obstacle(q) })); list.push({ y: this.y, f: () => this.hunter() });
    for (const a of this.animals) list.push({ y: a.y, f: () => {
      const b = BEASTS[a.k], fly = a.k === 'goose' && a.st === 'charge', hop = a.st === 'dead' ? Math.max(0, Math.sin(Math.min(1, -a.t * 4) * Math.PI) * 9) : (a.k === 'rabbit' || a.k === 'jackalope') && a.st !== 'graze' ? Math.abs(Math.sin(a.ph * 5)) * 4 : fly ? 7 + Math.sin(a.ph * 4) * 2 : 0;
      g.c.globalAlpha = .25; g.oval(a.x + 1, a.y, b.w * .42, 2.6, 'k'); g.c.globalAlpha = 1; g.beast(a.k, a.x, a.y - hop, a.dir, a.st === 'graze' || a.st === 'wave' ? 0 : a.ph, { dead: a.st === 'dead', flash: a.flash > 0, blur: a.k === 'sasquatch', outline: true, scale: a.k === 'sasquatch' ? 1.25 : 1 });
      if (fly) { const f = Math.sin(a.ph * 14) > 0; g.line(a.x - 2, a.y - hop - 8, a.x - 7 * a.dir, a.y - hop - (f ? 17 : 3), 'm', 2); } if (a.st === 'charge' && a.k !== 'goose' && (t * 6 | 0) % 2) g.text('!', a.x, a.y - b.h - 3, 'r', 14);
    } });
    list.sort((a, b) => a.y - b.y); for (const q of list) q.f();
    for (const b of this.bullets) { g.line(b.x - b.vx * .018, b.y - b.vy * .018, b.x, b.y, 'Y'); g.r(b.x - 1, b.y - 1, 2, 2, 'k'); }
    if (G === 'snow') for (let i = 0; i < 60; i++) g.dot((i * 53.7 + t * (9 + i % 7) + Math.sin(t + i) * 5) % g.w, (i * 37.1 + t * (18 + i % 9)) % g.h, 'w');
    if (!this.s.pointer.touch && this.s.time - this.s.pointer.seen < 1.2) { const { x, y } = this.s.pointer; for (const [a, b] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) { g.r(x + a - 1, y + b - 1, 3, 3, 'k'); g.dot(x + a, y + b, 'w'); } }
    this.s.drawFx();
  }
  hud(): [string, string, string] { return [`Bullets ${Math.max(0, this.ammo)}`, `${this.pounds.toLocaleString('en-US')} lbs${this.pounds > CARRY ? ' (carry 100)' : ''}`, `0:${String(Math.ceil(this.time)).padStart(2, '0')}`]; }
  get carried() { return Math.min(CARRY, this.pounds); }
  /** 0..1. Filling the van is worth most of it; showing off is worth the rest. */
  get score() { return this.pounds <= 0 ? 0 : Math.min(1, .15 + .45 * Math.min(1, this.pounds / CARRY) + .4 * Math.min(1, this.pounds / 2200)); }
  end() {
    const n = this.pounds.toLocaleString('en-US'), k = Object.entries(this.kills) as [Kind, number][], list = k.map(([id, c]) => `${c} ${c === 1 ? SPEC[id].name : SPEC[id].many}`), acc = this.shots ? k.reduce((a, [, c]) => a + c, 0) / this.shots : 0;
    const lines = [this.pounds > CARRY ? `You shot ${n} pounds of meat but were only able to carry 100 pounds back to the minivan.` : this.pounds > 0 ? `You shot ${n} pounds of meat and carried all of it back to the minivan.` : 'You shot 0 pounds of meat. You were able to carry all of it back to the minivan.'];
    if (list.length) lines.push(`The bag: ${list.join(', ')}.`);
    lines.push(this.pounds === 0 ? 'The animals would like to thank you for coming out today.' : this.pounds > 4000 ? 'A nearby ecosystem has been declared over.' : (this.kills.goose ?? 0) >= 4 ? 'The geese have your name now.' : this.pounds > CARRY * 5 ? 'The wolves have sent a fruit basket.' : acc > .8 ? 'Clean shooting. Someone from Montana nodded at you.' : acc < .25 ? 'Several trees are also down.' : 'Dinner is handled. Nobody is asking what it is.');
    return { title: this.why === 'ammo' ? 'Out of Bullets' : this.pounds ? 'The Hunt Is Over' : 'A Nice Walk', lines };
  }
}
