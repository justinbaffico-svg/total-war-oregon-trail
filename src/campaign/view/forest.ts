import * as THREE from 'three';
import { MAP_H, MAP_W } from '@/core/geo';
import { RNG } from '@/core/rng';
import { makeNoise } from '@/core/math';
import { settings } from '@/core/settings';
import { U, patchLit } from './ground';
import { PAINT } from './terrain';
import type { World } from './world';
const CX = 7, CZ = 6, SW = MAP_W / CX, SH = MAP_H / CZ;
type V3 = [number, number, number];
/** flat-shaded triangle soup with per-vertex colour (r = shade, g = height 0..1, b = part) */
class Soup { p: number[] = []; n: number[] = []; c: number[] = [];
  tri(a: V3, b: V3, d: V3, ca: V3, cb = ca, cd = ca) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; this.p.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) this.n.push(x / l, y / l, z / l); this.c.push(...ca, ...cb, ...cd); }
  cone(y0: number, y1: number, r: number, k: number, tw: number, part = 0) { for (let i = 0; i < k; i++) { const a = i / k * 6.283 + tw, b = (i + 1) / k * 6.283 + tw; this.tri([Math.cos(b) * r, y0, Math.sin(b) * r], [Math.cos(a) * r, y0, Math.sin(a) * r], [0, y1, 0], [.62, y0, part], [.62, y0, part], [1.15, y1, part]); } }
  trunk(y1: number, r: number) { for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283, b = (i + 1) / 3 * 6.283, A: V3 = [Math.cos(a) * r, 0, Math.sin(a) * r], B: V3 = [Math.cos(b) * r, 0, Math.sin(b) * r], C: V3 = [A[0] * .7, y1, A[2] * .7], D: V3 = [B[0] * .7, y1, B[2] * .7]; this.tri(B, A, C, [1, 0, 1]); this.tri(B, C, D, [1, 0, 1]); } }
  blob(cy: number, rx: number, ry: number, seed: number, detail = 0) { const g = detail < 0 ? new THREE.OctahedronGeometry(1, 0) : new THREE.IcosahedronGeometry(1, detail), a = g.getAttribute('position'), nz = makeNoise(seed); const P = (i: number): V3 => { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), w = .82 + .36 * nz.n2(x * 2 + 5, z * 2 + y * 3 + 5); return [x * rx * w, cy + y * ry * w, z * rx * w]; }; for (let i = 0; i < a.count; i += 3) { const q = [P(i), P(i + 1), P(i + 2)] as [V3, V3, V3]; const s = (v: V3): V3 => [.62 + .5 * ((v[1] - cy) / ry * .5 + .5), v[1], 0]; this.tri(q[0], q[1], q[2], s(q[0]), s(q[1]), s(q[2])); } g.dispose(); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return g; } }
const GEO = {
  fir: [() => { const s = new Soup(); s.trunk(.2, .045); s.cone(.14, .56, .27, 6, 0); s.cone(.38, .80, .20, 6, .5); s.cone(.62, 1.05, .125, 5, 1); return s.geo(); }, () => { const s = new Soup(); s.cone(.08, 1.04, .25, 4, .4); return s.geo(); }],
  leaf: [() => { const s = new Soup(); s.trunk(.42, .035); s.blob(.62, .27, .34, 5); return s.geo(); }, () => { const s = new Soup(); s.blob(.6, .28, .36, 5, -1); return s.geo(); }],
  sage: [() => { const s = new Soup(); s.blob(.10, .2, .14, 9); return s.geo(); }],
};
const INST = `attribute vec4 aPos; attribute vec4 aVar; uniform float uRange; uniform sampler2D uTerr; uniform vec4 uSel; uniform vec4 uFire[4];`;
/** aVar: rotation, rank 0..1, tint 0..1, kind (0 fir, 1 aspen, 2 oak, 3 sage) */
const XF = `float tD=distance(cameraPosition,aPos.xyz); float keep=uRange<0.?1.-smoothstep(-uRange*.7,-uRange,tD):1.-smoothstep(0.,.12,aVar.y-mix(1.,.40,smoothstep(45.,190.,tD))); vec4 tT=texture2D(uTerr,aPos.xz/vec2(240.,192.)); float own=smoothstep(.10,.30,max(tT.r,max(tT.g,tT.b))); keep*=mix(1.,smoothstep(.42+tD*.003,.62+tD*.0045,tT.a*4.),own); keep*=1.-uSel.w*(1.-smoothstep(uSel.z*.8,uSel.z*1.25,distance(aPos.xz,uSel.xy))); for(int i=0;i<4;i++) if(uFire[i].z>0.) keep*=mix(.72,1.,smoothstep(uFire[i].w*.6,uFire[i].w*1.1,distance(aPos.xz,uFire[i].xy))); float sz=aPos.w*keep*(1.+tD*.0022); float bare=step(.5,aVar.w)*step(aVar.w,1.5)*uSeason.x;
 vec3 q=transformed*vec3(1.-.45*bare*step(.35,transformed.y),1.,1.-.45*bare*step(.35,transformed.y)); float cr=cos(aVar.x),sr=sin(aVar.x); q=vec3(q.x*cr+q.z*sr,q.y,-q.x*sr+q.z*cr); q.xz+=sin(uTime*1.3+aPos.x*.7+aPos.z*.4)*.018*q.y*q.y; transformed=q*sz+aPos.xyz;`;
export class Forest {
  group = new THREE.Group(); count = 0; private chunks: { c: THREE.Vector3; kind: 'fir' | 'leaf' | 'sage'; m: THREE.Mesh; lod: THREE.InstancedBufferGeometry[]; cur: number }[] = []; private mats: THREE.Material[] = []; private bases: THREE.BufferGeometry[] = [];
  constructor(w: World, terr: Record<string, THREE.IUniform>) {
    const Q = settings.quality, want = { low: 14000, medium: 36000, high: 110000, ultra: 150000 }[Q], wantSage = { low: 0, medium: 14000, high: 42000, ultra: 60000 }[Q];
    const rng = new RNG(4711), nz = makeNoise(77), step = .36, buckets = new Map<string, number[]>();
    const push = (kind: string, x: number, y: number, z: number, s: number, k: number, tint: number) => { const key = kind + '|' + Math.min(CX - 1, x / SW | 0) + '|' + Math.min(CZ - 1, z / SH | 0); let b = buckets.get(key); if (!b) buckets.set(key, b = []); b.push(x, y, z, s, rng.next() * 6.283, rng.next(), tint, k); };
    const cand: number[] = [], sage: number[] = [];
    for (let z = .3; z < MAP_H - .3; z += step) for (let x = .3; x < MAP_W - .3; x += step) {
      const X = x + rng.range(-.18, .18), Z = z + rng.range(-.18, .18), g = w.greenAt(X, Z), e = w.elevAt(X, Z); if (w.shoreAt(X, Z) < .12 || !w.clear(X, Z)) continue;
      const tl = 1900 + Z / MAP_H * 1750 + (X < 60 ? 150 : 350), clump = nz.fbm(X * .28, Z * .28, 3), p = g * 1.3 + (g > .12 ? (clump - .45) * 1.3 : 0); if (e < tl + rng.range(-160, 160) && rng.next() < p) { cand.push(X, Z, e); continue; }
      if (g < .35 && e < 2300 && clump > .46 && rng.next() < .32) sage.push(X, Z, clump);
    }
    const kt = Math.min(1, want / (cand.length / 3)), ks = Math.min(1, wantSage / (sage.length / 3));
    for (let i = 0; i < cand.length; i += 3) {
      if (rng.next() > kt) continue; const x = cand[i], z = cand[i + 1], e = cand[i + 2], patch = nz.fbm(x * .16 + 50, z * .16, 3), rockies = x > 118 && e > 1700, cal = x < 62 && z > 128 && e < 750, nw = x < 48 && z < 100;
      const aspen = (rockies ? patch > .54 : nw && e < 250 ? patch > .56 : patch > .66) && rng.next() < .85, k = cal ? 2 : aspen ? 1 : 0, red = x < 24 && z > 108 && z < 160 ? 1.45 : 1;
      push(k ? 'leaf' : 'fir', x, w.groundY(x, z) - .02, z, (k ? rng.range(.46, .72) : rng.range(.52, .95) * red) * (Q === 'low' ? 1.25 : 1), k, rng.next());
    }
    for (let i = 0; i < sage.length; i += 3) if (rng.next() < ks) push('sage', sage[i], w.groundY(sage[i], sage[i + 1]) - .015, sage[i + 1], rng.range(.28, .72), 3, rng.next());
    const base = Object.fromEntries(Object.entries(GEO).map(([k, f]) => [k, f.map(x => { const g = x(); this.bases.push(g); return g; })]));
    const mk = (range: number) => {
      const uRange = { value: range }, m = new THREE.MeshLambertMaterial({ vertexColors: true });
      m.onBeforeCompile = s => { s.uniforms.uRange = uRange; Object.assign(s.uniforms, U, { uTerr: terr.uTerr, uSel: PAINT.uSel, uFire: PAINT.uFire });
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${INST} uniform float uTime; uniform vec4 uSeason; uniform vec2 uSnowL; uniform sampler2D uB;`)
          .replace('#include <color_vertex>', `{ float k=aVar.w,t=aVar.z; vec3 a; float leafy=0.;
            if(k<.5) a=mix(vec3(.030,.085,.036),vec3(.085,.150,.050),t); else if(k<1.5){ leafy=1.; a=mix(vec3(.12,.21,.045),vec3(.20,.29,.07),t); a=mix(a,mix(vec3(.24,.38,.08),vec3(.34,.44,.12),t),uSeason.y); a=mix(a,mix(vec3(.92,.50,.035),vec3(.80,.22,.03),t*t),uSeason.w); a=mix(a,vec3(.20,.165,.14),uSeason.x); } else if(k<2.5) a=mix(vec3(.085,.12,.035),vec3(.16,.17,.05),t); else a=mix(vec3(.17,.205,.095),vec3(.27,.25,.12),t)*mix(vec3(1.),vec3(.85,1.12,.8),uSeason.y);
            a*=color.r; if(color.b>.5) a=mix(vec3(.10,.062,.036),vec3(.52,.50,.45),leafy);
            float km=texture2D(uB,aPos.xz/vec2(240.,192.)).r, line=uSnowL.x+uSnowL.y*aPos.z/192.+.75*(1.-smoothstep(8.,62.,aPos.x)); float sn=smoothstep(-.05,.25,km-line+(t-.5)*.3)*(1.-color.b); a=mix(a,vec3(.80,.86,.94),sn*smoothstep(.12,.9,color.g+(t-.5)*.4)*(leafy>.5?.45:.86)); { vec4 T=texture2D(uTerr,aPos.xz/vec2(240.,192.)); vec3 oc=T.rgb*T.rgb; float o=smoothstep(.10,.30,max(T.r,max(T.g,T.b))); a=mix(a,a*.88+oc*.07*color.r,o*.6); } for(int i=0;i<4;i++) if(uFire[i].z>0.) a=mix(a,vec3(.022,.018,.016),1.-smoothstep(uFire[i].w*.8,uFire[i].w*1.1,distance(aPos.xz,uFire[i].xy))); vColor=vec4(a,1.); }`)
          .replace('#include <beginnormal_vertex>', `vec3 objectNormal=normal; { float cr=cos(aVar.x),sr=sin(aVar.x); objectNormal=vec3(normal.x*cr+normal.z*sr,normal.y,-normal.x*sr+normal.z*cr); objectNormal=normalize(mix(objectNormal,vec3(0.,1.,0.),.25)); }`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>\n${XF}`); };
      patchLit(m, { snow: false, key: 'tree' }); this.mats.push(m);
      const d = new THREE.MeshDepthMaterial(); d.onBeforeCompile = s => { s.uniforms.uRange = uRange; s.uniforms.uTime = U.uTime; s.uniforms.uSeason = U.uSeason; s.uniforms.uTerr = terr.uTerr; s.uniforms.uSel = PAINT.uSel; s.uniforms.uFire = PAINT.uFire; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${INST} uniform float uTime; uniform vec4 uSeason;`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${XF}`); }; d.customProgramCacheKey = () => 'treeDepth'; this.mats.push(d); return { m, d };
    };
    const tall = mk(1), low = mk(-46);
    for (const [key, b] of buckets) {
      const [kind, cx, cz] = key.split('|') as ['fir' | 'leaf' | 'sage', string, string], n = b.length / 8, a = new Float32Array(n * 4), v = new Float32Array(n * 4); let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { for (let q = 0; q < 4; q++) { a[i * 4 + q] = b[i * 8 + q]; v[i * 4 + q] = b[i * 8 + 4 + q]; } lo = Math.min(lo, a[i * 4 + 1]); hi = Math.max(hi, a[i * 4 + 1]); }
      const A = new THREE.InstancedBufferAttribute(a, 4), V = new THREE.InstancedBufferAttribute(v, 4), c = new THREE.Vector3((+cx + .5) * SW, (lo + hi) / 2, (+cz + .5) * SH), sph = new THREE.Sphere(c, Math.hypot(SW / 2, SH / 2, (hi - lo) / 2) + 1.2);
      const lod = base[kind].map(g0 => { const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'color']) g.setAttribute(k, g0.getAttribute(k)); g.setAttribute('aPos', A); g.setAttribute('aVar', V); g.instanceCount = n; g.boundingSphere = sph; return g; });
      const mt = kind === 'sage' ? low : tall, m = new THREE.Mesh(lod[0], mt.m); m.customDepthMaterial = mt.d; m.castShadow = kind !== 'sage'; m.receiveShadow = false; m.renderOrder = 10; m.matrixAutoUpdate = false; this.group.add(m); this.chunks.push({ c, kind, m, lod, cur: 0 }); this.count += n;
    }
  }
  update(cam: THREE.Vector3) {
    const k = { low: .9, medium: .9, high: 1.3, ultra: 1.8 }[settings.quality];
    for (const c of this.chunks) { const d = cam.distanceTo(c.c) - 23; if (c.kind === 'sage') { c.m.visible = d < 46; continue; } const l = d < 26 * k ? 0 : 1; if (l !== c.cur) { c.cur = l; c.m.geometry = c.lod[l]; } c.m.castShadow = d < 95 * k; }
  }
  dispose() { this.chunks.forEach(c => c.lod.forEach(g => g.dispose())); this.bases.forEach(g => g.dispose()); this.mats.forEach(m => m.dispose()); }
}
