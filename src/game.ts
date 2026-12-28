import type { BattleResult, BattleSetup, BattleSimApi, CampaignState, CmdResult, Command, FactionId, GameApi, NewCampaignOpts, SimEvent, TitleApi } from './core/types';
import { Engine } from './core/engine';
import { bus } from './core/bus';
import { loadGeo, project, type Geo } from './core/geo';
import { settings } from './core/settings';
import { FACTION } from './data/factions';
import { UNIT, UNITS } from './data/units';
import { REGION } from './data/regions';
import { createAudio } from './audio';
import { createNet } from './net/client';
import { Cloud, SAVE, deviceName, type LocalSave } from './net/cloud';
import type { SaveMeta } from './net/shared';
import { CampaignSim } from './campaign/sim';
import { CampaignView } from './campaign/view';
import { BattleSim } from './battle/sim';
import { BattleView } from './battle/view';
import { BattleHUD } from './ui/battle';
import { CampaignHUD, showBattleOffer, showBattleResults, showCaptured, showDiploOffer, showFactionSelect, showGameOver, showLoading, showSettings, showTitle, acceptLink, cloudNote, showDevices, showSplit, thing, toast } from './ui';
import { confirmBox, overlayOpen } from './ui/common';
import { showEpitaph, showOutcome, showTrailEvent, playHunt } from './oregon/ui';
import { dailyChallenge, scoreBattle, showCustomBattle, showLeaderboards, showOnlineMenu } from './online';

const nextFrame = () => new Promise<void>(r => requestAnimationFrame(() => setTimeout(r, 0)));
/** browsers may refuse storage altogether */
const localStore = () => ({ getItem: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, setItem: (k: string, v: string) => localStorage.setItem(k, v), removeItem: (k: string) => { try { localStorage.removeItem(k); } catch { /* nothing to remove */ } } });
/** the same campaign at two points in time */
const sameTrail = (a: LocalSave, b: LocalSave) => { const x = JSON.parse(a.json) as CampaignState, y = JSON.parse(b.json) as CampaignState; return x.seed === y.seed && x.player === y.player && JSON.stringify(x.party.map(p => p.name)) === JSON.stringify(y.party.map(p => p.name)); };

export class App {
  engine: Engine; audio = createAudio(); net = createNet(); geo!: Geo; game: Campaign | null = null; private closeTitle: (() => void) | null = null;
  constructor(canvas: HTMLCanvasElement, public ui: HTMLElement) {
    this.engine = new Engine(canvas);
    const unlock = () => { this.audio.unlock(); this.applyVolumes(); }; addEventListener('pointerdown', unlock, { once: true }); addEventListener('keydown', unlock, { once: true });
    bus.on('settings', () => { this.applyVolumes(); this.engine.resize(); });
    document.addEventListener('visibilitychange', () => { this.engine.paused = document.hidden && !this.inOnlineBattle; });
    /* linked devices: hand the game over when this one is put down, look for news when it is picked up */
    let last = 0, idle = 0, again = 0; const look = () => { clearTimeout(again); if (document.hidden) return; const rest = 4000 - (Date.now() - last); /* too soon or still talking: later, never not at all */ if (rest > 0 || this.asking) { again = window.setTimeout(look, Math.max(rest, 1000)); return; } last = Date.now(); void this.catchUp(); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.game?.keep(); else look(); }); addEventListener('focus', look); addEventListener('online', look); addEventListener('pagehide', () => this.game?.keep()); setInterval(look, 30e3);
    addEventListener('hashchange', () => { if (this.closeTitle) this.takeLink(); });
    bus.on('stateChanged', () => { clearTimeout(idle); if (this.cloud.on) idle = window.setTimeout(() => this.game?.keep(), 12e3); });
    this.cloud.onChange = () => { if (this.closeTitle) bus.emit('saves', undefined); }; this.cloud.onConflict = () => void this.catchUp();
  }
  cloud = new Cloud({ store: localStore(), post: (p, b, ms) => this.net.post(p, b, ms), device: deviceName(), named: n => this.net.named(n), expelled: () => { this.net.forget(); toast('This device was unlinked from your others. Its campaigns are still here.', 'war'); bus.emit('saves', undefined); } });
  private asking = false; private snooze = 0;
  /** Trade saves with the player's other devices. Never interrupts a battle, an event or an open window. */
  async catchUp(quiet = false) {
    const c = this.cloud, g = this.game, free = () => this.game === g && !overlayOpen() && (g ? !g.busy : !!this.closeTitle); if (!c.on || this.asking || !free()) return; this.asking = true;
    try {
      g?.keep(); const r = await c.sync(g ? ['auto'] : []); if (!c.on) return;
      if (r.pulled.length && !g) { bus.emit('saves', undefined); const m = r.pulled.sort((a, b) => b.at - a.at)[0]; if (!quiet) toast(`${m.label}, fresh from ${thing(m.device)}.`); }
      if (g && r.ahead.length && free()) {
        const there = await c.peek('auto'), here = c.local('auto'); if (there && here && free() && g.matches(here)) {
          if (there.json === here.json) await c.settle('auto', 'there', false);
          else if (sameTrail(there, here)) { const m = r.ahead[0]; if ((await c.settle('auto', 'there', false)).ok && free()) { await this.resumeSlot('auto'); toast(`Caught up with ${thing(m.device)}. ${there.label}.`); } }
        }
      }
      if (Date.now() < this.snooze) return; for (const m of r.conflicts) { if (!free()) return; if (!await this.fork(m, !!g)) return; }
    } catch (e) { console.error('catching up', e); } finally { this.asking = false; }
  }
  private async fork(m: SaveMeta, playing: boolean): Promise<boolean> {
    const here = this.cloud.local(m.slot); if (!here) return true; this.audio.sfx('event'); const keep = await showSplit(this.ui, this.audio, here, m, !!this.cloud.spare()); if (!keep) { this.snooze = Date.now() + 5 * 60e3; return false; }
    const r = await this.cloud.settle(m.slot, keep); if (!r.ok) { toast('Could not reach the other save. Nothing was changed.', 'war'); return false; }
    if (keep === 'there' && m.slot === 'auto' && playing) await this.resumeSlot('auto'); bus.emit('saves', undefined); if (r.parked) toast(`Settled. The other one is in slot ${r.parked}.`); return true;
  }
  private async resumeSlot(slot: 'auto') { const s = this.cloud.local(slot); if (s) await this.start(CampaignSim.load(this.geo, s.json), false); }
  get devices() { return { audio: this.audio, net: this.net, cloud: this.cloud, keep: () => this.game?.keep(true), sync: () => void this.catchUp() }; }
  private takeLink() { const m = /^#link=([A-Za-z -]{8,24})$/.exec(location.hash); if (!m) return; history.replaceState(null, '', location.pathname + location.search); void acceptLink(this.ui, this.devices, m[1]); }
  inOnlineBattle = false;
  applyVolumes() { this.audio.setVolumes(settings.master, settings.music, settings.sfx); }
  async boot() {
    const ld = showLoading(this.ui); ld.set(.1, 'Unfolding the paper map');
    try { this.geo = await loadGeo(); } catch (e) { ld.set(0, 'The map blew away. Check your connection and reload.'); throw e; }
    ld.set(.7, 'Caulking the wagon'); await document.fonts?.ready; ld.set(1); ld.done();
    const join = new URLSearchParams(location.search).get('join'); if (join) { this.title(); this.online(join); return; }
    this.title(); this.takeLink(); void this.catchUp(true);
  }
  title() {
    this.closeTitle?.(); this.audio.music('menu'); this.audio.ambience('wind', .3);
    const api: TitleApi = {
      audio: this.audio, net: this.net, saves: () => this.saves(),
      onNew: () => this.newCampaign(), onContinue: () => { const s = this.saves()[0]; if (s) this.loadSlot(s.slot); }, onLoad: s => this.loadSlot(s),
      onCustomBattle: () => this.leaveTitle(async () => { const s = await showCustomBattle(this.ui, this.engine, this.audio); if (s) await this.battle(s, {}); }),
      onDaily: () => this.leaveTitle(() => this.daily()), onOnline: () => this.online(), onLeaderboards: () => { void showLeaderboards(this.ui, this.net, this.audio); },
      onHunt: async () => { this.audio.music('trail'); const r = await playHunt(this.ui, this.audio); this.audio.music('menu'); if (r.score > 0) void this.net.submit('hunt', r.pounds, null, `${r.pounds} lbs shot, ${r.carried} carried`); },
      onSettings: () => showSettings(this.ui), onDevices: () => showDevices(this.ui, this.devices), linked: () => this.cloud.on,
    };
    this.closeTitle = showTitle(this.ui, api, this.engine);
  }
  private async leaveTitle(f: () => Promise<unknown>) { this.closeTitle?.(); this.closeTitle = null; try { await f(); } catch (e) { console.error(e); toast('Something broke an axle: ' + (e as Error).message, 'war'); } finally { if (!this.game) this.title(); } }
  private newCampaign() { void this.leaveTitle(async () => { const o = await showFactionSelect(this.ui, this.engine, this.audio); if (!o) return;
    const old = this.cloud.on ? this.cloud.local('auto') : null; if (old && !await confirmBox(this.ui, 'Start over on every device?', `Your autosave, ${old.label}, will be replaced here and on your linked devices. To keep it, load it first and save it to a slot.`, 'Start the new one', this.audio)) return;
    await this.start(CampaignSim.create(this.geo, o), true); }); }
  saves() { const out: { slot: string; label: string; at: number }[] = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (!k.startsWith(SAVE)) continue; const m = JSON.parse(localStorage.getItem(k)!) as { label: string; at: number }; out.push({ slot: k.slice(SAVE.length), label: m.label, at: m.at }); } } catch { /* storage unavailable */ } return out.sort((a, b) => b.at - a.at); }
  loadSlot(slot: string) { void this.leaveTitle(async () => { const raw = localStorage.getItem(SAVE + slot); if (!raw) return; await this.start(CampaignSim.load(this.geo, JSON.parse(raw).json), false); }); }
  async start(sim: CampaignSim, fresh: boolean) {
    this.game?.destroy(); const ld = showLoading(this.ui); ld.set(.2, 'Raising the Rockies'); await nextFrame();
    try { this.game = new Campaign(this, sim); ld.set(.8, 'Putting out orange cones'); await nextFrame(); await this.game.open(fresh); } finally { ld.done(); }
    void this.game?.resume();
  }
  async quitToTitle() {
    const g = this.game; if (g && g.worthSaving && !g.save('auto') && !(await confirmBox(this.ui, 'The save did not stick', 'This browser is out of storage or blocking it. Leave anyway and lose this campaign?', 'Leave anyway', this.audio))) return;
    g?.destroy(); this.game = null; this.title();
  }
  /** used by dev/play.mjs */ debugNew(f: FactionId) { return CampaignSim.create(this.geo, { player: f, difficulty: 1, seed: 7, party: ['Dale', 'Brenda', 'Skeeter', 'Aunt Jo', 'Moonpie'] }); }
  /** used by dev/looks.mjs */ debugBattle(a: FactionId, b: FactionId, ov: Partial<BattleSetup> = {}): BattleSetup {
    const side = (f: FactionId, me: boolean) => ({ faction: f, name: FACTION[f].adjective + ' Host', general: null, mods: {}, morale: 80, isPlayer: me, units: [...FACTION[f].startArmy, ...UNITS.filter(u => u.faction === f && u.tier >= 2).map(u => u.id)].slice(0, 13).map((d, i) => ({ uid: f + i, def: d, count: UNIT[d].count, xp: 2 })) });
    return { id: 'debug', seed: 11, sides: [side(a, true), side(b, false)], region: 'saltlake', at: { x: 0, z: 0 }, biome: 'plains', elevation: 900, month: 6, weather: 'clear', hour: 17, river: false, siege: null, playerSide: 0, difficulty: 1, ...ov };
  }
  debugPos(id: string) { const r = REGION[id]; return project(r.lat, r.lon); }
  private async daily() {
    const day = new Date().toISOString().slice(0, 10), d = dailyChallenge(day), r = await this.battle(d.setup, { intro: `${d.title}. ${d.rules}`, scale: .75 /* same for everyone */ });
    if (r) { const score = scoreBattle(r, d.setup), res = await this.net.submit('daily', score, d.setup.sides[0].faction, r.winner === 0 ? `Won in ${Math.round(r.seconds)}s` : 'Died of dysentery', day); toast(res.ok ? `Daily score ${score.toLocaleString()}. You are #${res.rank ?? '?'} today.` : `Daily score ${score.toLocaleString()}. ${res.reason ?? 'Could not reach the leaderboard.'}`); await showLeaderboards(this.ui, this.net, this.audio, 'daily'); }
  }
  private online(join?: string) { void this.leaveTitle(() => showOnlineMenu(this.ui, { engine: this.engine, audio: this.audio, net: this.net, join, runBattle: async (sim, setup, opts) => { this.inOnlineBattle = true; try { return await this.battle(setup, { sim, online: true, onView: opts?.onView, voided: opts?.voided }); } finally { this.inOnlineBattle = false; } } })); }
  /** Runs a full battle scene. Resolves with the result (null = it could not be staged). Always restores the previous screen. */
  async battle(setup: BattleSetup, o: { sim?: BattleSimApi; online?: boolean; intro?: string; scale?: number; voided?: () => boolean; onView?: (v: BattleView) => void }): Promise<BattleResult | null> {
    const ld = showLoading(this.ui); ld.set(.15, 'Scouting the parking lot'); await nextFrame();
    const back = this.engine.screen; this.engine.screen = null; let hud: BattleHUD | null = null, view: BattleView | null = null;
    try {
      const sim = o.sim ?? new BattleSim(setup, { scale: o.scale ?? settings.battleSize, localSide: setup.playerSide }); ld.set(.5, 'Handing out folding chairs'); await nextFrame();
      const v = view = new BattleView(this.engine, sim); o.onView?.(v); let finish!: (delay: number) => void;
      const over = new Promise<BattleResult>(res => { let ended = false; finish = delay => { if (ended) return; ended = true; setTimeout(() => res(sim.result()), delay); }; });
      const H = hud = new BattleHUD(this.ui, sim, v, this.audio, { online: o.online, onQuit: () => { sim.concede(setup.playerSide ?? 0); finish(400); } });
      v.onEvents(e => { H.onEvents(e); if (e.some(x => x.t === 'end')) finish(5200); });
      const upd = v.update.bind(v); v.update = (dt, t) => { upd(dt, t); H.update(dt); if (sim.phase === 'over') finish(5200); };
      this.engine.set(v); ld.set(.9, 'Stretching first'); await nextFrame(); await nextFrame();
      this.audio.music(setup.siege ? 'siege' : 'battle', setup.sides[setup.playerSide ?? 0].faction); ld.done(); if (o.intro) toast(o.intro);
      const result = await over; H.destroy(); hud = null; if (o.voided?.()) return result;
      this.audio.ambience('none'); this.audio.music(result.winner === setup.playerSide ? 'victory' : 'defeat');
      await showBattleResults(this.ui, setup, result, this.audio); return result;
    } catch (e) { console.error('battle failed', e); toast('The battle was rained out: ' + (e as Error).message, 'war'); if (o.online) throw e; return null; }
    finally { ld.done(); hud?.destroy(); if (this.engine.screen === view) this.engine.set(null); else view?.dispose(); this.engine.screen = back; back?.resize?.(innerWidth, innerHeight); }
  }
  writeSave(slot: string, sim: CampaignSim) {
    const s = sim.state, json = sim.serialize(), label = `${FACTION[s.player].short}, turn ${s.turn}`, data = JSON.stringify({ label, at: Date.now(), json });
    /* nothing happened since: rewriting it would look like progress to the other devices */ if (slot === 'auto' && this.cloud.local('auto')?.json === json) return true;
    try { localStorage.setItem(SAVE + slot, data); this.cloud.saved(slot); return true; } catch { return false; }
  }
}

class Campaign implements GameApi {
  view: CampaignView; hud: CampaignHUD; busy = false; audio; net; private dead = false; private onKey: (e: KeyboardEvent) => void;
  constructor(private app: App, public sim: CampaignSim) {
    this.audio = app.audio; this.net = app.net; this.view = new CampaignView(app.engine, app.geo, sim); app.engine.set(this.view); this.hud = new CampaignHUD(app.ui, this);
    this.offs = [bus.on('order', p => this.order(p))]; this.onKey = () => {}; this.mood();
  }
  private offs: (() => void)[];
  private mood() { const m = this.sim.state.month; this.audio.music(m <= 1 || m === 11 ? 'winter' : 'campaign', this.sim.state.player); this.audio.ambience(m <= 1 || m === 11 ? 'wind' : 'birds', .25); }
  async open(fresh: boolean) {
    const s = this.sim.state, me = Object.values(s.armies).find(a => a.faction === s.player), cap = REGION[FACTION[s.player].capital];
    if (me) { this.view.focus(me.pos); this.view.select({ kind: 'army', id: me.id }); } else if (cap) this.view.select({ kind: 'region', id: cap.id });
    this.hud.refresh(); if (fresh) this.save('auto');
  }
  /** anything a save left unanswered; runs after the loading screen is gone */
  async resume() { if (this.busy) return; this.busy = true; try { await this.pendings(); } finally { this.busy = false; } this.after(); }
  private async order(p: { x: number; z: number }) {
    const sel = this.view.selection; if (this.busy || !sel) return; const s = this.sim.state;
    if (sel.kind === 'army' && s.armies[sel.id]?.faction === s.player) { const r = await this.issue({ t: 'move', army: sel.id, to: p }); if (!r.ok) { this.audio.sfx('error'); toast(r.reason ?? 'They will not go there.'); } }
    else if (sel.kind === 'agent' && s.chars[sel.id]?.faction === s.player) { const r = await this.issue({ t: 'moveAgent', char: sel.id, to: p }); if (!r.ok) { this.audio.sfx('error'); toast(r.reason ?? 'They will not go there.'); } }
  }
  async issue(cmd: Command): Promise<CmdResult> {
    if (this.busy) return { ok: false, reason: 'Hold your horses.', events: [] };
    this.busy = true; let r: CmdResult;
    try { r = this.sim.issue(cmd); await this.show(r.events, false); await this.pendings(); } finally { this.busy = false; }
    this.after(); return r;
  }
  private async show(ev: SimEvent[], fast: boolean) { if (this.dead) return; await this.view.play(ev, fast); this.hud.notify(ev); this.hud.refresh(); }
  private after() { if (this.dead) return; const sel = this.view.selection; if (sel?.kind === 'army' && !this.sim.state.armies[sel.id]) this.view.select(null); this.view.refresh(); this.hud.refresh(); bus.emit('stateChanged', undefined); }
  /** resolve everything that needs the player */
  private async pendings() {
    let guard = 0;
    while (!this.dead && this.sim.state.pending.length && guard++ < 60) {
      const p = this.sim.state.pending[0]; this.view.setInputEnabled(false); let r: CmdResult = { ok: true, events: [] };
      try {
        if (p.kind === 'battle') {
          this.view.focus(p.setup.at, 1); const c = await showBattleOffer(this.app.ui, p, this);
          if (c === 'fight') { this.hud.setVisible(false); let res: BattleResult | null = null; try { res = await this.app.battle(p.setup, {}); } finally { this.hud.setVisible(true); } this.mood(); r = res ? this.sim.issue({ t: 'battleResult', result: res }) : this.sim.issue({ t: 'resolveBattle', mode: 'auto' }); }
          else { r = this.sim.issue({ t: 'resolveBattle', mode: c === 'auto' ? 'auto' : 'retreat' }); }
        } else if (p.kind === 'event') {
          this.audio.music('trail'); const c = await showTrailEvent(this.app.ui, p.event, this.sim.state, this.audio); r = this.sim.issue({ t: 'choose', index: c.index, score: c.score }); if (r.text) await showOutcome(this.app.ui, r.text, this.audio); this.mood();
        } else if (p.kind === 'offer') { r = this.sim.issue({ t: 'answerOffer', accept: await showDiploOffer(this.app.ui, p, this) }); }
        else if (p.kind === 'captured') { r = this.sim.issue({ t: 'captured', option: await showCaptured(this.app.ui, p, this) }); }
        else { this.audio.sfx('bell'); r = this.sim.issue({ t: 'epitaph', text: await showEpitaph(this.app.ui, p.name, p.cause) }); }
      } finally { this.view.setInputEnabled(true); }
      if (this.sim.state.pending[0] === p) { console.error('pending not consumed', p, r); this.sim.state.pending.shift(); }
      await this.show(r.events, false);
    }
    await this.checkOver();
  }
  private over = false; private warned = false;
  private async checkOver() {
    const s: CampaignState = this.sim.state; if (s.victory === 'none' || this.over || this.dead || s.flags.playOn) return; this.over = true;
    const regions = Object.values(s.regions).filter(r => r.owner === s.player).length, alive = s.party.filter(p => p.alive).length;
    const score = Math.max(0, Math.round((s.victory === 'defeat' ? 0 : 10000 + Math.max(0, 120 - s.turn) * 120) * (1 + s.difficulty * .35) + regions * 150 + alive * 500 + (s.stats.battlesWon ?? 0) * 60));
    this.audio.music(s.victory === 'defeat' ? 'defeat' : 'victory'); void this.net.submit('campaign', score, s.player, `${s.victory === 'defeat' ? 'Died' : s.victory === 'trail' ? 'Reached the end of the trail' : 'Conquered the West'} on turn ${s.turn}`);
    const c = await showGameOver(this.app.ui, s, score, this); if (c === 'quit' || s.victory === 'defeat') return void this.quitToTitle(); s.flags.playOn = 1; this.mood();
  }
  /** a finished campaign never overwrites the last playable autosave */ get worthSaving() { return this.sim.state.victory === 'none' || !!this.sim.state.flags.playOn; }
  async endTurn() {
    if (this.busy) return; this.busy = true; this.audio.sfx('turn');
    try { let guard = 0; do { const ev = this.sim.advance(); await this.show(ev, settings.fastAI); await this.pendings(); } while (!this.dead && this.sim.state.current !== this.sim.state.player && this.sim.state.victory !== 'defeat' && guard++ < 200); }
    catch (e) { console.error(e); toast('The turn hit a pothole: ' + (e as Error).message, 'war'); }
    finally { this.busy = false; }
    if (this.dead) return; this.mood(); if (this.worthSaving && !this.save('auto') && !this.warned) { this.warned = true; toast('Autosave failed. This browser is out of storage or blocking it.', 'war'); } this.after();
  }
  /** put the game in the autosave between turns, when somebody may be about to pick it up elsewhere */ keep(always = false) { if (!this.busy && !this.dead && this.worthSaving && (always || this.app.cloud.on)) this.save('auto'); }
  matches(s: LocalSave) { return !this.busy && this.sim.serialize() === s.json; }
  openDevices() { showDevices(this.app.ui, this.app.devices); }
  cloudNote() { return cloudNote(this.app.cloud); }
  save(slot: string) { return this.app.writeSave(slot, this.sim); }
  saves() { return this.app.saves(); }
  async load(slot: string) { const raw = localStorage.getItem(SAVE + slot); if (!raw) return; await this.app.start(CampaignSim.load(this.app.geo, JSON.parse(raw).json), false); }
  quitToTitle() { void this.app.quitToTitle(); }
  openLeaderboards() { void showLeaderboards(this.app.ui, this.net, this.audio); }
  destroy() { this.dead = true; this.offs.forEach(f => f()); this.hud.destroy(); this.app.engine.set(null); }
}
export type { NewCampaignOpts };
