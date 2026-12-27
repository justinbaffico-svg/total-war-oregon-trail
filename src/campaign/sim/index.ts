import type { AgentAction, Army, CampaignSimApi, CampaignState, CmdResult, Command, DiploOffer, FactionId, MovePreview, Mods, NewCampaignOpts, SimEvent, TurnReport, Vec2 } from '@/core/types';
import type { Geo } from '@/core/geo';
import { CHAIN, levelName } from '@/data/buildings';
import { FACTION } from '@/data/factions';
import { REGION } from '@/data/regions';
import { SKILL, TECH } from '@/data/techs';
import { UNIT } from '@/data/units';
import { getEvent, resolveChoice } from '@/oregon/effects';
import { Core, GARRISON_CAP, MAX_UNITS, STANCE_MP, militia } from './core';
import { newState } from './setup';
import { autoResolve } from './autoresolve';
import { applyBattle, playerRetreat, settle } from './combat';
import { buildable, orderTarget, recruitable, regionIncome, report, researchRate, techOk } from './economy';
import { goalAt, march, merge, preview, type Goal } from './movement';
import { declareWar, enact, evaluate } from './diplomacy';
import { agentAct, agentOdds, hireAgent, moveAgent, power } from './intrigue';
import { hire } from './ai';
import { advance } from './turn';
import { factionCheck } from './victory';
import { dist } from './nav';

export { autoResolve };
type R = { ok: boolean; reason?: string; text?: string };
const OK: R = { ok: true }, no = (reason: string): R => ({ ok: false, reason });
const RESOLVERS = new Set<Command['t']>(['resolveBattle', 'battleResult', 'choose', 'answerOffer', 'captured', 'epitaph']);

export class CampaignSim implements CampaignSimApi {
  private S: Core;
  constructor(geo: Geo, state?: CampaignState) { this.S = new Core(geo, state ?? newState(geo, { player: 'dads', difficulty: 1, seed: 1846, party: [] })); }
  static create(geo: Geo, o: NewCampaignOpts) { return new CampaignSim(geo, newState(geo, o)); }
  static load(geo: Geo, json: string) { return new CampaignSim(geo, JSON.parse(json) as CampaignState); }
  serialize() { this.S.state.rngState = this.S.rng.s; return JSON.stringify(this.S.state); }
  get state() { return this.S.state; }
  get regionGrid() { return this.S.nav.regionGrid; }
  regionAt(x: number, z: number) { return this.S.regionAt(x, z); }
  visible(x: number, z: number) { return this.S.visible(x, z); }
  mods(f: FactionId): Mods { return this.S.mods(f); }
  income(f: FactionId): TurnReport { return report(this.S, f); }
  armyStrength(a: Army) { return this.S.armyStrength(a); }
  recruitable(region: string) { return recruitable(this.S, region); }
  buildable(region: string) { return buildable(this.S, region); }
  evaluate(to: FactionId, offer: DiploOffer) { return evaluate(this.S, to, offer); }
  preview(army: string, to: Vec2): MovePreview { return preview(this.S, army, to); }
  reachable(army: string) { const a = this.S.state.armies[army]; return a ? this.S.nav.flow(a.pos, a.mp, this.S.season) : new Set<number>(); }

  /* extras beyond CampaignSimApi, so the HUD never has to copy a formula */
  /** monthly scrip from one town, before upkeep */ regionIncome(region: string) { const r = this.S.state.regions[region]; return r ? Math.round(regionIncome(this.S, r, this.S.mods(r.owner))) : 0; }
  /** where a town's public order is heading */ orderTarget(region: string) { const r = this.S.state.regions[region]; return r ? Math.round(orderTarget(this.S, r, this.S.mods(r.owner))) : 0; }
  /** research points a month */ researchRate(f: FactionId = this.S.player) { return researchRate(this.S, f); }
  /** 0..1 chance an agent pulls it off */ agentOdds(char: string, action: AgentAction, region?: string, army?: string) { const st = this.S.state, c = st.chars[char]; return c ? agentOdds(this.S, c, action, region ? st.regions[region] : undefined, army ? st.armies[army] : undefined) : 0; }
  /** defenders of a town, walls included, comparable with armyStrength */ townStrength(region: string) { return this.S.state.regions[region] ? Math.round(this.S.townStrength(region)) : 0; }

  private flush(): SimEvent[] { const e = this.S.ev; this.S.ev = []; this.S.visDirty = true; this.S.state.rngState = this.S.rng.s; return e; }
  advance(): SimEvent[] { this.S.ev = []; advance(this.S); return this.flush(); }
  issue(cmd: Command): CmdResult {
    const S = this.S, st = S.state; S.ev = []; let r: R;
    if (RESOLVERS.has(cmd.t)) r = this.resolve(cmd); else if (st.victory === 'defeat') r = no('You have died. Try a new wagon.'); else if (st.pending.length) r = no('Something needs an answer first.'); else if (st.current !== st.player) r = no('It is not your turn. Patience, pioneer.'); else r = this.act(cmd);
    if (r.ok) factionCheck(S); return { ok: r.ok, ...(r.reason ? { reason: r.reason } : {}), ...(r.text ? { text: r.text } : {}), events: this.flush() };
  }

  /* ───────── answers to pendings ───────── */
  private resolve(cmd: Command): R {
    const S = this.S, st = S.state, p = st.pending[0], me = st.player, want = { resolveBattle: 'battle', battleResult: 'battle', choose: 'event', answerOffer: 'offer', captured: 'captured', epitaph: 'epitaph' }[cmd.t as 'choose']; if (!p) return no('Nothing is waiting on you.'); if (p.kind !== want) return no('That is the answer to a different question.'); st.pending.shift();
    if (p.kind === 'battle') { if (cmd.t === 'battleResult') { applyBattle(S, p.setup, cmd.result); return OK; } if (cmd.t === 'resolveBattle' && cmd.mode === 'retreat' && p.canRetreat) return { ok: true, text: playerRetreat(S, p.setup) }; applyBattle(S, p.setup, autoResolve(p.setup)); return OK; }
    if (p.kind === 'event' && cmd.t === 'choose') {
      const def = getEvent(p.event.def); if (!def) return { ok: true, text: 'The moment passes.' }; const a = p.event.army ? st.armies[p.event.army] : undefined, r = resolveChoice(st, { army: a ?? null, region: p.event.region ?? null }, def, cmd.index, cmd.score, S.rng), at = a?.pos ?? S.rpos(p.event.region && REGION[p.event.region] ? p.event.region : FACTION[me].capital);
      for (const d of r.deaths) { st.pending.push({ kind: 'epitaph', name: d.name, cause: d.cause, at: { x: at.x, z: at.z } }); S.stat('partyDeaths'); } S.log('event', `${p.event.title}: ${r.text}`, at, me); return { ok: true, text: [r.text, ...r.notes].join('\n') };
    }
    if (p.kind === 'offer' && cmd.t === 'answerOffer') {
      const d = FACTION[p.from]; if (!cmd.accept) { S.incident(p.from, me, -4, 'Turned us down', 8); return { ok: true, text: S.rng.pick(d.lines.refuse) }; }
      if ((p.offer.ask ?? 0) > S.f(me).scrip) return { ok: true, text: 'You agreed, then patted your pockets. The deal is off.' }; if (!S.f(p.from).alive) return { ok: true, text: 'They stopped existing while you were thinking.' }; enact(S, p.from, me, p.offer); return { ok: true, text: S.rng.pick(d.lines.accept) };
    }
    if (p.kind === 'captured' && cmd.t === 'captured') { if (st.regions[p.region].owner !== me) return { ok: true, text: 'It has already changed hands again.' }; const text = settle(S, p.region, cmd.option); S.log('city', text, S.rpos(p.region), me); return { ok: true, text }; }
    if (p.kind === 'epitaph' && cmd.t === 'epitaph') { const at = { x: p.at.x + S.rng.range(-.8, .8), z: p.at.z + S.rng.range(-.8, .8) }; st.tombstones.push({ ...at, name: p.name, epitaph: String(cmd.text ?? '').slice(0, 140) || 'Here lies somebody who was here.', turn: st.turn }); S.emit({ t: 'tombstone', at }); return OK; } return OK;
  }

  /* ───────── orders ───────── */
  private act(cmd: Command): R {
    const S = this.S, st = S.state, me = st.player, my = S.f(me), army = (id: string) => { const a = st.armies[id]; return a?.faction === me ? a : null; }, town = (id: string) => { const r = st.regions[id]; return r?.owner === me ? r : null; };
    const go = (a: Army, g: Goal): R => { if (a.inside) { const b = S.besieger(a.inside); if (b && !(g.kind === 'attack' && g.id === b.id)) return no(`${b.name} has the town surrounded. Fight your way out by attacking them.`); } a.path = null; const r = march(S, a, g); return r.ok ? OK : no(r.reason ?? 'They will not go there.'); }, NOT = no('That army does not answer to you.'), HOME = no('You do not run that town.');
    switch (cmd.t) {
      case 'move': { const a = army(cmd.army); if (!a) return NOT; if (!Number.isFinite(cmd.to.x) || !Number.isFinite(cmd.to.z) || cmd.to.x < 0 || cmd.to.z < 0 || cmd.to.x >= 240 || cmd.to.z >= 192) return no('That is off the edge of the map. There may be dragons, or Nebraska.'); const g = goalAt(S, a, cmd.to); return g.kind === 'none' ? no(g.reason) : go(a, g); }
      case 'attack': { const a = army(cmd.army), t = st.armies[cmd.target]; if (!a) return NOT; if (!t || t === a) return no('They were just here a second ago.'); if (!S.atWar(t.faction, me) || S.friends(t.faction, me)) return no(`You are not at war with ${FACTION[t.faction].short}.`); return go(a, t.inside ? { kind: 'siege', id: t.inside } : { kind: 'attack', id: t.id }); }
      case 'siege': { const a = army(cmd.army), r = st.regions[cmd.region]; if (!a) return NOT; if (!r) return no('No such town.'); if (r.owner === me) return no('You already own it. Going in shouting will only confuse people.'); if (!S.atWar(r.owner, me) || S.friends(r.owner, me)) return no(`You are not at war with ${FACTION[r.owner].short}.`); return go(a, { kind: 'siege', id: r.id, mode: cmd.assault ? 'assault' : 'surround' }); }
      case 'enter': { const a = army(cmd.army), r = st.regions[cmd.region]; if (!a) return NOT; if (r?.owner !== me) return HOME; if (S.besieger(r.id)) return no('The town is surrounded. Deal with the people surrounding it.'); return go(a, { kind: 'enter', id: r.id }); }
      case 'leave': { const a = army(cmd.army); if (!a) return NOT; if (!a.inside) return no('They are already outside.'); if (S.besieger(a.inside)) return no('The town is surrounded. Attack the besiegers to get out.'); const from = { ...a.pos }, to = S.spot(a.pos, 2.4, Math.PI * .25); a.inside = null; a.pos = to; a.mp = Math.max(0, a.mp - 1); S.emit({ t: 'armyMove', army: a.id, path: [from, { ...to }], faction: me }); return OK; }
      case 'stance': { const a = army(cmd.army); if (!a) return NOT; if (STANCE_MP[cmd.stance] == null) return no('Nobody knows that dance.'); const k = a.mpMax > 0 ? Math.min(1, a.mp / a.mpMax) : 0; a.stance = cmd.stance; a.mpMax = S.mpMaxOf(a); a.mp = k * a.mpMax; a.path = null; return OK; }
      case 'recruit': { const r = town(cmd.region); if (!r) return HOME; const o = recruitable(S, r.id).find(x => x.def.id === cmd.unit); if (!o) return no('Nobody by that description around here.'); if (!o.ok) return no(o.reason!); my.scrip -= o.cost; r.recruit.push({ unit: o.def.id, turns: o.turns }); return OK; }
      case 'cancelRecruit': { const r = town(cmd.region); if (!r) return HOME; const q = r.recruit.splice(cmd.index, 1)[0]; if (!q) return no('That line is already empty.'); my.scrip += Math.round(UNIT[q.unit].cost * Math.max(.5, 1 + (S.mods(me).recruitCostPct ?? 0)) * .9); return OK; }
      case 'takeGarrison': case 'leaveGarrison': {
        const r = town(cmd.region), a = army(cmd.army); if (!r) return HOME; if (!a) return NOT; if (a.inside !== r.id && dist(a.pos, S.rpos(r.id)) > 2.8) return no('The army needs to be in town for that.'); const take = cmd.t === 'takeGarrison', from = take ? r.garrison : a.units, to = take ? a.units : r.garrison, sel = from.filter(u => cmd.uids.includes(u.uid)); if (!sel.length) return no('Nobody selected.');
        if (take && sel.some(militia)) { if (sel.every(militia)) return no('Those are local militia. They signed up for weekends only.'); sel.splice(0, sel.length, ...sel.filter(u => !militia(u))); } if (to.length + sel.length > (take ? MAX_UNITS : GARRISON_CAP)) return no(take ? `An army tops out at ${MAX_UNITS} units.` : 'The town has run out of guest rooms.'); if (!take && sel.length >= a.units.length) return no('Somebody has to stay with the army. Leave at least one unit.');
        for (const u of sel) { from.splice(from.indexOf(u), 1); to.push(u); } a.mpMax = S.mpMaxOf(a); a.mp = Math.min(a.mp, a.mpMax); return OK;
      }
      case 'disband': { const a = army(cmd.army); if (!a) return NOT; const i = a.units.findIndex(u => u.uid === cmd.uid); if (i < 0) return no('They already left.'); if (a.units.length === 1) { if (a.hasParty) return no('You cannot disband the Wagon Party. They would just follow you home.'); const g = a.general ? st.chars[a.general] : null; if (g) { delete st.chars[g.id]; my.pool.unshift(g); } a.units = []; S.removeArmy(a, 'disbanded'); return OK; } const u = a.units.splice(i, 1)[0], r = S.regionAt(a.pos.x, a.pos.z); if (r && st.regions[r].owner === me) st.regions[r].pop += UNIT[u.def].count / 1000; a.mpMax = S.mpMaxOf(a); return { ok: true, text: `${UNIT[u.def].name} hand in their gear and most of their dignity.` }; }
      case 'merge': { const a = army(cmd.from), b = army(cmd.to); if (!a || !b) return NOT; return merge(S, a.id, b.id, cmd.uids); }
      case 'split': { const a = army(cmd.army); if (!a) return NOT; const sel = a.units.filter(u => cmd.uids.includes(u.uid)); if (!sel.length || sel.length >= a.units.length) return no('Pick some units, but not all of them.'); if (S.armiesOf(me).length >= S.maxArmies(me)) return no(`You can only run ${S.maxArmies(me)} armies. More towns, more armies.`); const g = cmd.general ? my.pool.find(c => c.id === cmd.general) : null; if (cmd.general && !g) return no('They took a job somewhere with dental.'); if (g) { const cost = 300 + 150 * g.level; if (my.scrip < cost) return no(`Needs ${cost} scrip.`); my.scrip -= cost; my.pool.splice(my.pool.indexOf(g), 1); } a.units = a.units.filter(u => !sel.includes(u)); S.army(me, a.inside ? a.pos : S.spot(a.pos, 1.7), sel, g ?? null, { inside: a.inside, supplies: a.supplies, morale: a.morale, mp: Math.min(a.mp, 6) }); a.mpMax = S.mpMaxOf(a); return OK; }
      case 'hire': { const r = hire(S, me, cmd.region, cmd.char); if (r.army) { r.army.mp *= .5; S.log('army', `${st.chars[r.army.general!].name} takes command of ${r.army.name}. One unit, big plans.`, r.army.pos, me); } return r.ok ? OK : no(r.reason!); }
      case 'build': { const r = town(cmd.region); if (!r) return HOME; const o = buildable(S, r.id).find(x => x.chain === cmd.chain); if (!o) return no('That is as good as it gets.'); if (!o.ok) return no(o.reason!); my.scrip -= o.cost; r.queue = { chain: o.chain, turns: o.turns }; return { ok: true, text: `Ground broken on ${levelName(o.chain, o.level, me)}.` }; }
      case 'cancelBuild': { const r = town(cmd.region); if (!r) return HOME; if (!r.queue) return no('Nobody is building anything there.'); const L = CHAIN[r.queue.chain].levels[r.buildings[r.queue.chain] ?? 0]; my.scrip += Math.round((L?.cost ?? 0) * Math.max(.4, 1 + (S.mods(me).buildCostPct ?? 0)) * .75); r.queue = null; return OK; }
      case 'demolish': { const r = town(cmd.region); if (!r) return HOME; const l = r.buildings[cmd.chain]; if (!l) return no('There is nothing there to knock down.'); if (cmd.chain === 'main') return no('You cannot demolish the town. That is what other factions are for.'); if (r.queue?.chain === cmd.chain) return no('It is still under construction. Cancel that first.'); my.scrip += Math.round(CHAIN[cmd.chain].levels[l - 1].cost * .3); delete r.buildings[cmd.chain]; return OK; }
      case 'tax': { const r = town(cmd.region); if (!r) return HOME; if (![0, 1, 2, 3].includes(cmd.level)) return no('Taxes only go so high. Physically.'); r.tax = cmd.level; return OK; }
      case 'research': { if (!TECH[cmd.tech]) return no('Nobody has thought of that yet.'); if (!techOk(S, me, cmd.tech)) return no(my.techs.includes(cmd.tech) ? 'You already know that.' : 'You need to learn the boring part first.'); my.research = { id: cmd.tech, progress: my.research?.progress ?? 0 }; return OK; }
      case 'diplo': return this.diplo(cmd.to, cmd.offer);
      case 'power': return power(S, me, cmd.id, { region: cmd.region, army: cmd.army, faction: cmd.faction });
      case 'hireAgent': return hireAgent(S, me, cmd.region);
      case 'moveAgent': return st.chars[cmd.char]?.faction === me ? moveAgent(S, cmd.char, cmd.to) : no('That one works for somebody else.');
      case 'agent': return st.chars[cmd.char]?.faction === me ? agentAct(S, cmd.char, cmd.action, cmd.region, cmd.army) : no('That one works for somebody else.');
      case 'skill': { const c = st.chars[cmd.char], k = SKILL[cmd.skill]; if (c?.faction !== me || !k) return no('No such person, or no such talent.'); if (c.skillPoints < 1) return no('Nothing left to learn until the next level.'); if (c.skills.filter(s => s === k.id).length >= k.max) return no('They cannot get any better at that. They have tried.'); c.skillPoints--; c.skills.push(k.id); for (const a of S.armiesOf(me)) if (a.general === c.id) { const f = a.mp / Math.max(1, a.mpMax); a.mpMax = S.mpMaxOf(a); a.mp = f * a.mpMax; } return OK; }
      default: return no('Nobody knows how to do that.');
    }
  }
  private diplo(to: FactionId, raw: DiploOffer): R {
    const S = this.S, st = S.state, me = st.player, d = FACTION[to], pos = (v: number | undefined) => Number.isFinite(v) && v! > 0 ? Math.floor(v!) : undefined, o: DiploOffer = { propose: raw.propose, ...(pos(raw.give) ? { give: pos(raw.give) } : {}), ...(pos(raw.ask) ? { ask: pos(raw.ask) } : {}), ...(raw.target ? { target: raw.target } : {}) }; if (!d || to === me) return no('Talking to yourself again.'); if (to === 'wild') return no('The raccoons have no embassy.'); if (!S.f(to).alive) return no('They no longer exist, which complicates things.');
    if (o.propose === 'war') { const r = declareWar(S, me, to); return r.ok ? { ok: true, text: S.rng.pick(d.lines.war) } : no(r.reason!); } if (o.propose === 'gift' && !o.give) return no('An empty box is not a gift.'); if ((o.give ?? 0) > S.f(me).scrip) return no('You cannot afford that offer.');
    const key = `asked:${to}:${o.propose}`; if (Number(st.flags[key] ?? 0) === st.turn && o.propose !== 'gift') return no(`${d.short} already answered that this month. Try again next month, with better snacks.`); const v = evaluate(S, to, o); if (v.score > 0) { enact(S, me, to, o); return { ok: true, text: S.rng.pick(d.lines.accept) }; } st.flags[key] = st.turn; return { ok: false, reason: v.reasons[0]?.replace(/^[+−] /, ''), text: S.rng.pick(d.lines.refuse) };
  }
}
