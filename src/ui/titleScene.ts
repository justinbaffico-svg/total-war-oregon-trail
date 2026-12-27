import * as THREE from 'three';
import type { Engine } from '@/core/engine';
import { makeNoise } from '@/core/math';
import { makePost, type Post } from '@/core/post';
import { settings } from '@/core/settings';
import type { Screen } from '@/core/types';
import { UNIT } from '@/data/units';
import { FACTION } from '@/data/factions';
import { createFigure } from '@/models/units';
import { at, box, C, disposeTree, merge, motes, paint, posterSky, solid, wagonVan, type Motes } from './diorama';

/** Crest of the hill the convoy drives over. x = along the road. */
const crestY = (x: number) => 3.4 - Math.pow((x - 6) / 21, 2) * 3.1;
const SPAN = 74;

/** Sunset, poster mountains, and a convoy of minivans in Conestoga bonnets coming over the rise. */
export class TitleScene implements Screen {
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(30, 1, .5, 1200);
  private post: Post; private vans: { g: THREE.Group; wheels: THREE.Mesh[]; off: number; bob: number }[] = []; private walkers: { fig: ReturnType<typeof createFigure>; off: number; z: number; sp: number }[] = [];
  private fx: Motes[] = []; private birds: THREE.InstancedMesh; private sky; private mx = 0; private my = 0; private portraitMode = false; private onMove = (e: PointerEvent) => { this.mx = e.clientX / innerWidth - .5; this.my = e.clientY / innerHeight - .5; };
  constructor(engine: Engine) {
    const s = this.scene, low = settings.quality === 'low', sun = new THREE.Vector3(.205, .165, -1).normalize(), N = makeNoise(7);
    this.sky = posterSky({ top: '#0f5068', mid: '#ee8f45', low: '#ffc766', sun: '#fff0b8', sunDir: sun, rays: .75, bands: 11, sunSize: .082, gain: 1.35 }); s.add(this.sky); s.fog = new THREE.Fog('#f2a35c', 60, 620);
    const key = new THREE.DirectionalLight('#ffbe78', 4.2); key.position.set(26, 22, -46); key.target.position.set(6, 2, 0); key.castShadow = true; key.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048); Object.assign(key.shadow.camera, { left: -44, right: 44, top: 26, bottom: -24, near: 1, far: 130 }); key.shadow.bias = -.0006; key.shadow.normalBias = .05; key.shadow.radius = 4;
    const fill = new THREE.DirectionalLight('#ffd9b8', 2.1); fill.position.set(-18, 16, 40); s.add(key, key.target, fill, new THREE.HemisphereLight('#ffd9a0', '#7a4a4a', 1.7));

    /* poster mountains: every peak is one lit and one shaded polygon split by a zigzag ridge, like a silkscreen */
    const ranges: [number, number, number, number, string, string, boolean][] = [[-560, 128, 118, 3, '#b98a86', '#efc08a', true], [-430, 92, 92, 14, '#94677a', '#dd9a72', true], [-310, 58, 74, 27, '#6d4c6e', '#b56f62', false], [-205, 33, 56, 44, '#473a5a', '#7d4c57', false], [-125, 16, 42, 61, '#2c2b46', '#4a3850', false]];
    for (const [z, hgt, wide, seed, dark, lit, snowy] of ranges) {
      const pos: number[] = [], col: number[] = [], D = C(dark), L = C(lit), W = 520 + Math.abs(z) * .9, base = -40; let q = 0;
      const tri = (v: number[][], c: THREE.Color, dz: number) => { for (const p of v) { pos.push(p[0], p[1], dz); col.push(c.r, c.g, c.b); } };
      for (let x = -W / 2; x < W / 2; x += wide * (.42 + N.n2(q * 3.1, seed) * .34), q++) {
        const dip = 1 - .5 * Math.exp(-Math.pow((x - Math.abs(z) * .2) / (Math.abs(z) * .16), 2)), H = hgt * 1.5 * (.5 + N.n2(q * 5.3, seed + 9) * .62) * dip, half = wide * (.62 + N.n2(q * 2.7, seed + 4) * .3), right = x < Math.abs(z) * .2, cd = D.clone().multiplyScalar(.93 + N.n2(q, seed) * .14), cl = L.clone().multiplyScalar(.93 + N.n2(q, seed + 2) * .14), dz = (q % 3) * .8;
        /* ridge from apex to base, wobbling around the centre line */ const R: number[][] = [[x, H]], K = 7; for (let k = 1; k <= K; k++) { const u = k / K; R.push([x + (k % 2 ? 1 : -1) * half * (.05 + .13 * u) * (.7 + N.n2(q * 7 + k, seed) * .8) + half * .1 * u * (right ? -1 : 1), H + (base - H) * u]); }
        /* outer silhouettes with a shoulder */ const side = (sg: number) => { const S: number[][] = [[x, H]]; for (let k = 1; k <= K; k++) { const u = k / K; S.push([x + sg * half * (Math.pow(u, .86) * (1.5) + (k % 2 ? .05 : -.03)), H + (base - H) * u + (k < K ? (N.n2(q * 11 + k, seed + sg) - .5) * hgt * .07 : 0)]); } return S; };
        for (const sg of [-1, 1]) { const S = side(sg), c = (sg > 0) === right ? cl : cd; for (let k = 0; k < K; k++) { tri([R[k], S[k], S[k + 1]], c, dz); tri([R[k], S[k + 1], R[k + 1]], c, dz); }
          if (snowy && H > hgt * 1.05) { const sc = C((sg > 0) === right ? '#fff0cf' : '#cfa9a6'), e = side(sg), t = (a2: number[], b2: number[], f: number) => [a2[0] + (b2[0] - a2[0]) * f, a2[1] + (b2[1] - a2[1]) * f]; tri([R[0], e[1], t(e[1], R[1], .33)], sc, dz + .3); tri([R[0], t(e[1], R[1], .33), [t(e[1], R[1], .5)[0], t(e[1], R[1], .5)[1] - hgt * .09]], sc, dz + .3); tri([R[0], [t(e[1], R[1], .5)[0], t(e[1], R[1], .5)[1] - hgt * .09], t(e[1], R[1], .68)], sc, dz + .3); tri([R[0], t(e[1], R[1], .68), R[1]], sc, dz + .3); } }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })); m.position.z = z; m.position.y = -4; s.add(m);
    }

    /* the hill */
    const hill = new THREE.PlaneGeometry(260, 110, low ? 130 : 220, low ? 60 : 100); hill.rotateX(-Math.PI / 2); const p = hill.attributes.position;
    const hy = (x: number, z: number) => { const road = Math.exp(-Math.pow(z / 3.2, 2)), front = z > 0 ? Math.pow(z / 11, 1.55) * -1.9 : Math.pow(-z / 13, 1.5) * -2.4; return crestY(x) + front + (N.fbm(x * .09 + 40, z * .11 + 9, 3) - .5) * 1.7 * (1 - road) - .05; };
    for (let i = 0; i < p.count; i++) p.setY(i, hy(p.getX(i), p.getZ(i)));
    const hg = paint(hill, '#8a7a3e'), hc = hg.attributes.color as THREE.BufferAttribute, hp = hg.attributes.position, g0 = C('#b58f42'), g1 = C('#8a7a3a'), g2 = C('#d0a552'), tmp = new THREE.Color(), asph = C('#4b4148'), shoulder = C('#a5794c');
    for (let i = 0; i < hp.count; i += 3) { const x = (hp.getX(i) + hp.getX(i + 1) + hp.getX(i + 2)) / 3, z = (hp.getZ(i) + hp.getZ(i + 1) + hp.getZ(i + 2)) / 3, a = Math.abs(z), nn = N.fbm(x * .07 + 3, z * .1, 4), c = a < 2.3 ? asph : a < 3.4 ? shoulder : tmp.copy(g0).lerp(nn > .5 ? g2 : g1, Math.min(1, Math.abs(nn - .5) * 5)), k = .95 + N.n2(x * 3, z * 3) * .1; for (let j = 0; j < 3; j++) hc.setXYZ(i + j, c.r * k, c.g * k, c.b * k); }
    const ground = new THREE.Mesh(hg, solid({ roughness: 1 })); ground.receiveShadow = true; s.add(ground);

    /* roadside: tufts, sage, reflector posts, mile marker, power line */
    const bits: THREE.BufferGeometry[] = []; let sd = 5; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < (low ? 260 : 620); i++) { const x = r() * 120 - 60, z = (r() < .75 ? 1 : -1) * (3.8 + r() * r() * 34), b = .25 + r() * .45, y = hy(x, z); if (r() < .72) bits.push(paint(at(new THREE.ConeGeometry(.05 + b * .12, b * 1.7, 3), x, y + b * .7, z, (r() - .5) * .6, r() * 6, (r() - .5) * .6), ['#d8b05a', '#c39a48', '#8f8a42'][i % 3], .2, r)); else { const c = ['#7f8560', '#6b7650', '#93946a'][i % 3]; for (let k = 0; k < 6; k++) { const a = k * 1.05 + r(), t = .35 + r() * .5; bits.push(paint(at(new THREE.ConeGeometry(b * .2, b * 1.5, 4), x + Math.cos(a) * b * .5, y + b * .5, z + Math.sin(a) * b * .5, Math.sin(a) * t, 0, -Math.cos(a) * t), c, .3, r)); } } }
    for (let i = 0; i < 12; i++) { const x = -50 + i * 9.4; bits.push(paint(at(box(.09, .95, .06), x, hy(x, 3), 3), '#e8dcc0', .1, r), paint(at(box(.11, .16, .07), x, hy(x, 3) + .72, 3), '#e8740c', 0, r)); }
    for (let i = -26; i < 30; i++) { const x = i * 2.4; bits.push(paint(at(box(1.2, .02, .13), x, crestY(x) + .02, 0, 0, 0, Math.atan((crestY(x + .5) - crestY(x - .5)))), '#e8b23a', .1, r)); }
    const dress = new THREE.Mesh(merge(bits), solid()); dress.castShadow = dress.receiveShadow = true; s.add(dress);

    /* convoy */
    const paints = [['#7d2f26', '#f0dfb8'], ['#2f6a68', '#e9d3a2'], ['#c9a13c', '#f3e8cc'], ['#54603a', '#e3cfa4'], ['#6a6470', '#efdcb4']], mat = solid({ roughness: .62 }), cloth = ['#d7263d', '#e8a317', '#1fb5d6', '#4c9f38', '#7c5cff'];
    for (let i = 0; i < 9; i++) { const [b, c] = paints[i % 5];
      const v = wagonVan(b, c, 40 + i), g = new THREE.Group(), body = new THREE.Mesh(v.body, mat); body.castShadow = body.receiveShadow = true; g.add(body); const wheels = v.wheels.map(w => { const m = new THREE.Mesh(v.wheel, mat); m.position.set(...w); m.castShadow = true; g.add(m); return m; });
      for (const x of [-.66, .66]) { const l = new THREE.Mesh(new THREE.CircleGeometry(.17, 12), new THREE.MeshBasicMaterial({ color: C('#ffd88a').multiplyScalar(3.4) })); l.position.set(x, .84, 2.43); g.add(l); }
      const flag = new THREE.Mesh(at(new THREE.PlaneGeometry(1.15, .62, 6, 1), 0, 0, -.58, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: cloth[i % 5], emissive: cloth[i % 5], emissiveIntensity: .35, side: THREE.DoubleSide, roughness: .9 })); flag.position.set(-.9, 3.35, -2.12); flag.name = 'flag'; flag.castShadow = true; g.add(flag);
      g.scale.setScalar(1.2 + (i % 3) * .07); s.add(g); this.vans.push({ g, wheels, off: i * SPAN / 9, bob: i * 1.7 });
    }
    const cast: [string, number, number][] = [['handcart_company', 4, 3], ['rodeo_circuit', 12.6, 3.3], ['barista_line', 20.6, 2.9], ['cargo_shorts', 22, 3.3], ['fourteener_goats', 29.4, 3.1], ['ranch_hands', 37, 3.2], ['bicycle_elders', 45.4, 3], ['umbrella_phalanx', 53.4, 3.1], ['pit_bosses', 61.6, 3], ['spud_farmers', 63, 3.4]];
    for (const [id, off, z] of cast) { const d = UNIT[id]; if (!d) continue; try { const f = FACTION[d.faction], fig = createFigure(d.model, f.color, f.color2); fig.setAnim(1); fig.object.rotation.y = Math.PI / 2; fig.object.scale.multiplyScalar(1.2); fig.object.traverse(o => { (o as THREE.Mesh).castShadow = true; }); s.add(fig.object); this.walkers.push({ fig, off, z, sp: 1 }); } catch (e) { console.warn('figure', id, e); } }

    /* air: road dust, pollen glow, fireflies, birds */
    const dust = motes(low ? 90 : 240, 2.6, C('#ffbf80').multiplyScalar(1.1), THREE.NormalBlending, (q, v) => { const van = this.vans[Math.floor(Math.random() * this.vans.length)], x = van.g.position.x - 2.6; q.set(x + (Math.random() - .5) * 2, crestY(x) + .15, (Math.random() - .5) * 3); v.set(-.9 - Math.random(), .35 + Math.random() * .6, (Math.random() - .3) * .8); return 2 + Math.random() * 3.5; }, .085);
    const glow = motes(low ? 40 : 110, .1, C('#ffd27a').multiplyScalar(2.6), THREE.AdditiveBlending, (q, v) => { q.set(Math.random() * 60 - 26, Math.random() * 9 - 3, 6 + Math.random() * 22); v.set(-.25 - Math.random() * .3, (Math.random() - .4) * .22, 0); return 4 + Math.random() * 6; }, .5);
    const flies = motes(low ? 26 : 64, .2, C('#d8ff6a').multiplyScalar(5), THREE.AdditiveBlending, (q, v) => { const x = Math.random() * 62 - 28, z = 5 + Math.random() * 20; q.set(x, hy(x, z) + .3 + Math.random() * 1.6, z); v.set((Math.random() - .5) * .7, (Math.random() - .3) * .4, (Math.random() - .5) * .5); return .9 + Math.random() * 2; }, .9);
    this.fx.push(dust, glow, flies); s.add(...this.fx.map(f => f.points));
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([0, .1, 0, 0, -.13, 0, 1, .02, 0, 0, .1, 0, -1, .02, 0, 0, -.13, 0], 3));
    this.birds = new THREE.InstancedMesh(bg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: { value: 0 } }, vertexShader: 'uniform float t; void main(){ vec3 p=position; float i=float(gl_InstanceID); p.y+=abs(p.x)*(.12+.42*sin(t*(7.+mod(i,3.))+i*2.)); gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.); }', fragmentShader: 'void main(){ gl_FragColor=vec4(.10,.045,.07,1.); }' }), 17); this.birds.frustumCulled = false; s.add(this.birds);

    this.post = makePost(engine.renderer, s, this.camera, { ao: 1.4, bloom: .55, bloomThreshold: 1.35, saturation: .26, contrast: .16, brightness: .01, vignette: .4 });
    this.resize(innerWidth, innerHeight); addEventListener('pointermove', this.onMove, { passive: true }); this.place(0);
  }
  private o = new THREE.Object3D();
  private place(t: number) {
    for (const v of this.vans) { const x = ((t * 1.7 + 30 - v.off) % SPAN + SPAN) % SPAN - 34, e = .8, sl = Math.atan2(crestY(x + e) - crestY(x - e), 2 * e); v.g.position.set(x, crestY(x) + .02 + Math.sin(t * 9 + v.bob) * .025, .1); v.g.rotation.set(-sl + Math.sin(t * 6 + v.bob) * .012, Math.PI / 2, Math.sin(t * 5.3 + v.bob) * .014, 'YXZ'); for (const w of v.wheels) w.rotation.x = t * 3.6; const f = v.g.getObjectByName('flag') as THREE.Mesh, p = f.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, Math.sin(t * 7 + p.getZ(i) * 5 + v.bob) * .12 * -p.getZ(i)); p.needsUpdate = true; }
    for (const w of this.walkers) { const x = ((t * 1.7 + 30 - w.off) % SPAN + SPAN) % SPAN - 34; w.fig.object.position.set(x, crestY(x) - .1, w.z); }
    for (let i = 0; i < 17; i++) { const s = i < 9 ? 1 : -1, k = i < 9 ? i : i - 9, row = Math.ceil(k / 2), side = k % 2 ? 1 : -1, X = ((t * 3.2 * (i < 9 ? 1 : .7) + (i < 9 ? 70 : 20)) % 190) - 80; this.o.position.set(X - row * 3.4, (i < 9 ? 33 : 24) - row * side * .9 + Math.sin(t * .8 + i) * .5, -70 + side * row * 1.9 + s * 6); this.o.rotation.set(0, 0, 0); this.o.scale.setScalar(i < 9 ? 1.1 : .75); this.o.updateMatrix(); this.birds.setMatrixAt(i, this.o.matrix); } this.birds.instanceMatrix.needsUpdate = true;
  }
  resize(w: number, h: number) { const a = w / h; this.portraitMode = a < .9; this.camera.aspect = a; this.camera.fov = this.portraitMode ? 40 : a < 1.5 ? 33 : 30; this.camera.updateProjectionMatrix(); this.post.resize(w, h); }
  private cx = 0; private cy = 0;
  update(dt: number, t: number) {
    const still = settings.reducedMotion, T = still ? 6 : t; this.cx += ((still ? 0 : this.mx) - this.cx) * Math.min(1, dt * 2); this.cy += ((still ? 0 : this.my) - this.cy) * Math.min(1, dt * 2);
    const c = this.camera; if (this.portraitMode) { c.position.set(1.5 + this.cx * 2, 1.4, 41); c.lookAt(7.4, 4.9, 0); } else { c.position.set(-3 + this.cx * 2.6 + Math.sin(T * .06) * .7, 1.5 - this.cy * 1.1, 41); c.lookAt(-2.6, 6.8, 0); }
    if (!still || dt === 0) this.place(T); (this.birds.material as THREE.ShaderMaterial).uniforms.t.value = T; this.sky.material.uniforms.t.value = T; this.sky.position.copy(c.position);
    if (!still) { for (const w of this.walkers) w.fig.update(dt); for (const f of this.fx) f.update(dt, T); } this.post.render(dt);
  }
  dispose() { removeEventListener('pointermove', this.onMove); for (const w of this.walkers) w.fig.dispose(); this.fx.forEach(f => f.dispose()); disposeTree(this.scene); this.post.dispose(); }
}
