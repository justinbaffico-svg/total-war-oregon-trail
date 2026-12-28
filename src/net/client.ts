/** Browser side of the backend. Nothing here throws: offline is a normal state, not an error. */
import type { BoardId, FactionId, NetApi, ScoreRow } from '@/core/types';
import { cleanName, randomCallsign, type FromLobby, type FromRoom, type OpenRoom, type ToLobby, type ToRoom } from './shared';
import type { Link, Peer } from './remote';

const KEY = 'twot.player', BEFORE = 'twot.player.before';
export interface Profile { name: string; elo: number; w: number; l: number }
export interface Net extends NetApi {
  readonly id: string; readonly token: string; profile: Profile | null; /** players connected right now, from the last health check */ population: number;
  /** false = the server refused the name */ rename(n: string): Promise<{ ok: boolean; reason?: string }>;
  check(): Promise<boolean>; refresh(): Promise<Profile | null>; createRoom(isPublic: boolean): Promise<{ ok: boolean; code?: string; reason?: string }>; rooms(): Promise<OpenRoom[]>;
  /** null = could not reach the server (as opposed to an empty board) */ board(b: BoardId, day?: string): Promise<ScoreRow[] | null>;
  /** any endpoint, with this player's papers attached. null = no answer */ post<T>(path: string, body?: Record<string, unknown>, ms?: number): Promise<T | null>;
  /** a token for a player that lives on another device */ freshToken(): string; adopt(id: string, token: string, name: string): void; /** stop being that player; back to whoever this device was before */ forget(): void; /** the server's spelling of our name, after a change on another device */ named(n: string): void;
  room(code: string, spectate?: boolean): RoomSocket; lobby(): LobbySocket;
}

/** Worker address. ?api= only works on a developer's own machine. */
function base(): string {
  if (typeof location === 'undefined') return 'http://localhost:8799';
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') { try { const o = new URLSearchParams(location.search).get('api'); if (o) { const u = new URL(o); if (/^https?:$/.test(u.protocol)) return u.origin; } } catch { /* ignore a malformed override */ } }
  return location.origin;
}
const hex = (n: number) => { const b = new Uint8Array(n); crypto.getRandomValues(b); return [...b].map(x => x.toString(16).padStart(2, '0')).join(''); };

export function createNet(): Net {
  const root = base(); let me = { id: '', token: '', name: '' };
  const stored = (key: string) => { try { const s = JSON.parse(localStorage.getItem(key) ?? 'null'); if (s && /^[a-f0-9]{16,40}$/.test(s.id) && /^[a-f0-9]{32,80}$/.test(s.token)) return { id: s.id as string, token: s.token as string, name: cleanName(s.name) ?? '' }; } catch { /* storage unavailable: this visit gets a temporary identity */ } return null; };
  me = stored(KEY) ?? me;
  if (!me.id) me = { id: hex(12), token: hex(24), name: '' }; if (!me.name) me.name = randomCallsign(Math.random);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(me)); } catch { /* ignore */ } }; save();
  async function call<T>(path: string, body?: unknown, ms = 8000): Promise<T | null> {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(`${root}/api/${path}`, { signal: ctl.signal, ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
      if (!(r.headers.get('content-type') ?? '').includes('json')) return null; return await r.json() as T;
    } catch { return null; } finally { clearTimeout(timer); }
  }
  /* another tab linked or unlinked this browser */ if (typeof document !== 'undefined') addEventListener('storage', e => { if (e.key === KEY) me = stored(KEY) ?? me; });
  const creds = () => ({ id: me.id, token: me.token, name: me.name });
  const net: Net = {
    get id() { return me.id; }, get token() { return me.token; }, get callsign() { return me.name; }, online: false, profile: null, population: 0,
    setCallsign(n) { const c = cleanName(n); if (!c) return; me.name = c; save(); void net.refresh(); },
    async rename(n) { const c = cleanName(n); if (!c) return { ok: false, reason: 'Two to twenty characters, and nothing your grandmother would circle in red.' }; me.name = c; save(); await net.refresh(); return { ok: true }; },
    async check() { const r = await call<{ ok: boolean; online: number }>('health', undefined, 5000); net.online = !!r?.ok; net.population = r?.online ?? 0; return net.online; },
    async refresh() { const r = await call<Profile & { ok: boolean }>('player', creds()); if (r?.ok) { net.online = true; net.profile = { name: r.name, elo: r.elo, w: r.w, l: r.l }; } return net.profile; },
    async submit(board, score, faction, detail, day) {
      if (!(score >= 0)) return { ok: false, reason: 'That is not a score.' };
      const r = await call<{ ok: boolean; rank?: number; reason?: string }>('score', { ...creds(), board, score, faction, detail, day }); if (r) net.online = true; return r ?? { ok: false, reason: 'No signal out here. The score stays between us.' };
    },
    async top(board, day) { return await net.board(board, day) ?? []; },
    async board(board, day) { const r = await call<{ ok: boolean; rows: ScoreRow[] }>(`top?board=${board}${day ? '&day=' + encodeURIComponent(day) : ''}&id=${me.id}`); net.online = !!r?.ok || net.online && !!r; return r?.ok && Array.isArray(r.rows) ? r.rows : null; },
    async createRoom(isPublic) { return await call<{ ok: boolean; code?: string; reason?: string }>('rooms', { ...creds(), public: isPublic }) ?? { ok: false, reason: 'No signal. Check your connection and try again.' }; },
    async rooms() { return (await call<{ ok: boolean; rooms: OpenRoom[] }>('rooms'))?.rooms ?? []; },
    post: (path, body, ms) => call(path, { ...creds(), ...body }, ms), freshToken: () => hex(24),
    adopt(id, token, name) { try { if (!localStorage.getItem(BEFORE)) localStorage.setItem(BEFORE, JSON.stringify(me)); } catch { /* ignore */ } me = { id, token, name: cleanName(name) ?? me.name }; save(); net.profile = null; },
    forget() { me = stored(BEFORE) ?? { id: hex(12), token: hex(24), name: me.name }; try { localStorage.removeItem(BEFORE); } catch { /* ignore */ } if (!me.name) me.name = randomCallsign(Math.random); save(); net.profile = null; },
    named(n) { const c = cleanName(n); if (c && c !== me.name) { me.name = c; save(); } },
    room: (code, spectate) => new RoomSocket(root, code, creds, !!spectate), lobby: () => new LobbySocket(root, creds),
  };
  if (typeof document !== 'undefined') { void net.check(); setInterval(() => { if (!document.hidden) void net.check(); }, 90e3); addEventListener('online', () => void net.check()); addEventListener('offline', () => { net.online = false; }); }
  return net;
}
export type { FactionId };

type Creds = () => { id: string; token: string; name: string };
/** WebSocket that says hello, pings, and comes back by itself after a drop. */
abstract class Sock<In extends { t: string }, Out> {
  protected ws: WebSocket | null = null; private subs = new Set<(m: In) => void>(); private bins = new Set<(b: Uint8Array) => void>(); private states = new Set<(s: 'open' | 'lost' | 'closed') => void>();
  private tries = 0; private met = false; private beat: ReturnType<typeof setInterval>; private pongAt = 0; private retry: ReturnType<typeof setTimeout> | null = null; closed = false; state: 'connecting' | 'open' | 'lost' | 'closed' = 'connecting';
  constructor(protected url: string, private greet: () => unknown) {
    this.open(); this.beat = setInterval(() => { const w = this.ws; if (w?.readyState !== 1) return; if (this.pongAt && performance.now() - this.pongAt > 16e3) { w.close(4000, 'Silent'); this.drop(w); return; } try { w.send('ping'); } catch { /* closing */ } }, 5000);
  }
  private open() {
    if (this.closed) return; let w: WebSocket; try { w = new WebSocket(this.url); } catch { this.drop(null); return; } this.ws = w; w.binaryType = 'arraybuffer';
    w.onopen = () => { this.tries = 0; this.met = true; this.pongAt = performance.now(); try { w.send(JSON.stringify(this.greet())); } catch { /* closing */ } this.set('open'); };
    w.onmessage = e => {
      this.pongAt = performance.now(); if (e.data === 'pong') return;
      if (typeof e.data !== 'string') { const b = new Uint8Array(e.data as ArrayBuffer); for (const f of [...this.bins]) f(b); return; }
      let m: In; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'error' && (m as unknown as { fatal?: boolean }).fatal) this.shut(); for (const f of [...this.subs]) f(m);
    };
    w.onclose = () => this.drop(w); w.onerror = () => { /* onclose follows */ };
  }
  private drop(w: WebSocket | null) {
    if (w && w !== this.ws) return; this.ws = null; if (this.closed) return; this.tries++; /* never connected at all: say so quickly. Dropped mid-battle: keep trying for the whole grace period */ if (this.tries > (this.met ? 10 : 4)) { this.shut(); return; } this.set('lost');
    this.retry = setTimeout(() => this.open(), Math.min(4000, 250 * 1.7 ** this.tries));
  }
  private set(s: 'open' | 'lost' | 'closed') { if (this.state === s) return; this.state = s; for (const f of [...this.states]) f(s); }
  private shut() { if (this.closed) return; this.closed = true; clearInterval(this.beat); if (this.retry) clearTimeout(this.retry); const w = this.ws; this.ws = null; try { w?.close(1000, 'Bye'); } catch { /* already closed */ } this.set('closed'); }
  on(f: (m: In) => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  onBin(f: (b: Uint8Array) => void) { this.bins.add(f); return () => { this.bins.delete(f); }; }
  onState(f: (s: 'open' | 'lost' | 'closed') => void) { this.states.add(f); return () => { this.states.delete(f); }; }
  send(m: Out) { if (this.ws?.readyState === 1) try { this.ws.send(JSON.stringify(m)); return true; } catch { /* closing */ } return false; }
  sendBin(b: Uint8Array) { if (this.ws?.readyState === 1) try { this.ws.send(b as Uint8Array<ArrayBuffer>); } catch { /* closing */ } }
  backlog() { return this.ws?.readyState === 1 ? this.ws.bufferedAmount : 1e9; }
  close() { this.shut(); }
}
const wsURL = (root: string, path: string) => root.replace(/^http/, 'ws') + '/api/' + path;
export class RoomSocket extends Sock<FromRoom, ToRoom> implements Link {
  constructor(root: string, readonly code: string, c: Creds, readonly spectate: boolean) { super(wsURL(root, `room/${code}/ws`), () => ({ t: 'hello', ...c(), ...(spectate ? { spec: true } : {}) })); }
  json(d: unknown) { this.send({ t: 'relay', d }); } bin(b: Uint8Array) { this.sendBin(b); }
  onPeer(f: (d: Peer) => void) { return this.on(m => { if (m.t === 'relay') f(m.d as Peer); }); }
  leave() { this.send({ t: 'leave' }); this.close(); }
}
export class LobbySocket extends Sock<FromLobby, ToLobby> {
  constructor(root: string, private c: Creds) { super(wsURL(root, 'lobby/ws'), () => ({ t: 'hello', ...c() })); }
  /** hello first so the queue sees today's rating */
  queue() { this.send({ t: 'hello', ...this.c() }); this.send({ t: 'queue' }); } dequeue() { this.send({ t: 'dequeue' }); }
}
