import type { BattleResult, BattleSetup, BattleSimApi, CampaignState, CmdResult, Command, GameApi, NewCampaignOpts, SimEvent, TitleApi } from './core/types';
import { Engine } from './core/engine';
import { bus } from './core/bus';
import { loadGeo, type Geo } from './core/geo';
import { settings } from './core/settings';
import { FACTION } from './data/factions';
import { REGION } from './data/regions';
import { createAudio } from './audio';
import { createNet } from './net/client';
import { CampaignSim } from './campaign/sim';
import { CampaignView } from './campaign/view';
import { BattleSim } from './battle/sim';
import { BattleView } from './battle/view';
import { BattleHUD } from './ui/battle';
import { CampaignHUD, showBattleOffer, showBattleResults, showCaptured, showDiploOffer, showFactionSelect, showGameOver, showLoading, showSettings, showTitle, toast } from './ui';
import { showEpitaph, showOutcome, showTrailEvent, playHunt } from './oregon/ui';
import { dailyChallenge, scoreBattle, showCustomBattle, showLeaderboards, showOnlineMenu } from './online';

const SAVE = 'twot.save.';
const nextFrame = () => new Promise<void>(r => requestAnimationFrame(() => setTimeout(r, 0)));

export class App {
  engine: Engine; audio = createAudio(); net = createNet(); geo!: Geo; game: Campaign | null = null; private closeTitle: (() => void) | null = null;
  constructor(canvas: HTMLCanvasElement, public ui: HTMLElement) {
    this.engine = new Engine(canvas);
    const unlock = () => { this.audio.unlock(); this.applyVolumes(); }; addEventListener('pointerdown', unlock, { once: true }); addEventListener('keydown', unlock, { once: true });
    bus.on('settings', () => { this.applyVolumes(); this.engine.resize(); });
    document.addEventListener('visibilitychange', () => { this.engine.paused = document.hidden && !this.inOnlineBattle; });
  }
  inOnlineBattle = false;
  applyVolumes() { this.audio.setVolumes(settings.master, settings.music, settings.sfx); }
  async boot() {
    const ld = showLoading(this.ui); ld.set(.1, 'Unfolding the paper map');
    try { this.geo = await loadGeo(); } catch (e) { ld.set(0, 'The map blew away. Check your connection and reload.'); throw e; }
    ld.set(.7, 'Caulking the wagon'); await document.fonts?.ready; ld.set(1); ld.done();
    const join = new URLSearchParams(location.search).get('join'); this.title(); if (join) this.online(join);
  }
  title() {
    this.closeTitle?.(); this.audio.music('menu'); this.audio.ambience('wind', .3);
    const api: TitleApi = {
      audio: this.audio, net: this.net, canContinue: this.saves().length > 0, saves: () => this.saves(),
      onNew: () => this.newCampaign(), onContinue: () => { const s = this.saves()[0]; if (s) this.loadSlot(s.slot); }, onLoad: s => this.loadSlot(s),
      onCustomBattle: () => this.leaveTitle(async () => { const s = await showCustomBattle(this.ui, this.engine, this.audio); if (s) await this.battle(s, {}); }),
      onDaily: () => this.leaveTitle(() => this.daily()), onOnline: () => this.online(), onLeaderboards: () => { void showLeaderboards(this.ui, this.net, this.audio); },
      onHunt: async () => { this.audio.music('trail'); const r = await playHunt(this.ui, this.audio); this.audio.music('menu'); if (r.score > 0) void this.net.submit('hunt', r.pounds, null, `${r.pounds} lbs shot, ${r.carried} carried`); },
      onSettings: () => showSettings(this.ui),
    };
    this.closeTitle = showTitle(this.ui, api, this.engine);
  }
  private async leaveTitle(f: () => Promise<unknown>) { this.closeTitle?.(); this.closeTitle = null; try { await f(); } catch (e) { console.error(e); toast('Something broke an axle: ' + (e as Error).message, 'war'); } finally { if (!this.game) this.title(); } }
  private newCampaign() { void this.leaveTitle(async () => { const o = await showFactionSelect(this.ui, this.engine, this.audio); if (o) await this.start(CampaignSim.create(this.geo, o), true); }); }
  saves() { const out: { slot: string; label: string; at: number }[] = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (!k.startsWith(SAVE)) continue; const m = JSON.parse(localStorage.getItem(k)!) as { label: string; at: number }; out.push({ slot: k.slice(SAVE.length), label: m.label, at: m.at }); } } catch { /* storage unavailable */ } return out.sort((a, b) => b.at - a.at); }
  loadSlot(slot: string) { void this.leaveTitle(async () => { const raw = localStorage.getItem(SAVE + slot); if (!raw) return; await this.start(CampaignSim.load(this.geo, JSON.parse(raw).json), false); }); }
  async start(sim: CampaignSim, fresh: boolean) {
    this.game?.destroy(); const ld = showLoading(this.ui); ld.set(.2, 'Raising the Rockies'); await nextFrame();
    try { this.game = new Campaign(this, sim); ld.set(.8, 'Putting out orange cones'); await nextFrame(); await this.game.open(fresh); } finally { ld.done(); }
  }
  quitToTitle() { this.game?.save('auto'); this.game?.destroy(); this.game = null; this.title(); }
  private async daily() {
    const day = new Date().toISOString().slice(0, 10), d = dailyChallenge(day), r = await this.battle(d.setup, { intro: `${d.title}. ${d.rules}` });
    if (r) { const score = scoreBattle(r, d.setup), res = await this.net.submit('daily', score, d.setup.sides[0].faction, r.winner === 0 ? `Won in ${Math.round(r.seconds)}s` : 'Died of dysentery', day); toast(res.ok ? `Daily score ${score.toLocaleString()}. You are #${res.rank ?? '?'} today.` : `Daily score ${score.toLocaleString()}. ${res.reason ?? 'Could not reach the leaderboard.'}`); await showLeaderboards(this.ui, this.net, this.audio, 'daily'); }
  }
  private online(join?: string) { void this.leaveTitle(() => showOnlineMenu(this.ui, { engine: this.engine, audio: this.audio, net: this.net, join, runBattle: async (sim, setup, opts) => { this.inOnlineBattle = true; try { return await this.battle(setup, { sim, online: true, onView: opts?.onView }); } finally { this.inOnlineBattle = false; } } })); }
  /** Runs a full battle scene. Resolves with the result (null = abandoned before it began). */
  async battle(setup: BattleSetup, o: { sim?: BattleSimApi; online?: boolean; intro?: string; onView?: (v: BattleView) => void }): Promise<BattleResult | null> {
    const ld = showLoading(this.ui); ld.set(.15, 'Scouting the parking lot'); await nextFrame();
    const back = this.engine.screen; this.engine.screen = null;
    const sim = o.sim ?? new BattleSim(setup, { scale: settings.battleSize, localSide: setup.playerSide }); ld.set(.5, 'Handing out folding chairs'); await nextFrame();
    const view = new BattleView(this.engine, sim); this.engine.set(view); o.onView?.(view); ld.set(.9, 'Stretching first'); await nextFrame(); await nextFrame();
    this.audio.music(setup.siege ? 'siege' : 'battle', setup.sides[setup.playerSide ?? 0].faction);
    const result = await new Promise<BattleResult>(res => {
      let ended = false; const finish = (delay: number) => { if (ended) return; ended = true; setTimeout(() => res(sim.result()), delay); };
      const hud = new BattleHUD(this.ui, sim, view, this.audio, { online: o.online, onQuit: () => { sim.concede(setup.playerSide ?? 0); finish(400); } });
      view.onEvents(e => { hud.onEvents(e); if (e.some(x => x.t === 'end')) finish(5200); });
      const upd = view.update.bind(view); view.update = (dt, t) => { upd(dt, t); hud.update(dt); }; ld.done(); if (o.intro) toast(o.intro);
      const orig = res; res = r => { hud.destroy(); orig(r); };
    });
    this.audio.ambience('none'); this.audio.music(result.winner === setup.playerSide ? 'victory' : 'defeat');
    await showBattleResults(this.ui, setup, result, this.audio); this.engine.set(null); this.engine.screen = back; back?.resize?.(innerWidth, innerHeight); return result;
  }
  writeSave(slot: string, sim: CampaignSim) {
    const s = sim.state, label = `${FACTION[s.player].short}, turn ${s.turn}`, data = JSON.stringify({ label, at: Date.now(), json: sim.serialize() });
    try { localStorage.setItem(SAVE + slot, data); return true; } catch { return false; }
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
    this.hud.refresh(); if (fresh) this.save('auto'); await this.pendings();
  }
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
          if (c === 'fight') { this.hud.setVisible(false); const res = await this.app.battle(p.setup, {}); this.hud.setVisible(true); this.mood(); r = res ? this.sim.issue({ t: 'battleResult', result: res }) : this.sim.issue({ t: 'resolveBattle', mode: 'auto' }); }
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
  private over = false;
  private async checkOver() {
    const s: CampaignState = this.sim.state; if (s.victory === 'none' || this.over || this.dead) return; this.over = true;
    const regions = Object.values(s.regions).filter(r => r.owner === s.player).length, alive = s.party.filter(p => p.alive).length;
    const score = Math.max(0, Math.round((s.victory === 'defeat' ? 0 : 10000 + Math.max(0, 120 - s.turn) * 120) * (1 + s.difficulty * .35) + regions * 150 + alive * 500 + (s.stats.battlesWon ?? 0) * 60));
    this.audio.music(s.victory === 'defeat' ? 'defeat' : 'victory'); void this.net.submit('campaign', score, s.player, `${s.victory === 'defeat' ? 'Died' : s.victory === 'trail' ? 'Reached the end of the trail' : 'Conquered the West'} on turn ${s.turn}`);
    const c = await showGameOver(this.app.ui, s, score, this); if (c === 'quit') this.quitToTitle();
  }
  async endTurn() {
    if (this.busy) return; this.busy = true; this.audio.sfx('turn');
    try { let guard = 0; do { const ev = this.sim.advance(); await this.show(ev, settings.fastAI); await this.pendings(); } while (!this.dead && this.sim.state.current !== this.sim.state.player && this.sim.state.victory !== 'defeat' && guard++ < 200); }
    catch (e) { console.error(e); toast('The turn hit a pothole: ' + (e as Error).message, 'war'); }
    finally { this.busy = false; }
    if (this.dead) return; this.mood(); this.save('auto'); this.after();
  }
  save(slot: string) { return this.app.writeSave(slot, this.sim); }
  saves() { return this.app.saves(); }
  async load(slot: string) { const raw = localStorage.getItem(SAVE + slot); if (!raw) return; await this.app.start(CampaignSim.load(this.app.geo, JSON.parse(raw).json), false); }
  quitToTitle() { this.app.quitToTitle(); }
  openLeaderboards() { void showLeaderboards(this.app.ui, this.net, this.audio); }
  destroy() { this.dead = true; this.offs.forEach(f => f()); this.hud.destroy(); this.app.engine.set(null); }
}
export type { NewCampaignOpts };
