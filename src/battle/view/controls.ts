import * as THREE from 'three';
import type { BUnit } from '@/core/types';
import { angDiff, clamp } from '@/core/math';
import { settings } from '@/core/settings';
import { defaultWidth, spacing } from './army';
import type { BattleView } from './index';

export interface Slot { u: number; x: number; z: number; f: number; w: number }
interface Ptr { id: number; x: number; y: number; sx: number; sy: number; t: number; type: string; btn: number }
const DRAG = 7;

/** Mouse, keyboard and touch for command mode. Orders go straight to sim.order. */
export class Controls {
  enabled = true; preview: Slot[] = []; line: { ax: number; az: number; bx: number; bz: number } | null = null; hover = -1; hoverWall = -1; mouse = { x: -1, y: -1, in: false }; groups: number[][] = []; private keys = new Set<string>(); private ptr = new Map<number, Ptr>(); private mode: 'none' | 'box' | 'form' | 'rot' | 'pan' | 'place' | 'pinch' = 'none'; private A = new THREE.Vector3(); private B = new THREE.Vector3(); private hasA = false; private box: HTMLDivElement; private lastClick = { t: 0, u: -2, x: 0, y: 0 }; private lastRmb = { t: 0, x: 0, y: 0 }; private pinch = { d: 0, a: 0, x: 0, y: 0 }; private lp = 0; private hoverT = 0; private off: (() => void)[] = []; private grab: { dx: number; dz: number } | null = null; lastPointer = 'mouse';
  constructor(private V: BattleView, private el: HTMLElement, host: HTMLElement) {
    this.box = document.createElement('div'); this.box.style.cssText = 'position:fixed;display:none;border:2px solid #f2e6c9;background:rgba(242,230,201,.12);box-shadow:0 0 0 1px rgba(33,22,14,.7),inset 0 0 0 1px rgba(33,22,14,.35);border-radius:3px;pointer-events:none;z-index:2'; host.append(this.box);
    const on = <K extends keyof WindowEventMap>(t: EventTarget, k: K, f: (e: WindowEventMap[K]) => void, o?: AddEventListenerOptions) => { t.addEventListener(k, f as EventListener, o); this.off.push(() => t.removeEventListener(k, f as EventListener, o)); };
    on(el, 'pointerdown', e => this.down(e)); on(window, 'pointermove', e => this.move(e)); on(window, 'pointerup', e => this.up(e)); on(window, 'pointercancel', e => this.cancel(e.pointerId)); on(el, 'contextmenu', e => e.preventDefault());
    on(el, 'wheel', e => { e.preventDefault(); if (!this.ok) return; const V2 = this.V; V2.skipIntro(); const d = clamp(e.deltaY * (e.deltaMode === 1 ? 18 : 1), -220, 220); if (e.shiftKey && !e.deltaY) return; V2.cam.zoom(Math.exp(d * .0016), V2.groundAt(e.clientX, e.clientY)); }, { passive: false });
    on(window, 'keydown', e => this.key(e)); on(window, 'keyup', e => { this.keys.delete(e.code); }); on(window, 'blur', () => { this.keys.clear(); for (const id of [...this.ptr.keys()]) this.cancel(id); });
    on(document as never, 'mouseleave' as never, () => { this.mouse.in = false; });
  }
  private get ok() { return this.enabled && this.V.mode === 'command'; }
  private get side() { return this.V.sim.localSide; }
  private get deploy() { return this.V.sim.phase === 'deploy'; }
  private mine() { const s = this.side; return this.V.selected.filter(i => this.V.sim.units[i]?.side === s && this.V.sim.units[i].alive > 0); }
  private reset() { this.mode = 'none'; this.preview = []; this.line = null; this.hasA = false; this.grab = null; this.box.style.display = 'none'; clearTimeout(this.lp); }
  private cancel(id: number) { this.ptr.delete(id); if (!this.ptr.size) this.reset(); }

  private down(e: PointerEvent) {
    this.lastPointer = e.pointerType; if (this.V.mode !== 'command') return; if (document.activeElement instanceof HTMLElement && document.activeElement !== this.el) document.activeElement.blur(); if (!this.enabled) return; if (this.V.skipIntro()) return;
    const p: Ptr = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), type: e.pointerType, btn: e.button }; this.ptr.set(e.pointerId, p); this.mouse.x = e.clientX; this.mouse.y = e.clientY;
    try { this.el.setPointerCapture?.(e.pointerId); } catch { /* synthetic pointer */ } const g = this.V.groundAt(e.clientX, e.clientY); this.hasA = !!g; if (g) this.A.copy(g);
    if (e.pointerType === 'touch') {
      if (this.ptr.size === 2) { this.reset(); this.mode = 'pinch'; this.pinchInit(); return; } const u = this.V.pickUnit(e.clientX, e.clientY, 30); if (this.deploy && u >= 0 && this.V.sim.units[u].side === this.side && this.V.selected.includes(u)) { this.startPlace(); return; }
      clearTimeout(this.lp); this.lp = window.setTimeout(() => { if (this.ptr.size === 1 && this.mode === 'none') { navigator.vibrate?.(15); if (this.mine().length && this.hasA) { this.mode = 'form'; this.formation(this.A, this.A); } else this.mode = 'box'; } }, 380); return;
    }
    if (e.button === 0 && this.deploy) { const u = this.V.pickUnit(e.clientX, e.clientY, 20); if (u >= 0 && this.V.sim.units[u].side === this.side) { if (!this.V.selected.includes(u)) this.V.setSelected(e.shiftKey ? [...this.V.selected, u] : [u]); this.grab = { dx: 0, dz: 0 }; } }
    if (e.button === 1) { e.preventDefault(); this.mode = 'rot'; }
  }
  private startPlace() { this.mode = 'place'; const m = this.mine(); let x = 0, z = 0; for (const i of m) { x += this.V.sim.units[i].x; z += this.V.sim.units[i].z; } this.grab = m.length ? { dx: x / m.length - this.A.x, dz: z / m.length - this.A.z } : null; }
  private pinchInit() { const [a, b] = [...this.ptr.values()]; this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }

  private move(e: PointerEvent) {
    if (e.pointerType !== 'touch') { this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.in = true; } if (!this.ok) return; const p = this.ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; const far = Math.hypot(p.x - p.sx, p.y - p.sy), C = this.V.cam;
    if (this.mode === 'pinch' && this.ptr.size >= 2) { const o = this.pinch; this.pinchInit(); const n = this.pinch; C.zoom(clamp(o.d / Math.max(20, n.d), .8, 1.25), this.V.groundAt(n.x, n.y)); C.rotate(angDiff(o.a, n.a)); this.grabPan(n.x - o.x, n.y - o.y); C.yaw = C.tyaw; return; }
    if (this.mode === 'none' && far > (p.type === 'touch' ? 11 : DRAG)) { clearTimeout(this.lp); if (p.type === 'touch') this.mode = 'pan'; else if (p.btn === 0) { if (this.deploy && this.grab) this.startPlace(); else this.mode = 'box'; } else if (p.btn === 2 && this.mine().length) this.mode = 'form'; else if (p.btn === 2) this.mode = 'pan'; }
    const g = this.mode === 'form' || this.mode === 'place' ? this.V.groundAt(p.x, p.y) : null; if (g) this.B.copy(g);
    switch (this.mode) {
      case 'pan': this.grabPan(dx, dy); break; case 'rot': C.rotate(dx * .0062, dy * .004); break;
      case 'box': { const s = this.box.style; s.display = 'block'; s.left = Math.min(p.x, p.sx) + 'px'; s.top = Math.min(p.y, p.sy) + 'px'; s.width = Math.abs(p.x - p.sx) + 'px'; s.height = Math.abs(p.y - p.sy) + 'px'; break; }
      case 'form': if (g && this.hasA) this.formation(this.A, this.B); break;
      case 'place': if (g && this.grab) this.preview = this.shift(this.B.x + this.grab.dx, this.B.z + this.grab.dz, null); break;
    }
  }
  private grabPan(dx: number, dy: number) { const C = this.V.cam, k = 2 * C.d * Math.tan(this.V.camera.fov * Math.PI / 360) / this.V.h; C.pan(-dx * k, dy * k / clamp(Math.sin(C.pitch), .34, 1)); }

  private up(e: PointerEvent) {
    const p = this.ptr.get(e.pointerId); if (!p) return; this.ptr.delete(e.pointerId); clearTimeout(this.lp); if (!this.ok) { this.reset(); return; } const m = this.mode;
    if (m === 'pinch') { if (this.ptr.size < 2) { this.mode = this.ptr.size ? 'pan' : 'none'; if (!this.ptr.size) this.reset(); } return; }
    if (m === 'box') { if (Math.hypot(p.x - p.sx, p.y - p.sy) > DRAG) this.V.setSelected([...new Set([...(e.shiftKey ? this.V.selected : []), ...this.V.unitsInRect(Math.min(p.x, p.sx), Math.min(p.y, p.sy), Math.max(p.x, p.sx), Math.max(p.y, p.sy))])]); }
    else if (m === 'form' || m === 'place') { this.commit(this.preview, e.shiftKey, false); }
    else if (m === 'none') { if (p.type === 'touch') this.tap(p); else if (p.btn === 0) this.click(p, e.shiftKey || e.ctrlKey || e.metaKey); else if (p.btn === 2) this.rclick(p, e.shiftKey); }
    this.reset();
  }
  private click(p: Ptr, add: boolean) {
    const u = this.V.pickUnit(p.x, p.y, 20), now = performance.now(), dbl = now - this.lastClick.t < 330 && this.lastClick.u === u; this.lastClick = { t: now, u, x: p.x, y: p.y }; const U = this.V.sim.units;
    if (u < 0 || (this.side !== null && U[u].side !== this.side)) { if (!add) this.V.setSelected([]); return; } if (dbl) { this.V.setSelected(U.filter(q => q.side === U[u].side && q.def.id === U[u].def.id && q.alive > 0).map(q => q.index)); return; }
    const s = this.V.selected; this.V.setSelected(add ? s.includes(u) ? s.filter(q => q !== u) : [...s, u] : [u]);
  }
  private tap(p: Ptr) {
    const u = this.V.pickUnit(p.x, p.y, 30), U = this.V.sim.units, now = performance.now(), near = Math.hypot(p.x - this.lastClick.x, p.y - this.lastClick.y) < 34, dbl = now - this.lastClick.t < 360 && near; this.lastClick = { t: now, u, x: p.x, y: p.y };
    if (u >= 0 && (this.side === null || U[u].side === this.side)) { if (dbl) this.V.setSelected(U.filter(q => q.side === U[u].side && q.def.id === U[u].def.id && q.alive > 0).map(q => q.index)); else this.V.setSelected([u]); return; } if (!this.mine().length) return; this.order(p.x, p.y, false, dbl);
  }
  private rclick(p: Ptr, queue: boolean) { const now = performance.now(), dbl = now - this.lastRmb.t < 340 && Math.hypot(p.x - this.lastRmb.x, p.y - this.lastRmb.y) < 20; this.lastRmb = { t: now, x: p.x, y: p.y }; this.order(p.x, p.y, queue, dbl); }
  private order(x: number, y: number, queue: boolean, run: boolean) {
    const m = this.mine(), s = this.side, S = this.V.sim; if (!m.length || s === null) return; const u = this.V.pickUnit(x, y, 22);
    if (!this.deploy && u >= 0 && S.units[u].side !== s) { S.order({ t: 'attack', units: m, target: u, run }, s); this.V.ping(S.units[u].x, S.units[u].z, true); return; }
    const w = this.deploy ? -1 : this.V.pickWall(x, y); if (w >= 0 && s === 0) { S.order({ t: 'attackWall', units: m, wall: w }, s); const k = S.field.walls[w]; this.V.ping((k.ax + k.bx) / 2, (k.az + k.bz) / 2, true); return; }
    const g = this.V.groundAt(x, y); if (!g) return; let cx = 0, cz = 0; for (const i of m) { cx += S.units[i].x; cz += S.units[i].z; } cx /= m.length; cz /= m.length; const face = this.deploy || Math.hypot(g.x - cx, g.z - cz) < 12 ? null : Math.atan2(g.x - cx, g.z - cz); this.commit(this.shift(g.x, g.z, face), queue, run); this.V.ping(g.x, g.z, false);
  }
  /** keep the group's relative arrangement, rotated to the new facing */
  private shift(x: number, z: number, face: number | null): Slot[] {
    const U = this.V.sim.units, m = this.mine(); let cx = 0, cz = 0, s = 0, c = 0; for (const i of m) { cx += U[i].x; cz += U[i].z; s += Math.sin(U[i].facing); c += Math.cos(U[i].facing); } cx /= m.length || 1; cz /= m.length || 1; const af = Math.atan2(s, c), r = face === null ? 0 : angDiff(af, face), co = Math.cos(r), si = Math.sin(r);
    return m.map(i => { const u = U[i], dx = u.x - cx, dz = u.z - cz; return this.clampSlot({ u: i, x: x + dx * co + dz * si, z: z - dx * si + dz * co, f: u.facing + r, w: u.width || defaultWidth(u) }); });
  }
  private clampSlot(s: Slot): Slot { const F = this.V.sim.field, side = this.side; if (this.deploy && side !== null) { const r = F.deploy[side], p = 3; s.x = clamp(s.x, r.x0 + p, r.x1 - p); s.z = clamp(s.z, r.z0 + p, r.z1 - p); } else { const L = F.size / 2 - 8; s.x = clamp(s.x, -L, L); s.z = clamp(s.z, -L, L); } return s; }
  private formation(a: THREE.Vector3, b: THREE.Vector3) {
    const U = this.V.sim.units, m = this.mine(); let dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz); if (L < 2) { this.line = null; this.preview = this.shift(a.x, a.z, null); return; } dx /= L; dz /= L; const f = Math.atan2(dz, -dx), gap = 3, ord = [...m].sort((p, q) => (U[p].x * dx + U[p].z * dz) - (U[q].x * dx + U[q].z * dz)), dw = ord.map(i => defaultWidth(U[i])), tot = dw.reduce((s, w) => s + w, 0), room = L - gap * (ord.length - 1);
    this.line = { ax: a.x, az: a.z, bx: b.x, bz: b.z }; let at = 0; this.preview = ord.map((i, k) => { const u = U[i], sp = spacing(u).s, w = clamp(room * dw[k] / tot, sp * Math.min(u.alive, 4), sp * Math.max(1, Math.ceil(u.alive / 1.6))), c = at + w / 2; at += w + gap; return this.clampSlot({ u: i, x: a.x + dx * c, z: a.z + dz * c, f, w }); });
  }
  private commit(slots: Slot[], queue: boolean, run: boolean) { const s = this.side, S = this.V.sim; if (s === null) return; for (const q of slots) S.order(this.deploy ? { t: 'place', unit: q.u, x: q.x, z: q.z, facing: q.f, width: q.w } : { t: 'move', units: [q.u], x: q.x, z: q.z, facing: q.f, width: q.w, run, queue }, s); }

  private key(e: KeyboardEvent) {
    if (!this.enabled || e.defaultPrevented || (e.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) return; const V = this.V; if (V.mode !== 'command') return; const c = e.code, S = V.sim, s = this.side, m = this.mine();
    if (c !== 'ShiftLeft' && c !== 'ControlLeft' && c !== 'MetaLeft' && c !== 'AltLeft' && V.skipIntro()) { e.preventDefault(); return; }
    if (/^Digit[1-9]$/.test(c)) { const n = +c[5]; if (e.ctrlKey || e.altKey) { this.groups[n] = [...V.selected]; e.preventDefault(); } else if (this.groups[n]?.length && !e.metaKey) { const g = this.groups[n].filter(i => S.units[i].alive > 0), same = g.length === V.selected.length && g.every(i => V.selected.includes(i)); V.setSelected(e.shiftKey ? [...new Set([...V.selected, ...g])] : g); if (same && g.length) V.focusUnit(g[0]); e.preventDefault(); } return; }
    if ((e.ctrlKey || e.metaKey) && c === 'KeyA') { e.preventDefault(); if (s !== null) V.setSelected(S.units.filter(u => u.side === s && u.alive > 0).map(u => u.index)); return; } if (e.metaKey || e.ctrlKey) return; this.keys.add(c);
    if (e.repeat) { if (c === 'Space') e.preventDefault(); return; }
    switch (c) {
      case 'Space': e.preventDefault(); if (!V.online && S.phase === 'fight') V.paused = !V.paused; break; case 'KeyF': if (m.length && S.phase === 'fight') { e.preventDefault(); V.enterHero(m[0]); } break; case 'Escape': if (V.selected.length) { e.preventDefault(); V.setSelected([]); } break;
      case 'KeyH': case 'Backspace': if (s !== null && m.length) S.order({ t: 'halt', units: m }, s); break; case 'KeyR': if (s !== null && m.length) S.order({ t: 'toggle', units: m, what: 'running' }, s); break;
      case 'Tab': { e.preventDefault(); const l = S.units.filter(u => (s === null || u.side === s) && u.alive > 0); if (l.length) { const k = l.findIndex(u => u.index === V.selected[0]), n = l[(k + (e.shiftKey ? l.length - 1 : 1)) % l.length]; V.setSelected([n.index]); V.focusUnit(n.index); } break; }
      case 'Home': if (V.selected.length) V.focusUnit(V.selected[0]); break;
    }
  }
  update(dt: number) {
    if (!this.ok) { this.keys.clear(); return; } const C = this.V.cam, K = this.keys, sp = (14 + C.d * .95) * dt * (K.has('ShiftLeft') ? 1.9 : 1); let r = 0, f = 0; if (K.has('KeyW') || K.has('ArrowUp')) f++; if (K.has('KeyS') || K.has('ArrowDown')) f--; if (K.has('KeyD') || K.has('ArrowRight')) r++; if (K.has('KeyA') || K.has('ArrowLeft')) r--;
    if (settings.edgeScroll && this.mouse.in && document.hasFocus() && !this.ptr.size) { const e = 14; if (this.mouse.x < e) r--; if (this.mouse.x > this.V.w - e) r++; if (this.mouse.y < e) f++; if (this.mouse.y > this.V.h - e) f--; } if (r || f) { const l = Math.hypot(r, f); C.pan(r / l * sp, f / l * sp); }
    if (K.has('KeyQ')) C.rotate(dt * 1.7); if (K.has('KeyE')) C.rotate(-dt * 1.7); if (K.has('PageUp') || K.has('Equal')) C.zoom(Math.exp(-dt * 1.6)); if (K.has('PageDown') || K.has('Minus')) C.zoom(Math.exp(dt * 1.6));
    this.hoverT -= dt; if (this.hoverT <= 0 && this.lastPointer !== 'touch') { this.hoverT = .07; const over = this.mouse.in && document.elementFromPoint(this.mouse.x, this.mouse.y) === this.el; this.hover = over && this.mode !== 'rot' && this.mode !== 'pan' ? this.V.pickUnit(this.mouse.x, this.mouse.y, 18) : -1; const m = this.mine().length > 0, U = this.V.sim.units; this.hoverWall = over && m && this.hover < 0 && this.side === 0 && !this.deploy ? this.V.pickWall(this.mouse.x, this.mouse.y) : -1; this.el.style.cursor = this.mode === 'rot' || this.mode === 'pan' ? 'grabbing' : this.hover >= 0 ? (U[this.hover].side === this.side || !m ? 'pointer' : 'crosshair') : this.hoverWall >= 0 ? 'crosshair' : 'default'; } else if (this.lastPointer === 'touch') this.hover = -1;
  }
  dispose() { for (const f of this.off) f(); this.box.remove(); clearTimeout(this.lp); this.el.style.cursor = ''; }
}
export type { BUnit };
