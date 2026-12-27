import '@fontsource/national-park/700.css'; import '@fontsource/national-park/800.css'; import '@fontsource/overpass/400.css'; import '@fontsource/vt323/400.css';
import type { AudioApi, CampaignState } from '@/core/types';
import { h } from '@/core/dom';
import { RNG } from '@/core/rng';
import { ART_KEYS, mountScene } from '@/oregon/scenes';
import { TRAIL_EVENTS } from '@/oregon/events';
import { getEvent, instantiate, resolveChoice } from '@/oregon/effects';
import { playHunt, playRiver, showEpitaph, showOutcome, showTrailEvent } from '@/oregon/ui';

const calls: string[] = [], audio: AudioApi = { unlock() {}, music() {}, sfx(s) { calls.push(s); if (calls.length > 400) calls.shift(); }, ambience() {}, setVolumes() {} };
const faction = (id: string) => ({ id, alive: true, scrip: 1240, food: 312, clout: 20, meter: 50, techs: [], research: null, relations: {}, powers: {}, pool: [], timedMods: [] });
const state = {
  version: 1, seed: 7, rngState: 7, turn: 14, month: 5, year: 2032, player: 'dads', difficulty: 1, current: 'dads', factions: Object.fromEntries(['deseret', 'chaz', 'dads', 'stumptown', 'tech', 'bigsky', 'highcmd', 'house', 'jefferson', 'wyoming', 'burners', 'spuds'].map(f => [f, faction(f)])),
  regions: { roseville: { id: 'roseville', owner: 'dads', pop: 90, order: 60, growth: 0, buildings: {}, queue: null, recruit: [], garrison: [], damage: 0, tax: 1 } },
  armies: { a1: { id: 'a1', faction: 'dads', name: 'The Third Lawn', general: null, units: [{ uid: 'u1', def: 'cargo_shorts', count: 80, xp: 0 }], pos: { x: 40, z: 90 }, mp: 10, mpMax: 14, stance: 'normal', supplies: 62, morale: 70, inside: null, sieging: null, siegeTurns: 0, path: null, hasParty: true } },
  chars: {}, party: [{ name: 'Dale', role: 'Driver', health: 88, ailment: null, alive: true }, { name: 'Margaret', role: 'Mechanic', health: 41, ailment: 'gas station sushi', alive: true }, { name: 'Big Steve', role: 'Cook', health: 74, ailment: null, alive: true }, { name: 'June', role: 'Medic', health: 12, ailment: 'dysentery', alive: true }, { name: 'DJ Trevor', role: 'DJ', health: 0, ailment: null, alive: false }],
  tombstones: [], log: [], pending: [], flags: {}, report: null, winner: null, victory: 'none', stats: {},
} as unknown as CampaignState;
const ui = document.getElementById('ui')!, bar = document.getElementById('bar')!, grid = document.getElementById('grid')!, q = new URLSearchParams(location.search), log = (x: unknown) => { (window as unknown as { last: unknown }).last = x; console.log(JSON.stringify(x)); return x; };
const play = async (id: string) => { const d = getEvent(id)!, ctx = { state, army: 'a1', region: 'roseville' }, c = await showTrailEvent(ui, instantiate(d, ctx), state, audio); const r = resolveChoice(state, ctx, d, c.index, c.score, new RNG(Date.now())); log({ ...c, ...r }); await showOutcome(ui, [r.text, ...r.notes].join('\n'), audio); for (const x of r.deaths) log(await showEpitaph(ui, x.name, x.cause)); };
const api = { state, calls, play, hunt: async (o = {}) => log(await playHunt(ui, audio, o)), river: async (o = {}) => log(await playRiver(ui, audio, o)), epitaph: async () => log(await showEpitaph(ui, 'Dale', 'dysentery')), outcome: () => showOutcome(ui, 'You floated across. {driver} wept, openly, and nobody said a thing about it.\n+200 scrip\n−14 supplies\nDale has died of dysentery.'.replace('{driver}', 'Dale'), audio), game: () => (document.querySelector('.oa') as unknown as { __game: unknown } | null)?.__game };
(window as unknown as { oregon: typeof api }).oregon = api;
const b = (t: string, f: () => unknown) => bar.append(h('button', { onclick: () => { void f(); } }, t));
b('Hunt', () => api.hunt()); b('Hunt (snow)', () => api.hunt({ month: 0, biome: 'alpine' })); b('Hunt (desert)', () => api.hunt({ month: 6, biome: 'desert' })); b('River', () => api.river()); b('River (winter)', () => api.river({ month: 0 })); b('Epitaph', api.epitaph); b('Outcome', api.outcome); b('Scenes', () => { location.search = '?scenes'; });
for (const e of TRAIL_EVENTS) b(e.id, () => play(e.id));
if (q.has('scenes')) { await document.fonts.load('12px VT323'); const only = q.get('scenes'); for (const k of ART_KEYS) { if (only && !only.split(',').includes(k)) continue; const c = document.createElement('canvas'); grid.append(h('div', null, k, c)); mountScene(c, k, { seed: 5 }); } }
if (q.has('run')) { const [f, a] = q.get('run')!.split(':'); if (f === 'play') void play(a); else void (api as unknown as Record<string, (x?: unknown) => unknown>)[f](a ? JSON.parse(a.replace(/;/g, ':')) : undefined); }
