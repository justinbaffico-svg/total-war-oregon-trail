/**
 * SHARED CONTRACTS. Every module codes against this file.
 * Rules: additive changes only (add optional fields / new union members); never rename or remove.
 */

/* ───────────── factions / data ───────────── */
export type MajorId = 'deseret' | 'chaz' | 'dads' | 'stumptown' | 'tech' | 'bigsky' | 'highcmd' | 'house';
export type MinorId = 'spuds' | 'jefferson' | 'burners' | 'wyoming' | 'wild';
export type FactionId = MajorId | MinorId;

/** All percentages are fractions (0.1 = +10%). Mods from every source are summed. */
export type ModKey =
  | 'incomePct' | 'incomeFlat' | 'foodPct' | 'foodFlat' | 'growthPct' | 'orderFlat' | 'cloutFlat' | 'researchPct' | 'tradePct'
  | 'recruitCostPct' | 'upkeepPct' | 'buildCostPct' | 'moveRangePct' | 'attritionPct' | 'siegePct' | 'garrisonPct' | 'diploFlat' | 'recruitSlots'
  | 'moralePct' | 'meleeAtkPct' | 'meleeDefPct' | 'dmgPct' | 'rangedDmgPct' | 'rangePct' | 'armorFlat' | 'chargePct' | 'ammoPct' | 'speedPct' | 'hpPct' | 'xpPct';
export type Mods = Partial<Record<ModKey, number>>;

export interface FactionMechanic {
  /** 0..100 meter unique to the faction */
  meter: string; icon: string; desc: string; start: number;
  lowName: string; highName: string;
  /** applied (scaled) when meter < 30 / > 70 */
  low: Mods; high: Mods;
  /** plain-language list of what moves the meter; sim implements them */
  rules: string[];
}
export interface FactionPower { id: string; name: string; desc: string; clout: number; cooldown: number }
export interface FactionDef {
  id: FactionId; name: string; short: string; adjective: string; playable: boolean;
  color: string; color2: string; accent: string;
  tagline: string; history: string; difficulty: 'Easy' | 'Normal' | 'Hard' | 'Unhinged';
  pros: string[]; cons: string[];
  leader: { name: string; title: string; quirk: string };
  capital: string; startRegions: string[];
  startArmy: string[];
  mods: Mods;
  mechanic?: FactionMechanic;
  powers: FactionPower[];
  agent: { name: string; desc: string };
  arch: ArchStyle;
  /** AI personality 0..1 */
  ai: { aggression: number; expansion: number; diplomacy: number; greed: number };
  hates: FactionId[]; likes: FactionId[];
  names: { first: string[]; last: string[]; epithets: string[] };
  /** short lines for diplomacy screens and battle barks */
  lines: { greet: string[]; war: string[]; peace: string[]; accept: string[]; refuse: string[]; charge: string[]; rout: string[]; victory: string[]; select: string[]; move: string[] };
}
export type ArchStyle = 'beehive' | 'autonomous' | 'suburb' | 'timber' | 'glass' | 'ranch' | 'alpine' | 'casino' | 'farm' | 'backwoods' | 'playa' | 'ruin';

/* ───────────── unit models ───────────── */
export type Hat = 'none' | 'cap' | 'visor' | 'beanie' | 'hood' | 'helmet_bike' | 'helmet_moto' | 'helmet_riot' | 'cowboy' | 'bucket' | 'tophat' | 'beekeeper' | 'plume' | 'pompadour' | 'goggles' | 'vr' | 'chef' | 'colander' | 'antlers' | 'cone' | 'crown' | 'bonnet' | 'hardhat';
export type Hair = 'none' | 'short' | 'long' | 'mohawk' | 'bun' | 'undercut' | 'afro' | 'mullet' | 'pigtails';
export type Top = 'tee' | 'polo' | 'hoodie' | 'puffer' | 'flannel' | 'apron' | 'suit' | 'jumpsuit' | 'robe' | 'tank' | 'pads' | 'hivis' | 'shirttie' | 'duster' | 'hawaiian' | 'poncho' | 'sequin';
export type Bottom = 'jeans' | 'shorts' | 'cargo' | 'skirt' | 'slacks' | 'leggings' | 'snowpants' | 'prairie';
export type Face = 'none' | 'beard' | 'mustache' | 'bandana' | 'gasmask' | 'sunglasses' | 'glasses' | 'paint';
export type Back = 'none' | 'backpack' | 'leafblower' | 'keg' | 'cape' | 'wings' | 'cooler' | 'guitar' | 'propane' | 'quiver';
export type Weapon =
  | 'none' | 'bat' | 'shovel' | 'rake' | 'spatula' | 'pitchfork' | 'spear' | 'picket' | 'umbrella' | 'axe' | 'hockey' | 'skipole' | 'snowboard' | 'golfclub' | 'katana' | 'cue' | 'hammer' | 'lasso' | 'skillet' | 'machete' | 'megaphone' | 'chainsaw' | 'mic'
  | 'crossbow' | 'slingshot' | 'rifle' | 'nailgun' | 'watergun' | 'potatogun' | 'bow' | 'throw' | 'tshirtcannon' | 'controller' | 'flamethrower' | 'blower' | 'portafilter';
export type Offhand = 'none' | 'lid' | 'stopsign' | 'umbrella' | 'cooler' | 'cardoor' | 'board' | 'laptop' | 'torch' | 'lantern' | 'beer';
export type Mount = 'none' | 'bicycle' | 'tallbike' | 'mower' | 'horse' | 'bison' | 'scooter' | 'atv' | 'motorcycle' | 'segway' | 'skis' | 'snowmobile' | 'llama' | 'goat' | 'unicycle' | 'skates' | 'elk' | 'golfcart';
/** large single models with crew baked in */
export type Vehicle = 'minivan' | 'pickup' | 'robotaxi' | 'monstertruck' | 'limo' | 'artcar' | 'foodtruck' | 'handcart' | 'schoolbus' | 'snowcat';
export type Engine = 'trebuchet' | 'potatocannon' | 'tshirtbattery' | 'slotmortar' | 'skiballista' | 'fireworks' | 'smoker' | 'espresso' | 'speakers' | 'dronehub';
export type Creature = 'raccoon' | 'goose' | 'sasquatch' | 'bear' | 'drone' | 'moose' | 'jackalope' | 'cow';
export interface ModelSpec {
  kind: 'human' | 'vehicle' | 'engine' | 'creature';
  vehicle?: Vehicle; engine?: Engine; creature?: Creature;
  hat?: Hat; hair?: Hair; hairColor?: string; top?: Top; topColor?: string; bottom?: Bottom; bottomColor?: string;
  face?: Face; back?: Back; weapon?: Weapon; offhand?: Offhand; mount?: Mount; accent?: string; scale?: number;
  /** 0..1 how portly (dad bod = .8) */
  girth?: number;
}

export type UnitCat = 'infantry' | 'spear' | 'ranged' | 'cavalry' | 'siege' | 'monster' | 'support';
export type Missile = 'arrow' | 'bolt' | 'bullet' | 'potato' | 'molotov' | 'casserole' | 'book' | 'card' | 'frisbee' | 'coffee' | 'laser' | 'firework' | 'water' | 'football' | 'can' | 'chip' | 'snowball' | 'nail' | 'sound' | 'kombucha' | 'golfball' | 'drone' | 'rock' | 'shirt' | 'brisket' | 'ski' | 'air';
/** passive traits, implemented by the battle sim */
export type Trait =
  | 'antiCav' | 'antiLarge' | 'armorPiercing' | 'shielded' | 'fearsome' | 'inspiring' | 'medic' | 'fire' | 'frenzy' | 'disciplined' | 'skittish'
  | 'stealth' | 'skirmish' | 'flying' | 'wallbreaker' | 'climber' | 'slowing' | 'drunk' | 'unbreakable' | 'snow' | 'regenerate' | 'loot' | 'annoying';
/** activatable abilities, implemented by the battle sim */
export type AbilityId =
  | 'testudo' | 'wedge' | 'adrenaline' | 'dadJoke' | 'consensus' | 'potluck' | 'doorKnock' | 'latte' | 'disrupt' | 'stampede' | 'hotbox' | 'allIn' | 'molotovs' | 'grillSmoke' | 'speakToManager' | 'bassDrop' | 'honk' | 'rally' | 'pivot' | 'encore';

export interface UnitDef {
  id: string; name: string; plural?: string; faction: FactionId; cat: UnitCat; tier: 1 | 2 | 3 | 4;
  cost: number; upkeep: number;
  /** soldiers (or vehicles/engines) at full strength */
  count: number; hp: number; armor: number;
  atk: number; def: number; dmg: number; charge: number; morale: number;
  /** m/s: infantry ~2.2 walk; run is x2 */
  speed: number;
  range?: number; ammo?: number; missile?: Missile; missileDmg?: number; reload?: number; /** splash radius, m */ splash?: number;
  traits: Trait[]; abilities: AbilityId[];
  req: { chain: ChainId; level: number };
  blurb: string; model: ModelSpec;
}

/* ───────────── regions / buildings / techs ───────────── */
export type Biome = 'rainforest' | 'forest' | 'plains' | 'desert' | 'redrock' | 'alpine' | 'playa' | 'coast' | 'sagebrush' | 'farmland';
export type LandmarkId =
  | 'needle' | 'goldengate' | 'pyramidtower' | 'strip' | 'beehive' | 'arches' | 'geyser' | 'potato' | 'burningman' | 'clownmotel' | 'saucer' | 'redwoods' | 'reactor'
  | 'bridgeOfGods' | 'skilodge' | 'grainElevator' | 'bison' | 'waterTower' | 'rollercoaster' | 'lumberjack' | 'shipwreck' | 'volcano' | 'observatory' | 'megamart' | 'reststop' | 'openpit' | 'giantCow' | 'windfarm' | 'stadium' | 'dam';
export interface RegionDef {
  id: string; name: string; /** the joke name the locals use now */ nick: string; state: 'WA' | 'OR' | 'CA' | 'NV' | 'ID' | 'UT' | 'MT' | 'WY' | 'CO';
  lat: number; lon: number; biome: Biome; /** starting main level 1..4 */ size: 1 | 2 | 3 | 4; wealth: number; food: number;
  landmark?: LandmarkId; resource?: ResourceId; blurb: string;
}
export type ResourceId = 'coffee' | 'potatoes' | 'timber' | 'chips' | 'cattle' | 'weed' | 'salt' | 'fish' | 'copper' | 'wine' | 'uranium' | 'jello' | 'snow' | 'gas' | 'scrap';
export type ChainId = 'main' | 'barracks' | 'range' | 'garage' | 'workshop' | 'farm' | 'market' | 'culture' | 'library' | 'walls' | 'special';
export interface BuildingLevel { name: string; cost: number; turns: number; mods: Mods; blurb: string }
export interface BuildingChain { id: ChainId; name: string; icon: string; levels: BuildingLevel[]; /** flavour names per faction */ skins?: Partial<Record<FactionId, string[]>> }
export interface TechDef { id: string; name: string; branch: 'war' | 'civic' | 'trail'; tier: number; cost: number; req: string[]; mods: Mods; blurb: string }

/* ───────────── campaign state (plain JSON, saveable) ───────────── */
export interface Vec2 { x: number; z: number }
export interface Character {
  id: string; name: string; faction: FactionId; role: 'leader' | 'general' | 'agent';
  level: number; xp: number; skillPoints: number; skills: string[]; traits: string[]; age: number; seed: number; alive: boolean; loyalty: number;
  /** agents only */
  pos?: Vec2; mp?: number;
}
export interface UnitInst { uid: string; def: string; count: number; xp: number /* 0..9 chevrons */ }
export type Stance = 'normal' | 'forcedMarch' | 'camp' | 'forage' | 'ambush';
export interface Army {
  id: string; faction: FactionId; name: string; general: string | null; units: UnitInst[];
  pos: Vec2; mp: number; mpMax: number; stance: Stance; supplies: number /* 0..100 */; morale: number /* 0..100 */;
  /** region id if garrisoned inside a settlement */ inside: string | null;
  /** region id being besieged */ sieging: string | null; siegeTurns: number;
  path: Vec2[] | null; hasParty?: boolean; horde?: boolean;
}
export interface RegionState {
  id: string; owner: FactionId; pop: number /* thousands */; order: number /* 0..100 */; growth: number;
  buildings: Partial<Record<ChainId, number>>; queue: { chain: ChainId; turns: number } | null;
  recruit: { unit: string; turns: number; /** scrip actually spent, for refunds */ paid?: number }[]; garrison: UnitInst[]; damage: number; tax: 0 | 1 | 2 | 3;
}
export type Treaty = 'war' | 'peace' | 'nap' | 'trade' | 'alliance' | 'vassal' | 'overlord';
export interface Relation { score: number; treaty: Treaty; trade: boolean; since: number; truceUntil: number; mood: string[]; /** sim-internal: recent incidents that colour the mood until they expire */ events?: { text: string; v: number; until: number }[] }
export interface PartyMember { name: string; role: 'Driver' | 'Mechanic' | 'Cook' | 'Medic' | 'DJ'; health: number; ailment: string | null; alive: boolean }
export interface Tombstone { x: number; z: number; name: string; epitaph: string; turn: number }
export interface FactionState {
  id: FactionId; alive: boolean; scrip: number; food: number; clout: number; meter: number;
  techs: string[]; research: { id: string; progress: number } | null; relations: Partial<Record<FactionId, Relation>>;
  powers: Record<string, number> /* id -> turn available */; pool: Character[] /* hireable generals */; timedMods: { mods: Mods; until: number; label: string }[];
  explored?: string[];
}
export interface TurnReport { income: { label: string; v: number }[]; food: { label: string; v: number }[]; notes: string[] }
export interface CampaignState {
  version: number; seed: number; rngState: number; turn: number; /** 0..11 */ month: number; year: number;
  player: FactionId; difficulty: 0 | 1 | 2 | 3; current: FactionId;
  factions: Record<string, FactionState>; regions: Record<string, RegionState>; armies: Record<string, Army>; chars: Record<string, Character>;
  party: PartyMember[]; tombstones: Tombstone[]; log: LogEntry[]; pending: Pending[]; flags: Record<string, number | string | boolean>;
  report: TurnReport | null; winner: FactionId | null; victory: 'none' | 'conquest' | 'trail' | 'defeat'; stats: Record<string, number>;
}
export interface LogEntry { turn: number; kind: 'war' | 'peace' | 'city' | 'army' | 'event' | 'death' | 'economy' | 'info'; text: string; at?: Vec2; faction?: FactionId }

/** Things the player must resolve before the turn continues. */
export type Pending =
  | { kind: 'battle'; setup: BattleSetup; canRetreat: boolean; odds: number /* 0..1 player win chance */ }
  | { kind: 'event'; event: TrailEventInst }
  | { kind: 'offer'; from: FactionId; offer: DiploOffer; line: string }
  | { kind: 'captured'; region: string; from: FactionId; options: ('occupy' | 'loot' | 'raze')[] }
  | { kind: 'epitaph'; name: string; cause: string; at: Vec2 };

/** Oregon-Trail style event. `effects` strings are interpreted by oregon/effects.ts */
export interface TrailEventDef {
  id: string; title: string; text: string; /** art scene key */ art: string; weight: number;
  when: { armyMoving?: boolean; biomes?: Biome[]; months?: number[]; factions?: FactionId[]; river?: boolean; elevationMin?: number; minTurn?: number; hasParty?: boolean; settlement?: boolean };
  choices: { label: string; hint?: string; outcomes: { p: number; text: string; fx: Fx[] }[]; minigame?: 'hunt' | 'river' }[];
}
export type Fx =
  | { t: 'scrip' | 'food' | 'clout' | 'meter' | 'supplies' | 'armyMorale' | 'order' | 'mp'; v: number }
  | { t: 'losses'; pct: number } | { t: 'ailment'; name: string } | { t: 'partyDeath'; cause: string } | { t: 'heal' }
  | { t: 'relation'; with: FactionId; v: number } | { t: 'unit'; def: string } | { t: 'timed'; mods: Mods; turns: number; label: string } | { t: 'xp'; v: number };
export interface TrailEventInst { def: string; army?: string; region?: string; title: string; text: string; art: string; choices: { label: string; hint?: string; minigame?: 'hunt' | 'river' }[] }

export interface DiploOffer { propose: 'peace' | 'trade' | 'nap' | 'alliance' | 'vassal' | 'war' | 'gift' | 'joinWar'; give?: number; ask?: number; target?: FactionId }

export type Command =
  | { t: 'move'; army: string; to: Vec2 }                       // also attacks / enters / merges when target holds something
  | { t: 'attack'; army: string; target: string }               // enemy army id
  | { t: 'siege'; army: string; region: string; assault: boolean }
  | { t: 'enter'; army: string; region: string } | { t: 'leave'; army: string }
  | { t: 'stance'; army: string; stance: Stance }
  | { t: 'recruit'; region: string; unit: string } | { t: 'cancelRecruit'; region: string; index: number }
  | { t: 'takeGarrison'; region: string; army: string; uids: string[] } | { t: 'leaveGarrison'; region: string; army: string; uids: string[] }
  | { t: 'disband'; army: string; uid: string } | { t: 'merge'; from: string; to: string; uids?: string[] } | { t: 'split'; army: string; uids: string[]; general?: string }
  | { t: 'hire'; region: string; char: string }                  // creates army with general from pool
  | { t: 'build'; region: string; chain: ChainId } | { t: 'cancelBuild'; region: string } | { t: 'demolish'; region: string; chain: ChainId }
  | { t: 'tax'; region: string; level: 0 | 1 | 2 | 3 } | { t: 'research'; tech: string }
  | { t: 'diplo'; to: FactionId; offer: DiploOffer } | { t: 'power'; id: string; region?: string; army?: string; faction?: FactionId }
  | { t: 'moveAgent'; char: string; to: Vec2 } | { t: 'agent'; char: string; action: AgentAction; region?: string; army?: string } | { t: 'hireAgent'; region: string }
  | { t: 'skill'; char: string; skill: string }
  | { t: 'resolveBattle'; mode: 'auto' | 'retreat' } | { t: 'battleResult'; result: BattleResult }
  | { t: 'choose'; index: number; /** score 0..1 from a minigame */ score?: number } | { t: 'answerOffer'; accept: boolean } | { t: 'captured'; option: 'occupy' | 'loot' | 'raze' } | { t: 'epitaph'; text: string };
export type AgentAction = 'spy' | 'sabotage' | 'convert' | 'charm' | 'assassinate';

/** Emitted by the sim for the view to animate and HUD to announce. In order. */
export type SimEvent =
  | { t: 'armyMove'; army: string; path: Vec2[]; faction: FactionId } | { t: 'armySpawn'; army: string } | { t: 'armyGone'; army: string; at: Vec2; reason: 'destroyed' | 'merged' | 'disbanded' | 'retreat' }
  | { t: 'agentMove'; char: string; path: Vec2[] } | { t: 'agentResult'; char: string; ok: boolean; text: string }
  | { t: 'battle'; at: Vec2; attacker: FactionId; defender: FactionId; winner: 0 | 1; text: string; region?: string }
  | { t: 'siegeStart'; army: string; region: string } | { t: 'regionTaken'; region: string; from: FactionId; to: FactionId } | { t: 'built'; region: string; chain: ChainId; level: number } | { t: 'recruited'; region: string; unit: string }
  | { t: 'tech'; id: string } | { t: 'treaty'; a: FactionId; b: FactionId; treaty: Treaty } | { t: 'factionDead'; faction: FactionId } | { t: 'factionTurn'; faction: FactionId } | { t: 'turnStart'; turn: number }
  | { t: 'toast'; kind: LogEntry['kind']; text: string; at?: Vec2 } | { t: 'levelUp'; char: string } | { t: 'gameOver'; victory: CampaignState['victory'] } | { t: 'tombstone'; at: Vec2 };
export interface CmdResult { ok: boolean; reason?: string; events: SimEvent[]; /** e.g. diplomacy reply line */ text?: string }
export interface MovePreview { path: Vec2[]; /** index in path reachable this turn */ reach: number; turns: number; cost: number; action: 'move' | 'attack' | 'siege' | 'enter' | 'merge' | 'none'; targetId?: string; rivers: number }

export interface NewCampaignOpts { player: FactionId; difficulty: 0 | 1 | 2 | 3; seed: number; party: string[] }

export interface CampaignSimApi {
  state: CampaignState;
  issue(cmd: Command): CmdResult;
  /** Ends player's turn / continues the AI round. Returns when player input is needed (state.pending non-empty) or it is the player's turn again. Call again after resolving pendings while state.current !== player. */
  advance(): SimEvent[];
  preview(army: string, to: Vec2): MovePreview;
  /** cells (nav grid 240x192, 1 unit each) reachable this turn */
  reachable(army: string): Set<number>;
  regionAt(x: number, z: number): string | null;
  /** 240x192 region index grid for borders; index into REGIONS, 255 = none/ocean */
  regionGrid: Uint8Array;
  income(f: FactionId): TurnReport; armyStrength(a: Army): number; mods(f: FactionId): Mods;
  recruitable(region: string): { def: UnitDef; ok: boolean; reason?: string; cost: number; turns: number }[];
  buildable(region: string): { chain: ChainId; level: number; cost: number; turns: number; ok: boolean; reason?: string }[];
  /** AI attitude: would accept? -1..1 plus reasons */
  evaluate(to: FactionId, offer: DiploOffer): { score: number; reasons: string[] };
  visible(x: number, z: number): boolean;
  serialize(): string;
}

/* ───────────── campaign view ───────────── */
export type Selection = { kind: 'army'; id: string } | { kind: 'region'; id: string } | { kind: 'agent'; id: string } | null;

/* ───────────── battle ───────────── */
export interface SideSetup { faction: FactionId; name: string; general: Character | null; units: UnitInst[]; mods: Mods; morale: number; isPlayer: boolean }
export type Weather = 'clear' | 'rain' | 'snow' | 'dust' | 'fog' | 'smoke';
export interface BattleSetup {
  id: string; seed: number; sides: [SideSetup, SideSetup]; /** 0 attacks 1 */
  region: string; at: Vec2; biome: Biome; elevation: number; month: number; weather: Weather; hour: number;
  river: boolean; siege: null | { walls: 0 | 1 | 2 | 3; size: 1 | 2 | 3 | 4; arch: ArchStyle; landmark?: LandmarkId };
  playerSide: 0 | 1 | null; difficulty: 0 | 1 | 2 | 3;
}
export interface BattleResult { id: string; winner: 0 | 1; seconds: number; sides: [SideResult, SideResult]; heroKills: number; mvp?: string }
export interface SideResult { units: { uid: string; remaining: number; kills: number }[]; generalDead: boolean; lost: number; kills: number }

export type StructureKind = 'house' | 'shop' | 'tower' | 'hall' | 'barn' | 'tent' | 'ruin' | 'landmark';
export type TreeKind = 'fir' | 'redwood' | 'pine' | 'aspen' | 'oak' | 'joshua' | 'sage' | 'cactus' | 'dead' | 'palm' | 'rock' | 'redrock';
export type PropKind = 'car' | 'bus' | 'rv' | 'sign_highway' | 'sign_trail' | 'billboard' | 'portapotty' | 'tent' | 'barricade' | 'cone' | 'mailbox' | 'grill' | 'fence' | 'powerline' | 'wagon' | 'hay' | 'crate' | 'barrel' | 'streetlight' | 'cart' | 'couch' | 'trampoline' | 'flamingo' | 'cooler' | 'tombstone';
export interface WallSeg { id: number; ax: number; az: number; bx: number; bz: number; height: number; hp: number; hpMax: number; gate: boolean; tower: boolean; broken: boolean }
/** Deterministic battlefield, generated from BattleSetup. Metres. Origin at centre. x,z in [-size/2,size/2]. Attacker (side 0) deploys at -z, defender +z. */
export interface BattleField {
  size: number; grid: number /* samples per side */; heights: Float32Array /* row-major z*grid+x */;
  heightAt(x: number, z: number): number; /** 0 ok, 1 slow (forest/shallows), 2 blocked */ costAt(x: number, z: number): number;
  waterY: number | null; river: { x: number; z: number; w: number; ford: boolean }[] | null;
  trees: { x: number; z: number; s: number; r: number; kind: TreeKind }[];
  structures: { x: number; z: number; r: number; w: number; d: number; h: number; kind: StructureKind; seed: number }[];
  props: { x: number; z: number; r: number; kind: PropKind; seed: number }[];
  roads: { x: number; z: number }[][];
  walls: WallSeg[]; /** siege capture point */ capture: { x: number; z: number; r: number } | null;
  deploy: [Rect, Rect]; seed: number;
}
export interface Rect { x0: number; z0: number; x1: number; z1: number }

export const enum Anim { Idle = 0, Walk = 1, Run = 2, Attack = 3, Shoot = 4, Brace = 5, Hit = 6, Die = 7, Dead = 8, Cheer = 9, Flee = 10, Climb = 11 }
/** Structure-of-arrays for every soldier; view reads, sim writes. */
export interface Soldiers {
  n: number; x: Float32Array; y: Float32Array; z: Float32Array; rot: Float32Array; speed: Float32Array;
  anim: Uint8Array; /** seconds since anim began */ animT: Float32Array; hp: Float32Array; unit: Uint16Array /* index into sim.units */; seed: Float32Array /* 0..1 */; /** 1 = alive or corpse visible */ show: Uint8Array;
}
export type Formation = 'line' | 'loose' | 'column' | 'wedge' | 'square' | 'mob';
export interface BUnit {
  index: number; uid: string; side: 0 | 1; def: UnitDef; first: number /* soldier index */; count: number /* initial soldiers */; alive: number;
  x: number; z: number; facing: number; width: number /* formation frontage m */; formation: Formation;
  morale: number /* 0..100 */; fatigue: number /* 0..100 */; ammo: number; kills: number; xp: number;
  state: 'idle' | 'moving' | 'fighting' | 'shooting' | 'routing' | 'shattered' | 'dead'; running: boolean; fireAtWill: boolean; guard: boolean; skirmish: boolean;
  target: number | null; dest: { x: number; z: number; facing: number } | null; isGeneral: boolean; possessed: boolean;
  abilities: { id: AbilityId; cd: number; active: number }[]; effects: string[]; statusText?: string;
}
export type BattleOrder =
  | { t: 'move'; units: number[]; x: number; z: number; facing?: number; width?: number; run?: boolean; queue?: boolean }
  | { t: 'attack'; units: number[]; target: number; run?: boolean } | { t: 'attackWall'; units: number[]; wall: number }
  | { t: 'halt'; units: number[] } | { t: 'formation'; units: number[]; formation: Formation } | { t: 'toggle'; units: number[]; what: 'running' | 'fireAtWill' | 'guard' | 'skirmish' }
  | { t: 'ability'; unit: number; id: AbilityId; x?: number; z?: number } | { t: 'place'; unit: number; x: number; z: number; facing: number; width: number } | { t: 'withdraw'; units: number[] };
/** Third-person control. The view fills this each frame while possessing. */
export interface HeroInput { mx: number; mz: number /* world-space move dir */; yaw: number; run: boolean; attack: boolean; heavy: boolean; block: boolean; dodge: boolean; shoot: boolean; aimX: number; aimY: number; aimZ: number; special: boolean }
export interface HeroState { soldier: number; unit: number; hp: number; hpMax: number; stamina: number; combo: number; kills: number; specialCd: number }
export type BattleEvent =
  | { t: 'missile'; kind: Missile; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; dur: number; arc: number; splash: number; side: 0 | 1 }
  | { t: 'impact'; kind: Missile; x: number; y: number; z: number; splash: number } | { t: 'hit'; x: number; y: number; z: number; heavy: boolean; block: boolean } | { t: 'death'; soldier: number; x: number; y: number; z: number; heavy: boolean }
  | { t: 'charge'; unit: number; x: number; z: number } | { t: 'rout'; unit: number } | { t: 'rally'; unit: number } | { t: 'shatter'; unit: number } | { t: 'ability'; unit: number; id: AbilityId; x: number; z: number; r: number }
  | { t: 'wall'; wall: number; x: number; z: number; broken: boolean } | { t: 'bark'; unit: number; text: string } | { t: 'announce'; text: string; tone: 'good' | 'bad' | 'info' } | { t: 'capture'; pct: number; side: 0 | 1 } | { t: 'heroHit'; dmg: number } | { t: 'heroKill'; n: number } | { t: 'heroDead' } | { t: 'end'; winner: 0 | 1 };

export interface BattleSimApi {
  setup: BattleSetup; field: BattleField; soldiers: Soldiers; units: BUnit[];
  phase: 'deploy' | 'fight' | 'over'; time: number; /** 0..1 side-0 share */ balance: number; captureProgress: number; timeLimit: number;
  begin(): void; /** fixed-step internally; call with real dt * speed */ step(dt: number): void; /** ignores units not owned by `side` */ order(o: BattleOrder, side: 0 | 1): void;
  /** Which side this client commands (null = spectating AI v AI). */ localSide: 0 | 1 | null; /** sides driven by the built-in AI */ ai: [boolean, boolean];
  /** Third-person possession is per side so both online players can do it. null releases; returns false if impossible. */ possess(side: 0 | 1, unit: number | null): boolean;
  heroes: [HeroState | null, HeroState | null]; inputs: [HeroInput, HeroInput];
  /** online: both players pressed start. Offline begin() is immediate. */ ready?: [boolean, boolean];
  drain(): BattleEvent[]; concede(side: 0 | 1): void; result(): BattleResult;
}

/* ───────────── online ───────────── */
export type BoardId = 'campaign' | 'daily' | 'hunt' | 'elo';
export interface ScoreRow { rank: number; name: string; faction: FactionId | null; score: number; detail: string; at: number; me?: boolean }
export interface ArmyList { faction: FactionId; name: string; units: string[] /* UnitDef ids, first is the general's bodyguard */ }
/** Everything the app can ask of the backend. Implemented by src/net/client.ts; every call resolves (never throws) and degrades offline. */
export interface NetApi {
  callsign: string; setCallsign(n: string): void; online: boolean;
  submit(board: BoardId, score: number, faction: FactionId | null, detail: string, day?: string): Promise<{ ok: boolean; rank?: number; reason?: string }>;
  top(board: BoardId, day?: string): Promise<ScoreRow[]>;
}

/* ───────────── app shell ───────────── */
export interface Screen { /** called every animation frame by the engine */ update(dt: number, t: number): void; resize?(w: number, h: number): void; dispose(): void }
export type MusicMood = 'menu' | 'campaign' | 'winter' | 'battle' | 'siege' | 'victory' | 'defeat' | 'trail' | 'silence';
export type Sfx = 'click' | 'hover' | 'open' | 'close' | 'coin' | 'build' | 'march' | 'horn' | 'turn' | 'error' | 'event' | 'death' | 'levelup' | 'treaty' | 'war' | 'bell'
  | 'sword' | 'hit' | 'block' | 'shoot' | 'gun' | 'explosion' | 'fire' | 'splat' | 'glass' | 'honk' | 'crowdCheer' | 'crowdPanic' | 'charge' | 'wallBreak' | 'bass' | 'beep' | 'goose' | 'laser' | 'splash';
export interface AudioApi { unlock(): void; music(m: MusicMood, f?: FactionId): void; sfx(s: Sfx, o?: { vol?: number; pan?: number; rate?: number }): void; /** 0..1 battle loudness bed */ ambience(kind: 'none' | 'wind' | 'birds' | 'battle' | 'rain', level?: number): void; setVolumes(master: number, music: number, sfx: number): void }

/* ───────────── shell interfaces between modules (implemented by src/game.ts) ───────────── */
export interface CampaignViewApi { selection: Selection; select(s: Selection): void; refresh(): void; play(events: SimEvent[], fast: boolean): Promise<void>; focus(p: Vec2, zoom?: number): void; setInputEnabled(b: boolean): void; miniMap(canvas: HTMLCanvasElement): void }
export interface BattleViewApi { selected: number[]; setSelected(ids: number[]): void; mode: 'command' | 'hero'; enterHero(unit: number): void; exitHero(): void; focusUnit(i: number): void; setInputEnabled(b: boolean): void; speed: number; paused: boolean; onEvents(cb: (e: BattleEvent[]) => void): void; /** project world → CSS px for floating labels; null if behind camera */ project(x: number, y: number, z: number): { x: number; y: number; d: number } | null; /** camera ground focus, for minimap */ camFocus(): { x: number; z: number; yaw: number }; panTo(x: number, z: number): void }
/** What the campaign HUD may call. `issue` runs the command, animates resulting events and refreshes everything. */
export interface GameApi {
  sim: CampaignSimApi; view: CampaignViewApi; audio: AudioApi; net: NetApi; busy: boolean;
  issue(cmd: Command): Promise<CmdResult>; endTurn(): Promise<void>; save(slot: string): boolean; saves(): { slot: string; label: string; at: number }[]; load(slot: string): Promise<void>; quitToTitle(): void; openLeaderboards(): void; openDevices(): void; /** one line about cloud saves */ cloudNote(): string;
}
export interface TitleApi { audio: AudioApi; net: NetApi; onNew(): void; onContinue(): void; onLoad(slot: string): void; saves(): { slot: string; label: string; at: number }[]; onCustomBattle(): void; onOnline(): void; onDaily(): void; onLeaderboards(): void; onHunt(): void; onSettings(): void; onDevices(): void; linked(): boolean }
