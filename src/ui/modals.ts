import type { AudioApi, BattleResult, BattleSetup, CampaignState, FactionId, GameApi, Pending, SideSetup } from '@/core/types';
import { FACTION } from '@/data/factions';
import { MONTHS, REGION } from '@/data/regions';
import { UNIT } from '@/data/units';
import { levelName } from '@/data/buildings';
import { board, btn, charPortrait, crest, fmt, ftag, h, ico, layer, leaderPortrait, poster, tip, tipCard, toast, unitArt, type Kid } from './common';
import { dateOf, factionVars, regionsOf, unitCard } from './hudutil';
import { BIOME, DIFFICULTY, TREATY, WEATHER } from './lore';

type P<K extends Pending['kind']> = Extract<Pending, { kind: K }>;
const men = (s: SideSetup) => s.units.reduce((n, u) => n + u.count, 0), worth = (s: SideSetup) => s.units.reduce((n, u) => n + (UNIT[u.def] ? UNIT[u.def].cost * u.count / UNIT[u.def].count * (1 + u.xp * .05) : 0), 0);
const face = (s: SideSetup, mood: 'calm' | 'angry' | 'happy' | 'dead' = 'calm') => s.general ? charPortrait(s.general, mood) : leaderPortrait(s.faction, mood);
const place = (s: BattleSetup) => REGION[s.region]?.name ?? 'Nowhere, Nevada';

/* ───────── battle offer ───────── */
export function showBattleOffer(root: HTMLElement, p: P<'battle'>, g: GameApi): Promise<'fight' | 'auto' | 'retreat'> {
  return new Promise(res => {
    const s = p.setup, me = s.playerSide ?? 0, you = s.sides[me], them = s.sides[1 - me], W = WEATHER[s.weather], a = worth(you), b = worth(them), share = Math.min(.92, Math.max(.08, p.odds * .6 + .4 * a / Math.max(1, a + b))), odds = Math.round(p.odds * 100), attack = me === 0;
    const pick = (r: 'fight' | 'auto' | 'retreat') => { l.close(); removeEventListener('keydown', key); g.audio.sfx(r === 'retreat' ? 'march' : 'horn'); res(r); };
    const side = (x: SideSetup, cls: string, who: string) => h('section.bo-side', { class: cls, style: factionVars(x.faction) }, h('header', null, h('div.bo-face', null, face(x, cls === 'them' ? 'angry' : 'calm'), h('span.bo-crest', null, crest(x.faction))), h('div', null, h('span.bo-who', null, who), h('h3', null, x.name), h('p', null, x.general ? `${x.general.name}, level ${x.general.level}` : 'No general'), h('p.num', null, `${fmt(men(x))} soldiers, ${x.units.length} units`))), h('div.cards.wrap', null, x.units.map(u => unitCard(u, { color: FACTION[x.faction].color }))));
    const fact = (i: string, n: string, t: string) => tip(h('span.chip', null, ico(i), n), t);
    const el = h('div.scrim.own.modal', null, h('section.offer.sign', null, h('header.bo-head', null, h('h2', null, s.siege ? `${attack ? 'Assault on' : 'Defense of'} ${place(s)}` : `Battle near ${place(s)}`), h('div.bo-facts', null, fact('map', BIOME[s.biome] ?? s.biome, 'The ground you will fight on.'), fact(W.icon, W.name, W.text), s.river ? fact('fog', 'River', 'Fords are slow. Bridges are popular.') : null, s.elevation > 1500 ? fact('growth', `${fmt(s.elevation * 3.281)} ft`, 'Thin air. Everybody tires faster except Colorado.') : null, s.siege?.walls ? fact('shield', levelName('walls', s.siege.walls, s.sides[1].faction), 'Bring something that breaks walls, or go through the gate.') : null)),
      h('div.bo-body.paper', null, side(you, 'you', attack ? 'You attack' : 'You defend'), h('div.bo-vs', null, h('div.bo-bal', { role: 'img', 'aria-label': `Balance of power ${Math.round(share * 100)} percent yours` }, h('i', { style: `flex:${share};background:${FACTION[you.faction].color}` }), h('i', { style: `flex:${1 - share};background:${FACTION[them.faction].color}` }), h('b', { style: `left:${share * 100}%` })), h('span', null, share > .62 ? 'You outmatch them' : share > .53 ? 'You have a slight edge' : share > .47 ? 'Dead even' : share > .38 ? 'They have a slight edge' : 'You are outmatched')), side(them, 'them', attack ? 'They defend' : 'They attack')),
      h('footer.bo-foot', null, btn('Retreat', () => pick('retreat'), { icon: 'withdraw', disabled: !p.canRetreat, tip: p.canRetreat ? 'Fall back. You lose some stragglers and some pride.' : 'There is nowhere to go.' }), btn(['Auto-resolve ', h('span.num', { class: 'odds' }, `${odds}% to win`)], () => pick('auto'), { icon: 'dice', tip: `Let the generals sort it out. ${odds > 75 ? 'This should be fine.' : odds > 45 ? 'It could go either way.' : 'Fighting it yourself may go better.'}` }), btn('Fight in person', () => pick('fight'), { cls: 'btn-primary btn-lg', icon: 'war', tip: 'Command the battle in 3D. Key: Enter' }))));
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter' && !(document.activeElement as HTMLElement)?.matches('button:focus-visible')) { e.preventDefault(); pick('fight'); } }; el.addEventListener('keydown', key); const l = layer(root, el, 'Battle', null); g.audio.sfx('war');
  });
}

/* ───────── results as a newspaper ───────── */
const seedOf = (s: BattleSetup) => Math.abs(s.seed | 0);
export function headline(s: BattleSetup, r: BattleResult): [string, string] {
  const w = s.sides[r.winner], l = s.sides[1 - r.winner], W = FACTION[w.faction].short, L = FACTION[l.faction].short, T = place(s), wl = r.sides[r.winner].lost / Math.max(1, men(w)), n = seedOf(s), pick = (a: [string, string][]) => a[n % a.length], youWon = s.playerSide === r.winner;
  const many = (f: string) => f !== 'house' && /s$/.test(FACTION[f as FactionId].short), v = (f: string, plural: string, one: string) => many(f) ? plural : one, w1 = w.faction, l1 = l.faction;
  if (wl > .6) return pick([[`${W} ${v(w1, 'Win', 'Wins')}, Technically`, `Survivors describe the mood as “quiet.” ${L} ${v(l1, 'describe', 'describes')} it as “also quiet.”`], [`Nobody Really Won in ${T}`, `Officials confirm it was ${W}, by the narrowest and saddest of margins`]]);
  if (wl < .12) return pick([[`${L} Embarrassed Near ${T}`, 'Witness: “I went to get a sandwich and it was over”'], [`${T} Rout Blamed on “Vibes”`, `${W} barely ${v(w1, 'break', 'breaks')} a sweat; ${L} ${v(l1, 'break', 'breaks')} most other things`]]);
  if (s.siege) return r.winner === 0 ? pick([[`${T} Changes Hands Again`, 'Residents asked to update their return address, again'], [`${W} ${v(w1, 'Are', 'Is')} Inside ${T}`, 'Parking expected to be affected']]) : pick([[`${T} Holds`, `${L} ${v(l1, 'go', 'goes')} home, ${v(l1, 'cite', 'cites')} “walls”`], ['Local Wall Works', 'Taxpayers who complained about the wall now quiet about the wall']]);
  return youWon ? pick([[`${W} ${v(w1, 'Win', 'Wins')} Big in ${T}`, `${L} ${v(l1, 'leave', 'leaves')} behind weapons, tents, one very good cooler`], [`${L} “Not Even Mad”`, `Sources say ${L} ${v(l1, 'are', 'is')} extremely mad`], ['Area Militia Peaks', `${W} already ${v(w1, 'talk', 'talks')} about it as if it were high school football`]]) : pick([[`${L} ${v(l1, 'Lose', 'Loses')} Field, Car Keys`, `${W} ${v(w1, 'celebrate', 'celebrates')} near ${T}; neighbors ask for some quiet`], ['It Was Going So Well', `${L} general “would like a do-over”`], ['Dysentery Cleared of Blame', `Loss near ${T} was self-inflicted, doctors confirm`]]);
}
export function showBattleResults(root: HTMLElement, s: BattleSetup, r: BattleResult, x: GameApi | AudioApi): Promise<void> {
  return new Promise(res => {
    const au = 'audio' in x ? x.audio : x, [big, sub] = headline(s, r), w = s.sides[r.winner], l = s.sides[1 - r.winner], won = s.playerSide === r.winner, me = s.playerSide ?? 0, m = Math.floor(r.seconds / 60), sec = Math.round(r.seconds % 60), state = REGION[s.region]?.state;
    let mvp = r.mvp ? [0, 1].flatMap(i => s.sides[i].units.map(u => ({ u, i, k: r.sides[i].units.find(q => q.uid === u.uid)?.kills ?? 0 }))).find(q => q.u.uid === r.mvp || UNIT[q.u.def]?.name === r.mvp) : undefined; mvp ??= [0, 1].flatMap(i => s.sides[i].units.map(u => ({ u, i, k: r.sides[i].units.find(q => q.uid === u.uid)?.kills ?? 0 }))).sort((a, b) => b.k - a.k)[0];
    const table = (i: number) => { const S = s.sides[i], R = r.sides[i]; return h('section.np-side', { style: factionVars(S.faction) }, h('header', null, ftag(S.faction, S.name), h('b', null, i === r.winner ? 'Won' : 'Lost')), h('p.num', null, `${fmt(R.lost)} lost, ${fmt(R.kills)} taken out`, R.generalDead ? '. The general did not make it.' : '.'), h('div.np-units', null, S.units.map(u => { const q = R.units.find(y => y.uid === u.uid), rem = q?.remaining ?? 0; return h('div.np-u', { class: rem ? '' : 'gone' }, unitArt(UNIT[u.def], 128, 128), h('span', null, UNIT[u.def].name), h('span.num', null, `${rem} of ${u.count}`), h('span.num', null, `${q?.kills ?? 0} KOs`)); }))); };
    const done = () => { k.close(); au.sfx('close'); res(); };
    const el = h('div.scrim.own.modal', null, h('article.news', null, h('header.np-mast', null, h('span', null, `${MONTHS[s.month]}. Late edition`), h('h1', null, `The ${place(s)} `, h('span', null, 'Gazette-ish')), h('span', null, '50 scrip, or a potato')),
      h('div.np-lead', null, h('div', null, h('h2', null, big), h('p.np-sub', null, sub), h('p.np-body', null, h('b', null, `${place(s)}, ${state}. `), `${w.name} beat ${l.name} ${m ? `after ${m} minute${m > 1 ? 's' : ''}${sec ? ` and ${sec} seconds` : ''}` : `in ${sec} seconds`} of what one onlooker called “a lot of yelling.” ${FACTION[w.faction].leader.name} was available for comment: “${FACTION[w.faction].lines.victory[seedOf(s) % FACTION[w.faction].lines.victory.length]}”`), r.heroKills > 0 ? h('p.np-body', null, `You personally took out ${r.heroKills}. Several of them would like to speak with you.`) : null),
        h('figure', null, h('div.np-photos', null, h('div', null, face(w, 'happy')), h('div', null, face(l, r.sides[1 - r.winner].generalDead ? 'dead' : 'angry'))), h('figcaption', null, `Left: ${w.general?.name ?? FACTION[w.faction].leader.name}. Right: somebody having a bad day.`)),
        mvp ? h('aside.np-mvp', null, h('h3', null, 'Player of the game'), unitArt(UNIT[mvp.u.def], 128, 128), h('b', null, UNIT[mvp.u.def].name), h('span.num', null, `${mvp.k} KOs`)) : null),
      h('div.np-cols', null, table(me), table(1 - me)), h('footer.np-foot', null, h('b', { class: won ? 'good' : s.playerSide == null ? '' : 'bad' }, s.playerSide == null ? `${w.name} won` : won ? 'Victory' : 'Defeat'), btn('Continue', done, { cls: 'btn-primary btn-lg' }))));
    const k = layer(root, el, 'Battle results', done); el.addEventListener('keydown', e => { if (e.key === 'Enter' && !(document.activeElement as HTMLElement)?.matches('button')) done(); }); au.sfx(won ? 'crowdCheer' : 'bell');
  });
}

/* ───────── somebody made you an offer ───────── */
export function showDiploOffer(root: HTMLElement, p: P<'offer'>, g: GameApi): Promise<boolean> {
  return new Promise(res => {
    const F = FACTION[p.from], o = p.offer, me = g.sim.state.player, r = g.sim.state.factions[p.from]?.relations[me], what: Record<string, string> = { peace: 'Peace', trade: 'A trade deal', nap: 'A non-aggression pact', alliance: 'An alliance', vassal: 'You would work for them', war: 'War', gift: 'A gift', joinWar: `Join their war against ${o.target ? FACTION[o.target].short : 'someone'}` }, end = (v: boolean) => { b.close(); g.audio.sfx(v ? 'treaty' : 'close'); res(v); };
    const b = board(root, { title: 'A visitor at the gate', icon: 'treaty', cls: 'mid', modal: true, audio: g.audio, onClose: null, body: h('div.dof', { style: factionVars(p.from) }, h('div.dip-who', null, h('div.dip-face', null, leaderPortrait(p.from, o.propose === 'war' ? 'angry' : 'calm')), h('div', null, h('h3', null, F.leader.name), h('p.t-soft', null, `${F.leader.title}, ${F.name}`), h('blockquote', null, p.line))),
      h('ul.terms', null, h('li', null, ico('scroll'), h('b', null, what[o.propose])), o.give ? h('li.good', null, ico('plus'), `They pay you ${fmt(o.give)} scrip`) : null, o.ask ? h('li.bad', null, ico('minus'), `You pay them ${fmt(o.ask)} scrip. You have ${fmt(g.sim.state.factions[me].scrip)}.`) : null, h('li', null, ico(TREATY[r?.treaty ?? 'peace'].icon), `Right now: ${TREATY[r?.treaty ?? 'peace'].name.toLowerCase()}, opinion ${Math.round(r?.score ?? 0)}`))),
      foot: [btn('Refuse', () => end(false), { icon: 'close' }), btn('Accept', () => end(true), { cls: 'btn-primary btn-lg', icon: 'check', disabled: !!o.ask && g.sim.state.factions[me].scrip < o.ask, tip: 'Shake on it.' })] });
  });
}

/* ───────── captured ───────── */
export function showCaptured(root: HTMLElement, p: P<'captured'>, g: GameApi): Promise<'occupy' | 'loot' | 'raze'> {
  return new Promise(res => {
    const d = REGION[p.region], r = g.sim.state.regions[p.region], L = r.buildings.main ?? 1, loot = Math.round(d.wealth * (2.2 + L * .7)), raze = Math.round(d.wealth * (3 + L * 1.3));
    const O = { occupy: { name: 'Occupy', icon: 'flag', cls: 'btn-primary', lead: 'Put out a sign-in sheet.', fx: [['+', 'Keep every building and person'], ['+', `Worth more every month`], ['−', 'Order is shaky for a while']] }, loot: { name: 'Loot', icon: 'scrip', cls: '', lead: 'Take the good patio furniture.', fx: [['+', `${fmt(loot)} scrip now`], ['−', 'Town damaged, order −16'], ['−', '10% of people leave, one building may go with them']] }, raze: { name: 'Raze', icon: 'fire', cls: 'btn-danger', lead: 'Sell it for parts.', fx: [['+', `${fmt(raze)} scrip now`], ['−', 'You do not keep the town'], ['−', 'Every faction thinks less of you']] } } as const;
    const b = board(root, { title: `${d.name} is yours`, icon: 'flag', cls: 'cap', modal: true, audio: g.audio, onClose: null, body: [h('p.lead', null, `“${d.blurb}” ${FACTION[p.from].short} left in a hurry. What happens to the place now?`), h('div.caps', null, p.options.map(k => { const o = O[k]; return h('article.capc', { class: k }, h('div.cap-i', null, ico(o.icon)), h('h3', null, o.name), h('p', null, o.lead), h('ul', null, o.fx.map(([s, t]) => h('li', { class: s === '+' ? 'good' : 'bad' }, ico(s === '+' ? 'plus' : 'minus'), h('span', null, t)))), btn(`${o.name} ${d.name}`, () => { b.close(); g.audio.sfx(k === 'raze' ? 'fire' : k === 'loot' ? 'coin' : 'horn'); res(k); }, { cls: o.cls })); }))] });
  });
}

/* ───────── game over ───────── */
export function showGameOver(root: HTMLElement, s: CampaignState, score: number, g: GameApi): Promise<'continue' | 'quit'> {
  return new Promise(res => {
    const F = FACTION[s.player], win = s.victory !== 'defeat', n = regionsOf(g).length, alive = s.party.filter(p => p.alive), dead = s.party.filter(p => !p.alive), S = s.stats, goal = s.player === 'stumptown' ? 'Salt Lake City' : 'Oregon City', winner = s.winner && s.winner !== s.player ? FACTION[s.winner as FactionId].short : null;
    const obit = win ? s.victory === 'trail' ? `After ${s.turn} months on the road, ${F.leader.name} rolled into ${goal} with ${alive.length ? alive.map(p => p.name).join(', ') : 'an empty wagon'}. There was a line. They waited in it.` : `${F.name} now runs most of the West, a responsibility they describe as “a lot of emails.” ${F.leader.name} has asked for one quiet weekend.` : `${F.name}, of ${REGION[F.capital].name}, passed away in ${dateOf(s.turn)} after a short illness (strategy). They are survived by ${winner ? `${winner}, who are already remodeling` : 'several raccoons'}.`;
    const facts: [string, string][] = [['Score', fmt(score)], ['Months', String(s.turn)], ['Regions held', String(n)], ['Battles won', fmt(S.battlesWon ?? 0)], ['Battles lost', fmt(S.battlesLost ?? 0)], ['Towns taken', fmt(S.regionsTaken ?? 0)], ['Things built', fmt(S.built ?? 0)], ['Friends left', `${alive.length} of 5`]];
    const text = `TOTAL WAR: OREGON TRAIL\n${F.short}, ${DIFFICULTY[s.difficulty].name}\n${win ? s.victory === 'trail' ? `Reached ${goal}` : 'Conquered the West' : 'Died of dysentery (strategic)'} in ${s.turn} months\nScore ${fmt(score)}. ${alive.length} of 5 friends survived${dead[0] ? `. RIP ${dead.map(d => d.name).join(', ')}` : ''}\n${location.origin}`;
    const end = (v: 'continue' | 'quit') => { l.close(); res(v); }, copy = async () => { try { await navigator.clipboard.writeText(text); toast('Copied. Go bother your friends.'); } catch { const t = h('textarea.field.share-t', { rows: 6, readonly: true }, text) as HTMLTextAreaElement; share.replaceChildren(t); t.select(); } };
    const share = h('div.go-share', null, h('pre', null, text), btn('Copy to share', () => void copy(), { icon: 'scroll', cls: 'btn-sm' }));
    const el = h('div.scrim.own.modal.over', { class: win ? 'won' : 'lost' }, h('div.gover', { style: factionVars(s.player) }, win ? h('div.go-poster', null, poster(s.player)) : h('div.go-tomb', null, h('div.tomb', null, h('span', null, 'Here lies'), h('b', null, F.short), h('i', null, `April 2031 to ${dateOf(s.turn)}`), h('p', null, 'Died of dysentery, strategically'))),
      h('section.sign', null, h('h2', null, win ? s.victory === 'trail' ? 'End of the trail' : 'The West is yours' : 'You have died of dysentery'), h('div.go-body.paper', null, h('p.lead', null, obit), h('dl.go-stats', null, facts.map(([k, v], i) => h('div', { class: i ? '' : 'big' }, h('dt', null, k), h('dd.num', null, v)))), share), h('footer.board-foot', null, btn('Leaderboards', () => g.openLeaderboards(), { icon: 'trophy' }), win ? btn('Keep playing', () => end('continue'), { icon: 'wagon' }) : null, btn('Back to title', () => end('quit'), { cls: 'btn-primary' })))));
    const l = layer(root, el, win ? 'Victory' : 'Defeat', null); g.audio.sfx(win ? 'crowdCheer' : 'bell'); void tip; void tipCard;
  });
}
export type { Kid };
