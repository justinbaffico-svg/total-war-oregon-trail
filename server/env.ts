import type { Board } from './board';
import type { Lobby } from './lobby';
import type { Room } from './room';
export interface Env { ROOM: DurableObjectNamespace<Room>; LOBBY: DurableObjectNamespace<Lobby>; BOARD: DurableObjectNamespace<Board>; ASSETS: Fetcher }
export type Limit = 'score' | 'player' | 'room' | 'ws' | 'read';
export interface Player { id: string; name: string; elo: number; w: number; l: number }
export const board = (e: Env) => e.BOARD.get(e.BOARD.idFromName('main'));
export const lobby = (e: Env) => e.LOBBY.get(e.LOBBY.idFromName('main'));
export const room = (e: Env, code: string) => e.ROOM.get(e.ROOM.idFromName(code));
export const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
/** per-socket token bucket, in memory only */
export class Bucket {
  private tokens: number; private last = Date.now(); strikes = 0;
  constructor(private rate: number, private burst: number) { this.tokens = burst; }
  take(n = 1) { const now = Date.now(); this.tokens = Math.min(this.burst, this.tokens + (now - this.last) / 1000 * this.rate); this.last = now; if (this.tokens < n) { this.strikes++; return false; } this.tokens -= n; return true; }
}
export const send = (ws: WebSocket, m: unknown) => { try { ws.send(typeof m === 'string' ? m : JSON.stringify(m)); } catch { /* socket already gone */ } };
export const shut = (ws: WebSocket, code: number, why: string) => { try { ws.close(code, why); } catch { /* already closed */ } };
