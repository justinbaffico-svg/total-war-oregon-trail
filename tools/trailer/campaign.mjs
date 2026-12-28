import { browser, open, run, still, shot } from './rig.mjs'; import { readFileSync } from 'node:fs'; const dir = readFileSync(new URL('./director.js', import.meta.url), 'utf8');
export async function stage(p, f = 'stumptown') {
  await p.evaluate(dir); await p.evaluate(async f => { void app.leaveTitle(async () => app.start(app.debugNew(f), true)); while (!(app.game?.view?.rig)) await new Promise(r => __real.st(r, 60)); await new Promise(r => __real.st(r, 3500)); window.g = app.game; window.V = g.view; window.R = V.rig; window.S = g.sim.state;
    D.rig = (x, z, zoom, yaw = 0) => { R.fly = 0; R.tx = R.x = x; R.tz = R.z = z; R.tZoom = R.zoom = zoom; R.tYaw = R.yaw = yaw; }; D.rigTo = (a, b, k) => D.rig(...D.mix(a, b, k)); D.pos = id => { const q = app.debugPos(id); return [q.x, q.z]; }; D.own = (id, o) => { S.regions[id].owner = o; }; document.querySelectorAll('.toast').forEach(e => e.remove()); }, f); await p.waitForTimeout(1500);
  await p.evaluate(() => __vc.start()); await run(p, 1.5);
}
if (process.argv[1].endsWith('/campaign.mjs')) {
  const b = await browser(), p = await open(b); await stage(p); console.log(await p.evaluate(() => JSON.stringify({ pdx: D.pos('portland'), sea: D.pos('seattle'), slc: D.pos('saltlake'), turn: S.turn, month: S.month, regs: Object.fromEntries(Object.entries(S.regions).map(([k, r]) => [k, r.owner])), arm: Object.values(S.armies).filter(a => a.faction === S.player || a.faction === 'chaz').map(a => [a.id, a.faction, a.pos, a.mp, a.hasParty, a.units.length]) })));
  const cam = async (n, a, hud) => { await p.evaluate(([a, hud]) => { document.body.classList.toggle('noui', !hud); D.rig(...a); }, [a, hud]); for (let i = 0; i < 4; i++) { await p.evaluate(a => D.rig(...a), a); await run(p, .15); } await still(p, 'c-' + n); };
  const [px, pz] = await p.evaluate(() => D.pos('portland')), [sx, sz] = await p.evaluate(() => D.pos('seattle'));
  await cam('west', [112, 96, 0], 0); await cam('mid', [px + 14, pz, .38], 0); await cam('pdx', [px, pz, .62], 0); await cam('pdx2', [px, pz, .78, .4], 0); await cam('sea', [sx, sz, .74, -.3], 0); await cam('low', [px, pz + 1, .95, .1], 0); await cam('hud', [px + 2, pz - 2, .6], 1);
  await p.evaluate(() => { V.select({ kind: 'region', id: 'portland' }); }); await run(p, .8); await still(p, 'c-region'); console.log(await p.evaluate(() => [...document.querySelectorAll('#ui [role=tab], #ui button')].filter(b => b.offsetParent).map(b => (b.textContent.trim() || b.getAttribute('aria-label') || b.dataset.tip || b.className).slice(0, 26)).join(' | ')));
  await p.evaluate(() => { const own = { stumptown: ['bend', 'yakima', 'bellingham', 'seattle', 'spokane', 'boise'] }; for (const [o, l] of Object.entries(own)) for (const r of l) if (S.regions[r]) D.own(r, o); V.refresh(); }); await cam('conq', [70, 60, .12], 0); await run(p, 1.5); await still(p, 'c-conq2'); await p.evaluate(() => { S.month = 0; V.refresh(); }); await run(p, 2.5); await still(p, 'c-winter');
  await b.close();
}
