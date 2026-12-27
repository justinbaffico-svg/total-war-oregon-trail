/** Battle setups, army presets, the daily challenge and scoring. Pure and deterministic. */
import type { ArmyList, BattleResult, BattleSetup, Biome, Character, FactionId, SideSetup, UnitDef, Weather } from '@/core/types';
import { project } from '@/core/geo';
import { RNG, hash } from '@/core/rng';
import { FACTION, FACTIONS, PLAYABLE } from '@/data/factions';
import { REGION, REGIONS } from '@/data/regions';
import { UNIT, rosterOf } from '@/data/units';
import { BUDGET_DEFAULT, DEFAULT_OPTS, MAX_UNITS, armyCost, type RoomOpts } from '@/net/shared';

/* ───────────── setup ───────────── */
const ELEV: Record<Biome, number> = { rainforest: 120, forest: 900, plains: 1100, desert: 1000, redrock: 1500, alpine: 2300, playa: 1190, coast: 15, sagebrush: 1250, farmland: 300 };
const MONTH: Record<Weather, number> = { clear: 5, rain: 10, snow: 0, dust: 7, fog: 11, smoke: 8 };
function general(f: FactionId, side: number): Character {
  const F = FACTION[f]; return { id: `gen${side}`, name: F.leader.name, faction: f, role: 'general', level: 3, xp: 0, skillPoints: 0, skills: [], traits: [], age: 47, seed: hash('leader:' + f), alive: true, loyalty: 100 };
}
const sideOf = (a: ArmyList, side: 0 | 1, isPlayer: boolean): SideSetup => ({ faction: a.faction, name: a.name || `${FACTION[a.faction].adjective} Expedition`, general: general(a.faction, side), units: a.units.map((def, i) => ({ uid: `${side ? 'b' : 'a'}${i}`, def, count: UNIT[def].count, xp: 0 })), mods: { ...FACTION[a.faction].mods }, morale: 80, isPlayer });

export interface SetupSpec { id: string; seed: number; opts: RoomOpts; armies: [ArmyList, ArmyList]; playerSide: 0 | 1 | null; difficulty?: 0 | 1 | 2 | 3; month?: number }
/** Both browsers call this with the same room, so it must depend on nothing else. */
export function buildSetup(s: SetupSpec): BattleSetup {
  const r = REGION[s.opts.region] ?? REGIONS[0], def = FACTION[s.armies[1].faction];
  return {
    id: s.id, seed: s.seed, sides: [sideOf(s.armies[0], 0, s.playerSide === 0), sideOf(s.armies[1], 1, s.playerSide === 1)], region: r.id, at: project(r.lat, r.lon), biome: r.biome, elevation: ELEV[r.biome], month: s.month ?? MONTH[s.opts.weather], weather: s.opts.weather, hour: s.opts.hour,
    river: s.opts.mode === 'field' && new RNG(s.seed ^ hash('river' + r.id)).chance(.25), siege: s.opts.mode === 'siege' ? { walls: s.opts.walls, size: r.size, arch: def.arch, ...(r.landmark ? { landmark: r.landmark } : {}) } : null, playerSide: s.playerSide, difficulty: s.difficulty ?? 1,
  };
}

/* ───────────── presets ───────────── */
export interface Preset { id: string; name: string; note: string; w: (d: UnitDef) => number; repeat: number }
const cat = (m: Partial<Record<UnitDef['cat'], number>>) => (d: UnitDef) => m[d.cat] ?? 0;
export const PRESETS: Preset[] = [
  { id: 'potluck', name: 'Balanced', note: 'A little of everything, like a good potluck.', w: cat({ infantry: 5, spear: 4, ranged: 5, cavalry: 3.4, siege: 2, support: 1.8, monster: 2.2 }), repeat: .9 },
  { id: 'wheels', name: 'Mounted', note: 'Nobody walks. Nobody parks well either.', w: cat({ cavalry: 8, monster: 5, ranged: 1.6, infantry: 1.2 }), repeat: .35 },
  { id: 'distance', name: 'Ranged', note: 'Keep them over there.', w: cat({ ranged: 8, siege: 4, spear: 4, support: .8 }), repeat: .45 },
  { id: 'crowd', name: 'Horde', note: 'Fourteen of whatever was cheap.', w: d => d.tier === 1 && d.cat !== 'monster' ? 6 - d.cost / 130 : d.cat === 'monster' && d.cost < 500 ? 3 : .05, repeat: .3 },
  { id: 'elite', name: 'Elite', note: 'Fewer people, better shoes.', w: d => d.tier >= 3 ? 6 : d.tier === 2 ? 3 : .6, repeat: .7 },
];
/** Greedy shopping list: general first, then whatever the preset misses most. Deterministic without an rng. */
export function buildArmy(f: FactionId, budget: number, preset: Preset = PRESETS[0], rng?: RNG, max = MAX_UNITS): string[] {
  const all = rosterOf(f), lead = [...all].filter(d => ['infantry', 'cavalry', 'support', 'spear'].includes(d.cat) && d.cost <= budget * .26).sort((a, b) => b.tier - a.tier || b.cost - a.cost)[0] ?? [...all].sort((a, b) => a.cost - b.cost)[0];
  if (!lead || lead.cost > budget) return []; const out = [lead.id], n: Record<string, number> = { [lead.id]: 2 }, jitter: Record<string, number> = {}; let left = budget - lead.cost; if (rng) for (const d of all) jitter[d.id] = rng.range(.6, 1.5);
  while (out.length < max) {
    const slots = max - out.length; let best: UnitDef | null = null, top = 0;
    for (const d of all) { if (d.cost > left) continue; /* do not spend it all on two trucks, nor finish with half the money unspent */ const pace = left / slots, fit = d.cost > pace * 3 ? .35 : d.cost < pace * .45 ? .7 : 1, s = (preset.w(d) + .02) * fit * (jitter[d.id] ?? 1) / (1 + (n[d.id] ?? 0) * preset.repeat); if (s > top) { top = s; best = d; } }
    if (!best) break; out.push(best.id); n[best.id] = (n[best.id] ?? 0) + 1; left -= best.cost;
  }
  return [out[0], ...out.slice(1).sort((a, b) => all.findIndex(d => d.id === a) - all.findIndex(d => d.id === b))];
}
export const armyName = (f: FactionId, seed: number) => { const F = FACTION[f], g = new RNG(seed); return `${F.names.last.length ? g.pick(F.names.last) : F.adjective}’s ${g.pick(['Volunteers', 'Irregulars', 'Carpool', 'Expedition', 'Committee', 'Detachment', 'Walking Tour', 'Regulars'])}`.replace(/’s’s/, '’s'); };

const SKIES: Record<Biome, Weather[]> = { rainforest: ['rain', 'fog', 'clear', 'rain'], forest: ['clear', 'smoke', 'fog', 'rain'], plains: ['clear', 'clear', 'rain', 'snow'], desert: ['clear', 'clear', 'dust'], redrock: ['clear', 'clear', 'dust'], alpine: ['snow', 'clear', 'snow'], playa: ['dust', 'clear', 'dust'], coast: ['fog', 'clear', 'rain'], sagebrush: ['clear', 'dust', 'smoke'], farmland: ['clear', 'clear', 'fog', 'smoke'] };
export const skyFor = (region: string, g: RNG): Weather => g.pick(SKIES[REGION[region]?.biome ?? 'plains']);
export function surpriseOpts(g: RNG, budget = BUDGET_DEFAULT): RoomOpts { const region = g.pick(REGIONS).id, siege = g.chance(.35); return { ...DEFAULT_OPTS, region, mode: siege ? 'siege' : 'field', walls: siege ? g.int(1, 3) as 1 : 0, weather: skyFor(region, g), hour: g.pick([6, 8, 10, 13, 16, 17, 18, 19, 21]), budget }; }

/* ───────────── daily challenge ───────────── */
type List = Record<string, number>;
interface Theme { title: string; rules: string; /** 0 = Sunday; only runs on that weekday */ on?: number; me: FactionId; mine: List | string; foe: FactionId; theirs: List | string; region?: string; weather?: Weather; hour?: number; walls?: 1 | 2 | 3; budget?: [number, number] }
const T: Theme[] = [
  { title: 'All Goose Tuesday', rules: 'It is Tuesday. It is all geese. Bring something longer than your arm.', on: 2, me: 'stumptown', mine: { lumbersexuals: 5, community_theater: 6, indie_archers: 2 }, foe: 'wild', theirs: { geese: 14 }, region: 'eugene' },
  { title: 'All Goose Tuesday: The Return', rules: 'They remembered. They brought a moose.', on: 2, me: 'dads', mine: { grill_sergeants: 3, rake_wall: 4, pressure_washers: 2, youth_coaches: 2 }, foe: 'wild', theirs: { moose: 2, geese: 11 }, region: 'spokane' },
  { title: 'Monday Standup', rules: 'Two leadership teams. One agenda. Nobody has muted themselves.', on: 1, me: 'chaz', mine: { steering_committee: 2, black_bloc: 7, picket_line: 2, sound_system: 1 }, foe: 'dads', theirs: { hoa_board: 2, cargo_shorts: 5, rake_wall: 3, garage_technical: 1 }, region: 'olympia' },
  { title: 'Hump Day', rules: 'The bison have humps. The bison are also coming at you.', on: 3, me: 'house', mine: { valet_pikes: 6, elvi: 3, card_sharks: 3, slot_mortar: 1 }, foe: 'bigsky', theirs: { bison_riders: 7, rodeo_circuit: 1 }, region: 'billings', hour: 18 },
  { title: 'Throwback Thursday', rules: 'Tier one units only. Everybody fights like it is the first week.', on: 4, me: 'highcmd', mine: { trail_crew: 6, ski_patrol: 4, frisbee_golfers: 4 }, foe: 'bigsky', theirs: { ranch_hands: 7, posted_signs: 3, hunting_party: 4 }, region: 'casper' },
  { title: 'Casual Friday', rules: 'Fourteen teams of unpaid interns. Please do not let them learn anything.', on: 5, me: 'deseret', mine: { casserole_guard: 3, handcart_company: 3, jello_mortar: 1, dirty_soda_grenadiers: 1 }, foe: 'tech', theirs: { unpaid_interns: 14 }, region: 'sanjose', hour: 16 },
  { title: 'Saturday Yard Work', rules: 'Leaf blowers against mowers. The neighbors are awake now.', on: 6, me: 'chaz', mine: { leafblower_brigade: 4, umbrella_phalanx: 4, black_bloc: 3, street_medics: 1 }, foe: 'dads', theirs: { mower_cavalry: 5, cargo_shorts: 3, pressure_washers: 2 }, region: 'roseville', hour: 8 },
  { title: 'Sunday Drivers', rules: 'Everything on this field has wheels. No one is signaling.', on: 0, me: 'stumptown', mine: { tall_bikes: 3, roller_derby: 4, food_cart_pod: 2 }, foe: 'tech', theirs: { robotaxi: 2, onewheel_lancers: 4 }, region: 'bakercity', hour: 10 },
  { title: 'Grill Sergeants vs The Really Big Choir', rules: 'They harmonize. You have tongs. Break the choir before the second verse.', me: 'dads', mine: { grill_sergeants: 6, smoker_cannon: 1, youth_coaches: 3 }, foe: 'deseret', theirs: { temple_square_choir: 4, ward_militia: 5, casserole_guard: 2 }, region: 'provo' },
  { title: 'Area 51, Area Closed', rules: 'Storm the fence at night. They cannot stop all of you. They can stop most.', me: 'burners', mine: { ravers: 8, fire_spinners: 3, mutant_vehicle: 2 }, foe: 'tech', theirs: { vest_guard: 4, drone_pilots: 3, unpaid_interns: 3 }, region: 'rachel', hour: 21, walls: 1 },
  { title: 'The Entire Population of Wyoming', rules: 'All of them. Some of them are jackalopes.', me: 'highcmd', mine: { ski_patrol: 4, snowboard_bros: 3, frisbee_golfers: 3, fourteener_goats: 2 }, foe: 'wyoming', theirs: { census_takers: 6, unverified_cowboys: 4, jackalopes: 4 }, region: 'cheyenne' },
  { title: 'Return Without a Receipt', rules: 'Ten units of unsupervised managers. They would like to speak to you.', me: 'tech', mine: { vest_guard: 4, biohackers: 2, laser_pointers: 4 }, foe: 'wild', theirs: { karens: 11, raccoons: 3 }, region: 'roseville', hour: 13 },
  { title: 'Trash Night', rules: 'Fourteen raccoon units. No lids can hold them.', me: 'jefferson', mine: { jefferson_loggers: 6, grow_op_guards: 3, sasquatch: 1 }, foe: 'wild', theirs: { raccoons: 14 }, region: 'yreka', hour: 21 },
  { title: 'What Happens in Vegas', rules: 'Take the Strip. The house has walls, limos and Elvises, and the house is patient.', me: 'highcmd', mine: { snowboard_bros: 5, dispensary_defense: 3, ski_ballista: 2, trail_crew: 4 }, foe: 'house', theirs: { elvi: 3, valet_pikes: 2, card_sharks: 2, party_limo: 1 }, region: 'lasvegas', hour: 20, walls: 1 },
  { title: 'No Substitutions', rules: 'Storm the brunch line. There is a wall around it. There is a wait for the wall.', me: 'bigsky', mine: { preppers: 4, ranch_hands: 3, hunting_party: 3, fireworks_stand: 2 }, foe: 'stumptown', theirs: { blue_hairs: 1, barista_line: 4, indie_archers: 3, community_theater: 1 }, region: 'portland', weather: 'rain', hour: 10, walls: 2 },
  { title: 'This Spud’s for You', rules: 'Idaho has artillery now. The artillery is a potato.', me: 'deseret', mine: { bicycle_elders: 4, ward_militia: 4, casserole_guard: 2, food_storage_slingers: 2 }, foe: 'spuds', theirs: { mega_spudder: 3, spud_farmers: 5, tater_gunners: 3 }, region: 'twinfalls' },
  { title: 'Fresh Powder', rules: 'Knee deep and nobody waxed. Cavalry will regret this.', me: 'dads', mine: { cargo_shorts: 4, rake_wall: 3, youth_coaches: 3, garage_technical: 1 }, foe: 'highcmd', theirs: { tenth_mountain: 1, ski_patrol: 3, snowboard_bros: 3, snowcat: 1 }, region: 'aspen', weather: 'snow', hour: 9 },
  { title: 'Bring Your Own Bear', rules: 'Four units of grizzly. They are here for emotional support. Theirs.', me: 'chaz', mine: { picket_line: 5, molotov_mixologists: 3, black_bloc: 3 }, foe: 'bigsky', theirs: { grizzly: 4, ranch_hands: 3 }, region: 'missoula' },
];
const spend = (f: FactionId, l: List | string, budget: number, g: RNG) => typeof l === 'string' ? buildArmy(f, budget, PRESETS.find(p => p.id === l) ?? PRESETS[0], g) : Object.entries(l).flatMap(([u, n]) => Array<string>(n).fill(u)).slice(0, MAX_UNITS);

export interface Daily { setup: BattleSetup; title: string; rules: string }
/** Same battle for everyone on the same UTC day. You are always side 0. */
export function dailyChallenge(day: string): Daily {
  const g = new RNG(hash('daily:' + day)); g.next(); const when = new Date(day + 'T12:00:00Z'), dow = when.getUTCDay(), special = T.filter(t => t.on === dow), any = T.filter(t => t.on == null), roll = g.next();
  /* geese do not take Tuesdays off */
  const t = dow === 2 ? g.pick(special) : roll < .35 && special.length ? g.pick(special) : roll < .75 ? g.pick(any) : improvised(g), region = t.region ?? g.pick(REGIONS).id, [mb, fb] = t.budget ?? [6000, 6000];
  const mine = spend(t.me, t.mine, mb, g), theirs = spend(t.foe, t.theirs, Math.min(fb, Math.round(armyCost(mine) * 1.25)), g);
  const setup = buildSetup({
    id: 'daily-' + day, seed: hash('field:' + day), playerSide: 0, difficulty: 2, month: when.getUTCMonth(), opts: { region, mode: t.walls ? 'siege' : 'field', walls: t.walls ?? 0, weather: t.weather ?? skyFor(region, g), hour: t.hour ?? g.pick([7, 9, 12, 16, 17, 18]), budget: mb, scale: 1 },
    armies: [{ faction: t.me, name: armyName(t.me, g.int(0, 1e6)), units: mine }, { faction: t.foe, name: armyName(t.foe, g.int(0, 1e6)), units: theirs }],
  });
  return { setup, title: t.title, rules: t.rules };
}
function improvised(g: RNG): Theme {
  const me = g.pick(PLAYABLE).id, foe = g.pick(PLAYABLE.filter(f => f.id !== me)).id, a = g.pick(PRESETS), b = g.pick(PRESETS), region = g.pick(REGIONS), siege = g.chance(.25), A = FACTION[me], B = FACTION[foe];
  const twist = g.pick<[string, string, [number, number]]>([['Budget Cuts', 'You have less money than they do. Spend it on shouting.', [5000, 6300]], ['Rush Hour', 'They brought more of everything, and they are merging.', [6000, 7000]], ['Even Trade', 'Same budget, bad manners.', [6000, 6200]], ['Small Claims', 'A minor dispute, settled out of court, with shovels.', [3000, 3300]], ['Homecoming', 'Big armies. Bigger parking problem.', [7500, 8300]]]);
  return { title: `${twist[0]} in ${region.name}`, rules: `${A.short} against ${B.short}. ${twist[1]}`, me, mine: a.id, foe, theirs: b.id, region: region.id, budget: siege ? [twist[2][0] + 1200, twist[2][1] - 600] : twist[2], ...(siege ? { walls: g.int(1, 2) as 1 | 2 } : {}) };
}

/* ───────────── scoring ───────────── */
/** Win 4000, survivors up to 2500, speed up to 2000, enemy losses up to 1500, hero work up to 1500, scaled by how outspent you were. */
export function scoreBattle(r: BattleResult, setup: BattleSetup): number {
  const me = (setup.playerSide ?? 0) as 0 | 1, foe = (me ? 0 : 1) as 0 | 1, won = r.winner === me, part = (s: 0 | 1) => { const left = r.sides[s].units.reduce((n, u) => n + Math.max(0, u.remaining), 0), all = left + Math.max(0, r.sides[s].lost); return all ? left / all : 0; };
  const cost = (s: 0 | 1) => Math.max(1, armyCost(setup.sides[s].units.map(u => u.def))), odds = Math.min(1.35, Math.max(.75, Math.sqrt(cost(foe) / cost(me)))), hero = Math.min(1500, Math.max(0, r.heroKills) * 30);
  const pts = (won ? 4000 + 2500 * part(me) + 2000 * Math.max(0, 1 - Math.max(0, r.seconds - 60) / 840) : 0) + 1500 * (1 - part(foe)) + hero + (won && r.sides[foe].generalDead ? 250 : 0) + (won && !r.sides[me].generalDead ? 250 : 0);
  return Math.max(0, Math.round(pts * odds * (1 + .1 * setup.difficulty)));
}

/** The most anybody could score in this exact battle. The server refuses anything above it. */
export function maxScore(setup: BattleSetup): number {
  const me = (setup.playerSide ?? 0) as 0 | 1, all = (s: 0 | 1, left: boolean) => ({ units: setup.sides[s].units.map(u => ({ uid: u.uid, remaining: left ? u.count : 0, kills: 0 })), generalDead: !left, lost: left ? 0 : setup.sides[s].units.reduce((n, u) => n + u.count, 0), kills: 0 }), foe = setup.sides[me ? 0 : 1].units.reduce((n, u) => n + u.count, 0);
  return scoreBattle({ id: setup.id, winner: me, seconds: 0, heroKills: foe, sides: [all(0, me === 0), all(1, me === 1)] }, setup);
}
/** six canned lines, same index on both ends */
export const emotes = (f: FactionId): string[] => { const l = FACTION[f].lines, at = (a: string[], i: number) => a[Math.min(i, a.length - 1)] ?? '...'; return [at(l.greet, 0), at(l.war, 1), at(l.charge, 0), at(l.refuse, 0), at(l.rout, 0), at(l.victory, 0)]; };
export const ALL_FACTIONS = FACTIONS.map(f => f.id);
