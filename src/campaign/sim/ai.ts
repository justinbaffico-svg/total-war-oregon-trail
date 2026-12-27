/** Faction brains. No cheating beyond reading the map and, on harder settings, better tax accountants. */
import type { Army, ChainId, DiploOffer, FactionId, RegionState, UnitCat, UnitDef } from '@/core/types';
import { clamp } from '@/core/math';
import { FACTION } from '@/data/factions';
import { REGION, REGIONS, REGION_INDEX } from '@/data/regions';
import { SKILLS } from '@/data/techs';
import { UNIT } from '@/data/units';
import { GARRISON_CAP, MAX_UNITS, militia, type Core } from './core';
import { buildable, hireCost, recruitable, report, techsOpen, total } from './economy';
import { estimate } from './combat';
import { march } from './movement';
import { borders, declareWar, enact, evaluate, facPower, majors, warsOf } from './diplomacy';
import { agentAct, agentsOf, hireAgent, mellowed, moveAgent, power } from './intrigue';
import { cellOf, dist } from './nav';
import { GEESE_NAMES } from './flavor';

const WANT: Record<UnitCat, number> = { infantry: .32, spear: .2, ranged: .22, cavalry: .14, monster: .07, siege: .06, support: .04 };
/** hire a general from the pool; shared with the player's command */
export function hire(S: Core, f: FactionId, region: string, id: string): { ok: boolean; reason?: string; army?: Army } {
  const s = S.f(f), i = s.pool.findIndex(c => c.id === id), r = S.state.regions[region]; if (i < 0) return { ok: false, reason: 'They took a job somewhere with dental.' }; if (!r || r.owner !== f) return { ok: false, reason: 'You do not run that town.' }; if (S.besieger(region)) return { ok: false, reason: 'Interviews are on hold during the siege.' };
  if (S.armiesOf(f).length >= S.maxArmies(f)) return { ok: false, reason: `You can only run ${S.maxArmies(f)} armies. More towns, more armies.` }; const c = s.pool[i], cost = hireCost(c.level); if (s.scrip < cost) return { ok: false, reason: `Needs ${cost} scrip.` }; s.scrip -= cost; s.pool.splice(i, 1); const a = S.army(f, S.rpos(region), [S.unit(S.militiaType(f))], c, { inside: region }); return { ok: true, army: a };
}
/** income minus outgoings if everybody were home */
const net = (S: Core, f: FactionId) => total(report(S, f).income);

export function manage(S: Core, f: FactionId) {
  const s = S.f(f), d = FACTION[f], st = S.state, rs = S.regionsOf(f); if (f === 'wild' || !s.alive) return; const minor = !d.playable, cash = net(S, f), wars = warsOf(S, f), armies = S.armiesOf(f);
  if (!s.research) { const open = techsOpen(S, f); if (open.length) { const w = { war: .5 + d.ai.aggression, civic: .6 + d.ai.greed * .6, trail: .5 + d.ai.expansion * .4 }; s.research = { id: S.rng.weighted(open, t => w[t.branch] / t.tier).id, progress: 0 }; } }
  for (const r of rs) r.tax = r.order < 34 ? (r.order < 24 ? 0 : 1) : f === 'bigsky' || f === 'chaz' ? (cash < 0 ? 2 : 1) : cash < -50 && r.order > 70 ? 3 : 2;
  for (const a of armies) { const g = a.general ? st.chars[a.general] : null; while (g && g.skillPoints > 0) { const open = SKILLS.filter(k => !k.agent && g.skills.filter(x => x === k.id).length < k.max); if (!open.length) break; g.skills.push(S.rng.pick(open).id); g.skillPoints--; } }
  // front line: towns near something hostile
  const heat = new Map(rs.map(r => { let h = 0; for (const j of S.nav.neighbors[REGION_INDEX[r.id]]) { const o = st.regions[REGIONS[j].id].owner; if (o !== f) h += o === 'wild' ? .5 : S.atWar(o, f) ? 3 : .8; } return [r.id, h] as const; }));
  // build
  const reserve = wars.length ? 900 : 350; for (const r of [...rs].sort((a, b) => (b.buildings.main ?? 1) - (a.buildings.main ?? 1))) { if (s.scrip < 500 + reserve) break; const opt = buildable(S, r.id).filter(o => o.ok && s.scrip - o.cost > reserve * (minor ? .5 : 1)); if (!opt.length || !S.rng.chance(minor ? .35 : .75)) continue; const w = (c: ChainId, l: number) => buildWant(S, f, r, c, l, cash, heat.get(r.id) ?? 0) ; const best = opt.map(o => ({ o, v: w(o.chain, o.level) / Math.pow(o.cost, .55) * S.rng.range(.7, 1.3) })).sort((a, b) => b.v - a.v)[0]; if (best.v > .012) { s.scrip -= best.o.cost; r.queue = { chain: best.o.chain, turns: best.o.turns }; } }
  // armies: hire, then recruit where someone can pick the units up
  const want = Math.min(S.maxArmies(f), minor ? 1 + (rs.length > 4 ? 1 : 0) : 1 + Math.floor(rs.length / 4) + (wars.length ? 1 : 0)); if (armies.filter(a => !a.horde).length < want && s.pool.length && cash > 150 && s.scrip > hireCost(s.pool[0].level) + 300) { const cand = rs.filter(r => !S.besieger(r.id) && r.order > 30).sort((a, b) => (b.buildings.barracks ?? 0) * 2 + b.garrison.length * .4 + (heat.get(b.id) ?? 0) * .3 - (a.buildings.barracks ?? 0) * 2 - a.garrison.length * .4 - (heat.get(a.id) ?? 0) * .3); if (cand[0]) hire(S, f, cand[0].id, s.pool[0].id); }
  const floor = -s.scrip / 14; let budget = cash - floor - (minor ? 80 : 0); const spots = rs.filter(r => !S.besieger(r.id)).map(r => { let v = (heat.get(r.id) ?? 0) * .3 + (r.buildings.barracks ?? 0) + (r.buildings.range ?? 0) * .7 + (r.buildings.garage ?? 0) * .7; for (const a of S.armiesOf(f)) if (a.units.length < 13) { const c = S.nav.field(REGION_INDEX[r.id])[S.nav.nearestPassable(cellOf(a.pos.x, a.pos.z))]; if (a.inside === r.id) v += 4; else if (c < a.mpMax * 1.2) v += 1.6; } return { r, v }; }).sort((a, b) => b.v - a.v);
  for (const { r } of spots.slice(0, 4)) { let guard = 0; while (guard++ < 3 && budget > 25 && s.scrip > (minor ? 500 : 280) && r.garrison.length + r.recruit.length < Math.min(GARRISON_CAP, 9)) { const opts = recruitable(S, r.id).filter(o => o.ok && o.def.upkeep < budget + 10); if (!opts.length) break; const def = chooseUnit(S, f, r, opts.map(o => o.def)), o = opts.find(x => x.def === def)!; s.scrip -= o.cost; budget -= def.upkeep; r.recruit.push({ unit: def.id, turns: o.turns }); } }
  // garrisons nobody needs
  if (cash < -200 && s.scrip < 600) { for (const r of rs) { const i = r.garrison.findIndex(u => !militia(u)); if (i >= 0 && (heat.get(r.id) ?? 0) < 2) { r.garrison.splice(i, 1); break; } } }
}
function chooseUnit(S: Core, f: FactionId, r: RegionState, defs: UnitDef[]): UnitDef {
  const have: Partial<Record<UnitCat, number>> = {}; let n = 1; const near = S.armiesOf(f).filter(a => dist(a.pos, S.rpos(r.id)) < 20); for (const u of [...near.flatMap(a => a.units), ...r.garrison, ...r.recruit.map(q => ({ def: q.unit }))]) { const c = UNIT[u.def].cat; have[c] = (have[c] ?? 0) + 1; n++; }
  return S.rng.weighted(defs, d => Math.max(.02, WANT[d.cat] - (have[d.cat] ?? 0) / n * .8) * Math.pow(d.cost, .7) * (d.cat === 'siege' && (have.siege ?? 0) >= 2 ? .1 : 1));
}
function buildWant(S: Core, f: FactionId, r: RegionState, c: ChainId, l: number, cash: number, heat: number): number {
  const d = FACTION[f], s = S.f(f), foodBad = s.food < 250 ? 2.2 : 1, cap = d.capital === r.id; const m = r.buildings.main ?? 1;
  switch (c) { case 'main': return 2.4 + (r.pop > 30 ? .6 : 0); case 'market': return 2.2 * (1 + d.ai.greed * .5) * (cash < 300 ? 1.4 : 1); case 'farm': return 1.1 * foodBad; case 'culture': return r.order < 50 ? 2.6 : 1; case 'barracks': return m >= 3 || cap ? (l === 1 ? 2 : 1.9) : .5; case 'range': return m >= 3 || cap ? 1.5 : .3; case 'garage': return m >= 3 || cap ? 1.7 : .3; case 'workshop': return m >= 3 || cap ? 1.6 : .15; case 'library': return m >= 2 ? 1 : .3; case 'walls': return .35 + heat * .16; case 'special': return m >= 3 ? 1 : .3; }
  return .5;
}

/* ───────── foreign affairs ───────── */
export function foreign(S: Core, f: FactionId) {
  const st = S.state, d = FACTION[f], p = st.player; if (f === 'wild' || f === 'burners' || !S.f(f).alive || !S.regionsOf(f).length) return; const all = majors(S).filter(o => o !== f), wars = warsOf(S, f), mine = facPower(S, f);
  const offer = (o: FactionId, x: DiploOffer, line?: string) => { if (o === p) { if (st.pending.length || Number(st.flags['ask:' + f] ?? 0) > st.turn || Number(st.flags.askAny ?? 0) > st.turn) return false; st.flags['ask:' + f] = st.turn + 9; st.flags.askAny = st.turn + 4; st.pending.push({ kind: 'offer', from: f, offer: x, line: line ?? S.rng.pick(d.lines.greet) }); return true; } if (evaluate(S, o, x, f).score > 0) { enact(S, f, o, x); return true; } return false; };
  for (const o of wars) { if (o === 'burners') continue; const r = S.rel(f, o), age = st.turn - r.since, k = mine / Math.max(1, facPower(S, o)), tired = (k < .7 ? .35 : 0) + (age > 10 ? .15 : 0) + (wars.length > 1 ? .12 : 0) + (borders(S, f, o) === 0 ? .12 : 0); if (age > 4 && S.rng.chance(tired * (.5 + d.ai.diplomacy))) { const give = k < .5 && S.f(f).scrip > 800 ? Math.round(S.f(f).scrip * .3 / 50) * 50 : 0; if (offer(o, { propose: 'peace', ...(give ? { give } : {}) }, S.rng.pick(d.lines.peace))) return; } }
  if (S.rng.chance(.24 + d.ai.diplomacy * .2)) { const o = all.includes(p) && S.rng.chance(.3) ? p : S.rng.pick(all.length ? all : [f]); if (o !== f && !S.atWar(f, o)) { const r = S.rel(f, o); if (!r.trade && r.score > -5) { if (offer(o, { propose: 'trade' })) return; } else if (r.treaty === 'peace' && r.score > 14) { if (offer(o, { propose: 'nap' })) return; } else if (!S.friends(f, o) && r.score > 42) { if (offer(o, { propose: 'alliance' })) return; } else if (S.friends(f, o) && wars.length && S.rng.chance(.4)) { const t = wars.find(w => !S.atWar(w, o) && !S.friends(w, o)); if (t && offer(o, { propose: 'joinWar', target: t, give: S.f(f).scrip > 1500 ? 400 : 0 })) return; } } }
  // war: rarely, against someone hated, near and beatable
  const target = Math.max(0, st.turn - 5) * .02, aggr = d.ai.aggression + (d.playable ? (st.difficulty - 1) * .08 : 0), hot = wars.filter(w => borders(S, f, w)).length; if (hot >= (aggr > .6 ? 2 : 1) || st.turn < 7 || !S.armiesOf(f).length) return;
  const easy = S.regionsOf(f).some(r => S.nav.neighbors[REGION_INDEX[r.id]].some(j => st.regions[REGIONS[j].id].owner === 'wild')); if (!S.rng.chance(Math.min(.3, target) * (.35 + aggr) * (d.playable ? 1 : .3) * (easy ? .5 : 1.25))) return;
  let best: FactionId | null = null, bs = .3; for (const o of all) { if (S.atWar(f, o) || S.friends(f, o)) continue; const r = S.rel(f, o), b = borders(S, f, o); if (!b || r.truceUntil > st.turn || r.treaty === 'nap') continue; const k = mine / Math.max(1, facPower(S, o)), big = S.regionsOf(o).length; if (k < 1.05 - aggr * .2 && big < 14) continue; const v = clamp(k - 1, -.3, 1.2) * .5 - r.score / 90 + Math.min(4, b) * .06 + (big > 13 ? .5 : 0) + (r.trade ? -.25 : 0) + (o === p ? (st.difficulty - 1) * .12 : 0) + S.rng.range(-.15, .15); if (v > bs) { bs = v; best = o; } } if (best) declareWar(S, f, best);
}
export function schemes(S: Core, f: FactionId) {
  const st = S.state, s = S.f(f), d = FACTION[f]; if (!d.playable || !s.alive) return; const wars = warsOf(S, f).filter(o => S.regionsOf(o).length), foe = wars.sort((a, b) => borders(S, f, b) - borders(S, f, a))[0];
  for (const p of d.powers) { if ((s.powers[p.id] ?? 0) > st.turn || s.clout < p.clout + 5 || !S.rng.chance(.5)) continue; const arms = S.armiesOf(f), near = (n: FactionId) => S.regionsOf(n).filter(r => S.nav.neighbors[REGION_INDEX[r.id]].some(j => st.regions[REGIONS[j].id].owner === f)).sort((a, b) => a.order - b.order)[0];
    switch (p.id) {
      case 'potluck': if (arms.some(a => a.supplies < 45)) power(S, f, p.id, {}); break; case 'missionaries': case 'review': if (foe) { const r = near(foe); if (r) power(S, f, p.id, { region: r.id }); } break; case 'assembly': if (s.meter < 35) power(S, f, p.id, {}); break; case 'strike': case 'hoa': case 'hotbox': if (foe) power(S, f, p.id, { faction: foe }); break;
      case 'costco': { const r = S.regionsOf(f).filter(x => x.queue && x.queue.turns >= 2).sort((a, b) => b.queue!.turns - a.queue!.turns)[0]; if (r) power(S, f, p.id, { region: r.id }); break; } case 'coffee': { const a = arms.find(x => x.units.length > 5 && wars.length); if (a) st.flags['shot:' + f] = st.turn; break; } case 'raise': if (s.meter > 35 || s.scrip < 500) power(S, f, p.id, {}); break; case 'acquihire': if (foe) power(S, f, p.id, {}); break; case 'posted': if (foe) power(S, f, p.id, {}); break;
      case 'hunkerdown': if (S.regionsOf(f).some(r => S.besieger(r.id))) power(S, f, p.id, {}); break; case 'powderday': if (foe && arms.length) power(S, f, p.id, {}); break; case 'double': if (s.scrip > 2600 && S.rng.chance(.3)) power(S, f, p.id, {}); break; case 'comp': { const o = majors(S).filter(x => x !== f && !S.atWar(x, f) && borders(S, f, x)).sort((a, b) => S.rel(a, f).score - S.rel(b, f).score)[0]; if (o) power(S, f, p.id, { faction: o }); break; }
    } }
  const ag = agentsOf(S, f); if (!ag.length) { if (st.turn > 5 && s.scrip > 2000 && s.clout > 30 && S.rng.chance(.08)) { const r = S.regionsOf(f)[0]; if (r) hireAgent(S, f, r.id); } return; }
  for (const c of ag) { if (!c.pos || s.clout < 16 || !S.rng.chance(.4)) continue; const rivals = foe ? [foe] : majors(S).filter(o => o !== f && S.rel(f, o).score < -15 && !S.friends(f, o)); let best: RegionState | null = null, bd = 60; for (const o of rivals) for (const r of S.regionsOf(o)) { const x = dist(S.rpos(r.id), c.pos); if (x < bd) { bd = x; best = r; } } if (!best) continue; if (dist(c.pos, S.rpos(best.id)) > 3) moveAgent(S, c.id, S.rpos(best.id)); if (dist(c.pos, S.rpos(best.id)) <= 3) { const boss = S.insideOf(best.id).some(a => a.general); agentAct(S, c.id, boss && wars.length && S.rng.chance(.25) ? 'assassinate' : S.rng.pick(['sabotage', 'convert', 'convert', 'spy']), best.id); } }
}

/* ───────── armies ───────── */
export function think(S: Core, a: Army) {
  const st = S.state, f = a.faction; if (f === 'wild') return roam(S, a); if (a.horde) return rampage(S, a); if (!st.armies[a.id] || !a.units.length) return; gather(S, a); if (a.mp < .5 && !a.sieging) return;
  const d = FACTION[f], me = S.armyStrength(a), minor = !d.playable, C = S.nav.nearestPassable(cellOf(a.pos.x, a.pos.z)), cost = (r: string) => S.nav.field(REGION_INDEX[r])[C], full = a.units.reduce((s, u) => s + u.count / UNIT[u.def].count, 0) / a.units.length, foes = Object.values(st.armies).filter(o => o.units.length && S.atWar(o.faction, f) && !S.friends(o.faction, f) && o.stance !== 'ambush' && !mellowed(S, f, o.faction)); if (a.stance !== 'normal') { a.stance = 'normal'; }
  // finish the siege in hand
  if (a.sieging) { const r = st.regions[a.sieging]; if (!S.atWar(r.owner, f) || mellowed(S, f, r.owner)) a.sieging = null; else { const odds = estimate(S, { att: a, region: r.id }), relief = foes.filter(o => !o.inside && dist(o.pos, a.pos) < 9).reduce((s, o) => s + S.armyStrength(o), 0); if (odds > .58 - d.ai.aggression * .12) { march(S, a, { kind: 'siege', id: r.id, mode: 'assault' }); return; } if (relief < me * 1.1 && a.supplies > 15 && a.siegeTurns < 7 && odds > .08) return; a.sieging = null; a.mp = Math.max(a.mp, 4); } }
  const rs = S.regionsOf(f), goHome = () => { const h = S.nearestOwn(a.pos, f); if (h && a.inside !== h) march(S, a, { kind: 'enter', id: h }); };
  // somebody nearby needs hitting
  let prey: Army | null = null, ps = 0; for (const o of foes) { if (o.inside) continue; const x = dist(o.pos, a.pos); if (x > a.mp * 1.8) continue; const k = me / Math.max(1, S.armyStrength(o)), land = S.ownerAt(o.pos) === f; if (k < (land ? 1 : 1.2) - d.ai.aggression * .1) continue; const v = Math.min(3, k) * (land ? 1.7 : 1) * (o.sieging && st.regions[o.sieging].owner === f ? 2 : 1) * (o.faction === 'wild' ? .8 : 1) / (1 + x * .06); if (v > ps) { ps = v; prey = o; } }
  if (prey && ps > .95 && estimate(S, { att: a, def: prey }) > .5) { const res = march(S, a, { kind: 'attack', id: prey.id }); if (res.ok || !st.armies[a.id]) return; }
  // run from trouble
  const danger = foes.filter(o => !o.inside && dist(o.pos, a.pos) < 11).reduce((s, o) => s + S.armyStrength(o), 0); if (!a.inside && danger > me * 1.6) { goHome(); return; }
  // threatened towns
  let save = '', sv = 0; for (const r of rs) { const c = cost(r.id); if (c > a.mpMax * 2.2) continue; let t = 0; for (const o of foes) if (dist(o.pos, S.rpos(r.id)) < 9) t += S.armyStrength(o); if (!t) continue; const g = S.townStrength(r.id) - (a.inside === r.id ? me : 0); if (t < g * .8 || t > (g + me) * 1.7) continue; const v = (REGION[r.id].wealth / 100 + (r.buildings.main ?? 1)) / (1 + c / a.mpMax); if (v > sv) { sv = v; save = r.id; } } if (save) { if (a.inside !== save) march(S, a, { kind: 'enter', id: save }); return; }
  // catch breath
  const homeless = !rs.length; if (!homeless && (full < .62 || a.supplies < 22 || a.morale < 32 || (a.units.length < (minor ? 4 : 5)))) { if (a.inside) return; let b = '', bv = -1e9; for (const r of rs) { if (S.besieger(r.id)) continue; const v = r.garrison.filter(u => !militia(u)).length + (r.buildings.barracks ?? 0) - cost(r.id) * .35; if (v > bv) { bv = v; b = r.id; } } if (b) march(S, a, { kind: 'enter', id: b }); return; }
  // sit on a new conquest until it stops throwing things
  if (a.inside && st.turn - Number(st.flags['conq:' + a.inside] ?? -99) < 9 && st.regions[a.inside].order < 48 && S.rng.chance(.72)) return;
  // expansion
  if (!minor || rs.length < 5 || warsOf(S, f).length) { let best = '', bs = 0, room = clamp(1.25 - rs.length * .02, .7, 1.25); const claimed = new Set(S.armiesOf(f).filter(o => o !== a).map(o => String(st.flags['tgt:' + o.id] ?? '')));
    for (const r of REGIONS) { const t = st.regions[r.id]; if (S.friends(t.owner, f) || !S.atWar(t.owner, f) || mellowed(S, f, t.owner)) continue; const c = cost(r.id); if (c > a.mpMax * (homeless ? 6 : 3.4)) continue; let def = S.townStrength(r.id) + 60; for (const o of foes) if (!o.inside && o.faction === t.owner && dist(o.pos, S.rpos(r.id)) < 7) def += S.armyStrength(o) * .6; const k = me / def, need = t.owner === 'wild' ? 1.55 : 1.15 - d.ai.aggression * .15; if (k < need) continue; const adj = S.nav.neighbors[REGION_INDEX[r.id]].filter(j => st.regions[REGIONS[j].id].owner === f).length;
      let v = (r.wealth / 110 + r.size * .5 + (t.owner !== 'wild' ? .7 : 0) + Math.min(3, adj) * .45 + (d.startRegions.includes(r.id) ? 3 : 0)) * Math.min(2.2, k) / (.8 + c / a.mpMax) * room; if (t.owner === 'burners' && st.month !== 7) v *= .5; if (claimed.has(r.id)) v *= .3; if (st.flags['tgt:' + a.id] === r.id) v *= 1.35; if (minor) v *= .55; if (v > bs) { bs = v; best = r.id; } }
    const itch = homeless ? 0 : 1.15 - d.ai.expansion * .8; if (best && bs > itch && (homeless || S.rng.chance(.55 + d.ai.expansion * .4))) { st.flags['tgt:' + a.id] = best; march(S, a, { kind: 'siege', id: best }); if (st.flags['shot:' + f] === st.turn && st.armies[a.id] && a.mp < 2 && !st.pending.length && !a.inside) { delete st.flags['shot:' + f]; power(S, f, 'coffee', { army: a.id }); march(S, a, { kind: 'siege', id: best }); } return; } } delete st.flags['tgt:' + a.id];
  // tidy up: join small armies, stand somewhere useful
  if (homeless) return; const pal = S.armiesOf(f).find(o => o !== a && !o.horde && o.units.length + a.units.length <= MAX_UNITS && dist(o.pos, a.pos) < a.mp && (a.units.length < 5 || o.units.length < 5)); if (pal && !a.hasParty && pal.inside === null && !a.sieging) { march(S, a, { kind: 'merge', id: pal.id }); return; }
  let post = '', pv = -1e9; for (const r of rs) { if (S.insideOf(r.id).some(o => o !== a)) continue; let h = 0; for (const j of S.nav.neighbors[REGION_INDEX[r.id]]) { const o = st.regions[REGIONS[j].id].owner; if (o !== f) h += S.atWar(o, f) && o !== 'wild' ? 3 : o === 'wild' ? .4 : S.rel(f, o).score < -20 ? 1.2 : .5; } const v = h + (r.buildings.barracks ?? 0) * .8 + r.garrison.filter(u => !militia(u)).length * .35 * (a.units.length < 11 ? 1 : 0) - cost(r.id) * .09 + (r.order < 35 ? 1.5 : 0); if (v > pv) { pv = v; post = r.id; } } if (post && a.inside !== post) march(S, a, { kind: 'enter', id: post });
}
/** pick up volunteers from the town the army is sleeping in */
function gather(S: Core, a: Army) {
  if (!a.inside) return; const r = S.state.regions[a.inside]; if (r.owner !== a.faction) return; const spare = r.garrison.filter(u => !militia(u)).sort((x, y) => S.unitPower(y) - S.unitPower(x)); for (const u of spare) { if (a.units.length >= MAX_UNITS) { const w = a.units.slice(1).filter(x => S.unitPower(x) < S.unitPower(u) * .5).sort((x, y) => S.unitPower(x) - S.unitPower(y))[0]; if (!w) break; a.units.splice(a.units.indexOf(w), 1); } r.garrison.splice(r.garrison.indexOf(u), 1); a.units.push(u); } a.mpMax = S.mpMaxOf(a);
}
/** raccoons, geese, and town-hall attendees */
function roam(S: Core, a: Army) {
  const st = S.state, src = String(st.flags['rebel:' + a.id] ?? ''), geese = a.units[0]?.def === 'geese', me = S.armyStrength(a); if (a.sieging) { if (st.regions[a.sieging].owner === 'wild' || a.siegeTurns > 5) { a.sieging = null; S.removeArmy(a, 'disbanded'); return; } march(S, a, { kind: 'siege', id: a.sieging, mode: 'assault' }); return; }
  if (src && st.regions[src].owner !== 'wild') { march(S, a, { kind: 'siege', id: src }); return; } if (src && st.regions[src].owner === 'wild') { S.removeArmy(a, 'disbanded'); st.regions[src].garrison.push(...a.units.slice(0, 3)); return; }
  const o = Object.values(st.armies).filter(x => x.faction !== 'wild' && !x.inside && dist(x.pos, a.pos) < 8 && S.armyStrength(x) < me * .9)[0]; if (o && S.rng.chance(.5)) { march(S, a, { kind: 'attack', id: o.id }); return; } if (S.rng.chance(geese ? .1 : .06)) { S.removeArmy(a, 'disbanded'); return; } if (S.rng.chance(.7)) march(S, a, { kind: 'move', to: S.spot(a.pos, S.rng.range(3, 9)) });
}
function rampage(S: Core, a: Army) {
  const st = S.state, me = S.armyStrength(a), C = S.nav.nearestPassable(cellOf(a.pos.x, a.pos.z)); const foe = Object.values(st.armies).filter(o => !o.inside && !S.friends(o.faction, 'burners') && o.faction !== 'wild' && S.atWar(o.faction, 'burners') && dist(o.pos, a.pos) < 10 && S.armyStrength(o) < me * 1.05)[0]; if (foe) { march(S, a, { kind: 'attack', id: foe.id }); return; }
  let b = '', bv = 0; for (const r of REGIONS) { const t = st.regions[r.id]; if (t.owner === 'burners' || !S.atWar(t.owner, 'burners') || FACTION.burners.likes.includes(t.owner)) continue; const c = S.nav.field(REGION_INDEX[r.id])[C]; if (S.armiesOf('burners').some(o => o !== a && st.flags['tgt:' + o.id] === r.id)) continue; const v = (r.wealth / 60 + (t.owner === 'wild' ? 0 : 2.5) + (st.flags['tgt:' + a.id] === r.id ? 1.5 : 0)) * clamp(me / (S.townStrength(r.id) + 50), .1, 1.8) / (1 + c / a.mpMax); if (v > bv) { bv = v; b = r.id; } } if (b) { st.flags['tgt:' + a.id] = b; march(S, a, { kind: 'siege', id: b }); }
}
export function spawnGeese(S: Core) { const r = S.rng.pick(REGIONS), at = S.spot(S.rpos(r.id), S.rng.range(6, 10)), n = 3 + Math.min(4, S.state.turn / 12 | 0), a = S.army('wild', at, Array.from({ length: n }, () => S.unit('geese', S.rng.range(.8, 1))), null, { name: S.rng.pick(GEESE_NAMES) }); S.log('event', `Geese have been reported near ${r.name}. They are not lost.`, at, 'wild', S.visible(at.x, at.z)); return a; }
