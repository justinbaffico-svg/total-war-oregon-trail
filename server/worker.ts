import { MAX_SAVE, cleanCode, cleanText, isSlot } from '../src/net/shared';
import { IP_KEY, board, denied, identify, lobby, room, vault, type Env, type Limit } from './env';
export { Board } from './board';
export { Lobby } from './lobby';
export { Room } from './room';
export { Vault } from './vault';

const SEC = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'cache-control': 'no-store' };
const isLocal = (h: string) => h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
/** Same origin only. Local dev servers may talk to a local worker. */
function originOk(req: Request, url: URL): boolean {
  const o = req.headers.get('origin'); if (!o) return req.method === 'GET' && req.headers.get('upgrade') !== 'websocket'; let u: URL; try { u = new URL(o); } catch { return false; }
  return u.host === url.host || (isLocal(u.hostname) && isLocal(url.hostname));
}
async function body(req: Request, max = 4096): Promise<Record<string, unknown> | null> {
  if (!(req.headers.get('content-type') ?? '').includes('application/json') || +(req.headers.get('content-length') ?? 0) > max) return null;
  const t = await req.text(); if (t.length > max) return null; try { const j = JSON.parse(t); return j && typeof j === 'object' && !Array.isArray(j) ? j : null; } catch { return null; }
}

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url); if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    const origin = req.headers.get('origin'), cors: Record<string, string> = origin && originOk(req, url) ? { 'access-control-allow-origin': origin, vary: 'origin' } : {};
    const json = (v: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...SEC, ...cors, ...extra } });
    if (origin && !originOk(req, url)) return json({ ok: false, reason: 'Wrong side of the state line.' }, 403);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' } });
    const ip = req.headers.get('cf-connecting-ip') ?? 'local', path = url.pathname.slice(5), post = req.method === 'POST';
    if (!post && req.method !== 'GET') return json({ ok: false, reason: 'No.' }, 405);
    let key = ''; const limited = async (k: Limit) => { const g = await board(env).guard(ip, k); key = g.key; return !g.ok; }, tagged = () => { const h = new Headers(req.headers); h.set(IP_KEY, key); return new Request(req, { headers: h }); }, slow = () => json({ ok: false, reason: 'Slow down, partner.' }, 429, { 'retry-after': '60' });
    try {
      if (req.headers.get('upgrade') === 'websocket') {
        if (!originOk(req, url)) return json({ ok: false, reason: 'Wrong side of the state line.' }, 403); if (await limited('ws')) return slow();
        if (path === 'lobby/ws') return await lobby(env).fetch(tagged());
        const m = /^room\/([A-Za-z]{4,5})\/ws$/.exec(path), code = m && cleanCode(m[1]); return code ? await room(env, code).fetch(tagged()) : json({ ok: false, reason: 'That is not a room code.' }, 400);
      }
      if (!post) {
        if (path === 'health') return json(await lobby(env).health()); if (await limited('read')) return slow();
        if (path === 'top') return json({ ok: true, rows: await board(env).top(url.searchParams.get('board'), url.searchParams.get('day'), url.searchParams.get('id')) });
        if (path === 'rooms') return json({ ok: true, rooms: await lobby(env).list() });
        return json({ ok: false, reason: 'You have wandered off the trail.' }, 404);
      }
      if (origin === null) return json({ ok: false, reason: 'Wrong side of the state line.' }, 403);
      const b = await body(req, path === 'saves/put' ? MAX_SAVE + 4096 : 4096); if (!b) return json({ ok: false, reason: 'That did not make sense.' }, 400);
      if (path === 'player') { if (await limited('player')) return slow(); const p = await identify(env, b.id, b.token, b.name, key); return denied(p) ? json({ ok: false, reason: p.deny }, 401) : json({ ok: true, name: p.name, elo: p.elo, w: p.w, l: p.l }); }
      if (path === 'score') { if (await limited('score')) return slow(); return json(await board(env).submit(b, key)); }
      if (path === 'link/new' || path === 'link/recovery') { if (await limited('link')) return slow(); const r = await board(env).mintLink(String(b.id), String(b.token), b.name, key, path === 'link/recovery'); return r.ok ? json(r) : json({ ok: false, reason: r.deny, unlinked: r.papers }, 401); }
      if (path === 'link/use') { if (await limited('use')) return slow(); return json(await board(env).useLink(b.code, b.token, b.device)); }
      if (path === 'link/drop') { if (await limited('link')) return slow(); const r = await board(env).dropLink(String(b.id), String(b.token), key, b.others === true); return r.ok ? json(r) : json({ ok: false, reason: r.deny, unlinked: r.papers }, 401); }
      if (path === 'saves' || path === 'saves/get' || path === 'saves/put') {
        if (await limited('save')) return slow(); const p = await identify(env, b.id, b.token, null, key); if (denied(p)) return json({ ok: false, reason: p.deny, unlinked: p.papers }, 401); const v = vault(env, p.id);
        if (path === 'saves') { const [saves, others] = await Promise.all([v.list(), board(env).devices(p.id)]); return json({ ok: true, name: p.name, others: others.length, newest: others.at(-1) ?? null, saves }); }
        if (!isSlot(b.slot)) return json({ ok: false, reason: 'No such slot.' }, 400);
        if (path === 'saves/get') { const s = await v.read(b.slot); return json(s ? { ok: true, ...s } : { ok: false, reason: 'Nothing saved there.' }); }
        const { data, base, at, by } = b; if (typeof data !== 'string' || !data || data.length > MAX_SAVE || !Number.isSafeInteger(base) || !Number.isSafeInteger(at) || typeof by !== 'string' || !/^[a-f0-9]{8,40}$/.test(by)) return json({ ok: false, reason: 'That is not a save.' }, 400);
        return json(await v.write({ slot: b.slot, at: at as number, by, label: cleanText(b.label, 60) || 'Campaign', device: cleanText(b.device, 24) || 'Another device' }, base as number, data));
      }
      if (path === 'rooms') {
        if (await limited('room')) return slow(); const p = await identify(env, b.id, b.token, b.name, key); if (denied(p)) return json({ ok: false, reason: p.deny }, 401);
        const code = await lobby(env).freshRoom(false, p.id, null, !!b.public); return code ? json({ ok: true, code }) : json({ ok: false, reason: 'Every parking lot is full. Try again.' }, 503);
      }
      return json({ ok: false, reason: 'You have wandered off the trail.' }, 404);
    } catch (e) { console.error(path, e); return json({ ok: false, reason: 'The server has died of dysentery. It gets better. Try again.' }, 500); }
  },
} satisfies ExportedHandler<Env>;
