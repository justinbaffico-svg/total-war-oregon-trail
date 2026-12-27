import { DurableObject } from 'cloudflare:workers';
import { REGIONS } from '../src/data/regions';
import { COUNTDOWN_MS, DEFAULT_OPTS, LOBBY_GRACE_MS, MATCH_GRACE_MS, MAX_BIN, MAX_JSON, MAX_SPECTATORS, REPORT_MS, armyProblem, cleanArmy, cleanOpts, type FromRoom, type MatchOutcome, type OpenRoom, type Role, type RoomOpts, type RoomPub, type SeatPub, type ToRoom } from '../src/net/shared';
import { Bucket, board, lobby, rnd, send, shut, type Env } from './env';

interface Seat extends Omit<SeatPub, 'connected'> { id: string; gone: number; report: 0 | 1 | null }
interface State {
  code: string; ranked: boolean; public: boolean; phase: RoomPub['phase']; opts: RoomOpts; seed: number; match: number; matchId: string; last: MatchOutcome | null;
  host: Seat | null; guest: Seat | null; reserved: string[]; born: number; touched: number;
  /** due times (epoch ms) keyed by purpose; one alarm serves them all */ timers: Record<string, number>;
}
interface Att { id?: string; spec?: boolean; at: number }
const IDLE_MS = 15 * 60e3, BEAT_MS = 2 * 60e3, HELLO_MS = 10e3;
type SeatKey = 'host' | 'guest';
const other = (k: SeatKey): SeatKey => k === 'host' ? 'guest' : 'host';

/** Two players, up to eight spectators, one relay. The host's browser runs the battle; this only carries and referees. */
export class Room extends DurableObject<Env> {
  private s: State | null = null; private buckets = new WeakMap<WebSocket, { msg: Bucket; bytes: Bucket }>();
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { this.s = await ctx.storage.get<State>('s') ?? null; });
  }
  /** Claims the code. False if somebody is already using it. */
  async init(o: { code: string; ranked: boolean; public: boolean; hostId: string; guestId: string | null }): Promise<boolean> {
    if (this.s) return false; const now = Date.now(), opts = { ...DEFAULT_OPTS };
    if (o.ranked) { opts.region = REGIONS[Math.floor(rnd() * REGIONS.length)].id; opts.hour = 7 + Math.floor(rnd() * 12); }
    this.s = { code: o.code, ranked: o.ranked, public: o.public, phase: 'lobby', opts, seed: Math.floor(rnd() * 2 ** 31), match: 1, matchId: crypto.randomUUID(), last: null, host: null, guest: null, reserved: o.guestId ? [o.hostId, o.guestId] : [o.hostId], born: now, touched: now, timers: { idle: now + IDLE_MS } };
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
    return { code: s.code, ranked: s.ranked, public: s.public, phase: s.phase, opts: s.opts, seed: s.seed, match: s.match, host: seat('host'), guest: seat('guest'), spectators: this.live().filter(w => this.att(w).spec).length, last: s.last };
  }
  private all(m: FromRoom, except?: WebSocket) { const j = JSON.stringify(m); for (const w of this.live()) if (w !== except && this.att(w).id) send(w, j); }
  private push() { const room = this.pub(); for (const w of this.live()) { const you = this.role(this.att(w)); if (you) send(w, { t: 'room', you, room } satisfies FromRoom); } }
  private beat() {
    const s = this.s; if (!s) return; const n = (s.host && !s.host.gone ? 1 : 0) + (s.guest && !s.guest.gone ? 1 : 0); s.timers.beat = Date.now() + BEAT_MS;
    this.ctx.waitUntil(lobby(this.env).report(s.code, s.public && !s.ranked && (s.phase === 'playing' || !s.guest), n, { code: s.code, host: s.host?.name ?? '?', elo: s.host?.elo ?? 0, faction: s.host?.army?.faction ?? null, mode: s.opts.mode, region: s.opts.region, budget: s.opts.budget, players: n, phase: s.phase }).catch(() => {}));
  }

  async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair(); this.ctx.acceptWebSocket(server); server.serializeAttachment({ at: Date.now() } satisfies Att);
    if (!this.s) { send(server, { t: 'error', reason: 'No room with that code. Check it and try again.', fatal: true } satisfies FromRoom); shut(server, 4404, 'No room'); return new Response(null, { status: 101, webSocket: client }); }
    this.s.timers.hello = Date.now() + HELLO_MS; await this.save(); return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const s = this.s; if (!s) return shut(ws, 4404, 'No room'); const a = this.att(ws), role = this.role(a), size = typeof data === 'string' ? data.length : data.byteLength;
    let b = this.buckets.get(ws); if (!b) this.buckets.set(ws, b = { msg: new Bucket(role === 'host' ? 60 : 45, 120), bytes: new Bucket(role === 'host' ? 300e3 : 40e3, role === 'host' ? 600e3 : 120e3) });
    if (!b.msg.take() || !b.bytes.take(size)) { if (b.msg.strikes + b.bytes.strikes > 300) shut(ws, 1008, 'Too chatty'); return; }
    if (typeof data !== 'string') {
      if (size > MAX_BIN) return shut(ws, 1009, 'Too big'); if (s.phase !== 'playing' || size < 2) return; const kind = new Uint8Array(data, 0, 1)[0];
      if (role === 'host' && kind === 1) { for (const w of this.live()) if (w !== ws && this.att(w).id) try { w.send(data); } catch { /* gone */ } }
      else if (role === 'guest' && kind === 2 && size <= 64) { const h = this.sock('host'); if (h) try { h.send(data); } catch { /* gone */ } }
      return;
    }
    if (size > MAX_JSON) return shut(ws, 1009, 'Too big'); let m: ToRoom; try { m = JSON.parse(data); } catch { return; } if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
    if (m.t === 'hello') return this.hello(ws, m); if (!role) return;
    /* relays skip storage entirely */
    if (m.t === 'relay') {
      if (s.phase !== 'playing' || m.d == null || typeof m.d !== 'object') return; const out: FromRoom = { t: 'relay', from: role, d: m.d };
      if (role === 'host') this.all(out, ws); else { const h = this.sock('host'), t = (m.d as { t?: unknown }).t; if (h && (role === 'guest' || t === 'sync')) send(h, out); } return;
    }
    if (role === 'spec') { if (m.t === 'leave') shut(ws, 1000, 'Bye'); return; }
    const me = s[role]!, foe = s[other(role)]; s.touched = Date.now(); s.timers.idle = Date.now() + IDLE_MS;
    switch (m.t) {
      case 'army': { if (s.phase !== 'lobby') return; const army = cleanArmy(m.army); if (!army) return; me.army = army; me.ready = false; break; }
      case 'opts': if (role !== 'host' || s.ranked || s.phase !== 'lobby') return; s.opts = cleanOpts(m.opts, s.opts); me.ready = false; if (foe) foe.ready = false; break;
      case 'public': if (role !== 'host' || s.ranked) return; s.public = !!m.on; break;
      case 'ready': {
        if (s.phase === 'playing') return; if (m.on) { const why = armyProblem(me.army, s.opts.budget); if (why) { send(ws, { t: 'error', reason: why } satisfies FromRoom); return; } }
        me.ready = !!m.on; if (!me.ready && s.phase === 'countdown') { s.phase = 'lobby'; delete s.timers.start; }
        if (me.ready && foe?.ready && !foe.gone && !armyProblem(foe.army, s.opts.budget)) { s.phase = 'countdown'; s.timers.start = Date.now() + COUNTDOWN_MS; }
        break;
      }
      case 'emote': if (Number.isInteger(m.i) && m.i >= 0 && m.i < 6) this.all({ t: 'emote', from: role, i: m.i }); return;
      case 'report': return this.report(role, m);
      case 'leave': return this.leave(ws, role);
      default: return;
    }
    await this.save(); this.push(); if (s.phase === 'countdown' && s.timers.start) this.all({ t: 'countdown', ms: s.timers.start - Date.now() }); this.beat();
  }

  private async hello(ws: WebSocket, m: Extract<ToRoom, { t: 'hello' }>) {
    const p = await board(this.env).auth(m.id, m.token, m.name), s = this.s; if (!s) return shut(ws, 4404, 'No room');
    const deny = (reason: string, code: number) => { send(ws, { t: 'error', reason, fatal: true } satisfies FromRoom); shut(ws, code, 'Denied'); };
    if (!p) return deny('Your papers are not in order.', 4401);
    let role: Role | null = s.host?.id === p.id ? 'host' : s.guest?.id === p.id ? 'guest' : null;
    if (!role && !m.spec && s.phase === 'lobby') {
      const ok = s.reserved.length < 2 || s.reserved.includes(p.id), seat: Seat = { id: p.id, name: p.name, elo: p.elo, army: null, ready: false, gone: 0, report: null };
      if (ok && !s.host && (s.reserved[0] === p.id || s.guest)) { s.host = seat; role = 'host'; }
      else if (ok && !s.guest) { s.guest = seat; role = 'guest'; }
      if (s.ranked && s.host && s.guest) delete s.timers.noshow;
    }
    if (!role) { if (this.live().filter(w => this.att(w).spec).length >= MAX_SPECTATORS) return deny('Standing room only, and even that is taken.', 4403); role = 'spec'; }
    if (role !== 'spec') for (const w of this.live()) { const o = this.att(w); if (w !== ws && o.id === p.id && !o.spec) { w.serializeAttachment({ at: 0 } satisfies Att); send(w, { t: 'error', reason: 'You opened this room somewhere else.', fatal: true } satisfies FromRoom); shut(w, 4409, 'Replaced'); } }
    ws.serializeAttachment({ id: p.id, spec: role === 'spec' || undefined, at: Date.now() } satisfies Att); this.buckets.delete(ws);
    if (role !== 'spec') { const seat = s[role]!, was = seat.gone; seat.gone = 0; seat.name = p.name; seat.elo = p.elo; delete s.timers['gone_' + role]; if (was) this.all({ t: 'peer', role, connected: true, graceMs: 0 }, ws); }
    s.timers.idle = Date.now() + IDLE_MS; await this.save(); this.push(); if (s.phase === 'playing') send(ws, { t: 'start', room: this.pub() } satisfies FromRoom); this.beat();
  }

  private async report(role: SeatKey, m: { match: number; winner: 0 | 1 }) {
    const s = this.s!; if (s.phase !== 'playing' || m.match !== s.match || (m.winner !== 0 && m.winner !== 1)) return; const me = s[role]!, foe = s[other(role)]; me.report = m.winner;
    if (foe && foe.report != null) return this.finish(foe.report === me.report ? me.report : null, foe.report === me.report ? 'agreed' : 'disputed');
    s.timers.report = Date.now() + REPORT_MS; await this.save();
  }
  private async finish(winner: 0 | 1 | null, reason: MatchOutcome['reason']) {
    const s = this.s!; if (s.phase !== 'playing') return; const out: MatchOutcome = { winner: winner == null ? null : winner ? 'guest' : 'host', reason }, match = s.match;
    /* leave 'playing' before awaiting so a second report cannot finish twice */
    s.phase = 'lobby'; for (const k of ['report', 'gone_host', 'gone_guest']) delete s.timers[k];
    if (winner == null) out.note = 'The two sides remember it differently. No rating changes.';
    else if (s.ranked && s.host && s.guest) { const r = await board(this.env).rated(s.matchId, s.host.id, s.guest.id, winner, s.host.army?.faction ?? null, s.guest.army?.faction ?? null).catch(() => null); if (r) { out.elo = { host: r.a, guest: r.b }; if (r.note) out.note = r.note; s.host.elo = r.a.after; s.guest.elo = r.b.after; } }
    s.last = out; s.match++; s.matchId = crypto.randomUUID(); s.seed = Math.floor(rnd() * 2 ** 31); if (s.ranked) { s.opts.region = REGIONS[Math.floor(rnd() * REGIONS.length)].id; s.opts.hour = 7 + Math.floor(rnd() * 12); }
    for (const k of ['host', 'guest'] as const) { const p = s[k]; if (p) { p.ready = false; p.report = null; if (p.gone) s.timers['gone_' + k] = Date.now() + LOBBY_GRACE_MS; } }
    await this.save(); this.all({ t: 'outcome', match, outcome: out }); this.push(); this.beat();
  }
  private async forfeit(loser: SeatKey) { const s = this.s!, winner = loser === 'host' ? 1 : 0; this.all({ t: 'forfeit', match: s.match, winner }); await this.finish(winner, 'forfeit'); }

  private async vacate(k: SeatKey) {
    const s = this.s!; s[k] = null; delete s.timers['gone_' + k]; delete s.timers.start; if (s.phase === 'countdown') s.phase = 'lobby';
    /* the guest inherits the room */
    if (k === 'host' && s.guest) { s.host = s.guest; s.guest = null; s.host.ready = false; if (s.timers.gone_guest) { s.timers.gone_host = s.timers.gone_guest; delete s.timers.gone_guest; } } else if (s.host) s.host.ready = false;
    if (!s.host) return this.destroy('Everybody left. The room folded itself up.');
    s.reserved = []; if (s.ranked) { s.ranked = false; s.public = false; }
    await this.save(); this.push(); this.beat();
  }
  private async leave(ws: WebSocket, k: SeatKey) {
    ws.serializeAttachment({ at: 0 } satisfies Att); shut(ws, 1000, 'Bye'); if (this.s?.phase === 'playing') await this.forfeit(k); if (this.s?.[k]) await this.vacate(k);
  }
  async webSocketClose(ws: WebSocket, code: number) { shut(ws, code === 1005 || code === 1006 ? 1000 : code, ''); await this.dropped(ws); }
  async webSocketError(ws: WebSocket) { await this.dropped(ws); }
  private async dropped(ws: WebSocket) {
    const s = this.s, a = this.att(ws); if (!s || !a.id) return; ws.serializeAttachment({ at: 0 } satisfies Att); if (a.spec) return this.push();
    const k: SeatKey | null = s.host?.id === a.id ? 'host' : s.guest?.id === a.id ? 'guest' : null; if (!k) return;
    if (this.live().some(w => w !== ws && this.att(w).id === a.id && !this.att(w).spec)) return;
    const grace = s.phase === 'playing' ? MATCH_GRACE_MS : LOBBY_GRACE_MS; s[k]!.gone = Date.now(); s.timers['gone_' + k] = Date.now() + grace;
    if (s.phase === 'countdown') { s.phase = 'lobby'; s[k]!.ready = false; delete s.timers.start; }
    this.all({ t: 'peer', role: k, connected: false, graceMs: grace }); await this.save(); this.push(); this.beat();
  }

  async alarm() {
    const s = this.s; if (!s) return; const now = Date.now(), due = Object.keys(s.timers).filter(k => s.timers[k] <= now + 20); for (const k of due) delete s.timers[k];
    for (const k of due) {
      if (!this.s) return;
      if (k === 'hello') { for (const w of this.live()) { const a = this.att(w); if (!a.id && now - a.at >= HELLO_MS - 50) shut(w, 4408, 'No hello'); } if (this.live().some(w => !this.att(w).id)) s.timers.hello = now + HELLO_MS; }
      else if (k === 'start') {
        const ok = s.phase === 'countdown' && s.host?.ready && s.guest?.ready && !armyProblem(s.host.army, s.opts.budget) && !armyProblem(s.guest.army, s.opts.budget);
        if (ok) { s.phase = 'playing'; s.last = null; s.host!.report = s.guest!.report = null; await this.save(); this.push(); this.all({ t: 'start', room: this.pub() }); this.beat(); } else if (s.phase === 'countdown') { s.phase = 'lobby'; this.push(); }
      }
      else if (k === 'gone_host' || k === 'gone_guest') {
        const seat = k.slice(5) as SeatKey; if (!s[seat]?.gone) continue;
        if (s.phase === 'playing') { if (s[other(seat)]?.gone) { await this.finish(null, 'disputed'); } else await this.forfeit(seat); } else await this.vacate(seat);
      }
      else if (k === 'report') {
        if (s.phase !== 'playing') continue; const r = (['host', 'guest'] as const).find(x => s[x]?.report != null); if (!r) continue; const o = other(r);
        /* one side vanished after the battle: its opponent's word stands. Otherwise silence is not agreement. */
        if (s[o]?.gone) await this.finish(s[r]!.report, 'agreed'); else await this.finish(null, 'disputed');
      }
      else if (k === 'noshow') { if (!s.host || !s.guest) return this.destroy('Your opponent never showed up. No rating was harmed.'); }
      else if (k === 'idle') { if (s.phase === 'playing' && this.live().length) s.timers.idle = now + IDLE_MS; else return this.destroy('This room sat empty so long the raccoons moved in.'); }
      else if (k === 'beat') this.beat();
    }
    if (this.s) { if (!this.live().length && !s.host && !s.guest && now - s.born > 60e3) return this.destroy('Nobody came.'); await this.save(); }
  }
}
