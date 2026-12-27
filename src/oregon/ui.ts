/** Retro event screens. DOM + canvas. Every function mounts into `root`, resolves when the player is done, and cleans up after itself. */
import type { AudioApi, Biome, CampaignState, TrailEventInst } from '@/core/types';
import { h, fmt } from '@/core/dom';
import { hash } from '@/core/rng';
import { MONTHS, REGION } from '@/data/regions';
import { calm, coarse, pushKeys, runArcade } from './arcade';
import { healthWord } from './effects';
import { Hunt, type HuntOpts } from './hunt';
import { River, type RiverOpts } from './river';
import { Px } from './px';
import { drawScene, mountScene } from './scenes';
import './crt.css';

/* ───────────── the sign ───────────── */
let lastArt = 'trail', lastSeed = 1;
function terminal(root: HTMLElement, label: string, powerOn: boolean) {
  const scroll = h('div.ot-scroll'), bolts = ([['left:9px;top:9px', 20], ['right:9px;top:9px', 74], ['left:9px;bottom:9px', -31], ['right:9px;bottom:9px', 110]] as const).map(([s, r]) => h('i.ot-bolt', { style: `${s};--r:${r}deg` }));
  const el = h('div.ot' + (powerOn ? '.on' : '') + (calm() ? '.calm' : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': label, tabindex: '-1' }, h('div.ot-sign', null, ...bolts, h('div.ot-head', null, label), h('div.ot-bezel', null, h('div.ot-crt', null, scroll))));
  const back = document.activeElement as HTMLElement | null; root.append(el); el.focus({ preventScroll: true });
  return { el, scroll, close() { el.classList.add('off'); const kill = () => el.remove(); if (calm()) kill(); else { el.style.pointerEvents = 'none'; setTimeout(kill, 150); } try { back?.focus?.({ preventScroll: true }); } catch { /* it left */ } } };
}
function scene(art: string, seed: number) { const c = h('canvas.ot-scene', { 'aria-hidden': 'true' }) as HTMLCanvasElement; return { c, stop: mountScene(c, art, { seed, still: calm() }) }; }

/** Types text without reflow: the unseen part is laid out but hidden. */
function typer(el: HTMLElement, text: string, audio: AudioApi | null, done: () => void) {
  const on = h('span'), cur = h('i.ot-cur'), off = h('span.off'); el.setAttribute('aria-label', text); el.replaceChildren(on, cur, off); let n = 0, raf = 0, last = performance.now(), hold = 0, beep = 0, live = true;
  const put = () => { on.textContent = text.slice(0, n); off.textContent = text.slice(n); };
  const finish = () => { if (!live) return; live = false; cancelAnimationFrame(raf); n = text.length; put(); done(); };
  const step = (now: number) => { if (!live) return; raf = requestAnimationFrame(step); const dt = Math.min(.1, (now - last) / 1000); last = now; if ((hold -= dt) > 0) return; const to = Math.min(text.length, n + Math.max(1, Math.round(dt * 78))); for (; n < to; n++) if (/[.!?]/.test(text[n]) && /\s/.test(text[n + 1] ?? '')) { n++; hold = .17; break; } if ((beep += dt) > .055) { beep = 0; audio?.sfx('beep', { vol: .1, rate: .9 + (n % 5) * .04 }); } put(); if (n >= text.length) finish(); };
  put(); if (calm()) finish(); else raf = requestAnimationFrame(step); return { finish, get live() { return live; }, stop() { live = false; cancelAnimationFrame(raf); } };
}

/* ───────────── status panel ───────────── */
function weather(s: CampaignState, biome?: Biome) {
  const m = s.month, w = m <= 1 || m === 11, hot = m >= 5 && m <= 8, n = hash(`${s.seed}:${s.turn}:w`) % 3;
  if (biome === 'rainforest' || biome === 'coast') return hot ? ['suspiciously nice', 'mist', 'sun (alarming)'][n] : ['drizzle', 'drizzle', 'also drizzle'][n];
  if (biome === 'desert' || biome === 'playa' || biome === 'redrock') return hot ? ['no', 'an oven', 'very hot'][n] : w ? ['cold, somehow', 'crisp', 'windy'][n] : ['warm', 'dusty', 'windy'][n];
  if (biome === 'alpine') return hot ? ['hail at 3:00', 'cool', 'perfect, smug'][n] : w ? ['very cold', 'snow', 'more snow'][n] : ['cold', 'mud season', 'snow, probably'][n];
  return hot ? ['hot', 'hot', 'smoky'][n] : w ? ['cold', 'very cold', 'gray'][n] : ['cool', 'rain', 'jacket weather'][n];
}
const averageHealth = (s: CampaignState) => { const p = (s.party ?? []).filter(x => x.alive); if (!p.length) return 'nobody left'; const v = p.reduce((a, x) => a + x.health - (x.ailment ? 12 : 0), 0) / p.length; return v >= 65 ? 'good' : v >= 35 ? 'fair' : v >= 15 ? 'poor' : 'very poor'; };
function status(s: CampaignState, ev: TrailEventInst) {
  const army = ev.army ? s.armies[ev.army] : undefined, me = s.factions[s.player], reg = ev.region ? REGION[ev.region] : undefined, bad = (w: string) => /poor|nobody|fair/.test(w) ? 'bad' : '';
  const row = (k: string, v: string, c = '') => [h('dt', null, k), h('dd', c ? { class: c } : null, v)], hw = averageHealth(s), party = s.party ?? [];
  return h('aside.ot-stat', { 'aria-label': 'Wagon party status' }, h('dl', null, row('Date', `${MONTHS[s.month]} ${s.year}`), row('Weather', weather(s, reg?.biome)), row('Health', hw, bad(hw)), me ? [row('Food', fmt(me.food), me.food < 40 ? 'bad' : ''), row('Scrip', fmt(me.scrip))] : null, army ? row('Supplies', `${Math.round(army.supplies)}%`, army.supplies < 30 ? 'bad' : '') : null),
    party.length ? [h('hr'), h('dl.ot-party', null, party.map(p => [h('dt', { class: p.alive ? '' : 'gone', title: p.role }, p.name), h('dd', { class: p.alive ? bad(healthWord(p)) : '' }, p.alive ? healthWord(p) : 'deceased'), p.alive && p.ailment ? h('dd.ail', null, p.ailment) : null]))] : null);
}

/* ───────────── events ───────────── */
export async function showTrailEvent(root: HTMLElement, ev: TrailEventInst, state: CampaignState, audio: AudioApi): Promise<{ index: number; score?: number }> {
  lastArt = ev.art; lastSeed = hash(ev.def + state.turn) % 9973; audio.sfx('event', { vol: .7 });
  const index = await new Promise<number>(resolve => {
    const t = terminal(root, 'Oregon Trail Interpretive Terminal', true), sc = scene(ev.art, lastSeed), text = h('p.ot-text'), list = h('div.ot-choices.wait', { role: 'group', 'aria-label': 'Choices' }), prompt = h('p.ot-prompt', null, coarse() ? 'Tap to hurry it along' : 'Press any key to hurry it along');
    let sel = -1, gone = false; const buttons = ev.choices.map((c, i) => h('button.ot-choice', { type: 'button', onclick: (e: Event) => { e.stopPropagation(); pick(i); }, onmouseenter: () => mark(i, false) }, h('b', null, `${i + 1}.`), h('span', null, c.label), c.hint ? h('small', null, c.hint) : null));
    const mark = (i: number, focus: boolean) => { sel = i; buttons.forEach((b, k) => b.classList.toggle('sel', k === i)); if (focus) { buttons[i].focus({ preventScroll: true }); buttons[i].scrollIntoView({ block: 'nearest' }); audio.sfx('hover', { vol: .4 }); } };
    const pick = (i: number) => { if (gone) return; if (ty.live) { ty.finish(); return; } gone = true; audio.sfx('click'); off(); sc.stop(); ty.stop(); t.close(); resolve(i); };
    list.append(...buttons); t.scroll.append(sc.c, h('div.ot-body', null, h('div', null, h('h2', null, ev.title), text, list, prompt), status(state, ev)));
    const ty = typer(text, ev.text, audio, () => { list.classList.remove('wait'); prompt.textContent = coarse() ? 'What is your choice?' : `What is your choice? (1 to ${ev.choices.length})`; });
    t.el.addEventListener('click', () => { if (ty.live) ty.finish(); });
    const off = pushKeys((e, down) => {
      if (!down || e.repeat || e.key === 'Shift') return; if (ty.live) { e.preventDefault(); ty.finish(); return; }
      const n = +e.key; if (n >= 1 && n <= ev.choices.length) { pick(n - 1); return; } const L = buttons.length;
      if (e.key === 'ArrowDown') mark((sel + 1) % L, true); else if (e.key === 'ArrowUp') mark((sel + L - (sel < 0 ? 0 : 1)) % L, true); else if ((e.key === 'Enter' || e.key === ' ') && sel >= 0) { e.preventDefault(); pick(sel); }
    });
  });
  const mg = ev.choices[index]?.minigame; if (!mg) return { index };
  const seed = hash(`${state.seed}:${state.turn}:${ev.def}`), biome = ev.region ? REGION[ev.region]?.biome : undefined;
  if (mg === 'hunt') { const r = await playHunt(root, audio, { seed, month: state.month, biome, event: true }); return r.skipped && r.score === 0 ? { index } : { index, score: r.score }; }
  const r = await playRiver(root, audio, { seed, month: state.month, event: true }); return r.skipped ? { index } : { index, score: r.score };
}

/** First line is the story. Any following lines are listed as effects. */
export function showOutcome(root: HTMLElement, text: string, audio: AudioApi): Promise<void> {
  const [story, ...notes] = text.split('\n').map(s => s.trim()).filter(Boolean), death = notes.some(n => / has died of /.test(n));
  return new Promise(resolve => {
    const t = terminal(root, 'Oregon Trail Interpretive Terminal', false), sc = scene(death ? 'grave' : lastArt, lastSeed), p = h('p.ot-text'), ul = h('ul.ot-notes', { hidden: true }, notes.map(n => h('li', { class: / has died of /.test(n) ? 'death' : '' }, n))), go = h('button.ot-go', { type: 'button', hidden: true, onclick: (e: Event) => { e.stopPropagation(); done(); } }, coarse() ? 'Tap to continue' : 'Press space bar to continue');
    t.scroll.append(sc.c, h('div.ot-one', null, p, ul, go)); let gone = false;
    const ty = typer(p, story ?? '', audio, () => { ul.hidden = !notes.length; go.hidden = false; go.scrollIntoView({ block: 'nearest' }); if (death) audio.sfx('death'); else if (notes.some(n => /^\+.*scrip/.test(n))) audio.sfx('coin'); });
    const done = () => { if (gone) return; if (ty.live) { ty.finish(); return; } gone = true; audio.sfx('click'); off(); sc.stop(); t.close(); resolve(); };
    t.el.addEventListener('click', () => { if (ty.live) ty.finish(); }); const off = pushKeys((e, down) => { if (!down || e.repeat) return; if (ty.live) { e.preventDefault(); ty.finish(); } else if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); done(); } });
  });
}

/* ───────────── epitaph ───────────── */
const EPITAPHS = ['Pepperoni and cheese', 'It was not the egg salad', 'Knew a shortcut', 'Told you I was sick', 'Finally got some sleep', 'Left the oven on', 'Still waiting on a refund', 'We were making good time', 'Ask me about my podcast', 'Should have paid the ferry'];
function wrapText(c: CanvasRenderingContext2D, s: string, w: number) { const out: string[] = []; let line = ''; for (let word of s.split(/\s+/)) { while (c.measureText(word).width > w) { let k = word.length - 1; while (k > 1 && c.measureText(word.slice(0, k)).width > w) k--; if (line) { out.push(line); line = ''; } out.push(word.slice(0, k)); word = word.slice(k); } const t = line ? line + ' ' + word : word; if (c.measureText(t).width > w) { out.push(line); line = word; } else line = t; } if (line) out.push(line); return out; }
export function showEpitaph(root: HTMLElement, name: string, cause: string): Promise<string> {
  return new Promise(resolve => {
    const t = terminal(root, 'Here Lies a Member of Your Party', true), W = 480, H = 264, c = h('canvas.ot-scene', { 'aria-hidden': 'true' }) as HTMLCanvasElement, bg = document.createElement('canvas'), g = new Px(bg, 240, 132), out = new Px(c, W, H), pickN = hash(name + cause), sug = [0, 3, 7].map(k => EPITAPHS[k === 0 ? 0 : 1 + (pickN + k) % (EPITAPHS.length - 1)]).filter((x, i, a) => a.indexOf(x) === i);
    const input = h('input', { type: 'text', maxlength: '60', placeholder: sug[0], 'aria-label': `Epitaph for ${name}`, autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done' }) as HTMLInputElement, count = h('label', null, '');
    const draw = (time: number) => {
      g.sky('kpPho', 0, 86); g.stars(26, 40, time); g.disc(48, 74, 10, 'o'); g.ridge(21, 86, 26, 'p', 0, { soft: true }); g.ground(84, 'g', 'Gkl', 0, 3, .1); g.disc(120, 40, 36, 'X'); g.r(84, 40, 74, 80, 'X'); g.disc(118, 40, 36, 'x'); g.r(82, 40, 73, 80, 'x'); g.disc(117, 41, 32, 'W'); g.r(85, 41, 65, 78, 'W'); g.disc(118, 42, 32, 'x'); g.r(87, 42, 63, 78, 'x'); g.oval(119, 121, 54, 6, 'M'); g.oval(119, 119, 50, 4, 'm'); for (let i = 0; i < 26; i++) { const x = 66 + i * 4.3, sw = Math.sin(time * 2 + i) * 1.4; g.line(x, 128, x + sw, 119 + i % 3, i % 2 ? 'l' : 'G'); } g.r(176, 112, 2, 9, 'G'); g.disc(177, 110, 3, 'h'); g.dot(177, 110, 'y'); g.van(8, 122, 0);
      const k = out.c; k.imageSmoothingEnabled = false; k.drawImage(bg, 0, 0, W, H); k.textAlign = 'center'; k.textBaseline = 'alphabetic'; const cut = (s: string, y: number, px: number) => { k.font = `${px}px VT323, monospace`; k.fillStyle = '#c9d6d2'; k.fillText(s, 237, y + 1.5); k.fillStyle = '#1b2b2a'; k.fillText(s, 236, y); };
      cut('HERE LIES', 48, 19); k.font = '30px VT323, monospace'; const nw = k.measureText(name).width; cut(name, 76, Math.max(14, Math.min(30, 30 * 126 / nw))); out.r(180, 86, 112, 2, 'X'); const s = input.value || input.placeholder; let px = 24, L: string[]; do { px -= 1; k.font = `${px}px VT323, monospace`; L = wrapText(k, s, 128); } while (L.length * (px - 2) > 92 && px > 12); if (!input.value) k.globalAlpha = .45; L.forEach((l, i) => cut(l, 108 + i * (px - 2), px)); k.globalAlpha = 1;
    };
    let raf = 0, last = 0; const loop = (now: number) => { raf = requestAnimationFrame(loop); if (now - last < 90) return; last = now; draw(now / 1000); }; draw(0); if (calm()) void document.fonts?.load('20px VT323').then(() => draw(0)); else raf = requestAnimationFrame(loop);
    const upd = () => { count.textContent = input.value.length ? `${60 - input.value.length} letters left. Stone is not cheap.` : 'What should the tombstone say?'; draw(performance.now() / 1000); }; input.addEventListener('input', upd);
    let gone = false; const done = () => { if (gone) return; gone = true; cancelAnimationFrame(raf); off(); t.close(); resolve((input.value.trim() || sug[0]).slice(0, 60)); };
    t.scroll.append(h('div.ot-epi', null, h('h2', null, `${name} has died of ${cause}.`), c, count, input, h('div.ot-chips', null, sug.map(s => h('button', { type: 'button', onclick: () => { input.value = s; upd(); } }, s))), h('button.ot-go', { type: 'button', onclick: done }, 'Carve it'))); upd();
    const off = pushKeys((e, down) => { if (down && e.key === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); done(); } }); if (!coarse()) input.focus({ preventScroll: true });
  });
}

/* ───────────── minigames ───────────── */
export async function playHunt(root: HTMLElement, audio: AudioApi, opts: HuntOpts = {}): Promise<{ score: number; pounds: number; carried: number; skipped?: boolean }> {
  const runs: Hunt[] = [];
  const { skipped } = await runArcade(root, audio, { name: 'Hunting', title: 'Hunting', again: !opts.event, blurb: [`The larder is empty and the hills are not. You have ${opts.seconds ?? 45} seconds and one box of bullets. The minivan holds 100 pounds of meat.`], keys: ['Walk: WASD or arrow keys', 'Shoot: click to aim, or space to fire where you face', 'Some of them will take it personally'], touch: ['Drag on the lower left to walk', 'Tap an animal to shoot at it', 'Some of them will take it personally'], make: s => { const g = new Hunt(s, opts); runs.push(g); return g; } });
  const best = runs.reduce((a, b) => (b.pounds > a.pounds ? b : a)); return { score: best.score, pounds: best.pounds, carried: best.carried, ...(skipped ? { skipped } : {}) };
}
export async function playRiver(root: HTMLElement, audio: AudioApi, opts: RiverOpts = {}): Promise<{ score: number; skipped?: boolean }> {
  const { game, skipped } = await runArcade(root, audio, { name: 'River crossing', title: 'Caulk and Float', again: !opts.event, blurb: ['The minivan is sealed. The minivan is, for legal purposes, a boat. Get it down the river and land on the right bank.'], keys: ['Steer: A and D, or left and right arrows', 'Paddle harder or hold back: W and S', 'Grab the caulk. Mind the couches'], touch: ['Hold and drag to steer', 'Grab the caulk', 'Mind the couches'], make: s => new River(s, opts) });
  return { score: (game as River).score, ...(skipped ? { skipped } : {}) };
}
export { drawScene, type HuntOpts, type RiverOpts };
