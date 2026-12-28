import { DurableObject } from 'cloudflare:workers';
import type { PutResult, SaveMeta, SaveSlot } from '../src/net/shared';
import type { Env } from './env';

type Row = Record<string, SqlStorageValue> & { slot: string; rev: number; at: number; label: string; device: string; writer: string };
const COLS = 'slot, rev, at, label, device, writer';
const meta = (r: Row): SaveMeta => ({ slot: r.slot as SaveSlot, rev: r.rev, at: r.at, label: r.label, device: r.device, by: r.writer });

/** One player's campaign saves. One instance per player id. The Worker checks papers before anything reaches this. */
export class Vault extends DurableObject<Env> {
  private sql: SqlStorage;
  constructor(ctx: DurableObjectState, env: Env) { super(ctx, env); this.sql = ctx.storage.sql; this.sql.exec('CREATE TABLE IF NOT EXISTS saves(slot TEXT PRIMARY KEY, rev INTEGER NOT NULL, at INTEGER NOT NULL, label TEXT NOT NULL, device TEXT NOT NULL, writer TEXT NOT NULL, data TEXT NOT NULL)'); }
  list(): SaveMeta[] { return this.sql.exec<Row>(`SELECT ${COLS} FROM saves`).toArray().map(meta); }
  read(slot: SaveSlot): { meta: SaveMeta; data: string } | null { const r = this.sql.exec<Row & { data: string }>(`SELECT ${COLS}, data FROM saves WHERE slot = ?`, slot).toArray()[0]; return r ? { meta: meta(r), data: r.data } : null; }
  /** `base` is the revision the writer started from. If another device wrote since, nothing changes and the writer hears about it. The same device may always follow itself: its last answer may have been lost on the road. */
  write(m: Omit<SaveMeta, 'rev'>, base: number, data: string): PutResult {
    const head = this.read(m.slot); if (head?.data === data) return { ok: true, rev: head.meta.rev };
    if (head && head.meta.rev !== base && head.meta.by !== m.by) return { ok: false, reason: 'Another device saved here since.', conflict: head.meta };
    const rev = (head?.meta.rev ?? 0) + 1; this.sql.exec('INSERT OR REPLACE INTO saves(slot, rev, at, label, device, writer, data) VALUES(?, ?, ?, ?, ?, ?, ?)', m.slot, rev, m.at, m.label, m.device, m.by, data); return { ok: true, rev };
  }
}
