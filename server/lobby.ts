import { DurableObject } from 'cloudflare:workers';
import { matchWindow, makeCode, type OpenRoom, type ToLobby } from '../src/net/shared';
import { Bucket, IP_KEY, denied, identify, rnd, room, send, shut, type Env } from './env';

interface Att { id?: string; name?: string; elo?: number; /** queued since */ q?: number; at: number; /** hashed address */ ip?: string; /** identity claimed by the first hello; a socket never changes hands */ claim?: string }
const ROOM_TTL = 6 * 60e3, HELLO_MS = 10e3, PUSH_MS = 2000, PER_IP = 24;

/** Quick-match queue, public room list and the online count. One global instance named "main". */
export class Lobby extends DurableObject<Env> {
  private sql: SqlStorage; private buckets = new WeakMap<WebSocket, Bucket>(); private lastPush = 0; /** true after a restart, because nobody remembers whether news was pending */ private dirty = true; private sent = ''; private pairing = false;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env); this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY, public INTEGER NOT NULL, players INTEGER NOT NULL, info TEXT NOT NULL, at INTEGER NOT NULL)');
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  private att(ws: WebSocket) { return (ws.deserializeAttachment() ?? { at: 0 }) as Att; }
  private socks() { return this.ctx.getWebSockets().filter(w => w.readyState === 1); }
  private stats() {
    const now = Date.now(); this.sql.exec('DELETE FROM rooms WHERE at < ?', now - ROOM_TTL);
    const ids = new Set<string>(); let queue = 0; for (const w of this.socks()) { const a = this.att(w); if (a.id) { ids.add(a.id); if (a.q) queue++; } }
    const playing = this.sql.exec<{ n: number | null }>('SELECT SUM(players) AS n FROM rooms').one().n ?? 0;
    const rooms = this.sql.exec<{ info: string }>('SELECT info FROM rooms WHERE public = 1 ORDER BY at DESC LIMIT 30').toArray().map(r => JSON.parse(r.info) as OpenRoom);
    return { online: ids.size + playing, queue, rooms };
  }
  health() { const s = this.stats(); return { ok: true, online: s.online, queue: s.queue, rooms: s.rooms.length }; }
  list() { return this.stats().rooms; }
  /** Rooms report themselves on every change and every couple of minutes; silence means gone. */
  report(code: string, isPublic: boolean, players: number, info: OpenRoom) {
    if (players <= 0) this.sql.exec('DELETE FROM rooms WHERE code = ?', code);
    else this.sql.exec('INSERT OR REPLACE INTO rooms(code, public, players, info, at) VALUES(?, ?, ?, ?, ?)', code, isPublic ? 1 : 0, players, JSON.stringify(info), Date.now());
    this.push();
  }
  /** at most one broadcast every two seconds, and none when nothing changed */
  private push() {
    const wait = this.lastPush + PUSH_MS - Date.now(); if (wait > 0) { this.dirty = true; void this.arm(wait); return; } this.dirty = false; this.lastPush = Date.now();
    const m = JSON.stringify({ t: 'stats', ...this.stats() }); if (m === this.sent) return; this.sent = m; for (const w of this.socks()) if (this.att(w).id) send(w, m);
  }
  private async arm(ms: number) { const at = Date.now() + ms, cur = await this.ctx.storage.getAlarm(); if (cur == null || cur > at) await this.ctx.storage.setAlarm(at); }

  async fetch(req: Request): Promise<Response> {
    const ip = req.headers.get(IP_KEY) || 'none'; if (this.ctx.getWebSockets().length > 2000 || ip !== 'local' && this.ctx.getWebSockets('ip:' + ip).length >= PER_IP) return new Response('The lobby is full.', { status: 503 });
    const { 0: client, 1: server } = new WebSocketPair(); this.ctx.acceptWebSocket(server, ['ip:' + ip]); server.serializeAttachment({ at: Date.now(), ip } satisfies Att); await this.arm(HELLO_MS + 500);
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    let b = this.buckets.get(ws); if (!b) this.buckets.set(ws, b = new Bucket(4, 12)); if (!b.take()) { if (b.strikes > 40) shut(ws, 1008, 'Too chatty'); return; }
    if (typeof data !== 'string' || data.length > 1024) return shut(ws, 1009, 'Too big');
    let m: ToLobby; try { m = JSON.parse(data); } catch { return; } if (!m || typeof m !== 'object') return;
    const a = this.att(ws);
    if (m.t === 'hello') {
      if (typeof m.id !== 'string' || a.claim && a.claim !== m.id) return shut(ws, 4400, 'One player per line'); if (!a.claim) ws.serializeAttachment({ ...a, claim: m.id } satisfies Att);
      const p = await identify(this.env, m.id, m.token, m.name, a.ip ?? null); if (denied(p)) { send(ws, { t: 'error', reason: p.deny, fatal: true }); return shut(ws, 4401, 'Auth'); }
      /* re-read: a queue request may have arrived while the board was checking papers */ const cur = this.att(ws), known = !!cur.id; ws.serializeAttachment({ ...cur, id: p.id, name: p.name, elo: p.elo } satisfies Att); if (!known) send(ws, { t: 'stats', ...this.stats() }); if (cur.q) { send(ws, { t: 'queued', elo: p.elo }); await this.pair(); } this.push(); return;
    }
    if (!a.id) { if (m.t === 'queue') ws.serializeAttachment({ ...a, q: Date.now() } satisfies Att); return; }
    if (m.t === 'queue') {
      // rating was read at hello; clients say hello again right before queueing so it is fresh
      for (const w of this.socks()) { const o = this.att(w); if (w !== ws && o.id === a.id && o.q) { w.serializeAttachment({ ...o, q: undefined }); send(w, { t: 'error', reason: 'You started searching in another tab.' }); } }
      ws.serializeAttachment({ ...a, q: Date.now() }); send(ws, { t: 'queued', elo: a.elo }); await this.pair(); this.push();
    } else if (m.t === 'dequeue') { ws.serializeAttachment({ ...a, q: undefined }); this.push(); }
  }
  webSocketClose(ws: WebSocket, code: number) { shut(ws, code === 1005 || code === 1006 ? 1000 : code, ''); this.push(); }
  webSocketError() { this.push(); }

  /** Closest rating first; each player's tolerance grows with their wait. */
  private async pair() {
    if (this.pairing) return; this.pairing = true;
    try {
      for (;;) {
        const now = Date.now(), q = this.socks().map(ws => ({ ws, a: this.att(ws) })).filter(x => x.a.q && x.a.id); let best: [typeof q[0], typeof q[0]] | null = null, gap = Infinity;
        for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) {
          if (q[i].a.id === q[j].a.id) continue; const d = Math.abs(q[i].a.elo! - q[j].a.elo!), w = Math.max(matchWindow((now - q[i].a.q!) / 1000), matchWindow((now - q[j].a.q!) / 1000)); if (d <= w && d < gap) { gap = d; best = [q[i], q[j]]; }
        }
        if (!best) { if (q.length > 1) await this.arm(2000); return; }
        const [x, y] = best; for (const p of best) p.ws.serializeAttachment({ ...p.a, q: undefined });
        const code = await this.freshRoom(true, x.a.id!, y.a.id!); if (!code) { for (const p of best) send(p.ws, { t: 'error', reason: 'Could not find an empty parking lot. Try again.' }); return; }
        send(x.ws, { t: 'match', code, opponent: y.a.name, elo: y.a.elo }); send(y.ws, { t: 'match', code, opponent: x.a.name, elo: x.a.elo });
      }
    } finally { this.pairing = false; }
  }
  async freshRoom(ranked: boolean, hostId: string, guestId: string | null, isPublic = false): Promise<string | null> {
    for (let i = 0; i < 8; i++) { const code = makeCode(rnd, i < 5 ? 4 : 5); if (await room(this.env, code).init({ code, ranked, public: isPublic, hostId, guestId })) return code; }
    return null;
  }
  async alarm() {
    const now = Date.now(); let waiting = false; for (const w of this.socks()) { const a = this.att(w); if (!a.id) { if (now - a.at > HELLO_MS) shut(w, 4408, 'No hello'); else waiting = true; } }
    await this.pair(); if (this.dirty) this.push(); if (waiting) await this.arm(HELLO_MS);
  }
}
