/**
 * Rules shared by the browser and the Worker. Pure: no DOM, no Workers globals.
 * Value imports are relative on purpose so both bundlers resolve them without alias config.
 */
import type { ArmyList, BoardId, FactionId, Weather } from '../core/types';
import { UNIT } from '../data/units';
import { FACTION } from '../data/factions';
import { REGION } from '../data/regions';

/* ───────────── limits ───────────── */
export const BUDGET_DEFAULT = 6000, BUDGET_MIN = 2000, BUDGET_MAX = 12000, MAX_UNITS = 14;
export const DEPLOY_SECONDS = 60, MATCH_GRACE_MS = 20_000, LOBBY_GRACE_MS = 30_000, COUNTDOWN_MS = 3000, REPORT_MS = 15_000, /** both battlefields must be up by then */ INIT_MS = 60_000, /** nothing lasts longer than this */ MATCH_LIFE_MS = 40 * 60_000;
export const MAX_SPECTATORS = 8, MAX_JSON = 16_384, MAX_BIN = 65_536;
export const WEATHERS: Weather[] = ['clear', 'rain', 'snow', 'dust', 'fog', 'smoke'];
export const BOARDS: BoardId[] = ['campaign', 'daily', 'hunt', 'elo'];
/** highest believable score per board; anything above is rejected */
export const SCORE_CAP: Record<BoardId, number> = { campaign: 90_000, daily: 20_000, hunt: 20_000, elo: 0 };

/* ───────────── room codes ───────────── */
/** no I, L, O, Q, U, V: nothing that is misheard over a radio or misread on a napkin */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPRSTWXYZ';
export const CODE_LEN = 4;
export const makeCode = (rand: () => number, len = CODE_LEN) => Array.from({ length: len }, () => CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)]).join('');
export const cleanCode = (s: unknown): string | null => { const c = String(s ?? '').toUpperCase().replace(/[^A-Z]/g, ''); return (c.length === 4 || c.length === 5) && [...c].every(x => CODE_ALPHABET.includes(x)) ? c : null; };

/* ───────────── linked devices and cloud saves ───────────── */
/** pairing codes work once and expire quickly; recovery codes are twice as long and last until replaced */
export const LINK_LEN = 8, RECOVERY_LEN = 16, LINK_MS = 10 * 60_000, MAX_DEVICES = 10;
export const cleanLink = (s: unknown): string | null => { const c = String(s ?? '').slice(0, 80).toUpperCase().replace(/[^A-Z]/g, ''); return (c.length === LINK_LEN || c.length === RECOVERY_LEN) && [...c].every(x => CODE_ALPHABET.includes(x)) ? c : null; };
/** ABCDEFGH -> ABCD EFGH */
export const spaced = (c: string) => c.replace(/(.{4})(?=.)/g, '$1 ');
export const SAVE_SLOTS = ['auto', '1', '2', '3'] as const;
export type SaveSlot = typeof SAVE_SLOTS[number];
export const isSlot = (s: unknown): s is SaveSlot => (SAVE_SLOTS as readonly unknown[]).includes(s);
/** characters, packed. A late campaign is about 40,000 */
export const MAX_SAVE = 600_000;
export interface SaveMeta { slot: SaveSlot; /** goes up by one with every write */ rev: number; at: number; label: string; /** human name of the device that wrote it */ device: string; /** id of the browser that wrote it */ by: string }
export type PutResult = { ok: true; rev: number } | { ok: false; reason: string; /** somebody else wrote since `base` */ conflict?: SaveMeta };

/* ───────────── names ───────────── */
const rot13 = (s: string) => s.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97));
/** matched anywhere, after un-leeting. Stored rot13 so the source stays readable at work. */
const BAD_ANY = ['shpx', 'fuvg', 'phag', 'avttre', 'avttn', 'snttbg', 'ergneq', 'juber', 'encvfg', 'cbea', 'uvgyre', 'xvxr', 'genaal', 'crqb', 'wvmm', 'qvyqb', 'cravf', 'intvan', 'oybjwbo', 'jrgonpx', 'puvax', 'fcvpf'].map(rot13);
/** matched only as whole words (Scunthorpe has suffered enough) */
const BAD_WORD = ['nff', 'nffubyr', 'gjng', 'gvgf', 'pbpx', 'qvpx', 'chffl', 'fyhg', 'encr', 'snt', 'anmv', 'xxx', 'fcvp', 'phz', 'pbba', 'qlxr', 'ovgpu', 'onfgneq', 'nany', 'nahf'].map(rot13);
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', '$': 's', '!': 'i', '|': 'i' };
export function isProfane(s: string): boolean {
  const low = s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9@$!|]+/).map(t => /^[0-9]+$/.test(t) ? '0' : t.replace(/[0134578@$!|]/g, c => LEET[c] ?? c).replace(/[^a-z]/g, ''));
  /* "f u c k" and "f.u.c.k" arrive as single letters: glue those runs back together */
  const words: string[] = []; let run = ''; for (const t of [...low, '0']) { if (t.length === 1 && t !== '0') { run += t; continue; } if (run) words.push(run); run = ''; if (t !== '0') words.push(t); }
  const flat = (w: string) => w.replace(/(.)\1+/g, '$1');
  return words.some(w => !/scunthorpe|shiitake|matsushita|hitchcock/.test(w) && (BAD_WORD.includes(w) || BAD_ANY.some(b => w.includes(b) || flat(b).length > 3 && flat(w).includes(flat(b)))));
}
/** Returns a safe callsign or null if it cannot be saved. */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.slice(0, 80).normalize('NFKC').replace(/<[^>]*>/g, '').replace(/[^\p{L}\p{N} .'\-_!?&#]/gu, '').replace(/\s+/g, ' ').trim();
  const cut = [...s].slice(0, 20).join('').trim();
  if ([...cut].length < 2 || !/[\p{L}\p{N}]/u.test(cut) || isProfane(cut)) return null;
  return cut;
}
/** angle brackets, control characters, zero-width and bidi overrides */
const JUNK = /[<>\x00-\x1f\x7f\u200b-\u200f\u2028-\u202e]/g;
/** one line of plain text for score details and army names */
export function cleanText(raw: unknown, max = 80): string {
  if (typeof raw !== 'string') return '';
  const s = raw.slice(0, max * 3).normalize('NFKC').replace(/<[^>]*>/g, '').replace(JUNK, '').replace(/\s+/g, ' ').trim().slice(0, max);
  return isProfane(s) ? '' : s;
}
const DUSTY = ['Dusty', 'Soggy', 'Reluctant', 'Overcaffeinated', 'Lukewarm', 'Unpermitted', 'Gluten-Free', 'Suspicious', 'Artisanal', 'Feral', 'Laminated', 'Retired', 'Windblown', 'Discount', 'Sunburnt', 'Passive', 'Haunted', 'Municipal'];
const NOUNS = ['Casserole', 'Oxen', 'Thermostat', 'Trebuchet', 'Potluck', 'Raccoon', 'Minivan', 'Wagon', 'Goose', 'Cooler', 'Traffic Cone', 'Biscuit', 'Moose', 'Tarp', 'Brisket', 'Kayak', 'Axle', 'Flannel'];
export function randomCallsign(rand: () => number): string {
  for (let i = 0; i < 40; i++) { const s = `${DUSTY[Math.floor(rand() * DUSTY.length)]} ${NOUNS[Math.floor(rand() * NOUNS.length)]} ${100 + Math.floor(rand() * 900)}`; if (s.length <= 20) return s; }
  return 'Dusty Casserole 417';
}

/* ───────────── elo ───────────── */
export const ELO_START = 1000, ELO_K = 32;
/** rating change for player A. score: 1 win, 0 loss. */
export const eloDelta = (a: number, b: number, score: number, k = ELO_K) => Math.round(k * (score - 1 / (1 + 10 ** ((b - a) / 400))));
/** acceptable rating gap after waiting `sec` seconds in quick match */
export const matchWindow = (sec: number) => sec > 24 ? Infinity : 80 + sec * 30;

/* ───────────── days ───────────── */
export const isDay = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d + 'T00:00:00Z'));
/** today (UTC), or yesterday for half an hour past midnight so a battle in progress still counts */
export const dayOk = (d: string, now: number) => isDay(d) && (d === new Date(now).toISOString().slice(0, 10) || d === new Date(now - 30 * 60e3).toISOString().slice(0, 10));

/* ───────────── armies and rooms ───────────── */
export const armyCost = (units: string[]) => units.reduce((s, u) => s + (UNIT[u]?.cost ?? 0), 0);
/** null when legal, otherwise a sentence for the player */
export function armyProblem(a: ArmyList | null | undefined, budget: number): string | null {
  if (!a || typeof a !== 'object' || !Object.hasOwn(FACTION, a.faction)) return 'Pick a faction first.';
  if (!Array.isArray(a.units) || !a.units.length) return 'An army needs at least one unit.';
  if (a.units.length > MAX_UNITS) return `${MAX_UNITS} units at most. The parking lot is full.`;
  for (const u of a.units) if (typeof u !== 'string' || !Object.hasOwn(UNIT, u) || UNIT[u].faction !== a.faction) return 'That unit does not work for this faction.';
  const c = armyCost(a.units); if (c > budget) return `Over budget by ${(c - budget).toLocaleString('en-US')} scrip.`;
  return null;
}
export function cleanArmy(a: unknown): ArmyList | null {
  const x = a as ArmyList; if (!x || typeof x !== 'object' || !Array.isArray(x.units) || x.units.length > MAX_UNITS) return null;
  if (typeof x.faction !== 'string' || !Object.hasOwn(FACTION, x.faction)) return null;
  return { faction: x.faction, name: cleanText(x.name, 40), units: x.units.filter(u => typeof u === 'string' && Object.hasOwn(UNIT, u) && UNIT[u].faction === x.faction) };
}
export interface RoomOpts { region: string; mode: 'field' | 'siege'; walls: 0 | 1 | 2 | 3; weather: Weather; hour: number; budget: number; /** unit scale .5 | .75 | 1 */ scale: number }
export const DEFAULT_OPTS: RoomOpts = { region: 'bakercity', mode: 'field', walls: 2, weather: 'clear', hour: 17, budget: BUDGET_DEFAULT, scale: .75 };
const num = (v: unknown, lo: number, hi: number, d: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
export function cleanOpts(o: unknown, base: RoomOpts = DEFAULT_OPTS): RoomOpts {
  const x = (o && typeof o === 'object' ? o : {}) as Partial<RoomOpts>;
  return {
    region: typeof x.region === 'string' && Object.hasOwn(REGION, x.region) ? x.region : base.region, mode: x.mode === 'siege' || x.mode === 'field' ? x.mode : base.mode,
    walls: Math.round(num(x.walls, 0, 3, base.walls)) as RoomOpts['walls'], weather: WEATHERS.includes(x.weather as Weather) ? x.weather as Weather : base.weather,
    hour: Math.round(num(x.hour, 0, 23, base.hour)), budget: Math.round(num(x.budget, BUDGET_MIN, BUDGET_MAX, base.budget) / 500) * 500, scale: [.5, .75, 1].includes(x.scale as number) ? x.scale as number : base.scale,
  };
}
export const isFaction = (f: unknown): f is FactionId => typeof f === 'string' && Object.hasOwn(FACTION, f);

/* ───────────── wire messages ───────────── */
export type Role = 'host' | 'guest' | 'spec';
export interface SeatPub { name: string; elo: number; army: ArmyList | null; ready: boolean; connected: boolean }
export interface MatchOutcome { winner: 'host' | 'guest' | null; reason: 'agreed' | 'forfeit' | 'disputed' | 'aborted'; elo?: { host: { before: number; after: number }; guest: { before: number; after: number } }; note?: string }
export interface RoomPub { code: string; ranked: boolean; public: boolean; phase: 'lobby' | 'countdown' | 'playing'; /** battlefield revision: goes up whenever the host changes something */ rev: number; opts: RoomOpts; seed: number; match: number; /** unique id of the current match; every report names it */ id: string; host: SeatPub | null; guest: SeatPub | null; spectators: number; last: MatchOutcome | null }
export interface OpenRoom { code: string; host: string; elo: number; faction: FactionId | null; mode: 'field' | 'siege'; region: string; budget: number; players: number; phase: RoomPub['phase'] }

/** client → room */
export type ToRoom =
  | { t: 'hello'; id: string; token: string; name?: string; spec?: boolean } | { t: 'army'; army: ArmyList } | { t: 'opts'; opts: Partial<RoomOpts> } | { t: 'public'; on: boolean } | { t: 'ready'; on: boolean; /** the battlefield revision the player was looking at */ rev?: number }
  | { t: 'relay'; d: unknown } | { t: 'live'; id: string } | { t: 'abort'; id: string; why?: string } | { t: 'report'; id: string; /** null = I cannot vouch for this ending */ winner: 0 | 1 | null } | { t: 'emote'; i: number } | { t: 'leave' };
/** room → client */
export type FromRoom =
  | { t: 'room'; you: Role; room: RoomPub } | { t: 'countdown'; ms: number } | { t: 'start'; room: RoomPub } | { t: 'relay'; from: Role; d: unknown }
  | { t: 'peer'; role: 'host' | 'guest'; connected: boolean; graceMs: number } | { t: 'forfeit'; id: string; winner: 0 | 1 } | { t: 'outcome'; id: string; outcome: MatchOutcome } | { t: 'abort'; id: string; reason: string } | { t: 'reported'; id: string }
  | { t: 'emote'; from: 'host' | 'guest'; i: number } | { t: 'error'; reason: string; fatal?: boolean };
/** client → lobby */
export type ToLobby = { t: 'hello'; id: string; token: string; name?: string } | { t: 'queue' } | { t: 'dequeue' };
/** lobby → client */
export type FromLobby = { t: 'stats'; online: number; queue: number; rooms: OpenRoom[] } | { t: 'match'; code: string; opponent: string; elo: number } | { t: 'queued'; elo: number } | { t: 'error'; reason: string; fatal?: boolean };
