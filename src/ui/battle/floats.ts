import type { BattleSimApi, BattleViewApi } from '@/core/types';
import { h, ico, reduced } from '../common';

interface Bark { el: HTMLElement; unit: number; t: number; life: number; w: number; h: number; mine: boolean; x: number; y: number }
/** Speech signs over units: four at most, never overlapping, never over the HUD bars. */
export class Barks {
  el = h('div.bh-barks', { 'aria-hidden': 'true' }); private l: Bark[] = [];
  constructor(private sim: BattleSimApi, private view: BattleViewApi) {}
  add(unit: number, text: string) {
    const u = this.sim.units[unit]; if (!u) return; const mine = u.side === (this.sim.localSide ?? 0), old = this.l.find(b => b.unit === unit); if (old) this.drop(old); else if (this.l.length >= 4) { const v = this.l.filter(b => b.t > 1.1 && (mine || !b.mine)).sort((a, b) => b.t - a.t)[0]; if (!v) return; this.drop(v); }
    const el = h('div.bh-bark', { class: mine ? 'mine' : 'foe' }, h('span', null, text)); this.el.append(el); this.l.push({ el, unit, t: 0, life: Math.min(5.2, 2.2 + text.length * .045), w: el.offsetWidth, h: el.offsetHeight, mine, x: 0, y: 0 });
  }
  private drop(b: Bark) { b.el.remove(); this.l.splice(this.l.indexOf(b), 1); }
  update(dt: number, top: number, bottom: number, ann: DOMRect | null) {
    if (!this.l.length) return; const W = innerWidth, vis: Bark[] = [];
    for (const b of [...this.l]) {
      b.t += dt; const u = this.sim.units[b.unit]; if (b.t > b.life || !u || u.alive <= 0) { this.drop(b); continue; }
      const p = this.view.project(u.x, this.sim.field.heightAt(u.x, u.z) + 3.2, u.z), off = !p || p.x < -60 || p.x > W + 60 || p.y < -80 || p.y > innerHeight + 60 || p.d > 420; b.el.classList.toggle('off', off); if (off) continue;
      b.x = Math.max(8, Math.min(W - b.w - 8, p!.x - b.w / 2)); b.y = Math.max(top, Math.min(bottom - b.h, p!.y - b.h - 62)); b.el.style.setProperty('--px', Math.max(14, Math.min(b.w - 14, p!.x - b.x)).toFixed(0) + 'px'); vis.push(b);
    }
    vis.sort((a, b) => b.y - a.y); for (let i = 0; i < vis.length; i++) for (let k = 0; k < i; k++) { const a = vis[k], b = vis[i]; if (b.x < a.x + a.w + 6 && a.x < b.x + b.w + 6 && b.y + b.h + 8 > a.y && a.y + a.h + 8 > b.y) b.y = a.y - b.h - 10; }
    if (ann) for (const b of vis) if (b.x < ann.right + 6 && b.x + b.w > ann.left - 6 && b.y < ann.bottom + 6 && b.y + b.h > ann.top - 6) b.el.classList.add('off');
    for (const b of vis) { if (b.y < top - 2) b.el.classList.add('off'); b.el.style.transform = `translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px)`; }
  }
  clear() { for (const b of [...this.l]) this.drop(b); }
}

type Tone = 'good' | 'bad' | 'info';
/** One sign at a time across the top third. */
export class Announcer {
  el = h('div.bh-ann', { role: 'status', 'aria-live': 'polite' }); private q: [string, Tone][] = []; private t = 0; private cur: HTMLElement | null = null; rect: DOMRect | null = null;
  say(text: string, tone: Tone) { if (this.q.some(x => x[0] === text)) return; this.q.push([text, tone]); if (this.q.length > 3) this.q.splice(0, this.q.length - 3); if (this.cur && this.t > 1.2) this.t = 1.2; }
  update(dt: number) {
    this.t -= dt; if (this.cur && this.t <= .25) this.cur.classList.add('out'); if (this.t > 0) return; this.cur?.remove(); this.cur = null; this.rect = null; const n = this.q.shift(); if (!n) return;
    this.cur = h('div.bh-annc', { class: n[1] === 'good' ? 'guide' : n[1] === 'bad' ? 'warn' : 'sign sign-sm' }, ico(n[1] === 'good' ? 'flag' : n[1] === 'bad' ? 'war' : 'megaphone'), h('span', null, n[0])); this.el.append(this.cur); this.rect = this.el.getBoundingClientRect(); this.t = 2.2 + n[0].length * .035;
  }
}

/** Hero kill milestones, posted as road signs. [kills, text, sign kind] */
const SIGNS: [number, string, string][] = [
  [1, 'First Offense', 'reg'], [3, 'Double Parked', 'reg'], [6, 'Tow Zone', 'red'], [10, 'Merge or Else', 'warn'], [15, 'Wrong Way', 'red'], [20, 'No Survivors Next 12 Miles', 'guide'], [26, 'Bridge Out', 'warn'], [32, 'Falling Rock: You', 'warn'], [40, 'Runaway Truck Ramp', 'guide'], [50, 'Road Work Has Ended', 'work'], [65, 'Last Exit Before Toll', 'guide'], [80, 'No Outlet', 'warn'], [100, 'Scenic Overlook of Your Own Making', 'park'], [130, 'Speed Limit: None', 'reg'], [160, 'Entering Uninhabited Area', 'park'], [200, 'Population: You', 'guide'],
];
const STREAK: Record<number, [string, string]> = { 3: ['Carpool Lane: 3+', 'reg'], 5: ['Five-Car Pileup', 'work'], 8: ['Detour Through Everyone', 'work'], 12: ['Oversize Load', 'warn'] };
export class Callouts {
  el = h('div.bh-call', { 'aria-hidden': 'true' }); private lastN = 0; private streak = 0; private st = 0; private hide = 0; private hold = 0;
  reset(n = 0) { this.lastN = n; this.streak = 0; this.el.replaceChildren(); }
  kill(n: number) {
    const d = Math.max(1, n - this.lastN); this.streak = this.st > 0 ? this.streak + d : d; this.st = 2.4; const from = this.lastN; this.lastN = n; const m = [...SIGNS].reverse().find(s => s[0] > from && s[0] <= n), k = m ? [m[1], m[2]] : Object.entries(STREAK).reverse().filter(([c]) => this.streak >= +c && this.streak - d < +c).map(x => x[1])[0]; if (k && (m || this.hold <= 0)) this.show(k[0], k[1]);
  }
  show(text: string, kind: string) { this.el.replaceChildren(h('div.rs', { class: `rs-${kind}${reduced() ? ' still' : ''}` }, h('b', null, text))); this.hide = 2; this.hold = .9; }
  update(dt: number) { this.st -= dt; this.hold -= dt; if (this.hide > 0 && (this.hide -= dt) <= 0) this.el.replaceChildren(); }
}
