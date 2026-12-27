/** save → quit → continue, plus terminal state on continue. */
import { chromium } from 'playwright'; const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
await p.goto(process.argv[2]); await p.waitForTimeout(4000); await p.evaluate(() => { localStorage.setItem('twot.tutorial', '1'); void app.leaveTitle(async () => app.start(app.debugNew('bigsky'), true)); }); await p.waitForTimeout(5000);
await p.evaluate(() => app.quitToTitle()); await p.waitForTimeout(2500); console.log('continue visible', await p.getByRole('button', { name: /continue/i }).count()); await p.getByRole('button', { name: /continue/i }).first().click(); await p.waitForTimeout(5000);
console.log('restored', await p.evaluate(() => app.game?.sim.state.player + ' loader:' + document.querySelectorAll('.loading').length));
await p.evaluate(() => { const g = app.game, s = g.sim.state; s.victory = 'conquest'; void g.pendings(); }); await p.waitForTimeout(2500); await p.screenshot({ path: '.shots/gameover.png' }); console.log(errs.join('\n') || 'clean'); await b.close();
