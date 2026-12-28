import type { Command, DiploOffer, FactionId, TechDef } from '@/core/types';
import { hash } from '@/core/rng';
import { FACTION, FACTIONS } from '@/data/factions';
import { MONTHS, REGION } from '@/data/regions';
import { TECH, TECHS } from '@/data/techs';
import { bar, board, btn, confirmBox, crest, fmt, ftag, h, ico, kindIcon, leaderPortrait, modList, portrait, sign, tip, tipCard, toast, type Kid, type Mood } from './common';
import type { CampaignHUD } from './hud';
import { armiesOf, canResearch, CONQUEST, dateOf, dist, factionVars, regionsOf, rerender, researchRate, rpos, trailGoal, treatyOf } from './hudutil';
import { ROLE_ICON, ROLE_TEXT, TREATY } from './lore';
import { settingsBody } from './settings';

export type PanelId = 'diplomacy' | 'research' | 'faction' | 'party' | 'objectives' | 'log' | 'help' | 'menu';
export const PANELS: { id: PanelId; name: string; icon: string; hint: string }[] = [
  { id: 'diplomacy', name: 'Diplomacy', icon: 'treaty', hint: 'Talk to the neighbors, or stop talking to them.' }, { id: 'research', name: 'Research', icon: 'research', hint: 'Choose what your smartest person works on.' }, { id: 'faction', name: 'Your faction', icon: 'star', hint: 'Income, traits, and the powers clout buys.' },
  { id: 'party', name: 'Wagon Party', icon: 'wagon', hint: 'Five friends, their ailments, and the ones you have lost.' }, { id: 'objectives', name: 'Objectives', icon: 'flag', hint: 'How to win, and how far along you are.' }, { id: 'log', name: 'Event log', icon: 'scroll', hint: 'Everything that has happened, in order of regret.' },
  { id: 'help', name: 'Park Ranger Guide', icon: 'help', hint: 'Controls and how things work.' }, { id: 'menu', name: 'Rest area', icon: 'settings', hint: 'Save, load, settings, quit.' },
];
export interface OpenPanel { id: PanelId; refresh(): void; close(): void }
export function openPanel(hud: CampaignHUD, id: PanelId, arg: string | undefined, closed: () => void): OpenPanel {
  const p = PANELS.find(x => x.id === id)!, make = { diplomacy, research, faction, party, objectives, log, help, menu }[id](hud, arg, () => done()), box = h('div.pn', { class: 'pn-' + id });
  const b = board(hud.root, { title: p.name, icon: p.icon, cls: id === 'diplomacy' || id === 'research' ? 'wide' : id === 'faction' ? '' : 'mid', body: box, audio: hud.g.audio, onClose: () => closed() }); let live = true;
  const refresh = () => { if (live) rerender(box, make(refresh)); }, done = () => { if (!live) return; live = false; b.close(); closed(); }; refresh(); if (id === 'research') queueMicrotask(() => box.querySelector('.tn.now,.tn.open')?.scrollIntoView({ inline: 'center', block: 'nearest' }));
  return { id, refresh, close: done };
}
type Make = (refresh: () => void) => Kid;
const issue = async (hud: CampaignHUD, c: Command) => { const r = await hud.g.issue(c); if (!r.ok) { hud.g.audio.sfx('error'); toast(r.reason ?? 'That did not work.'); } return r; };
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const pick = <T,>(a: T[], k: number) => a[Math.abs(k) % a.length];

/* ───────── diplomacy ───────── */
const OFFERS: { k: DiploOffer['propose']; name: string; icon: string; text: string }[] = [
  { k: 'peace', name: 'Peace', icon: 'treaty', text: 'Stop fighting. Neither side attacks for eight months.' }, { k: 'trade', name: 'Trade', icon: 'trade', text: 'Both sides earn scrip every month. Mostly socks.' }, { k: 'nap', name: 'Non-aggression', icon: 'halt', text: 'A promise not to hit each other. Breaking it costs you clout and friends.' }, { k: 'alliance', name: 'Alliance', icon: 'shield', text: 'Fight each other’s wars. Matching jackets under discussion.' },
  { k: 'gift', name: 'Gift', icon: 'heart', text: 'Send scrip, improve their opinion. No strings visible.' }, { k: 'joinWar', name: 'Join my war', icon: 'horse', text: 'Ask them to fight someone you are already fighting.' }, { k: 'vassal', name: 'Work for me', icon: 'flag', text: 'They keep their towns and send you tribute. Nobody loves being asked.' }, { k: 'war', name: 'Declare war', icon: 'war', text: 'They do not have to agree to this one.' },
];
function diplomacy(hud: CampaignHUD, arg: string | undefined): Make {
  const g = hud.g, me = g.sim.state.player, all = () => FACTIONS.filter(f => f.id !== me && f.id !== 'wild' && g.sim.state.factions[f.id]?.alive).sort((a, b) => Number(b.playable) - Number(a.playable) || (treatyOf(g, b.id) === 'war' ? 1 : 0) - (treatyOf(g, a.id) === 'war' ? 1 : 0));
  let who = (arg && all().some(f => f.id === arg) ? arg : all().find(f => treatyOf(g, f.id) === 'war')?.id ?? all()[0]?.id) as FactionId, o: DiploOffer = { propose: 'trade' }, say = '', mood: Mood = 'calm', listOpen = !arg && innerWidth <= 820;
  const reset = (f: FactionId) => { who = f; listOpen = false; const t = treatyOf(g, f), r = g.sim.state.factions[f].relations[me]; o = { propose: t === 'war' ? 'peace' : r?.trade ? 'nap' : 'trade' }; mood = t === 'war' ? 'angry' : (r?.score ?? 0) > 30 ? 'happy' : 'calm'; say = pick(t === 'war' ? FACTION[f].lines.war : FACTION[f].lines.greet, g.sim.state.turn); };
  if (who) { reset(who); listOpen = !arg && innerWidth <= 820; }
  const rel = (v: number) => tip(h('span.rel', { role: 'img', 'aria-label': `Opinion of you ${Math.round(v)}` }, h('i', { style: v >= 0 ? `left:50%;width:${v / 2}%;background:#4f8a32` : `right:50%;width:${-v / 2}%;background:#b3261e` })), `Their opinion of you: ${sign(v)}`);
  return refresh => {
    const s = g.sim.state, fs = all(); if (!fs.length) return h('p.lead', null, 'There is nobody left to talk to. This is either victory or a very long weekend.'); if (!s.factions[who]?.alive) reset(fs[0].id);
    const F = FACTION[who], r = s.factions[who].relations[me], t = treatyOf(g, who), score = r?.score ?? 0, mine = s.factions[me], theirs = s.factions[who], foes = FACTIONS.filter(f => f.id !== who && f.id !== me && s.factions[f.id]?.alive && treatyOf(g, f.id) === 'war' && f.id !== 'wild');
    const usable = OFFERS.filter(x => t === 'war' ? ['peace', 'gift', 'vassal'].includes(x.k) : x.k !== 'peace' && !(x.k === 'trade' && r?.trade) && !(x.k === 'nap' && t !== 'peace' && t !== 'trade') && !(x.k === 'alliance' && ['alliance', 'vassal', 'overlord'].includes(t)) && !(x.k === 'vassal' && (t === 'vassal' || t === 'overlord')) && !(x.k === 'joinWar' && !foes.length));
    if (!usable.some(x => x.k === o.propose)) o = { propose: usable[0].k }; if (o.propose === 'joinWar' && !o.target) o.target = foes[0]?.id; if (o.propose === 'gift' && !o.give) o.give = Math.min(300, Math.floor(mine.scrip / 50) * 50);
    const ev = g.sim.evaluate(who, o), cur = OFFERS.find(x => x.k === o.propose)!, yes = ev.score > 0, near = !yes && ev.score > -.2, word = o.propose === 'war' ? 'They will be told' : yes ? ev.score > .35 ? 'They will accept, gladly' : 'They will accept' : near ? 'Close. Sweeten it' : ev.score > -.6 ? 'They will refuse' : 'Not a chance';
    const slider = (k: 'give' | 'ask', label: string, max: number) => { const top = Math.max(0, Math.floor(Math.min(max, 5000) / 50) * 50), out = h('b.num', null, fmt(o[k] ?? 0)), i = h('input', { type: 'range', min: 0, max: top || 50, step: 50, value: o[k] ?? 0, disabled: !top, 'aria-label': label, 'data-key': k, style: `--fill:${top ? (o[k] ?? 0) / top * 100 : 0}%`, oninput: () => { o = { ...o, [k]: +i.value || undefined }; out.textContent = fmt(+i.value); i.style.setProperty('--fill', +i.value / top * 100 + '%'); }, onchange: () => refresh() }) as HTMLInputElement; return h('label.deal', null, h('span', null, label), i, out); };
    const send = async () => {
      if (o.propose === 'war' && !await confirmBox(hud.root, `War with ${F.short}?`, t === 'peace' || t === 'trade' ? 'Trade stops, their friends may join in, and nobody gets invited to the potluck.' : 'You have an agreement with them. Breaking it costs 15 clout and everyone will hear about it.', 'Declare war', g.audio)) return;
      const war = o.propose === 'war', x = await issue(hud, { t: 'diplo', to: who, offer: { ...o } }); if (!x.ok && !x.text) return; const good = x.ok && (war ? false : yes); mood = war ? 'angry' : good ? 'happy' : 'angry'; say = x.text ?? pick(war ? F.lines.war : good ? F.lines.accept : F.lines.refuse, Date.now() / 1000 | 0); if (good) g.audio.sfx('treaty'); if (war || good) { const keep = say, m = mood; reset(who); say = keep; mood = m; } refresh();
    };
    return h('div.dip', { class: listOpen ? 'list' : '', style: factionVars(who) },
      h('ul.dip-list', { 'data-scroll': 'dl' }, fs.map(f => { const q = s.factions[f.id].relations[me], tt = treatyOf(g, f.id); return h('li', null, h('button.dip-f', { type: 'button', 'data-key': 'd' + f.id, 'aria-pressed': String(f.id === who), onclick: () => { g.audio.sfx('click'); reset(f.id); refresh(); } }, h('span.dip-c', null, crest(f.id)), h('span', null, h('b', null, f.short), h('i', { class: tt === 'war' ? 'bad' : '' }, TREATY[tt].name, q?.trade && tt !== 'trade' ? ', trading' : '')), rel(q?.score ?? 0))); })),
      h('div.dip-main', null, h('button.btn.btn-sm.dip-back', { type: 'button', onclick: () => { listOpen = true; refresh(); } }, ico('chevron'), 'Everyone'),
        h('div.dip-who', null, h('div.dip-face', null, leaderPortrait(who, mood)), h('div', null, h('h3', null, F.leader.name), h('p.t-soft', null, `${F.leader.title}, ${F.name}`), h('blockquote', null, say))),
        h('div.dip-cols', null,
          h('div.dip-rel', null, h('h4', null, 'Where you stand'), h('p.standing', null, h('span.chip', { class: t === 'war' ? 'alert' : '' }, ico(TREATY[t].icon), TREATY[t].name), r?.trade ? h('span.chip', null, ico('trade'), 'Trading') : null, (r?.truceUntil ?? 0) > s.turn ? h('span.chip', null, ico('clock'), `Truce, ${r!.truceUntil - s.turn} mo`) : null), h('div.rel-row', null, rel(score), h('b.num', { class: score < 0 ? 'bad' : score > 0 ? 'good' : '' }, Math.round(score) ? sign(score) : '0')), r?.mood.length ? h('ul.moods', null, r.mood.map(x => { const [v, ...w] = x.split(' '); return h('li', null, h('b.num', { class: v[0] === '+' ? 'good' : 'bad' }, v), w.join(' ')); })) : h('p.t-soft', null, score ? 'First impressions only. They will have reasons by next month.' : 'They have no strong feelings about you yet.'),
            h('p.t-soft.their', null, `${plural(regionsOf(g, who).length, 'region')}, ${plural(armiesOf(g, who).length, 'army', 'armies')}. `, (() => { const w = FACTIONS.filter(f => f.id !== me && f.id !== who && f.id !== 'wild' && s.factions[f.id]?.alive && s.factions[who].relations[f.id]?.treaty === 'war'); return w.length ? `At war with ${w.map(f => f.short).join(', ')}.` : 'At war with nobody else.'; })())),
          h('div.dip-offer', null, h('h4', null, 'Make an offer'), h('div.offers', { role: 'group', 'aria-label': 'Offer type' }, usable.map(x => tip(h('button.offer-b', { type: 'button', class: x.k === 'war' ? 'war' : '', 'data-key': 'o' + x.k, 'aria-pressed': String(x.k === o.propose), onclick: () => { o = { propose: x.k }; g.audio.sfx('click'); refresh(); } }, ico(x.icon), x.name), x.text))),
            h('p', null, cur.text), o.propose === 'joinWar' ? h('div.targets', null, foes.map(f => h('button.tgt', { type: 'button', 'data-key': 't' + f.id, 'aria-pressed': String(o.target === f.id), onclick: () => { o = { ...o, target: f.id }; refresh(); } }, ftag(f.id)))) : null,
            o.propose !== 'war' ? slider('give', 'You pay', mine.scrip) : null, o.propose !== 'war' && o.propose !== 'gift' ? slider('ask', 'They pay', theirs.scrip) : null,
            h('div.verdict', { class: o.propose === 'war' ? 'no' : yes ? 'yes' : near ? 'near' : 'no', 'aria-live': 'polite' }, h('div.v-head', null, h('b', null, word)), o.propose !== 'war' ? h('span.v-bar', null, h('i', { style: `left:${(Math.max(-1, Math.min(1, ev.score)) + 1) * 50}%` })) : null, h('ul', null, ev.reasons.slice(0, 5).map(x => h('li', { class: x[0] === '+' ? 'good' : x[0] === '−' ? 'bad' : '' }, x)))),
            btn(o.propose === 'war' ? 'Declare war' : o.propose === 'gift' ? 'Send gift' : 'Send offer', () => void send(), { cls: o.propose === 'war' ? 'btn-danger' : 'btn-primary', icon: cur.icon, key: 'send', disabled: o.propose === 'gift' && !o.give })))));
  };
}

/* ───────── research ───────── */
const BR = { war: { name: 'Warpath', note: 'Hitting things, and not being hit back', c: '#d2691a' }, civic: { name: 'Civic Loop', note: 'Money, order, sourdough', c: '#0b5d43' }, trail: { name: 'Long Haul Trail', note: 'Marching farther, dying less', c: '#2f6f8a' } } as const;
function research(hud: CampaignHUD): Make {
  const g = hud.g;
  return () => {
    const me = g.sim.state.factions[g.sim.state.player], rate = researchRate(g), open = new Set(canResearch(g).map(t => t.id)), months = (t: TechDef) => Math.max(1, Math.ceil((t.cost - (me.research?.id === t.id ? me.research.progress : 0)) / rate)), CW = 188, RH = 76, PX = 26, W = PX * 2 + 6 * CW, col = (t: TechDef) => PX + (t.tier - 1) * CW;
    const cur = me.research ? TECH[me.research.id] : null;
    const branch = (k: keyof typeof BR) => {
      const list = TECHS.filter(t => t.branch === k), pos = new Map<string, { x: number; y: number }>(); for (const t of list) { const same = list.filter(x => x.tier === t.tier), i = same.indexOf(t); pos.set(t.id, { x: col(t), y: same.length > 1 ? i * RH : RH / 2 + (t.tier % 2 ? -9 : 9) }); }
      const paths = list.flatMap(t => t.req.map(q => { const a = pos.get(q)!, b = pos.get(t.id)!, x0 = a.x + 158, y0 = a.y + 32, x1 = b.x, y1 = b.y + 32, on = me.techs.includes(q); return `<path d="M${x0} ${y0}C${x0 + 20} ${y0} ${x1 - 20} ${y1} ${x1} ${y1}" fill="none" stroke="${on ? BR[k].c : '#7d684a'}" stroke-width="${on ? 5 : 3.5}" stroke-dasharray="${on ? 'none' : '8 7'}" stroke-linecap="round"/>`; })).join('');
      return h('section.trail', { style: `--bc:${BR[k].c}` }, h('header', null, h('h3', null, BR[k].name), h('span', null, BR[k].note)), h('div.trail-map', { style: `width:${W}px;height:${RH * 2}px` }, h('div', { html: `<svg width="${W}" height="${RH * 2}" aria-hidden="true">${paths}</svg>` }),
        list.map(t => { const p = pos.get(t.id)!, have = me.techs.includes(t.id), now = me.research?.id === t.id, can = open.has(t.id); return tip(h('button.tn', { type: 'button', 'data-key': t.id, class: have ? 'have' : now ? 'now' : can ? 'open' : 'far', style: `left:${p.x}px;top:${p.y}px`, 'aria-disabled': String(!can || now), 'aria-label': `${t.name}. ${have ? 'Known' : now ? 'In progress' : can ? `Available, ${months(t)} months` : 'Locked'}`, onclick: () => { if (can && !now) void issue(hud, { t: 'research', tech: t.id }).then(r => { if (r.ok) g.audio.sfx('open'); }); } }, h('b', null, t.name), h('span', null, have ? [ico('check'), 'Known'] : now ? [bar(me.research!.progress, t.cost, BR[k].c, 'Progress'), `${months(t)} mo`] : can ? `${months(t)} months` : [ico('lock'), h('span.ell', null, `Needs ${t.req.filter(q => !me.techs.includes(q)).map(q => TECH[q].name).join(', ')}`)])), () => tipCard(t.name, t.blurb, modList(t.mods), h('p.t-soft', null, have ? 'You already know this.' : `${t.cost} points at ${rate.toFixed(1)} a month.`), t.req.length ? h('p.t-soft', null, `Follows ${t.req.map(q => TECH[q].name).join(' and ')}.`) : null)); })));
    };
    return [h('div.rs-now', null, h('p', null, cur ? ['Studying ', h('b', null, cur.name), `. About ${months(cur)} month${months(cur) > 1 ? 's' : ''} to go.`] : h('b.bad', null, 'Nobody is researching anything. Pick a trail marker to start.')), tip(h('span.chip', null, ico('research'), `${rate.toFixed(1)} points a month`), 'More regions, bigger cities and Know-How buildings speed this up.')), h('div.trails', { 'data-scroll': 'tr' }, (['war', 'civic', 'trail'] as const).map(branch))];
  };
}

/* ───────── faction + powers ───────── */
type Target = 'none' | 'faction' | 'foeRegion' | 'busyRegion' | 'army';
const POWER_TARGET: Record<string, Target> = { missionaries: 'foeRegion', review: 'foeRegion', costco: 'busyRegion', coffee: 'army', strike: 'faction', hoa: 'faction', hotbox: 'faction', comp: 'faction' };
function faction(hud: CampaignHUD, _a: string | undefined, close: () => void): Make {
  const g = hud.g, chosen: Record<string, string> = {}, me = g.sim.state.player, F = FACTION[me];
  return refresh => {
    const s = g.sim.state, st = s.factions[me], rep = g.sim.income(me), m = F.mechanic, rs = regionsOf(g), list = (t: Target): [string, string][] => t === 'faction' ? FACTIONS.filter(f => f.id !== me && f.id !== 'wild' && s.factions[f.id]?.alive).map(f => [f.id, f.short]) : t === 'army' ? armiesOf(g).map(a => [a.id, a.name]) : t === 'busyRegion' ? rs.filter(r => r.queue).map(r => [r.id, REGION[r.id].name]) : t === 'foeRegion' ? Object.values(s.regions).filter(r => r.owner !== me).map(r => ({ r, d: Math.min(...rs.map(x => dist(rpos(x.id), rpos(r.id))), 999) })).sort((a, b) => a.d - b.d).slice(0, 14).map(({ r }) => [r.id, `${REGION[r.id].name} (${FACTION[r.owner].short})`]) : [];
    const sheet = (title: string, l: { label: string; v: number }[]) => h('div.ledger', null, h('h4', null, title), h('table', null, h('tbody', null, l.map(x => h('tr', null, h('td', null, x.label), h('td.num', { class: x.v < 0 ? 'bad' : 'good' }, sign(x.v)))), h('tr.total', null, h('td', null, 'Each month'), h('td.num', null, sign(l.reduce((a, x) => a + x.v, 0)))))));
    return h('div.fac', { style: factionVars(me) },
      h('header.fac-h', null, h('div.fac-c', null, leaderPortrait(me)), h('div', null, h('h3', null, F.name), h('p', null, F.leader.name, ', ', F.leader.title), h('p.t-soft', null, F.leader.quirk), h('div.fac-mods', null, modList(F.mods)))),
      m ? h('section.sel-mech', null, h('h4', null, `${m.meter}: ${Math.round(st.meter)}`), h('p', null, m.desc), h('div.gauge', null, h('span', null, m.lowName), h('span.g.big', { style: `--v:${st.meter}%` }, h('i.lo'), h('i.hi'), h('i.pin')), h('span', null, m.highName)), h('div.mech-3', null, h('div', null, h('b', null, 'Below 30'), modList(m.low)), h('div', null, h('b', null, 'Above 70'), modList(m.high)), h('div', null, h('b', null, 'What moves it'), h('ul', null, m.rules.map(r => h('li', null, r)))))) : null,
      h('h4', null, 'Powers'), h('div.powers', null, F.powers.map(p => { const ready = (st.powers[p.id] ?? 0) <= s.turn, rich = st.clout >= p.clout, T = POWER_TARGET[p.id] ?? 'none', opts = list(T); if (T !== 'none' && opts.length && !opts.some(x => x[0] === chosen[p.id])) chosen[p.id] = opts[0][0]; const lack = !ready ? `Ready in ${st.powers[p.id] - s.turn} mo` : !rich ? `Needs ${p.clout} clout` : T !== 'none' && !opts.length ? 'Nothing to use it on' : '';
        return h('article.power', null, h('h5', null, p.name), h('p', null, p.desc), h('p.t-soft', null, `${p.clout} clout, then ${p.cooldown} months to recharge.`), T !== 'none' && opts.length ? h('select.field', { 'aria-label': `Target for ${p.name}`, 'data-key': 's' + p.id, onchange: (e: Event) => { chosen[p.id] = (e.target as HTMLSelectElement).value; } }, opts.map(([v, n]) => h('option', { value: v, selected: v === chosen[p.id] }, n))) : null,
          btn(lack || `Use for ${p.clout} clout`, async () => { const v = chosen[p.id], r = await issue(hud, { t: 'power', id: p.id, ...(T === 'faction' ? { faction: v as FactionId } : T === 'army' ? { army: v } : T !== 'none' ? { region: v } : {}) }); if (r.ok) { g.audio.sfx('event'); if (r.text) toast(r.text); } refresh(); }, { cls: 'btn-primary btn-sm', icon: 'clout', disabled: !!lack, key: 'pw' + p.id })); })),
      h('div.ledgers', null, sheet('Scrip', rep.income), sheet('Food', rep.food)), rep.notes.length ? h('ul.notes', null, rep.notes.map(n => h('li', null, n))) : null,
      h('h4', null, `Your towns (${rs.length})`), h('div.towns', null, rs.map(r => h('button.town-b', { type: 'button', onclick: () => { close(); g.view.focus(rpos(r.id)); g.view.select({ kind: 'region', id: r.id }); } }, h('b', null, REGION[r.id].name), h('span', null, 'Order ', h('b.num', { class: r.order < 30 ? 'bad' : '' }, Math.round(r.order))), h('span', null, r.queue ? `Building, ${r.queue.turns} mo` : 'Crew idle')))));
  };
}

/* ───────── wagon party ───────── */
function party(hud: CampaignHUD, _a: string | undefined, close: () => void): Make {
  const g = hud.g;
  return () => {
    const s = g.sim.state, a = armiesOf(g).find(x => x.hasParty), alive = s.party.filter(p => p.alive).length;
    return [h('div.pt-top', null, h('p.lead', null, alive === 5 ? 'All five are alive. Nobody has said anything about how lucky that is.' : alive ? `${alive} of five still in the wagon. The aux cord has changed hands.` : 'The wagon is empty. It still smells like jerky.'), a ? btn(`Find ${a.name}`, () => { close(); g.view.focus(a.pos); g.view.select({ kind: 'army', id: a.id }); }, { icon: 'pin', cls: 'btn-sm btn-primary' }) : null),
      h('div.pt', null, s.party.map(p => h('article.pm', { class: p.alive ? '' : 'gone' }, h('div.pm-f', null, portrait({ seed: hash(p.name + p.role), faction: s.player, role: 'general', mood: !p.alive ? 'dead' : p.ailment ? 'angry' : 'calm' }, p.name)), h('h3', null, p.name), h('p.pm-r', null, ico(ROLE_ICON[p.role]), p.role), p.alive ? [bar(p.health, 100, p.health < 35 ? '#b3261e' : p.health < 65 ? '#c98a18' : '#5f8f3e', `Health ${Math.round(p.health)}`), h('p', { class: p.ailment ? 'bad' : 't-soft' }, p.ailment ? `Has ${p.ailment}` : p.health > 80 ? 'In good health' : 'Has been better')] : h('p.bad', null, 'Did not make it'), h('p.pm-x', null, ROLE_TEXT[p.role])))),
      h('h4', null, 'Left along the trail'), s.tombstones.length ? h('ul.tombs', null, s.tombstones.map(t => h('li', null, h('button', { type: 'button', onclick: () => { close(); g.view.focus(t); } }, h('b', null, t.name), h('span', null, `“${t.epitaph}”`), h('i', null, dateOf(t.turn)))))) : h('p.t-soft', null, 'No graves yet. Drink the clean water.')];
  };
}

/* ───────── objectives ───────── */
function objectives(hud: CampaignHUD, _a: string | undefined, close: () => void): Make {
  const g = hud.g;
  return () => {
    const s = g.sim.state, me = s.player, n = regionsOf(g).length, goal = trailGoal(me), a = armiesOf(g).find(x => x.hasParty), own = s.regions[goal].owner === me, there = !!a && (a.inside === goal || dist(a.pos, rpos(goal)) < 2.5), alive = s.party.filter(p => p.alive).length, step = (ok: boolean, t: Kid) => h('li', { class: ok ? 'ok' : '' }, h('span.box', null, ok ? ico('check') : null), h('span', null, t));
    const rank = FACTIONS.filter(f => f.id !== 'wild' && s.factions[f.id]?.alive).map(f => ({ f, n: regionsOf(g, f.id).length })).sort((x, y) => y.n - x.n), top = Math.max(1, rank[0]?.n ?? 1);
    return [h('div.obj', null,
      h('section', null, h('h3', null, 'End of the trail'), h('p', null, `Take ${REGION[goal].name}${goal === 'portland' ? ', where Oregon City used to have a gift shop,' : ''} and roll your wagon party into town.`), h('ul.steps', null, step(own, own ? `You hold ${REGION[goal].name}` : `Take ${REGION[goal].name} from ${FACTION[s.regions[goal].owner].short}`), step(there, there ? 'The wagon has arrived' : a ? `Bring the wagon party there (${Math.round(dist(a.pos, rpos(goal)) * 5.4)} miles to go)` : 'Bring the wagon party there'), step(n >= 8, `Hold at least 8 regions so the ending counts (${Math.min(n, 8)} of 8)`), step(alive > 0, `Keep at least one of them alive (${alive} of 5)`)), btn(`Show me ${REGION[goal].name}`, () => { close(); g.view.focus(rpos(goal)); g.view.select({ kind: 'region', id: goal }); }, { icon: 'pin', cls: 'btn-primary btn-sm' })),
      h('section', null, h('h3', null, 'Conquest'), h('p', null, `Hold ${CONQUEST} of 52 regions. At that point it is legally most of it.`), h('div.cq', null, h('b.num', null, n), h('div', null, bar(n, CONQUEST, 'var(--gold)', 'Conquest'), h('span', null, n >= CONQUEST ? 'Done.' : `${CONQUEST - n} to go`))))),
      h('h4', null, 'Who runs the West'), h('div.rank', null, rank.map(({ f, n }) => h('div.rk', { class: f.id === me ? 'me' : '' }, h('span.rk-c', null, crest(f.id)), h('span', null, f.short), bar(n, top, f.color, `${n} regions`), h('b.num', null, n))))];
  };
}

/* ───────── log ───────── */
const LOGS: [string, string, string[]][] = [['all', 'Everything', []], ['war', 'War', ['war', 'army', 'death']], ['city', 'Towns', ['city', 'economy']], ['peace', 'Diplomacy', ['peace']], ['event', 'Events', ['event', 'info']]];
function log(hud: CampaignHUD, _a: string | undefined, close: () => void): Make {
  const g = hud.g; let f = 'all';
  return refresh => { const k = LOGS.find(x => x[0] === f)![2], l = g.sim.state.log.filter(e => f === 'all' || k.includes(e.kind)).slice(-160).reverse(), turns = [...new Set(l.map(e => e.turn))];
    return [h('div.seg.log-f', { role: 'group', 'aria-label': 'Filter' }, LOGS.map(([id, n]) => h('button', { type: 'button', 'data-key': 'l' + id, 'aria-pressed': String(id === f), onclick: () => { f = id; refresh(); } }, n))), l.length ? turns.map(t => h('section.log-t', null, h('h4', null, dateOf(t)), h('ul', null, l.filter(e => e.turn === t).map(e => h('li', { class: e.kind }, ico(kindIcon(e.kind)), h('span', null, e.text), e.at ? h('button.btn.btn-sm.btn-ghost', { type: 'button', onclick: () => { close(); g.view.focus(e.at!); } }, 'Show') : null))))) : h('p.lead', null, 'Nothing of the sort has happened. Give it a month.')]; };
}

/* ───────── help ───────── */
function help(hud: CampaignHUD, _a: string | undefined, close: () => void): Make {
  const k = (keys: string[], t: string) => h('li', null, h('span.keys', null, keys.map(x => h('span.kbd', null, x))), h('span', null, t)), sec = (t: string, ...p: Kid[]) => h('section', null, h('h3', null, t), p);
  return () => h('div.guide-b', null,
    h('div', null, h('p.lead', null, 'Welcome to the West. Stay on the trail, keep your hands washed, and do not approach the geese.'), btn('Replay the ranger tips', () => { close(); hud.tutorial(); }, { icon: 'help', cls: 'btn-sm btn-primary' })),
    h('div.gb-cols', null, sec('On the map', h('ul.keysl', null, k(['Left click'], 'Select an army, agent or town'), k(['Right click'], 'March, attack or enter with the selected army'), k(['Drag'], 'Move the camera'), k(['Wheel'], 'Zoom'), k(['Q', 'E'], 'Rotate'), k(['Tab'], 'Next army'), k(['C'], 'Center on what is selected'), k(['N'], 'Next loose end'), k(['Enter'], 'End the month'), k(['1 to 6'], 'Open the panels along the top'), k(['H'], 'This guide'), k(['Esc'], 'Close, deselect, or open the rest area'))),
      sec('On a phone', h('ul.keysl', null, k(['Tap'], 'Select'), k(['Tap ground'], 'March, with an army selected'), k(['Hold'], 'See details for any button or card'), k(['Pinch'], 'Zoom and rotate'))),
      sec('Staying alive', h('p', null, 'Armies eat from their supplies away from friendly country. Under 20, soldiers start to leave, one way or another. Camp at home to heal, forage when far away.')), sec('Rivers and weather', h('p', null, 'Cross big rivers on a road when you can. Winter makes high ground brutal, summer does the same to desert, and wildfire season is its own whole thing.')),
      sec('Towns', h('p', null, 'Order drifts toward a total set by taxes, buildings and garrisons. Hover over it to see the math. Below 20, towns rebel. One building crew per town, one lot more for each settlement level.')), sec('Recruiting', h('p', null, 'Buildings unlock units. Recruits report to the garrison, and join an army once it is parked in town. Fourteen units is a full army.')),
      sec('August', h('p', null, 'Every August the Playa Horde rolls out of Black Rock City. They go home in October. Plan around it, or bring earplugs.')), sec('Battle', h('p', null, 'Flank, hold high ground, and match spears to cavalry. Select a unit and press F to step into its officer’s boots.'))));
}

/* ───────── rest area: save, load, settings, quit ───────── */
function menu(hud: CampaignHUD, _a: string | undefined, close: () => void): Make {
  const g = hud.g; let tab = 'save';
  return refresh => {
    const saves = g.saves(), when = (at: number) => new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }), slot = (id: string) => { const s = saves.find(x => x.slot === id), name = id === 'auto' ? 'Autosave' : `Slot ${id}`; return h('li.sv', null, h('div', null, h('b', null, name), h('span', null, s ? `${s.label}, ${when(s.at)}` : 'Empty')), h('div.sv-a', null, id !== 'auto' ? btn(s ? 'Overwrite' : 'Save here', async () => { if (s && !await confirmBox(hud.root, 'Overwrite this save?', `${name}: ${s.label}. It will be replaced with where you are now.`, 'Overwrite', g.audio)) return; if (g.save(id)) { g.audio.sfx('coin'); toast(`Saved to ${name.toLowerCase()}.`); } else { g.audio.sfx('error'); toast('Could not save. This browser is out of storage or blocking it.', 'war'); } refresh(); }, { cls: 'btn-sm', icon: 'save', key: 'sv' + id }) : null, s ? btn('Load', async () => { if (await confirmBox(hud.root, 'Load this save?', 'Anything since your last save will be lost to history.', 'Load', g.audio, false)) { close(); void g.load(id); } }, { cls: 'btn-sm btn-primary', key: 'ld' + id }) : null)); };
    return h('div.menu', null, h('div.seg', { role: 'group', 'aria-label': 'Rest area sections' }, [['save', 'Save and load'], ['settings', 'Settings']].map(([k, n]) => h('button', { type: 'button', 'data-key': 'm' + k, 'aria-pressed': String(tab === k), onclick: () => { tab = k; refresh(); } }, n))),
      tab === 'save' ? [h('ul.svs', null, ['auto', '1', '2', '3'].map(slot)), h('div.sv-dev', null, h('p.t-soft', null, g.cloudNote()), btn('Switch device', () => { close(); g.openDevices(); }, { icon: 'swap', cls: 'btn-sm', key: 'dev' }))] : settingsBody(),
      h('footer.menu-f', null, btn('Leaderboards', () => { close(); g.openLeaderboards(); }, { icon: 'trophy' }), btn('Park Ranger Guide', () => { hud.panel('help'); }, { icon: 'help' }), h('span.spacer'), btn('Quit to title', async () => { if (await confirmBox(hud.root, 'Leave the trail?', 'Your progress is saved first. The oxen will wait.', 'Quit to title', g.audio, false)) { close(); g.quitToTitle(); } }, { icon: 'withdraw' })));
  };
}
void MONTHS;
