/** Fake battle with realistic motion: blocks march, meet, jostle and fall over. Only for net tests and the dev page. */
import { Anim, type BUnit, type BattleEvent, type BattleOrder, type BattleResult, type BattleSetup, type BattleSimApi, type HeroState, type Soldiers } from '@/core/types';
import { RNG } from '@/core/rng';
import { UNIT } from '@/data/units';
import { makeField } from '@/battle/sim/field';
import { emptyInput } from '@/net/codec';

export class StubSim implements BattleSimApi {
  field; soldiers: Soldiers; units: BUnit[]; phase: BattleSimApi['phase'] = 'deploy'; time = 0; balance = .5; captureProgress = 0; timeLimit = 900; localSide: 0 | 1 | null = 0; ai: [boolean, boolean] = [false, false];
  heroes: [HeroState | null, HeroState | null] = [null, null]; inputs: BattleSimApi['inputs'] = [emptyInput(), emptyInput()]; private ev: BattleEvent[] = []; private g: RNG; private winner: 0 | 1 = 0; orders: [BattleOrder, 0 | 1][] = [];
  constructor(public setup: BattleSetup, scale = 1) {
    this.field = makeField(setup); this.g = new RNG(setup.seed); let n = 0; this.units = [];
    for (const side of [0, 1] as const) setup.sides[side].units.forEach((u, i) => {
      const def = UNIT[u.def], count = Math.max(1, Math.round(u.count * scale)), L = setup.sides[side].units.length;
      this.units.push({ index: this.units.length, uid: u.uid, side, def, first: n, count, alive: count, x: (i % 7 - Math.min(L, 7) / 2 + .5) * 44, z: (side ? 1 : -1) * (150 + Math.floor(i / 7) * 25), facing: side ? Math.PI : 0, width: 30, formation: 'line', morale: 80, fatigue: 0, ammo: def.ammo ?? 0, kills: 0, xp: 0, state: 'idle', running: false, fireAtWill: true, guard: false, skirmish: false, target: null, dest: null, isGeneral: i === 0, possessed: false, abilities: def.abilities.map(id => ({ id, cd: 0, active: 0 })), effects: [] }); n += count;
    });
    const f = () => new Float32Array(n), S = this.soldiers = { n, x: f(), y: f(), z: f(), rot: f(), speed: f(), anim: new Uint8Array(n), animT: f(), hp: f(), unit: new Uint16Array(n), seed: f(), show: new Uint8Array(n).fill(1) };
    for (const u of this.units) for (let k = 0; k < u.count; k++) { const i = u.first + k; S.unit[i] = u.index; S.hp[i] = u.def.hp; S.seed[i] = this.g.next(); S.x[i] = u.x + (k % 20 - 10) * 1.5; S.z[i] = u.z + (k / 20 | 0) * (u.side ? 1.5 : -1.5); S.rot[i] = u.facing; S.y[i] = this.field.heightAt(S.x[i], S.z[i]); }
  }
  begin() { if (this.phase === 'deploy') this.phase = 'fight'; }
  step(dt: number) {
    if (this.phase !== 'fight') return; this.time += dt; const S = this.soldiers, g = this.g;
    for (const u of this.units) {
      if (!u.alive) continue; const clash = Math.abs(u.z) < 6 + (u.index % 7), v = u.def.speed * dt * (u.side ? -1 : 1); if (!clash) u.z += v; u.state = clash ? 'fighting' : 'moving'; u.fatigue = Math.min(100, u.fatigue + dt * .5);
      for (let i = u.first; i < u.first + u.count; i++) {
        S.animT[i] += dt; if (!S.hp[i]) { if (S.anim[i] === Anim.Die && S.animT[i] > 1) { S.anim[i] = Anim.Dead; S.animT[i] = 0; } continue; }
        const set = (a: Anim) => { if (S.anim[i] !== a) { S.anim[i] = a; S.animT[i] = 0; } };
        if (!clash) { S.z[i] += v + g.range(-.02, .02); S.x[i] += g.range(-.02, .02); S.speed[i] = u.def.speed; set(Anim.Walk); if (u.def.range && g.chance(dt * .16)) { S.anim[i] = Anim.Shoot; S.animT[i] = 0; this.ev.push({ t: 'missile', kind: u.def.missile ?? 'rock', x0: S.x[i], y0: S.y[i] + 1.5, z0: S.z[i], x1: S.x[i] + g.range(-9, 9), y1: 0, z1: S.z[i] + (u.side ? -90 : 90), dur: 1.4, arc: 12, splash: 0, side: u.side }); } }
        else { S.x[i] += g.range(-1, 1) * dt * 1.2; S.z[i] += g.range(-1, 1) * dt * 1.2; S.rot[i] += g.range(-1, 1) * dt; S.speed[i] = .3; if (S.animT[i] > .9 + S.seed[i]) { S.anim[i] = Anim.Attack; S.animT[i] = 0; } if (g.chance(dt * .1)) this.ev.push({ t: 'hit', x: S.x[i], y: 1, z: S.z[i], heavy: false, block: false }); if (g.chance(dt * (u.side ? .034 : .022))) { S.hp[i] = 0; S.anim[i] = Anim.Die; S.animT[i] = 0; u.alive--; this.ev.push({ t: 'death', soldier: i, x: S.x[i], y: 0, z: S.z[i], heavy: false }); } }
        S.y[i] = this.field.heightAt(S.x[i], S.z[i]);
      }
      if (!u.alive) { u.state = 'dead'; this.ev.push({ t: 'shatter', unit: u.index }); }
    }
    const left = [0, 1].map(s => this.units.reduce((n, u) => n + (u.side === s ? u.alive : 0), 0)); this.balance = left[0] / Math.max(1, left[0] + left[1]); for (const s of [0, 1] as const) { const h = this.heroes[s], i = this.inputs[s]; if (h) { S.x[h.soldier] += i.mx * 5 * dt; S.z[h.soldier] += i.mz * 5 * dt; } }
    if (left[0] < 40 || left[1] < 40) { const w = left[0] >= left[1] ? 0 : 1; for (const u of this.units) if (u.side !== w && u.alive) { u.state = 'routing'; this.ev.push({ t: 'rout', unit: u.index }); } this.over(w); }
  }
  private over(w: 0 | 1) { if (this.phase === 'over') return; this.phase = 'over'; this.winner = w; this.ev.push({ t: 'end', winner: w }); }
  order(o: BattleOrder, side: 0 | 1) { this.orders.push([o, side]); if (o.t === 'formation') for (const i of o.units) if (this.units[i]?.side === side) this.units[i].formation = o.formation; }
  possess(side: 0 | 1, unit: number | null) { if (unit == null) { this.heroes[side] = null; return true; } const u = this.units[unit]; if (!u || u.side !== side) return false; this.heroes[side] = { soldier: u.first, unit, hp: 300, hpMax: 300, stamina: 100, combo: 0, kills: 0, specialCd: 0 }; return true; }
  drain() { const e = this.ev; this.ev = []; return e; } concede(side: 0 | 1) { this.over(side ? 0 : 1); }
  result(): BattleResult { const s = (k: 0 | 1) => { const us = this.units.filter(u => u.side === k); return { units: us.map(u => ({ uid: u.uid, remaining: u.alive, kills: u.kills })), generalDead: false, lost: us.reduce((n, u) => n + u.count - u.alive, 0), kills: 0 }; }; return { id: this.setup.id, winner: this.winner, seconds: this.time, sides: [s(0), s(1)], heroKills: 0 }; }
}
