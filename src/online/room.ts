/** One room: dressing table before the battle, referee's bench after it. */
import { BattleSim } from '@/battle/sim';
import { makeField } from '@/battle/sim/field';
import { fmt } from '@/core/dom';
import type { ArmyList, BattleSetup } from '@/core/types';
import { FACTION, PLAYABLE } from '@/data/factions';
import type { RoomSocket } from '@/net/client';
import { checkInit, type BattleInit } from '@/net/codec';
import { HostSession, RemoteBattleSim, type Peer } from '@/net/remote';
import { armyProblem, type MatchOutcome, type Role, type RoomPub, type SeatPub } from '@/net/shared';
import { btn, confirmBox, h, ico, pushEsc, toast } from '@/ui/common';
import { armyEditor, armySummary, saveArmy, savedArmy, starter, type ArmyEditor } from './builder';
import { conditions, type Conditions } from './conditions';
import type { OnlineShell } from './menu';
import { onlineOverlay, type Overlay } from './overlay';
import { buildSetup, emotes } from './rules';
import { copyText, crestBox, fc, plate, screen, vms } from './parts';

interface Match { id: string; side: 0 | 1 | null; host: HostSession | null; remote: RemoteBattleSim | null; overlay: Overlay | null; live: boolean; over: boolean; feed(d: Peer): void }
/** Debug switch for automated runs on a developer machine: ?fast=8 speeds the host's battle up. */
const timeScale = () => { try { return location.hostname === 'localhost' || location.hostname === '127.0.0.1' ? Math.min(20, Math.max(1, +(new URLSearchParams(location.search).get('fast') ?? 1) || 1)) : 1; } catch { return 1; } };
const setJoin = (code: string | null) => { try { const u = new URL(location.href); if (code) u.searchParams.set('join', code); else u.searchParams.delete('join'); history.replaceState(history.state, '', u); } catch { /* sandboxed page */ } };

export function runRoom(root: HTMLElement, g: OnlineShell, code: string): Promise<void> {
  return new Promise(res => {
    const { net, audio } = g, sock: RoomSocket = net.room(code); let room: RoomPub | null = null, you: Role | null = null, match: Match | null = null, done = false, goAt = 0, sentArmy = '', lastInit: unknown = null, shown = '', /** my verdict on a finished battle, kept until the referee confirms the match is settled */ owed: { id: string; winner: 0 | 1 | null } | null = null, /** host only: the last battle, kept around for a guest who missed the ending */ encore: { id: string; host: HostSession } | null = null, aborted = '';
    const link = `${location.origin}/?join=${code}`; setJoin(code);
    let off = () => {}; const grabEsc = () => { off(); off = pushEsc(() => void askLeave()); };
    const drop = () => { encore?.host.dispose(); encore = null; };
    const file = (id: string, winner: 0 | 1 | null) => { if (owed?.id === id) return; owed = { id, winner }; sock.send({ t: 'report', ...owed }); };
    const leave = () => { if (done) return; done = true; drop(); clearInterval(tick); off(); setJoin(null); sock.leave(); el.remove(); res(); };
    const askLeave = async () => { if (room?.phase !== 'playing' && !(room?.ranked && room.guest)) { audio.sfx('close'); return leave(); } if (await confirmBox(root, 'Leave this room?', 'Your opponent will be told you had a thing.', 'Leave', audio)) leave(); };

    /* ── furniture ── */
    const msg = vms(), sides = h('div.vs.room-vs'), share = h('div.share', null, plate(code, 'Tap to copy the link', () => void copy())), body = h('div.onl-cols');
    const shareB = typeof navigator.share === 'function' ? btn('Share', () => { audio.sfx('click'); navigator.share({ title: 'Total War: Oregon Trail', text: `Fight me on the Oregon Trail. Room ${code}.`, url: link }).catch(() => { /* dismissed */ }); }, { cls: 'btn-sm' }) : null;
    const copyB = btn('Copy link', () => void copy(), { cls: 'btn-sm' });
    const go = btn('Ready', () => ready(), { cls: 'btn-primary btn-lg' }) as HTMLButtonElement, meterBox = h('div.meter-box'), foot = h('footer.onl-foot.sign.no-bolts', null, meterBox, go);
    const tabs = h('div.tabs.onl-tabs', { role: 'tablist' }, ([['army', 'Your army'], ['field', 'Battlefield']] as const).map(([t, n]) => h('button.tab', { type: 'button', role: 'tab', 'data-t': t, onclick: () => { audio.sfx('click'); show(t); } }, n))), show = (t: string) => { el.dataset.tab = t; for (const b of tabs.children) b.setAttribute('aria-selected', String((b as HTMLElement).dataset.t === t)); };
    const el = screen('room', h('header.onl-head', null, btn('Leave', () => void askLeave(), { icon: 'chevron', cls: 'back' }), h('h1.t-sign', null, 'Your room'), h('span.spacer'), share, copyB, shareB), msg.el, sides, tabs, body, foot);
    let ed: ArmyEditor | null = null, cond: Conditions | null = null, foePane: HTMLElement | null = null;
    async function copy() { const ok = await copyText(link); audio.sfx(ok ? 'coin' : 'error'); toast(ok ? 'Link copied. Send it to someone who deserves this.' : `Could not copy. The link is ${link}`); }
    const mySeat = (): SeatPub | null => room && (you === 'host' ? room.host : you === 'guest' ? room.guest : null), foeSeat = (): SeatPub | null => room && (you === 'host' ? room.guest : you === 'guest' ? room.host : null);
    function sendArmy(a: ArmyList) { const j = JSON.stringify(a); if (j === sentArmy) return; if (sock.send({ t: 'army', army: a })) sentArmy = j; }
    function ready() { const me = mySeat(); if (!me || !ed || !room || room.phase === 'playing') return; if (!me.ready) { if (ed.problem) { audio.sfx('error'); toast(ed.problem, 'war'); return; } sendArmy(ed.army); saveArmy(ed.army); audio.sfx('horn', { vol: .6 }); } else audio.sfx('click'); sock.send({ t: 'ready', on: !me.ready, rev: room.rev }); }

    function build() {
      if (!room) return; const player = you !== 'spec', ranked = room.ranked;
      cond = conditions({ opts: room.opts, editable: you === 'host' && !ranked, audio, onChange: p => sock.send({ t: 'opts', opts: p }), note: ranked ? 'Rated matches are held wherever the road says.' : you === 'host' ? 'You attack and your guest defends. Changing anything un-readies both of you.' : 'The host picks the place and attacks. You defend.' });
      foePane = h('div.foe'); const field = h('section.sign.pane.p-field', null, h('div.paper.pane-in', null, cond.el, player ? foePane : null));
      if (player) { let a = savedArmy(); if (!a || armyProblem(a, room.opts.budget)) a = starter(a?.faction ?? PLAYABLE[parseInt(net.id.slice(0, 6), 16) % PLAYABLE.length].id, room.opts.budget); ed = armyEditor({ army: a, budget: room.opts.budget, audio, onChange: x => sendArmy(x) }); meterBox.replaceChildren(ed.meter); sendArmy(a); body.replaceChildren(h('section.sign.pane.p-army', null, h('div.paper.pane-in', null, ed.el)), field); }
      else { ed = null; meterBox.replaceChildren(h('p.t-soft', null, 'You are watching. Snacks are your own responsibility.')); body.replaceChildren(h('section.sign.pane.p-army', null, h('div.paper.pane-in.watch', null)), field); }
      go.hidden = !player; (tabs.firstElementChild as HTMLElement).textContent = player ? 'Your army' : 'Armies';
    }
    const banner = (s: SeatPub | null, right: boolean, mine: boolean) => {
      if (!s) return h('div.vs-b.empty', { class: right ? 'r' : '' }, h('span.cbox.none', null, ico('people')), h('span.vs-t', null, h('b', null, 'Waiting for a challenger'), h('small', null, 'Send them the link')));
      const f = s.army?.faction; return h('div.vs-b', { class: `${right ? 'r' : ''} ${s.ready ? 'ok' : ''} ${s.connected ? '' : 'away'}`, style: f ? fc(f) : undefined }, f ? crestBox(f) : h('span.cbox.none', null, ico('wagon')), h('span.vs-t', null, h('b', null, s.name, mine ? h('em', null, 'You') : null), h('small', null, `${f ? FACTION[f].short : 'Packing'}, rated ${fmt(s.elo)}`)), h('span.vs-r', null, !s.connected ? 'Lost signal' : s.ready ? 'Ready' : 'Not ready'));
    };
    function outcomeLine(o: MatchOutcome): [string, string] {
      const mine = you === 'host' || you === 'guest' ? you : null, e = mine && o.elo?.[mine], d = e ? e.after - e.before : 0;
      if (!o.winner) return [o.reason === 'aborted' ? 'Called off' : 'No decision', o.note ?? 'No rating changes']; const won = mine ? o.winner === mine : null, who = o.winner === 'host' ? room?.host?.name : room?.guest?.name;
      return [won == null ? `${who ?? 'Somebody'} won` : won ? 'You won' : 'You lost', e ? `Rating ${fmt(e.before)} to ${fmt(e.after)} (${d >= 0 ? '+' : '−'}${Math.abs(d)})` : o.note ?? (o.reason === 'forfeit' ? 'By forfeit' : 'Rematch?')];
    }
    function draw() {
      if (!room || match) return; const me = mySeat(), foe = foeSeat(), left = goAt ? Math.max(0, Math.ceil((goAt - performance.now()) / 1000)) : 0;
      if (sock.state !== 'open') msg.set('Lost signal', 'Reconnecting'); else if (room.phase === 'countdown') msg.set(`Starting in ${left || 1}`, 'Seat belts'); else if (room.phase === 'playing') msg.set('Checking the scorecards', 'Waiting for the other side');
      else if (room.last && (!foe || !me?.ready && !foe.ready)) msg.set(...outcomeLine(room.last)); else if (you === 'spec') msg.set('You are watching', room.guest ? 'Battle starts when both are ready' : 'Waiting for players');
      else if (!foe) msg.set('Room is open', room.ranked ? 'Opponent is on the way' : 'Waiting for a challenger'); else if (me?.ready && !foe.ready) msg.set('You are ready', `${foe.name} is still packing`); else if (foe.ready && !me?.ready) msg.set(`${foe.name} is ready`, 'They are honking'); else msg.set(room.ranked ? 'Rated match' : 'Friendly match', 'Build an army, then press Ready');
      const key = JSON.stringify([room.host, room.guest, you, room.phase, room.opts, room.rev]); if (key === shown) return; shown = key; const guestSide = you === 'guest';
      sides.replaceChildren(banner(guestSide ? room.guest : room.host, false, you !== 'spec'), h('span.vs-x', null, 'vs'), banner(guestSide ? room.host : room.guest, true, false)); el.querySelector('h1')!.textContent = room.ranked ? 'Rated match' : you === 'host' ? 'Your room' : room.host ? `${room.host.name}’s room` : 'Room';
      const locked = !!me?.ready; ed?.setLocked(locked); ed?.setBudget(room.opts.budget); go.replaceChildren(...(me?.ready ? ['Not ready after all'] : [room.last ? 'Rematch' : 'Ready'])); go.classList.toggle('btn-primary', !me?.ready); cond?.set(room.opts, you === 'host' && !room.ranked && !locked); share.hidden = !!(room.host && room.guest) || room.ranked; copyB.hidden = room.ranked; if (shareB) shareB.hidden = room.ranked;
      foePane?.classList.toggle('has', !!foe); foePane?.replaceChildren(h('h3.t-head', null, foe ? `${foe.name} is bringing` : 'Your opponent'), foe ? armySummary(foe.army, 'tight') : h('p.t-soft', null, 'Nobody yet. The code on the plate gets them in.'));
      const w = body.querySelector('.watch'); if (w) w.replaceChildren(...[room.host, room.guest].map(s => h('div', null, h('h3.t-head', null, s?.name ?? 'Empty seat'), armySummary(s?.army ?? null))));
    }

    /* ── the battle ── */
    async function play(r: RoomPub, role: Role) {
      if (match || !r.host?.army || !r.guest?.army) return; const side = role === 'host' ? 0 : role === 'guest' ? 1 : null, foe = side === 1 ? r.host : r.guest, setup: BattleSetup = buildSetup({ id: `${code}-${r.match}`, seed: r.seed, opts: r.opts, armies: [r.host.army, r.guest.army], playerSide: side });
      const m: Match = match = { id: r.id, side, host: null, remote: null, overlay: null, live: false, over: false, feed: () => {} }; drop(); const early = lastInit as BattleInit | null; if (early?.match !== r.id) lastInit = null; goAt = 0; el.hidden = true; audio.sfx('horn'); /* Esc belongs to the battle now */ off();
      const report = (winner: 0 | 1 | null) => { m.over = true; if (side != null) file(m.id, winner); }, up = () => { if (!m.live && side != null) { m.live = true; sock.send({ t: 'live', id: m.id }); } }, giveUp = (why: string) => { if (side != null && !m.over) sock.send({ t: 'abort', id: m.id, why }); };
      const offs: (() => void)[] = [];
      try {
        if (role === 'host') {
          const sim = new BattleSim(setup, { scale: r.opts.scale, localSide: 0, ai: [false, false] }), s = m.host = new HostSession(sim, sock, { match: m.id, timeScale: timeScale(), onEnd: x => report(x.winner) }); m.feed = d => s.onJson(d); offs.push(sock.onBin(b => s.onBin(b)), () => { if (room?.phase === 'playing' && room.id === m.id && !done) encore = { id: m.id, host: s }; else s.dispose(); });
        } else {
          msg.set('Loading', 'Waiting for the host'); const field = makeField(setup), init = await new Promise<BattleInit | string | null>(ok => { let n = 0; const id = setInterval(() => { if ((lastInit as BattleInit | null)?.match === m.id) { clearInterval(id); ok(checkInit(lastInit, setup, r.opts.scale, m.id, field.walls.length)); } else if (m.over || done || ++n > 300) { clearInterval(id); ok(null); } else if (n % 12 === 3) sock.json({ t: 'sync' } satisfies Peer); }, 100); });
          if (!init || typeof init === 'string') { if (!m.over && !aborted) toast(init ? `The host sent a battlefield that does not match (${init}). Both of you should reload.` : 'The host never sent the battlefield. Going back to the room.', 'war'); giveUp(init || 'no init'); return; }
          const s = m.remote = new RemoteBattleSim(setup, init, sock, { side, field, onLive: () => { if (m.overlay) up(); }, onEnd: (_, verdict) => report(verdict) }); m.feed = d => s.onJson(d); offs.push(sock.onBin(b => s.onBin(b)), () => s.dispose()); if (s.mismatch) console.warn('battlefield mismatch: host and guest are running different versions');
        }
        const sim = (m.host ?? m.remote)!, lines = side == null ? null : emotes((side ? r.guest : r.host).army!.faction);
        const result = await g.runBattle(sim, setup, { voided: () => aborted === m.id, onView: () => { m.overlay = onlineOverlay(root, { foe: foe.name, lines, audio, spectating: side == null, onEmote: i => sock.send({ t: 'emote', i }) }); if (m.remote) sock.json({ t: 'loaded' } satisfies Peer); if (m.host || m.remote!.frames) up(); } });
        if (result) report(m.remote ? m.remote.verdict : result.winner);
      } catch (e) { console.error('online battle', e); toast('The battle hit a pothole: ' + (e as Error).message, 'war'); if (side != null) { if (m.live) file(m.id, side ? 0 : 1); else giveUp('crashed'); } }
      finally { offs.forEach(f => f()); m.overlay?.destroy(); match = null; shown = ''; if (!done) grabEsc(); el.hidden = false; audio.music('menu'); draw(); void net.refresh(); }
    }
    const stop = (winner: 0 | 1, why: string) => { const m = match; if (!m || m.over) return; toast(why, winner === m.side ? undefined : 'war'); if (m.host) { m.host.freeze(false); m.host.concede(winner ? 0 : 1); } else m.remote?.forceEnd(winner); m.over = true; };

    /* ── wire ── */
    sock.on(m => {
      if (m.t === 'relay') { const d = m.d as Peer; if (!d || typeof d !== 'object') return; if (d.t === 'init') { if (m.from === 'host') lastInit = d; } else if (match) match.feed(d); else if (encore && d.t === 'sync') encore.host.onJson(d); }
      else if (m.t === 'room') {
        const first = !room, roleNew = m.you !== you; room = m.room; you = m.you; if (first && you === 'host' && room.phase === 'playing') { toast('Your browser was the battlefield, and it just forgot everything. That one goes to them.', 'war'); leave(); return; }
        if (owed && room.id !== owed.id) owed = null; else if (owed && room.phase === 'playing') /* back after a drop: say it again */ sock.send({ t: 'report', ...owed }); if (encore && (room.id !== encore.id || room.phase !== 'playing')) drop();
        if (match?.live && room.phase === 'playing' && room.id === match.id && !match.over) sock.send({ t: 'live', id: match.id });
        if (match && !match.over && (room.phase !== 'playing' || room.id !== match.id)) { const w = room.last?.winner; setTimeout(() => { if (match && !match.over) stop(w === 'guest' ? 1 : w === 'host' ? 0 : match.side ? 0 : 1, 'The battle was called while you were away.'); }, 1500); }
        if (roleNew) { build(); shown = ''; } if (room.phase !== 'countdown') goAt = 0; draw();
      }
      else if (m.t === 'countdown') { goAt = performance.now() + m.ms; audio.sfx('bell'); draw(); }
      else if (m.t === 'start') { room = m.room; if (match) { if (match.remote) sock.json({ t: 'sync' } satisfies Peer); } else if (you && owed?.id !== m.room.id && encore?.id !== m.room.id) void play(m.room, you); }
      else if (m.t === 'peer') {
        if (!match) { draw(); return; } const fighter = match.side == null ? null : match.side ? 'guest' : 'host'; if (m.role === fighter) return;
        match.host?.freeze(!m.connected); match.overlay?.trouble(m.connected ? null : 'Your opponent lost signal. You win by forfeit in', m.connected ? 0 : performance.now() + m.graceMs); if (m.connected) toast('They are back. Carry on.');
      }
      else if (m.t === 'forfeit') { match?.overlay?.trouble(null); if (match?.id === m.id) stop(m.winner, m.winner === match.side ? 'They are gone. You win by forfeit, which still counts.' : 'Forfeit.'); }
      else if (m.t === 'reported') { /* receipt; the outcome settles it */ }
      else if (m.t === 'abort') { aborted = m.id; owed = null; drop(); toast(m.reason, 'war'); if (match?.id === m.id && !match.over) { const x = match; x.over = true; x.overlay?.trouble(null); if (x.host) { x.host.freeze(false); x.host.concede(0); } else x.remote?.forceEnd(x.side ? 0 : 1); } }
      else if (m.t === 'outcome') { if (owed?.id === m.id) owed = null; if (encore?.id === m.id) drop(); if (room) room.last = m.outcome; if (match && m.outcome.elo && (you === 'host' || you === 'guest')) { const e = m.outcome.elo[you]; toast(`Rating ${fmt(e.before)} to ${fmt(e.after)}.`, e.after >= e.before ? 'economy' : 'info'); } draw(); }
      else if (m.t === 'emote') { const s = (m.from === 'guest' ? 1 : 0) as 0 | 1, army = m.from === 'guest' ? room?.guest?.army : room?.host?.army, line = army && emotes(army.faction)[m.i]; if (line) { (match?.host ?? match?.remote)?.emote(s, line); audio.sfx('bell', { vol: .3 }); } }
      else if (m.t === 'error') { if (m.fatal) { audio.sfx('error'); toast(m.reason, 'war'); if (match) stop(match.side ? 0 : 1, 'The connection is gone.'); else leave(); } else toast(m.reason, 'war'); }
    });
    sock.onState(s => {
      if (match) { match.host?.freeze(s !== 'open'); if (!match.over) match.overlay?.trouble(s === 'open' ? null : 'You lost signal. Reconnecting.'); if (s === 'open') { if (match.remote) sock.json({ t: 'sync' } satisfies Peer); } if (s === 'closed') stop(match.side ? 0 : 1, 'The connection is gone.'); }
      else if (s === 'closed' && !done) { toast(room ? 'Lost the room. Check your connection and join again.' : 'Could not reach that room. Check the code and your connection.', 'war'); leave(); }
      sentArmy = s === 'open' ? sentArmy : ''; draw();
    });
    let beats = 0; const tick = setInterval(() => {
      if (owed && ++beats % 12 === 0) sock.send({ t: 'report', ...owed }); if (goAt) draw(); const m = match; if (!m?.overlay) return; m.overlay.ping(m.host ? m.host.rtt : m.remote!.rtt); m.overlay.tick(); const s = (m.host ?? m.remote)!; m.overlay.deploy(s.deployLeft, s.ready, m.side, s.phase === 'deploy');
    }, 250); grabEsc();
    msg.set('Tuning the radio', 'Please hold'); show('army'); root.append(el);
  });
}
