import type { AudioApi, BoardId, NetApi, ScoreRow } from '@/core/types';
import { FACTION } from '@/data/factions';
import type { Net } from '@/net/client';
import { board, fmt, h, ico, picto } from '@/ui/common';
import { dailyChallenge } from './rules';
import { crestBox } from './parts';

const TABS: { id: BoardId; name: string; unit: string; blurb: string; empty: string }[] = [
  { id: 'daily', name: 'Daily challenge', unit: '', blurb: '', empty: 'Nobody has died here yet. Be the first.' },
  { id: 'campaign', name: 'Campaign', unit: '', blurb: 'Finished campaigns. Faster and harder counts for more.', empty: 'Nobody has finished a campaign. The trail is long and the oxen are union.' },
  { id: 'elo', name: 'Rating', unit: '', blurb: 'Quick match only. Everyone starts at 1,000.', empty: 'No rated battles yet. Everybody here is tied for best.' },
  { id: 'hunt', name: 'Hunting', unit: ' lbs', blurb: 'Pounds shot in one trip. Pounds carried home are between you and your back.', empty: 'The buffalo remain undefeated.' },
];
const today = () => new Date().toISOString().slice(0, 10);
const shift = (d: string, n: number) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const pretty = (d: string) => d === today() ? 'Today' : d === shift(today(), -1) ? 'Yesterday' : new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });

/** Resolves when the player closes the board. */
export function showLeaderboards(root: HTMLElement, net: NetApi, audio: AudioApi, start: BoardId = 'daily'): Promise<void> {
  return new Promise(res => {
    let tab = start, day = today(), ask = 0; const list = h('div.lb-list', { role: 'tabpanel' }), intro = h('div.lb-intro');
    const tabs = h('div.tabs.lb-tabs', { role: 'tablist' }, TABS.map(t => h('button.tab', { type: 'button', role: 'tab', 'data-t': t.id, onclick: () => { if (tab === t.id) return; tab = t.id; audio.sfx('click'); void load(); } }, t.id === 'daily' ? ['Daily', h('span.long', null, ' challenge')] : t.name)));
    const row = (r: ScoreRow, gap: boolean) => h('li.lb-row', { class: `${r.me ? 'me' : ''}${gap ? ' gap' : ''}` }, h('span.lb-rank', { class: r.rank < 4 ? 'top r' + r.rank : '' }, r.rank), r.faction && FACTION[r.faction] ? crestBox(r.faction) : h('span.cbox.none', null, ico('wagon')), h('span.lb-who', null, h('b', null, r.name, r.me ? h('em', null, 'You') : null), h('small', null, r.detail)), h('b.lb-score.num', null, fmt(r.score), h('small', null, TABS.find(t => t.id === tab)!.unit)));
    const say = (icon: string, a: string, b?: string, act?: HTMLElement) => list.replaceChildren(h('div.lb-say', null, ico(icon), h('p.t-head', null, a), b ? h('p.t-soft', null, b) : null, act));
    async function load() {
      const mine = ++ask, T = TABS.find(t => t.id === tab)!; for (const b of tabs.children) b.setAttribute('aria-selected', String((b as HTMLElement).dataset.t === tab));
      if (tab === 'daily') { const d = dailyChallenge(day); intro.replaceChildren(picto('arrow', 'Previous day', () => { day = shift(day, -1); audio.sfx('click'); void load(); }, { cls: 'flip' }), h('div', null, h('b.t-head', null, d.title), h('p.t-soft', null, `${pretty(day)}. ${d.rules}`)), picto('arrow', 'Next day', () => { day = shift(day, 1); audio.sfx('click'); void load(); }, { disabled: day >= today() })); }
      else intro.replaceChildren(h('p.t-soft', null, T.blurb)); intro.classList.toggle('days', tab === 'daily');
      list.replaceChildren(h('div.lb-say', { role: 'status' }, h('span.lb-wagon', null, ico('wagon')), h('p.t-head', null, 'Reading the bulletin board')));
      const n = net as Partial<Net>, rows = n.board ? await n.board(tab, tab === 'daily' ? day : undefined) : await net.top(tab, tab === 'daily' ? day : undefined); if (mine !== ask) return;
      if (!rows) return say('globe', 'No signal out here.', 'The leaderboard needs an internet connection. Your battles do not.', h('button.btn', { type: 'button', onclick: () => void load() }, 'Try again'));
      if (!rows.length) return say('skull', tab === 'daily' && day !== today() ? 'Nobody showed up that day. Statistically impressive.' : T.empty); let last = 0; list.replaceChildren(h('ol.lb', null, rows.map(r => { const g = last > 0 && r.rank > last + 1; last = r.rank; return row(r, g); }))); list.scrollTop = 0;
    }
    board(root, { title: 'Leaderboards', icon: 'trophy', cls: 'lbs', modal: true, audio, head: null, body: [tabs, h('div.lb-page', null, intro, list)], onClose: () => res() }); void load();
  });
}
