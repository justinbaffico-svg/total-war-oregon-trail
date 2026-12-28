import type { Engine } from '@/core/engine';
import type { TitleApi } from '@/core/types';
import { bus } from '@/core/bus';
import { board, btn, h, ico, tip } from './common';
import { TitleScene } from './titleScene';

/** Routed lettering: shadow edge above, lit edge below, painted face. */
const cut = (t: string, x: number, y: number, size: number, len: number, extra = '') => ['fill="#160a04" opacity=".75" transform="translate(0 -3)"', 'fill="#a06c40" opacity=".8" transform="translate(0 2.5)"', 'fill="url(#lg-face)"'].map(a => `<text x="${x}" y="${y}" font-size="${size}" textLength="${len}" lengthAdjust="spacingAndGlyphs" ${extra} ${a}>${t}</text>`).join('');
export const logoSVG = () => `<svg class="logo" viewBox="0 0 700 372" role="img" aria-label="Total War: Oregon Trail"><defs><linearGradient id="lg-face" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff6de"/><stop offset="1" stop-color="#ecd9a8"/></linearGradient></defs>
<g font-family="National Park, Overpass, sans-serif" font-weight="800">
${cut('TOTAL WAR:', 150, 52, 50, 400, 'letter-spacing="0"')}
<path d="M14 36h112M574 36h112" stroke="#ecd9a8" stroke-width="5" stroke-linecap="round"/><path d="M34 47h92M574 47h92" stroke="#ecd9a8" stroke-width="2.500" stroke-linecap="round"/>
${cut('OREGON', 10, 208, 192, 680)}
${cut('TRAIL', 10, 362, 192, 476)}
</g>
<g transform="translate(511 224)"><path d="M88 0c25 6 53 8 76 5 9 30 13 60 7 88-8 28-46 49-80 63C64 146 20 122 8 92 0 62 4 32 14 5c24 3 50 1 74-5Z" fill="#ecd9a8" stroke="#160a04" stroke-opacity=".5" stroke-width="2"/><path d="M88 9c23 5 47 7 69 5 7 26 10 52 5 76-8 23-42 42-71 55C66 136 26 115 16 89 9 63 12 38 20 14c22 2 46 0 68-5Z" fill="#0b5d43"/>
<path d="M17 74 48 41l14 13 27-32 25 30 13-12 34 34c-1 6 0 11-1 15H18c-1-8-1-17-1-25Z" fill="#8fb7c4"/><path d="m89 22 13 16-8 5-6-4-9 5-4-6zM48 41l8 8-9 4-6-4z" fill="#f6ecd2"/><path d="M14 80c30-12 112-14 149-2-1 34-41 54-72 67C62 134 25 113 14 80Z" fill="#c8863a"/>
<path d="M55 74c-4-18 2-24 34-24s39 6 35 24z" fill="#f6ecd2" stroke="#2e1a0f" stroke-width="3"/><path d="M73 51c-3 8-3 15-1 23M89 50v24M106 51c3 8 3 15 1 23" stroke="#2e1a0f" stroke-width="2" fill="none"/><path d="M48 75h82c8 1 14 5 14 14v7H46z" fill="#7d2f26" stroke="#2e1a0f" stroke-width="3"/><path d="M53 79h20v7H53zM78 79h20v7H78zM103 79h22l8 7h-30z" fill="#ffe7a8"/><circle cx="66" cy="97" r="9.500" fill="#2e1a0f"/><circle cx="66" cy="97" r="4" fill="#ecd9a8"/><circle cx="122" cy="97" r="9.500" fill="#2e1a0f"/><circle cx="122" cy="97" r="4" fill="#ecd9a8"/></g></svg>`;

export function showTitle(root: HTMLElement, api: TitleApi, engine?: Engine): () => void {
  let scene: TitleScene | null = null; try { if (engine) engine.set(scene = new TitleScene(engine)); } catch (e) { console.error('title scene', e); }
  const go = (f: () => void) => () => { api.audio.sfx('click'); f(); };
  const plank = (label: string, note: string, f: () => void, cls = '') => h('button.plank', { type: 'button', class: cls, onclick: go(f), onpointerenter: () => api.audio.sfx('hover', { vol: .4 }) }, h('span.pl-t', null, label), h('span.pl-n', null, note));
  const callsign = h('span.lp-num'), plateText = (t: string) => { callsign.textContent = t; callsign.style.setProperty('--n', String(Math.max(7, t.length))); }; plateText(api.net.callsign || 'Pick a name');
  const edit = () => {
    const input = h('input.field', { value: api.net.callsign ?? '', maxlength: 16, 'aria-label': 'Callsign', autocomplete: 'off', spellcheck: 'false' }) as HTMLInputElement;
    const save = () => { const n = input.value.replace(/\s+/g, ' ').trim(); if (n.length < 2) { input.focus(); return; } api.net.setCallsign(n); plateText(api.net.callsign || n); api.audio.sfx('coin'); b.close(); };
    const b = board(root, { title: 'Your callsign', cls: 'narrow', modal: true, audio: api.audio, body: h('form', { onsubmit: (e: Event) => { e.preventDefault(); save(); } }, h('p.lead', null, 'This goes on leaderboards and in front of the people you beat.'), input), foot: btn('Save callsign', save, { cls: 'btn-primary' }) }); input.focus(); input.select();
  };
  const load = () => { const b = board(root, { title: 'Load a campaign', icon: 'save', cls: 'mid', modal: true, audio: api.audio, body: h('ul.slots', null, api.saves().map(s => h('li', null, h('button.slot', { type: 'button', onclick: () => { b.close(); api.onLoad(s.slot); } }, h('b', null, s.label), h('span', null, `${s.slot === 'auto' ? 'Autosave' : 'Slot ' + s.slot}, ${new Date(s.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`))))) }); };
  const nav = h('nav.planks', { 'aria-label': 'Main menu' });
  /* drawn again when a campaign arrives from another device */
  const draw = () => {
    const saves = api.saves(), last = saves[0]; const old = document.activeElement?.closest('.plank')?.querySelector('.pl-t')?.textContent;
    nav.replaceChildren(...[
      last ? plank('Continue', last.label, api.onContinue, 'go') : null,
      plank('New campaign', '2,170 miles to go', api.onNew, last ? 'wide' : 'go'),
      plank('Custom battle', 'Your fight, your rules', api.onCustomBattle), plank('Play online', 'One on one', api.onOnline),
      plank('Daily challenge', 'Same battle for everyone', api.onDaily), plank('Go hunting', 'Shoot 1,200 lbs, carry 100', api.onHunt),
      plank('Leaderboards', 'Names to resent', api.onLeaderboards), last ? plank('Load', `${saves.length} saved`, load) : null,
      plank('Settings', 'Sound, picture, knees', api.onSettings), plank('Switch device', api.linked() ? 'Linked. Saves are shared' : 'Computer to phone and back', api.onDevices, last ? '' : 'wide'),
    ].filter(x => !!x)); plateText(api.net.callsign || 'Pick a name');
    if (old) for (const b of nav.querySelectorAll<HTMLElement>('.plank')) if (b.querySelector('.pl-t')?.textContent === old) { b.focus({ preventScroll: true }); break; }
  };
  draw(); const off = bus.on('saves', draw);
  const el = h('div.title.own', null,
    h('main.monument', null, h('i.post.l'), h('i.post.r'),
      h('header.sign.marquee', null, h('h1', { html: logoSVG() }), h('p.marquee-line', null, 'The servers went down on a Tuesday. Society lasted eleven days.')),
      nav),
    tip(h('button.plate', { type: 'button', onclick: edit, 'aria-label': `Callsign ${api.net.callsign}. Change it.` }, h('span.lp-top', null, 'Oregon Trail'), callsign, h('span.lp-bot', null, 'Click to change your callsign')), 'Your callsign, as seen on leaderboards'),
    h('footer.fine', null, h('p', null, 'An unofficial fan parody. Not affiliated with any game publisher, church, zone, HOA, or potato.'), h('p', null, 'Map data: NASA Blue Marble, Natural Earth, Mapzen/AWS terrain tiles.')));
  root.append(el); let closed = false;
  return () => { if (closed) return; closed = true; off(); el.remove(); if (engine && scene && engine.screen === scene) engine.set(null); };
}
