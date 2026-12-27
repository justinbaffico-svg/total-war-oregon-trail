import { DurableObject } from 'cloudflare:workers';
import { REGIONS } from '../src/data/regions';
import { COUNTDOWN_MS, DEFAULT_OPTS, LOBBY_GRACE_MS, INIT_MS, MATCH_GRACE_MS, MATCH_LIFE_MS, MAX_BIN, MAX_JSON, MAX_SPECTATORS, REPORT_MS, armyProblem, cleanArmy, cleanOpts, type FromRoom, type MatchOutcome, type OpenRoom, type Role, type RoomOpts, type RoomPub, type SeatPub, type ToRoom } from '../src/net/shared';
import type { FactionId } from '../src/core/types';
import type { Rated } from './board';
import { Bucket, IP_KEY, board, denied, identify, lobby, rnd, send, shut, within, type Env, type Player } from './env';

interface Seat extends Omit<SeatPub, 'connected'> { id: string; gone: number; /** undefined = nothing said yet; null = "I cannot vouch for this ending" */ report?: 0 | 1 | null; /** battlefield is on screen */ live?: boolean; /** walked out for good after reporting; the seat empties once the match is settled */ left?: boolean; /** ran out of time while the other side was also away */ out?: boolean }
/** Who is actually fighting, fixed at the starting gun. Settlement reads this, never the seats. */
interface Duel { host: { id: string; faction: FactionId | null }; guest: { id: string; faction: FactionId | null }; ranked: boolean }
interface State {
  code: string; ranked: boolean; public: boolean; phase: RoomPub['phase']; opts: RoomOpts; seed: number; rev: number; match: number; matchId: string; duel: Duel | null; /** a decided match whose rating is still being written */ verdict: { winner: 0 | 1 | null; reason: MatchOutcome['reason']; tries: number } | null; last: MatchOutcome | null;
  host: Seat | null; guest: Seat | null; reserved: string[]; born: number; touched: number;
  /** due times (epoch ms) keyed by purpose; one alarm serves them all */ timers: Record<string, number>;
}
interface Att { id?: string; spec?: boolean; at: number; ip?: string; /** identity claimed by the first hello; a socket never changes hands */ claim?: string }
const IDLE_MS = 15 * 60e3, BEAT_MS = 2 * 60e3, HELLO_MS = 10e3;
type SeatKey = 'host' | 'guest';
const other = (k: SeatKey): SeatKey => k === 'host' ? 'guest' : 'host';

/** Two players, up to eight spectators, one relay. The host's browser runs the battle; this only carries and referees. */
export class Room extends DurableObject<Env> {
  private s: State | null = null; private buckets = new WeakMap<WebSocket, { msg: Bucket; bytes: Bucket; host: boolean }>(); private queue: Promise<unknown> = Promise.resolve();
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { this.s = await ctx.storage.get<State>('s') ?? null; });
  }
  /**
   * Everything that changes the room runs one at a time, start to finish. Without this, any await (a rating being written,
   * papers being checked) lets another message in to change seats underneath it.
   */
  private turn<T>(f: () => Promise<T>): Promise<T> { const p = this.queue.then(f, f); this.queue = p.catch(e => { console.error('room', this.s?.code, e); }); return p; }
  /** Claims the code. False if somebody is already using it. */
  async init(o: { code: string; ranked: boolean; public: boolean; hostId: string; guestId: string | null }): Promise<boolean> {
    if (this.s) return false; const now = Date.now(), opts = { ...DEFAULT_OPTS };
    if (o.ranked) { opts.region = REGIONS[Math.floor(rnd() * REGIONS.length)].id; opts.hour = 7 + Math.floor(rnd() * 12); }
    this.s = { code: o.code, ranked: o.ranked, public: o.public, phase: 'lobby', opts, seed: Math.floor(rnd() * 2 ** 31), rev: 1, match: 1, matchId: crypto.randomUUID(), duel: null, verdict: null, last: null, host: null, guest: null, reserved: o.guestId ? [o.hostId, o.guestId] : [o.hostId], born: now, touched: now, timers: { idle: now + IDLE_MS } };
    if (o.ranked) this.s.timers.noshow = now + 45e3;
    await this.save(); return true;
  }
  private async save() {
    const s = this.s; if (!s) return; await this.ctx.storage.put('s', s);
    const due = Object.values(s.timers); if (due.length) await this.ctx.storage.setAlarm(Math.max(Date.now() + 5, Math.min(...due))); else await this.ctx.storage.deleteAlarm();
  }
  private async destroy(why: string) {
    const s = this.s; this.s = null; for (const w of this.ctx.getWebSockets()) { send(w, { t: 'error', reason: why, fatal: true } satisfies FromRoom); shut(w, 4410, 'Room closed'); }
    await this.ctx.storage.deleteAll(); await this.ctx.storage.deleteAlarm(); if (s) await lobby(this.env).report(s.code, false, 0, {} as OpenRoom).catch(() => {});
  }

  /* ── sockets ── */
  private att(ws: WebSocket) { return (ws.deserializeAttachment() ?? { at: 0 }) as Att; }
  private live() { return this.ctx.getWebSockets().filter(w => w.readyState === 1); }
  private role(a: Att): Role | null { const s = this.s; if (!s || !a.id) return null; if (a.spec) return 'spec'; return s.host?.id === a.id ? 'host' : s.guest?.id === a.id ? 'guest' : null; }
  private sock(k: SeatKey) { const id = this.s?.[k]?.id; return id ? this.live().find(w => { const a = this.att(w); return a.id === id && !a.spec; }) : undefined; }
  private pub(): RoomPub {
    const s = this.s!, seat = (k: SeatKey): SeatPub | null => { const p = s[k]; return p && { name: p.name, elo: p.elo, army: p.army, ready: p.ready, connected: !p.gone }; };
    return { code: s.code, ranked: s.ranked, public: s.public, phase: s.phase, opts: s.opts, rev: s.rev, seed: s.seed, match: s.match, id: s.matchId, host: seat('host'), guest: seat('guest'), spectators: this.live().filter(w => this.att(w).spec).length, last: s.last };
  }
  private all(m: FromRoom, except?: WebSocket) { const j = JSON.stringify(m); for (const w of this.live()) if (w !== except && this.att(w).id) send(w, j); }
  private push() { const room = this.pub(); for (const w of this.live()) { const you = this.role(this.att(w)); if (you) send(w, { t: 'room', you, room } satisfies FromRoom); } }
  private beat() {
    const s = this.s; if (!s) return; const n = (s.host && !s.host.gone ? 1 : 0) + (s.guest && !s.guest.gone ? 1 : 0); s.timers.beat = Date.now() + BEAT_MS;
    this.ctx.waitUntil(lobby(this.env).report(s.code, s.public && !s.ranked && (s.phase === 'playing' || !s.guest), n, { code: s.code, host: s.host?.name ?? '?', elo: s.host?.elo ?? 0, faction: s.host?.army?.faction ?? null, mode: s.opts.mode, region: s.opts.region, budget: s.opts.budget, players: n, phase: s.phase }).catch(() => {}));
  }

  async fetch(req: Request): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair(); this.ctx.acceptWebSocket(server); server.serializeAttachment({ at: Date.now(), ip: req.headers.get(IP_KEY) || undefined } satisfies Att);
    if (!this.s) { send(server, { t: 'error', reason: 'No room with that code. Check it and try again.', fatal: true } satisfies FromRoom); shut(server, 4404, 'No room'); return new Response(null, { status: 101, webSocket: client }); }
    await this.turn(async () => { if (this.s) { this.s.timers.hello ??= Date.now() + HELLO_MS; await this.save(); } }); return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const s = this.s; if (!s) return shut(ws, 4404, 'No room'); const role = this.role(this.att(ws)), size = typeof data === 'string' ? data.length : data.byteLength, host = role === 'host';
    let b = this.buckets.get(ws); if (!b) this.buckets.set(ws, b = { msg: new Bucket(45, 120), bytes: new Bucket(40e3, 120e3), host: false }); if (b.host !== host) { b.host = host; b.msg.retune(host ? 60 : 45, 120); b.bytes.retune(host ? 300e3 : 40e3, host ? 600e3 : 120e3); }
    if (!b.msg.take() || !b.bytes.take(size)) { if (b.msg.strikes + b.bytes.strikes > 300) shut(ws, 1008, 'Too chatty'); return; }
    if (typeof data !== 'string') {
      if (size > MAX_BIN) return shut(ws, 1009, 'Too big'); if (s.phase !== 'playing' || size < 2) return; const kind = new Uint8Array(data, 0, 1)[0];
      if (role === 'host' && kind === 1) { for (const w of this.live()) if (w !== ws && this.att(w).id) try { w.send(data); } catch { /* gone */ } }
      else if (role === 'guest' && kind === 2 && size <= 64) { const h = this.sock('host'); if (h) try { h.send(data); } catch { /* gone */ } }
      return;
    }
    if (size > MAX_JSON) return shut(ws, 1009, 'Too big'); let m: ToRoom; try { m = JSON.parse(data); } catch { return; } if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
    if (m.t === 'hello') return this.hello(ws, m); if (!role) return;
    /* relays skip storage, and the queue, entirely */
    if (m.t === 'relay') {
      if (s.phase !== 'playing' || m.d == null || typeof m.d !== 'object') return; const out: FromRoom = { t: 'relay', from: role, d: m.d };
      if (role === 'host') this.all(out, ws); else { const h = this.sock('host'), t = (m.d as { t?: unknown }).t; if (h && (role === 'guest' || t === 'sync')) send(h, out); } return;
    }
    if (m.t === 'emote') { if (role !== 'spec' && Number.isInteger(m.i) && m.i >= 0 && m.i < 6) this.all({ t: 'emote', from: role, i: m.i }); return; }
    await this.turn(() => this.act(ws, m));
  }
  /** one player's action, alone in the room */
  private async act(ws: WebSocket, m: ToRoom) {
    const s = this.s, role = this.role(this.att(ws)); if (!s || !role) return; if (role === 'spec') { if (m.t === 'leave') shut(ws, 1000, 'Bye'); return; }
    const me = s[role]!, foe = s[other(role)]; s.touched = Date.now(); s.timers.idle = Date.now() + IDLE_MS;
    switch (m.t) {
      case 'army': { if (s.phase !== 'lobby') return; const army = cleanArmy(m.army); if (!army) return; me.army = army; me.ready = false; break; }
      case 'opts': { if (role !== 'host' || s.ranked || s.phase !== 'lobby') return; const next = cleanOpts(m.opts, s.opts); if (JSON.stringify(next) === JSON.stringify(s.opts)) break; s.opts = next; s.rev++; me.ready = false; if (foe) foe.ready = false; break; }
      case 'public': if (role !== 'host' || s.ranked) return; s.public = !!m.on; break;
      case 'ready': {
        if (s.phase === 'playing') return; const no = (reason: string) => send(ws, { t: 'error', reason } satisfies FromRoom);
        if (m.on) { const why = armyProblem(me.army, s.opts.budget); if (why) return no(why); /* agreed to a battlefield that has since changed */ if (m.rev !== s.rev) { no('The battlefield just changed. Have another look, then press Ready.'); break; } }
        me.ready = !!m.on; if (!me.ready && s.phase === 'countdown') { s.phase = 'lobby'; delete s.timers.start; }
        if (me.ready && foe?.ready && !foe.gone && !armyProblem(foe.army, s.opts.budget)) { s.phase = 'countdown'; s.timers.start = Date.now() + COUNTDOWN_MS; }
        break;
      }
      case 'live': if (s.phase !== 'playing' || m.id !== s.matchId || me.live) return; me.live = true; if (foe?.live) delete s.timers.init; return this.save();
      case 'abort': /* only while the battlefields are still going up; after that, leaving is a forfeit */ if (s.phase !== 'playing' || m.id !== s.matchId || s.verdict || me.live && foe?.live) return; return this.abort(`${me.name} could not get the battlefield up. No rating changes.`);
      case 'report': return this.report(ws, role, m);
      case 'leave': return this.leave(ws, role);
      default: return;
    }
    await this.save(); this.push(); if (s.phase === 'countdown' && s.timers.start) this.all({ t: 'countdown', ms: s.timers.start - Date.now() }); this.beat();
  }

  private async hello(ws: WebSocket, m: Extract<ToRoom, { t: 'hello' }>) {
    const deny = (reason: string, code: number) => { send(ws, { t: 'error', reason, fatal: true } satisfies FromRoom); shut(ws, code, 'Denied'); };
    const a = this.att(ws); if (typeof m.id !== 'string' || a.claim && a.claim !== m.id) return shut(ws, 4400, 'One player per line');
    /* already in: nothing to check, nothing to change */ if (a.id) { const you = this.role(a); if (you && this.s) send(ws, { t: 'room', you, room: this.pub() } satisfies FromRoom); return; } if (a.claim) return;
    ws.serializeAttachment({ ...a, claim: m.id } satisfies Att);
    const p = await identify(this.env, m.id, m.token, m.name, a.ip ?? null); if (denied(p)) return deny(p.deny, 4401); await this.turn(() => this.seat(ws, p, !!m.spec, deny));
  }
  private async seat(ws: WebSocket, p: Player, spec: boolean, deny: (reason: string, code: number) => void) {
    const s = this.s; if (!s) return deny('This room has closed.', 4404); if (ws.readyState !== 1) return;
    let role: Role | null = s.host?.id === p.id && !s.host.left ? 'host' : s.guest?.id === p.id && !s.guest.left ? 'guest' : null;
    if (!role && !spec && s.phase === 'lobby') {
      const ok = s.reserved.length < 2 || s.reserved.includes(p.id), seat: Seat = { id: p.id, name: p.name, elo: p.elo, army: null, ready: false, gone: 0 };
      if (ok && !s.host && (s.reserved[0] === p.id || s.guest)) { s.host = seat; role = 'host'; }
      else if (ok && !s.guest) { s.guest = seat; role = 'guest'; }
      if (s.ranked && s.host && s.guest) delete s.timers.noshow;
    }
    if (!role) { if (this.live().filter(w => this.att(w).spec).length >= MAX_SPECTATORS) return deny('Standing room only, and even that is taken.', 4403); role = 'spec'; }
    if (role !== 'spec') for (const w of this.live()) { const o = this.att(w); if (w !== ws && o.id === p.id && !o.spec) { w.serializeAttachment({ at: 0, claim: o.claim } satisfies Att); send(w, { t: 'error', reason: 'You opened this room somewhere else.', fatal: true } satisfies FromRoom); shut(w, 4409, 'Replaced'); } }
    ws.serializeAttachment({ ...this.att(ws), id: p.id, spec: role === 'spec' || undefined } satisfies Att);
    if (role !== 'spec') {
      const seat = s[role]!, foe = s[other(role)], was = seat.gone; seat.gone = 0; seat.name = p.name; seat.elo = p.elo; delete s.timers['gone_' + role]; if (was) this.all({ t: 'peer', role, connected: true, graceMs: 0 }, ws);
      /* back in time, with the other side's report already in: they get the usual while to answer it */
      if (s.phase === 'playing' && !s.verdict && seat.report === undefined && foe?.report !== undefined) s.timers.report ??= Date.now() + REPORT_MS;
    }
    s.timers.idle = Date.now() + IDLE_MS; await this.save(); if (role !== 'spec') { delete s[role]!.out; if (s.phase === 'playing' && s[other(role)]?.out) await this.absent(other(role)); if (!this.s) return; } this.push(); if (s.phase === 'playing' && !s.verdict) send(ws, { t: 'start', room: this.pub() } satisfies FromRoom); this.beat();
  }

  /* ── refereeing ── */
  /**
   * How a match ends:
   *   both reports in           equal: that side won. Different, or either says "cannot vouch": no decision.
   *   one report, 15 s pass     the silent side is connected: no decision. It is disconnected: wait for its 20 s to run out.
   *   20 s disconnected         if the player already reported, the report stands and nothing is forfeited. Otherwise they forfeit:
   *                             the other side's report decides, or the other side wins if it has not reported either.
   *                             Both away without a word: whoever returns first wins; if nobody does, no decision.
   *   leaving                   same as running out of time on the spot.
   *   battlefield never up      aborted, unrated. So is anything still going after 40 minutes.
   */
  private async report(ws: WebSocket, role: SeatKey, m: { id: string; winner: 0 | 1 | null }) {
    const s = this.s!; if (s.phase !== 'playing' || m.id !== s.matchId || s.verdict || (m.winner !== 0 && m.winner !== 1 && m.winner !== null)) return; const me = s[role]!, foe = s[other(role)]!;
    /* the first word counts; repeats only get the receipt again */
    if (me.report === undefined) { me.report = m.winner; if (foe.report === undefined) s.timers.report = Date.now() + REPORT_MS; await this.save(); }
    send(ws, { t: 'reported', id: s.matchId } satisfies FromRoom); if (foe.report !== undefined) { const same = foe.report === me.report && me.report !== null; await this.finish(same ? me.report : null, same ? 'agreed' : 'disputed'); }
  }
  /** `seat` is out of time or has walked out */
  private async absent(seat: SeatKey) {
    const s = this.s!, me = s[seat]!, foe = s[other(seat)]!; if (s.phase !== 'playing' || s.verdict || me.report !== undefined) return;
    if (!(me.live && foe.live)) return this.abort(`${me.name} left before the battle began. No rating changes.`);
    if (foe.report === undefined && foe.gone) { me.out = true; if (foe.out) return this.finish(null, 'disputed'); /* the other side still has time to come back and win */ return this.save(); } const winner = foe.report !== undefined ? foe.report : seat === 'host' ? 1 : 0; if (winner == null) return this.finish(null, 'disputed');
    this.all({ t: 'forfeit', id: s.matchId, winner }); await this.finish(winner, 'forfeit');
  }
  private async abort(reason: string) { const s = this.s!; if (s.phase !== 'playing' || s.verdict) return; this.all({ t: 'abort', id: s.matchId, reason }); await this.finish(null, 'aborted', reason); }
  /** decided: write it down first, then settle. A restart between the two resumes from the alarm. */
  private async finish(winner: 0 | 1 | null, reason: MatchOutcome['reason'], note?: string) {
    const s = this.s!; if (s.phase !== 'playing' || s.verdict) return; s.verdict = { winner, reason, tries: 0 }; for (const k of ['report', 'init', 'life', 'gone_host', 'gone_guest']) delete s.timers[k]; s.timers.settle = Date.now() + 5000; await this.save(); await this.settle(note);
  }
  private async settle(note?: string) {
    const s = this.s!, v = s.verdict; if (!v) return; const d = s.duel, id = s.matchId, out: MatchOutcome = { winner: v.winner == null ? null : v.winner ? 'guest' : 'host', reason: v.reason };
    if (v.winner == null) out.note = note ?? (v.reason === 'aborted' ? 'Called off. No rating changes.' : 'The two sides remember it differently. No rating changes.');
    else if (d?.ranked) {
      let r: Rated | null = null, failed = false; try { r = await within(board(this.env).rated(id, d.host.id, d.guest.id, v.winner, d.host.faction, d.guest.faction) as unknown as Promise<Rated | null>, 4000); } catch (e) { failed = true; console.error('rating', id, e); }
      /* the board answers the same match the same way twice, so asking again is safe */
      if (failed && ++v.tries < 5) { s.timers.settle = Date.now() + 2000 * v.tries; await this.save(); return; }
      if (r) { out.elo = { host: r.a, guest: r.b }; if (r.note) out.note = r.note; if (s.host?.id === d.host.id) s.host.elo = r.a.after; if (s.guest?.id === d.guest.id) s.guest.elo = r.b.after; } else out.note = 'The rating office did not answer. No rating changes.';
    }
    s.phase = 'lobby'; s.verdict = null; s.duel = null; delete s.timers.settle; s.last = out; s.match++; s.rev++; s.matchId = crypto.randomUUID(); s.seed = Math.floor(rnd() * 2 ** 31); if (s.ranked) { s.opts.region = REGIONS[Math.floor(rnd() * REGIONS.length)].id; s.opts.hour = 7 + Math.floor(rnd() * 12); }
    const left: SeatKey[] = []; for (const k of ['host', 'guest'] as const) { const p = s[k]; if (!p) continue; p.ready = false; delete p.report; delete p.live; delete p.out; if (p.left) left.push(k); else if (p.gone) s.timers['gone_' + k] = Date.now() + LOBBY_GRACE_MS; }
    await this.save(); this.all({ t: 'outcome', id, outcome: out }); this.push(); this.beat();
    /* guest first: vacating the host promotes whoever is in the guest seat */ for (const k of left.reverse()) if (this.s?.[k]?.left) await this.vacate(k);
  }

  private async vacate(k: SeatKey) {
    const s = this.s!; s[k] = null; delete s.timers['gone_' + k]; delete s.timers.start; if (s.phase === 'countdown') s.phase = 'lobby';
    /* the guest inherits the room */
    if (k === 'host' && s.guest) { s.host = s.guest; s.guest = null; s.host.ready = false; if (s.timers.gone_guest) { s.timers.gone_host = s.timers.gone_guest; delete s.timers.gone_guest; } } else if (s.host) s.host.ready = false;
    if (!s.host) return this.destroy('Everybody left. The room folded itself up.');
    s.reserved = []; if (s.ranked) { s.ranked = false; s.public = false; }
    await this.save(); this.push(); this.beat();
  }
  private async leave(ws: WebSocket, k: SeatKey) {
    const s = this.s!; ws.serializeAttachment({ at: 0, claim: this.att(ws).claim } satisfies Att); shut(ws, 1000, 'Bye'); if (s.phase !== 'playing') return this.vacate(k);
    /* the seat stays put until the match is settled, then empties */
    const me = s[k]!; me.left = true; me.gone = Date.now(); delete s.timers['gone_' + k]; await this.save(); if (me.report === undefined) await this.absent(k); if (this.s?.phase === 'playing') { this.all({ t: 'peer', role: k, connected: false, graceMs: 0 }); this.push(); this.beat(); }
  }
  async webSocketClose(ws: WebSocket, code: number) { shut(ws, code === 1005 || code === 1006 ? 1000 : code, ''); await this.turn(() => this.dropped(ws)); }
  async webSocketError(ws: WebSocket) { await this.turn(() => this.dropped(ws)); }
  private async dropped(ws: WebSocket) {
    const s = this.s, a = this.att(ws); if (!s || !a.id) return; ws.serializeAttachment({ at: 0, claim: a.claim } satisfies Att); if (a.spec) return this.push();
    const k: SeatKey | null = s.host?.id === a.id ? 'host' : s.guest?.id === a.id ? 'guest' : null; if (!k || s[k]!.left) return;
    if (this.live().some(w => w !== ws && this.att(w).id === a.id && !this.att(w).spec)) return;
    const grace = s.phase === 'playing' ? MATCH_GRACE_MS : LOBBY_GRACE_MS; s[k]!.gone = Date.now(); if (!s.verdict) s.timers['gone_' + k] = Date.now() + grace;
    if (s.phase === 'countdown') { s.phase = 'lobby'; s[k]!.ready = false; delete s.timers.start; }
    this.all({ t: 'peer', role: k, connected: false, graceMs: grace }); await this.save(); this.push(); this.beat();
  }

  async alarm() { await this.turn(() => this.ring()); }
  private async ring() {
    const now = Date.now(), order = ['settle', 'report', 'gone_host', 'gone_guest'], first = this.s; if (!first) return; const due = Object.keys(first.timers).filter(k => first.timers[k] <= now + 20).sort((x, y) => order.indexOf(y) - order.indexOf(x)); for (const k of due) delete first.timers[k];
    for (const k of due) {
      const s = this.s; if (!s) return;
      if (k === 'hello') { for (const w of this.live()) { const a = this.att(w); if (!a.id && now - a.at >= HELLO_MS - 50) shut(w, 4408, 'No hello'); } if (this.live().some(w => !this.att(w).id)) s.timers.hello = now + HELLO_MS; }
      else if (k === 'start') {
        const H = s.host, G = s.guest, ok = s.phase === 'countdown' && H?.ready && G?.ready && !armyProblem(H.army, s.opts.budget) && !armyProblem(G.army, s.opts.budget);
        if (ok) {
          s.phase = 'playing'; s.last = null; s.duel = { host: { id: H.id, faction: H.army?.faction ?? null }, guest: { id: G.id, faction: G.army?.faction ?? null }, ranked: s.ranked }; for (const p of [H, G]) { delete p.report; delete p.live; delete p.out; } s.timers.init = now + INIT_MS; s.timers.life = now + MATCH_LIFE_MS;
          await this.save(); this.push(); this.all({ t: 'start', room: this.pub() }); this.beat();
        } else if (s.phase === 'countdown') { s.phase = 'lobby'; this.push(); }
      }
      else if (k === 'gone_host' || k === 'gone_guest') { const seat = k.slice(5) as SeatKey; if (!s[seat]?.gone) continue; if (s.phase === 'playing') await this.absent(seat); else await this.vacate(seat); }
      else if (k === 'report') {
        if (s.phase !== 'playing' || s.verdict) continue; const quiet = (['host', 'guest'] as const).find(x => s[x]?.report === undefined); if (!quiet) continue;
        /* a disconnected player still has their grace; that deadline decides, not this one */ if (s[quiet]?.gone && s.timers['gone_' + quiet]) continue; await this.finish(null, 'disputed');
      }
      else if (k === 'settle') await this.settle();
      else if (k === 'init') await this.abort('The battlefield never arrived. No rating changes.');
      else if (k === 'life') await this.abort('Forty minutes is enough. Both armies have been asked to go home.');
      else if (k === 'noshow') { if (!s.host || !s.guest) return this.destroy('Your opponent never showed up. No rating was harmed.'); }
      else if (k === 'idle') { if (s.phase === 'playing') s.timers.idle = now + IDLE_MS; else return this.destroy('This room sat empty so long the raccoons moved in.'); }
      else if (k === 'beat') this.beat();
    }
    if (this.s) { if (!this.live().length && !this.s.host && !this.s.guest && now - this.s.born > 60e3) return this.destroy('Nobody came.'); await this.save(); }
  }
}
