/** Army builder: pick a faction, a preset, then argue about the details. Used online and for custom battles. */
import type { ArmyList, AudioApi, FactionId, UnitDef } from '@/core/types';
import { RNG } from '@/core/rng';
import { FACTION, FACTIONS } from '@/data/factions';
import { UNIT, rosterOf } from '@/data/units';
import { MAX_UNITS, armyCost, armyProblem, cleanArmy } from '@/net/shared';
import { bar, fmt, h, ico, tip, unitArt, unitTip } from '@/ui/common';
import { CAT } from '@/ui/lore';
import { PRESETS, armyName, buildArmy } from './rules';
import { crestBox, fc } from './parts';

const KEY = 'twot.army';
export function savedArmy(slot = 'me'): ArmyList | null { try { return cleanArmy(JSON.parse(localStorage.getItem(`${KEY}.${slot}`) ?? 'null')); } catch { return null; } }
export function saveArmy(a: ArmyList, slot = 'me') { try { localStorage.setItem(`${KEY}.${slot}`, JSON.stringify(a)); } catch { /* storage unavailable */ } }
export const starter = (f: FactionId, budget: number): ArmyList => ({ faction: f, name: armyName(f, 7), units: buildArmy(f, budget) });

export interface ArmyEditor { el: HTMLElement; /** pinned summary: money, unit count, what is wrong */ meter: HTMLElement; readonly army: ArmyList; set(a: ArmyList): void; setBudget(n: number): void; setLocked(b: boolean): void; readonly problem: string | null }
export function armyEditor(o: { army: ArmyList; budget: number; audio: AudioApi; onChange?: (a: ArmyList) => void }): ArmyEditor {
  let army: ArmyList = { ...o.army, units: [...o.army.units] }, budget = o.budget, locked = false; const seen = new Map<FactionId, string[]>(); let cards: { d: UnitDef; el: HTMLElement; n: HTMLElement; add: HTMLButtonElement; sub: HTMLButtonElement }[] = [];
  const change = (units: string[]) => { if (locked) return; army = { ...army, units }; seen.set(army.faction, units); update(); o.onChange?.(army); };
  const pick = (f: FactionId) => { if (locked || f === army.faction) return; o.audio.sfx('click'); seen.set(army.faction, army.units); const had = seen.get(f), units = had && !armyProblem({ faction: f, name: '', units: had }, budget) ? had : buildArmy(f, budget); army = { faction: f, name: armyName(f, 7), units }; roster(); update(); o.onChange?.(army); };
  const add = (d: UnitDef) => { if (army.units.length >= MAX_UNITS || armyCost(army.units) + d.cost > budget) { o.audio.sfx('error'); return; } o.audio.sfx('coin', { vol: .6 }); change([...army.units, d.id]); };
  const sub = (d: UnitDef) => { const i = army.units.lastIndexOf(d.id); if (i < 0) return; o.audio.sfx('click'); change(army.units.filter((_, k) => k !== i)); };

  const rail = h('div.ab-rail', { role: 'radiogroup', 'aria-label': 'Faction' }, FACTIONS.map(f => { const b = h('button.ab-f', { type: 'button', role: 'radio', 'data-f': f.id, style: fc(f.id), 'aria-label': f.short, onclick: () => pick(f.id) }, crestBox(f.id), h('span', null, f.short)); return b; }));
  const title = h('h3.t-head'), line = h('p.t-soft'), presets = h('div.ab-presets', { role: 'group', 'aria-label': 'Ready-made armies' },
    PRESETS.map(p => tip(h('button.chipb', { type: 'button', onclick: () => { o.audio.sfx('click'); change(buildArmy(army.faction, budget, p)); } }, p.name), p.note)),
    tip(h('button.chipb', { type: 'button', onclick: () => { o.audio.sfx('click'); const g = new RNG(Math.random() * 2 ** 32); change(buildArmy(army.faction, budget, g.pick(PRESETS), g)); } }, ico('dice'), 'Surprise me'), 'Somebody else’s shopping list'),
    h('button.chipb.quiet', { type: 'button', onclick: () => { o.audio.sfx('click'); change([]); } }, 'Clear'));
  const grid = h('div.ab-grid'), order = h('ol.ab-order', { 'aria-label': 'Marching order' }), money = h('span.ab-money'), count = h('span.ab-count'), gauge = h('span.ab-gauge'), why = h('span.ab-why', { role: 'status' }), meter = h('div.ab-meter', null, gauge, h('div.ab-nums', null, money, count), why);
  const el = h('div.ab', null, rail, h('div.ab-main', null, h('div.ab-head', null, h('div.ab-title', null, title, line), presets), grid), h('div.ab-side', null, h('div.ab-side-h', null, h('h3.t-head', null, 'Marching order'), h('p.t-soft', null, 'Tap a unit to put your general in it.')), order));

  function roster() {
    const f = FACTION[army.faction]; title.textContent = f.name; line.textContent = f.tagline; el.setAttribute('style', fc(army.faction));
    for (const b of rail.children) { const on = (b as HTMLElement).dataset.f === army.faction; b.setAttribute('aria-checked', String(on)); if (on && rail.scrollWidth > rail.clientWidth) rail.scrollTo({ left: (b as HTMLElement).offsetLeft - rail.clientWidth / 2 + 40, behavior: 'smooth' }); }
    cards = rosterOf(army.faction).map(d => {
      const n = h('b.uc-n'), subB = h('button.uc-b', { type: 'button', 'aria-label': `Remove one ${d.name}`, onclick: () => sub(d) }, ico('minus')) as HTMLButtonElement, addB = h('button.uc-b', { type: 'button', 'aria-label': `Add one ${d.name}`, onclick: () => add(d) }, ico('plus')) as HTMLButtonElement;
      const art = tip(h('button.uc-art', { type: 'button', 'aria-label': `${d.name}, ${CAT[d.cat].name}, ${d.cost} scrip. Add one.`, onclick: () => add(d) }, unitArt(d, 192, 144), h('span.uc-cat', null, ico(CAT[d.cat].icon))), () => unitTip(d));
      return { d, n, add: addB, sub: subB, el: h('article.uc', null, art, h('div.uc-t', null, h('b', null, d.name), h('span', null, fmt(d.cost), ' scrip')), h('div.uc-c', null, subB, n, addB)) };
    });
    grid.replaceChildren(...cards.map(c => c.el));
  }
  function update() {
    const cost = armyCost(army.units), left = budget - cost, full = army.units.length >= MAX_UNITS;
    for (const c of cards) { const n = army.units.filter(u => u === c.d.id).length; c.n.textContent = String(n); c.el.classList.toggle('has', n > 0); c.sub.disabled = locked || !n; c.add.disabled = locked || full || c.d.cost > left; c.el.classList.toggle('no', !n && (full || c.d.cost > left)); }
    order.replaceChildren(...Array.from({ length: MAX_UNITS }, (_, i) => { const id = army.units[i], d = id ? UNIT[id] : null; return h('li', null, d ? tip(h('button.ao', { type: 'button', class: i ? '' : 'lead', disabled: locked, 'aria-label': i ? `Put the general in ${d.name}` : `${d.name}, with the general`, onclick: () => { if (i) { o.audio.sfx('horn', { vol: .4 }); const u = [...army.units]; u.splice(i, 1); change([id, ...u]); } } }, unitArt(d, 96, 96), i ? null : h('span.ao-star', null, ico('star'))), i ? d.name : `${d.name}. The general rides here.`) : h('span.ao.empty')); }));
    const p = armyProblem(army, budget); money.textContent = left >= 0 ? `${fmt(left)} scrip left` : `${fmt(-left)} scrip over`; count.textContent = `${army.units.length} of ${MAX_UNITS} units`; gauge.replaceChildren(bar(Math.min(cost, budget), budget, left < 0 ? 'var(--caution)' : 'var(--gold)', `${fmt(cost)} of ${fmt(budget)} scrip spent`));
    why.textContent = p ?? ''; meter.classList.toggle('bad', !!p); el.classList.toggle('locked', locked); presets.querySelectorAll('button').forEach(b => b.disabled = locked); rail.querySelectorAll('button').forEach(b => b.disabled = locked);
  }
  roster(); update();
  return { el, meter, get army() { return army; }, get problem() { return armyProblem(army, budget); }, set(a) { const f = a.faction !== army.faction; army = { ...a, units: [...a.units] }; if (f) roster(); update(); }, setBudget(n) { if (n === budget) return; budget = n; update(); }, setLocked(b) { if (b === locked) return; locked = b; update(); } };
}
/** Read-only list for the other side. */
export function armySummary(a: ArmyList | null, cls = ''): HTMLElement {
  if (!a || !a.units.length) return h('p.as-none', { class: cls }, 'Still packing.'); const n = new Map<string, number>(); for (const u of a.units) n.set(u, (n.get(u) ?? 0) + 1);
  return h('ul.as', { class: cls, style: fc(a.faction) }, [...n].map(([id, k]) => { const d = UNIT[id]; return h('li', null, tip(h('span.as-u', { tabindex: 0 }, h('span.as-art', null, unitArt(d, 96, 96)), h('b.num', null, k), h('span', null, d.name)), () => unitTip(d))); }));
}
