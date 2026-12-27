/**
 * Online battles. The host's browser runs the real simulation (HostSession wraps it); everybody else watches a
 * RemoteBattleSim, which looks exactly like a BattleSim to the view and the HUD but is fed by snapshots.
 */
import { Anim, type BUnit, type BattleEvent, type BattleField, type BattleOrder, type BattleResult, type BattleSetup, type BattleSimApi, type HeroInput, type HeroState, type SideResult, type Soldiers } from '@/core/types';
import { UNIT } from '@/data/units';
import { angDiff, clamp } from '@/core/math';
import { DEPLOY_SECONDS } from './shared';
import { FORMATIONS, F_PARITY, F_SHOW, PHASES, U_GONE, STATES, SnapDecoder, SnapEncoder, angle8, decodeInput, describe, emptyInput, encodeInput, fieldPrint, type BattleInit, type Snapshot, type UnitWire } from './codec';

/** What a battle needs from the network; implemented by RoomSocket and by an in-memory pair in tests. */
export interface Link { json(d: unknown): void; bin(b: Uint8Array): void; /** bytes still queued in the socket */ backlog(): number }
export type Peer =
  | BattleInit | { t: 'loaded' } | { t: 'sync' } | { t: 'ready' } | { t: 'order'; o: BattleOrder } | { t: 'possess'; unit: number | null } | { t: 'concede' }
  | { t: 'ping'; c: number; rtt: number } | { t: 'pong'; c: number };

const SNAP_MS = 90, INPUT_MS = 66;
const now = () => performance.now();
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e5;

/** Never trust the other browser: rebuilds an order from scratch or returns null. */
export function cleanOrder(raw: unknown, nUnits = 64, nWalls = 4096): BattleOrder | null {
  const o = raw as Record<string, unknown>; if (!o || typeof o !== 'object') return null;
  const units = Array.isArray(o.units) && o.units.length <= 32 && o.units.every(u => Number.isInteger(u) && u >= 0 && u < nUnits) ? o.units as number[] : null, unit = Number.isInteger(o.unit) && (o.unit as number) >= 0 && (o.unit as number) < nUnits ? o.unit as number : null;
  const x = fin(o.x) ? clamp(o.x, -400, 400) : null, z = fin(o.z) ? clamp(o.z, -400, 400) : null, f = fin(o.facing) ? o.facing : undefined, w = fin(o.width) ? clamp(o.width, 1, 200) : undefined;
  switch (o.t) {
    case 'move': return units && x != null && z != null ? { t: 'move', units, x, z, ...(f != null ? { facing: f } : {}), ...(w != null ? { width: w } : {}), ...(typeof o.run === 'boolean' ? { run: o.run } : {}), ...(o.queue ? { queue: true } : {}) } : null;
    case 'attack': return units && Number.isInteger(o.target) && (o.target as number) >= 0 && (o.target as number) < nUnits ? { t: 'attack', units, target: o.target as number, ...(typeof o.run === 'boolean' ? { run: o.run } : {}) } : null;
    case 'attackWall': return units && Number.isInteger(o.wall) && (o.wall as number) >= 0 && (o.wall as number) < nWalls ? { t: 'attackWall', units, wall: o.wall as number } : null;
    case 'halt': case 'withdraw': return units ? { t: o.t, units } : null;
    case 'formation': return units && FORMATIONS.includes(o.formation as never) ? { t: 'formation', units, formation: o.formation as never } : null;
    case 'toggle': return units && ['running', 'fireAtWill', 'guard', 'skirmish'].includes(o.what as string) ? { t: 'toggle', units, what: o.what as never } : null;
    case 'ability': return unit != null && typeof o.id === 'string' && o.id.length < 24 ? { t: 'ability', unit, id: o.id as never, ...(x != null && z != null ? { x, z } : {}) } : null;
    case 'place': return unit != null && x != null && z != null && f != null && w != null ? { t: 'place', unit, x, z, facing: f, width: w } : null;
  }
  return null;
}

/** Timer that keeps firing in a background tab: browsers throttle page timers there but not worker timers. */
export function backgroundTicker(ms: number, cb: () => void): () => void {
  try {
    const url = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${ms})`], { type: 'text/javascript' })), w = new Worker(url); URL.revokeObjectURL(url); w.onmessage = cb;
    let fallback: ReturnType<typeof setInterval> | null = null; w.onerror = () => { fallback ??= setInterval(cb, ms); }; return () => { w.terminate(); if (fallback) clearInterval(fallback); };
  } catch { const id = setInterval(cb, ms); return () => clearInterval(id); }
}

/** The simulation words its announcements for the host. These pairs say the same thing from across the field. */
const MIRROR: [string, string][] = [['Nobody panic. Too late.', 'Their succession plan was a sticky note.'], ['Your army has collectively remembered other plans.', 'Their whole army is leaving. Validate their parking.']];
const flip = (e: BattleEvent): BattleEvent => {
  if (e.t !== 'announce' || e.tone === 'info') return e; let text = e.text; for (const [a, b] of MIRROR) { if (text.includes(a)) { text = text.replace(a, b); break; } if (text.includes(b)) { text = text.replace(b, a); break; } }
  return { ...e, text, tone: e.tone === 'good' ? 'bad' : 'good' };
};

export interface HostOpts { match: string; /** battle seconds per real second (tests only) */ timeScale?: number; deploySeconds?: number; ticker?: boolean; onEnd?: (r: BattleResult) => void }
/** Runs the real battle on the wall clock and broadcasts it. Hand this object to BattleView as the sim. */
export class HostSession implements BattleSimApi {
  private enc: SnapEncoder; private last = now(); private sent = 0; private local: BattleEvent[] = []; private net: BattleEvent[] = []; private needKey = true; private stopTicker: () => void; private ended = false; private routed = new Set<number>(); private hp: [number, number] = [0, 0]; private kills: [number, number] = [0, 0];
  private born = now(); private deployFrom = 0; private frozenAt = 0; peerLoaded = false; ready: [boolean, boolean] = [false, false]; localSide = 0 as const; rtt = 0; bytesOut = 0; frames = 0;
  constructor(readonly inner: BattleSimApi, private link: Link, private o: HostOpts) {
    this.enc = new SnapEncoder(inner); link.json(describe(inner, o.match)); this.stopTicker = o.ticker === false ? () => {} : backgroundTicker(50, () => { if (now() - this.last > 110) this.pump(); });
  }
  get setup() { return this.inner.setup; } get field() { return this.inner.field; } get soldiers() { return this.inner.soldiers; } get units() { return this.inner.units; } get phase() { return this.inner.phase; } get time() { return this.inner.time; } get balance() { return this.inner.balance; }
  get captureProgress() { return this.inner.captureProgress; } get timeLimit() { return this.inner.timeLimit; } get ai() { return this.inner.ai; } get heroes() { return this.inner.heroes; } get inputs() { return this.inner.inputs; }
  /** seconds until the battle starts with or without everybody */
  get deployLeft() { if (this.phase !== 'deploy') return 0; if (!this.deployFrom) return this.o.deploySeconds ?? DEPLOY_SECONDS; return Math.max(0, (this.o.deploySeconds ?? DEPLOY_SECONDS) - (now() - this.deployFrom) / 1000); }
  get frozen() { return this.frozenAt > 0; }
  /** hold the battle while the opponent reconnects */
  freeze(on: boolean) { if (on === this.frozen) return; if (on) this.frozenAt = now(); else { if (this.deployFrom) this.deployFrom += now() - this.frozenAt; this.frozenAt = 0; this.needKey = true; } this.last = now(); }
  /** dt from the view is ignored: an online battle runs on the wall clock and cannot be paused or sped up */
  step(_dt: number) { this.pump(); }
  private pump() {
    const t = now(), el = Math.min(1, (t - this.last) / 1000) * (this.o.timeScale ?? 1); this.last = t;
    if (!this.frozen) {
      if (this.phase === 'deploy') { if (!this.deployFrom && (this.peerLoaded || t - this.born > 25e3)) this.deployFrom = t; if (this.deployFrom && (this.deployLeft <= 0 || this.ready[0] && this.ready[1])) this.inner.begin(); }
      for (let left = el; left > 1e-4 && !this.ended; left -= .1) { this.inner.step(Math.min(.1, left)); this.collect(); }
    }
    this.collect(); if (t - this.sent >= SNAP_MS || this.ended && this.net.length) this.send(t);
  }
  /** splits events between the two players; hero feedback only concerns whoever is in those boots */
  private collect() {
    const H = this.inner.heroes, ev = this.inner.drain(), hurt = [0, 1].map(s => !!H[s] && H[s]!.hp < this.hp[s] - .01), scored = [0, 1].map(s => !!H[s] && H[s]!.kills > this.kills[s]); let streak = false;
    for (const e of ev) {
      if (streak && e.t === 'announce') { /* a kill-streak line belongs to whoever just scored */ if (scored[0]) this.local.push(e); if (scored[1]) this.net.push(e); streak = false; continue; } streak = e.t === 'heroKill';
      if (e.t === 'heroHit' || e.t === 'heroKill' || e.t === 'heroDead') {
        const tagged = (e as { side?: 0 | 1 }).side, is = (s: 0 | 1) => tagged != null ? tagged === s : e.t === 'heroHit' ? hurt[s] : e.t === 'heroKill' ? scored[s] : this.hp[s] > 0 && !(H[s] && H[s]!.hp > 0);
        if (is(0)) this.local.push(e); if (is(1)) this.net.push(e); continue;
      }
      if (e.t === 'rout' || e.t === 'shatter') this.routed.add(e.unit); else if (e.t === 'rally') this.routed.delete(e.unit);
      this.local.push(e); this.net.push(flip(e)); if (e.t === 'end') this.finish();
    }
    for (const s of [0, 1]) { this.hp[s] = H[s]?.hp ?? 0; this.kills[s] = H[s]?.kills ?? 0; }
  }
  /** the last frame is a key frame, so the guest can judge the ending from complete state */
  private finish() { if (this.ended) return; this.ended = true; const r = this.inner.result(); this.needKey = true; queueMicrotask(() => { this.send(now()); this.o.onEnd?.(r); }); }
  private send(t: number) {
    /* a slow uplink gets fewer, fresher frames instead of a growing queue */
    if (this.link.backlog() > 48e3 && !this.ended) return; this.sent = t;
    const b = this.enc.encode({ stamp: t, ready: this.ready, deployLeft: Math.ceil(this.deployLeft), key: this.needKey, ...(this.ended ? { generals: this.inner.result().sides.map(s => s.generalDead) as [boolean, boolean] } : {}) }, this.net); this.needKey = false; this.net.length = 0; this.bytesOut += b.length; this.frames++; this.link.bin(b);
  }
  onJson(d: Peer) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'loaded') { this.peerLoaded = true; this.needKey = true; } else if (d.t === 'sync') { this.link.json(describe(this.inner, this.o.match)); this.needKey = true; if (this.ended) { /* somebody missed the ending: replay how it came about */ for (const unit of this.routed) this.net.push({ t: 'rout', unit }); this.net.push({ t: 'end', winner: this.inner.result().winner }); this.send(now()); } }
    else if (d.t === 'ready') this.ready = [this.ready[0], true]; else if (d.t === 'order') { const o = cleanOrder(d.o, this.units.length, this.field.walls.length); if (o) this.inner.order(o, 1); }
    else if (d.t === 'possess') this.inner.possess(1, Number.isInteger(d.unit) && this.inner.units[d.unit!]?.side === 1 ? d.unit : null);
    else if (d.t === 'concede') this.concede(1); else if (d.t === 'ping') { if (fin(d.rtt)) this.rtt = clamp(d.rtt, 0, 9999); if (Number.isFinite(d.c)) this.link.json({ t: 'pong', c: d.c } satisfies Peer); }
  }
  onBin(b: Uint8Array) { decodeInput(b, this.inner.inputs[1]); }
  begin() { this.ready = [true, this.ready[1]]; if (this.ready[1] && this.phase === 'deploy') this.inner.begin(); }
  order(o: BattleOrder, side: 0 | 1) { if (side === 0) this.inner.order(o, 0); }
  possess(side: 0 | 1, unit: number | null) { return side === 0 && this.inner.possess(0, unit); }
  drain() { const e = this.local; this.local = []; return e; }
  concede(side: 0 | 1) { this.inner.concede(side); this.collect(); if (!this.ended) { /* conceded before the first shot */ this.pump(); } }
  emote(side: 0 | 1, text: string) { const u = general(this.units, side); if (u >= 0) this.local.push({ t: 'bark', unit: u, text }); }
  result() { return this.inner.result(); }
  dispose() { this.stopTicker(); }
}
const general = (units: BUnit[], side: 0 | 1) => (units.find(u => u.side === side && u.isGeneral && u.alive > 0) ?? units.find(u => u.side === side && u.alive > 0))?.index ?? -1;

export interface RemoteOpts { side: 0 | 1 | null; /** host's name for the terrain check */ field: BattleField; /** verdict: who won according to this browser's own frames; null = the ending does not add up */ onEnd?: (r: BattleResult, verdict: 0 | 1 | null) => void; /** first good frame is in */ onLive?: () => void }
/** A battle happening in somebody else's browser. Same surface as BattleSim. */
export class RemoteBattleSim implements BattleSimApi {
  field: BattleField; soldiers: Soldiers; units: BUnit[]; phase: BattleSimApi['phase'] = 'deploy'; time = 0; balance = .5; captureProgress = 0; timeLimit: number; localSide: 0 | 1 | null; ai: [boolean, boolean] = [false, false];
  heroes: [HeroState | null, HeroState | null] = [null, null]; inputs: [HeroInput, HeroInput] = [emptyInput(), emptyInput()]; ready: [boolean, boolean] = [false, false]; deployLeft = DEPLOY_SECONDS;
  rtt = 0; /** newest frame received, ms ago */ get silence() { return now() - this.heard; } bytesIn = 0; frames = 0; mismatch = false;
  private dec: SnapDecoder; private q: Snapshot[] = []; private a: Snapshot | null = null; private fresh = true; private off = Infinity; private jitter = 0; private delay = 120; private heard = now(); private events: BattleEvent[] = []; private last = now(); private asked = 0; private pinged = 0;
  private latch = 0; private sentInput = 0; private wish: number | null = null; private wishAt = 0; private freed = -1e9; private pred: { s: number; x: number; z: number; roll: number; dx: number; dz: number } | null = null; private newest: Snapshot | null = null; private conceded = false; private ruled: 0 | 1 | null | undefined = undefined; private generals: [boolean, boolean] | null = null; private out: boolean[]; private prevCapture = 0; private forced: 0 | 1 | null = null; private over = false; private goal: UnitWire[] | null = null; private heroKills = 0;
  constructor(readonly setup: BattleSetup, init: BattleInit, private link: Link, private o: RemoteOpts) {
    this.field = o.field; this.localSide = o.side; this.timeLimit = init.timeLimit; const n = init.n, f32 = () => new Float32Array(n);
    this.mismatch = init.walls !== this.field.walls.length || init.heights !== fieldPrint(this.field.heights);
    const S = this.soldiers = { n, x: f32(), y: f32(), z: f32(), rot: f32(), speed: f32(), anim: new Uint8Array(n), animT: f32(), hp: f32(), unit: new Uint16Array(n), seed: f32(), show: new Uint8Array(n) };
    this.units = init.units.map((u, index) => { const def = UNIT[u.def]; for (let i = u.first; i < u.first + u.count; i++) { S.unit[i] = index; S.hp[i] = def.hp; S.seed[i] = (Math.imul(i + 1, 2654435761) >>> 0) / 4294967296; S.animT[i] = S.seed[i] * 2; }
      return { index, uid: u.uid, side: u.side, def, first: u.first, count: u.count, alive: u.count, x: 0, z: 0, facing: u.side ? Math.PI : 0, width: u.width, formation: u.formation, morale: 100, fatigue: 0, ammo: def.ammo ?? 0, kills: 0, xp: u.xp, state: 'idle', running: false, fireAtWill: true, guard: false, skirmish: false, target: null, dest: null, isGeneral: u.isGeneral, possessed: false, abilities: u.abilities.map(id => ({ id, cd: 0, active: 0 })), effects: [] } satisfies BUnit; });
    this.dec = new SnapDecoder(init); this.out = this.units.map(() => false);
  }
  /* ── inbound ── */
  onBin(b: Uint8Array) {
    const t = now(); this.heard = t; this.bytesIn += b.length; this.frames++; const s = this.dec.decode(b); if (!s) { if (t - this.asked > 1000) { this.asked = t; this.link.json({ t: 'sync' } satisfies Peer); } return; }
    /* clock: smallest transit seen, leaking slowly so drift is followed; jitter widens the buffer */
    const lag = t - s.stamp; this.off = this.off === Infinity || lag < this.off ? lag : this.off + Math.min(.4, (lag - this.off) * .01); this.jitter += (Math.abs(lag - this.off) - this.jitter) * .08; const want = clamp(105 + this.jitter * 1.6, 115, 320); this.delay += (want - this.delay) * (want > this.delay ? .25 : .02);
    if (!this.newest) this.o.onLive?.(); this.judge(s); this.newest = s; this.q.push(s); if (this.q.length > 28) this.take();
  }
  onJson(d: Peer) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'pong' && fin(d.c) && this.localSide != null) { const r = now() - d.c; this.rtt = this.rtt ? this.rtt + (r - this.rtt) * .4 : r; }
  }
  /** the referee ended it: the other side is gone */
  forceEnd(winner: 0 | 1) { if (this.over) return; this.forced = winner; this.phase = 'over'; this.events.push({ t: 'end', winner }); this.end(); }
  private end() { if (this.over) return; this.over = true; this.o.onEnd?.(this.result(), this.verdict); }
  get verdict(): 0 | 1 | null { return this.conceded ? (this.localSide ? 0 : 1) : this.ruled ?? null; }
  /**
   * Keeps my own ledger of who is still fighting, from every frame as it arrives, and rules on the ending myself.
   * The simulation marks all losers shattered in the final frame, so that frame's unit states prove nothing: only routs
   * and deaths seen along the way, a town that was already falling, or the clock can hand the host a win.
   */
  private judge(s: Snapshot) {
    if (this.ruled !== undefined) return; const over = PHASES[s.phase] === 'over', live = PHASES[s.phase] === 'fight';
    s.units.forEach((u, i) => { if (!u.fresh) return; const st = STATES[u.state], gone = u.alive <= 0 || !!(u.bits & U_GONE); if (live) this.out[i] = gone || st === 'routing' || st === 'shattered' || st === 'dead'; else if (gone) this.out[i] = true; });
    for (const e of s.events) if (e.t === 'rout' || e.t === 'shatter') this.out[e.unit] = true; else if (e.t === 'rally') this.out[e.unit] = false;
    const end = s.events.find(e => e.t === 'end'); if (!end) { this.prevCapture = s.capture; return; }
    const steady = [0, 1].map(k => this.units.some(u => u.side === k && !this.out[u.index])); this.generals = s.generals;
    if (!over) this.ruled = null; /* the host says it lost: nobody lies in that direction */ else if (end.winner === 1) this.ruled = 1;
    else if (steady[0] !== steady[1]) this.ruled = steady[0] ? 0 : 1; else if (this.field.capture && s.capture > .99 && this.prevCapture > .7) this.ruled = 0; else this.ruled = s.time >= this.timeLimit - 1 ? 1 : null;
  }

  /* ── playback ── */
  private take() {
    const s = this.q.shift(); if (!s) return; const S = this.soldiers, first = !this.a, old = this.a; this.a = s; this.fresh = true;
    this.time = s.time; this.balance = s.balance; this.captureProgress = s.capture; this.ready = [s.ready[0], s.ready[1]]; this.deployLeft = s.deployLeft; if (!this.over) this.phase = PHASES[s.phase] ?? 'fight';
    for (let i = 0; i < S.n; i++) { const f = s.flags[i], an = f & 15, was = old ? old.flags[i] : -1; S.show[i] = f & F_SHOW ? 1 : 0; if (was < 0 || an !== (was & 15) || (f ^ was) & F_PARITY) { S.anim[i] = an; S.animT[i] = first && an !== Anim.Dead ? S.seed[i] * 2 : an === Anim.Dead ? 9 : 0; if (an === Anim.Dead || an === Anim.Die) S.hp[i] = 0; } }
    if (this.localSide != null) { const h = s.heroes[this.localSide]; if (h) { if (h.kills > this.heroKills) this.heroKills = h.kills; } }
    this.heroes = [s.heroes[0], s.heroes[1]]; { const me = this.localSide, h = me == null ? null : this.heroes[me]; /* frames in flight still show the boots I just left */ if (me != null && h && (now() - this.freed < 1200 || this.wish != null && h.unit !== this.wish)) this.heroes[me] = null; else if (h) this.wish = null; }
    for (const w of s.walls) { const k = this.field.walls[w.id]; if (k) { k.hp = w.hp; k.broken = w.broken; } }
    this.goal = s.units; s.units.forEach((g, i) => { const u = this.units[i]; u.width = g.width; u.morale = g.morale; u.fatigue = g.fatigue; u.ammo = g.ammo; u.alive = g.alive; u.kills = g.kills; u.state = STATES[g.state] ?? 'idle'; u.formation = FORMATIONS[g.formation] ?? 'line'; u.running = !!(g.bits & 1); u.fireAtWill = !!(g.bits & 2); u.guard = !!(g.bits & 4); u.skirmish = !!(g.bits & 8); u.possessed = !!(g.bits & 16); u.target = g.bits & 32 ? g.target : null; u.dest = g.dest; u.abilities.forEach((a, k) => { a.cd = g.cds[k]; a.active = g.act[k]; }); if (first) { u.x = g.x; u.z = g.z; u.facing = g.facing; } });
    for (const x of s.extra) { const u = this.units[x.u]; if (u) { u.effects = x.e; u.statusText = x.s; } }
    const stale = this.q.length > 8; for (const e of s.events) { if (stale && (e.t === 'missile' || e.t === 'impact' || e.t === 'hit')) continue; this.events.push(e); if (e.t === 'end' && !this.over) { this.forced ??= e.winner; this.end(); } }
    if (old && old !== this.newest) this.dec.recycle(old);
  }
  step(_dt: number) {
    const t = now(), dt = Math.min(.25, (t - this.last) / 1000); this.last = t; this.talk(t); const at = t - this.off - this.delay;
    while (this.q.length && (!this.a || this.q[0].stamp <= at)) this.take(); const a = this.a; if (!a) return; const b = this.q[0], S = this.soldiers, F = this.field;
    const span = b ? Math.max(20, b.stamp - a.stamp) : 1, k = b ? clamp((at - a.stamp) / span) : 0, src = b ?? a, fresh = this.fresh; this.fresh = false;
    for (let i = 0; i < S.n; i++) {
      S.animT[i] += dt; if (!S.show[i]) continue; const ax = a.x[i], az = a.z[i], dx = src.x[i] - ax, dz = src.z[i] - az, far = dx * dx + dz * dz > 200, x = far ? ax : ax + dx * k, z = far ? az : az + dz * k;
      if (b && !far) { const v = Math.sqrt(dx * dx + dz * dz) / span * 1000; S.speed[i] += (v - S.speed[i]) * Math.min(1, dt * 9); } else S.speed[i] *= .9;
      const r = angle8(a.rot[i]), d = angDiff(r, angle8(src.rot[i])); let rot = r + d * k; const ease = angDiff(S.rot[i], rot); rot = S.rot[i] + ease * (fresh && Math.abs(ease) > 2.6 ? 1 : Math.min(1, dt * 14)); S.rot[i] = rot;
      if (x !== S.x[i] || z !== S.z[i] || fresh) { S.x[i] = x; S.z[i] = z; S.y[i] = F.heightAt(x, z) + a.yoff[i] + (src.yoff[i] - a.yoff[i]) * k; }
    }
    if (this.goal) { const e = 1 - Math.exp(-dt * 7); for (let i = 0; i < this.units.length; i++) { const u = this.units[i], g = this.goal[i]; u.x += (g.x - u.x) * e; u.z += (g.z - u.z) * e; u.facing += angDiff(u.facing, g.facing) * e; } }
    this.predict(dt);
  }
  /** My own hero answers the stick immediately and is steered back towards what the host says. */
  private predict(dt: number) {
    const side = this.localSide, h = side == null ? null : this.heroes[side], n = this.newest; if (side == null || !h || !n || h.hp <= 0) { this.pred = null; return; }
    const S = this.soldiers, s = h.soldier, i = this.inputs[side], d = this.units[h.unit].def, run = d.speed * 2, veh = d.cat === 'monster' && d.count < 12, cav = d.cat === 'cavalry', ml = Math.hypot(i.mx, i.mz), nx = ml > .05 ? i.mx / Math.max(1, ml) : 0, nz = ml > .05 ? i.mz / Math.max(1, ml) : 0;
    /* same numbers the simulation uses, so corrections stay small */
    let sp = i.run && h.stamina > 2 ? (veh || cav ? run * 1.25 : 8) : veh ? Math.max(6, run * .7) : cav ? Math.max(5.5, run * .7) : 5.5; if (i.block) sp *= .45; else if (i.attack || i.heavy) sp = Math.min(sp, 2); if (!this.pred || this.pred.s !== s) this.pred = { s, x: n.x[s], z: n.z[s], roll: 0, dx: 0, dz: 0 };
    const p = this.pred; let vx = nx * sp, vz = nz * sp; if (i.dodge && p.roll <= 0 && h.stamina >= 20) { p.roll = .45; p.dx = ml > .05 ? nx : -Math.sin(i.yaw); p.dz = ml > .05 ? nz : -Math.cos(i.yaw); } if (p.roll > 0) { const v = veh || cav ? 14 : 5.5 + 10 * p.roll; vx = p.dx * v; vz = p.dz * v; p.roll -= dt; }
    const ahead = clamp(this.rtt / 1000 + .09, .09, .35), tx = n.x[s] + vx * ahead, tz = n.z[s] + vz * ahead; p.x += vx * dt; p.z += vz * dt; const ex = tx - p.x, ez = tz - p.z, e = ex * ex + ez * ez > 36 ? 1 : 1 - Math.exp(-dt * 7); p.x += ex * e; p.z += ez * e;
    S.x[s] = p.x; S.z[s] = p.z; S.y[s] = this.field.heightAt(p.x, p.z) + n.yoff[s]; S.speed[s] = Math.hypot(vx, vz);
  }

  /* ── outbound ── */
  private talk(t: number) {
    const side = this.localSide; if (t - this.pinged > 2000 && side != null) { this.pinged = t; this.link.json({ t: 'ping', c: t, rtt: Math.round(this.rtt) } satisfies Peer); }
    if (side == null) return; if (this.wish != null && t - this.wishAt > 2500) this.wish = null;
    const i = this.inputs[side]; if (!this.heroes[side]) return; this.latch |= (i.attack ? 1 : 0) | (i.heavy ? 2 : 0) | (i.dodge ? 4 : 0) | (i.shoot ? 8 : 0) | (i.special ? 16 : 0); if (t - this.sentInput < INPUT_MS) return; this.sentInput = t;
    const l = this.latch; this.latch = 0; this.link.bin(encodeInput({ ...i, attack: !!(l & 1), heavy: !!(l & 2), dodge: !!(l & 4), shoot: !!(l & 8), special: !!(l & 16) }));
  }
  begin() { if (this.localSide == null || this.ready[this.localSide]) return; this.ready[this.localSide] = true; this.link.json({ t: 'ready' } satisfies Peer); }
  order(o: BattleOrder, side: 0 | 1) { if (side === this.localSide && !this.over) this.link.json({ t: 'order', o } satisfies Peer); }
  possess(side: 0 | 1, unit: number | null) {
    if (side !== this.localSide || this.over) return false; if (unit != null) { if (this.heroes[side]?.unit === unit) return true; const u = this.units[unit]; if (!u || u.side !== side || u.alive <= 0 || u.state === 'routing' || u.state === 'shattered') return false; }
    this.link.json({ t: 'possess', unit } satisfies Peer); this.wish = unit; this.wishAt = now(); if (unit == null) this.freed = now(); else this.freed = -1e9; Object.assign(this.inputs[side], emptyInput()); this.latch = 0; this.pred = null; /* the host grants it; the view waits for the next frames */ this.heroes[side] = null; return true;
  }
  drain() { const e = this.events; this.events = []; return e; }
  concede(side: 0 | 1) { if (side !== this.localSide) return; this.link.json({ t: 'concede' } satisfies Peer); this.conceded = true; this.forced ??= side ? 0 : 1; }
  emote(side: 0 | 1, text: string) { const u = general(this.units, side); if (u >= 0) this.events.push({ t: 'bark', unit: u, text }); }
  /** built from my own frames, scaled back to full unit strength the way the simulation does it */
  result(): BattleResult {
    const side = (s: 0 | 1): SideResult => { const r: SideResult = { units: [], generalDead: this.generals?.[s] ?? this.units.some(u => u.side === s && u.isGeneral && u.alive <= 0), lost: 0, kills: 0 }; const mine = this.units.filter(u => u.side === s); this.setup.sides[s].units.forEach((inst, k) => { const u = mine[k], remaining = u.alive > 0 ? clamp(Math.round(u.alive / u.count * inst.count), 1, inst.count) : 0; r.units.push({ uid: inst.uid, remaining, kills: Math.round(u.kills * inst.count / u.count) }); r.lost += inst.count - remaining; }); return r; };
    const sides: [SideResult, SideResult] = [side(0), side(1)]; sides[0].kills = sides[1].lost; sides[1].kills = sides[0].lost; return { id: this.setup.id, winner: this.forced ?? (this.balance >= .5 ? 0 : 1), seconds: Math.round(this.time), sides, heroKills: this.heroKills };
  }
  dispose() { this.q.length = 0; }
}
