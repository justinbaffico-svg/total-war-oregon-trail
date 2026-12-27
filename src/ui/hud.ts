import { bus } from '@/core/bus';
import { isTouch } from '@/core/settings';
import { MAP_H, MAP_W } from '@/core/geo';
import type { FactionId, GameApi, Selection, SimEvent, Vec2 } from '@/core/types';
import { levelName } from '@/data/buildings';
import { FACTION } from '@/data/factions';
import { REGION } from '@/data/regions';
import { TECH } from '@/data/techs';
import { UNIT } from '@/data/units';
import { bar, crest, fmt, h, hideTip, ico, kindIcon, modList, overlayOpen, picto, rows, sign, tip, tipCard, toast, type Kid } from './common';
import { ContextPanel } from './context';
import { armiesOf, canResearch, CONQUEST, dateOf, dist, regionsOf, rerender, rpos, season, total, trailGoal } from './hudutil';
import { openPanel, PANELS, type PanelId } from './panels';
import { startTutorial } from './tutorial';

interface Notice { id: number; icon: string; text: string; tone: 'info' | 'bad' | 'good'; at?: Vec2; sel?: Selection; panel?: PanelId }
interface Todo { key: string; icon: string; text: string; go(): void }

/** The campaign HUD. Everything is anchored to the edges; the middle belongs to the map. */
export class CampaignHUD {
  el = h('div.hud.own'); private top = h('header.beam'); private left = h('ol.notices', { 'aria-label': 'News', 'aria-live': 'polite' }); private turn = h('div.turn'); private map = h('canvas', { width: 480, height: 384, role: 'img', 'aria-label': 'Map of the West. Click to move the camera.' }) as HTMLCanvasElement; private mapBox: HTMLElement;
  ctx: ContextPanel; private notices: Notice[] = []; private nid = 0; private offs: (() => void)[] = []; private current: { id: PanelId; refresh(): void; close(): void } | null = null; private iv = 0; private visible = true; private ending = false; private mover: FactionId | null = null; private visited = new Set<string>(); private visitedTurn = -1; private stopTutorial: (() => void) | null = null;
  constructor(public root: HTMLElement, public g: GameApi) {
    this.ctx = new ContextPanel(this); this.el.style.setProperty('--me', FACTION[g.sim.state.player].color);
    const jump = (e: PointerEvent) => { if (!(e.buttons & 1)) return; const r = this.map.getBoundingClientRect(); g.view.focus({ x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * MAP_W, z: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) * MAP_H }); };
    this.map.addEventListener('pointerdown', e => { this.map.setPointerCapture(e.pointerId); jump(e); }); this.map.addEventListener('pointermove', jump);
    this.mapBox = h('aside.mini.sign.sign-sm', null, this.map, h('button.mini-x', { type: 'button', 'aria-label': 'Show or hide the map', onclick: () => { this.mapBox.classList.toggle('shut'); g.audio.sfx('click'); } }, ico('map')));
    if (innerWidth < 900) this.mapBox.classList.add('shut');
    this.el.append(this.top, this.left, this.mapBox, this.ctx.el, this.turn); root.append(this.el);
    this.offs.push(bus.on('select', () => this.refresh()), bus.on('stateChanged', () => this.refresh()), bus.on('toast', t => toast(t.text, t.kind)), bus.on('openPanel', p => this.panel(p as PanelId)));
    const key = (e: KeyboardEvent) => this.key(e); addEventListener('keydown', key); this.offs.push(() => removeEventListener('keydown', key)); const rs = () => this.refresh(); addEventListener('resize', rs); this.offs.push(() => removeEventListener('resize', rs));
    this.iv = window.setInterval(() => this.drawMap(), 220); this.refresh();
    try { if (g.sim.state.turn === 1 && !localStorage.getItem('twot.tutorial')) setTimeout(() => { if (this.el.isConnected) this.tutorial(); }, 900); } catch { /* storage unavailable */ }
  }
  private get s() { return this.g.sim.state; }
  private drawMap() { if (!this.visible || this.mapBox.classList.contains('shut') || document.hidden) return; try { this.g.view.miniMap(this.map); } catch { /* view still loading */ } }
  tutorial() { this.stopTutorial?.(); this.stopTutorial = startTutorial(this); }

  refresh() {
    if (!this.visible) return; hideTip(); const s = this.s; if (this.visitedTurn !== s.turn) { this.visitedTurn = s.turn; this.visited.clear(); }
    rerender(this.top, this.beam()); this.ctx.render(this.g.view.selection); this.drawTurn(); this.drawNotices(); this.drawMap(); this.current?.refresh(); this.el.classList.toggle('has-ctx', !this.ctx.el.hidden && this.ctx.open);
  }

  /* ───────── top beam ───────── */
  private beam(): Kid {
    const g = this.g, s = this.s, f = s.player, F = FACTION[f], me = s.factions[f], rep = g.sim.income(f), inc = total(rep.income), food = total(rep.food), n = regionsOf(g).length, m = F.mechanic, se = season(s.month), clout = 3 + (g.sim.mods(f).cloutFlat ?? 0), goal = trailGoal(f), cap = 600 + n * 150;
    const res = (icon: string, label: string, v: string, d: number, t: () => Node) => tip(h('button.res', { type: 'button', 'data-key': label, 'aria-label': `${label} ${v}, ${sign(d)} per month`, onclick: () => this.panel('faction') }, ico(icon), h('span', null, h('b.num', null, v), h('i.num', { class: d < 0 ? 'bad' : 'good' }, sign(d)))), t);
    const breakdown = (l: { label: string; v: number }[], sum: number) => rows([...l.map(x => ({ label: x.label, v: sign(x.v), good: x.v >= 0 })), { label: 'Each month', v: sign(sum), good: sum >= 0 }]);
    const timed = me.timedMods.filter(t => t.until > s.turn);
    const pictos = PANELS.map((p, i) => picto(p.icon, p.name, () => this.panel(p.id), { key: 'p' + p.id, cls: 'p-' + p.id, badge: p.id === 'research' && !me.research && canResearch(g).length ? '!' : p.id === 'party' && s.party.some(x => x.alive && x.ailment) ? '!' : undefined, tip: () => tipCard(p.name, p.hint, isTouch || i > 5 ? p.id === 'help' ? h('span.t-soft', null, 'Key: H') : null : h('span.t-soft', null, `Key: ${i + 1}`)) }));
    return h('div.beam-in', null,
      tip(h('button.who', { type: 'button', 'data-key': 'who', 'aria-label': F.name, onclick: () => this.panel('faction') }, crest(f), h('span', null, F.short)), () => tipCard(F.name, F.tagline, timed.length ? h('div', null, timed.map(t => h('div', null, h('b', null, t.label), ` for ${t.until - s.turn} more month${t.until - s.turn > 1 ? 's' : ''}`, modList(t.mods)))) : null)),
      res('scrip', 'Scrip', fmt(me.scrip), inc, () => h('div', null, h('div.tip-h', null, 'Scrip'), breakdown(rep.income, inc))),
      res('food', 'Food', fmt(me.food), food, () => h('div', null, h('div.tip-h', null, 'Food'), h('p', null, `Storage for ${fmt(cap)}. If it runs out, you buy groceries at resort prices.`), breakdown(rep.food, food))),
      res('clout', 'Clout', fmt(me.clout), clout, () => tipCard('Clout', 'Pays for powers, agents and their hobbies. Vibes buildings, landmarks and personal branding earn more.', rows([{ label: 'Each month', v: sign(clout), good: true }]))),
      m ? tip(h('button.mech', { type: 'button', 'data-key': 'mech', 'aria-label': `${m.meter} ${Math.round(me.meter)} of 100`, onclick: () => this.panel('faction') }, h('span', null, m.meter, h('b.num', null, Math.round(me.meter))), h('span.g', { style: `--v:${me.meter}%` }, h('i.lo'), h('i.hi'), h('i.pin'))), () => tipCard(m.meter, m.desc, h('p', null, me.meter < 30 ? h('b.bad', null, m.lowName) : me.meter > 70 ? h('b.good', null, m.highName) : 'Steady. Effects start below 30 and above 70.'), me.meter < 30 ? modList(m.low) : me.meter > 70 ? modList(m.high) : null, h('ul.rules', null, m.rules.map(r => h('li', null, r))))) : null,
      tip(h('div.date', null, ico(se.icon), h('span', null, h('b', null, dateOf(s.turn)), h('i', null, se.name))), () => tipCard(`${se.name}, month ${s.turn}`, se.text)),
      tip(h('button.goal', { type: 'button', 'data-key': 'goal', 'aria-label': `${n} of ${CONQUEST} regions`, onclick: () => this.panel('objectives') }, h('span', null, h('b.num', null, n), ` of ${CONQUEST} regions`), bar(n, CONQUEST, 'var(--gold)', 'Conquest progress')), () => tipCard('Two ways to win', null, h('p', null, h('b', null, 'Conquest: '), `hold ${CONQUEST} regions.`), h('p', null, h('b', null, 'Trail: '), `take ${REGION[goal].name} and get your wagon party there alive.`))),
      h('button.more', { type: 'button', 'aria-label': 'All panels', 'data-key': 'more', 'aria-expanded': String(this.top.classList.contains('open')), onclick: () => { this.top.classList.toggle('open'); this.g.audio.sfx('click'); } }, ico('chevron')),
      h('nav.pictos', { 'aria-label': 'Panels' }, pictos));
  }

  /* ───────── end turn + loose ends ───────── */
  todos(): Todo[] {
    const g = this.g, s = this.s, me = s.factions[s.player], out: Todo[] = [], sel = (x: Selection, at?: Vec2) => () => { if (at) g.view.focus(at); g.view.select(x); };
    if (!me.research && canResearch(g).length) out.push({ key: 'res', icon: 'research', text: 'Pick a research topic', go: () => this.panel('research') });
    for (const a of armiesOf(g)) { const c = a.general ? s.chars[a.general] : null; if (a.supplies < 25 && !a.inside) out.push({ key: 'sup' + a.id, icon: 'food', text: `${a.name} is nearly out of food`, go: sel({ kind: 'army', id: a.id }, a.pos) }); else if (a.mp >= a.mpMax * .6 && !a.sieging && a.stance !== 'camp' && a.stance !== 'ambush') out.push({ key: 'mv' + a.id, icon: 'walk', text: `${a.name} can still move`, go: sel({ kind: 'army', id: a.id }, a.pos) }); else if (c?.skillPoints) out.push({ key: 'sk' + a.id, icon: 'star', text: `${c.name} has a skill to learn`, go: sel({ kind: 'army', id: a.id }, a.pos) }); }
    for (const r of regionsOf(g)) { const open = (tab: 'build' | 'overview') => () => { this.ctx.tab = tab; sel({ kind: 'region', id: r.id }, rpos(r.id))(); this.refresh(); }; if (r.order < 25) out.push({ key: 'or' + r.id, icon: 'order', text: `${REGION[r.id].name} is close to rebelling`, go: open('overview') }); else if (!r.queue && g.sim.buildable(r.id).some(b => b.ok)) out.push({ key: 'b' + r.id, icon: 'hammer', text: `${REGION[r.id].name} could be building something`, go: open('build') }); }
    for (const c of Object.values(s.chars)) if (c.role === 'agent' && c.faction === s.player && c.alive && c.pos && (c.mp ?? 0) > 15 && s.flags['did:' + c.id] !== s.turn) out.push({ key: 'ag' + c.id, icon: 'eye', text: `${c.name} is loitering`, go: sel({ kind: 'agent', id: c.id }, c.pos) });
    return out.filter(t => !this.visited.has(t.key));
  }
  next() { const t = this.todos()[0]; if (!t) return; this.visited.add(t.key); this.g.audio.sfx('click'); t.go(); this.drawTurn(); }
  private drawTurn() {
    const s = this.s, busy = this.ending, list = busy ? [] : this.todos(), t = list[0];
    rerender(this.turn, busy ? h('div.nextup.busy', null, h('span', null, this.mover ? `${FACTION[this.mover].short} ${/s$/.test(FACTION[this.mover].short) && this.mover !== 'house' ? 'are' : 'is'} moving` : 'The West is thinking')) : t ? tip(h('button.nextup', { type: 'button', 'data-key': 'next', onclick: () => this.next() }, ico(t.icon), h('span', null, t.text), h('b.num', null, list.length)), 'Takes you to the next thing that needs a decision.' + (isTouch ? '' : ' Key: N')) : h('div.nextup.clear', null, h('span', null, 'All squared away')),
      tip(h('button.shield.end', { type: 'button', 'data-key': 'end', class: busy ? 'is-warn' : '', 'aria-label': busy ? 'Rivals are moving' : `End turn ${s.turn}`, 'aria-disabled': String(busy), onclick: () => void this.endTurn() }, h('span.shield-crown', null, busy ? 'Road work' : 'End turn'), h('span.shield-num.num', null, s.turn)), busy ? 'Expect delays.' : `Finish ${dateOf(s.turn)}.${isTouch ? '' : ' Key: Enter'}`));
  }
  async endTurn() {
    if (this.ending || this.g.busy) return; this.ending = true; this.mover = null; this.notices = []; this.current?.close(); this.drawTurn(); this.drawNotices();
    try { await this.g.endTurn(); } finally { this.ending = false; this.mover = null; if (this.el.isConnected) this.refresh(); }
  }

  /* ───────── news ───────── */
  notify(ev: SimEvent[]) {
    const me = this.s.player, seenText = new Set(this.notices.map(n => n.text)), add = (icon: string, text: string, tone: Notice['tone'] = 'info', x: Partial<Notice> = {}) => { if (seenText.has(text)) return; seenText.add(text); this.notices.unshift({ id: ++this.nid, icon, text, tone, ...x }); }, talks = ev.filter(e => e.t === 'toast').length;
    for (const e of ev) switch (e.t) {
      case 'toast': add(kindIcon(e.kind), e.text, e.kind === 'war' || e.kind === 'death' ? 'bad' : e.kind === 'peace' ? 'good' : 'info', { at: e.at }); break;
      case 'built': add('hammer', `${REGION[e.region].name}: ${levelName(e.chain, e.level, me)} is finished`, 'good', { at: rpos(e.region), sel: { kind: 'region', id: e.region } }); this.g.audio.sfx('build'); break;
      case 'recruited': add('people', `${UNIT[e.unit]?.name ?? 'Recruits'} reported to ${REGION[e.region].name}`, 'info', { at: rpos(e.region), sel: { kind: 'region', id: e.region } }); break;
      case 'tech': add('research', `Discovered ${TECH[e.id]?.name ?? 'something'}`, 'good', { panel: 'research' }); this.g.audio.sfx('levelup'); break;
      case 'levelUp': { const c = this.s.chars[e.char]; if (c?.faction === me) add('star', `${c.name} reached level ${c.level}`, 'good', { sel: c.role === 'agent' ? { kind: 'agent', id: c.id } : (a => a ? { kind: 'army', id: a.id } as Selection : null)(armiesOf(this.g).find(a => a.general === c.id)) }); break; }
      case 'regionTaken': if (e.to === me) { add('flag', `${REGION[e.region].name} is yours`, 'good', { at: rpos(e.region), sel: { kind: 'region', id: e.region } }); this.g.audio.sfx('horn'); } else if (e.from === me) add('war', `${FACTION[e.to].short} took ${REGION[e.region].name}`, 'bad', { at: rpos(e.region) }); break;
      case 'treaty': if (e.a === me || e.b === me) { const o = e.a === me ? e.b : e.a; add(e.treaty === 'war' ? 'war' : 'treaty', e.treaty === 'war' ? `War with ${FACTION[o].short}` : `New agreement with ${FACTION[o].short}`, e.treaty === 'war' ? 'bad' : 'good', { panel: 'diplomacy' }); this.g.audio.sfx(e.treaty === 'war' ? 'war' : 'treaty'); } break;
      case 'battle': if (!talks && (e.attacker === me || e.defender === me)) add('war', e.text, (e.winner === 0) === (e.attacker === me) ? 'good' : 'bad', { at: e.at }); break;
      case 'factionDead': add('skull', `${FACTION[e.faction].name} is no more`, 'info'); break;
      case 'factionTurn': this.mover = e.faction === me || e.faction === 'wild' ? null : e.faction; if (this.ending) this.drawTurn(); break;
    }
    this.notices.length = Math.min(this.notices.length, 24); this.drawNotices();
  }
  private drawNotices() {
    const max = innerWidth < 900 ? 2 : innerHeight < 760 ? 4 : 6, extra = this.notices.length - max;
    rerender(this.left, this.notices.slice(0, max).map(n => h('li.notice', { class: n.tone, 'data-n': n.id }, h('button.n-go', { type: 'button', 'data-key': 'n' + n.id, onclick: () => { if (n.at) this.g.view.focus(n.at); if (n.sel) this.g.view.select(n.sel); if (n.panel) this.panel(n.panel); this.drop(n.id); } }, ico(n.icon), h('span', null, n.text)), h('button.n-x', { type: 'button', 'aria-label': 'Dismiss', onclick: () => this.drop(n.id) }, ico('close')))),
      extra > 0 ? h('li.notice.more-n', null, h('button.n-go', { type: 'button', onclick: () => this.panel('log') }, ico('scroll'), h('span', null, `${extra} more in the log`))) : null, this.notices.length > 1 ? h('li.n-clear', null, h('button', { type: 'button', onclick: () => { this.notices = []; this.drawNotices(); } }, 'Clear all')) : null);
  }
  private drop(id: number) { this.notices = this.notices.filter(n => n.id !== id); this.drawNotices(); }

  /* ───────── panels, keys, lifecycle ───────── */
  panel(id: PanelId, arg?: string) { if (this.g.busy) return; const same = this.current?.id === id; this.current?.close(); if (same && !arg) return; this.top.classList.remove('open'); this.g.view.setInputEnabled(false); const p = openPanel(this, id, arg, () => { if (this.current === p) { this.current = null; this.g.view.setInputEnabled(true); } }); this.current = p; }
  private cycle(back: boolean) { const l = armiesOf(this.g); if (!l.length) return; const s = this.g.view.selection, i = s?.kind === 'army' ? l.findIndex(a => a.id === s.id) : back ? 0 : -1, a = l[(i + (back ? -1 : 1) + l.length) % l.length]; this.g.view.focus(a.pos); this.g.view.select({ kind: 'army', id: a.id }); this.g.audio.sfx('click'); }
  private key(e: KeyboardEvent) {
    if (!this.visible || overlayOpen() || e.metaKey || e.ctrlKey || e.altKey) return; const t = e.target as HTMLElement | null; if (t?.closest?.('input,textarea,select')) return; const inUI = !!t?.closest?.('button') && t.matches(':focus-visible');
    if (e.key === 'Enter' && !inUI) { e.preventDefault(); void this.endTurn(); } else if (e.key === 'Tab' && !inUI) { e.preventDefault(); this.cycle(e.shiftKey); } else if (/^[1-6]$/.test(e.key)) this.panel(PANELS[+e.key - 1].id); else if (e.key === 'h' || e.key === 'H' || e.key === '?') this.panel('help'); else if (e.key === 'n' || e.key === 'N') this.next();
    else if (e.key === 'c' || e.key === 'C') { const x = this.g.view.selection, a = x?.kind === 'army' ? this.s.armies[x.id]?.pos : x?.kind === 'region' ? rpos(x.id) : x?.kind === 'agent' ? this.s.chars[x.id]?.pos : null; if (a) this.g.view.focus(a); }
    else if (e.key === 'Escape') { if (this.g.view.selection) this.g.view.select(null), this.refresh(); else this.panel('menu'); }
  }
  setVisible(v: boolean) { this.visible = v; this.el.hidden = !v; if (v) this.refresh(); else { this.current?.close(); this.stopTutorial?.(); } }
  destroy() { clearInterval(this.iv); this.current?.close(); this.stopTutorial?.(); this.offs.forEach(f => f()); this.el.remove(); hideTip(); void dist; }
}
