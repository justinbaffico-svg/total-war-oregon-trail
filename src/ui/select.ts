import type { Engine } from '@/core/engine';
import { hash } from '@/core/rng';
import type { AudioApi, FactionId, NewCampaignOpts, UnitDef } from '@/core/types';
import { FACTION, PLAYABLE } from '@/data/factions';
import { REGION } from '@/data/regions';
import { rosterOf } from '@/data/units';
import { bar, btn, crest, h, ico, inkOn, layer, leaderPortrait, modList, picto, poster, pushEsc, tip, tipCard, toast, unitArt, unitTip, wait } from './common';
import { DIFFICULTY, PARTY_NAMES, ROLE_ICON, ROLE_TEXT, ROLES } from './lore';
import { SelectScene } from './selectScene';
import { locator } from './usmap';

const RATING: Record<string, number> = { Easy: 1, Normal: 2, Hard: 3, Unhinged: 4 };
export function showFactionSelect(root: HTMLElement, engine: Engine, audio: AudioApi): Promise<NewCampaignOpts | null> {
  return new Promise(resolve => {
    let scene: SelectScene | null = null; try { engine.set(scene = new SelectScene(engine)); } catch (e) { console.error('select scene', e); }
    let f: FactionId = 'deseret', unit: string | null = null, permit: { close(): void } | null = null;
    const finish = (o: NewCampaignOpts | null) => { offEsc(); removeEventListener('keydown', key); removeEventListener('resize', frame); permit?.close(); el.remove(); if (scene && engine.screen === scene) engine.set(null); resolve(o); }, offEsc = pushEsc(() => finish(null));
    const thumbs = PLAYABLE.map((p, i) => tip(h('button.pthumb', { type: 'button', role: 'radio', 'aria-checked': 'false', 'aria-label': p.name, onclick: () => pick(p.id) }, poster(p.id), h('span.pthumb-n', null, p.short)), () => tipCard(p.name, p.tagline)));
    const info = h('section.sel-info.sign', { 'aria-live': 'polite' }), left = h('aside.sel-left'), stageNote = h('p.sel-stage');
    const el = h('div.select.own', null, h('header.sel-top', null, btn('Back', () => { audio.sfx('close'); finish(null); }, { icon: 'chevron', cls: 'back' }), h('h1.t-sign', null, 'Who are your people?')), left, stageNote, info,
      h('div.sel-row', { role: 'radiogroup', 'aria-label': 'Factions' }, thumbs), h('div.sel-go', null, btn('Apply for a permit', () => { audio.sfx('open'); permit = showPermit(root, f, audio, finish); }, { cls: 'btn-primary btn-lg', icon: 'scroll' })));
    const frame = () => { if (!scene) return; const m = innerWidth <= 820 && innerHeight > innerWidth, l = innerHeight <= 500; scene.frame = m ? { x: .5, y: .37, size: .4 } : l ? { x: .22, y: .46, size: .6 } : innerWidth < 1400 ? { x: .385, y: .5, size: .62 } : { x: .41, y: .5, size: .7 }; scene.layout(); };
    function showUnit(d: UnitDef | null) { unit = d && unit !== d.id ? d.id : null; scene?.show(f, unit ?? undefined); audio.sfx('click'); info.querySelectorAll('.ucell').forEach(b => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.u === unit))); stageNote.textContent = unit && d ? `${d.name}. ${d.blurb}` : FACTION[f].leader.quirk; }
    function pick(id: FactionId, quiet = false) {
      f = id; unit = null; const F = FACTION[id], m = F.mechanic!; el.style.setProperty('--fc', F.color); el.style.setProperty('--fi', inkOn(F.color)); el.style.setProperty('--fa', F.accent); if (!quiet) audio.sfx('open'); scene?.show(id);
      thumbs.forEach((t, i) => t.setAttribute('aria-checked', String(PLAYABLE[i].id === id))); thumbs[PLAYABLE.findIndex(p => p.id === id)].scrollIntoView({ block: 'nearest', inline: 'center', behavior: quiet ? 'auto' : 'smooth' });
      left.replaceChildren(h('div.sel-poster', null, poster(id)), locator(id));
      stageNote.textContent = F.leader.quirk;
      info.replaceChildren(h('header.sel-head', null, h('div.sel-crest', null, crest(id)), h('div', null, h('h2', null, F.name), h('p.sel-tag', null, F.tagline)), tip(h('div.sel-diff', { 'aria-label': `Difficulty: ${F.difficulty}` }, h('span', null, F.difficulty), h('i', null, [1, 2, 3, 4].map(n => h('b', { class: n <= RATING[F.difficulty] ? 'on' : '' })))), 'How hard this faction is to play, before trail difficulty')),
        h('div.sel-body.paper', null,
          h('div.sel-leader', null, h('div.sel-face', null, leaderPortrait(id)), h('div', null, h('b', null, F.leader.name), h('span', null, F.leader.title), h('p', null, F.history))),
          h('div.sel-pc', null, h('div', null, h('h3', null, 'Good at'), h('ul', null, F.pros.map(p => h('li.good', null, ico('plus'), h('span', null, p))))), h('div', null, h('h3', null, 'Bad at'), h('ul', null, F.cons.map(p => h('li.bad', null, ico('minus'), h('span', null, p)))))),
          h('div.sel-mech', null, h('h3', null, m.meter), h('p', null, m.desc), h('div.gauge', null, h('span', null, m.lowName), bar(m.start, 100, F.color, `Starts at ${m.start}`), h('span', null, m.highName)), h('div.gauge-fx', null, tip(h('span.chip', null, `Below 30: ${m.lowName}`), () => tipCard(m.lowName, null, modList(m.low))), tip(h('span.chip', null, `Above 70: ${m.highName}`), () => tipCard(m.highName, null, modList(m.high))))),
          h('h3', null, 'Field guide'), h('div.sel-units', null, rosterOf(id).slice().sort((a, b) => a.tier - b.tier).map(d => tip(h('button.ucell', { type: 'button', 'data-u': d.id, 'aria-pressed': 'false', 'aria-label': d.name, onclick: () => showUnit(d) }, unitArt(d, 128, 128), h('span', null, d.name)), () => unitTip(d)))),
          h('p.sel-start', null, h('b', null, 'Starts with '), F.startRegions.map(r => REGION[r].name).join(' and '), '. ', h('b', null, 'Agent: '), F.agent.name, '. ', F.agent.desc)));
      info.querySelector('.sel-body')!.scrollTop = 0;
    }
    const key = (e: KeyboardEvent) => { if (permit || (e.target as Element).closest?.('input')) return; const i = PLAYABLE.findIndex(p => p.id === f); if (e.key === 'ArrowRight') pick(PLAYABLE[(i + 1) % 8].id); else if (e.key === 'ArrowLeft') pick(PLAYABLE[(i + 7) % 8].id); };
    addEventListener('keydown', key); addEventListener('resize', frame); root.append(el); frame(); pick(PLAYABLE[hash(String(Date.now())) % PLAYABLE.length].id, true);

    function showPermit(r: HTMLElement, id: FactionId, au: AudioApi, done: (o: NewCampaignOpts | null) => void) {
      let diff = 1 as 0 | 1 | 2 | 3, busy = false; const F = FACTION[id], rand = (role: string, not = '') => { const a = PARTY_NAMES[role].filter(n => n !== not); return a[Math.floor(Math.random() * a.length)]; };
      const inputs = ROLES.map(role => h('input.pf', { value: rand(role), maxlength: 22, 'aria-label': role, autocomplete: 'off', spellcheck: 'false' }) as HTMLInputElement), note = h('p.pm-dnote'), signs = h('div.pm-signs', { role: 'radiogroup', 'aria-label': 'Trail difficulty' }), stamp = h('div.stamp', { 'aria-hidden': 'true' }, h('b', null, 'Approved'), h('span', null, 'Good luck out there'));
      const draw = () => { signs.replaceChildren(...DIFFICULTY.map((d, i) => h('button.rdsign', { type: 'button', role: 'radio', class: d.sign, 'aria-checked': String(i === diff), 'aria-label': d.name, onclick: () => { diff = i as 0; au.sfx('click'); draw(); } }, h('span.rs-face', null, roadSign(i)), h('span.rs-n', null, d.name)))); note.textContent = DIFFICULTY[diff].text; };
      const to = id === 'stumptown' ? 'Salt Lake City' : 'Oregon City', go = async () => { if (busy) return; const party = inputs.map((x, i) => x.value.replace(/\s+/g, ' ').trim() || rand(ROLES[i])); busy = true; au.sfx('hit'); stamp.style.top = `${form.scrollTop + form.clientHeight * .32}px`; form.classList.add('stamped'); await wait(950); done({ player: id, difficulty: diff, seed: (Math.random() * 2 ** 31) | 0, party }); };
      const form = h('form.permit.paper', { style: `--fc:${F.color};--fi:${inkOn(F.color)}`, onsubmit: (e: Event) => { e.preventDefault(); void go(); } },
        h('header.pm-head', null, h('div.pm-crest', null, crest(id)), h('div', null, h('h2', null, 'Backcountry war permit'), h('p', null, 'Form 1847-B. Keep this on your dashboard.')), picto('close', 'Back to factions', () => { l.close(); permit = null; }, { cls: 'x' })),
        h('dl.pm-facts', null, h('div', null, h('dt', null, 'Party'), h('dd', null, F.name)), h('div', null, h('dt', null, 'Leader'), h('dd', null, F.leader.name)), h('div', null, h('dt', null, 'Trailhead'), h('dd', null, REGION[F.capital].name)), h('div', null, h('dt', null, 'Destination'), h('dd', null, to))),
        h('section', null, h('h3', null, 'Name your wagon party'), h('p.t-soft', null, 'Five people you will become attached to. They ride with your leader. One of them is going to get dysentery.'), h('div.pm-names', null, ROLES.map((role, i) => tip(h('label', null, ico(ROLE_ICON[role]), h('span', null, role), inputs[i]), ROLE_TEXT[role]))), btn('Suggest other names', () => { au.sfx('click'); inputs.forEach((x, i) => { x.value = rand(ROLES[i], x.value); }); }, { cls: 'btn-ghost btn-sm', icon: 'dice' })),
        h('section', null, h('h3', null, 'Trail difficulty'), signs, note),
        h('footer.pm-foot', null, h('p', null, 'By departing you agree that rivers are deep, geese are territorial, and refunds are not a thing any more.'), h('button.btn.btn-primary.btn-lg', { type: 'submit' }, ico('wagon'), 'Hit the trail')), stamp);
      draw(); const l = layer(r, h('div.scrim.own.modal', null, form), 'Backcountry war permit', () => { l.close(); permit = null; }); return l;
    }
    void toast; void picto;
  });
}
function roadSign(i: number): HTMLElement {
  const s = [
    `<svg viewBox="0 0 100 80"><rect x="3" y="6" width="94" height="68" rx="9" fill="#4a2c1a"/><rect x="7" y="10" width="86" height="60" rx="6" fill="none" stroke="#f2e6c9" stroke-width="2.500"/><path d="M16 60 36 28l11 15 9-10 28 27z" fill="#f2e6c9"/><circle cx="70" cy="25" r="6.500" fill="#e8b23a"/><path d="M42 60c2-7 9-8 7-15 6 5 2 9 8 15z" fill="#4a2c1a"/></svg>`,
    `<svg viewBox="0 0 100 80"><rect x="24" y="2" width="52" height="76" rx="6" fill="#fbf6e6"/><rect x="27" y="5" width="46" height="70" rx="4" fill="none" stroke="#21160e" stroke-width="2.500"/><g font-family="Overpass" font-weight="800" text-anchor="middle" fill="#21160e"><text x="50" y="20" font-size="10">SPEED</text><text x="50" y="31" font-size="10">LIMIT</text><text x="50" y="66" font-size="36">55</text></g></svg>`,
    `<svg viewBox="0 0 100 80"><rect x="3" y="8" width="94" height="64" rx="6" fill="#e8b23a"/><rect x="7" y="12" width="86" height="56" rx="4" fill="none" stroke="#21160e" stroke-width="2.500"/><g font-family="Overpass" font-weight="800" text-anchor="middle" fill="#21160e"><text x="50" y="36" font-size="20">CHAINS</text><text x="50" y="57" font-size="16">REQUIRED</text></g></svg>`,
    `<svg viewBox="0 0 100 80"><rect x="22" y="12" width="56" height="56" rx="6" transform="rotate(45 50 40)" fill="#e8740c"/><rect x="26" y="16" width="48" height="48" rx="4" transform="rotate(45 50 40)" fill="none" stroke="#21160e" stroke-width="2.500"/><path d="M36 26v14c0 4 3 5 4 5v16h4V45c1 0 4-1 4-5V26h-2.500v12h-2V26h-3v12h-2V26zM59 25c-6 3-7 12-6 20h4v16h4V25z" fill="#21160e"/></svg>`,
  ][i]; return h('span', { html: s });
}
