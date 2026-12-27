/** Battle HUD (owner I). Trailhead-sign command board, plus a stripped-down overlay for hero mode. */
import type { AbilityId, AudioApi, BattleEvent, BattleSimApi, BattleViewApi, BUnit, Formation } from '@/core/types';
import { hash } from '@/core/rng';
import { isTouch } from '@/core/settings';
import { FACTION } from '@/data/factions';
import { ABILITY_INFO } from '@/battle/sim/abilities';
import { portraitSVG } from '@/portraits';
import { bar, board, confirmBox, crest, fmt, h, ico, inkOn, overlayOpen, reduced, tip, tipCard, unitArt, unitTip } from '../common';
import { showSettings } from '../settings';
import { CAT, WEATHER } from '../lore';
import { Announcer, Barks, Callouts } from './floats';
import { Minimap } from './minimap';
import { BattleSound } from './sound';
import './battle.css';

const FORMS: [Formation, string, string][] = [['line', 'Line', 'The standard. Wide front, everyone gets a turn.'], ['loose', 'Loose', 'Spread out. Missiles hit more grass.'], ['column', 'Column', 'Deep and narrow, for streets, bridges and gates.'], ['wedge', 'Wedge', 'A pointy charge. Exciting for the person at the front.'], ['square', 'Square', 'Faces every way at once. Hard to flank, slow to leave.'], ['mob', 'Mob', 'No plan. Surprisingly effective in parking lots.']];
type Tog = 'running' | 'guard' | 'fireAtWill' | 'skirmish';
const TOGS: [Tog, string, string, string][] = [['running', 'run', 'Run', 'Twice the speed, tired sooner.'], ['guard', 'guard', 'Hold ground', 'Do not chase anyone, however rude they are.'], ['fireAtWill', 'fire', 'Fire at will', 'Shoot whatever comes into range without asking.'], ['skirmish', 'skirmish', 'Skirmish', 'Back away from melee and keep shooting.']];
const WIN = ['Parking validated for everyone.', 'Someone go find out who has the car keys.', 'The potluck is back on.', 'Please take your folding chairs with you.'], LOSE = ['You have died of dysentery, militarily.', 'The wagon has tipped over. You lost 14 sets of clothing.', 'Your army remembered a prior engagement.', 'Here lies your left flank.'];
const TIPS_KEY = 'twot.tips.battle';
const HEROKEYS: [string, string][] = [['WASD', 'move'], ['Left click', 'swing'], ['Hold or R', 'heavy'], ['Right click', 'block'], ['Shift', 'run'], ['Space', 'dodge'], ['Q', 'special'], ['F', 'step back']], HEROSHOOT: [string, string][] = [['WASD', 'move'], ['Left click', 'shoot'], ['Right click', 'aim'], ['Shift', 'run'], ['Space', 'dodge'], ['Q', 'special'], ['F', 'step back']];
const KEYS: [string, string][] = [['Left click', 'Select a unit'], ['Left drag', 'Select everyone in the box'], ['Double-click', 'Select every unit of that type'], ['Shift + click', 'Add to the selection'], ['Right click', 'Move or attack. Twice to run'], ['Right drag', 'Draw the battle line'], ['Shift + right click', 'Queue another move'], ['Ctrl + 1 to 9', 'Save a group. Press the number to recall it'], ['Space', 'Pause. You can still give orders'], ['F', 'Take command in person'], ['Z X C', 'Use the unit’s abilities'], ['R', 'Walk or run'], ['H', 'Halt'], ['W A S D', 'Move the camera'], ['Q E', 'Turn the camera'], ['Wheel', 'Zoom from hawk to boot level'], ['Tab', 'Next unit']];

/** write only when the value changed; keeps a 10 Hz refresh from touching layout */
const memo = new WeakMap<object, Record<string, unknown>>();
function put(el: HTMLElement, k: string, v: string | number | boolean, f: () => void) { let m = memo.get(el); if (!m) memo.set(el, m = {}); if (m[k] === v) return; m[k] = v; f(); }
const txt = (el: HTMLElement, v: string | number) => put(el, 't', v, () => { el.textContent = String(v); });
const cls = (el: HTMLElement, c: string, on: boolean) => put(el, 'c' + c, on, () => { el.classList.toggle(c, on); });
const vr = (el: HTMLElement, k: string, v: string | number) => put(el, k, v, () => { el.style.setProperty(k, String(v)); });
const mmss = (s: number) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const moraleOf = (m: number): [string, string] => m >= 70 ? ['Eager', '#8fc45a'] : m >= 48 ? ['Steady', '#c9c25a'] : m >= 28 ? ['Shaken', '#f0a13a'] : ['Wavering', '#ea5a3a'];
const steady = (u: BUnit) => u.alive > 0 && u.state !== 'routing' && u.state !== 'shattered' && u.state !== 'dead';

interface Card { u: BUnit; el: HTMLElement; n: HTMLElement; hp: HTMLElement; am: HTMLElement | null; st: HTMLElement; grp: HTMLElement; ammo0: number }
export class BattleHUD {
  el: HTMLElement; private map: Minimap; private snd: BattleSound; private barks: Barks; private ann = new Announcer(); private call = new Callouts(); private me: 0 | 1; private spec: boolean; private online: boolean;
  private cards: Card[] = []; private $: Record<string, HTMLElement> = {}; private off: (() => void)[] = []; private t10 = 0; private tMap = 0; private bal = .5; private men0: [number, number] = [0, 0]; private groups = new Map<number, number[]>(); private selKey = ''; private arm: { units: number[]; id: AbilityId } | null = null; private over = false; private dead = false;
  private hintT = 0; private hMode = false; private hUnit = -1; private hMood = ''; private hKills = 0; private vig = 0; private abil: { b: HTMLElement; id: AbilityId; sw: HTMLElement; n: HTMLElement }[] = []; private tips: { i: number; el: HTMLElement } | null = null; private timers = new Set<number>(); private dockTop = innerHeight; private compact = false;
  constructor(private root: HTMLElement, private sim: BattleSimApi, private view: BattleViewApi, private audio: AudioApi, private o: { onQuit(): void; online?: boolean }) {
    this.me = sim.localSide ?? 0; this.spec = sim.localSide === null; this.online = !!o.online; this.bal = this.share(); for (const u of sim.units) this.men0[u.side] += u.count;
    this.map = new Minimap(sim, view); this.snd = new BattleSound(audio, sim, view); this.barks = new Barks(sim, view);
    this.el = h('div.bh', { class: `${this.online ? 'online ' : ''}${this.spec ? 'spec ' : ''}` }, this.barks.el, this.$.vig = h('div.bh-vig'), this.top(), h('div.bh-tl', null, h('div.bh-mapw', null, this.map.el)), this.tr(), this.ann.el, this.call.el, this.$.banner = h('div.bh-banner'), this.dock(), this.hero(), this.$.arm = h('div.bh-arm.warn'));
    root.append(this.el); this.layout(); this.phaseUI(); this.listen(); this.tick(); this.map.draw(); if (!this.spec) this.startTips();
  }
  /* ───────── build ───────── */
  private share() { return this.me === 0 ? this.sim.balance : 1 - this.sim.balance; }
  private top() {
    const S = this.sim.setup, foe = (1 - this.me) as 0 | 1, F = (s: 0 | 1) => FACTION[S.sides[s].faction], w = WEATHER[S.weather], side = (s: 0 | 1, k: string) => h('div.bh-side', { class: k }, h('span.bh-crest', null, crest(S.sides[s].faction)), h('div', null, h('b.bh-fn', null, F(s).short), h('span.bh-men', null, this.$['men' + k] = h('span.num'), ico('skull'), this.$['lost' + k] = h('span.num'))));
    let c1 = F(this.me).color, c2 = F(foe).color; if (c1 === c2) c2 = F(foe).accent; if (c1 === c2) c2 = '#8d8a86';
    return h('div.bh-top', null, h('div.bh-beam.sign.sign-sm', null, side(this.me, 'l'),
      tip(h('div.bh-bal', { style: `--c1:${c1};--c2:${c2}`, role: 'img', 'aria-label': 'Balance of power' }, this.$.bal = h('i'), this.$.notch = h('u')), () => tipCard('Balance of power', `${this.spec ? 'The left side has' : 'You have'} ${Math.round(this.share() * 100)}% of the fight left on the field, counting numbers, quality and nerve.`)), side(foe, 'r')),
      h('div.bh-sub', null, this.$.phase = h('span.bh-chip'), h('span.bh-chip.num', { 'aria-label': 'Time left' }, ico('clock'), this.$.time = h('span')), tip(h('span.bh-chip', null, ico(w?.icon ?? 'sun'), h('span.bh-wx', null, w?.name ?? S.weather)), () => tipCard(w?.name ?? '', w?.text)), h('span.bh-paused', null, ico('pause'), 'Paused. Orders still work.')),
      this.sim.field.capture ? this.$.cap = h('div.bh-cap', null, ico('flag'), h('span', null, this.me === 0 && !this.spec ? 'Taking the plaza' : 'Losing the plaza'), this.$.capb = bar(0, 1, 'var(--caution)'), this.$.capn = h('b.num')) : null);
  }
  private tr() {
    const sp = (v: number, icon: string | null, label: string) => h('button', { type: 'button', 'data-sp': v, 'aria-label': label, title: label, onclick: (e: MouseEvent) => { this.unfocus(e); this.setSpeed(v); } }, icon ? ico(icon) : `${v}×`);
    return h('div.bh-tr', null, h('div.bh-ctl', null, this.online ? h('span.bh-live', null, h('i'), 'Live') : this.$.spd = h('div.bh-spd', { role: 'group', 'aria-label': 'Battle speed' }, sp(0, 'pause', 'Pause (Space)'), sp(1, null, 'Normal speed'), sp(2, null, 'Double speed'), sp(4, null, 'Four times speed')),
      h('div.bh-sys', null, this.pic('help', 'Controls', () => this.help()), this.pic('settings', 'Settings', () => { if (!this.online && this.sim.phase === 'fight') this.view.paused = true; showSettings(this.root); }), this.spec ? this.pic('close', 'Leave', () => this.quit()) : this.pic('morale', 'Concede', () => this.quit(), 'bh-flag'))),
      this.$.feed = h('div.bh-feed', { role: 'log', 'aria-live': 'off' }));
  }
  private unfocus(e: Event) { if ((e as MouseEvent).detail) (e.currentTarget as HTMLElement).blur(); }
  private pic(icon: string, label: string, f: () => void, c = '', t?: () => Node) { const b = h('button.picto', { type: 'button', class: c, 'aria-label': label, onclick: (e: MouseEvent) => { this.unfocus(e); this.audio.sfx('click'); f(); } }, ico(icon)); return tip(b, t ?? label); }
  private dock() {
    const own = this.sim.units.filter(u => u.side === this.me), cards = h('div.bh-cards', { role: 'listbox', 'aria-label': 'Your units', 'aria-multiselectable': 'true', style: `--n:${own.length > 14 ? Math.ceil(own.length / 2) : own.length};--cw:${own.length > 14 ? 50 : 66}px` });
    for (const u of own) { const c = this.card(u); this.cards.push(c); cards.append(c.el); }
    cards.addEventListener('wheel', e => { if (cards.scrollWidth > cards.clientWidth && !e.deltaX) cards.scrollLeft += e.deltaY; }, { passive: true });
    return this.$.dock = h('div.bh-dock', null, this.$.info = h('section.bh-info.sign.sign-sm', { 'aria-label': 'Selected unit' }), h('div.bh-mid', null, cards), this.spec ? this.$.ord = h('div.bh-ordw') : this.orders());
  }
  private card(u: BUnit): Card {
    const f = FACTION[u.def.faction], q = { u, ammo0: Math.max(1, u.ammo) } as Card;
    q.el = h('button.bh-card', { type: 'button', role: 'option', 'aria-label': u.def.name, style: `--fc:${f.color};--fi:${inkOn(f.color)}`, onclick: (e: MouseEvent) => { this.unfocus(e); const s = this.view.selected; this.audio.sfx('click', { vol: .6 }); if (e.ctrlKey || e.metaKey || e.shiftKey) this.view.setSelected(s.includes(u.index) ? s.filter(i => i !== u.index) : [...s, u.index]); else if (s.length === 1 && s[0] === u.index && isTouch) this.view.focusUnit(u.index); else this.view.setSelected([u.index]); }, ondblclick: () => this.view.focusUnit(u.index), oncontextmenu: (e: Event) => { e.preventDefault(); this.view.focusUnit(u.index); } },
      h('span.bh-art', null, unitArt(u.def, 128, 128)), h('span.bh-cat', null, ico(CAT[u.def.cat].icon)), u.isGeneral ? h('span.bh-gen', null, ico('star')) : null, q.grp = h('span.bh-grp'), q.st = h('span.bh-st'), h('span.bh-tow', null, 'Towed'), q.n = h('span.bh-n.num'), h('span.bh-hp', null, q.hp = h('i')), u.def.ammo ? h('span.bh-am', null, q.am = h('i')) : null);
    if (!u.def.ammo) q.am = null; return tip(q.el, () => unitTip(u.def, u.alive, u.xp)), q;
  }
  private orders() {
    const sel = () => this.sel().map(u => u.index), give = (f: () => void) => { if (!this.sel().length) return; this.audio.sfx('click', { vol: .7 }); f(); };
    const form = FORMS.map(([f, n, d]) => { const b = this.pic('formation-' + f, n, () => give(() => this.sim.order({ t: 'formation', units: sel(), formation: f }, this.me)), 'bh-sm', () => tipCard(n, d)); b.dataset.form = f; return b; });
    const tog = TOGS.map(([k, ic, n, d]) => { const b = this.pic(ic, n, () => give(() => { const us = this.sel(), on = us.every(u => u[k]), ch = us.filter(u => u[k] === on).map(u => u.index); this.sim.order({ t: 'toggle', units: ch, what: k }, this.me); }), 'bh-sm', () => tipCard(n, d)); b.dataset.tog = k; return b; });
    return this.$.ord = h('div.bh-ordw', null,
      this.$.take = h('button.bh-take', { type: 'button', onclick: (e: MouseEvent) => { this.unfocus(e); this.take(); } }, h('span.bh-exit', null, isTouch ? 'Exit' : 'Exit F'), ico('hero'), h('span', null, h('b', null, 'Take command'), this.$.takeOf = h('small', null, 'of this unit in person'))),
      h('section.bh-ord.sign.sign-sm', { 'aria-label': 'Orders' }, this.$.abil = h('div.bh-abil'), h('div.bh-row', { role: 'group', 'aria-label': 'Formation' }, form), h('div.bh-row', { role: 'group', 'aria-label': 'Behavior' }, tog, h('span.bh-gap'), this.pic('halt', 'Halt', () => give(() => this.sim.order({ t: 'halt', units: sel() }, this.me)), 'bh-sm', () => tipCard('Halt', 'Stop. Whatever it is, stop it.')), this.pic('withdraw', 'Fall back', () => give(() => this.sim.order({ t: 'withdraw', units: sel() }, this.me)), 'bh-sm bh-wd', () => tipCard('Fall back', 'Disengage and run about 75 meters toward home.')))));
  }
  private hero() {
    return this.$.hero = h('div.bh-hero', null,
      h('div.bh-hp-w.sign.sign-sm', null, this.$.hpic = h('div.bh-hpic'), h('div.bh-hstat', null, this.$.hname = h('b.t-head'), h('div.bh-hbar', null, ico('heart'), this.$.hhp = bar(100, 100, '#d9482f'), this.$.hhpn = h('span.num')), h('div.bh-hbar', null, ico('stamina'), this.$.hsta = bar(100, 100, '#e8b23a'), h('span')), this.$.hunit = h('div.bh-hunit')), this.$.hsp = h('div.bh-hsp', null, h('span.bh-ab', null, this.$.hspi = h('span'), this.$.hsw = h('i')), h('small', null, isTouch ? 'Special' : 'Q'))),
      h('div.bh-hk', null, h('div.shield.bh-kills', { role: 'img', 'aria-label': 'Kills' }, h('span.shield-crown', null, 'Kills'), this.$.hk = h('span.shield-num', null, '0')), this.$.combo = h('div.bh-combo')), this.$.keys = h('div.bh-keys'));
  }
  /* ───────── phase, banners, end ───────── */
  private phaseUI() {
    const p = this.sim.phase, B = this.$.banner; this.el.classList.toggle('deploy', p === 'deploy'); txt(this.$.phase, p === 'deploy' ? 'Deployment' : p === 'fight' ? (this.sim.setup.siege ? 'Siege' : 'Battle') : 'Over');
    if (p !== 'deploy' || this.spec) { B.replaceChildren(); this.$.start = undefined as never; if (this.spec && p === 'deploy') this.sim.begin(); return; }
    B.replaceChildren(h('div.bh-dep.guide', null, h('div', null, h('b.t-sign', null, 'Deployment'), h('p', null, isTouch ? 'Tap a unit, then drag it inside the marked ground.' : 'Drag units inside the marked ground. Right-drag to draw a line.')), this.$.start = h('button.btn.btn-lg.bh-start', { type: 'button', onclick: () => { this.audio.sfx('horn'); this.sim.begin(); this.tick(); } }, ico('flag'), h('span', null, 'Start battle'))));
  }
  private after(ms: number, f: () => void) { const id = window.setTimeout(() => { this.timers.delete(id); if (!this.dead) f(); }, ms); this.timers.add(id); }
  private end(w: 0 | 1) {
    if (this.over) return; this.over = true; this.endTips(); this.disarm(); const win = this.spec || w === this.me, r = this.sim.result(), me = r.sides[this.me], k = hash(this.sim.setup.id + w); this.el.classList.add('over');
    this.after(700, () => { this.barks.clear(); this.el.append(h('div.bh-end', { class: win ? 'win' : 'lose', role: 'alert' }, h('div.bh-ends.sign', null, h('span.bh-chain'), h('h2', null, this.spec ? `${FACTION[this.sim.setup.sides[w].faction].short} win` : win ? 'Victory' : 'Defeat'), h('p', null, win ? WIN[k % WIN.length] : LOSE[k % LOSE.length]), h('div.bh-endn', null, h('span', null, h('b.num', null, fmt(me.kills)), this.spec ? 'fell on the right' : 'of theirs down'), h('span', null, h('b.num', null, fmt(me.lost)), this.spec ? 'fell on the left' : 'of yours down'), r.heroKills ? h('span', null, h('b.num', null, fmt(r.heroKills)), 'by your own hand') : null)))); });
  }
  private async quit() { if (this.over) return; const was = this.view.paused; if (!this.online) this.view.paused = true; const y = await confirmBox(this.root, this.spec ? 'Leave this battle?' : 'Concede the battle?', this.spec ? 'The two sides will sort it out without you.' : 'Everyone still standing goes home, and the other side gets the field. This cannot be undone.', this.spec ? 'Leave' : 'Concede', this.audio); if (this.dead) return; if (y) { this.view.paused = false; if (this.view.mode === 'hero') this.view.exitHero(); this.o.onQuit(); } else this.view.paused = was; }
  private help() { const was = this.view.paused; if (!this.online) this.view.paused = this.sim.phase === 'fight' ? true : was; const rows = isTouch ? [['Tap', 'Select your unit, then tap ground to march or an enemy to attack'], ['Double-tap ground', 'Run there'], ['Hold, then drag', 'Draw the battle line'], ['Drag', 'Move the camera'], ['Pinch and twist', 'Zoom and turn'], ['Take command', 'Fight in person as the unit’s officer']] : KEYS; board(this.root, { title: 'Controls', icon: 'help', cls: 'mid', modal: true, audio: this.audio, onClose: () => { this.view.paused = was; }, body: h('dl.bh-help', null, rows.map(([k, v]) => h('div', null, h('dt', null, h('span.kbd', null, k)), h('dd', null, v)))) }); }
  /* ───────── input ───────── */
  private sel() { return this.view.selected.map(i => this.sim.units[i]).filter(u => u && u.side === this.me && u.alive > 0); }
  private setSpeed(v: number) { if (this.online) return; this.audio.sfx('click'); if (v === 0) this.view.paused = !this.view.paused; else { this.view.speed = v; this.view.paused = false; } this.tick(); }
  private take() { const u = this.sel().find(steady); if (!u || this.sim.phase !== 'fight') return; this.disarm(); this.view.enterHero(u.index); if ((this.view.mode as string) !== 'hero') this.ann.say(`${u.def.name} cannot be led in person right now.`, 'info'); }
  private useAbility(id: AbilityId, auto = false) {
    const us = this.sel().filter(u => u.abilities.some(a => a.id === id && a.cd <= 0) && steady(u)); if (!us.length || this.sim.phase !== 'fight') { this.audio.sfx('error', { vol: .5 }); return; } const V = this.view as BattleViewApi & { groundAt?: unknown };
    if (ABILITY_INFO[id]?.needsTarget && V.groundAt && !auto && this.arm?.id !== id) { this.arm = { units: us.map(u => u.index), id }; this.$.arm.replaceChildren(ico('target'), h('span', null, `Pick a target for ${ABILITY_INFO[id].name}.`), h('small', null, isTouch ? 'Tap the button again to let them choose.' : 'Right-click to cancel. Click the button again to let them choose.')); this.el.classList.add('arming'); return; }
    this.disarm(); for (const u of us) this.sim.order({ t: 'ability', unit: u.index, id }, this.me); this.tick();
  }
  private disarm() { if (!this.arm) return; this.arm = null; this.el.classList.remove('arming'); }
  private listen() {
    const on = <K extends keyof WindowEventMap>(k: K, f: (e: WindowEventMap[K]) => void, cap = false) => { addEventListener(k, f as EventListener, cap); this.off.push(() => removeEventListener(k, f as EventListener, cap)); };
    on('pointerdown', e => { if (!this.arm || !(e.target instanceof HTMLCanvasElement) || this.map.el.contains(e.target)) return; e.preventDefault(); e.stopPropagation(); const a = this.arm; this.disarm(); if (e.button === 2) return; const g = (this.view as BattleViewApi & { groundAt?(x: number, y: number): { x: number; z: number } | null }).groundAt?.(e.clientX, e.clientY); if (g) for (const u of a.units) this.sim.order({ t: 'ability', unit: u, id: a.id, x: g.x, z: g.z }, this.me); }, true);
    on('keydown', e => {
      if (e.repeat || overlayOpen() || (e.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) return; if (e.key === 'Escape' && this.arm) { e.preventDefault(); e.stopImmediatePropagation(); this.disarm(); return; }
      if (this.view.mode === 'hero') return; const d = /^Digit([1-9])$/.exec(e.code); if (d && (e.ctrlKey || e.altKey)) { const n = +d[1]; this.groups.set(n, [...this.view.selected]); this.tick(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return; const i = ['KeyZ', 'KeyX', 'KeyC'].indexOf(e.code); if (i >= 0 && this.abil[i]) { e.preventDefault(); this.useAbility(this.abil[i].id); }
    }, true);
    on('resize', () => this.layout());
  }
  private layout() { this.compact = innerWidth <= 900 || innerHeight <= 520; this.el.classList.toggle('compact', this.compact); this.el.classList.toggle('short', innerHeight <= 520); this.el.classList.toggle('touch', isTouch || matchMedia('(pointer: coarse)').matches); this.dockTop = 0; }
  /* ───────── tips ───────── */
  private steps(): string[] { return isTouch ? ['Tap one of your units, then drag it anywhere inside the marked ground. When the line looks right, press Start battle.', 'Tap the ground to march, tap an enemy to attack. Double-tap to run. Hold and drag to draw a line.', 'Hit people from the side or from behind. Morale goes long before the soldiers do.', 'Select a unit and press Take command to fight in person. It is your army. Nobody can stop you.']
    : ['Drag your units anywhere inside the marked ground. Hold the right button and drag to draw a battle line. When it looks right, press Start battle.', 'Right-click the ground to march or an enemy to attack. Click twice to run. Space pauses, and you can still give orders.', 'Hit people from the side or from behind. Morale goes long before the soldiers do.', 'Select a unit and press F to fight in person as its officer. It is your army. Nobody can stop you.']; }
  private startTips() { let seen = false; try { seen = !!localStorage.getItem(TIPS_KEY); } catch { /* storage unavailable */ } if (seen) return; const el = h('aside.bh-tip.paper', { 'aria-label': 'Battle tips' }); this.el.append(el); this.tips = { i: this.sim.phase === 'deploy' ? 0 : 1, el }; this.drawTip(); }
  private drawTip() { if (!this.tips) return; const s = this.steps(), { i, el } = this.tips; if (i >= s.length) { this.endTips(true); return; } el.replaceChildren(h('b.t-head', null, ['Set up', 'Giving orders', 'Winning', 'Doing it yourself'][i]), h('p', null, s[i]), h('div.bh-tipf', null, h('span', null, `${i + 1} of ${s.length}`), h('button.btn.btn-sm.btn-ghost', { type: 'button', onclick: () => this.endTips(true) }, 'Skip'), h('button.btn.btn-sm.btn-primary', { type: 'button', onclick: () => { this.tips!.i++; this.audio.sfx('click'); this.drawTip(); } }, i === s.length - 1 ? 'Got it' : 'Next'))); }
  private endTips(save = false) { if (save) try { localStorage.setItem(TIPS_KEY, '1'); } catch { /* storage unavailable */ } this.tips?.el.remove(); this.tips = null; }
  /* ───────── events ───────── */
  onEvents(ev: BattleEvent[]) {
    if (this.dead) return; this.snd.events(ev); const U = this.sim.units, whose = (u: BUnit) => this.spec ? `${FACTION[u.def.faction].adjective} ` : u.side === this.me ? 'Your ' : 'Their ';
    for (const e of ev) switch (e.t) {
      case 'bark': if (!this.over) this.barks.add(e.unit, e.text); break;
      case 'announce': if (!this.over || this.sim.phase !== 'over') this.ann.say(e.text, e.tone); break;
      case 'rout': { const u = U[e.unit]; if (u) this.feed(`${whose(u)}${u.def.name} are running`, u.side === this.me ? 'bad' : 'good', u); break; }
      case 'shatter': { const u = U[e.unit]; if (u) this.feed(`${whose(u)}${u.def.name} have gone home`, u.side === this.me ? 'bad' : 'good', u); break; }
      case 'rally': { const u = U[e.unit]; if (u) this.feed(`${whose(u)}${u.def.name} came back`, u.side === this.me ? 'good' : 'bad', u); break; }
      case 'wall': if (e.broken) this.feed('A section of wall is down', this.me === 0 ? 'good' : 'bad'); break;
      case 'heroKill': this.hKills = e.n; txt(this.$.hk, e.n); this.pulse(this.$.hk); this.call.kill(e.n); break;
      case 'heroHit': this.vig = Math.min(1, this.vig + e.dmg / 90); break;
      case 'heroDead': this.vig = 1; if (this.hUnit >= 0) this.face('dead'); this.feed('You are down. The unit is not', 'bad'); break;
      case 'end': this.end(e.winner); break;
    }
  }
  private pulse(el: HTMLElement) { if (reduced()) return; el.getAnimations().forEach(a => a.cancel()); el.animate([{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'cubic-bezier(.2,1.4,.4,1)' }); }
  private feed(text: string, tone: 'good' | 'bad', u?: BUnit) { const F = this.$.feed, r = h(u ? 'button.bh-fi' : 'div.bh-fi', { class: tone, type: u ? 'button' : null, onclick: u ? () => this.view.panTo(u.x, u.z) : null }, h('i'), h('span', null, text)); F.prepend(r); while (F.children.length > (this.compact ? 2 : 5)) F.lastElementChild!.remove(); this.after(8000, () => { r.classList.add('out'); this.after(300, () => r.remove()); }); }
  /* ───────── frame ───────── */
  update(dt: number) {
    if (this.dead) return; const hero = this.view.mode === 'hero'; if (hero !== this.hMode) this.heroMode(hero);
    this.bal += (this.share() - this.bal) * Math.min(1, dt * 3); const b = this.bal.toFixed(4); if (memo.get(this.$.bal)?.b !== b) put(this.$.bal, 'b', b, () => { this.$.bal.style.transform = `scaleX(${b})`; this.$.notch.style.transform = `translateX(${(this.bal * 100).toFixed(2)}%)`; });
    if ((this.t10 -= dt) <= 0) { this.t10 = .125; this.tick(); } if ((this.tMap -= dt) <= 0) { this.tMap = .1; if (!hero || !this.compact) this.map.draw(); }
    if (!this.dockTop) this.dockTop = this.$.dock.offsetHeight ? this.$.dock.getBoundingClientRect().top : innerHeight; this.barks.update(dt, (this.compact ? 74 : 104) + (this.$.cap && this.sim.captureProgress > 0 ? 42 : 0), hero ? innerHeight - 40 : this.dockTop - 6, this.ann.rect); this.ann.update(dt); this.call.update(dt); this.snd.update(dt); if (hero) this.heroFrame(dt); else if (this.vig > 0) { this.vig = Math.max(0, this.vig - dt * 2); vr(this.$.vig, 'opacity', this.vig.toFixed(2)); }
  }
  private heroMode(on: boolean) {
    this.hMode = on; this.el.classList.toggle('heroing', on); this.disarm(); if (!on) { this.call.reset(); this.t10 = 0; return; } const s = this.sim.localSide!, H = this.sim.heroes[s], u = this.sim.units[H?.unit ?? this.view.selected[0]]; if (!u) return; this.hUnit = u.index; this.hKills = H?.kills ?? 0; this.call.reset(this.hKills); txt(this.$.hk, this.hKills); this.hMood = ''; this.face('calm');
    const G = u.isGeneral ? this.sim.setup.sides[s].general : null; txt(this.$.hname, G?.name ?? `Officer, ${u.def.name}`); const a = u.abilities[0], I = a && ABILITY_INFO[a.id]; this.$.hsp.hidden = !I; if (I) this.$.hspi.replaceChildren(ico(I.icon)); this.$.keys.replaceChildren(...(this.touchy() ? [] : (u.def.range && u.ammo > 0 ? HEROSHOOT : HEROKEYS).filter(k => I || k[0] !== 'Q').map(([k, v]) => h('span', null, h('kbd.kbd', null, k), v)))); this.hintT = 13; this.$.keys.classList.remove('out');
  }
  private touchy() { return this.el.classList.contains('touch'); }
  private face(m: 'calm' | 'angry' | 'dead') { if (this.hMood === m || this.hUnit < 0) return; this.hMood = m; const u = this.sim.units[this.hUnit], G = u.isGeneral ? this.sim.setup.sides[u.side].general : null; this.$.hpic.innerHTML = portraitSVG({ seed: G?.seed ?? hash(u.uid), faction: u.def.faction, role: G ? (G.role === 'leader' ? 'leader' : 'general') : 'general', mood: m }); }
  private heroFrame(dt: number) {
    const H = this.sim.heroes[this.sim.localSide ?? 0], u = this.sim.units[this.hUnit]; if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.$.keys.classList.add('out'); this.vig = Math.max(0, this.vig - dt * .9); const hp = H ? H.hp / H.hpMax : 0, low = hp < .32 ? (.32 - hp) * 2 + (reduced() ? 0 : Math.sin(this.sim.time * 6) * .08) : 0; vr(this.$.vig, 'opacity', Math.min(1, Math.max(this.vig * .8, low)).toFixed(2)); if (!H || !u) { vr(this.$.hhp, '--v', '0%'); return; }
    vr(this.$.hhp, '--v', (hp * 100).toFixed(1) + '%'); vr(this.$.hsta, '--v', H.stamina.toFixed(0) + '%'); cls(this.$.hsta, 'low', H.stamina < 20); txt(this.$.hhpn, Math.ceil(hp * 100)); const [mt] = moraleOf(u.morale); txt(this.$.hunit, `${u.alive} of ${u.count} with you, ${mt.toLowerCase()}`); this.face(hp < .55 || H.combo > 2 ? 'angry' : 'calm');
    const a = u.abilities[0]; if (a) { const I = ABILITY_INFO[a.id], c = a.cd > 0 ? a.cd / (I?.cd || 60) : 0; vr(this.$.hsw, '--k', c.toFixed(3)); cls(this.$.hsp, 'ready', c <= 0); } const n = H.combo; put(this.$.combo, 'n', n, () => { this.$.combo.textContent = n > 1 ? `${n} hit combo` : ''; if (n > 1) this.pulse(this.$.combo); });
  }
  private tick() {
    if (this.dead) return; const S = this.sim, V = this.view; if (memo.get(this.el)?.ph !== S.phase) put(this.el, 'ph', S.phase, () => { this.phaseUI(); this.dockTop = 0; if (S.phase === 'fight' && this.tips?.i === 0) { this.tips.i = 1; this.drawTip(); } });
    const men: [number, number] = [0, 0]; for (const u of S.units) if (u.alive > 0 && u.state !== 'shattered') men[u.side] += u.alive; const live: [number, number] = [0, 0]; for (const u of S.units) live[u.side] += u.alive; const f = (1 - this.me) as 0 | 1; txt(this.$.menl, fmt(men[this.me])); txt(this.$.menr, fmt(men[f])); txt(this.$.lostl, fmt(this.men0[this.me] - live[this.me])); txt(this.$.lostr, fmt(this.men0[f] - live[f]));
    txt(this.$.time, S.phase === 'deploy' ? mmss(S.timeLimit) : mmss(S.timeLimit - S.time)); cls(this.$.time.parentElement!, 'hot', S.phase === 'fight' && S.timeLimit - S.time < 60); cls(this.el, 'paused', V.paused && !this.online && S.phase === 'fight');
    if (this.$.spd) for (const b of this.$.spd.children as Iterable<HTMLElement> & HTMLCollection) { const v = +(b as HTMLElement).dataset.sp!; put(b as HTMLElement, 'p', v === 0 ? V.paused : !V.paused && V.speed === v, () => b.setAttribute('aria-pressed', String(v === 0 ? V.paused : !V.paused && V.speed === v))); }
    if (this.$.cap) { cls(this.$.cap, 'on', S.captureProgress > 0); vr(this.$.capb, '--v', (S.captureProgress * 100).toFixed(0) + '%'); txt(this.$.capn, Math.round(S.captureProgress * 100) + '%'); }
    if (this.$.start && this.online) { const r = S.ready?.[this.me] ?? false; put(this.$.start, 'r', r, () => { (this.$.start as HTMLButtonElement).disabled = r; this.$.start.querySelector('span:last-child')!.textContent = r ? 'Waiting for the other side' : 'Ready'; }); const o = S.ready?.[f]; if (o && !r) txt(this.$.start.parentElement!.querySelector('p')!, 'They are ready and tapping their feet.'); }
    if (V.mode === 'hero') return;
    for (const c of this.cards) this.tickCard(c); this.tickSel();
  }
  private tickCard(c: Card) {
    const u = c.u, gone = u.alive <= 0 || u.state === 'dead' || u.state === 'shattered', rt = u.state === 'routing' && !gone, sel = this.view.selected.includes(u.index); cls(c.el, 'sel', sel); put(c.el, 'as', sel, () => { c.el.setAttribute('aria-selected', String(sel)); if (sel && this.compact) c.el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }); cls(c.el, 'gone', gone); cls(c.el, 'rout', rt); txt(c.n, gone ? '' : u.alive);
    const p = u.alive / u.count; vr(c.hp, 'transform', `scaleX(${p.toFixed(3)})`); vr(c.hp, 'background', p > .6 ? '#8fc45a' : p > .3 ? '#f0b23a' : '#ea5a3a'); vr(c.el, '--mo', gone ? '#4a4038' : rt ? '#f7efdb' : moraleOf(u.morale)[1]); if (c.am) vr(c.am, 'transform', `scaleX(${Math.min(1, u.ammo / c.ammo0).toFixed(2)})`);
    const st = gone ? '' : rt ? 'morale' : u.def.ammo && u.ammo <= 0 && u.state !== 'fighting' ? 'ammo' : u.state === 'fighting' ? 'war' : u.state === 'shooting' ? 'target' : u.fatigue > 70 ? 'tired' : u.state === 'moving' ? (u.running ? 'run' : 'walk') : ''; put(c.st, 's', st, () => { c.st.innerHTML = ''; if (st) c.st.append(ico(st)); c.st.className = 'bh-st s-' + (st || 'none'); });
    let g = ''; for (const [n, l] of this.groups) if (l.includes(u.index)) g = String(n); txt(c.grp, g);
  }
  private tickSel() {
    const us = this.sel(), all = this.view.selected.map(i => this.sim.units[i]).filter(Boolean), key = all.map(u => u.index).join(','), I = this.$.info; if (key !== this.selKey) { this.selKey = key; this.dockTop = 0; this.disarm(); this.el.classList.toggle('has-sel', all.length > 0); this.buildInfo(all); if (!this.spec) this.buildAbil(us); }
    if (!all.length) return; const u = all[0]; const q = (k: string) => I.querySelector<HTMLElement>(`[data-k="${k}"]`);
    if (all.length === 1) {
      const [mt, mc] = moraleOf(u.morale), rt = !steady(u); txt(q('n')!, `${u.alive} of ${u.count}`); txt(q('st')!, u.statusText ?? (u.state === 'routing' ? 'Routing' : u.state === 'shattered' ? 'Gone home' : 'Waiting')); const m = q('mo')!; vr(m, '--v', u.morale.toFixed(0) + '%'); vr(m, '--c', mc); txt(q('mt')!, rt ? 'Running' : mt); const fa = q('fa')!; vr(fa, '--v', (100 - u.fatigue).toFixed(0) + '%'); txt(q('ft')!, u.fatigue > 70 ? 'Exhausted' : u.fatigue > 45 ? 'Winded' : 'Fresh'); const am = q('am'); if (am) txt(am, u.ammo); txt(q('k')!, u.kills);
      const fx = q('fx')!, s = u.effects.filter(e => e !== u.statusText).slice(0, 3).join('|'); put(fx, 'e', s, () => { fx.replaceChildren(...(s ? s.split('|').map(e => h('span.chip', null, e)) : [])); cls(I, 'fxon', !!s); });
    } else { txt(q('n')!, `${fmt(all.reduce((s, x) => s + x.alive, 0))} soldiers`); const mo = all.reduce((s, x) => s + x.morale, 0) / all.length, m = q('mo')!; vr(m, '--v', mo.toFixed(0) + '%'); vr(m, '--c', moraleOf(mo)[1]); txt(q('mt')!, moraleOf(mo)[0]); }
    if (this.spec) return; const F = this.sim.phase === 'fight', lead = us.find(steady); (this.$.take as HTMLButtonElement).disabled = !F || !lead; txt(this.$.takeOf, !F ? 'once the battle starts' : lead ? `of the ${lead.def.name.replace(/^(The|A) /, "")}` : 'when they stop running');
    for (const b of this.$.ord.querySelectorAll<HTMLElement>('[data-form]')) { const on = us.length > 0 && us.every(x => x.formation === b.dataset.form); put(b, 'p', on, () => b.setAttribute('aria-pressed', String(on))); } for (const b of this.$.ord.querySelectorAll<HTMLElement>('[data-tog]')) { const k = b.dataset.tog as Tog, on = us.length > 0 && us.every(x => x[k]), dis = (k === 'fireAtWill' || k === 'skirmish') && !us.some(x => x.def.range); put(b, 'p', on, () => b.setAttribute('aria-pressed', String(on))); put(b, 'd', dis, () => { b.classList.toggle('na', dis); }); }
    for (const a of this.abil) { let best = 1e9, act = 0; for (const x of us) for (const y of x.abilities) if (y.id === a.id) { best = Math.min(best, y.cd); act = Math.max(act, y.active); } const cd = ABILITY_INFO[a.id]?.cd || 60; vr(a.sw, '--k', best > 0 ? Math.min(1, best / cd).toFixed(3) : '0'); txt(a.n, best > 0 ? Math.ceil(best) : ''); cls(a.b, 'cd', best > 0); cls(a.b, 'act', act > 0); cls(a.b, 'armed', this.arm?.id === a.id); }
  }
  private buildInfo(us: BUnit[]) {
    const I = this.$.info; if (!us.length) { I.replaceChildren(); return; } const u = us[0], d = u.def, F = FACTION[d.faction], k = (n: string, e: HTMLElement) => { e.dataset.k = n; return e; }, st = (ic: string, v: number, l: string) => tip(h('span.bh-s', { 'aria-label': `${l} ${v}` }, ico(ic), h('b.num', null, v)), l);
    if (us.length > 1) { const by = new Map<string, number>(); for (const x of us) by.set(x.def.cat, (by.get(x.def.cat) ?? 0) + 1); I.replaceChildren(h('div.bh-ih', null, h('span.bh-ip', null, crest(d.faction)), h('div', null, h('b.t-head', null, `${us.length} units`), h('div.bh-il', null, k('n', h('span.num'))))), h('div.bh-meters', null, h('span', null, 'Morale'), k('mo', bar(0)), k('mt', h('span'))), h('div.bh-stats', null, [...by].map(([c, n]) => h('span.bh-s', null, ico(CAT[c as BUnit['def']['cat']].icon), h('b.num', null, n), ` ${CAT[c as BUnit['def']['cat']].name}`)))); I.classList.remove('fxon'); return; }
    I.replaceChildren(h('div.bh-ih', null, h('span.bh-ip', { style: `background:${F.color}` }, unitArt(d, 128, 128)), h('div', null, h('b.t-head', null, d.name), h('div.bh-il', null, k('n', h('span.num')), k('st', h('span.bh-stx'))))),
      h('p.bh-blurb', null, d.blurb), h('div.bh-meters', null, h('span', null, 'Morale'), k('mo', bar(0)), k('mt', h('span')), h('span', null, 'Legs'), k('fa', bar(0, 100, '#8fb7c4')), k('ft', h('span'))),
      h('div.bh-stats', null, st('sword', d.atk, 'Attack'), st('shield', d.def, 'Defense'), st('war', d.dmg, 'Damage'), st('armor', d.armor, 'Armor'), st('speed', d.speed, 'Speed, meters per second'), d.ammo ? tip(h('span.bh-s', null, ico('ammo'), k('am', h('b.num'))), 'Shots left per soldier') : null, tip(h('span.bh-s', null, ico('skull'), k('k', h('b.num'))), 'Kills')), k('fx', h('div.bh-fx')));
  }
  private buildAbil(us: BUnit[]) {
    const ids: AbilityId[] = []; for (const u of us) for (const a of u.abilities) if (!ids.includes(a.id)) ids.push(a.id); const A = this.$.abil; this.abil = []; A.replaceChildren(...ids.slice(0, 3).map((id, i) => { const I = ABILITY_INFO[id] ?? { name: id, desc: '', icon: 'star', cd: 60 }, sw = h('i'), n = h('em.num'), b = h('button.bh-abl', { type: 'button', onclick: (e: MouseEvent) => { this.unfocus(e); this.useAbility(id); } }, h('span.bh-ab', null, ico(I.icon), sw, n), h('span.bh-abn', null, I.name), isTouch ? null : h('kbd', null, 'ZXC'[i])); this.abil.push({ b, id, sw, n }); return tip(b, () => tipCard(I.name, I.desc, h('p.t-soft', null, `Ready again after ${I.cd} seconds.`))); })); A.classList.toggle('none', !ids.length);
  }
  destroy() { if (this.dead) return; this.dead = true; for (const f of this.off) f(); for (const t of this.timers) clearTimeout(t); this.timers.clear(); this.barks.clear(); this.audio.ambience('none'); this.el.remove(); }
}
