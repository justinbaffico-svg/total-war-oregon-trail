import type { Engine } from '@/core/engine';
import { fmt } from '@/core/dom';
import type { AudioApi, BattleResult, BattleSetup, BattleSimApi, BattleViewApi } from '@/core/types';
import { REGION } from '@/data/regions';
import type { LobbySocket, Net } from '@/net/client';
import { cleanCode, type OpenRoom } from '@/net/shared';
import { board, btn, h, ico, pushEsc, toast } from '@/ui/common';
import { showLeaderboards } from './leaderboards';
import { crestBox, describeOpts, plate, ratingShield, screen, vms } from './parts';
import { runRoom } from './room';

export interface OnlineShell { engine: Engine; audio: AudioApi; net: Net; /** room code from a share link */ join?: string; runBattle(sim: BattleSimApi, setup: BattleSetup, opts?: { /** called off: no results page */ voided?: () => boolean; onView?: (v: BattleViewApi) => void }): Promise<BattleResult | null> }

/** Resolves when the player goes back to the title. */
export async function showOnlineMenu(root: HTMLElement, g: OnlineShell): Promise<void> {
  let code = g.join ? cleanCode(g.join) : null; if (g.join && !code) toast('That share link has a typo in it. Room codes are four letters.', 'war');
  for (;;) { if (code) { await runRoom(root, g, code); code = null; } const next = await rest(root, g); if (!next) return; code = next; }
}
/** The rest area: pick a way in. Resolves with a room code, or null for back. */
function rest(root: HTMLElement, g: OnlineShell): Promise<string | null> {
  return new Promise(res => {
    const { net, audio } = g; let lobby: LobbySocket | null = null, done = false, found = false, since = 0, stats = { online: net.population, queue: 0 }, rooms: OpenRoom[] = [], state: 'connecting' | 'open' | 'lost' | 'closed' = 'connecting', busy = false, held = '';
    const end = (v: string | null) => { if (done) return; done = true; clearInterval(tick); off(); lobby?.close(); lobby = null; el.remove(); res(v); };
    const msg = vms(), call = plate(net.callsign, 'Change callsign', () => rename()); call.classList.add('call');
    const codeIn = h('input.lplate-in', { maxlength: 5, placeholder: 'ABCD', 'aria-label': 'Room code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go', oninput: () => { codeIn.value = codeIn.value.toUpperCase().replace(/[^A-Z]/g, ''); joinB.disabled = codeIn.value.length < 4; } }) as HTMLInputElement;
    const joinB = btn('Join', () => join(codeIn.value), { cls: 'btn-sm' }) as HTMLButtonElement; joinB.disabled = true;
    const join = (raw: string) => { const c = cleanCode(raw); if (!c) { audio.sfx('error'); toast('Room codes are four or five letters, and never use I, L, O, Q, U or V.', 'war'); return; } audio.sfx('open'); end(c); };
    const quick = h('button.exit.big', { type: 'button', onclick: () => search(!since) }), qBody = h('span.exit-b'), shield = h('span.exit-s'); quick.append(shield, qBody);
    const make = h('div.exit', null, h('h2', null, 'Create a room'), h('p', null, 'Get a code to send to a rival.'), h('div.exit-act', null, btn('Private', () => create(false), { icon: 'lock', cls: 'btn-sm' }), btn('Public', () => create(true), { icon: 'globe', cls: 'btn-sm' })));
    const enter = h('form.exit', { onsubmit: (e: Event) => { e.preventDefault(); join(codeIn.value); } }, h('h2', null, 'Join by code'), h('p', null, 'Type the plate you were given.'), h('div.exit-act', null, codeIn, joinB));
    const list = h('div.rooms'), record = h('div.rec');
    const el = screen('rest', h('header.onl-head', null, btn('Back', () => { audio.sfx('close'); end(null); }, { icon: 'chevron', cls: 'back' }), h('h1.t-sign', null, 'Play online'), h('span.spacer'), call),
      h('div.gantry', null, h('i.truss'), h('i.leg.l'), h('i.leg.r'), h('div.signs', null, quick, make, enter)), msg.el,
      h('div.rest-low', null, h('section.sign.rooms-b', null, h('header', null, h('h2.t-sign', null, 'Open rooms'), h('span.t-soft', null, 'First to arrive plays')), h('div.paper', null, list)), h('section.sign.rec-b', null, record)));
    async function create(pub: boolean) { if (busy) return; busy = true; audio.sfx('click'); const r = await net.createRoom(pub); busy = false; if (done) return; if (r.ok && r.code) end(r.code); else { audio.sfx('error'); toast(r.reason ?? 'Could not create a room. Try again.', 'war'); } }
    function search(on: boolean) { if (on && (state !== 'open' || !lobby)) { audio.sfx('error'); toast('Not connected yet. Give it a moment.', 'war'); return; } audio.sfx(on ? 'horn' : 'close', { vol: .5 }); since = on ? performance.now() : 0; if (on) lobby?.queue(); else lobby?.dequeue(); drawSign(); draw(); }
    function drawSign() {
      const p = net.profile, key = `${since > 0}${p?.elo}`; if (key === held) return; held = key; quick.classList.toggle('on', since > 0); shield.replaceChildren(ratingShield(p?.elo ?? 1000));
      qBody.replaceChildren(h('b', null, since ? 'Searching' : 'Quick match'), h('span', null, since ? 'Tap to stop looking' : 'Rated, one on one')); quick.setAttribute('aria-pressed', String(since > 0));
      record.replaceChildren(h('h2.t-sign', null, 'Your record'), h('p.rec-n', null, p && p.w + p.l ? `${fmt(p.w)} won, ${fmt(p.l)} lost` : 'No rated battles yet'), btn('Leaderboards', () => { audio.sfx('click'); void showLeaderboards(root, net, audio, 'elo'); }, { icon: 'trophy', cls: 'btn-block' }));
    }
    function draw() {
      if (found) return;
      const s = since ? Math.floor((performance.now() - since) / 1000) : 0, n = Math.max(1, stats.online), others = Math.max(0, stats.queue - 1);
      if (state === 'closed') msg.set('No signal', 'Online play is closed'); else if (state !== 'open') msg.set('Tuning the radio', 'Please hold');
      else if (since) msg.set(`Searching ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, s > 90 ? 'Quiet out there tonight' : others ? `${others} other${others === 1 ? '' : 's'} looking` : s > 24 ? 'Will fight absolutely anyone' : 'Checking the other lanes');
      else msg.set(`${fmt(n)} driver${n === 1 ? '' : 's'} on the road`, stats.queue ? `${stats.queue} looking for a fight` : 'Expect delays');
    }
    function drawRooms() {
      list.replaceChildren(rooms.length ? h('ul', null, rooms.map(r => h('li', null, h('button.rm', { type: 'button', onclick: () => { audio.sfx('open'); end(r.code); } }, r.faction ? crestBox(r.faction) : h('span.cbox.none', null, ico('wagon')), h('span', null, h('b', null, r.host), h('small', null, `${describeOpts({ mode: r.mode, walls: 2 } as never)} at ${REGION[r.region]?.name ?? 'an undisclosed location'}, ${fmt(r.budget)} scrip`)), h('span.rm-go', null, r.phase === 'playing' ? 'Watch' : 'Join')))))
        : h('div.rooms-none', null, h('p.t-head', null, state === 'closed' ? 'Could not reach the server.' : state === 'open' ? 'No open rooms right now.' : 'Looking for rooms.'), h('p.t-soft', null, state === 'closed' ? 'Check your connection. Custom battles still work without one.' : state !== 'open' ? 'Still connecting.' : 'Open one yourself and somebody may wander in.'), state === 'closed' ? btn('Try again', () => { state = 'connecting'; connect(); draw(); drawRooms(); }) : null));
    }
    function rename() {
      const input = h('input.field', { value: net.callsign, maxlength: 20, 'aria-label': 'Callsign', autocomplete: 'off', spellcheck: 'false' }) as HTMLInputElement, bad = h('p.bad', { role: 'alert' });
      const save = async () => { const r = await net.rename(input.value); if (!r.ok) { audio.sfx('error'); bad.textContent = r.reason ?? ''; input.focus(); return; } audio.sfx('coin'); b.close(); call.querySelector('.lplate-code')!.textContent = net.callsign; drawSign(); };
      const b = board(root, { title: 'Your callsign', cls: 'narrow', modal: true, audio, body: h('form', { onsubmit: (e: Event) => { e.preventDefault(); void save(); } }, h('p.lead', null, 'This is what your opponents will tell their therapists.'), input, bad), foot: btn('Save callsign', () => void save(), { cls: 'btn-primary' }) }); input.focus(); input.select();
    }
    function connect() {
      lobby?.close(); lobby = net.lobby(); lobby.onState(s => { state = s; if (found) return; if (s !== 'open' && since) { since = 0; drawSign(); } draw(); drawRooms(); });
      lobby.on(m => {
        if (m.t === 'stats') { stats = m; const same = JSON.stringify(rooms) === JSON.stringify(m.rooms); rooms = m.rooms; draw(); if (!same) drawRooms(); }
        else if (m.t === 'match') { audio.sfx('horn'); found = true; msg.set('Opponent found', `${m.opponent}, ${m.elo}`); const c = m.code; setTimeout(() => end(c), 900); since = 0; }
        else if (m.t === 'error') { since = 0; drawSign(); draw(); toast(m.reason, 'war'); }
      });
    }
    connect(); const tick = setInterval(draw, 500), off = pushEsc(() => { audio.sfx('close'); if (since) search(false); else end(null); });
    drawSign(); draw(); drawRooms(); root.append(el); void net.refresh().then(() => { if (!done) drawSign(); });
  });
}
