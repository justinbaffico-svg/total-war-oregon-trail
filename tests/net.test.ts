import { describe, expect, it } from 'vitest';
import { Anim, type BattleEvent, type BattleSetup } from '@/core/types';
import { UNIT } from '@/data/units';
import { makeField } from '@/battle/sim/field';
import { SnapDecoder, SnapEncoder, angle8, checkInit, decodeInput, describe as describeSim, emptyInput, encodeInput, type Snapshot } from '@/net/codec';
import { HostSession, RemoteBattleSim, cleanOrder, type Peer } from '@/net/remote';
import { CODE_ALPHABET, armyCost, armyProblem, cleanCode, cleanName, cleanOpts, cleanText, dayOk, eloDelta, isProfane, makeCode, matchWindow, randomCallsign, SCORE_CAP } from '@/net/shared';
import { ALL_FACTIONS, PRESETS, buildArmy, buildSetup, dailyChallenge, emotes, maxScore, scoreBattle } from '@/online/rules';
import { DEFAULT_OPTS } from '@/net/shared';
import { StubSim } from './net-stub';

const setup = (over: Partial<typeof DEFAULT_OPTS> = {}): BattleSetup => buildSetup({ id: 't', seed: 99, opts: { ...DEFAULT_OPTS, ...over }, playerSide: 0, armies: [{ faction: 'dads', name: '', units: buildArmy('dads', 6000) }, { faction: 'tech', name: '', units: buildArmy('tech', 6000, PRESETS[3]) }] });
const angle = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe('snapshot codec', () => {
  it('keeps every soldier within tolerance over a whole battle and stays small', () => {
    const sim = new StubSim(setup()), enc = new SnapEncoder(sim), dec = new SnapDecoder(describeSim(sim, 'm1')); sim.begin(); let bytes = 0, frames = 0, worst = 0, last: Snapshot | null = null;
    for (let t = 0; t < 120 && sim.phase === 'fight'; t += .09) {
      sim.step(.09); const ev = sim.drain(), buf = enc.encode({ stamp: t * 1000, ready: [true, true], deployLeft: 0, key: false }, ev), s = dec.decode(buf)!; expect(s).toBeTruthy(); bytes += buf.length; frames++; const S = sim.soldiers;
      for (let i = 0; i < S.n; i += 3) { if (!S.show[i]) continue; worst = Math.max(worst, Math.abs(s.x[i] - S.x[i]), Math.abs(s.z[i] - S.z[i])); if (s.flags[i] % 16 !== S.anim[i]) throw new Error('anim drift'); if (angle(angle8(s.rot[i]), S.rot[i]) > .24) throw new Error('rot drift'); }
      expect(s.events.filter(e => e.t === 'death').length).toBe(ev.filter(e => e.t === 'death').length); if (last) dec.recycle(last); last = s;
    }
    expect(worst).toBeLessThan(.13); const rate = bytes / (frames * .09) / 1024; console.log(`stub battle: ${sim.soldiers.n} soldiers, ${(bytes / frames).toFixed(0)} B/frame, ${rate.toFixed(1)} KB/s`); expect(rate).toBeLessThan(60);
  });
  it('restores from a key frame and refuses to guess after a gap', () => {
    const sim = new StubSim(setup()), enc = new SnapEncoder(sim), late = new SnapDecoder(describeSim(sim, 'm1')); sim.begin(); const f = (key = false) => enc.encode({ stamp: 0, ready: [false, true], deployLeft: 7, key }, sim.drain());
    f(); sim.step(1); expect(late.decode(f())).toBeNull(); sim.step(1); const s = late.decode(f(true))!; expect(s.key).toBe(true); expect(s.ready).toEqual([false, true]); expect(s.deployLeft).toBe(7); expect(Math.abs(s.x[5] - sim.soldiers.x[5])).toBeLessThan(.02); f(); expect(late.decode(f())).toBeNull();
  });
  it('round-trips units, heroes, walls, lift, attack restarts and every kind of event', () => {
    const sim = new StubSim(setup({ mode: 'siege', walls: 2, region: 'boise' })), enc = new SnapEncoder(sim), dec = new SnapDecoder(describeSim(sim, 'm1')), go = (ev: BattleEvent[] = []) => dec.decode(enc.encode({ stamp: 5, ready: [true, false], deployLeft: 0, key: false }, ev))!; go();
    const u = sim.units[2]; Object.assign(u, { morale: 41.5, state: 'routing', formation: 'wedge', target: 9, dest: { x: 12, z: -40, facing: 2 }, kills: 321, running: true, effects: ['wet'], statusText: 'Damp' }); sim.possess(1, sim.units.findIndex(x => x.side === 1)); sim.field.walls[0].hp = 77; sim.field.walls[1].broken = true; sim.soldiers.y[u.first] += 5; sim.soldiers.anim[4] = Anim.Attack; sim.soldiers.animT[4] = .8; go(); const p0 = go().flags[4]; sim.soldiers.animT[4] = 0;
    const ev: BattleEvent[] = [{ t: 'missile', kind: 'brisket', x0: 1, y0: 2, z0: 3, x1: -40, y1: 0, z1: 60, dur: 2.5, arc: 14, splash: 3, side: 1 }, { t: 'impact', kind: 'nail', x: 5, y: 1, z: 5, splash: 0 }, { t: 'death', soldier: 12, x: 0, y: 0, z: 0, heavy: true }, { t: 'bark', unit: 2, text: 'Bless your heart. “No.”' }, { t: 'end', winner: 1 }];
    const s = go(ev), all = [...s.events], m = all.find(e => e.t === 'missile')!; expect((s.flags[4] ^ p0) & 32).toBe(32); expect(m).toMatchObject({ kind: 'brisket', side: 1, dur: 2.5, arc: 14, splash: 3 }); expect(all.some(e => e.t === 'end' && e.winner === 1)).toBe(true); expect(all.find(e => e.t === 'bark')).toEqual(ev[3]); expect(all.find(e => e.t === 'death')).toMatchObject({ soldier: 12, heavy: true });
    const w = s.units[2]; expect(w.morale).toBe(41.5); expect(w.kills).toBe(321); expect(w.target).toBe(9); expect(w.dest!.x).toBeCloseTo(12, 1); expect(s.yoff[u.first]).toBeCloseTo(5, 0); expect(s.heroes[1]!.hpMax).toBe(300);
  });
  it('packs hero input and clamps nonsense', () => {
    const i = { ...emptyInput(), mx: .6, mz: -.8, yaw: -1.2, attack: true, dodge: true, aimX: 12.5, aimY: 1.5, aimZ: -80 }, o = emptyInput(); expect(decodeInput(encodeInput(i), o)).toBe(true); expect(o.mx).toBeCloseTo(.6, 1); expect(o.yaw).toBeCloseTo(-1.2, 2); expect(o).toMatchObject({ attack: true, dodge: true, heavy: false, aimX: 12.5, aimZ: -80 });
    const bad = encodeInput(i); new DataView(bad.buffer).setFloat32(6, NaN, true); expect(decodeInput(bad, o)).toBe(false); expect(decodeInput(new Uint8Array(3), o)).toBe(false);
  });
});

describe('hostile frames', () => {
  const S = setup(), fresh = () => { const sim = new StubSim(S), enc = new SnapEncoder(sim); sim.begin(); return { sim, enc, dec: new SnapDecoder(describeSim(sim, 'm1')), f: (key = false) => enc.encode({ stamp: 0, ready: [true, true], deployLeft: 0, key }, sim.drain()) }; };
  it('survives truncation at every length and random damage, and a bad frame changes nothing', () => {
    const { sim, dec, f } = fresh(); dec.decode(f()); sim.step(25); const good = f(); for (let n = 0; n < good.length; n += n < 200 ? 1 : 37) expect(dec.decode(good.subarray(0, n))).toBeNull(); expect(dec.decode(new Uint8Array(70000).fill(1))).toBeNull();
    let g = 7; const rnd = () => (g = (Math.imul(g, 1103515245) + 12345) >>> 0) / 4294967296; for (let k = 0; k < 1500; k++) { const b = good.slice(); for (let j = 0; j < 1 + rnd() * 6; j++) b[4 + Math.floor(rnd() * (b.length - 4))] = Math.floor(rnd() * 256); const d = new SnapDecoder(describeSim(sim, 'm1')); expect(() => d.decode(b)).not.toThrow(); }
    const s = dec.decode(good)!; expect(s).toBeTruthy(); for (let i = 0; i < sim.soldiers.n; i += 11) expect(Math.abs(s.z[i] - sim.soldiers.z[i])).toBeLessThan(.13);
  });
  it('a damaged frame asks for a key frame instead of throwing', () => {
    const { sim, f } = fresh(), said: string[] = [], r = new RemoteBattleSim(S, describeSim(sim, 'm1'), { json: d => said.push((d as Peer).t), bin: () => {}, backlog: () => 0 }, { side: 1, field: makeField(S) }); r.onBin(f()); sim.step(1); const bad = f(); r.onBin(bad.subarray(0, 40)); r.step(0); expect(r.units.length).toBe(sim.units.length); for (const junk of [null, 5, 'x', [], { t: 'pong', c: 'no' }, { t: 'result', result: { winner: 1, sides: [] } }]) r.onJson(junk as never); expect(said.filter(t => t === 'sync').length).toBeLessThanOrEqual(1);
  });
  it('accepts only a description of the agreed armies', () => {
    const sim = new StubSim(S, .75), ok = describeSim(sim, 'm1'), walls = sim.field.walls.length, t = (f: (d: any) => void, scale = .75) => { const d = structuredClone(ok) as any; f(d); return typeof checkInit(d, S, scale, 'm1', walls); }; expect(t(() => {})).toBe('object');
    for (const f of [(d: any) => { d.match = 'm2'; }, (d: any) => { d.n = 1e9; }, (d: any) => { d.units.pop(); }, (d: any) => { d.units[3].def = 'moose'; }, (d: any) => { d.units[3].def = '__proto__'; }, (d: any) => { d.units[0].count = 6e8; }, (d: any) => { d.units[1].first = -5; }, (d: any) => { d.units[2].side = 1; }, (d: any) => { d.units = null; }, (d: any) => { d.walls = 9999; }, (d: any) => { d.timeLimit = Infinity; }, (d: any) => { d.units[0].abilities = ['nuke']; }, (d: any) => { d.units[0].width = NaN; }]) expect(t(f), String(f)).toBe('string'); expect(t(() => {}, .5)).toBe('string'); for (const x of [null, 3, [], {}]) expect(typeof checkInit(x, S, 1, 'm1', walls)).toBe('string');
  });
  it('rules on the ending itself', () => {
    const end = (winner: 0 | 1, before: (s: StubSim, ev: BattleEvent[]) => void, concede = false) => { const sim = new StubSim(S, .5), enc = new SnapEncoder(sim), r = new RemoteBattleSim(S, describeSim(sim, 'm1'), { json: () => {}, bin: () => {}, backlog: () => 0 }, { side: 1, field: makeField(S) }), go = (ev: BattleEvent[], key = false) => r.onBin(enc.encode({ stamp: 0, ready: [true, true], deployLeft: 0, key }, ev)); sim.begin(); go([]); sim.step(1); go(sim.drain()); go([]); const ev: BattleEvent[] = []; before(sim, ev); if (ev.length) go(ev); if (concede) r.concede(1); sim.phase = 'over'; for (const u of sim.units) if (u.side !== winner) u.state = 'shattered'; go([{ t: 'end', winner }], true); return r.verdict; }, rout = (side: number) => (s: StubSim, ev: BattleEvent[]) => { for (const u of s.units) if (u.side === side) ev.push({ t: 'rout', unit: u.index }); };
    expect(end(0, rout(1))).toBe(0); expect(end(1, rout(0))).toBe(1); /* host simply declares victory */ expect(end(0, () => {})).toBeNull(); /* host claims it while its own army is the one running */ expect(end(0, rout(0))).toBe(1); /* host quits */ expect(end(1, () => {})).toBe(1); /* I quit */ expect(end(0, () => {}, true)).toBe(0); /* out of time belongs to the defender */ expect(end(0, s => { s.time = 899.5; })).toBe(1);
    expect(end(0, (s, ev) => { rout(1)(s, ev); ev.push({ t: 'rally', unit: s.units.length - 1 }); })).toBeNull();
  });
});

describe('host and guest', () => {
  it('play the same battle to the same winner', async () => {
    const s = setup(), toGuest: (() => void)[] = [], toHost: (() => void)[] = []; let guest: RemoteBattleSim, init: any, hostWon = -1, guestWon = -1; const stub = new StubSim(s, .5);
    const host = new HostSession(stub, { json: d => { if ((d as Peer).t === 'init') init = d; else toGuest.push(() => guest.onJson(d as Peer)); }, bin: b => toGuest.push(() => guest.onBin(b)), backlog: () => 0 }, { match: 'm1', timeScale: 90, ticker: false, onEnd: r => { hostWon = r.winner; } });
    guest = new RemoteBattleSim({ ...s, playerSide: 1 }, init, { json: d => toHost.push(() => host.onJson(d as Peer)), bin: b => toHost.push(() => host.onBin(b)), backlog: () => 0 }, { side: 1, field: makeField(s), onEnd: (_, v) => { guestWon = v ?? -9; } }); expect(guest.mismatch).toBe(false);
    host.onJson({ t: 'loaded' }); guest.order({ t: 'formation', units: [stub.units.length - 1], formation: 'square' }, 1); guest.order({ t: 'halt', units: [0] }, 0); host.begin(); expect(host.phase).toBe('deploy'); guest.begin(); let bark = false;
    for (let k = 0; k < 400 && (hostWon < 0 || guestWon < 0); k++) { host.step(.016); toGuest.splice(0).forEach(f => f()); guest.step(.016); if (k === 5) host.emote(0, 'Hi'); if (host.drain().some(e => e.t === 'bark')) bark = true; toHost.splice(0).forEach(f => f()); await new Promise(r => setTimeout(r, 8)); }
    expect(bark).toBe(true); expect(stub.orders.map(o => o[1])).toEqual([1]); expect(hostWon).toBeGreaterThanOrEqual(0); expect(guestWon).toBe(hostWon); /* the stub reports heads at half scale, the guest at full strength */ expect(Math.abs(guest.result().sides[1].lost - host.result().sides[1].lost * 2)).toBeLessThan(12);
  });
  it('rebuilds orders from untrusted input', () => {
    expect(cleanOrder({ t: 'move', units: [1, 2], x: 1e4, z: 3, facing: 1, evil: 1 })).toEqual({ t: 'move', units: [1, 2], x: 400, z: 3, facing: 1 }); for (const bad of [null, 7, { t: 'move', units: ['a'], x: 0, z: 0 }, { t: 'move', units: [1], x: NaN, z: 0 }, { t: 'formation', units: [1], formation: 'conga' }, { t: 'rm' }, { t: 'halt', units: Array(99).fill(1) }]) expect(cleanOrder(bad)).toBeNull();
  });
});

describe('ratings, names and codes', () => {
  it('elo is zero-sum, K=32, and upsets pay more', () => { expect(eloDelta(1000, 1000, 1)).toBe(16); expect(eloDelta(1000, 1000, 0)).toBe(-16); expect(eloDelta(1000, 1400, 1)).toBeGreaterThan(28); for (const [a, b] of [[900, 1300], [1500, 1490], [1000, 2200]]) expect(eloDelta(a, b, 1) + eloDelta(b, a, 0)).toBe(0); expect(matchWindow(0)).toBeLessThan(matchWindow(10)); expect(matchWindow(30)).toBe(Infinity); });
  it('names', () => {
    for (const ok of ['Dusty Casserole 417', 'Gary', 'Scunthorpe Dave', 'Cassandra', 'Assistant Manager', 'José 2', 'Grape Ape', 'Peacock', 'Push It', 'Soggy Goose 455']) expect(cleanName(ok), ok).toBe(ok);
    for (const bad of ['', 'x', '   ', '....', 'F u c k', 'sh1thead', 'FUUUCK', 'A5S', 'n4zi dude', 42, null]) expect(cleanName(bad), String(bad)).toBeNull();
    expect(cleanName('<b>Gary</b>')).toBe('Gary'); expect(cleanName('<img src=x onerror=1>Al')).toBe('Al'); expect(cleanName('  a   b ')).toBe('a b'); expect([...cleanName('x'.repeat(60))!].length).toBe(20); expect(cleanText('Won in <i>12</i>s‮')).toBe('Won in 12s'); expect(isProfane('Classic Passenger')).toBe(false);
    for (let i = 0; i < 300; i++) { const n = randomCallsign(Math.random); expect(cleanName(n), n).toBe(n); }
  });
  it('codes', () => { for (let i = 0; i < 50; i++) expect(cleanCode(makeCode(Math.random))).toMatch(/^[A-Z]{4}$/); expect(/[ILOQUV]/.test(CODE_ALPHABET)).toBe(false); expect(cleanCode(' bk-rt ')).toBe('BKRT'); expect(cleanCode('OILS')).toBeNull(); expect(cleanCode('AB')).toBeNull(); });
  it('days', () => { const now = Date.parse('2031-04-15T23:30:00Z'); expect(dayOk('2031-04-15', now)).toBe(true); expect(dayOk('2031-04-16', now)).toBe(false); expect(dayOk('2031-04-14', now)).toBe(false); expect(dayOk('2031-04-15', now + 45 * 60e3)).toBe(true); expect(dayOk('2031-04-15', now + 61 * 60e3)).toBe(false); expect(dayOk('2031-04-17', now)).toBe(false); expect(dayOk('2031-04-1', now)).toBe(false); });
});

describe('armies', () => {
  it('presets are legal and spend most of the budget', () => { for (const f of ALL_FACTIONS) for (const p of PRESETS) for (const b of [3000, 6000, 9000]) { const units = buildArmy(f, b, p); expect(armyProblem({ faction: f, name: '', units }, b), `${f} ${p.id} ${b}`).toBeNull(); if (units.length < 14) expect(armyCost(units), `${f} ${p.id} ${b}`).toBeGreaterThan(b * .8); } });
  it('rejects cheating', () => { expect(armyProblem({ faction: 'dads', name: '', units: ['karens'] }, 6000)).toBeTruthy(); expect(armyProblem({ faction: 'wild', name: '', units: Array(15).fill('raccoons') }, 9000)).toBeTruthy(); expect(armyProblem({ faction: 'dads', name: '', units: Array(10).fill('hoa_board') }, 6000)).toMatch(/Over budget/); expect(armyProblem({ faction: '__proto__' as never, name: '', units: ['karens'] }, 6000)).toBeTruthy(); expect(cleanOpts({ region: 'constructor', budget: 1e9, walls: 9, weather: 'lava' })).toMatchObject({ region: DEFAULT_OPTS.region, budget: 12000, walls: 3, weather: 'clear' }); });
  it('every faction has six emotes', () => { for (const f of ALL_FACTIONS) expect(emotes(f).filter(Boolean).length, f).toBe(6); });
});

describe('daily challenge', () => {
  const days = Array.from({ length: 400 }, (_, i) => new Date(Date.parse('2031-01-01T12:00:00Z') + i * 864e5).toISOString().slice(0, 10));
  it('is identical for everyone and legal every day', () => { const titles = new Set<string>(); for (const d of days) { const a = dailyChallenge(d); expect(a).toEqual(dailyChallenge(d)); titles.add(a.title); expect(a.setup.playerSide).toBe(0); for (const s of a.setup.sides) { expect(s.units.length).toBeGreaterThan(0); expect(s.units.length).toBeLessThanOrEqual(14); for (const u of s.units) expect(UNIT[u.def]?.faction, u.def).toBe(s.faction); } } expect(titles.size).toBeGreaterThan(40); });
  it('every Tuesday is geese', () => { for (const d of days) if (new Date(d + 'T12:00:00Z').getUTCDay() === 2) expect(dailyChallenge(d).setup.sides[1].units.some(u => u.def === 'geese')).toBe(true); });
  it('is spicy but not absurd', () => { const r = days.map(d => { const s = dailyChallenge(d).setup, c = (k: 0 | 1) => armyCost(s.sides[k].units.map(u => u.def)); return c(1) / c(0); }); expect(Math.max(...r)).toBeLessThan(1.45); expect(Math.min(...r)).toBeGreaterThan(.5); });
  it('scores reward winning well and never beat the board cap', () => {
    const s = dailyChallenge('2031-04-15').setup, r = (winner: 0 | 1, left: number, lost: number, seconds: number, hero = 0) => scoreBattle({ id: 'x', winner, seconds, heroKills: hero, sides: [{ units: [{ uid: 'a', remaining: left, kills: 0 }], generalDead: false, lost, kills: 0 }, { units: [{ uid: 'b', remaining: winner ? 500 : 0, kills: 0 }], generalDead: !winner, lost: winner ? 100 : 600, kills: 0 }] }, s);
    expect(r(0, 500, 100, 200)).toBeGreaterThan(r(0, 200, 400, 200)); expect(r(0, 500, 100, 200)).toBeGreaterThan(r(0, 500, 100, 600)); expect(r(0, 10, 590, 890)).toBeGreaterThan(r(1, 0, 600, 100)); expect(r(0, 600, 0, 30, 999)).toBeLessThanOrEqual(maxScore(s)); for (const d of days) expect(maxScore(dailyChallenge(d).setup)).toBeLessThanOrEqual(SCORE_CAP.daily); expect(r(1, 0, 0, 0)).toBeGreaterThanOrEqual(0);
  });
});
