/** Single-player skirmish: you against the machine, on your terms. */
import type { Engine } from '@/core/engine';
import { RNG } from '@/core/rng';
import { settings } from '@/core/settings';
import type { ArmyList, AudioApi, BattleSetup, FactionId } from '@/core/types';
import { FACTION, PLAYABLE } from '@/data/factions';
import { BUDGET_DEFAULT, DEFAULT_OPTS, armyProblem, cleanOpts, type RoomOpts } from '@/net/shared';
import { btn, h, pushEsc } from '@/ui/common';
import { PRESETS, armyName, buildArmy, buildSetup, surpriseOpts } from './rules';
import { armyEditor, saveArmy, savedArmy, starter } from './builder';
import { conditions } from './conditions';
import { crestBox, fc, screen } from './parts';

const KEY = 'twot.custom';
const load = (): { opts: RoomOpts; diff: number } => { try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (s) return { opts: cleanOpts(s.opts), diff: [0, 1, 2, 3].includes(s.diff) ? s.diff : 1 }; } catch { /* storage unavailable */ } return { opts: { ...DEFAULT_OPTS, scale: settings.battleSize }, diff: 1 }; };
export function showCustomBattle(root: HTMLElement, _engine: Engine, audio: AudioApi): Promise<BattleSetup | null> {
  return new Promise(res => {
    const mem = load(); let opts = mem.opts, diff = mem.diff, side: 0 | 1 = 0, tab: 'army' | 'field' = 'army';
    const legal = (a: ArmyList | null, f: FactionId) => a && !armyProblem(a, opts.budget) ? a : starter(f, opts.budget); const armies: [ArmyList, ArmyList] = [legal(savedArmy('me'), 'dads'), legal(savedArmy('foe'), 'stumptown')];
    const ed = armyEditor({ army: armies[0], budget: opts.budget, audio, onChange: a => { armies[side] = a; heads(); } });
    const cond = conditions({ opts, editable: true, audio, note: 'You attack. In a siege, that means you bring the ladders.', difficulty: { get: () => diff, set: n => { diff = n; } }, onChange: p => { const b = opts.budget; opts = { ...opts, ...p }; if (opts.budget !== b) { for (const i of [0, 1] as const) if (armyProblem(armies[i], opts.budget) || opts.budget > b) armies[i] = { ...armies[i], units: buildArmy(armies[i].faction, opts.budget) }; ed.setBudget(opts.budget); ed.set(armies[side]); } heads(); } });
    const sides = h('div.vs', { role: 'tablist', 'aria-label': 'Whose army' }), go = btn(h('span', null, 'Start', h('span.long', null, ' the battle')), () => finish(true), { cls: 'btn-primary btn-lg', icon: 'war' }) as HTMLButtonElement;
    const heads = () => {
      sides.replaceChildren(...([0, 1] as const).flatMap(i => { const F = FACTION[armies[i].faction], bad = armyProblem(armies[i], opts.budget); return [i ? h('span.vs-x', null, 'vs') : null, h('button.vs-b', { type: 'button', role: 'tab', 'aria-selected': String(side === i), style: fc(F.id), class: i ? 'r' : '', onclick: () => { if (side === i && tab === 'army') return; audio.sfx('click'); side = i; ed.set(armies[i]); show('army'); heads(); } }, crestBox(F.id), h('span.vs-t', null, h('b', null, F.short), h('small', { class: bad ? 'bad' : '' }, bad ?? `${i ? 'Rival' : 'You'}, ${armies[i].units.length} units`)))].filter(Boolean) as HTMLElement[]; }));
      go.disabled = !!(armyProblem(armies[0], opts.budget) || armyProblem(armies[1], opts.budget));
    };
    const surprise = () => { audio.sfx('open'); const g = new RNG(Math.random() * 2 ** 32), b = opts.budget; opts = { ...surpriseOpts(g, b), scale: opts.scale }; const a = g.pick(PLAYABLE).id, f = g.pick(PLAYABLE.filter(x => x.id !== a)).id; armies[0] = { faction: a, name: armyName(a, 7), units: buildArmy(a, b, g.pick(PRESETS), g) }; armies[1] = { faction: f, name: armyName(f, 7), units: buildArmy(f, b, g.pick(PRESETS), g) }; ed.set(armies[side]); cond.set(opts, true); heads(); };
    const tabs = h('div.tabs.onl-tabs', { role: 'tablist' }, (['army', 'field'] as const).map(t => h('button.tab', { type: 'button', role: 'tab', 'data-t': t, onclick: () => { audio.sfx('click'); show(t); } }, t === 'army' ? 'Armies' : 'Battlefield')));
    const show = (t: typeof tab) => { tab = t; el.dataset.tab = t; for (const b of tabs.children) b.setAttribute('aria-selected', String((b as HTMLElement).dataset.t === t)); };
    const el = screen('custom', h('header.onl-head', null, btn('Back', () => finish(false), { icon: 'chevron', cls: 'back' }), h('h1.t-sign', null, 'Custom battle'), h('span.spacer'), btn(h('span', null, 'Surprise', h('span.long', null, ' me')), surprise, { icon: 'dice', cls: 'btn-sm' })), sides, tabs,
      h('div.onl-cols', null, h('section.sign.pane.p-army', null, h('div.paper.pane-in', null, ed.el)), h('section.sign.pane.p-field', null, h('div.paper.pane-in', null, cond.el))), h('footer.onl-foot.sign.no-bolts', null, ed.meter, go));
    const finish = (ok: boolean) => {
      if (ok && go.disabled) return; off(); audio.sfx(ok ? 'horn' : 'close'); saveArmy(armies[0], 'me'); saveArmy(armies[1], 'foe'); try { localStorage.setItem(KEY, JSON.stringify({ opts, diff })); } catch { /* storage unavailable */ } el.remove(); if (!ok) return res(null);
      const seed = Math.floor(Math.random() * 2 ** 31); res(buildSetup({ id: 'custom-' + seed.toString(36), seed, opts, armies: [armies[0], armies[1]], playerSide: 0, difficulty: diff as 0 }));
    };
    const off = pushEsc(() => finish(false)); heads(); show('army'); root.append(el);
  });
}
