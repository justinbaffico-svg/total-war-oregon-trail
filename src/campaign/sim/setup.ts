import type { CampaignState, ChainId, FactionId, NewCampaignOpts, RegionState } from '@/core/types';
import type { Geo } from '@/core/geo';
import { RNG } from '@/core/rng';
import { FACTION, FACTIONS } from '@/data/factions';
import { REGIONS, REGION } from '@/data/regions';
import { rosterOf } from '@/data/units';
import { Core, GARRISON_CAP } from './core';

const ROLES = ['Driver', 'Mechanic', 'Cook', 'Medic', 'DJ'] as const, NAMES = ['Dale', 'Marisol', 'Uncle Pete', 'Beth', 'Gus'];
const POP = [0, 8, 24, 56, 122];
export function wildUnits(S: Core, region: string, n: number) {
  const b = REGION[region].biome, pool = ['squatters', 'squatters', 'garden_archers', 'karens', b === 'forest' || b === 'rainforest' ? 'raccoons' : 'squatters', b === 'farmland' || b === 'coast' ? 'geese' : 'raccoons'];
  const out = []; for (let i = 0; i < n; i++) out.push(S.unit(i === 0 ? 'squatters' : S.rng.pick(pool), S.rng.range(.75, 1))); if ((b === 'alpine' || region === 'spokane') && S.rng.chance(.5)) out[out.length - 1] = S.unit('moose'); return out;
}
export function newState(geo: Geo, o: NewCampaignOpts): CampaignState {
  const seed = o.seed >>> 0, st: CampaignState = { version: 1, seed, rngState: new RNG(seed ^ 0x5eed1846).s, turn: 1, month: 3, year: 2031, player: o.player, difficulty: o.difficulty, current: o.player, factions: {}, regions: {}, armies: {}, chars: {}, party: [], tombstones: [], log: [], pending: [], flags: { uid: 0 }, report: null, winner: null, victory: 'none', stats: { battlesWon: 0, battlesLost: 0, regionsTaken: 0, kills: 0, losses: 0 } };
  const S = new Core(geo, st);
  st.party = ROLES.map((role, i) => ({ name: (o.party?.[i] ?? '').trim().slice(0, 24) || NAMES[i], role, health: 100, ailment: null, alive: true }));
  const owner: Record<string, FactionId> = {}; for (const f of FACTIONS) for (const r of f.startRegions) owner[r] = f.id;
  for (const f of FACTIONS) st.factions[f.id] = { id: f.id, alive: true, scrip: f.id === 'tech' ? 5200 : f.id === 'house' ? 3800 : f.playable ? 3000 : 1800, food: f.id === 'deseret' ? 700 : f.id === 'house' || f.id === 'tech' ? 280 : 400, clout: 25, meter: f.mechanic?.start ?? 50, techs: [], research: null, relations: {}, powers: {}, pool: [], timedMods: [] };
  for (const d of REGIONS) {
    const own = owner[d.id] ?? 'wild', cap = FACTION[own].capital === d.id && own !== 'wild', b: Partial<Record<ChainId, number>> = { main: d.size };
    if (cap) { b.barracks = 1; b.range = 1; b.market = 1; b.walls = d.id === S.trailTown() ? 3 : d.id === 'portland' || d.id === 'saltlake' ? 2 : 1; } else if (own !== 'wild') b.farm = 1; else { if (d.size >= 2) b.farm = 1; if (d.size >= 3) { b.market = 1; b.walls = 1; } }
    const r: RegionState = { id: d.id, owner: own, pop: POP[d.size], order: own === 'wild' ? 50 : cap ? 72 : 62, growth: 0, buildings: b, queue: null, recruit: [], garrison: [], damage: 0, tax: 2 }; st.regions[d.id] = r;
    if (own === 'wild') r.garrison = wildUnits(S, d.id, [0, 5, 7, 9, 10][d.size]);
    else { for (let i = 0; i < S.baseGarrison(r); i++) r.garrison.push(S.unit(S.militiaType(own, d.id), 1, d.id === S.trailTown() ? 2 : 0, 'm')); if (cap) { const t1 = rosterOf(own).filter(u => u.tier === 1 && (u.req.chain === 'barracks' || u.req.chain === 'range')); for (const u of t1) if (r.garrison.length < GARRISON_CAP) r.garrison.push(S.unit(u.id)); if (own === 'burners') for (let i = 0; i < 4; i++) r.garrison.push(S.unit(i % 2 ? 'fire_spinners' : 'ravers', 1, 1)); } }
  }
  for (const f of FACTIONS) {
    if (f.id === 'wild') continue; for (let i = 0; i < 3; i++) st.factions[f.id].pool.push(S.char(f.id, 'general', { level: 1 }));
    for (const g of FACTIONS) if (g.id !== f.id) { const r = S.rel(f.id, g.id); r.truceUntil = 0; r.score = f.likes.includes(g.id) ? 25 : f.hates.includes(g.id) ? -30 : 0; }
    const lead = S.char(f.id, 'leader', { name: f.leader.name, level: f.playable ? 3 : 2, age: S.rng.int(41, 66), loyalty: 100 }), me = f.id === o.player;
    const a = S.army(f.id, S.rpos(f.capital), f.startArmy.map(u => S.unit(u)), lead, { inside: f.capital }); if (me) { a.hasParty = true; a.name = 'The Wagon Party'; }
    if (!me && f.playable) lead.skillPoints = 0;
  }
  if (o.difficulty >= 2) for (const f of FACTIONS) if (f.playable && f.id !== o.player) st.factions[f.id].scrip += (o.difficulty - 1) * 1200;
  const f = FACTION[o.player]; S.log('info', `April 2031. ${f.name} takes stock: ${f.startRegions.length} towns, one army, five friends in a wagon, and no Wi-Fi.`, S.rpos(f.capital), o.player);
  st.rngState = S.rng.s; return st;
}
