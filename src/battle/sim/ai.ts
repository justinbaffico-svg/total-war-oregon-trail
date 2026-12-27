/** Built-in commander: deployment plus a phased battle plan. Talks to the sim through the same internals the order API uses. */
import type { AbilityId } from '@/core/types';
import type { BattleSim } from './index';
import { Ord, type Unit } from './unit';
import { cast, findTarget } from './abilities';

const D = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);

/** Role-based starting formation. Also what a human player gets as the default. */
export function deploySide(sim: BattleSim, side: 0 | 1) {
  const us = sim.units.filter(u => u.side === side), dir = side ? -1 : 1, f = side ? Math.PI : 0, siege = sim.setup.siege, R = sim.field.deploy[side]; if (!us.length) return;
  const isMissile = (u: Unit) => u.ranged && u.foot, line = us.filter(u => u.foot && !u.ranged && u.def.cat !== 'support' && !(u.def.model.kind === 'creature' && u.def.speed > 5)), spears = line.filter(u => u.spear), inf = line.filter(u => !u.spear), shots = us.filter(isMissile), cav = us.filter(u => u.cav || (u.def.model.kind === 'creature' && u.foot && u.def.speed > 5)), engines = us.filter(u => u.engine), big = us.filter(u => u.large && !u.engine), sup = us.filter(u => u.def.cat === 'support' && !u.ranged);
  const row = (list: Unit[], z: number, cx = 0, gap = 6) => { // rows wrap when too wide
    const maxW = Math.min(300, R.x1 - R.x0); let k = 0, r = 0; while (k < list.length) { let w = 0, n = 0; while (k + n < list.length && (n === 0 || w + list[k + n].width + gap < maxW)) { w += list[k + n].width + gap; n++; } let x = cx - w / 2; for (let q = 0; q < n; q++) { const u = list[k + q]; sim.place(u, x + (u.width + gap) / 2, z - dir * r * 16, f, u.width); x += u.width + gap; } k += n; r++; } return r;
  };
  const centre = (a: Unit[], b: Unit[]) => { const h = b.length >> 1; return [...b.slice(0, h), ...a, ...b.slice(h)]; };
  if (siege && side === 1) {
    const W = sim.field.walls, z0 = R.z0 - 6, c = sim.field.capture!, gate = W.find(w => w.gate); const gen = sim.generalUnit[1];
    if (siege.walls >= 2) { const spots = [34, -34, 68, -68, 100, -100, 14, -14]; shots.forEach((u, k) => { const x = spots[k % spots.length]; sim.place(u, x, z0 + 1, f, u.width); }); } else row(shots, z0 + 28);
    const front = line.filter(u => u !== gen), first = centre(spears.filter(u => u !== gen), inf.filter(u => u !== gen)); if (first.length) { const n = Math.max(1, Math.ceil(first.length * .7)); first.slice(0, n).forEach((u, k) => { const x = k === 0 ? (gate ? 0 : 0) : (k & 1 ? 1 : -1) * (Math.ceil(k / 2) * 32); sim.place(u, x, z0 + (siege.walls ? 15 : 8), f, Math.min(24, u.width)); }); first.slice(n).forEach((u, k) => sim.place(u, (k - (first.length - n - 1) / 2) * 26, c.z - 27, f, 20)); }
    [...cav, ...big].filter(u => u !== gen).forEach((u, k) => sim.place(u, k & 1 ? -32 : 32, c.z - 4 + k * 6, f, 14)); sup.concat(engines).forEach((u, k) => sim.place(u, (k & 1 ? -1 : 1) * 20, c.z + 26, f, 16)); if (gen && !shots.includes(gen)) sim.place(gen, 0, c.z - 17, f, 16); void front; return;
  }
  const z = siege ? -168 : side ? R.z0 + 55 : R.z1 - 55, gen = sim.generalUnit[side], genBack = gen && us.length > 3 && !gen.ranged && !gen.engine ? gen : null, no = (l: Unit[]) => l.filter(u => u !== genBack);
  const rows = row(centre(no(spears), no(inf)), z), back = z - dir * (18 + (rows - 1) * 16); row(shots, siege ? z + 20 : back); row(engines, siege ? -140 : back - dir * 24, 0, 10);
  let half = 0; for (const u of line) if (u !== genBack) half = Math.max(half, Math.abs(u.ax) + u.width / 2); half = Math.min(half, 130); [...no(cav), ...no(big)].forEach((u, k) => sim.place(u, (k & 1 ? -1 : 1) * (half + 22 + (k >> 1) * 26), z - dir * (u.large ? 4 : 10), f, u.width)); no(sup).forEach((u, k) => sim.place(u, (k - (sup.length - 1) / 2) * 34, back - dir * 12, f, u.width)); if (genBack) sim.place(genBack, 0, back - dir * 22, f, genBack.width);
}

type Phase = 'hold' | 'approach' | 'skirmish' | 'engage' | 'bombard' | 'assault' | 'defend';
interface Memo { ox: number; oz: number; flankT: number; stage: number; t: number; pullT: number }

export class SideAI {
  phase: Phase; since = 0; private memo: Memo[] = []; private every: number; private fz = 0; private fx = 0; private flankSide = 1; private nextLine = 0; private wallGoal = -1;
  constructor(private sim: BattleSim, private side: 0 | 1) { const s = sim.setup; this.phase = s.siege ? (side ? 'defend' : 'bombard') : side ? 'hold' : 'approach'; this.every = s.playerSide === null ? 20 : [44, 24, 16, 12][s.difficulty]; }
  private go(p: Phase) { this.phase = p; this.since = this.sim.time; }
  update(tick: number) {
    if (tick % this.every) return; const { sim, side } = this, U = sim.units;
    if (!this.memo.length) { let cx = 0, cz = 0, n = 0; for (const u of U) if (u.side === side) { cx += u.ax; cz += u.az; n++; } cx /= n || 1; cz /= n || 1; for (const u of U) this.memo[u.index] = { ox: u.ax - cx, oz: u.az - cz, flankT: -99, stage: 0, t: 0, pullT: -99 }; this.flankSide = sim.rng.chance(.5) ? 1 : -1; }
    const mine = U.filter(u => u.side === side && u.steady && !u.possessed && !u.spooked), foes = U.filter(u => u.side !== side && u.steady); if (!mine.length) return;
    for (const u of mine) this.useAbilities(u, foes);
    if (!foes.length) return; let ex = 0, ez = 0, w = 0; for (const e of foes) { const k = e.engine ? .3 : 1; ex += e.x * k; ez += e.z * k; w += k; } ex /= w; ez /= w;
    if (this.phase === 'defend') this.defend(mine, foes); else if (this.phase === 'bombard' || this.phase === 'assault') this.siege(mine, foes); else this.field(mine, foes, ex, ez);
  }

  /* ───── open field ───── */
  private field(mine: Unit[], foes: Unit[], ex: number, ez: number) {
    const { sim, side } = this, t = sim.time, line = mine.filter(u => u.meleeRole && u.foot && u.def.cat !== 'support'); let cx = 0, cz = 0; const base = line.length ? line : mine; for (const u of base) { cx += u.x; cz += u.z; } cx /= base.length; cz /= base.length;
    let close = 1e9; for (const u of mine) if (u.nearD < close) close = u.nearD; const guns = (l: Unit[]) => l.reduce((s, u) => s + (u.canShoot ? u.def.cost * u.alive / u.count : 0), 0), myGuns = guns(mine), theirGuns = guns(foes);
    if (this.phase === 'hold') {
      const pelted = mine.filter(u => u.sinceHit < 3 && u.meleeT <= 0).length >= Math.min(2, mine.length) && myGuns < theirGuns * .9; if (close < 36 || (pelted && t > 25) || t > 150) this.go(close < 60 ? 'engage' : 'approach'); else return;
    }
    if (this.phase === 'approach') {
      const d = D(cx, cz, ex, ez), stand = myGuns > 0 && myGuns >= theirGuns * .75 ? 88 : 46; if (close < 40 || (d < stand + 14 && this.since < t - 3) || t - this.since > 130) { this.go(stand > 60 ? 'skirmish' : 'engage'); }
      else { if (this.nextLine > t && D(ex, ez, this.fx, this.fz) < 45) return; this.nextLine = t + 25; this.fx = ex; this.fz = ez; const ux = (ex - cx) / (d || 1), uz = (ez - cz) / (d || 1), f = Math.atan2(ux, uz), gx = ex - ux * stand, gz = ez - uz * stand, s0 = side ? -1 : 1; for (const u of mine) { if (u.engine) { if (!foes.some(e => sim.canHit(u, e))) sim.moveTo(u, gx - ux * 60 + u.ax * .2, gz - uz * 60, f, u.width, false); continue; } const m = this.memo[u.index], ox = m.ox * s0, oz = (u.ranged && u.foot ? Math.min(m.oz * s0, -14) : m.oz * s0), c = Math.cos(f), s = Math.sin(f); sim.moveTo(u, gx + ox * c + oz * s, gz - ox * s + oz * c, f, u.width, (d > 225 || (d < 180 && theirGuns > 0)) && u.foot && u.fatigue < 18); } return; }
    }
    if (this.phase === 'skirmish') {
      const pelt = theirGuns > myGuns * 1.4; for (const u of mine) if (u.canShoot && (u.engine || u.sRange > 90)) this.shooter(u, foes); if (close < 40 || t - this.since > (pelt ? 12 : 52) || myGuns <= 0) this.go('engage'); else { for (const u of mine) if (u.cav) this.cavalry(u, foes, false); return; }
    }
    /* engage */
    const load: Record<number, number> = {}; for (const u of mine) if (u.ord === Ord.Attack && u.target !== null) load[u.target] = (load[u.target] ?? 0) + 1; const engaged = line.filter(u => u.meleeT > 0).length >= Math.min(2, Math.ceil(line.length / 2)) || line.length === 0;
    for (const u of mine) {
      const genWait = u.isGeneral && t - this.since < 22 && u.nearD > 25 && mine.length > 2; if (genWait) { if (line.length && D(u.x, u.z, cx, cz) > 45 && u.ord === Ord.None) sim.moveTo(u, cx, cz - (side ? -1 : 1) * 26, undefined, u.width, true); continue; }
      if (u.canShoot || u.engine) this.shooter(u, foes); else if (u.def.cat === 'support') this.support(u, mine, foes); else if (u.cav || (u.def.speed > 5 && u.foot)) this.cavalry(u, foes, engaged || t - this.since > 14); else this.fighter(u, foes, load);
    }
  }
  private fighter(u: Unit, foes: Unit[], load: Record<number, number>, max = 1e9) {
    const { sim } = this, cur = u.ord === Ord.Attack && u.target !== null ? sim.units[u.target] : null; if (cur?.steady && (u.meleeT > 0 || sim.time - u.ordT < 9)) return; let b: Unit | null = null, bs = 1e9;
    for (const e of foes) { const d = D(u.x, u.z, e.x, e.z); if (d > max) continue; let s = d + (load[e.index] ?? 0) * 20 - (e === cur ? 14 : 0); if (u.spear && (e.cav || (e.large && u.T.antiLarge))) s -= 34; if (!u.spear && e.cav && !e.meleeT) s += 18; if (e.cav && e.aspd > 6) s += 26; if (u.large && (e.spear || e.T.antiLarge)) s += 30; if (u.large && e.meleeT > 0) s -= 15; if (e.engine) s += 12; if (e.post >= 0) s += 45; if (e.hidden) s += 25; if (s < bs) { bs = s; b = e; } }
    if (b && b !== cur) { load[b.index] = (load[b.index] ?? 0) + 1; sim.attack(u, b, D(u.x, u.z, b.x, b.z) < 95 || u.large, false); }
  }
  private shooter(u: Unit, foes: Unit[]) {
    const { sim } = this; if (u.large && !u.engine) { this.fighter(u, foes, {}); return; } if (u.shoot >= 0 || u.meleeT > 0 || u.kiteT > 3) return; if (u.ord === Ord.Attack && u.target !== null && sim.units[u.target].steady && sim.time - u.ordT < 8) return;
    let b: Unit | null = null, bs = 1e9; for (const e of foes) { const d = D(u.x, u.z, e.x, e.z); let s = d + (e.meleeT > 0 ? 18 : 0) + (e.hidden && d > 50 ? 60 : 0) - (e.ranged ? 12 : 0); if (u.engine && d < 32) s += 200; if (s < bs) { bs = s; b = e; } } if (b) sim.attack(u, b, u.fatigue < 30, false);
  }
  private support(u: Unit, mine: Unit[], foes: Unit[]) {
    const { sim, side } = this; if (u.nearD < 12 || mine.length < 3) { this.fighter(u, foes, {}); return; } let b: Unit | null = null, bs = -1; for (const q of mine) if (q !== u && q.meleeT > 0 && q.foot) { const s = q.count - q.alive + 10 - D(u.x, u.z, q.x, q.z) * .15; if (s > bs) { bs = s; b = q; } } if (!b) for (const q of mine) if (q !== u && q.foot && !q.ranged) { b = q; break; }
    if (b && sim.time - u.ordT > 5) { const z = b.z - (side ? -1 : 1) * 14; if (D(u.x, u.z, b.x, z) > 12) sim.moveTo(u, b.x, z, side ? Math.PI : 0, u.width, true); }
  }
  /** swing wide, hit the soft bits, pull out and go again */
  private cavalry(u: Unit, foes: Unit[], free: boolean) {
    const { sim } = this, m = this.memo[u.index], t = sim.time, cur = u.ord === Ord.Attack && u.target !== null ? sim.units[u.target] : null;
    if (u.meleeT > 0 && cur?.steady) { if (u.chargeT <= 0 && t - u.ordT > 14 && t - m.pullT > 30 && !cur.ranged && !cur.engine && u.fatigue < 55 && u.alive > u.count * .4) { m.pullT = t; m.stage = 2; m.t = t; const d = D(u.x, u.z, cur.x, cur.z) || 1; let dx = (u.x - cur.x) / d, dz = (u.z - cur.z) / d; if (d < 4) { dx = Math.sin(cur.af + Math.PI); dz = Math.cos(cur.af + Math.PI); } sim.moveTo(u, u.x + dx * 48, u.z + dz * 48, undefined, u.width, true); u.ord = Ord.Withdraw; } return; }
    if (m.stage === 2) { if (t - m.t < 7 && u.ord === Ord.Withdraw) return; m.stage = 0; } if (cur?.steady && t - u.ordT < 10) return; if (m.stage === 1 && u.ord === Ord.Move && t - m.t < 22 && u.nearD > 12) return;
    let b: Unit | null = null, bs = 1e9; for (const e of foes) { const d = D(u.x, u.z, e.x, e.z); let s = d * .6; if (e.canShoot && e.foot) s -= 45; if (e.engine) s -= 55; if (e.def.cat === 'support') s -= 15; if (e.spear || e.T.antiCav) s += e.meleeT > 0 ? 12 : 70; if (e.cav) s -= u.T.antiCav ? 25 : 5; if (e.meleeT > 0) s -= 25; if (e.large) s += 45; if (e.hidden) s += 20; if (s < bs) { bs = s; b = e; } } if (!b) return;
    const d = D(u.x, u.z, b.x, b.z); let screened = false; for (const e of foes) { if (e === b || e.meleeT > 0 || !(e.spear || e.foot)) continue; const k = ((e.x - u.x) * (b.x - u.x) + (e.z - u.z) * (b.z - u.z)) / (d * d); if (k > .05 && k < .97 && D(u.x + (b.x - u.x) * k, u.z + (b.z - u.z) * k, e.x, e.z) < e.spread * .6 + 14) { screened = true; break; } }
    if (!free && (screened || d > 90) && u.nearD > 20) return;
    const frontal = Math.cos(b.af - Math.atan2(u.x - b.x, u.z - b.z)) > .35 && b.meleeT > 0 && !b.canShoot; if ((screened || frontal) && d > 28 && m.stage !== 1 && t - m.flankT > 24) { const sg = Math.abs(u.x - b.x) > 12 ? Math.sign(u.x - b.x) : this.flankSide, x = Math.max(-300, Math.min(300, b.x + sg * 68)), z = b.z + (this.side ? -1 : 1) * 14; m.stage = 1; m.t = m.flankT = t; sim.moveTo(u, x, z, undefined, u.width, true); return; }
    m.stage = 0; sim.attack(u, b, true, false);
  }

  /* ───── storming a town ───── */
  private siege(mine: Unit[], foes: Unit[]) {
    const { sim } = this, t = sim.time, W = sim.field.walls, c = sim.field.capture!, walled = W.length > 0, open = W.filter(w => w.broken), eng = mine.filter(u => u.engine && u.canShoot && u.T.wallbreaker);
    if (walled && eng.length) { let w = this.wallGoal >= 0 ? W[this.wallGoal] : null; if (!w || w.broken) { w = null; const front = W.filter(q => !q.broken && !q.tower && Math.min(q.az, q.bz) < sim.field.deploy[1].z0 + 1).sort((a, b) => (open.length ? D((a.ax + a.bx) / 2, a.az, (open[0].ax + open[0].bx) / 2, open[0].az) : a.gate ? -1 : Math.abs(a.ax + a.bx)) - (open.length ? D((b.ax + b.bx) / 2, b.az, (open[0].ax + open[0].bx) / 2, open[0].az) : b.gate ? -1 : Math.abs(b.ax + b.bx)) || a.id - b.id); if (open.length < 3 && front.length) { w = front[0]; this.wallGoal = w.id; } } for (const u of eng) { if (w) { if (u.ord !== Ord.Wall || u.wallTarget !== w.id) sim.attackWall(u, w.id); } else this.shooter(u, foes); } } else for (const u of mine) if (u.engine) this.shooter(u, foes);
    if (this.phase === 'bombard') {
      for (const u of mine) if (u.canShoot && u.foot && (u.sRange > 90 || !walled)) this.shooter(u, foes); let hit = 0; for (const u of mine) if (!u.ranged && u.sinceHit < 2) hit++;
      const ready = !walled ? t > (eng.length ? 25 : 3) : open.length >= 2 || (open.length && t - this.since > 45) || !eng.length || t > 210 || hit > mine.length * .5; if (!ready) return; this.go('assault');
    }
    const load: Record<number, number> = {}; for (const u of mine) if (u.ord === Ord.Attack && u.target !== null) load[u.target] = (load[u.target] ?? 0) + 1; const late = t - this.since > 90, footLeft = mine.some(u => u.foot && !u.canShoot); let k = 0;
    if (t > 60 && sim.strength(0) < sim.strength(1) * .22) { sim.concede(0); return; } // know when to go home
    for (const u of mine) {
      if (u.engine) continue; if (u.canShoot && u.foot) { if (late && u.shoot < 0 && u.meleeT <= 0 && t - u.ordT > 12 && (open.length || !walled)) sim.moveTo(u, c.x + (k++ % 3 - 1) * 14, c.z - 26, 0, u.width, true); else this.shooter(u, foes); continue; }
      if (u.isGeneral && !late && t - this.since < 50 && mine.length > 3 && u.nearD > 30) { if (u.ord === Ord.None && t - this.since > 20 && u.z < -70 && (open.length || !walled)) sim.moveTo(u, 0, -60, 0, u.width, false); continue; }
      const climbs = u.T.climber || sim.setup.siege!.walls === 1; if (walled && !open.length && !climbs && !u.T.flying) { const g = sim.nearWall(u.x * .3, W[0].az, 1e9, true); if (g >= 0 && (u.large || (!(u.cav && footLeft) && k++ < 5)) && u.ord !== Ord.Wall && u.meleeT <= 0) sim.attackWall(u, g); continue; }
      if (u.meleeT > 0 && u.ord === Ord.Attack) continue; const inTown = sim.nav.isInside(u.x, u.z) || !walled; const local = foes.filter(e => D(e.x, e.z, u.x, u.z) < (inTown ? 42 : 75) && e.post < 0), plaza = u.index % 3 === 0 || late || !local.length;
      if (plaza && !local.some(e => D(e.x, e.z, u.x, u.z) < 26)) { const holders = foes.filter(e => D(e.x, e.z, c.x, c.z) < c.r + 14); if (holders.length) this.fighter(u, holders, load); else { const a = u.index * 2.4, x = c.x + Math.sin(a) * 13, z = c.z + Math.cos(a) * 13; if (D(u.gx, u.gz, x, z) > 6 || (u.ord === Ord.None && D(u.x, u.z, c.x, c.z) > c.r + 2) || u.ord === Ord.Attack || u.ord === Ord.Wall) { if (D(u.x, u.z, c.x, c.z) > c.r) sim.moveTo(u, x, z, undefined, Math.min(u.width, 18), true); } } }
      else this.fighter(u, local.length ? local : foes, load);
    }
  }
  /* ───── holding a town ───── */
  private defend(mine: Unit[], foes: Unit[]) {
    const { sim } = this, t = sim.time, W = sim.field.walls, c = sim.field.capture!, walled = W.length > 0, open = W.filter(w => w.broken), inTown = (e: Unit) => walled ? sim.nav.isInside(e.x, e.z) : D(e.x, e.z, c.x, c.z) < 95, inside = foes.filter(inTown), onPlaza = foes.filter(e => D(e.x, e.z, c.x, c.z) < c.r + 8), load: Record<number, number> = {}; let blk = 0;
    for (const u of mine) if (u.ord === Ord.Attack && u.target !== null) load[u.target] = (load[u.target] ?? 0) + 1;
    for (const u of mine) {
      if (u.engine) { this.shooter(u, foes); continue; } if (u.meleeT > 0 && u.ord === Ord.Attack) continue;
      if (u.canShoot && u.foot) { if (u.post < 0 && u.shoot < 0 && u.kiteT <= 0 && inside.length) this.shooter(u, inside); continue; } if (u.post >= 0 && u.ranged && !u.canShoot && inside.length) { this.fighter(u, inside, load); continue; }
      if (onPlaza.length && (sim.captureProgress > .02 || D(u.x, u.z, c.x, c.z) < 60)) { this.fighter(u, onPlaza, load); continue; }
      const close = inside.filter(e => D(e.x, e.z, u.x, u.z) < (u.isGeneral ? 32 : 55)); if (close.length) { this.fighter(u, close, load); continue; }
      if (u.isGeneral || (u.def.cat === 'support' && !inside.length)) { if (u.ord === Ord.None && D(u.x, u.z, c.x, c.z) > 34) sim.moveTo(u, c.x, c.z - 18, Math.PI, Math.min(18, u.width), true); continue; }
      if (open.length && !u.cav) { const q = blk++, w = open[q % open.length], rank = Math.floor(q / open.length), L = D(w.ax, w.az, w.bx, w.bz), nx = (w.bz - w.az) / L, nz = -(w.bx - w.ax) / L, off = rank === 0 ? 0 : (rank & 1 ? 1 : -1) * (rank > 2 ? 12 : 22), dp = 10 + (rank > 2 ? 14 : 0), x = (w.ax + w.bx) / 2 - nx * dp - nz * off, z = (w.az + w.bz) / 2 - nz * dp + nx * off; if (D(u.gx, u.gz, x, z) > 9 && u.ord !== Ord.Attack) sim.moveTo(u, x, z, Math.atan2(nx, nz), 22, true); else if (u.ord === Ord.None) { const near = foes.filter(e => D(e.x, e.z, u.x, u.z) < 24); if (near.length) this.fighter(u, near, load); } continue; }
      if (inside.length) { this.fighter(u, inside, load); continue; } if (!walled) { const near = foes.filter(e => D(e.x, e.z, u.x, u.z) < (u.cav ? 75 : 40)); if (near.length) this.fighter(u, near, load); }
      else if (u.cav && open.length && t > 60) { const soft = foes.filter(e => (e.canShoot || e.engine) && e.nearD > 40); if (soft.length && sim.strength(1) > sim.strength(0)) this.cavalry(u, soft, true); }
    }
  }

  /* ───── abilities ───── */
  private useAbilities(u: Unit, foes: Unit[]) {
    const { sim } = this; if (u.frozen) return; const near = u.nearD, melee = u.meleeT > 0, shot = u.sinceHit < 1.5 && !melee;
    for (const a of u.abilities) {
      if (a.cd > 0) continue; const id: AbilityId = a.id; let go = false; const charge = u.ord === Ord.Attack && !melee && near < 38 && near > 6;
      switch (id) {
        case 'testudo': go = shot && near > 25; break; case 'wedge': case 'stampede': go = charge && !u.canShoot; break;
        case 'adrenaline': go = melee || (charge && near < 18); break; case 'dadJoke': case 'bassDrop': go = near < 7; break; case 'consensus': go = !melee && near < 55 && near > 24; break;
        case 'potluck': go = sim.units.some(q => q.side === u.side && q.steady && D(q.x, q.z, u.x, u.z) < 34 && (q.fatigue > 28 || q.alive < q.count * .85)); break;
        case 'doorKnock': go = near < 58 && near > 8; break; case 'speakToManager': go = near < 45; break; case 'latte': go = u.canShoot ? u.shoot >= 0 : melee || (charge && near < 30) || u.fatigue > 40; break;
        case 'disrupt': { const g = findTarget(sim, u, id); go = !!g?.e && (g.e.vehicle || g.e.engine || near < 45); break; } case 'hotbox': go = (shot && !u.canShoot) || (melee && u.morale < 34) || (!!u.canShoot && near < 6); break;
        case 'allIn': go = melee ? sim.balance > .3 : u.shoot >= 0; break; case 'molotovs': { const g = findTarget(sim, u, id); go = !!g?.e && g.e.steady && g.e.aspd < 3 && !g.e.large; break; }
        case 'grillSmoke': go = melee || shot; break; case 'honk': go = foes.some(e => e.cav && D(e.x, e.z, u.x, u.z) < 32) || near < 3; break; case 'rally': go = sim.units.some(q => q.side === u.side && !q.gone && D(q.x, q.z, u.x, u.z) < 42 && (q.state === 'routing' || (q.steady && q.morale < 34 && q.meleeT > 0))); break;
        case 'pivot': go = u.ranged ? u.shoot >= 0 : melee; break; case 'encore': go = melee || sim.units.some(q => q.side === u.side && q.steady && q.meleeT > 0 && D(q.x, q.z, u.x, u.z) < 32); break;
      }
      if (go && sim.rng.chance(.4)) { cast(sim, u, id); break; }
    }
  }
}
