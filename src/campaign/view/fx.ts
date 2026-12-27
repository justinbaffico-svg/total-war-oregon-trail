import * as THREE from 'three';
import { MAP_H, MAP_W, project } from '@/core/geo';
import { RNG } from '@/core/rng';
import { settings } from '@/core/settings';
import { GROUND, U } from './ground';
import type { World } from './world';

const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const PUFF = `float puff(vec2 q,float s,float t){ float r=length(q); vec2 u=q*.13+vec2(s*7.31,s*3.77+t*.05); float n=texture2D(uNoise,u).r*.6+texture2D(uNoise,u*2.7).g*.5; return smoothstep(1.,.25,r+(n-.5)*1.25)*smoothstep(1.,.8,r); }`;
export const enum Emit { Smoke = 0, Steam = 1, Dust = 2, Fire = 3, BigSmoke = 4 }
export interface Emitter { x: number; y: number; z: number; kind: Emit; s: number; color?: string }

/** All looping ambience (chimneys, volcano steam, playa dust, wildfires) in a single stateless draw call. */
export class Ambient {
  mesh: THREE.Mesh; private mat: THREE.ShaderMaterial; private per = settings.quality === 'low' ? 7 : 12;
  constructor() {
    this.mat = new THREE.ShaderMaterial({ ...PREMUL, uniforms: U, vertexShader: `attribute vec4 aO,aK; attribute vec3 aC; varying vec2 vQ; varying vec4 vC; varying vec3 vP; varying vec2 vS; uniform float uTime;
      void main(){ float k=aK.x,s=aK.y,ph=aK.z,rn=aK.w; float rate=k<.5?.13:k<1.5?.075:k<2.5?.07:k<3.5?1.1:.055; float t=fract(uTime*rate*(.85+.3*rn)+ph); vec3 p=aO.xyz; float a=1.,r=.2; vec3 c=aC; float sway=sin(uTime*.4+aO.x)*.12;
        if(k<.5){ p+=vec3(t*t*1.3+sway*t,t*2.3,t*t*-.4+(rn-.5)*.15*t)*s; r=(.07+.34*t)*s; a=smoothstep(0.,.08,t)*pow(1.-t,1.5)*.55; }
        else if(k<1.5){ p+=vec3(t*t*2.4,t*2.6,(rn-.5)*.5*t)*s; r=(.16+.75*t)*s; a=smoothstep(0.,.1,t)*pow(1.-t,1.3)*.6; }
        else if(k<2.5){ p+=vec3(t*9.-4.5+(rn-.5)*3.,.25+t*.9*rn,(rn-.5)*7.+sin(t*5.+rn*9.)*.8)*s; r=(.55+1.3*t)*s; a=smoothstep(0.,.25,t)*smoothstep(1.,.5,t)*.30; }
        else if(k<3.5){ p+=vec3((rn-.5)*1.7*(1.-t*.5),t*.85,(fract(rn*7.7)-.5)*1.7*(1.-t*.5))*s; r=(.30-.22*t)*s; a=smoothstep(0.,.15,t)*(1.-t); }
        else { p+=vec3(t*7.+(rn-.5)*1.2,t*4.6+.3,(fract(rn*5.3)-.5)*1.6-t*1.2)*s; r=(.45+1.9*t)*s; a=smoothstep(0.,.08,t)*pow(1.-t,1.2)*.62; }
        vQ=position.xy; vS=vec2(rn+ph,t); vC=vec4(c,a); vP=p; vec4 mv=viewMatrix*vec4(p,1.); float ro=rn*6.28+t*(rn-.5)*2.; vec2 q=vec2(position.x*cos(ro)-position.y*sin(ro),position.x*sin(ro)+position.y*cos(ro)); mv.xy+=q*r; mv.z+=r*.5; gl_Position=projectionMatrix*mv; float D=length(mv.xyz); vC.a*=aO.w*(k<1.?1.-smoothstep(45.,95.,D):1.); }`,
      fragmentShader: GROUND + PUFF + `varying vec2 vQ; varying vec4 vC; varying vec3 vP; varying vec2 vS; void main(){ float a=puff(vQ,vS.x,uTime)*vC.a; if(a<.004) discard; if(vC.r>1.5){ vec3 f=mix(vec3(3.4,1.9,.45),vec3(2.4,.42,.04),vS.y); gl_FragColor=vec4(f*a*visAt(vP.xz),a*.25); return; } vec3 c=vC.rgb*(uSunCol*.3*(.65+.35*dot(normalize(vec3(vQ,.6)),normalize((viewMatrix*vec4(uSunDir,0.)).xyz)))+uSkyCol*.30); c=atmos(c,vP); gl_FragColor=vec4(c*a,a); }` });
    this.mesh = new THREE.Mesh(quad(), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 50;
  }
  set(list: Emitter[]) {
    const n = list.reduce((a, e) => a + this.per * (e.kind === Emit.Fire ? 2 : e.kind === Emit.Dust ? 2 : 1), 0), O = new Float32Array(n * 4), K = new Float32Array(n * 4), C = new Float32Array(n * 3), r = new RNG(99), col = new THREE.Color(); let i = 0;
    for (const e of list) { const m = this.per * (e.kind === Emit.Fire || e.kind === Emit.Dust ? 2 : 1); if (e.kind === Emit.Fire) col.setRGB(2, 1, 0); else col.set(e.color ?? ['#a9a39a', '#eef1f3', '#d9c6a2', '#fff', '#4a423d'][e.kind]); for (let q = 0; q < m; q++, i++) { O.set([e.x, e.y, e.z, 1], i * 4); K.set([e.kind, e.s, (q + r.next() * .5) / m, r.next()], i * 4); C.set([col.r, col.g, col.b], i * 3); } }
    const g = quad(); g.setAttribute('aO', new THREE.InstancedBufferAttribute(O, 4)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(K, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 3)); g.instanceCount = n; this.mesh.geometry.dispose(); this.mesh.geometry = g; this.mesh.visible = n > 0;
  }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
}

/** One-shot particles: clashes, fireworks, hammer dust, marching dust. Fixed pool, no allocation. */
export class Particles {
  mesh: THREE.Mesh; private n = settings.quality === 'low' ? 500 : 1400; private P: Float32Array; private C: Float32Array; private V: Float32Array; private L: Float32Array; private head = 0; private live = 0; private mat: THREE.ShaderMaterial; private aP; private aC; private c = new THREE.Color();
  constructor() {
    this.P = new Float32Array(this.n * 4); this.C = new Float32Array(this.n * 4); this.V = new Float32Array(this.n * 4); this.L = new Float32Array(this.n * 4);
    this.mat = new THREE.ShaderMaterial({ ...PREMUL, uniforms: U, vertexShader: 'attribute vec4 aP,aC; varying vec2 vQ; varying vec4 vC; varying vec3 vP; varying float vR; void main(){ vQ=position.xy; vC=aC; vP=aP.xyz; vR=fract(aP.w*91.7+float(gl_InstanceID)*.137); vec4 mv=viewMatrix*vec4(aP.xyz,1.); mv.xy+=position.xy*aP.w; mv.z+=aP.w*.5; gl_Position=projectionMatrix*mv; if(aP.w<=0.) gl_Position=vec4(2.,2.,2.,1.); }', fragmentShader: GROUND + PUFF + 'varying vec2 vQ; varying vec4 vC; varying vec3 vP; varying float vR; void main(){ if(vC.a>=2.){ float r=length(vQ); float a=smoothstep(1.,0.,r); a=a*a*(vC.a-2.); gl_FragColor=vec4(vC.rgb*a*3.2,0.); return; } float a=puff(vQ,vR,0.)*vC.a; gl_FragColor=vec4(haze(vC.rgb*(uSunCol*.24+uSkyCol*.3),vP)*a,a); }' });
    const g = quad(); this.aP = new THREE.InstancedBufferAttribute(this.P, 4).setUsage(THREE.DynamicDrawUsage); this.aC = new THREE.InstancedBufferAttribute(this.C, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', this.aP); g.setAttribute('aC', this.aC); g.instanceCount = this.n; this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 70; this.mesh.visible = false;
  }
  /** glow = additive spark, otherwise a soft puff. grav in units/s² */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: string, glow = false, grav = 0) { const i = this.head; this.head = (i + 1) % this.n; this.c.set(color); this.P.set([x, y, z, size], i * 4); this.C.set([this.c.r, this.c.g, this.c.b, glow ? 3 : .7], i * 4); this.V.set([vx, vy, vz, grav], i * 4); this.L.set([life, life, size, glow ? 1 : 0], i * 4); this.live = Math.max(this.live, life); }
  update(dt: number) {
    this.live -= dt; this.mesh.visible = this.live > -.1; if (!this.mesh.visible) return; const { P, C, V, L } = this;
    for (let i = 0; i < this.n; i++) { const k = i * 4; if (L[k] <= 0) { P[k + 3] = 0; continue; } L[k] -= dt; const t = 1 - Math.max(0, L[k]) / L[k + 1], dr = Math.exp(-1.6 * dt); V[k] *= dr; V[k + 1] = V[k + 1] * dr - V[k + 3] * dt; V[k + 2] *= dr; P[k] += V[k] * dt; P[k + 1] += V[k + 1] * dt; P[k + 2] += V[k + 2] * dt; if (L[k + 3]) { P[k + 3] = L[k + 2] * (1 - t * .6); C[k + 3] = 2 + (1 - t * t); } else { P[k + 3] = L[k + 2] * (.5 + 1.6 * t); C[k + 3] = .62 * (1 - t) * Math.min(1, t * 12); } if (L[k] <= 0) P[k + 3] = 0; }
    this.aP.needsUpdate = true; this.aC.needsUpdate = true;
  }
  burst(x: number, y: number, z: number, n: number, sp: number, life: number, size: number, color: string, glow = false, up = 1, grav = 0) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, e = Math.random(), s = sp * (.4 + .6 * Math.random()); this.emit(x, y, z, Math.cos(a) * s * (1 - e * .5), e * s * up, Math.sin(a) * s * (1 - e * .5), life * (.6 + .4 * Math.random()), size * (.6 + .8 * Math.random()), color, glow, grav); } }
  firework(x: number, y: number, z: number, color: string, k = 1) { const n = settings.quality === 'low' ? 26 : 54; for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.283, r = Math.sqrt(1 - u * u), s = 3.4 * k * (.85 + .15 * Math.random()); this.emit(x, y, z, Math.cos(a) * r * s, u * s, Math.sin(a) * r * s, 1.3 + Math.random() * .5, .13 * k, i % 5 ? color : '#fff2c0', true, 1.5 * k); } }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
}

/** Volumetric-ish cloud deck: stacked slices of the same field that casts the ground shadows. */
export class Sky {
  group = new THREE.Group(); private mats: THREE.ShaderMaterial[] = []; private snow: THREE.Points; private snowMat: THREE.ShaderMaterial; private birds: THREE.Mesh; private birdMat: THREE.ShaderMaterial; private cf = { value: 0 };
  constructor(w: World) {
    const n = { low: 2, medium: 3, high: 5, ultra: 7 }[settings.quality], g = new THREE.PlaneGeometry(MAP_W + 70, MAP_H + 70); g.rotateX(-Math.PI / 2);
    for (let i = 0; i < n; i++) { const h = i / Math.max(1, n - 1), m = new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, uniforms: { ...U, uH: { value: h }, uN: { value: n }, uFade: this.cf }, vertexShader: 'varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }', fragmentShader: GROUND + `varying vec3 vP; uniform float uH,uN,uFade; float dens(vec2 p){ vec2 w=vec2(uTime*.0011,uTime*.0004); float a=texture2D(uNoise,p*.0042+w).r,b=texture2D(uNoise,p*.013+w*2.3).g,c=texture2D(uNoise,p*.047+w*5.).b; return a*.7+b*.34+(c-.5)*.09; }
        void main(){ vec2 p=vP.xz+uSunDir.xz/max(uSunDir.y,.2)*0.; float d=dens(p)-(.70-uCloud*.12); float v=1.-visAt(clamp(p,vec2(0.),MAP)); d+=v*.018; float th=abs(uH-.32)*.17; float a=smoothstep(th,th+.10,d); if(a<.01) discard; float s=dens(p+uSunDir.xz*5.)-(.70-uCloud*.12); float lit=clamp(.62+uH*.45-(s-d)*4.2,0.,1.35); vec3 c=mix(uSkyCol*.30,uSunCol*.40+uSkyCol*.16,lit); vec2 e=smoothstep(vec2(-8.),vec2(14.),p)*smoothstep(MAP+8.,MAP-14.,p); float D=distance(vP,cameraPosition); a*=e.x*e.y*uFade*smoothstep(14.,46.,D)*(1.7/uN); gl_FragColor=vec4(haze(c,vP)*a,a); }` }); const q = new THREE.Mesh(g, m); q.position.set(MAP_W / 2, 13.2 + h * 2.6, MAP_H / 2); q.renderOrder = 80 + i; q.frustumCulled = false; this.group.add(q); this.mats.push(m); }
    const r = new RNG(5), N = settings.quality === 'low' ? 700 : 2600, sp = new Float32Array(N * 3); for (let i = 0; i < sp.length; i++) sp[i] = r.next(); const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.snowMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uC: { value: new THREE.Vector3() }, uB2: { value: 20 }, uA2: { value: 0 }, uPx: { value: 900 } }, vertexShader: 'uniform vec3 uC; uniform float uB2,uTime,uPx; varying float vA; void main(){ vec3 b=vec3(uB2,uB2*.7,uB2); vec3 p=position*b+vec3(uTime*.55+sin(uTime*.9+position.y*30.)*.25,-uTime*(.9+position.x*.6),uTime*.2+cos(uTime*.7+position.x*40.)*.25)*(uB2*.045); p=mod(p-uC,b)-b*.5+uC; vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(uB2*.0026*uPx/-mv.z,1.,7.); vec3 e=abs(p-uC)/b*2.; vA=1.-smoothstep(.7,1.,max(e.x,e.z)); }', fragmentShader: 'uniform float uA2; varying float vA; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.25,1.3,1.4),uA2*vA*smoothstep(.5,.1,r)); }' });
    this.snow = new THREE.Points(sg, this.snowMat); this.snow.frustumCulled = false; this.snow.renderOrder = 90; this.group.add(this.snow);
    const F = 26, B = 7, bg = new THREE.InstancedBufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .32, 0, 0, -.32, -1, 0, -.22, 0, 0, .32, 1, 0, -.22, 0, 0, -.32], 3)); const o = new Float32Array(F * B * 4), k = new Float32Array(F * B * 4); let i = 0;
    for (let f = 0; f < F; f++) { let x = 0, z = 0; do { x = r.range(8, MAP_W - 8); z = r.range(8, MAP_H - 8); } while (w.shoreAt(x, z) < (f % 3 ? .2 : -1.5)); const y = Math.max(0, w.groundY(x, z)), R = r.range(1.2, 3), dir = r.chance(.5) ? 1 : -1, white = w.shoreAt(x, z) < 1 ? 1 : 0; for (let b = 0; b < B; b++, i++) { o.set([x, y + r.range(2.6, 3.8), z, R * r.range(.7, 1.3)], i * 4); k.set([r.next() * 6.283, dir * r.range(.25, .4), r.next(), white], i * 4); } }
    bg.setAttribute('aO', new THREE.InstancedBufferAttribute(o, 4)); bg.setAttribute('aK', new THREE.InstancedBufferAttribute(k, 4)); bg.instanceCount = F * B;
    this.birdMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: 'attribute vec4 aO,aK; uniform float uTime; varying float vW,vD; varying vec3 vP; void main(){ float a=aK.x+uTime*aK.y; float fl=sin(uTime*(7.+aK.z*3.)+aK.z*20.)*(.4+.6*smoothstep(-.2,.5,sin(uTime*.5+aK.z*9.))); vec3 q=position*.115; q.y+=abs(position.x)*(.10*fl+.02); float s=sign(aK.y),c=cos(a),n=sin(a); vec3 p=aO.xyz+vec3(c*aO.w,sin(uTime*.6+aK.z*8.)*.2,n*aO.w); vec2 f=vec2(-n,c)*s; vec3 r=vec3(f.y,0.,-f.x); p+=r*q.x+vec3(f.x,0.,f.y)*q.z+vec3(0.,q.y+q.x*.35*s*-1.,0.); vW=aK.w; vP=p; vD=distance(p,cameraPosition); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); if(vD>70.) gl_Position=vec4(2.,2.,2.,1.); }', fragmentShader: GROUND + 'varying float vW,vD; varying vec3 vP; void main(){ gl_FragColor=vec4(atmos(mix(vec3(.02,.017,.015),vec3(.62,.62,.60),vW),vP),1.); }' });
    this.birds = new THREE.Mesh(bg, this.birdMat); this.birds.frustumCulled = false; this.birds.renderOrder = 20; this.group.add(this.birds);
  }
  /** snowfall 0..1 at the focus point */
  update(cam: THREE.Vector3, focus: THREE.Vector3, dist: number, fall: number, h: number) {
    const f = THREE.MathUtils.smoothstep(cam.y, 58, 130); this.cf.value = f * .62; for (let i = 0; i < this.mats.length; i++) this.group.children[i].visible = f > .01;
    this.snow.visible = fall > .02 && dist < 80; if (this.snow.visible) { const u = this.snowMat.uniforms; (u.uC.value as THREE.Vector3).lerpVectors(focus, cam, .35); u.uB2.value = Math.max(9, dist * 1.25); u.uA2.value = fall * .85 * (1 - THREE.MathUtils.smoothstep(dist, 45, 80)); u.uPx.value = h; } this.birds.visible = dist < 75;
  }
  dispose() { this.group.traverse(o => (o as THREE.Mesh).geometry?.dispose()); this.mats.forEach(m => m.dispose()); this.snowMat.dispose(); this.birdMat.dispose(); }
}
/** Fixed natural emitters */
export function naturalEmitters(w: World, month: number, year: number, fires: THREE.Vector4[]): Emitter[] {
  const out: Emitter[] = [], P = (la: number, lo: number) => { const p = project(la, lo); let bx = p.x, bz = p.z, by = -1; for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) { const y = w.groundY(p.x + i * .15, p.z + j * .15); if (y > by) { by = y; bx = p.x + i * .15; bz = p.z + j * .15; } } return { x: bx, y: by, z: bz }; };
  for (const [la, lo, s] of [[46.2, -122.18, .95], [46.85, -121.76, .7], [41.41, -122.19, .75], [40.49, -121.5, .55], [45.37, -121.69, .5]] as const) out.push({ ...P(la, lo), kind: Emit.Steam, s });
  for (const [la, lo] of [[44.46, -110.83], [44.72, -110.7], [44.55, -110.4]] as const) { const p = project(la, lo); out.push({ x: p.x, y: w.groundY(p.x, p.z), z: p.z, kind: Emit.Steam, s: .55 }); }
  { const p = project(40.86, -119.1); for (let i = 0; i < 3; i++) out.push({ x: p.x - 1 + i * 2.6, y: w.groundY(p.x, p.z), z: p.z - 2.8 + i * 2.2, kind: Emit.Dust, s: month === 7 || month === 8 ? 1.05 : .7 }); }
  const on = month >= 6 && month <= 8 ? [.7, 1, .8][month - 6] : 0, r = new RNG(year * 31 + 7);
  for (let f = 0; f < fires.length; f++) { fires[f].set(0, 0, 0, 0); if (!on) continue; for (let t = 0; t < 400; t++) { const x = r.range(20, 175), z = r.range(20, 175); if (w.greenAt(x, z) < .5 || !w.clear(x, z) || w.towns.some(q => Math.hypot(q.x - x, q.z - z) < 7) || fires.some((q, i) => i < f && Math.hypot(q.x - x, q.y - z) < 30)) continue; fires[f].set(x, z, on, 1.7); const y = w.groundY(x, z); out.push({ x, y, z, kind: Emit.BigSmoke, s: 1.25 }); for (let a = 0; a < 5; a++) { const q = r.next() * 6.283, X = x + Math.cos(q) * 1.35, Z = z + Math.sin(q) * 1.35; out.push({ x: X, y: w.groundY(X, Z), z: Z, kind: Emit.Fire, s: r.range(.35, .6) }); } break; } }
  return out;
}
