import * as THREE from 'three';
import type { Vec2 } from '@/core/types';
import { GROUND, PULL, U, decal } from './ground';
import { resample, type Line, type World } from './world';

/** centre-line strips whose width is decided in the vertex shader, so they never alias away or get buried by terrain LOD */
function strip(lines: Line[], lift = .012, yOf?: (l: Line, i: number) => number) {
  let nv = 0, ni = 0; for (const l of lines) { const n = l.p.length / 2; nv += n * 2; ni += (n - 1) * 6; }
  const pos = new Float32Array(nv * 3), side = new Float32Array(nv * 4), info = new Float32Array(nv * 3), ix = new Uint32Array(ni); let v = 0, q = 0;
  for (const l of lines) {
    const n = l.p.length / 2; let s = 0; const total = (() => { let t = 0; for (let i = 1; i < n; i++) t += Math.hypot(l.p[i * 2] - l.p[i * 2 - 2], l.p[i * 2 + 1] - l.p[i * 2 - 1]); return t; })();
    for (let i = 0; i < n; i++) {
      const x = l.p[i * 2], z = l.p[i * 2 + 1], a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let dx = l.p[b * 2] - l.p[a * 2], dz = l.p[b * 2 + 1] - l.p[a * 2 + 1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      if (i) s += Math.hypot(x - l.p[i * 2 - 2], z - l.p[i * 2 - 1]); const y = (yOf ? yOf(l, i) : l.y![i]) + lift;
      for (const e of [-1, 1]) { pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; side[v * 4] = -dz; side[v * 4 + 1] = dx; side[v * 4 + 2] = e; side[v * 4 + 3] = l.w; info[v * 3] = s; info[v * 3 + 1] = l.k; info[v * 3 + 2] = Math.min(s, total - s); v++; }
      if (i) { const k = v - 4; ix[q++] = k; ix[q++] = k + 1; ix[q++] = k + 2; ix[q++] = k + 2; ix[q++] = k + 1; ix[q++] = k + 3; }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSide', new THREE.BufferAttribute(side, 4)); g.setAttribute('aInfo', new THREE.BufferAttribute(info, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
}
const VERT = (minPx: string, pull = '.10') => `attribute vec4 aSide; attribute vec3 aInfo; varying vec3 vP,vI; varying float vS,vW,vA,vD; ${PULL}
void main(){ vec4 mv=viewMatrix*vec4(position,1.); float d=length(mv.xyz), px=d*.00115, w=max(aSide.w,px*(${minPx})); vA=clamp(aSide.w/(px*(${minPx})),0.,1.); vW=w; vS=aSide.z; vI=aInfo; vD=d; vP=position+vec3(aSide.x,0.,aSide.y)*aSide.z*w*.5; gl_Position=projectionMatrix*pull(viewMatrix*vec4(vP,1.),${pull}); }`;
const VF = 'varying vec3 vP,vI; varying float vS,vW,vA,vD;';
export class Ribbons {
  group = new THREE.Group(); private geos: THREE.BufferGeometry[] = []; private mats: THREE.Material[] = [];
  private path: THREE.Mesh | null = null; private pathMat: THREE.ShaderMaterial; private pu = { uC: { value: new THREE.Color('#fff0c0') }, uReach: { value: 1e9 }, uGrow: { value: 1 } };
  constructor(private w: World) {
    const add = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => { const x = new THREE.Mesh(g, m); x.renderOrder = order; x.frustumCulled = false; x.matrixAutoUpdate = false; this.group.add(x); this.geos.push(g); this.mats.push(m); return x; };
    add(strip(w.states), decal({ vertex: VERT('1.1', '.2'), fragment: VF + `void main(){ float s=texture2D(uB,vP.xz/MAP).g; if(s<.02) discard; float a=step(.42,fract(vI.x*1.4))*mix(.16,.42,smoothstep(40.,140.,vD))*(1.-vS*vS*.6); gl_FragColor=vec4(atmos(vec3(.86,.80,.62)*.62,vP),a); }` }), 1);
    add(strip(w.rivers, .004), decal({
      vertex: VERT('aInfo.y<=4.?2.1:aInfo.y<=6.?1.5:aInfo.y<=8.?1.0:.7', '.14'), fragment: VF + `void main(){ vec2 uv=vP.xz/MAP; vec4 B=texture2D(uB,uv); if(B.g<.03) discard; float e=abs(vS); float n=texture2D(uNoise,vP.xz*.55).r; float edge=1.-smoothstep(.70,1.,e+(n-.5)*.35);
        float fl=vI.x*1.3-uTime*.42; float r1=texture2D(uNoise,vec2(fl*.19,vS*vW*.9+vI.x*.05)).g, r2=texture2D(uNoise,vec2(fl*.41+.3,vS*vW*2.1)).b; vec3 c=mix(vec3(.055,.17,.165),vec3(.022,.082,.105),smoothstep(.95,.1,e)); c*=.75+.6*r1; float rif=smoothstep(.70,.95,r2*.7+r1*.4)*(1.-smoothstep(10.,60.,vD)); c=mix(c,vec3(.70,.77,.75),rif*.7);
        c=mix(c,vec3(.72,.78,.84),uSeason.x*smoothstep(.0,.5,B.r-snowLine(vP.xz))*(.55+.4*smoothstep(.4,.6,n))*.9);
        vec3 V=normalize(cameraPosition-vP); vec3 N=normalize(vec3((r1-.5)*.7,1.,(r2-.5)*.7)); vec4 A=texture2D(uA,uv); float sun=sunAt(vP,A); vec3 o=litGround(c*2.2,vP); o+=uSunCol*sun*pow(max(dot(N,normalize(V+uSunDir)),0.),70.)*.55; o+=skyCol(reflect(-V,N))*pow(1.-max(dot(V,N),0.),4.)*.35;
        gl_FragColor=vec4(atmos(o,vP),edge*mix(.35,1.,vA)*.96); }`,
    }), 2);
    add(strip([w.trail]), decal({ vertex: VERT('2.0', '.2'), fragment: VF + `void main(){ if(texture2D(uB,vP.xz/MAP).g<-.02) discard; float n=texture2D(uNoise,vP.xz*1.3).r; float far=smoothstep(24.,60.,vD); float rut=smoothstep(.16,.32,abs(vS))*(1.-smoothstep(.62,.9,abs(vS)+(n-.5)*.5)); float dash=smoothstep(.30,.36,abs(fract(vI.x*mix(.9,.42,far))-.5)*-1.+.80); float a=mix(rut*.85*(.6+.6*n)+.18*(1.-vS*vS),(1.-smoothstep(.7,1.,abs(vS))),far)*dash; vec3 c=mix(vec3(.125,.072,.038),vec3(.20,.045,.020),far); gl_FragColor=vec4(atmos(litGround(c,vP)*1.2,vP),a*.92); }` }), 3);
    add(strip(w.roads), decal({
      vertex: VERT('aInfo.y<.5?1.9:1.0', '.16'), fragment: VF + `void main(){ vec2 uv=vP.xz/MAP; vec4 B=texture2D(uB,uv); if(B.g<-.25) discard; float e=abs(vS); vec4 n=texture2D(uNoise,vP.xz*1.7), m=texture2D(uNoise,vP.xz*.35); float near=1.-smoothstep(10.,34.,vD), hw=1.-step(.5,vI.y);
        float crumble=e+(n.b-.55)*.45*near; float a=1.-smoothstep(.80,.98,crumble); vec3 c=vec3(.105,.098,.092)*(.75+.6*n.r); float crack=smoothstep(.93,.985,texture2D(uNoise,vP.xz*2.9).b); c=mix(c,vec3(.03),crack*.8*near); c=mix(c,vec3(.24,.19,.13)*(.8+.5*n.a),smoothstep(.54,.68,m.g)*.65);
        float worn=smoothstep(.30,.62,m.r+n.a*.25); float dash=step(.45,fract(vI.x*2.6))*(1.-smoothstep(.055,.10,e)); c=mix(c,vec3(.62,.44,.10),dash*near*worn*.9); float el=(1.-smoothstep(.03,.06,abs(e-.76)))*hw; c=mix(c,vec3(.55,.52,.45),el*near*worn*.55);
        float sn=snowAt(vP.xz,B.r,1.,n.r); c=mix(c,vec3(.62,.66,.72),sn*(.35+.5*smoothstep(.25,.6,e))); vec3 o=litGround(c,vP); o=mix(o,o*.55,smoothstep(50.,150.,vD)*.5);
        gl_FragColor=vec4(atmos(o,vP),a*mix(hw>.5?.80:.30,1.,near)*mix(.4,1.,vA)); }`,
    }), 4);
    this.pathMat = new THREE.ShaderMaterial({
      uniforms: { ...U, ...this.pu }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: VERT('7.', '1.6'), fragmentShader: GROUND + VF + `uniform vec3 uC; uniform float uReach,uGrow; void main(){ if(vI.x>uGrow) discard; float beyond=step(uReach,vI.x), e=abs(vS), k=max(vW*1.0,.22); float ch=fract((vI.x-e*vW*.45)/(k*3.4)-uTime*.55); float solid=smoothstep(.98,.80,e)*(.72+.42*smoothstep(.42,.50,ch)*smoothstep(1.,.92,ch)); float dash=smoothstep(.62,.56,abs(fract(vI.x/(k*2.2)-uTime*.25)-.5)*2.)*smoothstep(.72,.52,e); float edge=smoothstep(.62,.80,e)*(1.-beyond); vec3 c=mix(uC,uC*.18,edge*.8); c=mix(c,uC*1.25,smoothstep(.42,.5,ch)*smoothstep(1.,.92,ch)*(1.-edge)*(1.-beyond)); float a=mix(solid,dash*.75,beyond); a*=smoothstep(.0,.5,vI.x-.35); gl_FragColor=vec4(c,a*.95); }`,
    }); this.mats.push(this.pathMat);
  }
  /** movement preview: solid to `reach` (index into path), dashed beyond */
  setPath(p: Vec2[] | null, reach = 1e9, color = '#fff0c0') {
    if (this.path) { this.group.remove(this.path); this.path.geometry.dispose(); this.path = null; } if (!p || p.length < 2) return;
    let r = 0; for (let i = 1; i <= Math.min(reach, p.length - 1); i++) r += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); this.pu.uReach.value = reach >= p.length - 1 ? 1e9 : r; this.pu.uC.value.set(color).multiplyScalar(1.25);
    const pts = resample(this.soften(p), .3), n = pts.length / 2, ys = new Float32Array(n); for (let i = 0; i < n; i++) ys[i] = this.w.groundY(pts[i * 2], pts[i * 2 + 1]);
    for (let q = 0; q < 2; q++) { const c = ys.slice(); for (let i = 1; i < n - 1; i++) ys[i] = Math.max(c[i], (c[i - 1] + c[i + 1]) / 2); }
    this.path = new THREE.Mesh(strip([{ w: .3, k: 0, name: '', p: pts, y: ys }], .06), this.pathMat); this.path.renderOrder = 60; this.path.frustumCulled = false; this.group.add(this.path); this.pu.uGrow.value = 1e9;
  }
  private soften(p: Vec2[]) { const a = p.map(v => [v.x, v.z]); for (let k = 0; k < 3; k++) for (let i = 1; i < a.length - 1; i++) { a[i][0] = (a[i - 1][0] + a[i][0] * 2 + a[i + 1][0]) / 4; a[i][1] = (a[i - 1][1] + a[i][1] * 2 + a[i + 1][1]) / 4; } return a.flat(); }
  dispose() { this.setPath(null); this.geos.forEach(g => g.dispose()); this.mats.forEach(m => m.dispose()); }
}
