/** Plays N turns in the real app for each faction by clicking what a player would. node dev/soak.mjs <url> <turns> <faction...> */
import { chromium } from 'playwright'; const [, , url, T, ...facs] = process.argv;
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all(facs.map(async f => {
  const c = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage(), errs = new Set(); p.on('console', m => m.type() === 'error' && errs.add(m.text().slice(0, 300))); p.on('pageerror', e => errs.add('PE ' + e.message + e.stack?.slice(0, 300)));
  await p.goto(url); await p.waitForTimeout(4000); await p.evaluate(f => { try { localStorage.setItem('twot.tutorial', '1'); } catch {} void app.leaveTitle(async () => app.start(app.debugNew(f), true)); }, f); await p.waitForTimeout(6000);
  let stuck = 0, last = -1; const kinds = {}; const t0 = Date.now();
  while (Date.now() - t0 < 200000) {
    const s = await p.evaluate(() => { const g = app.game; if (!g) return null; const s = g.sim.state; return { turn: s.turn, k: s.pending[0]?.kind, busy: g.busy, v: s.victory, n: Object.values(s.regions).filter(r => r.owner === s.player).length }; }); if (!s || s.turn > +T || s.v !== 'none') { console.log(f, 'done', JSON.stringify(s)); break; }
    if (s.k) kinds[s.k] = (kinds[s.k] ?? 0) + 1; if (s.turn !== last) { last = s.turn; stuck = 0; } else if (++stuck > 160) { await p.screenshot({ path: `.shots/stuck-${f}.png` }); console.log(f, 'STUCK', JSON.stringify(s)); break; }
    if (!s.busy && !s.k) { await p.evaluate(() => { const g = app.game, s = g.sim.state; for (const r of Object.values(s.regions)) if (r.owner === s.player && !r.queue) { const x = g.sim.buildable(r.id).find(b => b.ok); if (x) { g.sim.issue({ t: 'build', region: r.id, chain: x.chain }); break; } } const a = Object.values(s.armies).find(a => a.faction === s.player && a.general); const w = Object.values(s.regions).filter(r => r.owner === 'wild').map(r => ({ r, p: app.debugPos(r.id) })).sort((x, y) => Math.hypot(x.p.x - a?.pos.x, x.p.z - a?.pos.z) - Math.hypot(y.p.x - a?.pos.x, y.p.z - a?.pos.z))[0]; void (async () => { if (a && w && s.turn % 2) await g.issue({ t: 'move', army: a.id, to: w.p }); await g.endTurn(); })(); }); await p.waitForTimeout(700); continue; }
    for (const re of [/auto-resolve/i, /^occupy/i, /accept/i, /carve|engrave|etch/i, /continue/i, /got it|ok/i]) { const x = p.getByRole('button', { name: re }).first(); if (await x.isVisible().catch(() => false)) { await x.click({ timeout: 800 }).catch(() => {}); break; } }
    if (s.k === 'event' || s.k === 'epitaph' || s.busy) { await p.keyboard.press('Enter'); await p.waitForTimeout(120); if (s.k === 'event') await p.keyboard.press('1'); const sk = p.getByRole('button', { name: /^skip/i }).first(); if (await sk.isVisible().catch(() => false)) await sk.click({ timeout: 800 }).catch(() => {}); } await p.waitForTimeout(250);
  }
  console.log(f, Math.round((Date.now() - t0) / 1000) + 's', JSON.stringify(kinds), [...errs].join(' | ') || 'clean'); await c.close();
})); await b.close();
