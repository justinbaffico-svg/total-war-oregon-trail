/** Opinions, treaties, and the art of saying no. */
import type { DiploOffer, FactionId, Treaty } from '@/core/types';
import { clamp } from '@/core/math';
import { FACTION } from '@/data/factions';
import { REGION_INDEX } from '@/data/regions';
import { num, other, type Core } from './core';
import { report, total } from './economy';

export const facPower = (S: Core, f: FactionId) => { let s = S.regionsOf(f).length * 350 + 200; for (const a of S.armiesOf(f)) s += S.armyStrength(a); for (const r of S.regionsOf(f)) s += S.power(r.garrison) * .3; return s; };
export const majors = (S: Core): FactionId[] => (Object.keys(S.state.factions) as FactionId[]).filter(f => f !== 'wild' && S.f(f).alive && S.regionsOf(f).length > 0);
export const warsOf = (S: Core, f: FactionId) => majors(S).filter(o => o !== f && S.atWar(f, o));
export function borders(S: Core, a: FactionId, b: FactionId) { let n = 0; for (const r of S.regionsOf(a)) for (const j of S.nav.neighbors[REGION_INDEX[r.id]]) if (S.state.regions[regionName(j)].owner === b) n++; return n; }
const names = Object.keys(REGION_INDEX), regionName = (i: number) => names[i];

function setTreaty(S: Core, a: FactionId, b: FactionId, t: Treaty) { const x = S.rel(a, b), y = S.rel(b, a); x.treaty = t; y.treaty = other(t); x.since = y.since = S.state.turn; if (t === 'war') x.trade = y.trade = false; S.emit({ t: 'treaty', a, b, treaty: t }); }
/** recompute standing opinion factors, drift scores toward them */
export function relationsTick(S: Core, f: FactionId) {
  const d = FACTION[f], st = S.state; if (f === 'wild') return; const wars = warsOf(S, f);
  for (const o of Object.keys(st.factions) as FactionId[]) {
    if (o === f || o === 'wild') continue; const r = S.rel(f, o), list: [string, number][] = [], add = (t: string, v: number) => { if (Math.abs(v) >= 1) list.push([t, Math.round(v)]); };
    if (d.likes.includes(o)) add('Natural friends', 25); if (d.hates.includes(o)) add('Cannot stand them, historically', -30);
    if (r.treaty === 'alliance') add('Allies', 22); else if (r.treaty === 'nap') add('Non-aggression pact', 9); else if (r.treaty === 'vassal') add('They work for us', 12); else if (r.treaty === 'overlord') add('We work for them', -6); else if (r.treaty === 'war') add('Currently at war', -32); if (r.trade) add('Trade partners', 13);
    const b = borders(S, f, o); if (b && r.treaty !== 'alliance') add('Border friction', -Math.min(14, b * 3)); const shared = wars.filter(w => w !== o && S.atWar(o, w)); if (shared.length) add(`Also fighting ${FACTION[shared[0]].short}`, 12);
    const trespass = S.armiesOf(o).filter(a => S.ownerAt(a.pos) === f && !S.friends(o, f)).length; if (trespass && r.treaty !== 'war') add('Armies on our land', -8 * trespass); const n = S.regionsOf(o).length; if (n > 12) add('Getting too big', -(n - 12) * 3); const flat = S.mods(o).diploFlat ?? 0; add(flat > 0 ? 'Good public relations' : 'Bad reputation', flat);
    r.events = (r.events ?? []).filter(e => e.until > st.turn); for (const e of r.events) add(e.text, e.v); const target = clamp(list.reduce((s, x) => s + x[1], 0), -100, 100); r.score = clamp(r.score + clamp((target - r.score) * .2, -6, 6), -100, 100);
    r.mood = list.sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 7).map(([t, v]) => `${v > 0 ? '+' : '−'}${Math.abs(v)} ${t}`); if (r.treaty === 'alliance' && r.score < -25 && f !== st.player && S.rng.chance(.3)) { setTreaty(S, f, o, 'peace'); S.log('peace', `${d.short} has quietly left the alliance with ${FACTION[o].short}.`, undefined, f, o === st.player); }
  }
}
export function declareWar(S: Core, a: FactionId, b: FactionId, called = false): { ok: boolean; reason?: string } {
  if (a === b || S.atWar(a, b)) return { ok: false, reason: 'You are already at war. Very at war.' }; const st = S.state, r = S.rel(a, b), broke = r.treaty === 'nap' || r.treaty === 'alliance' || r.truceUntil > st.turn, me = a === st.player || b === st.player;
  setTreaty(S, a, b, 'war'); S.incident(b, a, -30, 'Declared war on us', 24); if (broke && !called) { S.f(a).clout = Math.max(0, S.f(a).clout - 15); for (const o of majors(S)) if (o !== a) S.incident(o, a, -14, 'Breaks promises', 24); }
  S.log('war', `${FACTION[a].name} declares war on ${FACTION[b].name}. "${S.rng.pick(FACTION[a].lines.war)}"`, undefined, a, true);
  if (!called) for (const o of majors(S)) { if (o === a || o === b || o === st.player) continue; const withB = S.rel(o, b).treaty, withA = S.rel(o, a).treaty; if (['alliance', 'vassal', 'overlord'].includes(withB) && !S.friends(o, a) && !S.atWar(o, a) && S.rng.chance(withB === 'alliance' ? .7 : 1)) declareWar(S, o, a, true); else if ((withA === 'overlord' || withA === 'vassal') && !S.friends(o, b) && !S.atWar(o, b)) declareWar(S, o, b, true); }
  if (!called && !me) { const p = st.player; if (S.rel(p, b).treaty === 'alliance' && !S.atWar(p, a)) S.log('war', `Your friends (${FACTION[b].short}) are under attack and keep looking at you meaningfully.`, undefined, b, true); } return { ok: true };
}
export function makePeace(S: Core, a: FactionId, b: FactionId) { setTreaty(S, a, b, 'peace'); for (const [x, y] of [[a, b], [b, a]] as const) { const r = S.rel(x, y); r.truceUntil = S.state.turn + 8; r.score = Math.max(r.score, -35); S.incident(x, y, 6, 'Made peace', 10); } for (const x of S.armiesOf(a)) if (x.sieging && S.state.regions[x.sieging].owner === b) { x.sieging = null; x.siegeTurns = 0; } for (const x of S.armiesOf(b)) if (x.sieging && S.state.regions[x.sieging].owner === a) { x.sieging = null; x.siegeTurns = 0; } S.log('peace', `${FACTION[a].short} and ${FACTION[b].short} have made peace. "${S.rng.pick(FACTION[b].lines.peace)}"`, undefined, a, true); }

/** how much `f` values an amount of scrip, on the -1..1 acceptance scale */
const worth = (S: Core, f: FactionId, v: number) => clamp(v / (900 + Math.max(0, total(report(S, f).income)) * 2.2 + S.f(f).scrip * .12) * (.7 + FACTION[f].ai.greed * .7), -1.2, 1.2);
/** Would `to` accept this from `from`? >0 means yes. */
export function evaluate(S: Core, to: FactionId, o: DiploOffer, from: FactionId = S.player): { score: number; reasons: string[] } {
  const why: [number, string][] = [], st = S.state, d = FACTION[to], r = S.rel(to, from), add = (v: number, t: string) => { if (Math.abs(v) > .015) why.push([v, t]); }; const no = (t: string) => ({ score: -1, reasons: [t] });
  if (to === 'wild') return no('Raccoons do not sign things'); if (!S.f(to)?.alive) return no('They no longer exist, which complicates things'); if (from === to) return no('That is a mirror'); if ((o.give ?? 0) > S.f(from).scrip) return no('You cannot afford that offer'); if ((o.ask ?? 0) > S.f(to).scrip) return no('They do not have that much scrip');
  const pr = facPower(S, from) / Math.max(1, facPower(S, to)), war = S.atWar(to, from), ratio = clamp(Math.log2(Math.max(.1, pr)), -2.5, 2.5), op = r.score / 100; if (o.give) add(worth(S, to, o.give), `Your ${num(o.give)} scrip`); if (o.ask) add(-worth(S, to, o.ask) * 1.4, `The ${num(o.ask)} scrip you want`);
  switch (o.propose) {
    case 'gift': add(1, 'Free money'); break; case 'war': return { score: 1, reasons: ['Nobody has to agree to a war'] };
    case 'peace': { if (!war) return no('You are not at war'); if (to === 'burners' && st.month >= 7 && st.month <= 9) return no('It is Burn season. Nobody is checking messages'); const age = st.turn - r.since; add(ratio * .28, ratio > 0 ? 'They fear your army' : 'They are not afraid of you'); add(op * .35, op > 0 ? 'They quite like you' : 'They dislike you'); add(Math.min(.35, age * .025) - .12, age > 5 ? 'Tired of this war' : 'The war just started'); add((d.ai.diplomacy - .5) * .3, d.ai.diplomacy > .5 ? 'Peaceable by nature' : 'Enjoys fighting'); const w = warsOf(S, to).length; if (w > 1) add(.12 * (w - 1), 'Fighting too many people'); break; }
    case 'trade': if (war) return no('You are at war'); if (r.trade) return no('You already trade'); add(op * .9 - .16, op >= .18 ? 'Good relations' : 'Barely knows you'); add(.08 + d.ai.greed * .16, 'Trade makes money'); if (!borders(S, to, from)) add(-.14, 'Shipping is murder at this distance'); add((d.ai.diplomacy - .5) * .3, d.ai.diplomacy > .5 ? 'Open to deals' : 'Keeps to themselves'); break;
    case 'nap': if (war) return no('You are at war. Try peace first'); if (r.treaty !== 'peace' && r.treaty !== 'trade') return no('You already have something better'); add(op * .9 - .05, op >= 0 ? 'Good relations' : 'Poor relations'); add((d.ai.diplomacy - .4) * .4, 'Diplomatic temperament'); add(ratio * .14, ratio > 0 ? 'Would rather not fight you' : 'Not worried about you'); add(-(d.ai.aggression - .4) * .3, d.ai.aggression > .4 ? 'Likes to keep options open' : 'Prefers quiet'); break;
    case 'alliance': { if (war) return no('You are at war'); if (S.friends(to, from)) return no('You are already bound together'); add(op * 1.1 - .42, op > .4 ? 'Trusts you' : 'Does not trust you enough yet'); add((d.ai.diplomacy - .5) * .35, 'Diplomatic temperament'); const foe = majors(S).find(x => S.atWar(x, to) && S.atWar(x, from)); if (foe) add(.22, `Shared enemy: ${FACTION[foe].short}`); if (r.treaty === 'nap') add(.08, 'You kept the pact'); if (S.regionsOf(from).length > 15) add(-.25, 'You are getting alarmingly large'); break; }
    case 'vassal': { if (r.treaty === 'vassal' || r.treaty === 'overlord') return no('That paperwork is already filed'); const n = S.regionsOf(to).length; add(-.95, 'Nobody wants a boss'); add(clamp((pr - 2) * .22, -.4, .9), pr > 2 ? 'You could crush them' : 'You do not scare them'); add(n <= 1 ? .3 : n <= 2 ? .12 : -.08 * (n - 2), n <= 2 ? 'Down to almost nothing' : 'Still has land'); add(op * .3, op > 0 ? 'They like you' : 'They dislike you'); if (war) add(.1, 'It would end the war'); break; }
    case 'joinWar': { const t = o.target; if (!t || t === to || t === from) return no('Join a war against whom, exactly'); if (S.atWar(to, t)) return no('They are already fighting them'); if (!S.atWar(from, t)) return no('You are not at war with them yourself'); if (S.friends(to, t)) return no('Those are their friends'); if (war) return no('You are at war'); const tr = S.rel(to, t); add(op * .6 - .35, op > .3 ? 'Good relations' : 'Not close enough to die for you'); add(-tr.score / 100 * .6, tr.score < 0 ? `Dislikes ${FACTION[t].short}` : `Rather likes ${FACTION[t].short}`); add((d.ai.aggression - .4) * .5, d.ai.aggression > .4 ? 'Always up for a fight' : 'Not the fighting type'); if (r.treaty === 'alliance' || r.treaty === 'overlord') add(.35, 'Bound by treaty'); add(borders(S, to, t) ? .1 : -.25, borders(S, to, t) ? 'Right next door' : 'Very far away'); if (warsOf(S, to).length) add(-.2, 'Already busy'); break; }
  }
  const score = clamp(why.reduce((s, x) => s + x[0], 0), -1, 1); return { score, reasons: why.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])).map(([v, t]) => `${v > 0 ? '+' : '−'} ${t}`) };
}
/** carry out an agreed deal */
export function enact(S: Core, from: FactionId, to: FactionId, o: DiploOffer) {
  const pay = (a: FactionId, b: FactionId, v: number) => { const n = Math.min(v, S.f(a).scrip); S.f(a).scrip -= n; S.f(b).scrip += n; }; if (o.give) pay(from, to, o.give); if (o.ask) pay(to, from, o.ask); const me = from === S.player || to === S.player, x = S.rel(from, to), y = S.rel(to, from), A = FACTION[from].short, B = FACTION[to].short;
  switch (o.propose) {
    case 'gift': S.incident(to, from, clamp((o.give ?? 0) / 60, 1, 22), 'Sent a thoughtful gift', 14); break;
    case 'peace': makePeace(S, from, to); break;
    case 'trade': x.trade = y.trade = true; S.emit({ t: 'treaty', a: from, b: to, treaty: 'trade' }); if (me) S.log('peace', `${A} and ${B} are now trading. ${S.rng.pick(['Mostly socks.', 'Mostly batteries and compliments.', 'The first shipment is all tote bags.', 'Both sides think they got the better deal.'])}`, undefined, from, true); break;
    case 'nap': setTreaty(S, from, to, 'nap'); x.truceUntil = y.truceUntil = Math.max(x.truceUntil, S.state.turn + 10); S.log('peace', `${A} and ${B} have agreed not to hit each other.`, undefined, from, me); break;
    case 'alliance': setTreaty(S, from, to, 'alliance'); S.log('peace', `${A} and ${B} are allies. Matching jackets are under discussion.`, undefined, from, true); break;
    case 'vassal': setTreaty(S, from, to, 'vassal'); S.log('peace', `${B} now answers to ${A}, through gritted teeth.`, undefined, from, true); for (const w of warsOf(S, to)) if (w !== from && !S.friends(w, from) && !S.atWar(w, from) && w !== S.player && from !== S.player) declareWar(S, from, w, true); break;
    case 'joinWar': if (o.target) { declareWar(S, to, o.target, true); S.incident(to, from, -4, 'Dragged us into a war', 8); } break; case 'war': declareWar(S, from, to); break;
  }
}
export const cancelTreaty = (S: Core, a: FactionId, b: FactionId) => setTreaty(S, a, b, 'peace');
