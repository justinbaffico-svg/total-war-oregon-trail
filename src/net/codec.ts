/**
 * Binary battle snapshots. Pure TS, no DOM.
 *
 * The socket is ordered and reliable, so every frame is a delta against the previous one and the encoder keeps
 * an exact copy of what the decoder believes (closed loop: errors never build up). For each unit we send how the
 * block moved as a whole; soldiers who kept their place in the block cost nothing, the rest send a 2-byte nudge.
 * A key frame carries everything and is sent on join, reconnect and request.
 *
 * Frame: header · heroes · walls · per-unit records · hot events (binary) · other events (JSON)
 */
import { UNITS } from '@/data/units';
import { Anim, type AbilityId, type BUnit, type BattleSetup, type BattleEvent, type BattleSimApi, type Formation, type HeroInput, type HeroState, type Missile } from '@/core/types';

export const MSG_SNAPSHOT = 1, MSG_INPUT = 2;
const SPAN = 800, Q = SPAN / 65535; // metres per position step (1.2 cm), covers x,z in [-400,400]
const qp = (v: number) => { const q = Math.round((v + SPAN / 2) / Q); return q < 0 ? 0 : q > 65535 ? 65535 : q; };
const dp = (q: number) => q * Q - SPAN / 2;
const TAU = Math.PI * 2;
const qa8 = (r: number) => Math.round(((r % TAU) + TAU) % TAU / TAU * 256) & 255, da8 = (q: number) => q / 256 * TAU;
const qa16 = (r: number) => Math.round(((r % TAU) + TAU) % TAU / TAU * 65536) & 65535, da16 = (q: number) => q / 65536 * TAU;
/** nudge unit: 4 position steps = 4.9 cm, so one signed byte reaches 6.2 m */
const NUDGE = 4, TOL = 8 /* ~10 cm */, TOL_HERO = 2, ROT_TOL = 7 /* ~10 degrees */;
const clampU = (v: number, max: number) => v < 0 || !(v > 0) ? 0 : v > max ? max : Math.round(v);

export const STATES = ['idle', 'moving', 'fighting', 'shooting', 'routing', 'shattered', 'dead'] as const;
export const FORMATIONS: Formation[] = ['line', 'loose', 'column', 'wedge', 'square', 'mob'];
export const PHASES = ['deploy', 'fight', 'over'] as const;
export const MISSILES: Missile[] = ['arrow', 'bolt', 'bullet', 'potato', 'molotov', 'casserole', 'book', 'card', 'frisbee', 'coffee', 'laser', 'firework', 'water', 'football', 'can', 'chip', 'snowball', 'nail', 'sound', 'kombucha', 'golfball', 'drone', 'rock', 'shirt', 'brisket', 'ski', 'air'];
const STATE_BYTES = 27;

/* ───────────── byte IO ───────────── */
class Writer {
  buf = new Uint8Array(1 << 16); dv = new DataView(this.buf.buffer); p = 0;
  need(n: number) { if (this.p + n <= this.buf.length) return; const b = new Uint8Array(Math.max(this.buf.length * 2, this.p + n)); b.set(this.buf); this.buf = b; this.dv = new DataView(b.buffer); }
  u8(v: number) { this.buf[this.p++] = v; } u16(v: number) { this.dv.setUint16(this.p, v, true); this.p += 2; } i16(v: number) { this.dv.setInt16(this.p, v, true); this.p += 2; }
  u32(v: number) { this.dv.setUint32(this.p, v, true); this.p += 4; } f32(v: number) { this.dv.setFloat32(this.p, v, true); this.p += 4; }
}
class Reader {
  dv: DataView; p = 0; constructor(public buf: Uint8Array) { this.dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength); }
  u8() { return this.dv.getUint8(this.p++); } u16() { const v = this.dv.getUint16(this.p, true); this.p += 2; return v; } i16() { const v = this.dv.getInt16(this.p, true); this.p += 2; return v; } i8() { return this.dv.getInt8(this.p++); }
  u32() { const v = this.dv.getUint32(this.p, true); this.p += 4; return v; } f32() { const v = this.dv.getFloat32(this.p, true); this.p += 4; return v; }
}

/* ───────────── shared description of an army, sent once as JSON ───────────── */
export interface UnitInit { uid: string; side: 0 | 1; def: string; first: number; count: number; width: number; formation: Formation; isGeneral: boolean; xp: number; abilities: AbilityId[] }
export interface BattleInit { t: 'init'; /** the room's match id, never reused */ match: string; n: number; units: UnitInit[]; walls: number; heights: number; timeLimit: number }
/** cheap fingerprint of the terrain: both browsers must have generated the same battlefield */
export function fieldPrint(h: Float32Array) { let a = 0; for (let i = 0; i < h.length; i += 97) a = (Math.imul(a, 31) + Math.round(h[i] * 20)) | 0; return a; }
export function describe(sim: BattleSimApi, match: string): BattleInit {
  return { t: 'init', match, n: sim.soldiers.n, walls: sim.field.walls.length, heights: fieldPrint(sim.field.heights), timeLimit: sim.timeLimit, units: sim.units.map(u => ({ uid: u.uid, side: u.side, def: u.def.id, first: u.first, count: u.count, width: u.width, formation: u.formation, isGeneral: u.isGeneral, xp: u.xp, abilities: u.abilities.map(a => a.id) })) };
}

const ABILITIES = new Set<string>(UNITS.flatMap(u => u.abilities));
/**
 * Checks the host's description against the two armies both players agreed on and returns a rebuilt copy, or a reason.
 * Everything that sizes an array or indexes one is settled here, before anything is allocated.
 */
export function checkInit(raw: unknown, setup: BattleSetup, scale: number, match: string, walls: number): BattleInit | string {
  const d = raw as BattleInit; if (!d || typeof d !== 'object' || d.t !== 'init' || d.match !== match || !Array.isArray(d.units)) return 'not a battlefield';
  const agreed = ([0, 1] as const).flatMap(side => setup.sides[side].units.map((u, k) => ({ side, uid: u.uid, def: u.def, xp: u.xp, count: u.count, lead: k === 0 && !!setup.sides[side].general }))); if (d.units.length !== agreed.length || d.units.length > 64) return 'wrong armies';
  const units: UnitInit[] = []; let first = 0;
  for (let i = 0; i < agreed.length; i++) {
    const a = agreed[i], u = d.units[i]; if (!u || typeof u !== 'object' || u.uid !== a.uid || u.side !== a.side || u.def !== a.def || !!u.isGeneral !== a.lead) return 'wrong armies';
    if (!Number.isInteger(u.count) || u.count < 1 || Math.abs(u.count - a.count * scale) > 1 || u.first !== first) return 'wrong headcount';
    if (!Number.isFinite(u.width) || !FORMATIONS.includes(u.formation) || !Array.isArray(u.abilities) || u.abilities.length > 8 || !u.abilities.every(x => ABILITIES.has(x))) return 'garbled unit';
    units.push({ uid: a.uid, side: a.side, def: a.def, first, count: u.count, width: Math.min(400, Math.max(.5, u.width)), formation: u.formation, isGeneral: a.lead, xp: a.xp, abilities: [...u.abilities] }); first += u.count;
  }
  if (d.n !== first || first > 65535) return 'wrong headcount'; if (d.walls !== walls) return 'different battlefield'; if (!Number.isFinite(d.timeLimit) || d.timeLimit < 60 || d.timeLimit > 7200) return 'bad clock';
  return { t: 'init', match, n: first, units, walls, heights: Number.isFinite(d.heights) ? d.heights : 0, timeLimit: d.timeLimit };
}

/* ───────────── snapshot ───────────── */
export interface Snapshot {
  /** which generals are dead; only meaningful once the battle is over */ generals: [boolean, boolean]; seq: number; /** sender clock, ms */ stamp: number; time: number; phase: 0 | 1 | 2; ready: [boolean, boolean]; deployLeft: number; balance: number; capture: number; key: boolean;
  heroes: [HeroState | null, HeroState | null]; walls: { id: number; hp: number; broken: boolean }[];
  /** decoder-owned copies of every soldier at this instant */ x: Float32Array; z: Float32Array; rot: Uint8Array; yoff: Float32Array; flags: Uint8Array;
  units: UnitWire[]; events: BattleEvent[]; extra: Extra[]; bytes: number;
}
export type Extra = { t: 'fx'; u: number; e: string[]; s?: string };
export interface UnitWire { /** the state block arrived with this very frame */ fresh: boolean; x: number; z: number; facing: number; width: number; morale: number; fatigue: number; ammo: number; alive: number; kills: number; state: number; formation: number; bits: number; target: number; dest: { x: number; z: number; facing: number } | null; cds: number[]; act: number[] }
/** soldier flags byte: anim (4 bits) · show · restart parity · lifted */
/** unit bits: left the field for good */
export const U_GONE = 128;
export const F_SHOW = 16, F_PARITY = 32, F_LIFT = 64;
const HOT = new Set<BattleEvent['t']>(['missile', 'impact', 'hit', 'death']);
export interface SnapMeta { stamp: number; ready: [boolean, boolean]; deployLeft: number; key: boolean; generals?: [boolean, boolean] }

export class SnapEncoder {
  private w = new Writer(); private seq = 0; private n: number;
  private qx: Int32Array; private qz: Int32Array; private rot: Uint8Array; private flags: Uint8Array; private yoff: Uint8Array; private animT: Float32Array;
  private ucx: Float64Array; private ucz: Float64Array; private last: Uint8Array[]; private fx: string[]; private wallHp: Float64Array;
  constructor(private sim: BattleSimApi) {
    const n = this.n = sim.soldiers.n, u = sim.units.length; this.qx = new Int32Array(n); this.qz = new Int32Array(n); this.rot = new Uint8Array(n); this.flags = new Uint8Array(n); this.yoff = new Uint8Array(n); this.animT = new Float32Array(n);
    this.ucx = new Float64Array(u); this.ucz = new Float64Array(u); this.last = sim.units.map(() => new Uint8Array(0)); this.fx = sim.units.map(() => ''); this.wallHp = new Float64Array(sim.field.walls.length).fill(-1);
  }
  encode(meta: SnapMeta, events: BattleEvent[]): Uint8Array {
    const sim = this.sim, S = sim.soldiers, w = this.w, key = meta.key || this.seq === 0; w.p = 0; w.need(1 << 14); const extra: Extra[] = [];
    w.u8(MSG_SNAPSHOT); w.u8((key ? 1 : 0) | (meta.ready[0] ? 2 : 0) | (meta.ready[1] ? 4 : 0) | PHASES.indexOf(sim.phase) << 3 | (meta.generals?.[0] ? 32 : 0) | (meta.generals?.[1] ? 64 : 0)); w.u16(this.seq++ & 65535); w.u32(meta.stamp >>> 0); w.f32(sim.time); w.u8(clampU(meta.deployLeft, 255)); w.u16(clampU(sim.balance * 65535, 65535)); w.u16(clampU(sim.captureProgress * 65535, 65535));
    /* heroes */
    const H = sim.heroes; w.u8((H[0] ? 1 : 0) | (H[1] ? 2 : 0));
    for (const h of H) if (h) { w.u16(h.soldier); w.u8(h.unit); w.f32(h.hp); w.f32(h.hpMax); w.f32(h.stamina); w.f32(h.specialCd); w.u16(clampU(h.combo, 65535)); w.u16(clampU(h.kills, 65535)); }
    /* walls */
    const walls = sim.field.walls, at = w.p; let nw = 0; w.u16(0);
    for (let i = 0; i < walls.length; i++) { const hp = walls[i].broken ? 0 : clampU(walls[i].hp, 65534) + 1; if (hp === this.wallHp[i] && !key) continue; this.wallHp[i] = hp; w.u16(i); w.u16(hp); nw++; }
    w.dv.setUint16(at, nw, true);
    /* units */
    for (let ui = 0; ui < sim.units.length; ui++) this.unit(sim.units[ui], ui, key, extra, H[0]?.soldier ?? -1, H[1]?.soldier ?? -1);
    w.u8(255);
    /* events */
    const hot = w.p; let n = 0, hits = 0, shots = 0; w.u16(0); const cold: BattleEvent[] = [];
    for (const e of events) {
      if (!HOT.has(e.t)) { cold.push(e); continue; } w.need(32);
      if (e.t === 'missile') { if (shots++ > 160) continue; w.u8(1); w.u8(MISSILES.indexOf(e.kind) | e.side << 7); w.u16(qp(e.x0)); w.u16(qp(e.z0)); w.u16(qp(e.x1)); w.u16(qp(e.z1)); w.i16(Math.round(e.y0 * 50)); w.i16(Math.round(e.y1 * 50)); w.u16(clampU(e.dur * 1000, 65535)); w.u16(clampU(e.arc * 100, 65535)); w.u8(clampU(e.splash * 10, 255)); }
      else if (e.t === 'impact') { if (shots++ > 200) continue; w.u8(2); w.u8(MISSILES.indexOf(e.kind)); w.u16(qp(e.x)); w.u16(qp(e.z)); w.i16(Math.round(e.y * 50)); w.u8(clampU(e.splash * 10, 255)); }
      else if (e.t === 'hit') { if (hits++ > 24) continue; w.u8(3); w.u8((e.heavy ? 1 : 0) | (e.block ? 2 : 0)); w.u16(qp(e.x)); w.u16(qp(e.z)); w.i16(Math.round(e.y * 50)); }
      else if (e.t === 'death') { w.u8(4); w.u8(e.heavy ? 1 : 0); w.u16(e.soldier); w.u16(qp(e.x)); w.u16(qp(e.z)); w.i16(Math.round(e.y * 50)); }
      n++;
    }
    w.dv.setUint16(hot, n, true);
    const json = cold.length || extra.length ? new TextEncoder().encode(JSON.stringify([cold, extra])) : null; w.need(4 + (json?.length ?? 0)); w.u16(json?.length ?? 0); if (json) { w.buf.set(json, w.p); w.p += json.length; }
    return w.buf.slice(0, w.p);
  }
  private unit(u: BUnit, ui: number, key: boolean, extra: Extra[], h0: number, h1: number) {
    const S = this.sim.soldiers, w = this.w, a = u.first, n = u.count, end = a + n; w.need(STATE_BYTES + 40 + n * 10);
    const start = w.p; w.u8(ui); const bitsAt = w.p; w.u8(0); let bits = 0;
    /* state block: only when a quantised byte changed, and at half rate */
    if (key || ((this.seq + ui) & 1) === 0) {
      const p = w.p; w.u16(qp(u.x)); w.u16(qp(u.z)); w.u16(qa16(u.facing)); w.u16(clampU(u.width * 10, 65535)); w.u8(clampU(u.morale * 2, 255)); w.u8(clampU(u.fatigue * 2, 255)); w.u16(clampU(u.ammo, 65535)); w.u16(clampU(u.alive, 65535)); w.u16(clampU(u.kills, 65535));
      w.u8(STATES.indexOf(u.state) | FORMATIONS.indexOf(u.formation) << 4); w.u8((u.running ? 1 : 0) | (u.fireAtWill ? 2 : 0) | (u.guard ? 4 : 0) | (u.skirmish ? 8 : 0) | (u.possessed ? 16 : 0) | (u.target != null ? 32 : 0) | (u.dest ? 64 : 0) | ((u as { gone?: boolean }).gone ? U_GONE : 0)); w.u8(u.target ?? 0);
      if (u.dest) { w.u16(qp(u.dest.x)); w.u16(qp(u.dest.z)); w.u16(qa16(u.dest.facing)); }
      for (const b of u.abilities) { w.u8(clampU(Math.ceil(b.cd * 2), 255)); w.u8(clampU(Math.ceil(b.active * 4), 255)); }
      const now = w.buf.subarray(p, w.p), was = this.last[ui]; let same = !key && was.length === now.length; for (let i = 0; same && i < now.length; i++) same = now[i] === was[i];
      if (same) w.p = p; else { this.last[ui] = now.slice(); bits |= 1; }
      const fx = JSON.stringify([u.effects, u.statusText ?? '']); if (fx !== this.fx[ui] || key) { this.fx[ui] = fx; extra.push({ t: 'fx', u: ui, e: [...u.effects], ...(u.statusText ? { s: u.statusText } : {}) }); }
    }
    /* how the living moved as a block since the last frame */
    let mx = 0, mz = 0, c = 0; for (let i = a; i < end; i++) { const an = S.anim[i]; if (!S.show[i] || an === Anim.Dead || an === Anim.Die) continue; mx += qp(S.x[i]) - this.qx[i]; mz += qp(S.z[i]) - this.qz[i]; c++; }
    let bx = c ? Math.round(mx / c) : 0, bz = c ? Math.round(mz / c) : 0; if (key || Math.abs(bx) + Math.abs(bz) < 3 || Math.abs(bx) > 32000 || Math.abs(bz) > 32000) bx = bz = 0;
    if (bx || bz) { bits |= 2; w.i16(bx); w.i16(bz); }
    if (key) {
      bits |= 32; for (let i = a; i < end; i++) { this.qx[i] = qp(S.x[i]); this.qz[i] = qp(S.z[i]); this.rot[i] = qa8(S.rot[i]); this.flags[i] = this.flag(i, this.flags[i] & F_PARITY); this.animT[i] = S.animT[i]; w.u16(this.qx[i]); w.u16(this.qz[i]); w.u8(this.rot[i]); w.u8(this.flags[i]); if (this.flags[i] & F_LIFT) w.u8(this.yoff[i]); }
    } else {
      const mb = (n + 7) >> 3, pm = w.p; w.buf.fill(0, pm, pm + mb); w.p += mb; let any = false;
      for (let i = a; i < end; i++) {
        if ((bx || bz) && alive(this.flags[i])) { this.qx[i] += bx; this.qz[i] += bz; } if (!S.show[i] && !(this.flags[i] & F_SHOW)) continue;
        const x = qp(S.x[i]), z = qp(S.z[i]), dx = x - this.qx[i], dz = z - this.qz[i], tol = i === h0 || i === h1 ? TOL_HERO : TOL; if (Math.abs(dx) <= tol && Math.abs(dz) <= tol) continue;
        any = true; w.buf[pm + ((i - a) >> 3)] |= 1 << ((i - a) & 7); const nx = Math.round(dx / NUDGE), nz = Math.round(dz / NUDGE);
        if (Math.abs(nx) < 127 && Math.abs(nz) < 127) { w.u8(nx & 255); w.u8(nz & 255); this.qx[i] += nx * NUDGE; this.qz[i] += nz * NUDGE; } else { w.u8(0x80); w.u16(x); w.u16(z); this.qx[i] = x; this.qz[i] = z; }
      }
      if (any) bits |= 4; else w.p = pm;
      const am = w.p; w.buf.fill(0, am, am + mb); w.p += mb; any = false;
      for (let i = a; i < end; i++) {
        const an = S.anim[i], t = S.animT[i], again = an === (this.flags[i] & 15) && t + .05 < this.animT[i] && (an === Anim.Attack || an === Anim.Shoot || an === Anim.Hit); this.animT[i] = t;
        const old = this.yoff[i], f = this.flag(i, again ? (this.flags[i] ^ F_PARITY) & F_PARITY : this.flags[i] & F_PARITY), r = qa8(S.rot[i]); let dr = Math.abs(r - this.rot[i]); if (dr > 128) dr = 256 - dr;
        if (f === this.flags[i] && dr <= (i === h0 || i === h1 ? 1 : ROT_TOL) && Math.abs(old - this.yoff[i]) < 3) { this.yoff[i] = old; continue; }
        any = true; w.buf[am + ((i - a) >> 3)] |= 1 << ((i - a) & 7); this.flags[i] = f; this.rot[i] = r; w.u8(r); w.u8(f); if (f & F_LIFT) w.u8(this.yoff[i]);
      }
      if (any) bits |= 8; else w.p = am;
    }
    if (!bits) { w.p = start; return; } w.buf[bitsAt] = bits;
  }
  /** packs anim/show and measures height above the terrain (walls, ladders, drones) */
  private flag(i: number, parity: number) {
    const S = this.sim.soldiers, lift = S.show[i] ? S.y[i] - this.sim.field.heightAt(S.x[i], S.z[i]) : 0, q = lift > .3 ? clampU(lift * 8, 255) : 0; this.yoff[i] = q;
    return (S.anim[i] & 15) | (S.show[i] ? F_SHOW : 0) | parity | (q ? F_LIFT : 0);
  }
}
const alive = (f: number) => !!(f & F_SHOW) && (f & 15) !== Anim.Dead && (f & 15) !== Anim.Die;

const need = (ok: boolean) => { if (!ok) throw new RangeError('bad frame'); };
const text = (v: unknown, max: number): string => { need(typeof v === 'string'); return (v as string).slice(0, max); };
const real = (v: unknown, lo = -1e4, hi = 1e4): number => { need(typeof v === 'number' && v >= lo && v <= hi); return v as number; };
const index = (v: unknown, n: number): number => { need(Number.isInteger(v) && (v as number) >= 0 && (v as number) < n); return v as number; };

export class SnapDecoder {
  private qx: Int32Array; private qz: Int32Array; private rot: Uint8Array; private flags: Uint8Array; private yoff: Float32Array; private units: UnitWire[]; private pool: Snapshot[] = []; private seq = -1;
  /** next state under construction: swapped in only when a whole frame has been read and checked */ private w: { qx: Int32Array; qz: Int32Array; rot: Uint8Array; flags: Uint8Array; yoff: Float32Array }; rejected = 0;
  constructor(private init: BattleInit) {
    const n = init.n; this.qx = new Int32Array(n); this.qz = new Int32Array(n); this.rot = new Uint8Array(n); this.flags = new Uint8Array(n); this.yoff = new Float32Array(n); this.w = { qx: new Int32Array(n), qz: new Int32Array(n), rot: new Uint8Array(n), flags: new Uint8Array(n), yoff: new Float32Array(n) };
    this.units = init.units.map(u => ({ fresh: false, x: 0, z: 0, facing: 0, width: u.width, morale: 0, fatigue: 0, ammo: 0, alive: u.count, kills: 0, state: 0, formation: 0, bits: 0, target: 0, dest: null, cds: u.abilities.map(() => 0), act: u.abilities.map(() => 0) }));
  }
  recycle(s: Snapshot) { if (this.pool.length < 6) this.pool.push(s); }
  /** null when a frame is missing or damaged: nothing has changed, and the caller should ask for a key frame */
  decode(buf: Uint8Array): Snapshot | null {
    if (buf.length < 24 || buf.length > 65536 || buf[0] !== MSG_SNAPSHOT) { this.rejected++; return null; }
    const key = !!(buf[1] & 1), seq = buf[2] | buf[3] << 8; if (!key && (this.seq < 0 || seq !== ((this.seq + 1) & 65535))) return null;
    const n = this.init.n, s: Snapshot = this.pool.pop() ?? { generals: [false, false], seq: 0, stamp: 0, time: 0, phase: 0, ready: [false, false], deployLeft: 0, balance: 0, capture: 0, key, heroes: [null, null], walls: [], x: new Float32Array(n), z: new Float32Array(n), rot: new Uint8Array(n), yoff: new Float32Array(n), flags: new Uint8Array(n), units: [], events: [], extra: [], bytes: 0 };
    const w = this.w; w.qx.set(this.qx); w.qz.set(this.qz); w.rot.set(this.rot); w.flags.set(this.flags); w.yoff.set(this.yoff);
    try { this.read(buf, s, key, seq); } catch { this.rejected++; this.recycle(s); return null; }
    /* commit */
    this.w = { qx: this.qx, qz: this.qz, rot: this.rot, flags: this.flags, yoff: this.yoff }; this.qx = w.qx; this.qz = w.qz; this.rot = w.rot; this.flags = w.flags; this.yoff = w.yoff; this.units = s.units.map(u => ({ ...u, cds: [...u.cds], act: [...u.act] })); this.seq = seq;
    return s;
  }
  /** throws on anything out of range; touches only `s` and the working copy */
  private read(buf: Uint8Array, s: Snapshot, key: boolean, seq: number) {
    const init = this.init, n = init.n, { qx, qz, rot, flags, yoff } = this.w, r = new Reader(buf), units = this.units.map(u => ({ ...u, fresh: false, cds: [...u.cds], act: [...u.act] })); r.p = 1; const b = r.u8(); r.p = 4;
    const phase = b >> 3 & 3; need(phase < PHASES.length); s.seq = seq; s.key = key; s.bytes = buf.length; s.ready = [!!(b & 2), !!(b & 4)]; s.generals = [!!(b & 32), !!(b & 64)]; s.phase = phase as 0; s.stamp = r.u32(); s.time = real(r.f32(), 0, 1e5); s.deployLeft = r.u8(); s.balance = r.u16() / 65535; s.capture = r.u16() / 65535;
    const hb = r.u8(); s.heroes = [null, null];
    for (const k of [0, 1] as const) if (hb & 1 << k) { const soldier = index(r.u16(), n), unit = index(r.u8(), units.length), u = init.units[unit]; need(u.side === k && soldier >= u.first && soldier < u.first + u.count); s.heroes[k] = { soldier, unit, hp: real(r.f32(), -1e6, 1e6), hpMax: real(r.f32(), 0, 1e6), stamina: real(r.f32()), specialCd: real(r.f32()), combo: r.u16(), kills: r.u16() }; }
    s.walls = []; const nw = r.u16(); need(nw <= init.walls); for (let i = 0; i < nw; i++) { const id = index(r.u16(), init.walls), hp = r.u16(); s.walls.push({ id, hp: Math.max(0, hp - 1), broken: hp === 0 }); }
    let prev = -1, seen = 0; const flag = (i: number, f: number) => { need((f & 15) <= Anim.Climb); flags[i] = f; yoff[i] = f & F_LIFT ? r.u8() / 8 : 0; };
    for (;;) {
      const ui = r.u8(); if (ui === 255) break; need(ui < units.length && ui > prev); prev = ui; seen++; const def = init.units[ui], u = units[ui], bits = r.u8(), a = def.first, c = def.count; need(key ? (bits & ~2) === 33 : (bits & ~15) === 0);
      if (bits & 1) {
        u.fresh = true; u.x = dp(r.u16()); u.z = dp(r.u16()); u.facing = da16(r.u16()); u.width = r.u16() / 10; u.morale = r.u8() / 2; u.fatigue = r.u8() / 2; u.ammo = r.u16(); u.alive = r.u16(); u.kills = r.u16(); const sf = r.u8(); u.state = sf & 15; u.formation = sf >> 4; u.bits = r.u8(); u.target = r.u8(); need(u.alive <= c && u.state < STATES.length && u.formation < FORMATIONS.length && (!(u.bits & 32) || u.target < units.length));
        u.dest = u.bits & 64 ? { x: dp(r.u16()), z: dp(r.u16()), facing: da16(r.u16()) } : null; for (let i = 0; i < u.cds.length; i++) { u.cds[i] = r.u8() / 2; u.act[i] = r.u8() / 4; }
      }
      if (bits & 2) { const bx = r.i16(), bz = r.i16(); for (let i = a; i < a + c; i++) if (alive(flags[i])) { qx[i] += bx; qz[i] += bz; } }
      if (bits & 32) for (let i = a; i < a + c; i++) { qx[i] = r.u16(); qz[i] = r.u16(); rot[i] = r.u8(); flag(i, r.u8()); }
      const mb = (c + 7) >> 3;
      if (bits & 4) { const m = r.p; r.p += mb; need(r.p <= buf.length); for (let i = 0; i < c; i++) if (buf[m + (i >> 3)] & 1 << (i & 7)) { const dx = r.i8(); if (dx === -128) { qx[a + i] = r.u16(); qz[a + i] = r.u16(); } else { qx[a + i] += dx * NUDGE; qz[a + i] += r.i8() * NUDGE; } } }
      if (bits & 8) { const m = r.p; r.p += mb; need(r.p <= buf.length); for (let i = 0; i < c; i++) if (buf[m + (i >> 3)] & 1 << (i & 7)) { rot[a + i] = r.u8(); flag(a + i, r.u8()); } }
    }
    need(!key || seen === units.length);
    for (let i = 0; i < n; i++) { need(qx[i] > -2000 && qx[i] < 67535 && qz[i] > -2000 && qz[i] < 67535); s.x[i] = qx[i] * Q - SPAN / 2; s.z[i] = qz[i] * Q - SPAN / 2; } s.rot.set(rot); s.flags.set(flags); s.yoff.set(yoff); s.units = units; s.events = [];
    for (let k = r.u16(); k > 0; k--) {
      const t = r.u8(), f = r.u8();
      if (t === 1) { const x0 = dp(r.u16()), z0 = dp(r.u16()), x1 = dp(r.u16()), z1 = dp(r.u16()), y0 = r.i16() / 50, y1 = r.i16() / 50, dur = r.u16() / 1000, arc = r.u16() / 100, splash = r.u8() / 10; s.events.push({ t: 'missile', kind: MISSILES[f & 127] ?? 'rock', side: f >> 7 as 0 | 1, x0, y0, z0, x1, y1, z1, dur, arc, splash }); }
      else if (t === 2) { const x = dp(r.u16()), z = dp(r.u16()), y = r.i16() / 50; s.events.push({ t: 'impact', kind: MISSILES[f] ?? 'rock', x, y, z, splash: r.u8() / 10 }); }
      else if (t === 3) { const x = dp(r.u16()), z = dp(r.u16()); s.events.push({ t: 'hit', x, z, y: r.i16() / 50, heavy: !!(f & 1), block: !!(f & 2) }); }
      else { need(t === 4); const soldier = index(r.u16(), n), x = dp(r.u16()), z = dp(r.u16()); s.events.push({ t: 'death', soldier, x, z, y: r.i16() / 50, heavy: !!(f & 1) }); }
    }
    const jl = r.u16(); need(r.p + jl === buf.length); s.extra = [];
    if (jl) {
      const j = JSON.parse(new TextDecoder().decode(buf.subarray(r.p, r.p + jl))) as [unknown[], Extra[]]; need(Array.isArray(j) && Array.isArray(j[0]) && Array.isArray(j[1]) && j[0].length <= 4096 && j[1].length <= 4 * units.length);
      for (const e of j[0]) { const c = this.cold(e); if (c) s.events.push(c); }
      for (const x of j[1]) { need(!!x && typeof x === 'object' && Array.isArray(x.e) && x.e.length <= 32); s.extra.push({ t: 'fx', u: index(x.u, units.length), e: x.e.map(q => text(q, 40)), ...(x.s != null ? { s: text(x.s, 80) } : {}) }); }
    }
  }
  /** rebuilds one JSON event; an unknown kind is skipped so a newer host does not break an older guest */
  private cold(raw: unknown): BattleEvent | null {
    const e = raw as Record<string, unknown>, U = this.init.units.length, xz = () => ({ x: real(e.x), z: real(e.z) }), side = () => index(e.side, 2) as 0 | 1; need(!!e && typeof e === 'object');
    switch (e.t) {
      case 'charge': return { t: 'charge', unit: index(e.unit, U), ...xz() }; case 'rout': case 'rally': case 'shatter': return { t: e.t, unit: index(e.unit, U) };
      case 'ability': need(ABILITIES.has(e.id as string)); return { t: 'ability', unit: index(e.unit, U), id: e.id as AbilityId, ...xz(), r: real(e.r, 0, 1000) };
      case 'wall': return { t: 'wall', wall: index(e.wall, this.init.walls), ...xz(), broken: !!e.broken }; case 'bark': return { t: 'bark', unit: index(e.unit, U), text: text(e.text, 160) };
      case 'announce': return { t: 'announce', text: text(e.text, 200), tone: e.tone === 'good' || e.tone === 'bad' ? e.tone : 'info' }; case 'capture': return { t: 'capture', pct: real(e.pct, 0, 1), side: side() };
      case 'heroHit': return { t: 'heroHit', dmg: real(e.dmg, 0, 1e6) }; case 'heroKill': return { t: 'heroKill', n: index(e.n, 65536) }; case 'heroDead': return { t: 'heroDead' }; case 'end': return { t: 'end', winner: index(e.winner, 2) as 0 | 1 };
    }
    return null;
  }
}
/** angle byte → radians */
export const angle8 = da8;

/* ───────────── hero input: 18 bytes ───────────── */
export function encodeInput(i: HeroInput): Uint8Array {
  const b = new Uint8Array(18), d = new DataView(b.buffer); b[0] = MSG_INPUT; b[1] = (i.run ? 1 : 0) | (i.attack ? 2 : 0) | (i.heavy ? 4 : 0) | (i.block ? 8 : 0) | (i.dodge ? 16 : 0) | (i.shoot ? 32 : 0) | (i.special ? 64 : 0);
  d.setInt8(2, Math.round(Math.max(-1, Math.min(1, i.mx || 0)) * 127)); d.setInt8(3, Math.round(Math.max(-1, Math.min(1, i.mz || 0)) * 127)); d.setUint16(4, qa16(i.yaw || 0), true); d.setFloat32(6, i.aimX || 0, true); d.setFloat32(10, i.aimZ || 0, true); d.setFloat32(14, i.aimY || 0, true); return b;
}
export function decodeInput(b: Uint8Array, out: HeroInput): boolean {
  if (b.length !== 18 || b[0] !== MSG_INPUT) return false; const d = new DataView(b.buffer, b.byteOffset), f = b[1], x = d.getFloat32(6, true), z = d.getFloat32(10, true), y = d.getFloat32(14, true); if (![x, y, z].every(v => Math.abs(v) < 5000)) return false;
  let mx = d.getInt8(2) / 127, mz = d.getInt8(3) / 127; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } let yaw = da16(d.getUint16(4, true)); if (yaw > Math.PI) yaw -= TAU;
  Object.assign(out, { mx, mz, yaw, run: !!(f & 1), attack: !!(f & 2), heavy: !!(f & 4), block: !!(f & 8), dodge: !!(f & 16), shoot: !!(f & 32), special: !!(f & 64), aimX: x, aimY: y, aimZ: z }); return true;
}
export const emptyInput = (): HeroInput => ({ mx: 0, mz: 0, yaw: 0, run: false, attack: false, heavy: false, block: false, dodge: false, shoot: false, aimX: 0, aimY: 0, aimZ: 0, special: false });
