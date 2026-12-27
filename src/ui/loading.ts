import { h, ico, reduced } from './common';
import { TIPS } from './lore';
let last = -1;
const pick = (n: number) => { let i = Math.floor(Math.random() * n); if (i === last) i = (i + 1) % n; last = i; return i; };
/** Opaque interstitial: an empty highway at dusk, a mile marker that counts, and one dry tip at a time. */
export function showLoading(root: HTMLElement, tips: string[] = TIPS) {
  const tip = h('p.ld-tip', null, tips[pick(tips.length)]), label = h('span.ld-label', null, 'Loading'), pct = h('b.num', null, '0'), wagon = h('div.ld-wagon', null, ico('wagon')), fill = h('i');
  const el = h('div.loading.own', { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': 'Loading' }, h('div.ld-hills'), h('div.ld-hills.b'), h('div.ld-ground'),
    h('div.ld-sign.sign', null, h('h2', null, 'Park Ranger says'), tip), h('div.ld-road', null, h('div.ld-track', null, fill), wagon), h('div.ld-foot', null, label, h('span', null, 'Mile ', pct, ' of 2,170')));
  root.append(el); const iv = setInterval(() => { tip.textContent = tips[pick(tips.length)]; }, 4800); let gone = false;
  return {
    set(p: number, l?: string) { p = Math.max(0, Math.min(1, p)); el.style.setProperty('--p', String(p)); pct.textContent = Math.round(p * 2170).toLocaleString('en-US'); el.setAttribute('aria-valuenow', String(Math.round(p * 100))); if (l) label.textContent = l; },
    done() { if (gone) return; gone = true; clearInterval(iv); el.classList.add('out'); setTimeout(() => el.remove(), reduced() ? 0 : 380); },
  };
}
