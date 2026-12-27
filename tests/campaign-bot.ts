/** A scripted player that only uses the public CampaignSimApi, plus state sanity checks. */
import type { CampaignSimApi, FactionId, SimEvent } from '@/core/types';
import { REGIONS } from '@/data/regions';
import { TECHS } from '@/data/techs';
import { UNIT } from '@/data/units';
import { autoResolve } from '@/campaign/sim';
import { projectOf } from './campaign-geo';

export interface Tally { battles: number; events: number; offers: number; captured: number; epitaphs: number; won: number; rejected: Record<string, number>; /** refuse every treaty */ loner?: boolean }
export const tally = (): Tally => ({ battles: 0, events: 0, offers: 0, captured: 0, epitaphs: 0, won: 0, rejected: {} });
export function resolveAll(sim: CampaignSimApi, t: Tally) {
  let g = 0; while (sim.state.pending.length) {
    if (g++ > 80) throw new Error('pending queue never empties: ' + JSON.stringify(sim.state.pending[0]).slice(0, 200));
    const p = sim.state.pending[0], k = sim.state.turn + g; let r;
    if (p.kind === 'battle') { t.battles++; const quit = p.canRetreat && p.odds < .35; if (!(p.odds >= 0 && p.odds <= 1)) throw new Error('bad odds'); const w = sim.state.stats.battlesWon ?? 0; r = sim.issue(!quit && k % 5 === 0 ? { t: 'battleResult', result: autoResolve(p.setup) } : { t: 'resolveBattle', mode: quit ? 'retreat' : 'auto' }); if ((sim.state.stats.battlesWon ?? 0) > w) t.won++; }
    else if (p.kind === 'event') { t.events++; r = sim.issue({ t: 'choose', index: k % p.event.choices.length, score: .5 }); if (!r.text) throw new Error('event without outcome text'); }
    else if (p.kind === 'offer') { t.offers++; r = sim.issue({ t: 'answerOffer', accept: !t.loner && p.offer.propose !== 'joinWar' && !p.offer.ask }); }
    else if (p.kind === 'captured') { t.captured++; r = sim.issue({ t: 'captured', option: k % 9 === 0 ? 'loot' : k % 13 === 0 ? 'raze' : 'occupy' }); }
    else { t.epitaphs++; r = sim.issue({ t: 'epitaph', text: 'Peperony and chease' }); }
    if (!r.ok) throw new Error(`pending ${p.kind} rejected: ${r.reason}`); if (sim.state.pending[0] === p) throw new Error('pending not consumed: ' + p.kind);
  }
}
/** one player turn. skill 0 = asleep, 1 = competent */
export function playTurn(sim: CampaignSimApi, t: Tally, skill = 1) {
  const s = sim.state, me = s.player, say = (c: Parameters<CampaignSimApi['issue']>[0]) => { if (s.victory === 'defeat') return false; const r = sim.issue(c); if (!r.ok) t.rejected[c.t + ': ' + r.reason] = (t.rejected[c.t + ': ' + r.reason] ?? 0) + 1; resolveAll(sim, t); return r.ok; };
  resolveAll(sim, t); if (!skill) return; const mine = () => Object.values(s.regions).filter(r => r.owner === me), armies = () => Object.values(s.armies).filter(a => a.faction === me), f = () => s.factions[me];
  if (!f().research) { const open = TECHS.filter(x => !f().techs.includes(x.id) && x.req.every(q => f().techs.includes(q))); if (open.length) say({ t: 'research', tech: open.sort((a, b) => a.cost - b.cost)[0].id }); }
  for (const r of mine()) { const want = r.order < 30 ? 1 : 2; if (r.tax !== want) say({ t: 'tax', region: r.id, level: want as 1 | 2 }); }
  for (const a of armies()) { const g = a.general ? s.chars[a.general] : null; if (g && g.skillPoints > 0) say({ t: 'skill', char: g.id, skill: ['loud', 'brawl', 'early', 'stubborn', 'aim'][g.skills.length % 5] }); }
  const net = sim.income(me).income.reduce((x, y) => x + y.v, 0); let room = net + f().scrip / 15;
  for (const a of armies()) if (a.inside && s.regions[a.inside]?.owner === me) { const g = s.regions[a.inside].garrison.filter(u => u.uid[0] !== 'm'); if (g.length && a.units.length < 14) say({ t: 'takeGarrison', region: a.inside, army: a.id, uids: g.slice(0, 14 - a.units.length).map(u => u.uid) }); }
  if (f().pool.length && f().scrip > 1300 && net > 350 && armies().length < 1 + mine().length / 4) { const home = mine().sort((a, b) => b.garrison.length - a.garrison.length)[0]; if (home) say({ t: 'hire', region: home.id, char: f().pool[0].id }); }
  for (const r of mine().sort((a, b) => (b.buildings.barracks ?? 0) - (a.buildings.barracks ?? 0)).slice(0, 5)) { for (let i = 0; i < 2 && room > 40; i++) { const o = sim.recruitable(r.id).filter(x => x.ok && f().scrip - x.cost > 250).sort((a, b) => b.cost * (.6 + (Number(b.def.id.length * 7 + s.turn + i) % 5) / 6) - a.cost * (.6 + (Number(a.def.id.length * 7 + s.turn + i) % 5) / 6))[0]; if (!o) break; if (say({ t: 'recruit', region: r.id, unit: o.def.id })) room -= o.def.upkeep; } }
  const pref = ['market', 'main', 'barracks', 'farm', 'range', 'garage', 'culture', 'library', 'walls', 'workshop', 'special']; for (const r of mine()) { const o = sim.buildable(r.id).filter(b => b.ok && f().scrip - b.cost > 400).sort((a, b) => pref.indexOf(a.chain) + a.level * 2 - pref.indexOf(b.chain) - b.level * 2)[0]; if (o) say({ t: 'build', region: r.id, chain: o.chain }); }
  if (s.turn % 5 === 2) for (const o of Object.keys(s.factions) as FactionId[]) if (o !== me && o !== 'wild' && s.factions[o].alive) { if (sim.evaluate(o, { propose: 'peace' }).score > 0) say({ t: 'diplo', to: o, offer: { propose: 'peace' } }); if (sim.evaluate(o, { propose: 'trade' }).score > 0) say({ t: 'diplo', to: o, offer: { propose: 'trade' } }); }
  const rel = (o: FactionId) => s.factions[me].relations[o]; for (const id of armies().map(a => a.id)) {
    const a = s.armies[id]; if (!a) continue; const full = a.units.reduce((x, u) => x + u.count / UNIT[u.def].count, 0) / a.units.length;
    const waiting = mine().find(r => r.garrison.filter(u => u.uid[0] !== 'm').length >= 3 && Math.hypot(projectOf(r.id).x - a.pos.x, projectOf(r.id).z - a.pos.z) < 40); if (waiting && a.units.length < 11 && a.inside !== waiting.id && a.mp > 4) { say({ t: 'enter', army: id, region: waiting.id }); continue; }
    if (full < .6 || a.units.length < 5 || a.supplies < 25) { const h = mine().filter(r => !Object.values(s.armies).some(b => b.sieging === r.id)).map(r => ({ r, c: sim.preview(id, projectOf(r.id)).cost })).sort((x, y) => x.c - y.c)[0]; if (h && a.inside !== h.r.id) say({ t: 'enter', army: id, region: h.r.id }); continue; }
    if (a.sieging) { say({ t: 'siege', army: id, region: a.sieging, assault: true }); if (!s.armies[id] || s.armies[id].sieging) continue; }
    let best = '', bv = 0; const my = sim.armyStrength(a); for (const r of REGIONS) { const t2 = s.regions[r.id]; if (t2.owner === me || (t2.owner !== 'wild' && rel(t2.owner)?.treaty !== 'war')) continue; const p = projectOf(r.id), d = Math.hypot(p.x - a.pos.x, p.z - a.pos.z); if (d > 70) continue; let def = 100; for (const u of t2.garrison) def += UNIT[u.def].cost * u.count / UNIT[u.def].count; for (const b of Object.values(s.armies)) if (b.inside === r.id) def += sim.armyStrength(b); def *= 1 + .2 * (t2.buildings.walls ?? 0); const k = my / def; if (k < 1.15) continue; const v = (r.wealth + 60) * Math.min(k, 2) / (12 + d); if (v > bv) { bv = v; best = r.id; } }
    if (best) say({ t: 'move', army: id, to: projectOf(best) }); else if (mine().length > 5 && s.turn > 12 && a.units.length > 9 && Object.keys(s.factions[me].relations).filter(o => o !== 'wild' && rel(o as FactionId)!.treaty === 'war' && s.factions[o].alive && Object.values(s.regions).some(r => r.owner === o)).length < 2) { const wild = REGIONS.some(r => s.regions[r.id].owner === 'wild'); if (!wild || s.turn % 6 === 0) { const foe = (Object.keys(s.factions) as FactionId[]).filter(o => o !== me && o !== 'wild' && o !== 'burners' && s.factions[o].alive && !['alliance', 'nap', 'vassal'].includes(rel(o)?.treaty ?? '')).map(o => ({ o, d: Math.min(...Object.values(s.regions).filter(r => r.owner === o).map(r => { const p = projectOf(r.id); return Math.hypot(p.x - a.pos.x, p.z - a.pos.z); }), 999) })).sort((x, y) => x.d - y.d)[0]; if (foe) say({ t: 'diplo', to: foe.o, offer: { propose: 'war' } }); } }
  }
}
export function endTurn(sim: CampaignSimApi, t: Tally): SimEvent[] { const ev: SimEvent[] = []; let g = 0; do { ev.push(...sim.advance()); resolveAll(sim, t); if (g++ > 300) throw new Error('turn never ends'); } while (sim.state.current !== sim.state.player && sim.state.victory !== 'defeat'); return ev; }

export function check(sim: CampaignSimApi) {
  const s = sim.state, bad = (m: string) => { throw new Error(`turn ${s.turn}: ${m}`); }; const walk = (o: unknown, path: string) => { if (typeof o === 'number') { if (!Number.isFinite(o)) bad(`non-finite ${path}`); } else if (o && typeof o === 'object') for (const k in o) walk((o as Record<string, unknown>)[k], path + '.' + k); }; walk(s, 'state');
  const uids = new Set<string>(); for (const a of Object.values(s.armies)) { if (!a.units.length) bad(`empty army ${a.name}`); if (a.units.length > 20) bad(`oversized ${a.units.length}`); if (a.mp < 0 || a.supplies < 0 || a.supplies > 100 || a.morale < 0 || a.morale > 100) bad(`army stats ${JSON.stringify({ ...a, units: 0 })}`); if (a.general && !s.chars[a.general]?.alive) bad('dead general in command'); if (a.inside && s.regions[a.inside].owner !== a.faction) bad(`${a.name} inside foreign ${a.inside}`); if (a.pos.x < 0 || a.pos.x > 240 || a.pos.z < 0 || a.pos.z > 192) bad('off map'); for (const u of a.units) { if (u.count <= 0) bad('negative unit'); if (uids.has(u.uid)) bad('dup uid ' + u.uid); uids.add(u.uid); } }
  for (const r of Object.values(s.regions)) { if (r.pop <= 0 || r.order < 0 || r.order > 100 || r.damage < 0) bad(`region ${JSON.stringify(r).slice(0, 200)}`); for (const u of r.garrison) { if (u.count <= 0) bad('negative garrison'); if (uids.has(u.uid)) bad('dup uid ' + u.uid); uids.add(u.uid); } }
  for (const f of Object.values(s.factions)) if (f.scrip < 0 || f.food < 0 || f.clout < 0 || f.meter < 0 || f.meter > 100) bad(`faction ${f.id} ${f.scrip} ${f.food} ${f.clout}`); if (Object.values(s.armies).filter(a => a.hasParty).length > 1) bad('two wagon parties'); if (s.party.filter(p => p.alive).length && Object.values(s.armies).some(a => a.faction === s.player) && !Object.values(s.armies).some(a => a.hasParty) && Object.values(s.regions).some(r => r.owner === s.player)) bad('lost the wagon party');
}
