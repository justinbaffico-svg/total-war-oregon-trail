import { describe, expect, it } from 'vitest';
import type { Biome, CampaignState, FactionId, TrailEventDef } from '@/core/types';
import { RNG } from '@/core/rng';
import { FACTIONS, PLAYABLE } from '@/data/factions';
import { REGIONS } from '@/data/regions';
import { UNIT } from '@/data/units';
import { ART_KEYS } from '@/oregon/art';
import { TRAIL_EVENTS } from '@/oregon/events';
import { applyFx, eligible, getEvent, goodness, instantiate, needsParty, odds, pickEvent, resolveChoice, tickParty, type EventContext, type When } from '@/oregon/effects';

function makeState(player: FactionId = 'dads', month = 5, turn = 12): CampaignState {
  const factions = Object.fromEntries(FACTIONS.map(f => [f.id, { id: f.id, alive: true, scrip: 1000, food: 300, clout: 20, meter: 50, techs: [], research: null, relations: {}, powers: {}, pool: [], timedMods: [] }]));
  const capital = FACTIONS.find(f => f.id === player)!.capital;
  return {
    version: 1, seed: 1, rngState: 1, turn, month, year: 2032, player, difficulty: 1, current: player, factions, chars: {}, tombstones: [], log: [], pending: [], flags: {}, report: null, winner: null, victory: 'none', stats: {},
    regions: Object.fromEntries(REGIONS.map(r => [r.id, { id: r.id, owner: r.id === capital ? player : 'wild', pop: 10, order: 60, growth: 0, buildings: {}, queue: null, recruit: [], garrison: [], damage: 0, tax: 1 }])),
    armies: { a: { id: 'a', faction: player, name: 'The Army', general: null, units: [{ uid: 'u1', def: 'cargo_shorts', count: 80, xp: 0 }, { uid: 'u2', def: 'garage_technical', count: 1, xp: 0 }], pos: { x: 10, z: 10 }, mp: 10, mpMax: 14, stance: 'normal', supplies: 60, morale: 60, inside: null, sieging: null, siegeTurns: 0, path: null, hasParty: true } },
    party: (['Driver', 'Mechanic', 'Cook', 'Medic', 'DJ'] as const).map((role, i) => ({ name: ['Dale', 'June', 'Big Steve', 'Margaret', 'Trevor'][i], role, health: 100, ailment: null, alive: true })),
  } as unknown as CampaignState;
}
const copy = (d: TrailEventDef) => [d.title, d.text, ...d.choices.flatMap(c => [c.label, c.hint ?? '', ...c.outcomes.map(o => o.text)])];

describe('event data', () => {
  it('has a deep, unique set', () => { expect(TRAIL_EVENTS.length).toBeGreaterThanOrEqual(70); expect(new Set(TRAIL_EVENTS.map(e => e.id)).size).toBe(TRAIL_EVENTS.length); expect(new Set(TRAIL_EVENTS.map(e => e.title)).size).toBe(TRAIL_EVENTS.length); });
  it('gives every playable faction at least two of its own', () => { for (const f of PLAYABLE) expect(TRAIL_EVENTS.filter(e => e.when.factions?.includes(f.id)).length, f.id).toBeGreaterThanOrEqual(2); });
  for (const d of TRAIL_EVENTS) it(`${d.id} is well formed`, () => {
    expect(ART_KEYS).toContain(d.art); expect(d.weight).toBeGreaterThan(0); expect(d.choices.length).toBeGreaterThanOrEqual(2); expect(d.choices.length).toBeLessThanOrEqual(4);
    for (const c of d.choices) {
      expect(c.outcomes.reduce((a, o) => a + o.p, 0)).toBeCloseTo(1, 5);
      for (const o of c.outcomes) { expect(o.p).toBeGreaterThan(0); expect(Number.isFinite(goodness(o.fx))).toBe(true); for (const f of o.fx) { if (f.t === 'unit') expect(UNIT[f.def], f.def).toBeTruthy(); if (f.t === 'scrip') expect(Math.abs(f.v)).toBeLessThanOrEqual(900); if (f.t === 'losses') expect(f.pct).toBeLessThanOrEqual(.1); if (f.t === 'mp') expect(Math.abs(f.v)).toBeLessThanOrEqual(1); } }
    }
    for (const r of (d.when as When).regions ?? []) expect(REGIONS.some(x => x.id === r), r).toBe(true);
    for (const t of copy(d)) { expect(t).not.toMatch(/[—–]/); expect(t).not.toMatch(/\p{Extended_Pictographic}/u); expect(t).not.toMatch(/ {2}|\bundefined\b/); expect((t.match(/"/g) ?? []).length % 2, t).toBe(0); }
    // Party members should only be named when a party is guaranteed to be there.
    if (!needsParty(d)) expect(copy(d).join(' ')).not.toMatch(/\{(anyone)\}/);
    // The three ways to talk to a player: never leave a placeholder unfilled.
    const s = makeState(), i = instantiate(d, { state: s, army: 'a', region: 'saltlake' }); expect([i.title, i.text, ...i.choices.map(c => c.label + (c.hint ?? ''))].join(' ')).not.toMatch(/[{}]/);
  });
});

describe('picking', () => {
  it('can reach every event', () => {
    const left = new Set(TRAIL_EVENTS.map(e => e.id)), rng = new RNG(5), biomes: Biome[] = ['rainforest', 'forest', 'plains', 'desert', 'redrock', 'alpine', 'playa', 'coast', 'sagebrush', 'farmland'];
    for (let n = 0; n < 60000 && left.size; n++) { const st = makeState(rng.pick(PLAYABLE).id, rng.int(0, 11), rng.int(1, 60)), b = rng.pick(biomes), d = pickEvent(st, { army: 'a', region: rng.pick(REGIONS.filter(r => r.biome === b)).id, moving: rng.chance(.7), river: rng.chance(.15), elevation: rng.range(0, 3200) }, rng); if (d) left.delete(d.id); }
    expect([...left]).toEqual([]);
  });
  it('only offers river events at rivers, and always has one', () => { const rng = new RNG(1); for (let m = 0; m < 12; m++) { const s = makeState('dads', m), c: EventContext = { army: 'a', region: 'boise', moving: true, river: true }; for (let i = 0; i < 20; i++) expect(pickEvent(s, c, rng)?.when.river).toBe(true); expect(pickEvent(s, { ...c, river: false }, rng)?.when.river).toBeFalsy(); } });
  it('does not repeat itself while there is anything else to say', () => { const s = makeState(), rng = new RNG(3), seen: string[] = []; for (let i = 0; i < 12; i++) { s.turn++; seen.push(pickEvent(s, { army: 'a', region: 'fresno', moving: true }, rng)!.id); } expect(new Set(seen).size).toBe(12); });
  it('works without an army or a party', () => { const s = makeState(), rng = new RNG(9); s.armies.a.hasParty = false; for (let i = 0; i < 40; i++) { const d = pickEvent(s, { region: 'roseville', settlement: true }, rng)!; expect(d).toBeTruthy(); expect(d.when.armyMoving).toBeFalsy(); expect(needsParty(d)).toBe(false); } });
  it('respects seasons', () => { const d = getEvent('donner')!; expect(eligible(makeState('dads', 0), { army: 'a', region: 'tahoe' }, d)).toBe(true); expect(eligible(makeState('dads', 6), { army: 'a', region: 'tahoe' }, d)).toBe(false); });
});

describe('resolving', () => {
  it('survives every event, choice and seed without NaN', () => {
    for (const d of TRAIL_EVENTS) d.choices.forEach((c, i) => {
      const hit = new Set<number>();
      for (let seed = 0; seed < 50; seed++) {
        const s = makeState(d.when.factions?.[0] ?? 'dads'), a = s.armies.a, r = resolveChoice(s, { army: 'a', region: 'roseville' }, d, i, c.minigame ? seed / 49 : undefined, new RNG(seed * 7919 + i)), f = s.factions[s.player]; hit.add(r.outcome);
        expect(r.text).not.toMatch(/[{}]/); expect(r.notes.join(' ')).not.toMatch(/NaN|undefined|—/);
        for (const v of [f.scrip, f.food, f.clout, f.meter, a.supplies, a.morale, a.mp, ...a.units.flatMap(u => [u.count, u.xp]), ...s.party.map(p => p.health), ...Object.values(s.regions).map(q => q.order)]) { expect(Number.isFinite(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(0); }
        for (const u of a.units) expect(u.count).toBeGreaterThanOrEqual(1);
        expect(r.deaths.length).toBe(s.party.filter(p => !p.alive).length); expect(() => JSON.parse(JSON.stringify(s))).not.toThrow();
      }
      expect(hit.size, `${d.id}/${i}`).toBe(c.outcomes.length);
    });
  });
  it('is deterministic', () => { const go = () => { const s = makeState(); return [resolveChoice(s, { army: 'a' }, getEvent('dysentery')!, 1, undefined, new RNG(4)), s]; }; expect(go()).toEqual(go()); });
  it('rewards a good minigame', () => {
    for (const d of TRAIL_EVENTS) for (const c of d.choices) if (c.minigame) { const ev = (s?: number) => odds(c, s).reduce((n, p, i) => n + p * goodness(c.outcomes[i].fx), 0); expect(ev(1), d.id).toBeGreaterThan(ev(.5)); expect(ev(.5)).toBeGreaterThan(ev(0)); expect(odds(c, .5).reduce((a, b) => a + b, 0)).toBeCloseTo(1); odds(c, .5).forEach((p, i) => expect(p).toBeCloseTo(c.outcomes[i].p)); }
  });
  it('names the same unlucky person in the setup and the punchline', () => { const d = getEvent('gas_sushi')!; for (let t = 1; t < 30; t++) { const s = makeState('dads', 5, t), who = s.party.find(p => instantiate(d, { state: s, army: 'a' }).text.includes(p.name))!.name; for (let k = 0; k < 40; k++) { const q = makeState('dads', 5, t), r = resolveChoice(q, { army: 'a' }, d, 0, undefined, new RNG(k)); for (const x of r.deaths) expect(x.name).toBe(who); } } });
  it('does nothing dangerous with nobody left', () => { const s = makeState(); s.party.forEach(p => { p.alive = false; }); const deaths: never[] = []; expect(applyFx({ state: s, army: 'a', deaths }, [{ t: 'ailment', name: 'x' }, { t: 'partyDeath', cause: 'x' }, { t: 'heal' }])).toEqual([]); expect(deaths).toEqual([]); });
  it('shifts relations both ways and skips yourself', () => { const s = makeState('tech'); applyFx({ state: s }, [{ t: 'relation', with: 'chaz', v: 6 }, { t: 'relation', with: 'tech', v: 50 }]); expect(s.factions.tech.relations.chaz!.score).toBe(6); expect(s.factions.chaz.relations.tech!.score).toBe(6); expect(s.factions.tech.relations.tech).toBeUndefined(); });
});

describe('the wagon party', () => {
  it('eventually dies of dysentery if you never feed it, and says so', () => { const s = makeState(), rng = new RNG(8), notes: string[] = []; s.armies.a.supplies = 0; let dead = 0; for (let i = 0; i < 400 && dead < 5; i++) { const r = tickParty(s, rng, { army: 'a', attrition: .5 }); notes.push(...r.notes); dead += r.deaths.length; } expect(dead).toBe(5); expect(notes.some(n => / has died of dysentery\.$/.test(n))).toBe(true); });
  it('mostly recovers when rested', () => { let ok = 0; for (let k = 0; k < 200; k++) { const s = makeState(), rng = new RNG(k); s.party[0].ailment = 'typhoid'; s.party[0].health = 70; for (let i = 0; i < 8; i++) tickParty(s, rng, { army: 'a', resting: true }); if (s.party[0].alive && !s.party[0].ailment) ok++; } expect(ok).toBeGreaterThan(185); });
});
