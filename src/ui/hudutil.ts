import { hash } from '@/core/rng';
import { project } from '@/core/geo';
import type { AgentAction, Army, Character, FactionId, GameApi, RegionState, UnitInst, Vec2 } from '@/core/types';
import { FACTION } from '@/data/factions';
import { MONTHS, REGION } from '@/data/regions';
import { UNIT } from '@/data/units';
import { CHAIN } from '@/data/buildings';
import { TECHS } from '@/data/techs';
import { h, ico, inkOn, tip, unitArt, unitTip, type Kid } from './common';
import { CAT, TAX } from './lore';

export const MAX_UNITS = 14, GARRISON_CAP = 12, CONQUEST = 26, AGENT_RANGE = 3.2;
export const POP_CAP = [0, 20, 48, 95, 220];
export const hireCost = (level: number) => 300 + 150 * level;
export const trailGoal = (f: FactionId) => f === 'stumptown' ? 'saltlake' : 'portland';
export const rpos = (id: string): Vec2 => project(REGION[id].lat, REGION[id].lon);
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
export const regionsOf = (g: GameApi, f: FactionId = g.sim.state.player) => Object.values(g.sim.state.regions).filter(r => r.owner === f);
export const armiesOf = (g: GameApi, f: FactionId = g.sim.state.player) => Object.values(g.sim.state.armies).filter(a => a.faction === f);
export const total = (l: { v: number }[]) => l.reduce((s, x) => s + x.v, 0);
export const dateOf = (turn: number) => { const m = 3 + turn - 1; return `${MONTHS[m % 12]} ${2031 + Math.floor(m / 12)}`; };
export const season = (m: number) => m <= 1 || m === 11 ? { name: 'Winter', icon: 'snow', text: 'High country is brutal and farms are quiet.' } : m <= 4 ? { name: 'Spring', icon: 'growth', text: 'Rivers are high. So are spirits.' } : m <= 7 ? { name: 'Summer', icon: 'sun', text: m === 7 ? 'The Playa Horde is out. Lock up the grilled cheese.' : 'Deserts drain supplies faster.' } : { name: 'Fall', icon: 'wagon', text: 'Harvest is in. Winter closes the passes soon.' };
export const seen = (g: GameApi, p: Vec2) => g.sim.visible(p.x, p.z);
export const treatyOf = (g: GameApi, f: FactionId) => g.sim.state.factions[f]?.relations[g.sim.state.player]?.treaty ?? 'peace';
export const researchRate = (g: GameApi) => { const f = g.sim.state.player, rs = regionsOf(g, f); return (5 + 1.1 * Math.min(12, rs.length) + rs.filter(r => (r.buildings.main ?? 1) >= 3).length) * Math.max(.2, 1 + (g.sim.mods(f).researchPct ?? 0)); };
export const canResearch = (g: GameApi) => { const t = g.sim.state.factions[g.sim.state.player].techs; return TECHS.filter(x => !t.includes(x.id) && x.req.every(r => t.includes(r))); };
export const strengthWord = (mine: number, theirs: number) => { const k = mine / Math.max(1, theirs); return k > 1.8 ? ['They should be worried', true] : k > 1.15 ? ['You have the edge', true] : k > .85 ? ['A coin toss', null] : k > .55 ? ['They have the edge', false] : ['Bring friends', false]; };

/** The same arithmetic the sim uses for a town's resting order, itemised. */
export function orderLines(g: GameApi, r: RegionState): { label: string; v: number }[] {
  const s = g.sim.state, f = r.owner, n = regionsOf(g, f).length, out: { label: string; v: number }[] = [{ label: 'Baseline goodwill', v: 54 }], add = (label: string, v: number) => { if (Math.round(v)) out.push({ label, v: Math.round(v) }); };
  add(`Taxes: ${TAX[r.tax].name.toLowerCase()}`, TAX[r.tax].order); if (f === 'bigsky') add('Montana on taxes', [5, 3, -4, -8][r.tax]); let b = 0; for (const [c, l] of Object.entries(r.buildings)) for (let i = 0; i < l!; i++) if (i === l! - 1) b += CHAIN[c as never as 'main'].levels[i]?.mods.orderFlat ?? 0; add('Buildings', b);
  add('Faction traits and know-how', g.sim.mods(f).orderFlat ?? 0); add('Garrison', Math.min(10, r.garrison.length * 1.6)); if (armiesOf(g, f).some(a => a.inside === r.id)) add('Army in town', 7); add('Recently conquered', -Math.max(0, 26 - (s.turn - Number(s.flags['conq:' + r.id] ?? -99)) * 2.6)); add('Too many towns to visit', -Math.min(14, Math.max(0, n - 9))); add('Damage', -r.damage * .12);
  if (Object.values(s.armies).some(a => a.sieging === r.id)) add('Under siege', -14); return out;
}
export function regionIncome(g: GameApi, r: RegionState): number { const real = (g.sim as unknown as { regionIncome?: (id: string) => number }).regionIncome; if (real) return real.call(g.sim, r.id); const m = g.sim.mods(r.owner), main = r.buildings.main ?? 1; let flat = 0; for (const [c, l] of Object.entries(r.buildings)) flat += CHAIN[c as never as 'main'].levels[l! - 1]?.mods.incomeFlat ?? 0; return Math.round((REGION[r.id].wealth * (.7 + .3 * Math.min(1, r.pop / POP_CAP[main])) * (.45 + .55 * Math.min(1, r.order / 60)) + flat) * TAX[r.tax].mult * (1 - Math.min(.7, r.damage / 130)) * Math.max(0, 1 + (m.incomePct ?? 0))); }
export function agentOdds(g: GameApi, c: Character, act: AgentAction, r?: RegionState, a?: Army): number {
  const sim = g.sim as unknown as { agentOdds?: (c: string, a: AgentAction, r?: string, y?: string) => number }; if (sim.agentOdds) return sim.agentOdds(c.id, act, r?.id, a?.id);
  let p = { spy: .82, sabotage: .55, convert: .55, charm: .6, assassinate: .32 }[act] + c.level * .05; if (r && r.owner !== c.faction) p -= .04 * (r.buildings.walls ?? 0) + Math.max(0, r.order - 55) * .003; if (a) p -= ((a.general && g.sim.state.chars[a.general]?.level) || 0) * .025; if (r && r.owner === c.faction) p += .3; return Math.max(.05, Math.min(.95, p));
}

/** ── unit card: picture, headcount bar, rank chevrons ── */
export function unitCard(u: UnitInst, o: { color?: string; selected?: boolean; onclick?: (e: MouseEvent) => void; note?: Kid; dead?: boolean; key?: string } = {}): HTMLElement {
  const d = UNIT[u.def]; if (!d) return h('div.ucard'); const p = u.count / d.count, xp = Math.floor(u.xp), gold = xp >= 6, n = xp > 0 ? 1 + (xp - 1) % 3 : 0;
  const kids: Kid[] = [unitArt(d, 128, 128), h('span.uc-ic', null, ico(CAT[d.cat].icon)), n ? h('span.uc-xp', { class: xp >= 7 ? 'gold' : xp >= 4 ? 'silver' : '' }, Array.from({ length: n }, () => h('i'))) : null, h('span.uc-bar', null, h('i', { style: `width:${Math.round(p * 100)}%;background:${p > .66 ? '#9ccb6b' : p > .33 ? '#e8b23a' : '#f0693c'}` })), h('span.uc-ct', null, u.count), o.note]; void gold;
  const props = { style: `--uc:${o.color ?? FACTION[d.faction].color}`, class: o.dead ? 'dead' : '', 'data-key': o.key ?? 'u' + u.uid }, el = o.onclick ? h('button.ucard', { ...props, type: 'button', 'aria-pressed': String(!!o.selected), 'aria-label': `${d.name}, ${u.count} of ${d.count}`, onclick: o.onclick }, kids) : h('div.ucard', props, kids);
  return tip(el, () => unitTip(d, u.count, u.xp));
}
export const factionVars = (f: FactionId) => `--fc:${FACTION[f].color};--fi:${inkOn(FACTION[f].color)};--fa:${FACTION[f].accent}`;
export const faceSeed = (s: string) => hash(s);
/** Swap children without losing scroll positions or keyboard focus. */
export function rerender(el: HTMLElement, ...kids: Kid[]) {
  const sc = [...el.querySelectorAll<HTMLElement>('[data-scroll]')].map(x => [x.dataset.scroll!, x.scrollLeft, x.scrollTop] as const), key = (document.activeElement as HTMLElement | null)?.dataset?.key, had = el.contains(document.activeElement), top = el.scrollTop;
  el.replaceChildren(...h('div', null, kids).childNodes); for (const [k, x, y] of sc) { const n = el.querySelector<HTMLElement>(`[data-scroll="${k}"]`); if (n) { n.scrollLeft = x; n.scrollTop = y; } } el.scrollTop = top; if (had && key) el.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}
