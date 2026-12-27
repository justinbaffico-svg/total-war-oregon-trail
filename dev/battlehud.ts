/* HUD harness on the real sim and view. ?a=dads&b=deseret&siege=2&weather=rain&online=1&spec=1&q=medium&tips=1&n=14
   console: hud, view, sim, run(seconds) fast-forwards the sim and forwards events, log = recorded sfx */
import '@fontsource/national-park/500.css'; import '@fontsource/national-park/700.css'; import '@fontsource/national-park/800.css';
import '@fontsource/overpass/400.css'; import '@fontsource/overpass/600.css'; import '@fontsource/overpass/800.css'; import '@/ui/tokens.css'; import '@/ui/base.css';
import type { AudioApi, BattleSetup, FactionId, SideSetup, UnitInst, Weather } from '@/core/types';
import { settings } from '@/core/settings';
import { Engine } from '@/core/engine';
import { FACTION } from '@/data/factions';
import { rosterOf } from '@/data/units';
import { BattleSim } from '@/battle/sim';
import { BattleView } from '@/battle/view';
import { BattleHUD } from '@/ui/battle';
const P = new URLSearchParams(location.search), g = (k: string, d: string) => P.get(k) ?? d; settings.quality = g('q', 'medium') as never; if (!P.has('tips')) try { localStorage.setItem('twot.tips.battle', '1'); } catch { /* ignore */ } else localStorage.removeItem('twot.tips.battle');
const N = +g('n', '12'), army = (f: FactionId): UnitInst[] => { const r = rosterOf(f), ids = [...FACTION[f].startArmy, ...r.map(u => u.id)]; return Array.from({ length: N }, (_, i) => ids[i % ids.length]).map((d, i) => ({ uid: f + i, def: d, count: r.find(u => u.id === d)!.count, xp: i % 4 })); };
const side = (f: FactionId, me: boolean): SideSetup => ({ faction: f, name: FACTION[f].name, general: { id: f + 'g', name: FACTION[f].leader.name, faction: f, role: 'leader', level: 3, xp: 0, skillPoints: 0, skills: [], traits: [], age: 44, seed: 5, alive: true, loyalty: 90 }, units: army(f), mods: {}, morale: 75, isPlayer: me });
const a = g('a', 'dads') as FactionId, b = g('b', 'deseret') as FactionId, sg = +g('siege', '-1'), ps = P.has('spec') ? null : (+g('side', '0') as 0 | 1), online = P.has('online');
const setup: BattleSetup = { id: 'hud', seed: 7, sides: [side(a, ps === 0), side(b, ps === 1)], region: 'boise', at: { x: 0, z: 0 }, biome: g('biome', 'plains') as never, elevation: 600, month: 6, weather: g('weather', 'clear') as Weather, hour: 17, river: P.has('river'), siege: sg >= 0 ? { walls: sg as 2, size: 3, arch: FACTION[b].arch } : null, playerSide: ps, difficulty: 1 };
const log: string[] = [], audio: AudioApi = { unlock() {}, music() {}, sfx(s, o) { log.push(s + (o?.pan ? '@' + o.pan.toFixed(1) : '')); if (log.length > 400) log.shift(); }, ambience(k, l) { log.push(`amb:${k}:${l?.toFixed(2)}`); }, setVolumes() {} };
const engine = new Engine(document.getElementById('gl') as HTMLCanvasElement), sim = new BattleSim(setup, { scale: +g('scale', '1'), localSide: ps, ai: online ? [false, false] : undefined }), view = new BattleView(engine, sim), ui = document.getElementById('ui')!;
engine.set(view); const hud = new BattleHUD(ui, sim, view, audio, { online, onQuit: () => sim.concede(ps ?? 0) }); let hudMs = 0, hudN = 0; view.onEvents(e => hud.onEvents(e)); const up = view.update.bind(view); view.update = (dt, t) => { up(dt, t); const t0 = performance.now(); hud.update(dt); hudMs += performance.now() - t0; hudN++; }; view.skipIntro();
Object.assign(window, { hud, view, sim, engine, log, cost: () => { const r = +(hudMs / Math.max(1, hudN)).toFixed(3); hudMs = hudN = 0; return r; }, charge: () => { for (const u of sim.units) if (u.side === ps) sim.order({ t: 'attack', units: [u.index], target: sim.units.filter(e => e.side !== ps).sort((p, q) => Math.hypot(p.x - u.x, p.z - u.z) - Math.hypot(q.x - u.x, q.z - u.z))[0].index }, ps!); }, run: (s: number) => { for (let i = 0; i < s * 20; i++) { sim.step(.05); const e = sim.drain(); if (e.length) hud.onEvents(e.filter(x => x.t !== 'hit' && x.t !== 'missile' && x.t !== 'impact')); } } });
