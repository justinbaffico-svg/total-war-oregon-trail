import { hash } from '@/core/rng';
import { isTouch } from '@/core/settings';
import { btn, h, portrait } from './common';
import type { CampaignHUD } from './hud';
import { REGION } from '@/data/regions';
import { trailGoal } from './hudutil';
/** Ranger tips for the first turn. Each points at a real control; nothing blocks the map. */
export function startTutorial(hud: CampaignHUD): () => void {
  const goal = REGION[trailGoal(hud.g.sim.state.player)].name, order = isTouch ? 'Tap the ground' : 'Right-click the ground';
  const steps: [string, string, string][] = [
    ['', 'Morning, traveler', `I am the last park ranger with a working radio. You win by holding 26 regions, or by holding 8 and walking your wagon party into ${goal} alive. I would start with one town.`],
    ['.ctx-in', 'This is your army', `${order} to march. The bar shows how far it can go this month. Roads are quick; mountains are an attitude problem.`],
    ['.beam .res', 'Money, food, clout', `${isTouch ? 'Hold your finger on' : 'Hover over'} any number to see exactly where it comes from. Food keeps armies alive. Clout pays for schemes.`],
    ['.p-research', 'Pick something to learn', 'An empty research slot is a wasted month. Washing Your Hands is not glamorous. It is, however, correct.'],
    ['.mini', 'Mind your towns', 'Select a town to set taxes, build and recruit. Fresh recruits wait in the garrison until an army comes to collect them.'],
    ['.nextup', 'Loose ends', 'This sign walks you through anything still waiting on a decision.'],
    ['.end', 'Then end the month', 'When you are done, hit the shield. Everyone else gets a turn. That is the part I would worry about.'],
  ];
  let i = 0, ring: HTMLElement | null = null; const card = h('aside.own.ranger.sign.sign-sm', { role: 'dialog', 'aria-label': 'Ranger tips' }); document.getElementById('ui')!.append(card);
  const stop = () => { card.remove(); ring?.remove(); clearInterval(iv); try { localStorage.setItem('twot.tutorial', '1'); } catch { /* storage unavailable */ } };
  const place = () => { const q = steps[i][0], t = q ? hud.el.querySelector<HTMLElement>(q) : null, r = t?.getBoundingClientRect(); ring?.remove(); ring = null; const w = card.offsetWidth, hh = card.offsetHeight, vw = innerWidth, vh = innerHeight; let x = (vw - w) / 2, y = vh * .3; if (r && r.width && r.bottom > 0 && r.top < vh) { ring = h('div.own.ring', { style: `left:${r.left - 6}px;top:${r.top - 6}px;width:${r.width + 12}px;height:${r.height + 12}px` }); document.getElementById('ui')!.append(ring); x = r.left + r.width / 2 - w / 2; y = r.top > vh / 2 ? r.top - hh - 20 : r.bottom + 20; } card.style.left = Math.max(10, Math.min(vw - w - 10, x)) + 'px'; card.style.top = Math.max(64, Math.min(vh - hh - 10, y)) + 'px'; };
  const draw = () => { const [, t, p] = steps[i]; card.replaceChildren(h('div.rg-face', null, portrait({ seed: hash('ranger'), faction: 'bigsky', role: 'general', mood: 'happy' }, 'Park ranger')), h('div', null, h('h3', null, t), h('p', null, p), h('footer', null, h('span.num', null, `${i + 1} of ${steps.length}`), btn('Skip tips', stop, { cls: 'btn-sm btn-ghost' }), btn(i === steps.length - 1 ? 'Got it' : 'Next', () => { hud.g.audio.sfx('click'); if (++i >= steps.length) stop(); else draw(); }, { cls: 'btn-sm btn-primary' })))); place(); };
  const iv = window.setInterval(() => { if (!hud.el.isConnected || hud.el.hidden) stop(); else place(); }, 500); draw(); return stop;
}
