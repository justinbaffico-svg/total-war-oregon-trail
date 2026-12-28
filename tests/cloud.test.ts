/** Two browsers, one player: the real client sync against the real Worker, Board and Vault. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Cloud, SAVE, deviceName, pack, readSave, unpack, type LocalSave } from '@/net/cloud';
import { LINK_MS, MAX_SAVE, cleanLink, spaced, type SaveSlot } from '@/net/shared';
import { person, world, type World } from './net-worker';
vi.mock('cloudflare:workers', () => ({ DurableObject: class { constructor(public ctx: unknown, public env: unknown) {} } }));

let w: World; beforeEach(async () => { w = await world(); }); afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const save = (turn: number, at = turn * 1000, player = 'stumptown'): LocalSave => ({ label: `${player}, turn ${turn}`, at, json: JSON.stringify({ turn, player, pad: 'x'.repeat(300) }) });
/** a browser: storage, papers, a radio that can fail */
function browser(name: string, who = person(name)) {
  const m = new Map<string, string>(), b = {
    m, who, up: true, /** the server hears us but we never hear back */ deaf: false, gate: null as Promise<void> | null, expelled: 0, conflicts: 0, cloud: null as unknown as Cloud,
    store: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } },
    async post<T>(path: string, body?: Record<string, unknown>): Promise<T | null> { if (!b.up) return null; const r = await w.post(path, { ...b.who, ...body }); if (b.gate) await b.gate; return b.deaf ? null : r as T; },
    play(turn: number, slot: SaveSlot = 'auto', at?: number, player?: string) { m.set(SAVE + slot, JSON.stringify(save(turn, at, player))); b.cloud.saved(slot); }, turn: (slot: SaveSlot = 'auto') => { const s = readSave(m.get(SAVE + slot) ?? null); return s ? JSON.parse(s.json).turn as number : null; },
    async idle() { for (let i = 0; i < 40; i++) await new Promise(r => setImmediate(r)); await (b.cloud as unknown as { chain: Promise<unknown> }).chain; },
  };
  b.cloud = new Cloud({ store: b.store, post: b.post, device: name, named: n => { b.who = { ...b.who, name: n }; }, expelled: () => { b.expelled++; } }); b.cloud.onConflict = () => { b.conflicts++; }; return b;
}
type B = ReturnType<typeof browser>;
async function link(a: B, b: B) { const c = await a.post<any>('link/new'); a.cloud.enable(); const token = person('t').token, r = await b.post<any>('link/use', { code: c.code, token, device: 'iPhone' }); expect(r.ok).toBe(true); b.who = { id: r.id, token, name: r.name }; b.cloud.enable(true); await a.cloud.sync(); return b.cloud.sync(); }
async function pair() { const a = browser('Mac'), b = browser('iPhone'); a.play(5); a.play(3, '2'); const first = await link(a, b); return { a, b, first }; }

describe('linking', () => {
  it('a code works once, for ten minutes, however it is typed', async () => {
    const a = person('Gary'), c = await w.post('link/new', a); expect(c.code).toMatch(/^[A-Z]{8}$/); expect(cleanLink(` ${spaced(c.code).toLowerCase()} `)).toBe(c.code);
    const t = person('x').token, r = await w.post('link/use', { code: spaced(c.code).toLowerCase(), token: t, device: 'iPhone <b>' }); expect(r).toMatchObject({ ok: true, id: a.id, name: 'Gary' }); expect(r.token).toBeUndefined();
    expect((await w.post('link/use', { code: c.code, token: person('y').token })).ok).toBe(false); expect(await w.post('player', { id: a.id, token: t })).toMatchObject({ ok: true, name: 'Gary' });
    const d = await w.post('link/new', a); vi.setSystemTime(Date.now() + LINK_MS + 1); expect((await w.post('link/use', { code: d.code, token: person('z').token })).ok).toBe(false);
  });
  it('a new code voids the last one, and guessing is limited', async () => {
    const a = person('Gary'), one = await w.post('link/new', a), two = await w.post('link/new', a); expect((await w.post('link/use', { code: one.code, token: person('q').token })).ok).toBe(false); expect((await w.post('link/use', { code: two.code, token: person('q').token })).ok).toBe(true);
    let slow = 0; for (let i = 0; i < 40; i++) if ((await w.post('link/use', { code: 'ABCDEFGH', token: person('q').token }, '9.9.9.9')).status === 429) slow++; expect(slow).toBe(10);
  });
  it('nobody gets in without papers', async () => {
    const a = person('Gary'); await w.post('player', a); const crook = { ...a, token: person('x').token }; for (const p of ['saves', 'saves/get', 'saves/put', 'link/new', 'link/recovery', 'link/drop']) expect(await w.post(p, { ...crook, slot: 'auto' }), p).toMatchObject({ status: 401, ok: false, unlinked: true });
    expect(await w.post('link/use', { code: 'ABCDEFGH', token: 'nope' })).toMatchObject({ ok: false });
  });
  it('a recovery code survives use and dies with "unlink all others"', async () => {
    const a = person('Gary'), r = await w.post('link/recovery', a); expect(r.code).toHaveLength(16); const t1 = person('p').token, t2 = person('p').token; vi.setSystemTime(Date.now() + 400 * 86400e3);
    for (const token of [t1, t2]) expect((await w.post('link/use', { code: r.code, token })).ok).toBe(true); expect((await w.post('saves', a)).others).toBe(2);
    expect(await w.post('link/drop', { id: a.id, token: t2, others: true })).toMatchObject({ ok: true, left: false }); for (const token of [a.token, t1]) expect((await w.post('saves', { id: a.id, token })).status).toBe(401); expect((await w.post('saves', { id: a.id, token: t2 })).others).toBe(0); expect((await w.post('link/use', { code: r.code, token: person('p').token })).ok).toBe(false);
  });
  it('either device can leave and the other keeps the player', async () => {
    for (const first of [true, false]) { const a = person('Gary'), c = await w.post('link/new', a), b = { id: a.id, token: person('p').token }; await w.post('link/use', { code: c.code, token: b.token }); const [go, stay] = first ? [a, b] : [b, a]; expect(await w.post('link/drop', go)).toMatchObject({ ok: true, left: true }); expect((await w.post('saves', go)).status).toBe(401); expect((await w.post('saves', stay))).toMatchObject({ ok: true, others: 0 }); expect(await w.post('link/drop', stay)).toMatchObject({ ok: true, left: false }); }
  });
});

describe('back and forth', () => {
  it('a new device receives everything, then each picks up where the other stopped', async () => {
    const { a, b, first } = await pair(); expect(first.pulled.map(x => x.slot).sort()).toEqual(['2', 'auto']); expect([b.turn(), b.turn('2'), first.conflicts.length]).toEqual([5, 3, 0]);
    for (let t = 6; t < 14; t += 2) { b.play(t); await b.idle(); expect((await a.cloud.sync()).conflicts).toEqual([]); expect(a.turn()).toBe(t); a.play(t + 1); await a.idle(); expect((await b.cloud.sync()).pulled.length).toBe(1); expect(b.turn()).toBe(t + 1); } expect(a.conflicts + b.conflicts).toBe(0);
  });
  it('both moved on: nothing is overwritten until somebody chooses, and the loser is parked', async () => {
    for (const keep of ['here', 'there'] as const) {
      const { a, b } = await pair(); a.play(8, 'auto', 8000); await a.idle(); b.play(7, 'auto', 9000); await b.idle(); expect(b.conflicts).toBe(1); expect(b.turn()).toBe(7); const r = await b.cloud.sync(); expect(r.conflicts[0]).toMatchObject({ slot: 'auto', label: 'stumptown, turn 8', device: 'Mac' });
      expect(await b.cloud.settle('auto', keep)).toEqual({ ok: true, parked: '1' }); expect([b.turn(), b.turn('1')]).toEqual(keep === 'here' ? [7, 8] : [8, 7]);
      const at = (s: SaveSlot) => b.cloud.local(s)!.at; expect(at('1')).toBeLessThan(at('auto')); await a.cloud.sync(); expect([a.turn(), a.turn('1')]).toEqual([b.turn(), b.turn('1')]); expect((await b.cloud.sync()).conflicts).toEqual([]);
    }
  });
  it('a game in progress is told, not replaced', async () => {
    const { a, b } = await pair(); b.play(9); await b.idle(); const r = await a.cloud.sync(['auto']); expect(r.ahead[0]).toMatchObject({ slot: 'auto', device: 'iPhone' }); expect(a.turn()).toBe(5); expect(JSON.parse((await a.cloud.peek('auto'))!.json).turn).toBe(9); expect(a.turn()).toBe(5); expect(await a.cloud.settle('auto', 'there', false)).toEqual({ ok: true, parked: null }); expect(a.turn()).toBe(9); expect(a.cloud.spare()).toBe('1');
  });
  it('turns played without a signal arrive later', async () => {
    const { a, b } = await pair(); b.up = false; b.play(6); await b.idle(); b.play(7); await b.idle(); expect(b.cloud.offline).toBe(true); expect((await b.cloud.sync()).ok).toBe(false); b.up = true; expect((await b.cloud.sync()).conflicts).toEqual([]); await a.cloud.sync(); expect(a.turn()).toBe(7);
  });
  it('a lost answer is not mistaken for another device', async () => {
    const { a, b } = await pair(); a.deaf = true; a.play(6); await a.idle(); a.deaf = false; a.play(7); await a.idle(); expect(a.conflicts).toBe(0); a.deaf = true; a.play(8); await a.idle(); a.deaf = false; expect((await a.cloud.sync()).conflicts).toEqual([]); await b.cloud.sync(); expect(b.turn()).toBe(8);
  });
  it('a turn finished while the last one is being sent is sent too', async () => {
    const { a, b } = await pair(); let open = () => {}; a.gate = new Promise(r => { open = r; }); a.play(6); for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); a.play(7); open(); a.gate = null; await a.idle(); await b.cloud.sync(); expect(b.turn()).toBe(7);
  });
  it('linking a device that already has its own campaign asks', async () => {
    const a = browser('Mac'), b = browser('iPhone'); a.play(5); b.play(20, 'auto', 1, 'chaz'); const r = await link(a, b); expect(r.conflicts.length).toBe(1); expect([a.turn(), b.turn()]).toEqual([5, 20]);
  });
  it('the same campaign on both sides is not an argument', async () => { const a = browser('Mac'), b = browser('iPhone'); a.play(5); b.play(5); const r = await link(a, b); expect(r.conflicts).toEqual([]); });
  it('relinking the same browser does not overwrite what the other did meanwhile', async () => {
    const { a, b } = await pair(); b.play(6); await b.idle(); await b.post('link/drop'); b.cloud.disable(); b.play(9); const r = await link(a, b); expect(r.conflicts.length).toBe(1); await a.cloud.sync(); expect(a.turn()).toBe(6);
  });
  it('an expelled device finds out, keeps its saves and stops sending', async () => {
    const { a, b } = await pair(); await a.post('link/drop', { others: true }); b.play(9); await b.idle(); expect([b.expelled, b.cloud.on, b.turn()]).toEqual([1, false, 9]); await a.cloud.sync(); expect(a.turn()).toBe(5);
  });
  it('a changed callsign follows along', async () => { const { a, b } = await pair(); await a.post('player', { name: 'New Gary' }); await b.cloud.sync(); expect(b.who.name).toBe('New Gary'); });
  it('nothing is sent until sharing is switched on', async () => { const a = browser('Mac'), spy = vi.spyOn(a, 'post'); a.play(5); await a.idle(); await a.cloud.sync(); expect(spy).not.toHaveBeenCalled(); });
  it('full slots: the choice still works, nothing is parked', async () => { const { a, b } = await pair(); for (const s of ['1', '3'] as const) a.play(1, s); await a.idle(); await b.cloud.sync(); a.play(8); await a.idle(); b.play(7); await b.idle(); expect(await b.cloud.settle('auto', 'there')).toEqual({ ok: true, parked: null }); expect(b.turn()).toBe(8); });
});

describe('the vault', () => {
  it('refuses rubbish', async () => { const a = person('Gary'), good = { ...a, slot: 'auto', base: 0, at: 1, by: 'abcdef0123456789', label: 'x', device: 'Mac', data: 'js:{}' }; for (const bad of [{ slot: '9' }, { data: '' }, { data: 5 }, { data: 'x'.repeat(MAX_SAVE + 1) }, { base: 1.5 }, { by: 'DROP TABLE' }, { at: 'now' }]) expect((await w.post('saves/put', { ...good, ...bad })).status, JSON.stringify(bad).slice(0, 60)).toBe(400); expect(await w.post('saves/put', good)).toMatchObject({ ok: true, rev: 1 }); expect(await w.post('saves/get', { ...person('Moss'), slot: 'auto' })).toMatchObject({ ok: false }); });
  it('packs small and unpacks exactly', async () => { vi.unstubAllGlobals(); const s = JSON.stringify({ a: 'Yellowstone ❄️'.repeat(4000) }), p = await pack(s); expect(p.length).toBeLessThan(s.length / 20); expect(await unpack(p)).toBe(s); expect(await unpack('js:' + s)).toBe(s); });
  it('a damaged download changes nothing here', async () => { const { a, b } = await pair(); await w.post('saves/put', { ...a.who, slot: 'auto', base: 1, at: 1, by: 'abcdef0123456789', label: 'x', device: 'x', data: 'gz:AAAA' }); vi.spyOn(console, 'error').mockImplementation(() => {}); expect((await b.cloud.sync()).pulled).toEqual([]); expect(b.turn()).toBe(5); });
  it('knows a phone when it sees one', () => { expect(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)')).toBe('iPhone'); expect(deviceName('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('iPad'); expect(deviceName('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe('Mac'); });
});
