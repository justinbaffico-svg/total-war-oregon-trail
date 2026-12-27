import type { BattleSimApi, BattleViewApi, Biome } from '@/core/types';
import { FACTION } from '@/data/factions';
import { h } from '../common';

const GROUND: Record<Biome, [string, string]> = {
  rainforest: ['#6f8a52', '#3f5a3a'], forest: ['#8a9a5a', '#4d6238'], plains: ['#c2ad68', '#8f8246'], desert: ['#dcb87c', '#a87e4a'], redrock: ['#cf8a5a', '#8f4f33'], alpine: ['#c9cfc4', '#76856f'], playa: ['#e6d3ac', '#b99f74'], coast: ['#c9ba84', '#7f8a5a'], sagebrush: ['#c0b07c', '#857c52'], farmland: ['#bcae5e', '#7d8542'],
};
const rgb = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));

/** Trail-map minimap. "Up" is always away from the local army. Terrain is baked once; markers redraw on demand. */
export class Minimap {
  el: HTMLElement; private cv: HTMLCanvasElement; private g: CanvasRenderingContext2D; private bake: HTMLCanvasElement; private s: number; private px = 220; private wallsKey = ''; private down = false;
  constructor(private sim: BattleSimApi, private view: BattleViewApi) {
    this.s = sim.localSide === 1 ? 1 : -1; this.cv = h('canvas', { width: this.px * 2, height: this.px * 2, 'aria-label': 'Battlefield map. Click to move the camera.', role: 'img' }) as HTMLCanvasElement; this.g = this.cv.getContext('2d')!;
    this.el = h('div.bh-map', null, this.cv); this.bake = document.createElement('canvas'); this.paint();
    const go = (e: PointerEvent) => { const r = this.cv.getBoundingClientRect(), F = sim.field.size, x = ((e.clientX - r.left) / r.width - .5) * F * this.s, z = ((e.clientY - r.top) / r.height - .5) * F * this.s; view.panTo(Math.max(-F / 2, Math.min(F / 2, x)), Math.max(-F / 2, Math.min(F / 2, z))); };
    this.cv.addEventListener('pointerdown', e => { e.preventDefault(); this.down = true; this.cv.setPointerCapture(e.pointerId); go(e); }); this.cv.addEventListener('pointermove', e => { if (this.down) go(e); }); for (const t of ['pointerup', 'pointercancel']) this.cv.addEventListener(t, () => { this.down = false; });
  }
  private X(x: number) { return (.5 + this.s * x / this.sim.field.size) * this.px; }
  private Y(z: number) { return (.5 + this.s * z / this.sim.field.size) * this.px; }
  private paint() {
    const F = this.sim.field, N = this.px, c = this.bake; c.width = c.height = N; const g = c.getContext('2d')!, im = g.createImageData(N, N), snow = this.sim.setup.weather === 'snow', [a, b] = GROUND[this.sim.setup.biome].map(rgb); let lo = 1e9, hi = -1e9; for (let i = 0; i < F.heights.length; i += 7) { lo = Math.min(lo, F.heights[i]); hi = Math.max(hi, F.heights[i]); } const span = Math.max(4, hi - lo), e = F.size / N;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i / N - .5) * F.size * this.s, z = (j / N - .5) * F.size * this.s, y = F.heightAt(x, z), sl = (F.heightAt(x - this.s * e, z) - F.heightAt(x + this.s * e, z) + F.heightAt(x, z - this.s * e) - F.heightAt(x, z + this.s * e)) / e, k = 1 - (y - lo) / span, shade = 1 + Math.max(-.34, Math.min(.3, -sl * .55)), band = Math.floor((y - lo) / span * 9) % 2 ? .985 : 1.015, o = (j * N + i) * 4;
      let r = (a[0] + (b[0] - a[0]) * k), gg = (a[1] + (b[1] - a[1]) * k), bb = (a[2] + (b[2] - a[2]) * k); if (snow) { r += (236 - r) * .62; gg += (239 - gg) * .62; bb += (240 - bb) * .62; } const slow = F.costAt(x, z); if (slow >= 1) { r *= .87; gg *= .92; bb *= .84; }
      if (F.waterY !== null && y < F.waterY) { r = 72; gg = 138; bb = 160; } im.data[o] = r * shade * band; im.data[o + 1] = gg * shade * band; im.data[o + 2] = bb * shade * band; im.data[o + 3] = 255;
    }
    g.putImageData(im, 0, 0); g.lineCap = g.lineJoin = 'round';
    for (const road of F.roads) { g.beginPath(); road.forEach((p, i) => i ? g.lineTo(this.X(p.x), this.Y(p.z)) : g.moveTo(this.X(p.x), this.Y(p.z))); g.strokeStyle = 'rgba(74,44,26,.55)'; g.lineWidth = 3.4; g.stroke(); g.strokeStyle = '#efe0b8'; g.lineWidth = 1.8; g.stroke(); }
    for (const t of F.trees) { if (t.kind === 'rock' || t.kind === 'sage') continue; g.fillStyle = 'rgba(52,78,44,.6)'; g.beginPath(); g.arc(this.X(t.x), this.Y(t.z), 1.1, 0, 7); g.fill(); }
    for (const s of F.structures) { const w = Math.max(2, s.w / F.size * this.px), d = Math.max(2, s.d / F.size * this.px); g.save(); g.translate(this.X(s.x), this.Y(s.z)); g.rotate(-s.r); g.fillStyle = s.kind === 'landmark' ? '#a3321e' : '#6b4226'; g.fillRect(-w / 2, -d / 2, w, d); g.restore(); }
  }
  draw() {
    const g = this.g, N = this.px, F = this.sim.field; g.setTransform(2, 0, 0, 2, 0, 0); g.drawImage(this.bake, 0, 0); g.lineCap = 'butt';
    if (this.sim.phase === 'deploy') F.deploy.forEach((r, i) => { const x0 = this.X(r.x0), x1 = this.X(r.x1), y0 = this.Y(r.z0), y1 = this.Y(r.z1); g.fillStyle = i === this.sim.localSide ? 'rgba(17,121,90,.3)' : 'rgba(179,38,30,.2)'; g.strokeStyle = i === this.sim.localSide ? '#0b5d43' : '#a3321e'; g.lineWidth = 1.5; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.strokeRect(x0, y0, x1 - x0, y1 - y0); });
    for (const w of F.walls) { g.strokeStyle = w.broken ? 'rgba(60,30,14,.3)' : w.gate ? '#e8740c' : '#3b2415'; g.lineWidth = w.broken ? 1.5 : w.gate ? 4 : 3; g.beginPath(); g.moveTo(this.X(w.ax), this.Y(w.az)); g.lineTo(this.X(w.bx), this.Y(w.bz)); g.stroke(); }
    if (F.capture) { g.strokeStyle = '#fff3d2'; g.lineWidth = 2; g.beginPath(); g.arc(this.X(F.capture.x), this.Y(F.capture.z), Math.max(5, F.capture.r / F.size * N), 0, 7); g.stroke(); }
    const sel = this.view.selected;
    for (const u of this.sim.units) {
      if (u.alive <= 0 || u.state === 'shattered' || u.state === 'dead') continue; const x = this.X(u.x), y = this.Y(u.z), f = FACTION[u.def.faction], w = Math.max(6, Math.min(16, u.width / F.size * N)), d = 5; if (x < -4 || y < -4 || x > N + 4 || y > N + 4) continue;
      g.save(); g.translate(x, y); g.rotate(this.s < 0 ? -u.facing : Math.PI - u.facing); // box with a nose toward facing
      g.beginPath(); g.moveTo(-w / 2, d / 2); g.lineTo(-w / 2, -d / 2); g.lineTo(-2, -d / 2); g.lineTo(0, -d / 2 - 2.8); g.lineTo(2, -d / 2); g.lineTo(w / 2, -d / 2); g.lineTo(w / 2, d / 2); g.closePath();
      g.fillStyle = u.state === 'routing' ? '#f7efdb' : f.color; g.strokeStyle = sel.includes(u.index) ? '#fff' : u.side === (this.sim.localSide ?? 0) ? '#0b3d2c' : '#6d130d'; g.lineWidth = sel.includes(u.index) ? 2.6 : 1.7; g.stroke(); g.fill(); g.restore();
    }
    const c = this.view.camFocus(), a = Math.atan2(this.s * Math.sin(c.yaw), -this.s * Math.cos(c.yaw)), x = this.X(c.x), y = this.Y(c.z); g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = 'rgba(33,22,14,.8)'; g.fillStyle = 'rgba(255,246,222,.28)'; g.lineWidth = 1.3; const hero = this.view.mode === 'hero', l = hero ? 26 : 30, b = hero ? 0 : 15; g.beginPath(); g.moveTo(-3, b); g.lineTo(-l * .62, b - l); g.lineTo(l * .62, b - l); g.lineTo(3, b); g.closePath(); g.fill(); g.stroke(); g.restore();
  }
}
