/** Shared shell for the pixel minigames: full-screen framed canvas, input, intro card, HUD, skip, end card. */
import type { AudioApi, Sfx } from '@/core/types';
import { h, clear } from '@/core/dom';
import { settings } from '@/core/settings';
import { Px } from './px';

/* ───────────── modal key handling: only the top layer hears the keyboard ───────────── */
type KeyFn = (e: KeyboardEvent, down: boolean) => void;
const stack: KeyFn[] = [];
const onKey = (e: KeyboardEvent) => {
  const top = stack[stack.length - 1]; if (!top || e.metaKey || e.ctrlKey || e.altKey) return;
  const typing = e.target instanceof HTMLInputElement; top(e, e.type === 'keydown'); if (e.type === 'keydown') { e.stopImmediatePropagation(); if (!typing && [' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault(); }
};
export function pushKeys(f: KeyFn): () => void {
  if (!stack.length) { addEventListener('keydown', onKey, true); addEventListener('keyup', onKey, true); }
  stack.push(f); return () => { const i = stack.indexOf(f); if (i >= 0) stack.splice(i, 1); if (!stack.length) { removeEventListener('keydown', onKey, true); removeEventListener('keyup', onKey, true); } };
}
export const calm = () => settings.reducedMotion;
export const coarse = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

export interface Pointer { x: number; y: number; down: boolean; seen: number; touch: boolean }
export interface Stick { on: boolean; ox: number; oy: number; x: number; y: number }
export interface Shell {
  px: Px; keys: Set<string>; pointer: Pointer; stick: Stick; time: number;
  sfx(s: Sfx, o?: { vol?: number; pan?: number; rate?: number }): void;
  shake(n: number): void; /** brief freeze frame */ stop(seconds: number): void; pop(x: number, y: number, text: string, c?: string): void; puff(x: number, y: number, n: number, colors: string, speed?: number, up?: number): void;
  drawFx(): void; banner(text: string): void;
}
export interface Game {
  over: boolean; update(dt: number): void; draw(): void; hud(): [string, string, string];
  tap?(x: number, y: number): void; resize?(): void; end(): { title: string; lines: string[] };
}
interface Bit { x: number; y: number; vx: number; vy: number; t: number; life: number; c: string }
interface Pop { x: number; y: number; t: number; text: string; c: string }

export function runArcade(root: HTMLElement, audio: AudioApi, o: { name: string; title: string; blurb: string[]; keys: string[]; touch: string[]; again: boolean; make(s: Shell): Game }): Promise<{ game: Game; skipped: boolean }> {
  return new Promise(resolve => {
    const canvas = h('canvas.oa-canvas', { 'aria-label': o.name }) as HTMLCanvasElement, left = h('span'), mid = h('span.oa-mid'), right = h('span'), card = h('div.oa-card'), ban = h('div.oa-banner', { 'aria-live': 'polite' });
    const skip = h('button.oa-skip', { type: 'button', onclick: () => finish(true) }, 'Skip'), el = h('div.oa', { role: 'dialog', 'aria-modal': 'true', 'aria-label': o.name },
      h('div.oa-frame', null, h('div.oa-hud', null, left, mid, right, skip), h('div.oa-screen', null, canvas, h('div.oa-scan'), ban, card)));
    root.append(el);
    const px = new Px(canvas, 320, 200), keys = new Set<string>(), pointer: Pointer = { x: 160, y: 100, down: false, seen: -99, touch: coarse() }, stick: Stick = { on: false, ox: 0, oy: 0, x: 0, y: 0 };
    let bits: Bit[] = [], pops: Pop[] = [], shake = 0, freeze = 0, phase: 'intro' | 'play' | 'end' = 'intro', raf = 0, last = performance.now(), done = false, endAt = 0, banT = 0, stickId = -1;
    const shell: Shell = {
      px, keys, pointer, stick, time: 0, sfx: (s, p) => audio.sfx(s, p), shake: n => { if (!calm()) shake = Math.max(shake, n); }, stop: s => { if (!calm()) freeze = Math.max(freeze, s); },
      pop: (x, y, text, c = 'w') => { const hw = text.length * 3.6 + 4, cx = Math.max(hw, Math.min(px.w - hw, x)); let cy = Math.max(24, y); for (let i = 0; i < 6 && pops.some(p => p.t < .9 && Math.abs(p.x - cx) < 60 && Math.abs(p.y - cy) < 12); i++) cy -= 12; pops.push({ x: cx, y: cy < 20 ? y + 14 : cy, t: 0, text, c }); if (pops.length > 14) pops.shift(); },
      puff: (x, y, n, colors, speed = 40, up = 20) => { for (let i = 0; i < n && bits.length < 260; i++) { const a = Math.random() * 6.283, v = speed * (.3 + Math.random()); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .6 - up * Math.random(), t: 0, life: .3 + Math.random() * .5, c: colors[(Math.random() * colors.length) | 0] }); } },
      drawFx: () => { for (const b of bits) px.r(b.x, b.y, b.t < b.life * .5 ? 2 : 1, b.t < b.life * .5 ? 2 : 1, b.c); for (const p of pops) { const y = p.y - Math.min(1, p.t * 2.5) * 12; for (const [a, b] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) px.text(p.text, p.x + a, y + b, 'k', 16); px.text(p.text, p.x, y, p.c, 16); } },
      banner: t => { ban.textContent = t; ban.classList.add('on'); banT = 1.7; },
    };
    let fw = 0, fh = 0; const fit = () => { const r = canvas.parentElement!.getBoundingClientRect(), a = r.width / Math.max(1, r.height); if (Math.abs(r.width - fw) + Math.abs(r.height - fh) < 24) return false; fw = r.width; fh = r.height; a >= 1 ? px.size(Math.round(Math.min(420, Math.max(230, 208 * a))), 208) : px.size(196, Math.round(Math.min(400, 196 / a))); return true; };
    fit(); let game = o.make(shell);
    (el as unknown as { __game: Game }).__game = game;
    const pos = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * px.w, (e.clientY - r.top) / r.height * px.h]; };
    canvas.addEventListener('pointerdown', e => {
      e.preventDefault(); if (phase !== 'play') return; const [x, y] = pos(e); pointer.touch = e.pointerType === 'touch';
      if (pointer.touch && game.tap && x < px.w * .42 && y > px.h * .45 && stickId < 0) { stickId = e.pointerId; Object.assign(stick, { on: true, ox: x, oy: y, x: 0, y: 0 }); try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } return; }
      pointer.x = x; pointer.y = y; pointer.down = true; pointer.seen = shell.time; game.tap?.(x, y);
    });
    canvas.addEventListener('pointermove', e => { const [x, y] = pos(e); if (e.pointerId === stickId) { const dx = (x - stick.ox) / 16, dy = (y - stick.oy) / 16, m = Math.max(1, Math.hypot(dx, dy)); stick.x = dx / m; stick.y = dy / m; return; } pointer.x = x; pointer.y = y; pointer.seen = shell.time; });
    const lift = (e: PointerEvent) => { if (e.pointerId === stickId) { stickId = -1; Object.assign(stick, { on: false, x: 0, y: 0 }); } else pointer.down = false; };
    canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('contextmenu', e => e.preventDefault());
    const offKeys = pushKeys((e, down) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (!down) { keys.delete(k); return; }
      if (k === 'Escape') { finish(true); return; }
      if (e.repeat) return; if (document.activeElement === skip && (k === 'Enter')) return;
      if (phase === 'intro' && (k === ' ' || k === 'Enter')) { start(); return; }
      if (phase === 'end' && performance.now() - endAt > 700) { if (k === ' ' || k === 'Enter') finish(false); else if (k === 'r' && o.again) again(); return; }
      keys.add(k);
    });
    const ro = new ResizeObserver(() => { if (fit()) game.resize?.(); }); ro.observe(canvas.parentElement!);
    const blur = () => { keys.clear(); pointer.down = false; }; addEventListener('blur', blur);
    const btn = (t: string, f: () => void, main = false) => h('button.oa-btn' + (main ? '.main' : ''), { type: 'button', onclick: f }, t);
    function intro() { clear(card).append(h('h2', null, o.title), ...o.blurb.map(b => h('p', null, b)), h('ul', null, ...(coarse() ? o.touch : o.keys).map(k => h('li', null, k))), btn(coarse() ? 'Tap to start' : 'Press space to start', start, true)); card.classList.add('on'); }
    function start() { if (phase !== 'intro') return; phase = 'play'; card.classList.remove('on'); audio.sfx('horn', { vol: .5 }); last = performance.now(); canvas.focus?.(); }
    function again() { game = o.make(shell); (el as unknown as { __game: Game }).__game = game; bits = []; pops = []; shell.time = 0; phase = 'intro'; skip.style.visibility = ''; start(); }
    function ending() {
      phase = 'end'; endAt = performance.now(); keys.clear(); skip.style.visibility = 'hidden'; const e = game.end(); audio.sfx('bell', { vol: .6 });
      clear(card).append(h('h2', null, e.title), ...e.lines.map(l => h('p', null, l)), h('div.oa-row', null, btn(coarse() ? 'Continue' : 'Press space to continue', () => finish(false), true), o.again ? btn('Play again (R)', again) : null)); card.classList.add('on');
    }
    function finish(skipped: boolean) { if (done) return; done = true; cancelAnimationFrame(raf); offKeys(); ro.disconnect(); removeEventListener('blur', blur); el.remove(); resolve({ game, skipped }); }
    function frame(now: number) {
      if (done) return; raf = requestAnimationFrame(frame); let dt = Math.min(.05, (now - last) / 1000); last = now;
      if (phase === 'play') {
        if (freeze > 0) { freeze -= dt; dt = 0; }
        shell.time += dt; if (dt) game.update(dt);
        for (const b of bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 90 * dt; } bits = bits.filter(b => b.t < b.life); for (const p of pops) p.t += dt; pops = pops.filter(p => p.t < 1.3);
        if (banT > 0 && (banT -= dt) <= 0) ban.classList.remove('on');
      }
      px.c.setTransform(1, 0, 0, 1, 0, 0); if (shake > .2) { px.c.translate(Math.round((Math.random() - .5) * shake), Math.round((Math.random() - .5) * shake)); shake *= Math.pow(.004, dt || .016); } game.draw(); px.c.setTransform(1, 0, 0, 1, 0, 0);
      if (stick.on) { px.c.globalAlpha = .5; px.disc(stick.ox, stick.oy, 16, 'k'); px.disc(stick.ox + stick.x * 13, stick.oy + stick.y * 13, 7, 'w'); px.c.globalAlpha = 1; }
      const t = game.hud(); if (left.textContent !== t[0]) left.textContent = t[0]; if (mid.textContent !== t[1]) mid.textContent = t[1]; if (right.textContent !== t[2]) right.textContent = t[2];
      if (phase === 'play' && game.over) ending();
    }
    intro(); raf = requestAnimationFrame(frame);
  });
}
