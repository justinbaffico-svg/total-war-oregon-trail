import * as THREE from 'three';
import type { BattleField, BattleSetup, Biome } from '@/core/types';
import { clamp, lerp, makeNoise, smooth } from '@/core/math';
import type { Env } from './env';
import { col, noiseTexture, Q_IDX, type Quality, type SharedU } from './util';

interface Pal { a: string; b: string; dry: string; dirt: string; rock: string; far: string; grass: number; crack: number; ripple: number; crops: number; strata: number; tip: string }
export const PAL: Record<Biome, Pal> = {
  rainforest: { a: '#3f5a24', b: '#5d7a2c', dry: '#7c7a3a', dirt: '#4f3f2a', rock: '#5d615c', far: '#2d4527', grass: 1, crack: 0, ripple: 0, crops: 0, strata: 0, tip: '#9db24a' },
  forest: { a: '#4a5f28', b: '#6f7d33', dry: '#9a8a47', dirt: '#6b5234', rock: '#6f6a62', far: '#33482b', grass: 1, crack: 0, ripple: 0, crops: 0, strata: 0, tip: '#b9b558' },
  plains: { a: '#70803f', b: '#9b9655', dry: '#c4ae72', dirt: '#8f7350', rock: '#857a68', far: '#8d8648', grass: 1, crack: 0, ripple: 0, crops: 0, strata: 0, tip: '#e0cc8a' },
  farmland: { a: '#5f7a35', b: '#8a9048', dry: '#c2aa66', dirt: '#7a5a38', rock: '#857a68', far: '#7f8442', grass: 1, crack: 0, ripple: 0, crops: 1, strata: 0, tip: '#d6c67c' },
  coast: { a: '#5f7a35', b: '#8a9145', dry: '#c0ae6a', dirt: '#b99d6b', rock: '#8a8272', far: '#5c7345', grass: .95, crack: 0, ripple: .3, crops: 0, strata: 0, tip: '#cfc777' },
  sagebrush: { a: '#8a8850', b: '#a39c62', dry: '#c2ab74', dirt: '#a78558', rock: '#8c7b66', far: '#94885e', grass: .55, crack: 0, ripple: .15, crops: 0, strata: .4, tip: '#cbbf8a' },
  desert: { a: '#c39a62', b: '#d4ad74', dry: '#dfbd88', dirt: '#b08250', rock: '#96694a', far: '#b58560', grass: .12, crack: .12, ripple: 1, crops: 0, strata: .7, tip: '#d9c48a' },
  redrock: { a: '#c06a3c', b: '#cf8250', dry: '#d99a68', dirt: '#a9532e', rock: '#a34a2a', far: '#a8502f', grass: .14, crack: .1, ripple: .6, crops: 0, strata: 1, tip: '#cdb276' },
  alpine: { a: '#62753a', b: '#868c4c', dry: '#a89a66', dirt: '#75614a', rock: '#7d7a78', far: '#5b6350', grass: .9, crack: 0, ripple: 0, crops: 0, strata: .15, tip: '#c2b765' },
  playa: { a: '#d9c9a8', b: '#e4d7ba', dry: '#eee3cb', dirt: '#cdb993', rock: '#9b8669', far: '#b29a78', grass: 0, crack: 1, ripple: .1, crops: 0, strata: .4, tip: '#ffffff' },
};
const TRAMPLE_N = 256;

export class Terrain {
  mesh!: THREE.Mesh; group = new THREE.Group(); water: THREE.Mesh | null = null; mat!: THREE.MeshStandardMaterial; pal: Pal;
  /** R road distance, G signed lateral offset (+-6), B yard/plaza dirt, A forest floor */ ctrl: THREE.DataTexture;
  /** R trample/mud, G scorch, B unused, A unused. Updated at runtime. */ wear: THREE.DataTexture; private wearF = new Float32Array(TRAMPLE_N * TRAMPLE_N * 2); private wearDirty = false;
  heightTex: THREE.DataTexture; half: number; minY = 1e9; seaSide = 0; private noise; private avg = 0; private rext: { l: number; r: number; w: number; sl: number; sr: number } | null = null;
  constructor(private field: BattleField, private setup: BattleSetup, private env: Env, private sh: SharedU, q: Quality) {
    this.pal = PAL[setup.biome]; this.half = field.size / 2; this.noise = makeNoise(field.seed & 0xffff);
    let s = 0; for (const h of field.heights) { s += h; if (h < this.minY) this.minY = h; } this.avg = s / field.heights.length;
    if (setup.biome === 'coast' && field.waterY !== null) { const e = (sx: number) => { let k = 0; for (let z = -300; z <= 300; z += 50) k += field.heightAt(sx * (this.half - 4), z); return k; }; this.seaSide = e(1) < e(-1) ? 1 : -1; }
    const rv = field.river; if (rv && rv.length > 4) { const n = rv.length; this.rext = { l: rv[0].z, r: rv[n - 1].z, w: rv[0].w, sl: (rv[0].z - rv[3].z) / Math.abs(rv[0].x - rv[3].x) * .5, sr: (rv[n - 1].z - rv[n - 4].z) / Math.abs(rv[n - 1].x - rv[n - 4].x) * .5 }; }
    this.heightTex = new THREE.DataTexture(new Float32Array(field.heights), field.grid, field.grid, THREE.RedFormat, THREE.FloatType); this.heightTex.minFilter = this.heightTex.magFilter = THREE.NearestFilter; this.heightTex.needsUpdate = true;
    this.ctrl = this.makeControl();
    this.wear = new THREE.DataTexture(new Uint8Array(TRAMPLE_N * TRAMPLE_N * 4), TRAMPLE_N, TRAMPLE_N, THREE.RGBAFormat); this.wear.minFilter = this.wear.magFilter = THREE.LinearFilter; this.wear.needsUpdate = true;
    this.buildMesh(q); if (field.waterY !== null) this.buildWater(field.waterY, q);
  }
  /** river z at x, valid beyond the field edges */
  private riverZ(x: number) { const r = this.rext!, H = this.half; if (x < -H) return r.l + (-H - x) * r.sl; if (x > H) return r.r + (x - H) * r.sr; const p = this.field.river!, f = clamp((x + H) / (2 * H)) * (p.length - 1), i = Math.min(p.length - 2, f | 0); return lerp(p[i].z, p[i + 1].z, f - i); }

  /** ground height anywhere, including the scenery ring outside the field */
  height(x: number, z: number): number {
    const H = this.half; if (x >= -H && x <= H && z >= -H && z <= H) return this.field.heightAt(x, z);
    const cx = clamp(x, -H, H), cz = clamp(z, -H, H), d = Math.hypot(x - cx, z - cz), f = this.noise.fbm, base = this.field.heightAt(cx, cz), r = Math.hypot(x, z), E = this.env;
    let far = this.avg + (f(x / 210 + 7, z / 210) - .45) * 34; const up = smooth(60, 700, d), ridge = (s: number, o = 4) => 1 - Math.abs(f(x / s + 31, z / s + 5, o) * 2 - 1);
    const sector = .55 + .75 * f(x / 900 + 3, z / 900 + 8, 2);
    switch (E.bg) {
      case 'alpine': { const k = smooth(140, 1300, d); far += k * sector * (150 + Math.pow(ridge(520), 1.7) * 620) + up * (f(x / 90, z / 90) - .4) * 50; break; }
      case 'forest': { const k = smooth(80, 1100, d); far += k * sector * (45 + Math.pow(ridge(460), 1.3) * (190 + E.elev * 200)) + smooth(1300, 2200, d) * Math.pow(ridge(700, 5), 2.1) * 420 * sector; break; }
      case 'mesa': { const n = f(x / 430 + 2, z / 430 + 6), k = smooth(200, 700, d); far += k * (smooth(.5, .58, n) * 62 + smooth(.62, .66, n) * 40) + smooth(900, 2000, d) * Math.pow(ridge(560, 5), 1.6) * 330 * sector; break; }
      case 'buttes': { const n = f(x / 300 + 12, z / 300 + 6), k = smooth(90, 380, d); far += k * (smooth(.5, .525, n) * 58 + smooth(.56, .578, n) * 52 + smooth(.63, .645, n) * 60 + smooth(.7, .71, n) * 40) + smooth(1100, 2100, d) * Math.pow(ridge(560, 5), 1.5) * 240 * sector; break; }
      case 'flat': far = this.avg + smooth(900, 2000, d) * (Math.pow(ridge(480, 5), 1.7) * 330 * sector + 20); break;
      case 'coast': far += smooth(120, 1000, d) * sector * (30 + ridge(380) * 130); break;
      default: far += smooth(150, 900, d) * (f(x / 300, z / 300) - .3) * 60 + smooth(1100, 2200, d) * Math.pow(ridge(620, 5), 1.7) * (260 + E.elev * 300) * sector;
    }
    let h = lerp(base, far, smooth(0, 190, d));
    if (this.seaSide) { const sx = this.seaSide * x, k = smooth(200, 330, sx + Math.sin(z / 160) * 24 * smooth(0, 200, d)); h = lerp(h, -9, k * (1 - smooth(900, 1500, Math.abs(z)) * .0)); }
    if (this.rext) { const dr = Math.abs(z - this.riverZ(x)); if (Math.abs(x) > H) { h = lerp(-2.4, h, smooth(this.rext.w * .35, this.rext.w * .5 + 70 + Math.max(0, d - 200) * .35, dr)); } }
    return r > 2250 ? h - (r - 2250) * .12 : h;
  }
  normal(x: number, z: number, out: THREE.Vector3, e = 1.2) { return out.set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize(); }

  private makeControl(): THREE.DataTexture {
    const N = 700, S = this.field.size, d = new Float32Array(N * N * 4), F = this.field, m = S / N;
    for (let k = 0; k < N * N; k++) { d[k * 4] = 60; d[k * 4 + 1] = 6; }
    const put = (x0: number, z0: number, x1: number, z1: number, fn: (x: number, z: number, k: number) => void) => { const i0 = Math.max(0, Math.floor((x0 + S / 2) / m)), i1 = Math.min(N - 1, Math.ceil((x1 + S / 2) / m)), j0 = Math.max(0, Math.floor((z0 + S / 2) / m)), j1 = Math.min(N - 1, Math.ceil((z1 + S / 2) / m)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn((i + .5) * m - S / 2, (j + .5) * m - S / 2, (j * N + i) * 4); };
    for (const r of F.roads) { for (let i = 1; i < r.length; i++) { const a = r[i - 1], b = r[i], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L; put(Math.min(a.x, b.x) - 26, Math.min(a.z, b.z) - 26, Math.max(a.x, b.x) + 26, Math.max(a.z, b.z) + 26, (x, z, k) => { const px = x - a.x, pz = z - a.z, t = clamp(px * ux + pz * uz, 0, L), ex = px - ux * t, ez = pz - uz * t, D = Math.hypot(ex, ez); if (D < d[k]) { d[k] = D; d[k + 1] = clamp(D * (ux * ez - uz * ex >= 0 ? 1 : -1), -6, 6); } }); } }
    for (const s of F.structures) put(s.x - s.w / 2 - 8, s.z - s.d / 2 - 8, s.x + s.w / 2 + 8, s.z + s.d / 2 + 8, (x, z, k) => { const D = Math.hypot(Math.max(0, Math.abs(x - s.x) - s.w / 2), Math.max(0, Math.abs(z - s.z) - s.d / 2)); d[k + 2] = Math.max(d[k + 2], 1 - smooth(0, 6.5, D)); });
    if (F.capture) { const c = F.capture; put(c.x - c.r - 4, c.z - c.r - 4, c.x + c.r + 4, c.z + c.r + 4, (x, z, k) => { d[k + 2] = Math.max(d[k + 2], 2 * (1 - smooth(c.r - 1, c.r + 2, Math.hypot(x - c.x, z - c.z)))); }); }
    for (const w of F.walls) put(Math.min(w.ax, w.bx) - 7, Math.min(w.az, w.bz) - 7, Math.max(w.ax, w.bx) + 7, Math.max(w.az, w.bz) + 7, (x, z, k) => { const dx = w.bx - w.ax, dz = w.bz - w.az, L2 = dx * dx + dz * dz || 1, t = clamp(((x - w.ax) * dx + (z - w.az) * dz) / L2), D = Math.hypot(w.ax + dx * t - x, w.az + dz * t - z); d[k + 2] = Math.max(d[k + 2], .95 * (1 - smooth(1.5, 7, D))); });
    for (const t of F.trees) { const R = (t.kind === 'sage' || t.kind === 'cactus' ? 1.5 : t.kind === 'rock' ? 2.5 : 4.6) * t.s; put(t.x - R, t.z - R, t.x + R, t.z + R, (x, z, k) => { d[k + 3] = Math.min(1, d[k + 3] + .8 * (1 - smooth(0, R, Math.hypot(x - t.x, z - t.z)))); }); }
    const h = new Uint16Array(d.length); for (let i = 0; i < d.length; i++) h[i] = THREE.DataUtils.toHalfFloat(d[i]);
    const t = new THREE.DataTexture(h, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  }

  private buildMesh(q: Quality) {
    const H = this.half, qi = Q_IDX[q], inner = [175, 233, 350, 350][qi], grow = [1.15, 1.1, 1.075, 1.065][qi], cap = [110, 75, 48, 38][qi], u: number[] = [];
    const st = 2 * H / inner, out: number[] = []; let s = st, x = H; while (x < 2700) { s = Math.min(cap, s * grow); x += s; out.push(x); }
    for (let i = out.length - 1; i >= 0; i--) u.push(-out[i]); for (let i = 0; i <= inner; i++) u.push(-H + i * st); u.push(...out);
    const n = u.length, pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 3; pos[k] = u[i]; pos[k + 1] = this.height(u[i], u[j]); pos[k + 2] = u[j]; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(n - 1, j + 1), k = (j * n + i) * 3, hx = (pos[(j * n + i1) * 3 + 1] - pos[(j * n + i0) * 3 + 1]) / (u[i1] - u[i0]), hz = (pos[(j1 * n + i) * 3 + 1] - pos[(j0 * n + i) * 3 + 1]) / (u[j1] - u[j0]), L = Math.hypot(hx, 1, hz); nor[k] = -hx / L; nor[k + 1] = 1 / L; nor[k + 2] = -hz / L; }
    // split into tiles so the frustum can drop most of the ring
    const T = 5, cuts = Array.from({ length: T + 1 }, (_, i) => Math.round(i * (n - 1) / T)), pa = new THREE.BufferAttribute(pos, 3), na = new THREE.BufferAttribute(nor, 3);
    this.mat = this.makeMaterial(q);
    for (let b = 0; b < T; b++) for (let a = 0; a < T; a++) {
      const idx: number[] = []; for (let j = cuts[b]; j < cuts[b + 1]; j++) for (let i = cuts[a]; i < cuts[a + 1]; i++) { const k = j * n + i; if (Math.abs(pos[k * 3 + 1] - pos[(k + n + 1) * 3 + 1]) > Math.abs(pos[(k + 1) * 3 + 1] - pos[(k + n) * 3 + 1])) idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); else idx.push(k, k + n, k + n + 1, k, k + n + 1, k + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', pa); g.setAttribute('normal', na); g.setIndex(idx);
      const box = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 0; i < idx.length; i += 3) box.expandByPoint(v.fromArray(pos, idx[i] * 3)); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 60;
      const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'terrain'; this.group.add(m); this.mesh ??= m;
    }
  }

  private makeMaterial(q: Quality) {
    const P = this.pal, E = this.env, m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), S = this.field.size, sg = this.setup.siege, F = this.field;
    const dirtTown = sg ? ({ playa: '#cbb48c', casino: '#a88b63', glass: '#8f8c86', suburb: '#8a8a5a', beehive: '#a59a78' } as Record<string, string>)[sg.arch] ?? '#8a7350' : '#8a7350';
    const U = { ...this.sh, uCtrl: { value: this.ctrl }, uWear: { value: this.wear }, cA: { value: col(P.a) }, cB: { value: col(P.b) }, cDry: { value: col(P.dry) }, cDirt: { value: col(P.dirt) }, cRock: { value: col(P.rock) }, cFar: { value: col(P.far) }, cYard: { value: col(dirtTown) }, uSnow: { value: E.snow }, uWet: { value: E.wet }, uK: { value: new THREE.Vector4(P.crack, P.ripple, P.crops, P.strata) }, uWaterY: { value: F.waterY ?? -999 }, uHill: { value: E.bg === 'forest' ? 1 : E.bg === 'alpine' ? .6 : 0 }, uSnowLine: { value: E.bg === 'alpine' ? 150 - E.snow * 160 : this.setup.elevation > 1500 || this.setup.month <= 2 || this.setup.month === 11 ? 210 : 900 } };
    m.defines = { ...m.defines, FAST: q === 'low' ? 1 : 0 };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vNW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position; vNW=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
        varying vec3 vW; varying vec3 vNW; uniform sampler2D uNoise,uCtrl,uWear; uniform vec3 cA,cB,cDry,cDirt,cRock,cFar,cYard,uSunDir,uSunCol; uniform float uSnow,uWet,uWaterY,uHill,uSnowLine,uTime; uniform vec4 uK;
        float gRough=1.; float gH=0.; float gPud=0.; uniform vec3 uSkyCol,uHorizon;
        vec4 nz(vec2 p){ return texture2D(uNoise,p); }
        mat2 r2(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
      `).replace('#include <color_fragment>', /* glsl */`
        vec2 P=vW.xz; vec3 Ng=normalize(vNW); float dist=length(cameraPosition-vW); float nearK=1.-smoothstep(25.,120.,dist); float HS=${(S / 2).toFixed(1)};
        vec2 uvF=P/${S.toFixed(1)}+.5; float inF=step(max(abs(P.x),abs(P.y)),HS-.5); float edgeK=smoothstep(HS-60.,HS+20.,max(abs(P.x),abs(P.y)));
        vec4 ctl=texture2D(uCtrl,clamp(uvF,.001,.999)); if(inF<.5) { ctl.b=0.; ctl.a=0.; ctl.r+=smoothstep(140.,330.,max(abs(P.x),abs(P.y))-HS)*30.; } vec4 wr=texture2D(uWear,uvF)*inF;
        vec4 n0=nz(P*.0031), n1=nz(r2(.7)*P*.013+n0.rg*.12), n2=nz(r2(1.9)*P*.061+.3), n3=nz(r2(2.6)*P*.27); float fine=n3.g; 
        #if FAST == 0
        vec4 n4=nz(r2(.4)*P*1.31); fine=mix(fine,n4.r*.6+n3.r*.4,nearK*.85);
        #endif
        float slope=1.-Ng.y; float macro=n0.r*.55+n1.r*.45;
        vec3 g=mix(cA,cB,smoothstep(.34,.66,macro)); g=mix(g,cDry,smoothstep(.56,.8,n1.g*.5+n0.g*.35+n2.r*.25)*.75);
        g*=.8+.4*n2.r; g*=.93+.14*fine;
        // plowed strips
        if(uK.z>0.){ vec2 q=r2(.35)*P; vec2 c=floor(q/vec2(86.,120.)); float hh=fract(sin(dot(c,vec2(12.9,78.2)))*43758.5); float on=step(.42,hh)*(1.-smoothstep(.02,.08,slope)); float a=hh>.7?q.x:q.y; float row=.5+.5*sin(a*3.6); float bd=min(min(fract(q.x/86.),1.-fract(q.x/86.))*86.,min(fract(q.y/120.),1.-fract(q.y/120.))*120.); on*=smoothstep(1.5,3.,bd); vec3 crop=hh>.82?mix(cDirt*1.1,cDry*1.15,row):hh>.6?mix(cDirt*.8,cA*1.25,row):mix(cDry*.8,vec3(.62,.45,.13),row); g=mix(g,crop*(.8+.4*n2.r),on*.8*mix(1.,.55,smoothstep(80.,400.,dist))); }
        float dirtK=smoothstep(.6,.86,n1.b*.32+n2.g*.4+n0.r*.38)*.7; dirtK=max(dirtK,smoothstep(.05,.17,slope+n2.r*.05)*.6);
        vec3 dirt=cDirt*(.68+.6*n2.r)*(.86+.28*fine);
        // sand ripples and dry-lake cracks
        if(uK.y>0.){ float rp=sin((P.y+n1.r*26.+n2.r*5.)*1.5+P.x*.35); g*=1.+rp*.09*uK.y*nearK; g=mix(g,cDry*1.06,smoothstep(.45,.9,n1.r)*.35*uK.y); }
        if(uK.x>0.){ float c1=nz(P*.021).a, c2=nz(r2(1.)*P*.083).a; float cr=(1.-smoothstep(.02,.13,c1))*.6+(1.-smoothstep(.03,.2,c2))*.55*nearK; g*=1.-cr*.42*uK.x*(1.-smoothstep(120.,420.,dist)); g*=.93+.12*nz(P*.021).b; gH-=cr*.3*uK.x; }
        vec3 base=mix(g,dirt,dirtK*(1.-uK.x*.8));
        // rock on steep ground, with sediment bands
        float rk=smoothstep(.13,.3,slope+(n2.r-.5)*.12); vec3 rock=cRock*(.6+.75*n2.r)*(.75+.5*n3.r); float band=fract(vW.y*.075+n1.r*.35); rock*=mix(1.,.72+.5*smoothstep(.1,.5,band)*(1.-smoothstep(.75,1.,band))+.18*mix(step(.5,fract(vW.y*.21+n1.g*.2)),.5,smoothstep(250.,700.,dist)),uK.w);
        rk=max(rk,smoothstep(160.,420.,vW.y-uHill*60.)*.75); base=mix(base,rock,rk);
        // distant woods: canopy stipple
        if(uHill>0.){ float df=smoothstep(HS-10.,HS+150.,max(abs(P.x),abs(P.y)))*(1.-smoothstep(230.,360.,vW.y+n1.r*90.))*(1.-smoothstep(.34,.5,slope)); vec4 cn=nz(P*.045); vec3 can=cFar*(.45+1.0*cn.b*n1.r+.35*cn.r); base=mix(base,can,df*uHill*.92); }
        float far=smoothstep(500.,1500.,dist); base=mix(base,mix(cFar,rock*.8,rk)*(.75+.5*n1.r),far*.45);
        // forest floor, yards, plazas
        base=mix(base,cDirt*vec3(.62,.55,.45)*(.7+.6*n3.r),clamp(ctl.a*1.1-n2.g*.3,0.,1.)*.75);
        float yard=smoothstep(.12,.6,min(ctl.b,1.)*(.75+.5*n2.r)); base=mix(base,cYard*(.62+.5*n2.r)*(.8+.4*fine),yard*.85);
        float plaza=smoothstep(1.1,1.4,ctl.b); if(plaza>0.){ vec2 t=r2(.785)*P*.42; vec2 e=abs(fract(t)-.5); float j=smoothstep(.44,.49,max(e.x,e.y)); float tv=fract(sin(dot(floor(t),vec2(41.3,289.1)))*4375.5); vec3 pv=vec3(.42,.38,.33)*(.72+.42*tv)*(.8+.4*fine); pv=mix(pv,cDirt*.55,j*.8); pv=mix(pv,base,smoothstep(.55,.75,n2.r+n1.r*.35)*.7); base=mix(base,pv,plaza); gRough=mix(gRough,.8,plaza); }
        // highway: cracked asphalt with a faded double yellow
        float rd=abs(ctl.r)+(n2.r-.5)*1.1; float road=(1.-smoothstep(3.5,3.95,rd)); float sh=1.-smoothstep(4.,7.4,rd+(n3.r-.5)*1.4);
        if(sh>0.){ base=mix(base,cDirt*(.95+.5*n2.r)*(.75+.5*fine),sh*.8);
          vec3 as=vec3(.115,.112,.115)*(.75+.6*n2.r)*(.75+.5*fine); float ck=1.-smoothstep(.02,.11,nz(P*.055).a); as*=1.-ck*.65*nearK; as=mix(as,cDirt*(.6+.5*n2.r),smoothstep(.54,.8,n1.r*.6+n2.r*.4)*.6);
          float wear=.45+.55*smoothstep(.35,.6,n2.g+n3.r*.3-.12); float yl=smoothstep(.055,.03,abs(abs(ctl.g)-.16)); float wl=smoothstep(.07,.04,abs(ctl.r-3.1)); vec3 paint=vec3(.72,.47,.06)*yl+vec3(.6,.58,.52)*wl; as=mix(as,paint,clamp(yl+wl,0.,1.)*wear*(1.-smoothstep(90.,220.,dist)*.6));
          base=mix(base,as,road); gRough=mix(gRough,.86,road); }
        // battle wear: trampled paths, then churned mud
        float tr=wr.r*(.7+.6*n2.r); vec3 mud=mix(cDirt*.78,cDirt*vec3(.5,.46,.42),smoothstep(.5,1.,tr)); base=mix(base,mud*(.7+.6*fine),smoothstep(.12,.62,tr)*(.85-.35*road)); base=mix(base,vec3(.028,.024,.022)*(1.+fine),clamp(wr.g*1.3-n2.g*.35,0.,1.)*.88);
        // snow cover
        float sn=0.; if(uSnow>0.){ sn=smoothstep(1.-uSnow*1.08,1.25-uSnow*.75,.55*n1.r+.3*n2.r+.35*(1.-slope*2.6)); sn*=1.-smoothstep(.2,.42,slope); sn*=1.-road*.62*(1.-n2.r*.5); sn*=1.-smoothstep(.25,.8,tr)*.85; sn*=1.-clamp(ctl.a*.55,0.,1.); }
        sn=max(sn,smoothstep(uSnowLine,uSnowLine+90.,vW.y+n1.r*60.)*(1.-smoothstep(.34,.6,slope))); float dr=sin(dot(P,vec2(.42,.23))+n1.r*14.+n2.r*3.); vec3 snc=mix(vec3(.47,.57,.74),vec3(.78,.81,.86),smoothstep(.3,.68,n1.r*.6+n2.r*.4))*(.95+.05*dr*nearK); gH+=sn*(dr*.12+n1.r*1.4); base=mix(base,snc,clamp(sn,0.,1.)*.96); gRough=mix(gRough,.72,sn);
        // shore
        float wy=vW.y-uWaterY; float dampK=1.-smoothstep(.1,1.3,wy+n2.r*.5); if(uWaterY>-900.){ vec3 sand=mix(cDirt*1.15,cDry,.4)*(.8+.35*n2.r); base=mix(base,sand,(1.-smoothstep(.5,2.4,wy+n2.r*1.2))*.8*(1.-sn)); base*=1.-.42*dampK; gRough=mix(gRough,.45,dampK*.8); }
        // rain: dark soaked ground and puddles
        if(uWet>0.){ base*=1.-.2*uWet; float pd=smoothstep(.70,.80,n1.r*.45+(1.-n2.r)*.4+tr*.2+road*.09-slope*3.+.03)*uWet; gRough=mix(mix(gRough,.7,uWet),.12,pd); base=mix(base,base*.55,pd); gPud=pd; }
        gH+=(n2.r*.9+n3.r*.3*(1.-smoothstep(10.,50.,dist)))*(1.-sn*.7)*(1.-.72*road);
        diffuseColor.rgb=base;
      `).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
        .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        if(uWet>0.){ vec3 V=normalize(cameraPosition-vW); vec2 rp=texture2D(uNoise,vW.xz*.7+uTime*vec2(.21,.17)).rg-.5; vec3 N=normalize(vec3(rp.x*.22,1.,rp.y*.22)); vec3 R=reflect(-V,N); float f=.06+.94*pow(1.-max(dot(N,V),0.),4.); vec3 sk=mix(uHorizon,uSkyCol,1.-exp(-max(R.y,0.)*3.)); totalEmissiveRadiance+=sk*f*(gPud*.95+.07)*uWet+uSunCol*pow(max(dot(R,uSunDir),0.),90.)*gPud*.35; }`)
        .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
        { vec3 fN=normalize(cross(dFdx(vW),dFdy(vW))); if(fN.y<0.) fN=-fN; float fk=.4*smoothstep(150.,600.,dist); vec3 nW=normalize(mix(Ng,fN,fk));
          float bs=mix(.05,1.1,smoothstep(20.,200.,dist)); vec2 dH=vec2(dFdx(gH),dFdy(gH)); vec3 sx=dFdx(vW),sy=dFdy(vW); vec3 R1=cross(sy,nW),R2=cross(nW,sx); float det=dot(sx,R1); vec3 gr=sign(det)*(dH.x*R1+dH.y*R2); float am=.26*(1.-smoothstep(60.,240.,dist))*smoothstep(.06,.3,gRough); nW=normalize(abs(det)*nW-gr*am);
          normal=normalize((viewMatrix*vec4(nW,0.)).xyz); }`);
    };
    return m;
  }

  private buildWater(y: number, q: Quality) {
    const S = this.field.size, sea = this.seaSide !== 0, g = new THREE.PlaneGeometry(5200, sea ? 5200 : 2600, 1, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: true, fog: false, uniforms: { ...this.sh, uH: { value: this.heightTex }, uZ: { value: this.env.zenith }, uHo: { value: this.env.horizon }, uGl: { value: this.env.glow }, uDeep: { value: col(sea ? '#0f4a5c' : '#1f4a48').multiplyScalar(1 - this.env.night * .75) }, uShal: { value: col(sea ? '#3f9a94' : '#6f7a50').multiplyScalar(1 - this.env.night * .75) }, uSea: { value: sea ? 1 : 0 }, uWetR: { value: this.env.wet } },
      vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */`precision highp float; varying vec3 vW; uniform sampler2D uNoise; uniform highp sampler2D uH; uniform vec3 uZ,uHo,uGl,uDeep,uShal,uSunDir,uSunCol; uniform float uTime,uSea,uWetR;
      float hAt(vec2 p){ vec2 g=clamp(p/${S.toFixed(1)}+.5,0.,1.)*${(this.field.grid - 1).toFixed(1)}; ivec2 i=ivec2(floor(g)); vec2 f=g-vec2(i); ivec2 m=ivec2(${this.field.grid - 1}); float a=texelFetch(uH,min(i,m),0).r,b=texelFetch(uH,min(i+ivec2(1,0),m),0).r,c=texelFetch(uH,min(i+ivec2(0,1),m),0).r,d=texelFetch(uH,min(i+ivec2(1,1),m),0).r; return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
      void main(){ vec2 P=vW.xz; vec3 V=cameraPosition-vW; float D=length(V); V/=D; float inF=step(max(abs(P.x),abs(P.y)),${(S / 2).toFixed(1)});
        float dep=mix(uSea>.5?7.:2.,vW.y-hAt(P),inF); vec2 fl=uSea>.5?vec2(.35,.6):vec2(1.3,.12);
        vec2 a=texture2D(uNoise,P*vec2(.05,.075)-fl*uTime*.055).rg-.5, b=texture2D(uNoise,P*vec2(.13,.17)+vec2(.3,.7)-fl*uTime*.12).gr-.5, c=texture2D(uNoise,P*.021+fl.yx*uTime*.01).rg-.5; float rough=mix(1.,.18,smoothstep(25.,320.,D));
        vec3 N=normalize(vec3((a.x*.55+b.x*.4+c.x*.5)*.3*rough,1.,(a.y*.55+b.y*.4+c.y*.5)*.3*rough));
        float fr=.03+.97*pow(1.-max(dot(N,V),0.),5.); vec3 R=reflect(-V,N); R.y=abs(R.y); vec3 sky=mix(mix(uHo,uZ,.35),uZ,1.-exp(-R.y*3.))*.92; float s=max(dot(R,uSunDir),0.); sky+=uGl*(pow(s,8.)*.35); vec3 spec=uSunCol*(pow(s,380.)*3.+pow(s,60.)*.08);
        float k=1.-exp(-max(dep,0.)*1.1); vec3 body=mix(uShal,uDeep,k)*(.35+.65*max(uSunDir.y,.2))*(.8+.5*(uSunCol.r+uSunCol.g)*.12); body+=uShal*max(a.x+b.y,0.)*.3;
        float fn=texture2D(uNoise,P*.16-fl*uTime*.1).g; float shore=(1.-smoothstep(.03,.14+fn*.3,dep)); float wave=uSea*smoothstep(.75,1.,sin(dep*2.6+uTime*1.3+fn*2.5))*(1.-smoothstep(.3,3.2,dep)); float riff=(1.-uSea)*(1.-smoothstep(.25,.6,dep))*smoothstep(.56,.74,fn); float foam=clamp(shore*.7+wave*.7+riff*.5,0.,1.)*smoothstep(.4,.66,fn+.06);
        vec3 col=mix(body,sky,fr)+spec; col=mix(col,(uHo*.55+uSunCol*.16)*vec3(.95,1.,1.02),foam*.8); float al=clamp(smoothstep(0.,.22,dep)*.55+k*.55+fr*.4+foam*.5,0.,1.); al*=smoothstep(-.02,.05,dep); if(al<.01) discard; gl_FragColor=vec4(col,al); }`,
    });
    this.water = new THREE.Mesh(g, m); this.water.position.set(0, y, sea ? 0 : (this.rext ? (this.rext.l + this.rext.r) / 2 : 0)); this.water.renderOrder = 1; this.water.name = 'water'; this.group.add(this.water);
  }

  /* ── battle wear ── */
  addWear(x: number, z: number, v: number, ch: 0 | 1 = 0) { const i = ((x / this.field.size + .5) * TRAMPLE_N) | 0, j = ((z / this.field.size + .5) * TRAMPLE_N) | 0; if (i < 0 || j < 0 || i >= TRAMPLE_N || j >= TRAMPLE_N) return; const k = (j * TRAMPLE_N + i) * 2 + ch; this.wearF[k] = Math.min(1, this.wearF[k] + v); this.wearDirty = true; }
  addScorch(x: number, z: number, r: number, v: number) { const m = this.field.size / TRAMPLE_N, n = Math.ceil(r / m); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d = Math.hypot(i, j) * m; if (d <= r + m * .5) this.addWear(x + i * m, z + j * m, v * (1 - d / (r + m)), 1); } }
  flushWear() { if (!this.wearDirty) return; this.wearDirty = false; const d = this.wear.image.data as Uint8Array, f = this.wearF; for (let i = 0, k = 0; i < f.length; i += 2, k += 4) { d[k] = f[i] * 255; d[k + 1] = f[i + 1] * 255; } this.wear.needsUpdate = true; }

  dispose() { for (const t of [this.ctrl, this.wear, this.heightTex]) t.dispose(); for (const c of this.group.children) { const m = c as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }
}

/** Wind-blown grass that tiles invisibly around the camera. */
export class Grass {
  mesh: THREE.Mesh; private u: Record<string, { value: unknown }>;
  constructor(t: Terrain, field: BattleField, env: Env, sh: SharedU, q: Quality, amount: number) {
    const n = Math.round([0, 9000, 26000, 52000][Q_IDX[q]] * Math.min(1, amount * 1.05)), L = [0, 80, 110, 140][Q_IDX[q]], P = t.pal, blades = 9, pos: number[] = [], idx: number[] = [], bend: number[] = [], S = field.size;
    let s = 1; const rnd = () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0; return ((s ^ (s >>> 13)) >>> 0) / 4294967296; };
    for (let b = 0; b < blades; b++) { const a = b / blades * 6.283 + rnd(), r = .05 + rnd() * .26, cx = Math.cos(a) * r, cz = Math.sin(a) * r, w = .014 + rnd() * .013, h = .32 + rnd() * .4, fa = rnd() * 6.283, dx = Math.cos(fa) * w, dz = Math.sin(fa) * w, lx = Math.cos(a) * .16 * h, lz = Math.sin(a) * .16 * h, k = pos.length / 3; pos.push(cx - dx, 0, cz - dz, cx + dx, 0, cz + dz, cx - dx * .7 + lx * .4, h * .55, cz - dz * .7 + lz * .4, cx + dx * .7 + lx * .4, h * .55, cz + dz * .7 + lz * .4, cx + lx * 1.4, h, cz + lz * 1.4); bend.push(0, 0, .55, .55, 1); idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(bend, 1)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx);
    const o = new Float32Array(n * 4); for (let i = 0; i < n; i++) { o[i * 4] = rnd() * L; o[i * 4 + 1] = rnd() * L; o[i * 4 + 2] = rnd(); o[i * 4 + 3] = rnd(); } g.setAttribute('aO', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = n;
    this.u = { ...sh, uH: { value: t.heightTex }, uCtrl: { value: t.ctrl }, uWear: { value: t.wear }, cA: { value: col(P.a) }, cB: { value: col(P.b) }, cDry: { value: col(P.dry) }, cTip: { value: col(P.tip) }, uC: { value: new THREE.Vector2() }, uL: { value: L }, uAmt: { value: amount }, uSnowG: { value: env.snow }, uWy: { value: field.waterY ?? -999 }, uGusts: { value: Math.min(1.6, env.wind.length() * .55) }, uCrop: { value: P.crops } } as never;
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    m.onBeforeCompile = sd => {
      Object.assign(sd.uniforms, this.u);
      sd.vertexShader = sd.vertexShader.replace('#include <common>', /* glsl */`#include <common>
        attribute float aB; attribute vec4 aO; uniform highp sampler2D uH; uniform sampler2D uCtrl,uWear,uNoise; uniform vec2 uC,uWind; uniform float uL,uAmt,uTime,uSnowG,uWy,uGusts,uCrop; uniform vec3 cA,cB,cDry,cTip; varying vec3 vGc; varying float vB;
        float hAt(vec2 p){ vec2 g=clamp(p/${S.toFixed(1)}+.5,0.,1.)*${(field.grid - 1).toFixed(1)}; ivec2 i=ivec2(floor(g)); vec2 f=g-vec2(i); ivec2 m=ivec2(${field.grid - 1}); float a=texelFetch(uH,min(i,m),0).r,b=texelFetch(uH,min(i+ivec2(1,0),m),0).r,c=texelFetch(uH,min(i+ivec2(0,1),m),0).r,d=texelFetch(uH,min(i+ivec2(1,1),m),0).r; return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
        mat2 r2g(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }`)
        .replace('#include <begin_vertex>', /* glsl */`
        vec2 gp=aO.xy+uL*floor((uC-aO.xy)/uL+.5); vec4 ct=texture2D(uCtrl,gp/${S.toFixed(1)}+.5); vec2 w0=texture2D(uWear,gp/${S.toFixed(1)}+.5).rg;
        vec4 n0=texture2D(uNoise,gp*.0031), n1=texture2D(uNoise,r2g(.7)*gp*.013+n0.rg*.12), n2=texture2D(uNoise,r2g(1.9)*gp*.061+.3);
        float gy=hAt(gp); float sl=abs(hAt(gp+vec2(1.5,0.))-gy)+abs(hAt(gp+vec2(0.,1.5))-gy);
        float dens=smoothstep(.62,.36,n1.b*.3+n2.g*.4+n0.r*.3-.1*uAmt)*uAmt+uAmt*.25; float keep=step(aO.z,dens)*smoothstep(4.4,6.5,abs(ct.r)+n2.r)*(1.-smoothstep(.1,.45,min(ct.b,1.)))*(1.-smoothstep(1.,2.2,sl))*(1.-smoothstep(.12,.5,w0.r+w0.g))*(1.-ct.a*.6)*step(uWy+.7,gy)*(1.-uSnowG*.72*step(aO.w,.8)); 
        float edge=1.-smoothstep(uL*.34,uL*.5,length(gp-uC)); float hsc=keep*edge*(.45+.6*aO.w)*(.6+.75*n1.r); float ta=step(.93,aO.w);
        float an=aO.z*61.; vec3 lp=position; lp.xz=r2g(an)*lp.xz*(1.+hsc*.4); lp.y*=hsc*.92;
        float gust=texture2D(uNoise,gp*.008-uWind*uTime*.035).r; vec2 wd=normalize(uWind)*(sin(uTime*2.1+gp.x*.35+gp.y*.2+aO.z*6.)*.12+(gust-.35)*1.05)*uGusts; lp.xz+=wd*aB*aB*hsc*.62; lp.y-=dot(wd,wd)*aB*hsc*.12;
        vec3 transformed=hsc<.04?vec3(0.,-999.,0.):vec3(gp.x+lp.x,gy+lp.y-.03,gp.y+lp.z);
        vec3 gc=mix(cA,cB,smoothstep(.34,.66,n0.r*.55+n1.r*.45)); gc=mix(gc,cDry,smoothstep(.56,.8,n1.g*.5+n0.g*.35+n2.r*.25)*.75); vGc=mix(gc*(.74+.3*n2.r),mix(gc*1.12,cTip,.2+.4*aO.w),aB)*(.88+.24*fract(aO.z*17.)); vGc=mix(vGc,aO.z>.965?vec3(.75,.32,.5):vec3(.85,.62,.12),ta*step(.9,aB)*step(.55,n2.g)); vGc=mix(vGc,vec3(.8,.85,.92),uSnowG*aB*.6); vB=aB;`);
      sd.fragmentShader = sd.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGc; varying float vB; uniform vec3 uSunDir,uSunCol;').replace('#include <color_fragment>', 'diffuseColor.rgb=vGc;')
        .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); vec3 nonPerturbedNormal=normal;')
        .replace('#include <emissivemap_fragment>', 'vec3 vdir=normalize(vViewPosition); vec3 sdv=(viewMatrix*vec4(uSunDir,0.)).xyz; totalEmissiveRadiance+=vGc*uSunCol*pow(max(dot(-vdir,sdv),0.),3.)*.09*vB;');
    };
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.name = 'grass'; this.mesh.visible = n > 0;
  }
  update(cam: THREE.Vector3, dir: THREE.Vector3, height: number) { const L = this.u.uL.value as number, h = Math.hypot(dir.x, dir.z) || 1, k = L * .36; (this.u.uC.value as THREE.Vector2).set(cam.x + dir.x / h * k, cam.z + dir.z / h * k); this.mesh.visible = height < L * .62 && (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount > 0; }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
