import { DurableObject } from 'cloudflare:workers';
import type { BoardId, FactionId, ScoreRow } from '../src/core/types';
import { BOARDS, ELO_START, LINK_LEN, LINK_MS, MAX_DEVICES, RECOVERY_LEN, SCORE_CAP, cleanLink, cleanName, cleanText, dayOk, eloDelta, isDay, isFaction, makeCode } from '../src/net/shared';
import { dailyChallenge, maxScore } from '../src/online/rules';
import { denied, rnd, type Deny, type Env, type Limit, type Player } from './env';

const HOUR = 3600e3, PAPERS = 'Your papers are not in order.';
/** [max events, window ms] per key. Counters live in memory: a restart forgives everybody, which is fine. */
const LIMITS: Record<Limit, [number, number]> = { score: [40, HOUR], player: [60, HOUR], room: [30, HOUR], ws: [90, 60e3], read: [240, 60e3], register: [20, HOUR], link: [40, HOUR], use: [30, HOUR], save: [1500, HOUR] };
/** new players per hour from everywhere put together: a ceiling on how fast the table can grow */
const REGISTER_ALL = 3000;
const enc = new TextEncoder();
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');

export interface Rated { a: { before: number; after: number }; b: { before: number; after: number }; note?: string }
/** Players, scores and ratings. One global instance named "main". */
export class Board extends DurableObject<Env> {
  private sql: SqlStorage;
  private hits = new Map<string, { n: number; until: number }>();
  private salt = '';
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env); this.sql = ctx.storage.sql;
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(`CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY, token TEXT NOT NULL, name TEXT NOT NULL, elo INTEGER NOT NULL DEFAULT ${ELO_START}, w INTEGER NOT NULL DEFAULT 0, l INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS players_elo ON players(elo DESC);
        CREATE TABLE IF NOT EXISTS scores(board TEXT NOT NULL, day TEXT NOT NULL, player TEXT NOT NULL, name TEXT NOT NULL, faction TEXT, score INTEGER NOT NULL, detail TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(board, day, player));
        CREATE INDEX IF NOT EXISTS scores_top ON scores(board, day, score DESC, at);
        CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY, a TEXT NOT NULL, b TEXT NOT NULL, winner INTEGER NOT NULL, faction_a TEXT, faction_b TEXT, at INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS matches_at ON matches(at);
        CREATE TABLE IF NOT EXISTS devices(token TEXT PRIMARY KEY, player TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS devices_player ON devices(player);
        CREATE TABLE IF NOT EXISTS links(code TEXT PRIMARY KEY, player TEXT NOT NULL, kind TEXT NOT NULL, until INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS links_player ON links(player, kind);`);
      try { this.sql.exec('ALTER TABLE matches ADD COLUMN res TEXT'); } catch { /* already there */ }
      const s = await ctx.storage.get<string>('salt'); this.salt = s ?? crypto.randomUUID() + crypto.randomUUID(); if (!s) await ctx.storage.put('salt', this.salt);
    });
  }

  /** Token bucket by salted hash. The raw address is never written anywhere, including memory. */
  async guard(ip: string, kind: Limit): Promise<{ ok: boolean; key: string }> { const key = await this.key(ip); return { ok: this.count(`${kind}:${key}`, LIMITS[kind]), key }; }
  /** 'local' for a developer's own machine, otherwise a salted hash */
  async key(ip: string): Promise<string> { return ip === 'local' || ip === '127.0.0.1' || ip === '::1' ? 'local' : (await sha(this.salt + ip)).slice(0, 24); }
  private count(key: string, [max, win]: [number, number]) {
    const now = Date.now(); if (this.hits.size > 5000) for (const [k, v] of this.hits) if (v.until < now) this.hits.delete(k);
    const h = this.hits.get(key); if (!h || h.until < now) { this.hits.set(key, { n: 1, until: now + win }); return true; }
    return ++h.n <= max;
  }

  /** First contact registers the id with its token; afterwards the token must match. Updates the name when a valid one is given. */
  async auth(id: unknown, token: unknown, name: unknown, ipKey: string | null): Promise<Player | Deny> {
    if (typeof id !== 'string' || typeof token !== 'string' || !/^[a-f0-9]{16,40}$/.test(id) || !/^[a-f0-9]{32,80}$/.test(token)) return { deny: PAPERS, papers: true };
    const hash = await sha(token), clean = cleanName(name), row = this.sql.exec<{ token: string; name: string; elo: number; w: number; l: number }>('SELECT token, name, elo, w, l FROM players WHERE id = ?', id).toArray()[0];
    if (!row) {
      /* every door leads here, so this is the one place that can stop somebody minting players */
      if (!ipKey || ipKey !== 'local' && !this.count('register:' + ipKey, LIMITS.register) || !this.count('register:*', [REGISTER_ALL, HOUR])) return { deny: 'Too many new arrivals from your direction. Try again in an hour.' };
      const n = clean ?? 'Unnamed Settler'; this.sql.exec('INSERT INTO players(id, token, name, at) VALUES(?, ?, ?, ?)', id, hash, n, Date.now()); return { id, name: n, elo: ELO_START, w: 0, l: 0 }; }
    if (row.token !== hash && !this.sql.exec('SELECT 1 FROM devices WHERE token = ? AND player = ?', hash, id).toArray().length) return { deny: PAPERS, papers: true };
    if (clean && clean !== row.name) { this.sql.exec('UPDATE players SET name = ? WHERE id = ?', clean, id); this.sql.exec('UPDATE scores SET name = ? WHERE player = ?', clean, id); row.name = clean; }
    return { id, name: row.name, elo: row.elo, w: row.w, l: row.l };
  }

  /* ── linked devices: every device holds its own token for the same player, so no secret is ever copied from one to another ── */
  devices(id: string): string[] { return this.sql.exec<{ name: string }>('SELECT name FROM devices WHERE player = ? ORDER BY at', id).toArray().map(r => r.name); }
  /** A code another device can trade for its own token. Asking again voids the previous one of that kind. Only a hash is kept. */
  async mintLink(id: string, token: string, name: unknown, ipKey: string | null, recovery: boolean): Promise<{ ok: true; code: string; until: number } | (Deny & { ok: false })> {
    const p = await this.auth(id, token, name, ipKey); if (denied(p)) return { ok: false, ...p };
    const kind = recovery ? 'recovery' : 'pair', code = makeCode(rnd, recovery ? RECOVERY_LEN : LINK_LEN), hash = await sha(code), now = Date.now(), until = recovery ? Number.MAX_SAFE_INTEGER : now + LINK_MS;
    this.sql.exec('DELETE FROM links WHERE (player = ? AND kind = ?) OR until < ?', p.id, kind, now); this.sql.exec('INSERT INTO links(code, player, kind, until) VALUES(?, ?, ?, ?)', hash, p.id, kind, until); return { ok: true, code, until };
  }
  async useLink(raw: unknown, token: unknown, device: unknown): Promise<{ ok: true; id: string; name: string } | { ok: false; reason: string }> {
    const code = cleanLink(raw), bad = { ok: false as const, reason: 'That code is wrong, used or expired. Get a fresh one from your other device.' }; if (!code) return bad;
    if (typeof token !== 'string' || !/^[a-f0-9]{32,80}$/.test(token)) return { ok: false, reason: PAPERS };
    const hash = await sha(code), mine = await sha(token), l = this.sql.exec<{ player: string; kind: string; until: number }>('SELECT player, kind, until FROM links WHERE code = ?', hash).toArray()[0]; if (!l || l.until < Date.now()) return bad;
    const p = this.sql.exec<{ name: string; token: string }>('SELECT name, token FROM players WHERE id = ?', l.player).toArray()[0]; if (!p) return bad;
    if (p.token === mine || this.sql.exec('SELECT 1 FROM devices WHERE token = ?', mine).toArray().length) return { ok: false, reason: PAPERS };
    if (this.devices(l.player).length + 1 >= MAX_DEVICES) return { ok: false, reason: `${MAX_DEVICES} devices is the limit. Unlink some first.` };
    if (l.kind === 'pair') this.sql.exec('DELETE FROM links WHERE code = ?', hash);
    this.sql.exec('INSERT INTO devices(token, player, name, at) VALUES(?, ?, ?, ?)', mine, l.player, cleanText(device, 24) || 'Another device', Date.now()); return { ok: true, id: l.player, name: p.name };
  }
  /** others: everybody else loses access, and so does every outstanding code. Otherwise this device walks away. `left` = this token no longer opens anything. */
  async dropLink(id: string, token: string, ipKey: string | null, others: boolean): Promise<{ ok: true; left: boolean } | (Deny & { ok: false })> {
    const p = await this.auth(id, token, null, ipKey); if (denied(p)) return { ok: false, ...p }; const hash = await sha(token);
    if (others) { this.sql.exec('UPDATE players SET token = ? WHERE id = ?', hash, id); this.sql.exec('DELETE FROM devices WHERE player = ?', id); this.sql.exec('DELETE FROM links WHERE player = ?', id); return { ok: true, left: false }; }
    if (this.sql.exec<{ token: string }>('SELECT token FROM players WHERE id = ?', id).one().token !== hash) { this.sql.exec('DELETE FROM devices WHERE token = ?', hash); return { ok: true, left: true }; }
    const heir = this.sql.exec<{ token: string }>('SELECT token FROM devices WHERE player = ? ORDER BY at DESC LIMIT 1', id).toArray()[0]; if (!heir) return { ok: true, left: false };
    this.sql.exec('UPDATE players SET token = ? WHERE id = ?', heir.token, id); this.sql.exec('DELETE FROM devices WHERE token = ?', heir.token); return { ok: true, left: true };
  }

  async submit(b: Record<string, unknown>, ipKey: string | null): Promise<{ ok: boolean; rank?: number; best?: number; reason?: string }> {
    const board = b.board as BoardId; if (!BOARDS.includes(board) || board === 'elo') return { ok: false, reason: 'That board does not take entries.' };
    const score = b.score; if (typeof score !== 'number' || !Number.isFinite(score) || score < 0) return { ok: false, reason: 'That is not a score.' };
    if (score > SCORE_CAP[board]) return { ok: false, reason: 'The judges have seen this score and they have questions.' };
    let day = ''; if (board === 'daily') { if (!isDay(b.day) || !dayOk(b.day, Date.now())) return { ok: false, reason: 'That daily has already left town.' }; day = b.day; }
    if (b.faction != null && !isFaction(b.faction)) return { ok: false, reason: 'Unknown faction.' };
    if (day) { const d = dailyChallenge(day).setup; if (b.faction !== d.sides[0].faction) return { ok: false, reason: 'That is not who fought today.' }; if (score > maxScore(d)) return { ok: false, reason: 'The judges have seen this score and they have questions.' }; }
    const p = await this.auth(b.id, b.token, b.name, ipKey); if (denied(p)) return { ok: false, reason: p.deny };
    if (!this.count('p:' + p.id, LIMITS.score)) return { ok: false, reason: 'Slow down, partner. Try again in an hour.' };
    const s = Math.round(score);
    this.sql.exec(`INSERT INTO scores(board, day, player, name, faction, score, detail, at) VALUES(?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
      ON CONFLICT(board, day, player) DO UPDATE SET name = excluded.name, faction = excluded.faction, score = excluded.score, detail = excluded.detail, at = excluded.at WHERE excluded.score > scores.score`,
      board, day, p.id, p.name, (b.faction as string | null) ?? null, s, cleanText(b.detail), Date.now());
    const best = this.sql.exec<{ score: number; at: number }>('SELECT score, at FROM scores WHERE board = ? AND day = ? AND player = ?', board, day, p.id).one();
    return { ok: true, rank: this.rank(board, day, best.score, best.at), best: best.score };
  }
  private rank(board: string, day: string, score: number, at: number) { return this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM scores WHERE board = ?1 AND day = ?2 AND (score > ?3 OR (score = ?3 AND at < ?4))', board, day, score, at).one().n + 1; }

  /** Top 100, plus the caller's own row when they are further down the list. */
  top(board: unknown, day: unknown, me: unknown): ScoreRow[] {
    if (!BOARDS.includes(board as BoardId)) return []; const mine = typeof me === 'string' ? me : '';
    if (board === 'elo') {
      type P = { id: string; name: string; elo: number; w: number; l: number; at: number; faction: string | null };
      const q = `SELECT p.id, p.name, p.elo, p.w, p.l, p.at, (SELECT CASE WHEN m.a = p.id THEN m.faction_a ELSE m.faction_b END FROM matches m WHERE m.a = p.id OR m.b = p.id ORDER BY m.at DESC LIMIT 1) AS faction FROM players p WHERE p.w + p.l > 0`;
      const row = (r: P, rank: number): ScoreRow => ({ rank, name: r.name, faction: r.faction as FactionId | null, score: r.elo, detail: `${r.w} won, ${r.l} lost`, at: r.at, ...(r.id === mine ? { me: true } : {}) });
      const rows = this.sql.exec<P>(q + ' ORDER BY p.elo DESC, p.w DESC LIMIT 100').toArray(), out = rows.map((r, i) => row(r, i + 1));
      if (mine && !out.some(r => r.me)) { const r = this.sql.exec<P>(q + ' AND p.id = ?', mine).toArray()[0]; if (r) out.push(row(r, this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM players WHERE w + l > 0 AND elo > ?', r.elo).one().n + 1)); }
      return out;
    }
    type S = { player: string; name: string; faction: string | null; score: number; detail: string; at: number };
    const d = board === 'daily' ? (isDay(day) ? day : new Date().toISOString().slice(0, 10)) : '', row = (r: S, rank: number): ScoreRow => ({ rank, name: r.name, faction: r.faction as FactionId | null, score: r.score, detail: r.detail, at: r.at, ...(r.player === mine ? { me: true } : {}) });
    const out = this.sql.exec<S>('SELECT player, name, faction, score, detail, at FROM scores WHERE board = ? AND day = ? ORDER BY score DESC, at LIMIT 100', board as string, d).toArray().map((r, i) => row(r, i + 1));
    if (mine && !out.some(r => r.me)) { const r = this.sql.exec<S>('SELECT player, name, faction, score, detail, at FROM scores WHERE board = ? AND day = ? AND player = ?', board as string, d, mine).toArray()[0]; if (r) out.push(row(r, this.rank(board as string, d, r.score, r.at))); }
    return out;
  }

  /** Called only by Room, after both sides agreed or one forfeited. Asking twice about the same match returns the first answer. */
  rated(match: string, a: string, b: string, winner: 0 | 1, fa: string | null, fb: string | null): Rated | null {
    const done = this.sql.exec<{ res: string | null }>('SELECT res FROM matches WHERE id = ?', match).toArray()[0]; if (done) return done.res ? JSON.parse(done.res) as Rated : null;
    const get = (id: string) => this.sql.exec<{ elo: number }>('SELECT elo FROM players WHERE id = ?', id).toArray()[0], pa = get(a), pb = get(b); if (!pa || !pb || a === b) return null;
    const now = Date.now(), recent = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM matches WHERE at > ?1 AND ((a = ?2 AND b = ?3) OR (a = ?3 AND b = ?2))', now - 24 * HOUR, a, b).one().n;
    if (recent >= 6) return { a: { before: pa.elo, after: pa.elo }, b: { before: pb.elo, after: pb.elo }, note: 'You two have played six rated matches today. This one was for love.' };
    const d = eloDelta(pa.elo, pb.elo, winner === 0 ? 1 : 0), na = Math.max(100, pa.elo + d), nb = Math.max(100, pb.elo - d), res: Rated = { a: { before: pa.elo, after: na }, b: { before: pb.elo, after: nb } };
    this.sql.exec('INSERT INTO matches(id, a, b, winner, faction_a, faction_b, at, res) VALUES(?, ?, ?, ?, ?, ?, ?, ?)', match, a, b, winner, fa, fb, now, JSON.stringify(res));
    this.sql.exec('UPDATE players SET elo = ?, w = w + ?, l = l + ? WHERE id = ?', na, winner === 0 ? 1 : 0, winner === 0 ? 0 : 1, a);
    this.sql.exec('UPDATE players SET elo = ?, w = w + ?, l = l + ? WHERE id = ?', nb, winner === 1 ? 1 : 0, winner === 1 ? 0 : 1, b);
    return res;
  }
}
