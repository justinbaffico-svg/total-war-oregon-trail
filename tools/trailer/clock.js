/* Injected before the game loads. Real time until __vc.start(), then time only moves when __vc.step() is called. */
(() => {
  const W = window, real = { raf: W.requestAnimationFrame.bind(W), st: W.setTimeout.bind(W), ct: W.clearTimeout.bind(W), now: performance.now.bind(performance), date: Date.now }; let on = false, T = 0, D0 = 0, id = 1e6; const rafs = new Map(), timers = new Map();
  let s = 1234567; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  performance.now = () => on ? T : real.now(); Date.now = () => on ? D0 + T : real.date();
  W.requestAnimationFrame = f => { const k = ++id; rafs.set(k, f); if (!on) real.raf(t => { if (on || !rafs.has(k)) return; rafs.delete(k); f(t); }); return k; }; W.cancelAnimationFrame = k => rafs.delete(k);
  const add = (f, ms, every, a) => { const k = ++id, o = { f, ms: Math.max(0, +ms || 0), every, a, at: performance.now() + Math.max(0, +ms || 0) }; timers.set(k, o); if (!on) arm(k, o); return k; };
  const arm = (k, o) => real.st(() => { if (on || timers.get(k) !== o) return; fire(k, o); if (o.every && timers.has(k)) arm(k, o); }, Math.max(0, o.at - real.now()));
  const fire = (k, o) => { if (o.every) o.at += Math.max(4, o.ms); else timers.delete(k); if (typeof o.f === 'function') o.f(...o.a); };
  W.setTimeout = (f, ms, ...a) => add(f, ms, false, a); W.setInterval = (f, ms, ...a) => add(f, ms, true, a); W.clearTimeout = W.clearInterval = k => timers.delete(k);
  const seen = new WeakSet(); let base = 0;
  const anims = dt => { for (const a of document.getAnimations()) { if (!seen.has(a)) { seen.add(a); const c = a.currentTime; a.pause(); a.currentTime = c ?? 0; } const end = a.effect.getComputedTiming().endTime, n = (a.currentTime ?? 0) + dt * (a.playbackRate || 1); if (n >= end) a.finish(); else a.currentTime = n; } };
  W.__sfx = []; W.__real = real;
  W.__vc = {
    get on() { return on; }, start() { if (on) return; T = real.now(); D0 = real.date() - T; base = T; on = true; }, get t() { return (T - base) / 1000; }, mark() { base = T; W.__sfx.length = 0; },
    step(dt) { T += dt; for (let g = 0; g < 500; g++) { let k = 0, o = null; for (const [i, x] of timers) if (x.at <= T && (!o || x.at < o.at)) { k = i; o = x; } if (!o) break; try { fire(k, o); } catch (e) { console.error(e); } } const q = [...rafs]; rafs.clear(); for (const [, f] of q) try { f(T); } catch (e) { console.error(e); } anims(dt); },
  };
})();
