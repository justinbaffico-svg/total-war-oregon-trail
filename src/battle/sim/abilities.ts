/** Active abilities: UI metadata plus effects. */
import type { AbilityId, UnitDef } from '@/core/types';
import { angDiff } from '@/core/math';
import type { BattleSim } from './index';
import { Ord, type Unit } from './unit';

/** needsTarget: HUD should ask for a ground/enemy click and pass x,z in the order. Without x,z the sim picks the nearest sensible target. */
export interface AbilityInfo { name: string; desc: string; cd: number; icon: string; active: number; r: number; range?: number; needsTarget?: boolean }
export const ABILITY_INFO: Record<AbilityId, AbilityInfo> = {
  testudo: { name: 'Lids Up', desc: 'Shields overhead for 18 s. Missiles do 80% less, melee defence up a third, pace reduced to a shuffle.', cd: 60, icon: 'shield', active: 18, r: 8 },
  wedge: { name: 'Flying V', desc: 'Forms a wedge for 14 s. Charge bonus up 60%, attack up 15%. Quacking optional.', cd: 50, icon: 'wedge', active: 14, r: 8 },
  adrenaline: { name: 'Pre-Workout', desc: 'Attack up 35%, speed up 25% for 15 s, then everyone needs to sit down.', cd: 70, icon: 'bolt', active: 15, r: 8 },
  dadJoke: { name: 'Dad Joke', desc: 'A joke in a 30 m cone. Enemies lose 14 morale and stop to groan. Friends pretend not to laugh.', cd: 45, icon: 'joke', active: 2, r: 30 },
  consensus: { name: 'Seek Consensus', desc: 'The unit stops for a 4 s meeting, then fights at +30% attack and defence for 20 s.', cd: 75, icon: 'hands', active: 24, r: 8 },
  potluck: { name: 'Potluck', desc: 'Friends within 30 m heal a third of their health, lose fatigue and gain 8 morale. Someone brought two potato salads.', cd: 80, icon: 'casserole', active: 3, r: 30 },
  doorKnock: { name: 'Got a Minute?', desc: 'An enemy unit within 60 m stops fighting and turns to answer the door for 6 s.', cd: 45, icon: 'door', active: 6, r: 10, range: 60, needsTarget: true },
  latte: { name: 'Double Shot', desc: 'Speed and reload up 35% for 18 s and fatigue drops by 30. The crash comes later.', cd: 55, icon: 'coffee', active: 18, r: 8 },
  disrupt: { name: 'Disrupt', desc: 'Vehicles and engines in 22 m of the target stop working for 8 s. Everyone else waits for an update.', cd: 60, icon: 'glitch', active: 8, r: 22, range: 130, needsTarget: true },
  stampede: { name: 'Floor It', desc: 'Speed up 45%, charge doubled, damage taken down a quarter for 9 s. Steering not guaranteed.', cd: 60, icon: 'stampede', active: 9, r: 10 },
  hotbox: { name: 'Hotbox', desc: 'A 16 m cloud for 18 s. Nobody inside can shoot, be shot, or be bothered to run away.', cd: 70, icon: 'smoke', active: 18, r: 16 },
  allIn: { name: 'All In', desc: 'Coin flip. Heads: +45% attack and damage and 20 morale for 15 s. Tails: the opposite, smaller.', cd: 60, icon: 'chip', active: 15, r: 8 },
  molotovs: { name: 'Happy Hour', desc: 'Sets a 9 m patch on fire for 10 s, up to 80 m away. Garnish included.', cd: 50, icon: 'fire', active: 10, r: 9, range: 80, needsTarget: true },
  grillSmoke: { name: 'Grill Smoke', desc: 'An 18 m barbecue cloud for 14 s. Friends heal and cheer up, enemies get distracted, missiles go wide.', cd: 60, icon: 'grill', active: 14, r: 18 },
  speakToManager: { name: 'Speak to the Manager', desc: 'An enemy unit within 60 m freezes for 8 s and loses 18 morale while a manager is found.', cd: 75, icon: 'megaphone', active: 8, r: 10, range: 60, needsTarget: true },
  bassDrop: { name: 'The Drop', desc: 'Knocks down every enemy within 18 m and rattles their fillings.', cd: 70, icon: 'speaker', active: 1, r: 18 },
  honk: { name: 'Honk', desc: 'Enemy cavalry within 32 m bolts for 5 s. Infantry loses 6 morale and drops its drink.', cd: 40, icon: 'horn', active: 1, r: 32 },
  rally: { name: 'Pep Talk', desc: 'Friends within 40 m gain 20 morale. Routing units come back and act like nothing happened.', cd: 75, icon: 'flag', active: 2, r: 40 },
  pivot: { name: 'Pivot', desc: 'Instantly reforms facing the enemy. Shooters swap to heavy ammo (+40% damage), others gain 20% attack and speed, for 12 s.', cd: 40, icon: 'pivot', active: 12, r: 8 },
  encore: { name: 'Encore', desc: 'Friends within 35 m gain 12 morale and 10% attack for 15 s, and their abilities come back 10 s sooner.', cd: 80, icon: 'music', active: 15, r: 35 },
};

const JOKES = [
  'I used to hate facial hair, but then it grew on me.', 'What do you call a fake noodle? An impasta.', 'I would tell you a construction joke, but I am still working on it.', 'Why did the scarecrow win an award? He was outstanding in his field.',
  'I only know 25 letters of the alphabet. I do not know Y.', 'Did you hear about the fence? It is on the fence about it.', 'What do you call cheese that is not yours? Nacho cheese.', 'I am reading a book on anti-gravity. Cannot put it down.',
  'Want to hear a joke about paper? Never mind, it is tearable.', 'You are hungry? Hi, Hungry. I am Dad.', 'Why do seagulls fly over the sea? Over the bay they would be bagels.', 'I ordered a chicken and an egg online. I will let you know.',
  'My wife told me to stop acting like a flamingo. I had to put my foot down.', 'What time did the man go to the dentist? Tooth hurty.', 'I used to be addicted to the hokey pokey. I turned myself around.', 'How do you organize a space party? You planet.',
];
const LINES: Partial<Record<AbilityId, string[]>> = {
  testudo: ['LIDS UP!', 'Everybody under the thing!'], wedge: ['Flying V! Like the movie!', 'Form the pointy one!'], adrenaline: ['THREE SCOOPS! NO WATER!', 'I can hear colors! LET US GO!'],
  consensus: ['Hold on. We are taking a temperature check.', 'Point of process! Everybody stop!'], potluck: ['Paper plates are on the left!', 'Who brought the potato salad? Both of you?'],
  doorKnock: ['Hi! Do you have a minute?', 'Is the head of the household available?'], latte: ['ORDER UP!', 'Quad shot. No foam. No fear.'], disrupt: ['Pushing an update to your truck.', 'Have you tried turning it off? We have.'],
  stampede: ['NO BRAKES! LITERALLY NO BRAKES!', 'FLOOR IT, DENISE!'], hotbox: ['Nobody go anywhere, man.', 'What battle?'], molotovs: ['Tonight\'s special is on fire.', 'This round is on us!'],
  grillSmoke: ['Smell that? That is hickory.', 'Nobody touches the vents!'], speakToManager: ['I would like to speak to your manager.', 'What is your name? Spell it.'], bassDrop: ['WAIT FOR IT.', 'Everybody clap your... get DOWN!'],
  honk: ['HOOOOOONK.', 'LEARN TO MERGE!'], rally: ['Bring it in! Hands in the middle!', 'Shake it off! Walk it off!'], pivot: ['We are now a video company.', 'PIVOT! PIVOT!'], encore: ['ONE MORE SONG!', 'You have been a great crowd!'],
};

const nearestEnemy = (sim: BattleSim, u: Unit, x: number, z: number, max: number, ok: (e: Unit) => boolean) => { let b: Unit | null = null, bd = max; for (const e of sim.units) { if (e.side === u.side || e.gone || e.alive <= 0 || !ok(e)) continue; const d = Math.max(0, Math.hypot(e.x - x, e.z - z) - e.spread * .5); if (d < bd) { bd = d; b = e; } } return b; };

/** Would casting do anything right now? Used by AI and by cast() for targeted abilities. */
export function findTarget(sim: BattleSim, u: Unit, id: AbilityId, x?: number, z?: number): { x: number; z: number; e: Unit | null } | null {
  const I = ABILITY_INFO[id]; if (!I.needsTarget) return { x: u.x, z: u.z, e: null };
  const R = I.range! + u.spread * .5, ok = (e: Unit) => id === 'disrupt' ? true : id === 'doorKnock' || id === 'speakToManager' ? e.steady : true;
  if (x !== undefined && z !== undefined) {
    const d = Math.hypot(x - u.x, z - u.z); if (d > R + 12) return null;
    const e = nearestEnemy(sim, u, x, z, id === 'disrupt' || id === 'molotovs' ? I.r : 25, ok); if (id === 'molotovs' || id === 'disrupt') return { x, z, e }; if (e) return { x: e.x, z: e.z, e };
  }
  if (id === 'disrupt') { const m = nearestEnemy(sim, u, u.x, u.z, R, e => e.vehicle || e.engine); if (m) return { x: m.x, z: m.z, e: m }; }
  if (id === 'doorKnock') { const m = nearestEnemy(sim, u, u.x, u.z, R, e => e.steady && e.foot && !e.frozen); if (m) return { x: m.x, z: m.z, e: m }; }
  const e = nearestEnemy(sim, u, u.x, u.z, R, ok); return e ? { x: e.x, z: e.z, e } : null;
}

/** Returns false when on cooldown, impossible, or without a valid target. */
export function cast(sim: BattleSim, u: Unit, id: AbilityId, x?: number, z?: number): boolean {
  const a = u.abilities.find(q => q.id === id); if (!a || a.cd > 0 || sim.phase !== 'fight' || !u.steady || u.frozen) return false;
  const tg = findTarget(sim, u, id, x, z); if (!tg) return false;
  const I = ABILITY_INFO[id], S = sim.soldiers; a.cd = I.cd; a.active = I.active; u.hidden = false; let bark = LINES[id] ? sim.rng.pick(LINES[id]!) : '';
  const friends = (r: number, f: (q: Unit) => void) => { for (const q of sim.units) if (q.side === u.side && !q.gone && q.alive > 0 && Math.hypot(q.x - u.x, q.z - u.z) < r + q.spread * .4) f(q); };
  const foes = (px: number, pz: number, r: number, f: (q: Unit) => void) => { for (const q of sim.units) if (q.side !== u.side && !q.gone && q.alive > 0 && Math.hypot(q.x - px, q.z - pz) < r + q.spread * .5) f(q); };
  const heal = (q: Unit, frac: number) => { for (let i = q.first; i < q.first + q.count; i++) if (S.hp[i] > 0 && !sim.isHero(i)) S.hp[i] = Math.min(sim.maxHp(i), S.hp[i] + sim.maxHp(i) * frac); };
  switch (id) {
    case 'testudo': u.add({ id, label: 'Lids Up', t: I.active, missile: .2, def: 1.35, speed: .45, after: q => sim.reslot(q) }); sim.reslot(u); break;
    case 'wedge': { const was = u.formation === 'wedge' ? 'line' : u.formation; u.formation = 'wedge'; u.add({ id, label: 'Flying V', t: I.active, charge: 1.6, atk: 1.15, speed: 1.08, after: q => { if (q.formation === 'wedge') q.formation = was; sim.reslot(q); } }); sim.reslot(u); break; }
    case 'adrenaline': u.add({ id, label: 'Pre-Workout', t: I.active, atk: 1.35, dmg: 1.12, speed: 1.25, morale: 6, after: q => { q.fatigue = Math.min(100, q.fatigue + 18); } }); break;
    case 'dadJoke': {
      bark = sim.rng.pick(JOKES); foes(u.x, u.z, I.r, q => { if (Math.abs(angDiff(u.af, Math.atan2(q.x - u.x, q.z - u.z))) > .95 && Math.hypot(q.x - u.x, q.z - u.z) > 10) return; sim.shock(q, 14); if (!q.T.unbreakable) q.add({ id: 'groan', label: 'Groaning', t: 1.6, frozen: true }); q.add({ id: 'groan2', label: 'Processing the Joke', t: 8, atk: .85 }); });
      friends(I.r, q => { q.morale = Math.min(100, q.morale + 4); }); break;
    }
    case 'consensus': u.add({ id, label: 'In a Meeting', t: 4, frozen: true, def: .8, after: q => { q.add({ id: 'aligned', label: 'Total Alignment', t: 20, atk: 1.3, def: 1.3, dmg: 1.1, morale: 18 }); q.morale = Math.min(100, q.morale + 15); sim.bark(q, 'Consensus reached! Minutes will be circulated!', true); } }); break;
    case 'potluck': friends(I.r, q => { heal(q, .34); q.fatigue = Math.max(0, q.fatigue - 25); q.morale = Math.min(100, q.morale + 8); q.add({ id: 'fed', label: 'Well Fed', t: 20, morale: 6 }); }); break;
    case 'doorKnock': { const e = tg.e; if (!e) break; e.add({ id: 'door', label: 'Answering the Door', t: I.active, frozen: true, def: .75 }); e.af = Math.atan2(u.x - e.x, u.z - e.z); for (let i = e.first; i < e.first + e.count; i++) S.rot[i] = e.af; sim.bark(e, sim.rng.pick(['We are not interested!', 'Pretend we are not home!', 'Do NOT make eye contact.']), true); break; }
    case 'latte': u.fatigue = Math.max(0, u.fatigue - 30); u.add({ id, label: 'Caffeinated', t: I.active, speed: 1.35, reload: 1.35, atk: 1.1, after: q => { q.fatigue = Math.min(100, q.fatigue + 14); } }); break;
    case 'disrupt': foes(tg.x, tg.z, I.r, q => { if (q.vehicle || q.engine) q.add({ id: 'disrupted', label: 'Installing Updates', t: I.active, frozen: true, noShoot: true }); else q.add({ id: 'disrupted', label: 'Disrupted', t: I.active, speed: .7, reload: .6, atk: .9 }); }); break;
    case 'stampede': u.add({ id, label: 'No Brakes', t: I.active, speed: 1.45, charge: 2, taken: .75, morale: 10 }); u.running = true; u.chargeCd = 0; break;
    case 'hotbox': sim.zones.push({ kind: 'smoke', x: x !== undefined && Math.hypot(x - u.x, z! - u.z) < 25 ? x : u.x, z: z !== undefined && Math.hypot(x! - u.x, z - u.z) < 25 ? z : u.z, r: I.r, t: I.active, side: u.side, unit: u.index }); break;
    case 'allIn': if (sim.rng.chance(.5)) { bark = 'HEADS! THE HOUSE WINS!'; u.add({ id, label: 'Hot Streak', t: I.active, atk: 1.45, dmg: 1.4, def: 1.1, reload: 1.4, morale: 20 }); u.morale = Math.min(100, u.morale + 20); } else { bark = 'Tails. Double or nothing? No? No.'; u.add({ id, label: 'Cold Streak', t: I.active, atk: .78, dmg: .85, def: .85, reload: .8, morale: -12 }); } break;
    case 'molotovs': { sim.zones.push({ kind: 'fire', x: tg.x, z: tg.z, r: I.r, t: I.active + .9, side: u.side, unit: u.index }); for (let k = 0, n = 0; k < u.count && n < 9; k += 3) { const i = u.first + k; if (S.hp[i] <= 0) continue; n++; const q = sim.rng.range(0, 6.28), r = sim.rng.range(0, I.r * .8), mx = tg.x + Math.sin(q) * r, mz = tg.z + Math.cos(q) * r; sim.emit({ t: 'missile', kind: 'molotov', x0: S.x[i], y0: S.y[i] + 1.6, z0: S.z[i], x1: mx, y1: sim.field.heightAt(mx, mz), z1: mz, dur: .9, arc: 9, splash: 4, side: u.side }); } break; }
    case 'grillSmoke': sim.zones.push({ kind: 'bbq', x: u.x, z: u.z, r: I.r, t: I.active, side: u.side, unit: u.index }); break;
    case 'speakToManager': { const e = tg.e; if (!e) break; e.add({ id: 'manager', label: 'Finding a Manager', t: I.active, frozen: true, def: .85 }); sim.shock(e, 18); sim.bark(e, sim.rng.pick(['Ma\'am, this is a battlefield.', 'I AM the manager.', 'Let me check in the back.']), true); break; }
    case 'bassDrop': foes(u.x, u.z, I.r, q => { sim.shock(q, 7); for (let i = q.first; i < q.first + q.count; i++) { if (S.hp[i] <= 0 || sim.isHero(i)) continue; const dx = S.x[i] - u.x, dz = S.z[i] - u.z, d = Math.hypot(dx, dz); if (d > I.r + u.spread * .5) continue; if (q.mass < 8) sim.knock(i, dx / (d + .1) * 5, dz / (d + .1) * 5, 3.2, 1.9); sim.hurt(i, 10, u, false, true); } }); break;
    case 'honk': foes(u.x, u.z, I.r, q => { if (q.cav && !q.T.unbreakable) { sim.shock(q, 16); sim.spook(q, u.x, u.z, 5); } else sim.shock(q, 6); }); break;
    case 'rally': friends(I.r, q => { q.morale = Math.min(100, q.morale + 20); if (q.state === 'routing') sim.rallyUnit(q); }); break;
    case 'pivot': { const e = x !== undefined ? { x, z: z! } : u.near >= 0 ? sim.units[u.near] : null; if (e) { u.af = Math.atan2(e.x - u.x, e.z - u.z); u.gf = u.af; } u.ax = u.x; u.az = u.z; if (u.ord === Ord.Move && Math.hypot(u.gx - u.x, u.gz - u.z) < 12) sim.halt(u); sim.reslot(u); for (let i = u.first; i < u.first + u.count; i++) if (S.hp[i] > 0) S.rot[i] = u.af; u.add(u.ranged ? { id, label: 'New Strategy', t: I.active, dmg: 1.4, reload: .95 } : { id, label: 'New Strategy', t: I.active, atk: 1.2, speed: 1.2 }); break; }
    case 'encore': friends(I.r, q => { q.morale = Math.min(100, q.morale + 12); q.add({ id, label: 'Encore', t: I.active, atk: 1.1, morale: 8 }); if (q !== u) for (const b of q.abilities) b.cd = Math.max(0, b.cd - 10); }); break;
  }
  sim.emit({ t: 'ability', unit: u.index, id, x: tg.x, z: tg.z, r: I.r }); if (bark) sim.bark(u, bark, true); return true;
}
export const abilityOf = (d: UnitDef) => d.abilities;
