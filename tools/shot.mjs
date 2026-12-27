#!/usr/bin/env node
/** Headless GPU screenshot + console capture.
 *  node tools/shot.mjs <url> <out.png> [--wait ms] [--size 1600x900] [--eval "js"]... [--mobile] [--then ms] [--fps]
 *  --eval runs in page after wait (may be async); its JSON result is printed. Repeatable; a shot out.N.png is taken after each. */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs'; import { dirname } from 'node:path';
const a = process.argv.slice(2), url = a[0], out = a[1];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const evals = a.flatMap((x, i) => x === '--eval' ? [a[i + 1]] : []);
const [w, h] = opt('size', a.includes('--mobile') ? '390x844' : '1600x900').split('x').map(Number);
mkdirSync(dirname(out), { recursive: true });
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: a.includes('--mobile'), isMobile: a.includes('--mobile') });
const errs = []; p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text().slice(0, 600)); }); p.on('pageerror', e => errs.push('PAGEERROR ' + e.message + '\n' + (e.stack || '').slice(0, 600)));
await p.goto(url, { waitUntil: 'load' }); await p.waitForTimeout(+opt('wait', 3000));
await p.screenshot({ path: out }); let i = 1;
for (const e of evals) { try { const r = await p.evaluate(e); if (r !== undefined) console.log('eval', i, JSON.stringify(r)?.slice(0, 4000)); } catch (x) { console.log('eval error', i, x.message.slice(0, 800)); } await p.waitForTimeout(+opt('then', 800)); await p.screenshot({ path: out.replace(/\.png$/, `.${i++}.png`) }); }
if (a.includes('--fps')) console.log('fps', await p.evaluate(() => new Promise(r => { let n = 0, t0 = performance.now(); const f = () => { n++; performance.now() - t0 > 3000 ? r((n / 3).toFixed(1)) : requestAnimationFrame(f); }; requestAnimationFrame(f); })));
console.log(errs.length ? [...new Set(errs)].slice(0, 25).join('\n') : 'console clean'); await b.close();
