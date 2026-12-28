/* Page-side helpers for staging shots. Installed after the game boots. */
(() => {
  const D = window.D = {}; const cap = f => app.debugBattle(f, f).sides[0];
  D.side = (f, units, me, xp = 2) => ({ ...cap(f), isPlayer: me, units: units.map((d, i) => ({ uid: f + i, def: d, count: 999, xp })) });
  D.battle = async (a, b, ov = {}, scale = 1) => {
    const base = app.debugBattle(a[0], b[0], ov), UN = (await import('/src/data/units.ts')).UNIT; const mk = ([f, u], me) => { const s = D.side(f, u, me); for (const x of s.units) x.count = UN[x.def].count; return s; }; const setup = { ...base, sides: [mk(a, true), mk(b, false)], ...ov };
    void app.leaveTitle(async () => { await app.battle(setup, { scale }); }); while (!(app.engine.screen?.sim && app.engine.screen.terrain)) await new Promise(r => __real.st(r, 50)); await new Promise(r => __real.st(r, 900));
    const v = window.v = app.engine.screen, s = window.s = v.sim; v.skipIntro(); v.setInputEnabled(true); return s.units.map(u => [u.index, u.side, u.def.id, Math.round(u.x), Math.round(u.z), u.alive]);
  };
  D.begin = (ai = [true, true]) => { s.begin(); s.ai = ai; };
  D.ff = (secs, until) => { for (let i = 0; i < secs * 20; i++) { s.step(.05); if (i % 20 === 0) { for (const e of s.drain()) if (e.t === 'wall') v.scenery.wallShake?.(e.wall); } if (until && until()) return +s.time.toFixed(1); } s.drain(); return +s.time.toFixed(1); };
  D.h = (x, z) => v.terrain.height(x, z);
  /** free camera: heights are above ground */
  D.cam = (px, ph, pz, tx, th, tz, fov = 40) => { const C = v.cam; if (!D._c) { const M = v.camera.matrix.constructor, V3 = v.camera.position.constructor; D._m = new M(); D._a = new V3(); D._b = new V3(); D._u = new V3(0, 1, 0); D._c = 1; } if (!C._free) { C._free = C.update; C.update = () => {}; } const py = Math.max(D.h(px, pz) + .5, D.gy ? D.gy + ph : D.h(px, pz) + ph), ty = D.h(tx, tz) + th; D._a.set(px, py, pz); D._b.set(tx, ty, tz); D._m.lookAt(D._a, D._b, D._u); C.pose.p.copy(D._a); C.pose.q.setFromRotationMatrix(D._m); C.pose.fov = fov; C.d = Math.max(20, Math.hypot(px - tx, pz - tz, py - ty)); C.x = tx; C.z = tz; v.blendT = 1; };
  D.free = () => { const C = v.cam; if (C._free) { delete C.update; C._free = null; } };
  D.mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k); D.ease = k => k * k * (3 - 2 * k); D.eout = k => 1 - Math.pow(1 - k, 3);
  D.u = i => s.units[i]; D.find = (side, id) => s.units.find(u => u.side === side && u.def.id === id);
  D.clean = (on = true) => { document.body.classList.toggle('noui', on); if (window.v?.markers) v.markers.scene.visible = !on; if (window.v?.ui?.group) v.ui.group.visible = !on; };
})();
