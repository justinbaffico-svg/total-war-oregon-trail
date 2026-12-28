/** A pocket Cloudflare: enough of Durable Objects, alarms, SQLite and hibernating sockets to run the real server classes in Node. */
import { DatabaseSync } from 'node:sqlite';
import { vi } from 'vitest';

export class FakeSocket {
  readyState = 1; att: unknown = null; inbox: any[] = []; closed: number | null = null;
  serializeAttachment(a: unknown) { this.att = structuredClone(a); } deserializeAttachment() { return structuredClone(this.att); }
  send(d: string | ArrayBuffer | Uint8Array) { if (this.readyState !== 1) throw new Error('closed'); this.inbox.push(typeof d === 'string' ? JSON.parse(d) : { t: 'bin' }); } close(code?: number) { if (this.readyState === 1) { this.readyState = 3; this.closed = code ?? 1000; } }
  got(t: string) { return this.inbox.filter(m => m.t === t); } last(t: string) { return this.got(t).at(-1); }
}
class Ctx {
  socks: { ws: FakeSocket; tags: string[] }[] = []; kv = new Map<string, unknown>(); alarmAt: number | null = null; ready: Promise<unknown> = Promise.resolve(); private db = new DatabaseSync(':memory:');
  storage = {
    get: async (k: string) => structuredClone(this.kv.get(k)), put: async (k: string, v: unknown) => { this.kv.set(k, structuredClone(v)); }, deleteAll: async () => { this.kv.clear(); }, setAlarm: async (t: number) => { this.alarmAt = t; }, getAlarm: async () => this.alarmAt, deleteAlarm: async () => { this.alarmAt = null; },
    sql: { exec: (q: string, ...a: any[]) => { let rows: any[] = []; if (!a.length && /;\s*\S/.test(q)) this.db.exec(q); else rows = this.db.prepare(q).all(...a).map(r => ({ ...r })); return { toArray: () => rows, one: () => { if (rows.length !== 1) throw new Error('expected one row'); return rows[0]; } }; } },
  };
  blockConcurrencyWhile(f: () => Promise<unknown>) { return this.ready = f(); } waitUntil(p: Promise<unknown>) { void p; } setWebSocketAutoResponse() {}
  acceptWebSocket(ws: FakeSocket, tags: string[] = []) { this.socks.push({ ws, tags }); } getWebSockets(tag?: string) { return this.socks.filter(s => s.ws.readyState === 1 && (!tag || s.tags.includes(tag))).map(s => s.ws); }
}
export const settle = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)); };
export async function world() {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2031-04-15T12:00:00Z') });
  const G = globalThis as any; G.WebSocketRequestResponsePair = class {}; G.WebSocketPair = class { 0 = new FakeSocket(); 1 = new FakeSocket(); }; const Real = G.Response; vi.stubGlobal('Response', class { status: number; webSocket: unknown; constructor(public body: unknown, o: any = {}) { this.status = o.status ?? 200; this.webSocket = o.webSocket; } }); void Real;
  /* variable specifiers keep the browser tsconfig from dragging Workers types into this build */
  const [bp, lp, rp, ep, vp, wp] = ['../server/board', '../server/lobby', '../server/room', '../server/env', '../server/vault', '../server/worker'], { Board } = await import(/* @vite-ignore */ bp), { Lobby } = await import(/* @vite-ignore */ lp), { Room } = await import(/* @vite-ignore */ rp), { IP_KEY } = await import(/* @vite-ignore */ ep), { Vault } = await import(/* @vite-ignore */ vp);
  const env: any = {}, live = new Map<string, { obj: any; ctx: Ctx }>(), ns = (cls: any, kind: string) => ({ idFromName: (n: string) => n, get: (n: string) => { const k = kind + n; let e = live.get(k); if (!e) { const ctx = new Ctx(); live.set(k, e = { ctx, obj: new cls(ctx, env) }); } const { obj, ctx } = e; return new Proxy(obj, { get: (t, p) => { const v = t[p]; return typeof v === 'function' ? async (...a: any[]) => { await ctx.ready; return v.apply(t, a); } : v; } }); } });
  env.BOARD = ns(Board, 'B'); env.LOBBY = ns(Lobby, 'L'); env.ROOM = ns(Room, 'R'); env.VAULT = ns(Vault, 'V');
  const w = {
    /** through the front door, as a browser would */
    async post(path: string, body: unknown, ip = 'local') { vi.stubGlobal('Response', Real); const { default: worker } = await import(/* @vite-ignore */ wp), r = await worker.fetch(new Request('http://localhost/api/' + path, { method: 'POST', headers: { origin: 'http://localhost', 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(body) }), env); return { status: r.status as number, ...await r.json() as any }; },
    env, live, board: env.BOARD.get('main'), lobby: env.LOBBY.get('main'), ctx: (k: string) => live.get(k)!.ctx, raw: (k: string) => live.get(k)!.obj,
    /** advance the clock, ringing every alarm that comes due on the way */
    async pass(ms: number) { const end = Date.now() + ms; for (let guard = 0; guard < 4000; guard++) { await settle(); const next = [...live.values()].filter(e => e.ctx.alarmAt != null && e.ctx.alarmAt <= end).sort((a, b) => a.ctx.alarmAt! - b.ctx.alarmAt!)[0]; if (!next) break; vi.setSystemTime(Math.max(Date.now(), next.ctx.alarmAt!)); next.ctx.alarmAt = null; await next.obj.alarm(); } vi.setSystemTime(end); await settle(); },
    /** throw the object away and wake a new one from storage, as the platform does at will */
    evict(k: string) { const e = live.get(k)!; live.set(k, { ctx: e.ctx, obj: new (e.obj.constructor)(e.ctx, env) }); },
    async open(k: 'lobby' | string, ip = 'local') { const key = k === 'lobby' ? 'Lmain' : 'R' + k, o = k === 'lobby' ? env.LOBBY.get('main') : env.ROOM.get(k), res = await o.fetch({ headers: new Headers({ [IP_KEY]: ip }) }), ctx = live.get(key)!.ctx, ws = ctx.socks.at(-1)!.ws; return { status: res.status as number, ws, say: async (m: unknown) => { const obj = live.get(key)!.obj; await ctx.ready; await obj.webSocketMessage(ws, typeof m === 'string' || m instanceof ArrayBuffer ? m : JSON.stringify(m)); await settle(); }, cut: async () => { ws.readyState = 3; await live.get(key)!.obj.webSocketClose(ws, 1006); await settle(); } }; },
  };
  return w;
}
export type World = Awaited<ReturnType<typeof world>>;
let serial = 1; export const person = (name: string) => { const n = (serial++).toString(16).padStart(6, '0'); return { id: ('a' + n).padEnd(24, '0'), token: ('b' + n).padEnd(48, '0'), name }; };
