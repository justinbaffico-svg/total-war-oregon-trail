import type { Board } from './board';
import type { Lobby } from './lobby';
import type { Room } from './room';
import type { Vault } from './vault';
export interface Env { ROOM: DurableObjectNamespace<Room>; LOBBY: DurableObjectNamespace<Lobby>; BOARD: DurableObjectNamespace<Board>; VAULT: DurableObjectNamespace<Vault>; ASSETS: Fetcher }
export type Limit = 'score' | 'player' | 'room' | 'ws' | 'read' | 'register' | 'link' | 'use' | 'save';
export interface Player { id: string; name: string; elo: number; w: number; l: number }
/** why a player was turned away */
export interface Deny { deny: string; /** the token itself was refused, as opposed to a busy or full server */ papers?: true }
export const denied = (p: Player | Deny): p is Deny => 'deny' in p;
/** header the Worker uses to hand a hashed address to the rooms; whatever a client sends under this name is replaced */
export const IP_KEY = 'x-trail-ip';
/** a call to another object that hangs must not hang its caller */
export const within = <T>(p: Promise<T>, ms: number): Promise<T> => { let t: ReturnType<typeof setTimeout>; return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error('timeout')), ms); })]).finally(() => clearTimeout(t)); };
export const board = (e: Env) => e.BOARD.get(e.BOARD.idFromName('main'));
/** the one way in: every hello ends up at the board, with a time limit */
export const identify = (e: Env, id: unknown, token: unknown, name: unknown, ip: string | null): Promise<Player | Deny> => within(board(e).auth(id, token, name, ip) as unknown as Promise<Player | Deny>, 8000).catch(() => ({ deny: 'The registrar is at lunch. Try again in a moment.' }));
/** one per player: their campaign saves */
export const vault = (e: Env, id: string) => e.VAULT.get(e.VAULT.idFromName(id));
export const lobby = (e: Env) => e.LOBBY.get(e.LOBBY.idFromName('main'));
export const room = (e: Env, code: string) => e.ROOM.get(e.ROOM.idFromName(code));
export const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
/** per-socket token bucket, in memory only */
export class Bucket {
  private tokens: number; private last = Date.now(); strikes = 0;
  constructor(private rate: number, private burst: number) { this.tokens = burst; }
  /** new limits, same balance: a repeated hello cannot buy a fresh allowance */
  retune(rate: number, burst: number) { this.rate = rate; this.burst = burst; }
  take(n = 1) { const now = Date.now(); this.tokens = Math.min(this.burst, this.tokens + (now - this.last) / 1000 * this.rate); this.last = now; if (this.tokens < n) { this.strikes++; return false; } this.tokens -= n; return true; }
}
export const send = (ws: WebSocket, m: unknown) => { try { ws.send(typeof m === 'string' ? m : JSON.stringify(m)); } catch { /* socket already gone */ } };
export const shut = (ws: WebSocket, code: number, why: string) => { try { ws.close(code, why); } catch { /* already closed */ } };
