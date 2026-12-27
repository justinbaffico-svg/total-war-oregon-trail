/** Thin strip over an online battle: who, how far away, and what to shout at them. */
import type { AudioApi } from '@/core/types';
import { h, ico } from '@/ui/common';

export interface Overlay { el: HTMLElement; ping(ms: number): void; deploy(left: number, ready: [boolean, boolean], me: 0 | 1 | null, live: boolean): void; trouble(text: string | null, until?: number): void; tick(): void; destroy(): void }
export function onlineOverlay(root: HTMLElement, o: { foe: string; lines: string[] | null; audio: AudioApi; onEmote(i: number): void; spectating: boolean }): Overlay {
  const ms = h('b.num', null, '...'), dot = h('i.ob-dot'), open = (b: boolean) => { menu.hidden = !b; talk?.setAttribute('aria-expanded', String(b)); }; let quiet = 0;
  const menu = h('div.ob-menu.sign.sign-sm', { role: 'menu', hidden: true }, (o.lines ?? []).map((l, i) => h('button', { type: 'button', role: 'menuitem', onclick: () => { open(false); const t = performance.now(); if (t < quiet) return; quiet = t + 2500; o.audio.sfx('click'); o.onEmote(i); } }, l)));
  const talk = o.lines ? h('button.ob-talk', { type: 'button', 'aria-label': 'Shout something', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: () => open(!!menu.hidden) }, ico('sound')) : null;
  const chip = h('div.ob-chip', null, dot, h('span.ob-name', null, o.spectating ? 'Spectating' : o.foe), o.spectating ? null : ms, talk), wait = h('div.ob-wait.guide', { role: 'status', hidden: true }), bad = h('div.ob-bad.warn', { role: 'alert', hidden: true }); let until = 0, badText = '';
  const el = h('div.ob', null, h('div.ob-corner', null, chip, menu), wait, bad); root.append(el); const away = (e: PointerEvent) => { if (!el.contains(e.target as Node)) open(false); }; addEventListener('pointerdown', away, true); let last = '';
  return {
    el, ping(v) { ms.textContent = v > 0 ? `${Math.round(v)} ms` : '...'; dot.className = 'ob-dot ' + (v <= 0 ? '' : v < 90 ? 'g' : v < 200 ? 'y' : 'r'); },
    /* the HUD already has the Ready button; this only says how long everybody has */
    deploy(left, ready, me, live) {
      if (!live) { wait.hidden = true; return; } const mine = me != null && ready[me], t = Math.max(0, Math.ceil(left)), key = `${t}${mine}`; wait.hidden = false; if (key === last) return; last = key;
      wait.replaceChildren(h('b.ob-clock.num', null, `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`), h('span', null, me == null ? 'Both sides are setting up' : mine ? `Waiting for ${o.foe}` : 'left to set up'));
    },
    trouble(t, at) { badText = t ?? ''; until = at ?? 0; bad.hidden = !t; this.tick(); }, tick() { if (!badText) return; const s = until ? Math.max(0, Math.ceil((until - performance.now()) / 1000)) : 0; bad.replaceChildren(h('span', null, badText), ...(until ? [h('b.num', null, `${s}`)] : [])); },
    destroy() { removeEventListener('pointerdown', away, true); el.remove(); },
  };
}
