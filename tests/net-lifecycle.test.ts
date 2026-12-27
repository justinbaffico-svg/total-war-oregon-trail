/** The real Room, Lobby and Board, wired together, through the awkward moments. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dailyChallenge, maxScore } from '@/online/rules';
import { person, settle, world, type World } from './net-worker';
vi.mock('cloudflare:workers', () => ({ DurableObject: class { constructor(public ctx: unknown, public env: unknown) {} } }));

let w: World; beforeEach(async () => { w = await world(); }); afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
type Line = Awaited<ReturnType<World['open']>>; const army = (faction: string, ...units: string[]) => ({ t: 'army', army: { faction, name: '', units } });
/** two players in a room with a battle running; rated unless told otherwise */
async function fight(o: { ranked?: boolean; live?: boolean } = {}) {
  const a = person('Gary'), b = person('Moss'); for (const p of [a, b]) await w.board.auth(p.id, p.token, p.name, 'local'); const code = await w.lobby.freshRoom(o.ranked ?? true, a.id, b.id), H = await w.open(code), G = await w.open(code); await H.say({ t: 'hello', ...a }); await G.say({ t: 'hello', ...b });
  await H.say(army('dads', 'cargo_shorts')); await G.say(army('chaz', 'black_bloc')); const go = async () => { const rev = H.ws.last('room').room.rev; await H.say({ t: 'ready', on: true, rev }); await G.say({ t: 'ready', on: true, rev }); await w.pass(3100); const id = H.ws.last('start').room.id as string; if (o.live !== false) for (const l of [H, G]) await l.say({ t: 'live', id }); return id; }, id = await go();
  const elo = async (p: { id: string; token: string }) => (await w.board.auth(p.id, p.token, null, 'local')).elo as number, state = () => w.raw('R' + code).s; return { a, b, code, H, G, id, go, elo, state };
}
const back = async (code: string, p: ReturnType<typeof person>): Promise<Line> => { const l = await w.open(code); await l.say({ t: 'hello', ...p }); return l; };

describe('papers', () => {
  it('a socket belongs to the first player who used it', async () => {
    const f = await fight(), c = person('Crook'); await f.G.say({ t: 'hello', ...c }); expect(f.G.ws.closed).toBe(4400); await w.pass(1); expect(f.state().guest.id).toBe(f.b.id);
    const code = await w.lobby.freshRoom(false, f.a.id, null), l = await w.open(code), one = l.say({ t: 'hello', ...f.a }), two = l.say({ t: 'hello', ...c }); await Promise.all([one, two]); expect(l.ws.closed).toBe(4400); expect(w.raw('R' + code).s.guest).toBeNull();
  });
  it('saying hello again neither reseats anybody nor refills the allowance', async () => {
    const f = await fight(), n = f.H.ws.inbox.length; for (let i = 0; i < 200; i++) await f.H.say({ t: 'hello', ...f.a }); expect(f.H.ws.inbox.length - n).toBeLessThan(125); expect(f.state().host.id).toBe(f.a.id); expect(f.state().host.gone).toBe(0);
  });
  it('registration is limited at the board, whichever door is used', async () => {
    let ok = 0; for (let i = 0; i < 30; i++) { const l = await w.open('lobby', 'hash1'); await l.say({ t: 'hello', ...person('Bot') }); if (l.ws.got('stats').length) ok++; await l.cut(); } expect(ok).toBe(20);
    expect((await w.board.auth(...Object.values(person('Bot')).slice(0, 2), 'Bot', 'hash1')).deny).toMatch(/Too many/); expect((await w.board.auth(...Object.values(person('Bot')).slice(0, 2), 'Bot', null)).deny).toBeTruthy(); expect((await w.board.auth(...Object.values(person('New')).slice(0, 2), 'New', 'hash2')).elo).toBe(1000);
  });
  it('a crowd saying hello causes one broadcast, not one each', async () => {
    const first = await w.open('lobby'); await first.say({ t: 'hello', ...person('First') }); await w.pass(5000); const n = first.ws.got('stats').length; const all = []; for (let i = 0; i < 20; i++) { const l = await w.open('lobby'); await l.say({ t: 'hello', ...person('P' + i) }); all.push(l); expect(l.ws.got('stats').length).toBeGreaterThan(0); } expect(first.ws.got('stats').length - n).toBeLessThanOrEqual(1); await w.pass(2100); expect(first.ws.got('stats').length - n).toBeLessThanOrEqual(2); expect(first.ws.last('stats').online).toBe(21);
  });
});

describe('settlement', () => {
  it('agreement is rated once, tied to the match id', async () => {
    const f = await fight(); await f.H.say({ t: 'report', id: 'some-other-match', winner: 0 }); expect(f.H.ws.got('reported').length).toBe(0); await f.H.say({ t: 'report', id: f.id, winner: 0 }); expect(f.H.ws.last('reported').id).toBe(f.id); await f.G.say({ t: 'report', id: f.id, winner: 0 }); expect(f.G.ws.last('outcome').outcome).toMatchObject({ winner: 'host', reason: 'agreed', elo: { host: { after: 1016 }, guest: { after: 984 } } });
    await f.H.say({ t: 'report', id: f.id, winner: 0 }); await f.G.say({ t: 'report', id: f.id, winner: 0 }); expect(f.G.ws.got('outcome').length).toBe(1); expect(await f.elo(f.a)).toBe(1016); const id2 = await f.go(); expect(id2).not.toBe(f.id);
  });
  it('contradiction, doubt, and changing your story change no ratings', async () => {
    for (const [h, g] of [[0, 1], [0, null], [null, null]] as const) { const f = await fight(); await f.H.say({ t: 'report', id: f.id, winner: h }); await f.G.say({ t: 'report', id: f.id, winner: g }); expect(f.H.ws.last('outcome').outcome).toMatchObject({ winner: null, reason: 'disputed' }); expect(await f.elo(f.a)).toBe(1000); }
    const f = await fight(); await f.G.say({ t: 'report', id: f.id, winner: 1 }); await f.G.say({ t: 'report', id: f.id, winner: 0 }); await f.H.say({ t: 'report', id: f.id, winner: 0 }); expect(f.H.ws.last('outcome').outcome.winner).toBeNull();
  });
  it('leaving while the rating is being written waits its turn', async () => {
    const f = await fight(), real = w.raw('Bmain').rated.bind(w.raw('Bmain')); let open = () => {}; const gate = new Promise<void>(r => { open = r; }); w.raw('Bmain').rated = async (...a: unknown[]) => { await gate; return real(...a); };
    await f.H.say({ t: 'report', id: f.id, winner: 1 }); const done = f.G.say({ t: 'report', id: f.id, winner: 1 }); await settle(); const leaving = [f.H.say({ t: 'leave' }), f.G.cut()]; await settle(); expect(f.state().host.id).toBe(f.a.id); expect(f.H.ws.got('outcome').length).toBe(0); open(); await Promise.all([done, ...leaving]); await settle();
    expect(await f.elo(f.a)).toBe(984); expect(await f.elo(f.b)).toBe(1016); expect(f.state().host.id).toBe(f.b.id); expect(f.state().phase).toBe('lobby');
  });
  it('a rating office that is down is asked again, and a restart does not lose the verdict', async () => {
    const f = await fight(), B = w.raw('Bmain'), real = B.rated.bind(B); let calls = 0; B.rated = async (...a: unknown[]) => { calls++; if (calls === 1) { real(...a); throw new Error('lost the answer'); } if (calls === 2) throw new Error('down'); return real(...a); }; vi.spyOn(console, 'error').mockImplementation(() => {});
    await f.H.say({ t: 'report', id: f.id, winner: 0 }); await f.G.say({ t: 'report', id: f.id, winner: 0 }); expect(f.G.ws.got('outcome').length).toBe(0); await f.H.say({ t: 'ready', on: true, rev: 1 }); expect(f.state().phase).toBe('playing'); w.evict('R' + f.code); await w.pass(12000); expect(f.G.ws.last('outcome').outcome.elo.host).toEqual({ before: 1000, after: 1016 }); expect(await f.elo(f.a)).toBe(1016);
  });
});

describe('disconnects', () => {
  it('a report cannot beat the reconnect grace, and coming back in time saves the match', async () => {
    const f = await fight(); await f.G.cut(); await f.H.say({ t: 'report', id: f.id, winner: 0 }); await w.pass(16000); expect(f.H.ws.got('outcome').length).toBe(0); const G2 = await back(f.code, f.b); expect(G2.ws.last('start').room.id).toBe(f.id); await w.pass(14000); expect(f.H.ws.got('outcome').length).toBe(0); await G2.say({ t: 'report', id: f.id, winner: 0 }); expect(f.H.ws.last('outcome').outcome.reason).toBe('agreed');
  });
  it('twenty seconds away is a forfeit', async () => { const f = await fight(); await f.G.cut(); await w.pass(19500); expect(f.H.ws.got('forfeit').length).toBe(0); await w.pass(1000); expect(f.H.ws.last('forfeit')).toMatchObject({ id: f.id, winner: 0 }); expect(f.H.ws.last('outcome').outcome).toMatchObject({ winner: 'host', reason: 'forfeit', elo: { host: { after: 1016 } } }); });
  it('a report made before the line dropped still stands, and can be repeated after reconnecting', async () => {
    const f = await fight(); await f.G.say({ t: 'report', id: f.id, winner: 1 }); await f.G.cut(); await w.pass(5000); await f.H.say({ t: 'report', id: f.id, winner: 1 }); expect(f.H.ws.last('outcome').outcome).toMatchObject({ winner: 'guest', reason: 'agreed' });
    /* the report itself was lost: the client says it again after its papers are checked */ const id = (await f.H.ws.last('room')).room.id; const G2 = await back(f.code, f.b); expect(G2.ws.last('room').room.id).toBe(id); const rev = G2.ws.last('room').room.rev; await f.H.say({ t: 'ready', on: true, rev }); await G2.say({ t: 'ready', on: true, rev }); await w.pass(3100); const id2 = G2.ws.last('start').room.id; for (const l of [f.H, G2]) await l.say({ t: 'live', id: id2 }); await f.H.say({ t: 'report', id: id2, winner: 0 }); await G2.cut(); await w.pass(8000); const G3 = await back(f.code, f.b); await G3.say({ t: 'report', id: id2, winner: 0 }); expect(G3.ws.last('reported').id).toBe(id2); expect(f.H.ws.last('outcome').outcome).toMatchObject({ winner: 'host', reason: 'agreed' });
  });
  it('reporter leaves for good: the match is still settled, then the seat empties', async () => { const f = await fight(); await f.H.say({ t: 'report', id: f.id, winner: 1 }); await f.H.say({ t: 'leave' }); expect(f.G.ws.got('outcome').length).toBe(0); await f.G.say({ t: 'report', id: f.id, winner: 1 }); expect(f.G.ws.last('outcome').outcome.winner).toBe('guest'); expect(f.G.ws.last('room')).toMatchObject({ you: 'host' }); expect(await f.elo(f.a)).toBe(984); });
  it('walking out mid-battle loses it', async () => { const f = await fight(); await f.H.say({ t: 'leave' }); expect(f.G.ws.last('outcome').outcome).toMatchObject({ winner: 'guest', reason: 'forfeit' }); expect(await f.elo(f.a)).toBe(984); expect(f.G.ws.last('room').you).toBe('host'); });
  it('both away: whoever returns first wins, nobody returning settles nothing', async () => {
    const f = await fight(); await f.G.cut(); await w.pass(5000); await f.H.cut(); await w.pass(17000); const H2 = await back(f.code, f.a); expect(H2.ws.last('outcome').outcome).toMatchObject({ winner: 'host', reason: 'forfeit' });
    const g = await fight(); await g.G.cut(); await g.H.cut(); await w.pass(25000); expect(await g.elo(g.a)).toBe(1000); expect(g.state()?.phase ?? 'closed').not.toBe('playing');
  });
});

describe('battles that never happen', () => {
  it('no battlefield within a minute calls it off', async () => { const f = await fight({ live: false }); await f.H.say({ t: 'live', id: f.id }); await w.pass(55000); expect(f.H.ws.got('abort').length).toBe(0); await w.pass(6000); expect(f.H.ws.last('abort').id).toBe(f.id); expect(f.G.ws.last('outcome').outcome).toMatchObject({ winner: null, reason: 'aborted' }); expect(f.state().phase).toBe('lobby'); expect(await f.elo(f.b)).toBe(1000); });
  it('either side can call it off early, but not once both are in', async () => { const f = await fight({ live: false }); await f.G.say({ t: 'abort', id: f.id }); expect(f.H.ws.last('outcome').outcome.reason).toBe('aborted'); const g = await fight(); await g.G.say({ t: 'abort', id: g.id }); expect(g.H.ws.got('abort').length).toBe(0); expect(g.state().phase).toBe('playing'); });
  it('nothing lasts longer than forty minutes', async () => { const f = await fight(); await w.pass(39 * 60e3); expect(f.state().phase).toBe('playing'); await w.pass(61e3); expect(f.H.ws.last('outcome').outcome.reason).toBe('aborted'); expect(f.state().phase).toBe('lobby'); });
});

describe('lobby and daily', () => {
  it('changing the battlefield un-readies both, and a ready for the old one is refused', async () => {
    const a = person('Gary'), b = person('Moss'); for (const p of [a, b]) await w.board.auth(p.id, p.token, p.name, 'local'); const code = await w.lobby.freshRoom(false, a.id, null), H = await w.open(code), G = await w.open(code); await H.say({ t: 'hello', ...a }); await G.say({ t: 'hello', ...b }); await H.say(army('dads', 'cargo_shorts')); await G.say(army('chaz', 'black_bloc')); const rev = G.ws.last('room').room.rev; await G.say({ t: 'ready', on: true, rev }); expect(G.ws.last('room').room.guest.ready).toBe(true);
    await H.say({ t: 'opts', opts: { mode: 'siege' } }); expect(G.ws.last('room').room).toMatchObject({ guest: { ready: false }, opts: { mode: 'siege' } }); await G.say({ t: 'ready', on: true, rev }); expect(G.ws.last('error').reason).toMatch(/changed/); expect(G.ws.last('room').room.guest.ready).toBe(false); await G.say({ t: 'ready', on: true, rev: G.ws.last('room').room.rev }); expect(G.ws.last('room').room.guest.ready).toBe(true);
  });
  it('the daily takes today’s battle, today’s army and possible scores', async () => {
    const p = person('Gary'), day = '2031-04-15', d = dailyChallenge(day).setup, me = d.sides[0].faction, sub = (o: object) => w.board.submit({ ...p, board: 'daily', day, faction: me, score: 5000, detail: 'x', ...o }, 'local'); expect((await sub({})).ok).toBe(true); expect((await sub({ score: maxScore(d) })).ok).toBe(true); expect((await sub({ score: maxScore(d) + 1 })).ok).toBe(false); expect((await sub({ faction: d.sides[1].faction })).ok).toBe(false); expect((await sub({ faction: null })).ok).toBe(false);
    for (const x of ['2031-04-14', '2031-04-16']) expect((await sub({ day: x, faction: dailyChallenge(x).setup.sides[0].faction })).ok).toBe(false); vi.setSystemTime(Date.parse('2031-04-16T00:20:00Z')); expect((await sub({})).ok).toBe(true); vi.setSystemTime(Date.parse('2031-04-16T00:40:00Z')); expect((await sub({})).ok).toBe(false);
  });
});
