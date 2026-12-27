import type { AbilityId, AudioApi, BattleEvent, BattleSimApi, BattleViewApi, Missile, Sfx } from '@/core/types';
const LAUNCH: Partial<Record<Missile, [Sfx, number, number]>> = { bullet: ['gun', .7, 1], nail: ['gun', .35, 1.7], laser: ['laser', .5, 1], drone: ['beep', .4, 1.2], sound: ['bass', .6, 1], firework: ['shoot', .8, .7], casserole: ['shoot', .9, .55], brisket: ['shoot', .9, .5], water: ['splash', .4, 1.2], air: ['shoot', .2, .6], shirt: ['gun', .5, .6], potato: ['gun', .55, .7], ski: ['shoot', .9, .6] };
const LAND: Partial<Record<Missile, [Sfx, number, number]>> = { molotov: ['fire', .9, 1], firework: ['explosion', 1, 1], kombucha: ['glass', .7, 1], casserole: ['splat', 1, .7], brisket: ['splat', 1, .6], sound: ['bass', 1, .8], water: ['splash', .5, 1], potato: ['splat', .35, 1.2], coffee: ['splash', .4, 1.4], chip: ['glass', .2, 1.6], can: ['block', .3, 1.4], drone: ['explosion', .6, 1.3] };
const CAST: Partial<Record<AbilityId, [Sfx, number, number]>> = { honk: ['honk', 1, 1], bassDrop: ['bass', 1, 1], molotovs: ['fire', 1, 1], rally: ['crowdCheer', .9, 1], encore: ['crowdCheer', 1, 1.1], stampede: ['charge', 1, 1.1], disrupt: ['beep', .9, .8], doorKnock: ['bell', .8, 1.2], potluck: ['bell', .8, .9], latte: ['splash', .8, 1.3], grillSmoke: ['fire', .7, .8], hotbox: ['splash', .5, .5], testudo: ['block', 1, .8], wedge: ['horn', .7, 1.3], adrenaline: ['horn', .7, 1.5], allIn: ['coin', 1, 1], speakToManager: ['error', .9, .9], pivot: ['beep', .8, 1.2], consensus: ['bell', .7, .7], dadJoke: ['crowdPanic', .5, 1.2] };

/** Maps the sim's event stream to one-shots: distance falloff, stereo by screen x, and a per-sound rate limit so 900 people hitting each other is a bed, not a buzz. */
export class BattleSound {
  private last: Record<string, number> = {}; private budget = 0; private lvl = -1; private t = 0; private phase: string;
  constructor(private audio: AudioApi, private sim: BattleSimApi, private view: BattleViewApi) { this.phase = sim.phase; }
  play(key: string, s: Sfx, x: number, z: number, vol: number, gap: number, rate = 1, y?: number) {
    const now = performance.now() / 1000; if (now - (this.last[key] ?? -9) < gap || this.budget > 14) return;
    const p = this.view.project(x, y ?? this.sim.field.heightAt(x, z) + 1, z), c = this.view.camFocus(), hero = this.view.mode === 'hero', d = p ? p.d : 40 + Math.hypot(x - c.x, z - c.z), ref = hero ? 26 : 90, v = vol * Math.min(1, ref / Math.max(ref * .5, d)) * (p ? 1 : .55); if (v < .04) return;
    this.last[key] = now; this.budget++; this.audio.sfx(s, { vol: v, pan: p ? Math.max(-.85, Math.min(.85, p.x / innerWidth * 2 - 1)) : 0, rate: rate * (.92 + Math.random() * .16) });
  }
  events(ev: BattleEvent[]) {
    const U = this.sim.units, me = this.sim.localSide;
    for (const e of ev) switch (e.t) {
      case 'hit': this.play(e.block ? 'block' : 'hit' + (e.heavy ? 'H' : ''), e.block ? 'block' : e.heavy ? 'hit' : Math.random() < .55 ? 'sword' : 'hit', e.x, e.z, e.heavy ? .8 : .42, e.heavy ? .06 : .085, e.heavy ? .8 : 1, e.y); break;
      case 'missile': { const m = LAUNCH[e.kind] ?? ['shoot', .5, 1] as [Sfx, number, number]; this.play('m' + m[0], m[0], e.x0, e.z0, m[1], .075, m[2], e.y0); break; }
      case 'impact': { const m = LAND[e.kind]; if (m) this.play('i' + m[0], m[0], e.x, e.z, m[1], e.splash > 2 ? .12 : .16, m[2], e.y); break; }
      case 'death': { const u = U[this.sim.soldiers.unit[e.soldier]], goose = u?.def.model.creature === 'goose'; this.play('death', goose ? 'goose' : 'hit', e.x, e.z, goose ? .8 : .3, .14, .7, e.y); break; }
      case 'charge': this.play('charge', 'charge', e.x, e.z, .9, 1.4); break;
      case 'rout': { const u = U[e.unit]; if (u) this.play('rout', u.side === me || me === null ? 'crowdPanic' : 'crowdCheer', u.x, u.z, .9, 1.2); break; }
      case 'rally': { const u = U[e.unit]; if (u) this.play('rally', 'crowdCheer', u.x, u.z, .7, 1.5); break; }
      case 'ability': { const m = CAST[e.id] ?? ['horn', .7, 1] as [Sfx, number, number]; this.play('a' + e.id, m[0], e.x, e.z, m[1], .35, m[2]); break; }
      case 'wall': this.play(e.broken ? 'wallB' : 'wall', e.broken ? 'wallBreak' : 'hit', e.x, e.z, e.broken ? 1.3 : .7, e.broken ? .2 : .3, e.broken ? 1 : .55); break;
      case 'heroHit': this.ui('heroHit', 'hit', Math.min(1, .4 + e.dmg / 60), .12, .75); break; case 'heroKill': this.ui('heroKill', 'sword', .7, .08, 1.2); break; case 'heroDead': this.ui('heroDead', 'death', 1, 1); break;
      case 'end': this.audio.sfx('horn', { vol: 1 }); this.audio.sfx(me === null || e.winner === me ? 'crowdCheer' : 'crowdPanic', { vol: 1 }); break;
    }
  }
  ui(key: string, s: Sfx, vol: number, gap: number, rate = 1) { const now = performance.now() / 1000; if (now - (this.last[key] ?? -9) < gap) return; this.last[key] = now; this.audio.sfx(s, { vol, rate }); }
  update(dt: number) {
    this.budget = Math.max(0, this.budget - dt * 40); if (this.phase !== this.sim.phase) { if (this.sim.phase === 'fight') { this.audio.sfx('horn', { vol: 1 }); this.audio.sfx('crowdCheer', { vol: .6 }); } this.phase = this.sim.phase; }
    if ((this.t -= dt) > 0) return; this.t = .5; let n = 0, a = 0; for (const u of this.sim.units) { if (u.alive <= 0) continue; n++; a += u.state === 'fighting' ? 1 : u.state === 'shooting' ? .55 : u.state === 'moving' ? .12 : .02; }
    const lv = this.sim.phase === 'fight' && !this.view.paused ? Math.min(1, .08 + a / Math.max(4, n * .5)) : .04; if (Math.abs(lv - this.lvl) > .03) { this.lvl = lv; this.audio.ambience('battle', lv); }
  }
}
