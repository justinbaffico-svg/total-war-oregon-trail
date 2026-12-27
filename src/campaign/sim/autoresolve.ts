/** Abstract battle: every unit shoots, closes, fights and breaks in 6-second rounds. Deterministic from setup.seed. */
import type { BattleResult, BattleSetup, Mods, SideResult, Trait, UnitDef } from '@/core/types';
import { RNG } from '@/core/rng';
import { clamp } from '@/core/math';
import { UNIT } from '@/data/units';

interface U {
  uid: string; d: UnitDef; side: 0 | 1; n: number; n0: number; full: number; wound: number; hp: number; armor: number; atk: number; def: number; dmg: number; charge: number; speed: number;
  range: number; ammo: number; mdmg: number; morale: number; top: number; routed: boolean; contact: number; target: U | null; charged: boolean; kills: number; big: boolean; cav: boolean; busy: number; rounds: number; melee: boolean; t: Set<Trait>;
}
const DT = 6, cavLike = (d: UnitDef) => d.cat === 'cavalry' || (d.cat === 'monster' && d.count <= 28);
export function autoResolve(setup: BattleSetup): BattleResult {
  const rng = new RNG(setup.seed ^ 0x0a17), S = setup.siege, us: U[] = [[], []].flat() as U[];
  const rain = setup.weather === 'rain' || setup.weather === 'snow' || setup.weather === 'dust' ? .8 : setup.weather === 'fog' || setup.weather === 'smoke' ? .85 : 1;
  setup.sides.forEach((side, si) => {
    const m: Mods = side.mods, g = side.general?.level ?? 0, luck = 1 + rng.gauss() * .055, k = (key: keyof Mods) => m[key] ?? 0;
    for (const u of side.units) {
      const d = UNIT[u.def]; if (!d || u.count <= 0) continue; const x = 1 + .035 * u.xp, snow = d.traits.includes('snow') && (setup.weather === 'snow' || setup.biome === 'alpine') ? 1.12 : 1;
      const morale = d.morale * (1 + k('moralePct')) * (.72 + .28 * clamp(side.morale / 75, 0, 1.2)) + g * 1.4 + u.xp * 1.5;
      us.push({ uid: u.uid, d, side: si as 0 | 1, n: u.count, n0: u.count, full: d.count, wound: 0, hp: d.hp * (1 + k('hpPct')), armor: d.armor + k('armorFlat'), atk: d.atk * (1 + k('meleeAtkPct')) * x * luck * snow, def: d.def * (1 + k('meleeDefPct')) * x, dmg: d.dmg * (1 + k('dmgPct')) * luck, charge: d.charge * (1 + k('chargePct')), speed: d.speed * (1 + k('speedPct')),
        range: (d.range ?? 0) * (1 + k('rangePct')), ammo: (d.ammo ?? 0) * (1 + k('ammoPct')), mdmg: (d.missileDmg ?? 0) * (1 + k('dmgPct') + k('rangedDmgPct')) * (1 + (d.splash ?? 0) * .7) * luck * x * rain * (d.cat === 'siege' ? 1.7 : 1), morale, top: morale, routed: false, contact: 0, target: null, charged: false, kills: 0, big: d.count <= 12, cav: cavLike(d), busy: 0, rounds: 0, melee: false, t: new Set(d.traits) });
    }
  });
  const alive = (s: number) => us.filter(u => u.side === s && !u.routed && u.n > 0), first = [us.find(u => u.side === 0), us.find(u => u.side === 1)];
  // Walls matter exactly as much as the attacker's lack of a plan for them.
  const breach = clamp((us.some(u => u.side === 0 && u.t.has('wallbreaker')) ? .55 : 0) + (us.some(u => u.side === 0 && u.t.has('climber')) ? .15 : 0) + (setup.sides[0].mods.siegePct ?? 0) * .7, 0, .8), wall = S ? S.walls * (1 - breach) : 0, gap = S ? 170 : 220;
  const rear = (u: U) => u.range > 0 && u.d.cat !== 'monster' && u.d.cat !== 'cavalry';
  for (const u of us) { const own = Math.max(1.6, u.speed * 1.9), foe = S && u.side === 0 ? 0 : 2.2; u.contact = (gap + (rear(u) ? 260 : 0)) / (own + foe) + (S && u.side === 0 && !u.t.has('flying') ? wall * 14 * (u.t.has('climber') ? .4 : 1) : 0); if (u.t.has('stealth')) u.contact *= .85; }
  const armor = (t: U, ap: boolean) => 100 / (100 + Math.max(0, t.armor) * (ap ? .7 : 1.7));
  const hurt = (a: U, t: U, dmg: number) => { t.wound += dmg; const k = Math.min(t.n, Math.floor(t.wound / t.hp)); if (k > 0) { t.wound -= k * t.hp; t.n -= k; a.kills += k; const loss = k / t.full; t.morale -= loss * 104 * (t.t.has('disciplined') ? .78 : t.t.has('skittish') ? 1.35 : 1); } else if (t.big && t.wound > 0) t.morale -= dmg / (t.hp * t.full) * 60; };
  const pick = (u: U, foes: U[]) => { let b = foes[0], bs = -1e9; for (const f of foes) { let s = rng.next() * 2 - f.busy * 1.6; const back = rear(f); if (u.cav) s += back ? 2.2 : f.t.has('antiCav') ? -3 : .4; else s += back ? -1.5 : 1; if (u.t.has('antiCav') && f.cav) s += 3; if (u.t.has('antiLarge') && (f.cav || f.big)) s += 2.5; if (f.big && !u.t.has('antiLarge')) s -= .8; if (s > bs) { bs = s; b = f; } } return b; };
  let t = 0, winner: 0 | 1 | null = null; const start = [us.filter(u => u.side === 0).length, us.filter(u => u.side === 1).length];
  if (!start[0]) winner = 1; else if (!start[1]) winner = 0;
  while (winner === null && t < 540) {
    t += DT; const A = alive(0), B = alive(1), sep = Math.max(0, gap - t * (S ? 2.4 : 3.6)); for (const u of us) u.busy = 0; for (const u of us) if (u.target && u.melee && !u.routed && u.n > 0) u.target.busy++;
    const inspire = [A.some(u => u.t.has('inspiring')), B.some(u => u.t.has('inspiring'))];
    for (const u of rng.shuffle([...A, ...B])) {
      if (u.routed || u.n <= 0) continue; const foes = (u.side ? A : B).filter(f => !f.routed && f.n > 0); if (!foes.length) break;
      const attacked = u.busy > 0 && t > u.contact * .6;
      if (u.range > 0 && u.ammo > 0 && (rear(u) || !(attacked || t >= u.contact))) {
        if (sep > u.range + (S ? 0 : 10)) continue; // shuffle forward, complaining
        const front = foes.filter(f => !rear(f)), tg = u.target && !u.target.routed && u.target.n > 0 && rng.chance(.7) ? u.target : rng.pick(rng.chance(.7) && front.length ? front : foes); u.target = tg; u.melee = false;
        const shots = Math.min(u.ammo, DT / (u.d.reload ?? 5)) * (attacked ? .55 : 1); u.ammo -= shots; let acc = .8 * (tg.t.has('shielded') ? .62 : 1) * (tg.busy > 0 ? .8 : 1) * (tg.big ? 1.35 : 1) * (tg.t.has('stealth') ? .85 : 1); if (S) acc *= u.side === 1 ? 1 + .15 * wall : 1 - .2 * wall;
        if (u.big && tg.big) acc *= .6; hurt(u, tg, u.n * shots * acc * u.mdmg * armor(tg, u.t.has('armorPiercing'))); if (u.t.has('fearsome') || u.t.has('fire')) tg.morale -= .5; if (!attacked) continue;
      }
      if (t < u.contact && !attacked) continue;
      if (!u.target || u.target.routed || u.target.n <= 0) u.target = pick(u, foes); u.melee = true; const f = u.target;
      const crowd = Math.max(1, f.busy), frontage = u.big ? u.n : Math.min(u.n, 26 + u.n * .28, (f.big ? f.n * 9 : 120) / crowd), mult = u.big ? 4 : 1; if (u.cav && ++u.rounds % 4 === 0) u.charged = false; let hit = clamp(.36 + (u.atk - f.def - (S && f.side === 1 ? 11 * wall : 0)) * .014, .08, .86), dmg = u.dmg * mult;
      if (u.t.has('antiCav') && f.cav) dmg *= 1.75; if (u.t.has('antiLarge') && (f.big || f.cav)) dmg *= 1.55; if (u.t.has('frenzy')) dmg *= 1.08; if (u.t.has('drunk')) hit *= rng.range(.8, 1.2); if (f.busy > 2) hit *= 1.12;
      if (!u.charged) { u.charged = true; const stopped = u.cav && f.t.has('antiCav') ? .12 : S && u.side === 0 ? .4 : 1; dmg += u.charge * mult * 1.5 * stopped; if (u.cav && stopped === 1) f.morale -= 5; }
      hurt(u, f, frontage * hit * dmg * armor(f, u.t.has('armorPiercing')) * (DT / 3.4) * (u.t.has('slowing') ? .97 : 1)); if (u.t.has('fearsome')) f.morale -= 1.5; if (f.t.has('annoying')) u.morale -= .3;
    }
    for (let s = 0 as 0 | 1; s < 2; s++) { const mine = us.filter(u => u.side === s), out = mine.filter(u => u.routed || u.n <= 0).length / Math.max(1, mine.length);
      for (const u of mine) { if (u.routed || u.n <= 0) continue; if (t > 40) u.morale -= out * 3.2; if (inspire[s]) u.morale += .6; if (u.morale < u.top && !u.busy) u.morale += .8; if (u.t.has('regenerate') && !u.big && u.n < u.n0 && rng.chance(.35)) u.n++; if (!u.t.has('unbreakable') && u.morale < 14 && u.n < u.n0 * .97) u.routed = true; } }
    const a = alive(0).length, b = alive(1).length; if (!a) winner = 1; else if (!b) winner = 0;
  }
  if (winner === null) { const v = (s: number) => alive(s).reduce((x, u) => x + u.n / u.full * u.d.cost, 0); winner = S ? 1 : v(0) > v(1) ? 0 : 1; }
  const res = ([0, 1] as const).map((s): SideResult => {
    const won = winner === s, medic = us.some(u => u.side === s && u.n > 0 && u.t.has('medic')); let lost = 0, kills = 0;
    const units = setup.sides[s].units.map(o => { const u = us.find(x => x.uid === o.uid && x.side === s); if (!u) return { uid: o.uid, remaining: Math.max(0, o.count), kills: 0 }; let n = u.n; if (!won) n *= u.routed ? rng.range(.55, .85) : rng.range(.5, .75); n += (u.n0 - n) * ((won ? .3 : .06) + (medic ? .1 : 0)); const remaining = clamp(Math.round(n), 0, o.count); lost += o.count - remaining; kills += u.kills; return { uid: o.uid, remaining, kills: u.kills }; });
    const guard = first[s], gone = guard ? units.find(x => x.uid === guard.uid)!.remaining < guard.n0 * .15 : true;
    return { units, generalDead: !!setup.sides[s].general && rng.chance((won ? .025 : .13) + (gone ? .2 : 0)), lost, kills };
  }) as [SideResult, SideResult];
  const mvp = [...us].filter(u => u.side === winner).sort((a, b) => b.kills * b.d.cost / b.full - a.kills * a.d.cost / a.full)[0]?.uid;
  return { id: setup.id, winner, seconds: Math.round(t * 1.6 + 60), sides: res, heroKills: 0, mvp };
}
/** side-0 win probability from a handful of reseeded runs */
export function winChance(setup: BattleSetup, runs = 10) { let w = 0; for (let i = 0; i < runs; i++) { const r = autoResolve({ ...setup, seed: (setup.seed + 7919 * (i + 1)) >>> 0 }); if (r.winner === 0) w++; } return clamp((w + .25) / (runs + .5), .02, .98); }
