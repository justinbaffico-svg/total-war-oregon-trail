/**
 * Campaign saves shared between a player's own devices.
 * Local storage stays the source of truth for play: everything here runs behind it and may fail without anyone losing a turn.
 * Each slot remembers the server revision it descends from. A device only overwrites what it has already seen, so two
 * devices that both moved on always end in a question, never in a silent loss.
 */
import { SAVE_SLOTS, isSlot, type PutResult, type SaveMeta, type SaveSlot } from './shared';

export const SAVE = 'twot.save.'; const KEY = 'twot.cloud';
export interface LocalSave { label: string; at: number; json: string }
export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type Post = <T>(path: string, body?: Record<string, unknown>, ms?: number) => Promise<T | null>;
export interface CloudDeps { store: Store; post: Post; /** this device in a word or two */ device: string; /** the server's idea of our name */ named(n: string): void; /** the server no longer knows this device */ expelled(): void }
export interface SyncResult { ok: boolean; /** slots replaced by a newer copy */ pulled: SaveMeta[]; /** newer copies of held slots, left alone */ ahead: SaveMeta[]; conflicts: SaveMeta[] }
interface Mark { rev: number; dirty: boolean }
interface State { on: boolean; dev: string; slots: Partial<Record<SaveSlot, Mark>> }
type Refusal = { ok: false; reason?: string; unlinked?: boolean };

const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const pipe = async (u: Uint8Array, t: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([u as Uint8Array<ArrayBuffer>]).stream().pipeThrough(t)).arrayBuffer());
export async function pack(s: string): Promise<string> { return typeof CompressionStream === 'undefined' ? 'js:' + s : 'gz:' + b64(await pipe(new TextEncoder().encode(s), new CompressionStream('gzip'))); }
export async function unpack(s: string): Promise<string> {
  if (s.startsWith('js:')) return s.slice(3); if (!s.startsWith('gz:')) throw new Error('unknown packing');
  return new TextDecoder().decode(await pipe(Uint8Array.from(atob(s.slice(3)), c => c.charCodeAt(0)), new DecompressionStream('gzip')));
}
/** null unless it is a save this game could open */
export function readSave(raw: string | null): LocalSave | null { try { const s = JSON.parse(raw ?? 'null') as LocalSave | null; if (!s || typeof s.json !== 'string' || typeof s.at !== 'number' || typeof s.label !== 'string') return null; const st = JSON.parse(s.json); return st && typeof st.turn === 'number' && typeof st.player === 'string' ? s : null; } catch { return null; } }
export function deviceName(ua = navigator.userAgent, touch = navigator.maxTouchPoints ?? 0): string { return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || /Macintosh/.test(ua) && touch > 1 ? 'iPad' : /Android/.test(ua) ? /Mobile/.test(ua) ? 'Android phone' : 'Android tablet' : /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux PC' : 'Another device'; }

const newDev = () => [...crypto.getRandomValues(new Uint8Array(8))].map(x => x.toString(16).padStart(2, '0')).join('');

export class Cloud {
  /** last time the server and this device agreed */ syncedAt = 0; /** other devices sharing this player; null until asked */ others: number | null = null; newest: string | null = null; /** the last attempt did not get through */ offline = false;
  onChange: () => void = () => {}; /** a push found that another device moved on */ onConflict: () => void = () => {};
  private chain: Promise<unknown> = Promise.resolve(); private queued = false;
  constructor(private d: CloudDeps) {}

  /* state is read fresh each time: another tab may have written it */
  private read(): State { try { const s = JSON.parse(this.d.store.getItem(KEY) ?? 'null') as State | null; if (s && typeof s.dev === 'string' && s.slots) return s; } catch { /* unreadable: start over */ } return { on: false, dev: newDev(), slots: {} }; }
  private edit(f: (s: State) => void) { const s = this.read(); f(s); try { this.d.store.setItem(KEY, JSON.stringify(s)); } catch { /* storage full or blocked */ } return s; }
  get on() { return this.read().on; }
  local(slot: SaveSlot) { return readSave(this.d.store.getItem(SAVE + slot)); }
  /** fresh: this device just joined another player, so nothing it has was ever seen by the server */
  enable(fresh = false) { this.edit(s => { s.on = true; /* a new writer id too: what this browser wrote in an earlier life is not a reason to overwrite */ if (fresh) { s.slots = {}; s.dev = newDev(); } }); this.onChange(); }
  disable() { this.edit(s => { s.on = false; s.slots = {}; s.dev = newDev(); }); this.others = null; this.newest = null; this.syncedAt = 0; this.offline = false; this.onChange(); }

  /** Something was written to a slot on this device. */
  saved(slot: string) {
    if (!this.on || !isSlot(slot)) return; this.edit(s => { s.slots[slot] = { rev: s.slots[slot]?.rev ?? 0, dirty: true }; });
    if (this.queued) return; this.queued = true; void this.run(async () => { this.queued = false; const c = await this.push(); this.onChange(); if (c.length) this.onConflict(); });
  }
  private run<T>(f: () => Promise<T>): Promise<T> { const p = this.chain.then(f); this.chain = p.catch(e => console.error('cloud', e)); return p; }
  private async ask<T extends { ok: true }>(path: string, body: Record<string, unknown> = {}, ms = 12000): Promise<T | Refusal> {
    const r = await this.d.post<T | Refusal>(path, body, ms); this.offline = !r; if (!r) return { ok: false }; if (!r.ok && (r as Refusal).unlinked && this.on) { this.disable(); this.d.expelled(); } return r;
  }
  private async push(): Promise<SaveMeta[]> {
    const out: SaveMeta[] = [];
    for (const slot of SAVE_SLOTS) {
      const s = this.read(), m = s.slots[slot], raw = this.d.store.getItem(SAVE + slot), save = readSave(raw); if (!s.on || !m?.dirty || !save) continue;
      const r = await this.ask<{ ok: true; rev: number }>('saves/put', { slot, base: m.rev, at: save.at, label: save.label, device: this.d.device, by: s.dev, data: await pack(raw!) }, 20000) as PutResult | Refusal;
      if (r.ok) { this.syncedAt = Date.now(); this.edit(x => { x.slots[slot] = { rev: r.rev, dirty: this.d.store.getItem(SAVE + slot) !== raw }; }); } else if ('conflict' in r && r.conflict) out.push(r.conflict); else if (this.offline) break;
    }
    return out;
  }
  /** null = could not be fetched or is not a save */
  private async fetch(slot: SaveSlot): Promise<{ meta: SaveMeta; raw: string; save: LocalSave } | null> {
    const r = await this.ask<{ ok: true; meta: SaveMeta; data: string }>('saves/get', { slot }, 20000); if (!r.ok) return null;
    try { const raw = await unpack(r.data), save = readSave(raw); return save ? { meta: r.meta, raw, save } : null; } catch (e) { console.error('cloud save', slot, e); return null; }
  }
  private put(slot: SaveSlot, raw: string, mark: Mark): boolean { try { this.d.store.setItem(SAVE + slot, raw); } catch { return false; } this.edit(s => { s.slots[slot] = mark; }); return true; }

  /** Trade news with the server. Held slots are being played right now: newer copies are reported, not applied. */
  sync(hold: SaveSlot[] = []): Promise<SyncResult> {
    return this.run(async () => {
      const out: SyncResult = { ok: false, pulled: [], ahead: [], conflicts: [] }; if (!this.on) return out;
      const r = await this.ask<{ ok: true; name: string; others: number; newest: string | null; saves: SaveMeta[] }>('saves'); if (!r.ok) { this.onChange(); return out; }
      this.others = r.others; this.newest = r.newest; this.d.named(r.name);
      for (const slot of SAVE_SLOTS) {
        const s = this.read(), head = r.saves.find(x => x.slot === slot), here = this.local(slot), m = s.slots[slot] ?? { rev: 0, dirty: !!here };
        const mark = (x: Mark) => this.edit(q => { q.slots[slot] = x; });
        if (!head) { if (here) mark({ rev: 0, dirty: true }); continue; }
        if (here && head.rev === m.rev) { mark(m); continue; }
        if (here && head.by === s.dev) { mark({ rev: head.rev, dirty: true }); continue; }
        if (here && m.dirty) { mark(m); const f = await this.fetch(slot); if (f && f.save.json === this.local(slot)?.json) mark({ rev: f.meta.rev, dirty: false }); else out.conflicts.push(f?.meta ?? head); continue; }
        if (hold.includes(slot)) { out.ahead.push(head); continue; }
        const f = await this.fetch(slot); if (!f) continue; const now = this.read().slots[slot]; if (now?.dirty) continue; /* saved here while we were fetching: next round sorts it out */
        if (this.put(slot, f.raw, { rev: f.meta.rev, dirty: false })) out.pulled.push(f.meta);
      }
      for (const c of await this.push()) if (!out.conflicts.some(x => x.slot === c.slot)) out.conflicts.push(c);
      out.ok = !this.offline; if (out.ok) this.syncedAt = Date.now(); this.onChange(); return out;
    });
  }
  /** a manual slot nobody uses, for whichever save loses an argument */
  spare(): SaveSlot | null { return (['1', '2', '3'] as const).find(s => !this.d.store.getItem(SAVE + s)) ?? null; }
  /** What a newer copy holds, without touching anything. */
  peek(slot: SaveSlot): Promise<LocalSave | null> { return this.run(async () => (await this.fetch(slot))?.save ?? null); }
  /** Settle an argument. The other copy moves to a spare slot when `park` is set and there is one. Returns false when nothing was changed. */
  settle(slot: SaveSlot, keep: 'here' | 'there', park = true): Promise<{ ok: boolean; parked: SaveSlot | null }> {
    return this.run(async () => {
      const no = { ok: false, parked: null }, there = await this.fetch(slot), here = this.local(slot); if (!there) return no; const win = keep === 'here' ? here : there.save, lose = keep === 'here' ? there.save : here; if (!win) return no;
      let parked: SaveSlot | null = null; const spot = park && lose ? this.spare() : null;
      /* the parked copy must never look like the most recent game */
      if (spot && lose) { if (this.put(spot, JSON.stringify({ ...lose, at: Math.min(lose.at, win.at - 1) }), { rev: this.read().slots[spot]?.rev ?? 0, dirty: true })) parked = spot; else return no; }
      if (keep === 'here') this.edit(s => { s.slots[slot] = { rev: there.meta.rev, dirty: true }; }); else if (!this.put(slot, there.raw, { rev: there.meta.rev, dirty: false })) return { ok: false, parked };
      await this.push(); this.onChange(); return { ok: true, parked };
    });
  }
}
