import * as THREE from 'three';
import type { BattleField } from '@/core/types';
import type { Terrain } from './terrain';
import type { SharedU } from './util';

/** All ground-hugging UI (selection, orders, ghosts, ranges, zones). Vertices sample the height texture, so nothing ever clips or floats. */
const CAP = { disc: 5200, ribbon: 72, sector: 40, zone: 2 };
class Layer {
  mesh: THREE.Mesh; g: THREE.InstancedBufferGeometry; a: Float32Array[]; n = 0;
  constructor(cap: number, base: THREE.BufferGeometry, k: number, vs: string, fs: string, u: Record<string, { value: unknown }>, order: number, private names = ['a0', 'a1', 'a2', 'a3'].slice(0, k)) {
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', base.attributes.position); g.setIndex(base.index); this.a = names.map(n => { const f = new Float32Array(cap * 4); g.setAttribute(n, new THREE.InstancedBufferAttribute(f, 4).setUsage(THREE.DynamicDrawUsage)); return f; }); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u, vertexShader: vs, fragmentShader: fs })); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  flush() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) for (const n of this.names) { const b = this.g.attributes[n] as THREE.InstancedBufferAttribute; b.clearUpdateRanges(); b.addUpdateRange(0, this.n * 4); b.needsUpdate = true; } }
}
const grid = (nx: number, ny: number) => { const p: number[] = [], id: number[] = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { p.push(i / nx, j / ny, 0); if (i < nx && j < ny) { const k = j * (nx + 1) + i; id.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(id); return g; };

export class GroundUI {
  group = new THREE.Group(); private disc: Layer; private rib: Layer; private sec: Layer; private zone: Layer; private c = new THREE.Color();
  constructor(F: BattleField, T: Terrain, sh: SharedU) {
    const S = F.size.toFixed(1), N = (F.grid - 1).toFixed(1), M = F.grid - 1, u = { uH: { value: T.heightTex }, uTime: sh.uTime, uNoise: sh.uNoise };
    const H = /* glsl */`uniform highp sampler2D uH; uniform float uTime; float hAt(vec2 p){ vec2 g=clamp(p/${S}+.5,0.,1.)*${N}; ivec2 i=ivec2(floor(g)); vec2 f=g-vec2(i); ivec2 m=ivec2(${M}); float a=texelFetch(uH,min(i,m),0).r,b=texelFetch(uH,min(i+ivec2(1,0),m),0).r,c=texelFetch(uH,min(i+ivec2(0,1),m),0).r,d=texelFetch(uH,min(i+ivec2(1,1),m),0).r; return max(mix(mix(a,b,f.x),mix(c,d,f.x),f.y),${(F.waterY ?? -999).toFixed(2)}); }`;
    /* disc: a0 = x,z,size,rot  a1 = rgb,alpha  a2.x = style (0 ring, 1 ghost slot, 2 target, 3 hero, 4 facing chevron), a2.y = y override or -999 */
    this.disc = new Layer(CAP.disc, grid(1, 1), 3, `${H} attribute vec4 a0,a1,a2; varying vec2 vU; varying vec4 vC; varying float vS; void main(){ vec2 q=position.xy-.5; float c=cos(a0.w),s=sin(a0.w); vec2 w=a0.xy+vec2(c*q.x+s*q.y,-s*q.x+c*q.y)*a0.z; float y=max(hAt(w),a2.y); vU=q*2.; vC=a1; vS=a2.x; gl_Position=projectionMatrix*viewMatrix*vec4(w.x,y+.05,w.y,1.); }`,
      /* glsl */`uniform float uTime; varying vec2 vU; varying vec4 vC; varying float vS; void main(){ float r=length(vU),k=0.; float aa=fwidth(r)*1.2;
        if(vS<.5) k=smoothstep(.98+aa,.94,r)*smoothstep(.66-aa,.78,r)+.26*smoothstep(1.,.2,r);
        else if(vS<1.5) k=smoothstep(.9,.8,r)*.42+smoothstep(.98,.9,r)*smoothstep(.62,.74,r)*.8;
        else if(vS<2.5){ float a=atan(vU.y,vU.x)+uTime*1.4; k=smoothstep(.99,.94,r)*smoothstep(.76,.82,r)*step(.32,fract(a*.6366))+.2*smoothstep(1.,.3,r); }
        else if(vS<3.5){ float a=atan(vU.y,vU.x)-uTime*.8; k=smoothstep(.99,.95,r)*smoothstep(.84,.88,r)+smoothstep(.76,.73,r)*smoothstep(.62,.66,r)*step(.5,fract(a*1.9099))*.8+.16*smoothstep(1.,.1,r); }
        else { vec2 p=vU; float d=p.y+abs(p.x)*.95; k=smoothstep(.62,.55,d)*smoothstep(.1,.17,d)*step(abs(p.x),.72); }
        k*=vC.a; if(k<.01) discard; gl_FragColor=vec4(vC.rgb*k,k*.55); }`, u, 6);
    /* ribbon: a0 = ax,az,bx,bz  a1 = rgb,alpha  a2 = width, bend, style(0 move,1 attack,2 preview line), len */
    this.rib = new Layer(CAP.ribbon, grid(40, 1), 3, `${H} attribute vec4 a0,a1,a2; varying vec2 vU; varying vec4 vC; varying vec4 vK; void main(){ float t=position.x; vec2 A=a0.xy,B=a0.zw,d=B-A; float L=max(length(d),.01); vec2 n=vec2(-d.y,d.x)/L; vec2 c=(A+B)*.5+n*a2.y*L; vec2 p=mix(mix(A,c,t),mix(c,B,t),t); vec2 tg=normalize(mix(c-A,B-c,t)); vec2 sd=vec2(-tg.y,tg.x); p+=sd*(position.y-.5)*a2.x; vU=vec2(t,position.y*2.-1.); vC=a1; vK=vec4(a2.x,L,a2.z,0.); gl_Position=projectionMatrix*viewMatrix*vec4(p.x,hAt(p)+.12,p.y,1.); }`,
      /* glsl */`uniform float uTime; varying vec2 vU; varying vec4 vC; varying vec4 vK; void main(){ float L=vK.y,w=vK.x; float s=vU.x*L; float left=L-s; float hd=w*1.15; float x=abs(vU.y); float k=0.;
        if(vK.z<1.5){ float body=step(hd,left)*smoothstep(.46,.4,x); float head=step(left,hd)*smoothstep(left/hd+.03,left/hd-.03,x); float ch=fract((s-uTime*(vK.z>.5?9.:5.))/(w*1.6)-x*.42); k=max(body*(.34+.66*smoothstep(.5,.62,ch)*smoothstep(1.,.9,ch)),head); float ed=body*smoothstep(.3,.4,x)*.8; k=max(k,ed); k*=smoothstep(0.,min(8.,L*.35),s); }
        else if(vK.z<2.5) k=smoothstep(1.,.6,x)*(.55+.45*step(.5,fract(s*.5-uTime))); else { float e=min(min(s,L-s),(1.-x)*w*.5); k=.2+.75*smoothstep(.55,.35,e); }
        k*=vC.a; if(k<.01) discard; gl_FragColor=vec4(vC.rgb*k,k*.6); }`, u, 7);
    /* sector: a0 = x,z,r,facing  a1 = rgb,alpha  a2 = halfAngle, style(0 range,1 capture,2 aoe preview), progress, inner */
    this.sec = new Layer(CAP.sector, grid(72, 6), 3, `${H} attribute vec4 a0,a1,a2; varying vec2 vU; varying vec4 vC; varying vec4 vK; varying vec2 vP; void main(){ float a=a0.w+(position.x*2.-1.)*a2.x; float r=mix(a2.w,1.,position.y)*a0.z; vec2 p=a0.xy+vec2(sin(a),cos(a))*r; vU=vec2(position.x,mix(a2.w,1.,position.y)); vC=a1; vK=vec4(a2.xyz,a0.z); vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p.x,hAt(p)+.14,p.y,1.); }`,
      /* glsl */`uniform float uTime; varying vec2 vU; varying vec4 vC; varying vec4 vK; varying vec2 vP; void main(){ float r=vU.y,R=vK.w,k=0.; vec3 c=vC.rgb; float e=1.6/R;
        if(vK.y<.5){ float edge=smoothstep(1.-e,1.-e*.6,r)*smoothstep(0.,.12,min(vU.x,1.-vU.x)); float sd=smoothstep(.006,.0,min(vU.x,1.-vU.x))*.4*smoothstep(.35,.95,r); float dash=step(.4,fract(vU.x*vK.x*R*.12)); k=edge*(.55+.45*dash)+sd+.09*smoothstep(.6,1.,r)*smoothstep(0.,.12,min(vU.x,1.-vU.x)); }
        else if(vK.y<1.5){ float on=step(vU.x,vK.z); float band=smoothstep(1.-.09,1.-.075,r)*smoothstep(1.,.985,r); float inn=smoothstep(.84,.85,r)*smoothstep(.87,.86,r); float pl=.75+.25*sin(uTime*3.); k=band*mix(.3,1.,on)*pl+inn*.5+.05*(1.-r)+.1*on*smoothstep(.2,.9,r)*step(r,.9); c=mix(vec3(.95,.9,.78),c,max(on,.15)); }
        else { k=smoothstep(1.-e*1.4,1.-e,r)+.13*step(.5,fract((vP.x+vP.y)*.25+uTime*.5)); }
        k*=vC.a; if(k<.008) discard; gl_FragColor=vec4(c*k,k*.45); }`, u, 5);
    /* zone: a0 = rect  a1 = rgb,alpha */
    this.zone = new Layer(CAP.zone, grid(72, 36), 2, `${H} attribute vec4 a0,a1; varying vec2 vU; varying vec4 vC; varying vec2 vS; varying vec2 vP; void main(){ vec2 p=mix(a0.xy,a0.zw,position.xy); vU=position.xy; vS=a0.zw-a0.xy; vC=a1; vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p.x,hAt(p)+.1,p.y,1.); }`,
      /* glsl */`uniform float uTime; varying vec2 vU; varying vec4 vC; varying vec2 vS; varying vec2 vP; void main(){ vec2 e=min(vU,1.-vU)*vS; float d=min(e.x,e.y); float per=e.x<e.y?vP.y:vP.x; float b=smoothstep(1.3,.9,d)*(.55+.45*step(.42,fract(per*.16-uTime*.35))); float gl=exp(-d*.22)*.32; float ht=smoothstep(.46,.5,abs(fract((vP.x+vP.y)*.09)-.5))*.045; float k=(b+gl+ht)*vC.a; if(k<.008) discard; gl_FragColor=vec4(vC.rgb*k,k*.4); }`, u, 4);
    for (const l of [this.zone, this.sec, this.disc, this.rib]) this.group.add(l.mesh);
  }
  begin() { this.disc.n = this.rib.n = this.sec.n = this.zone.n = 0; }
  addDisc(x: number, z: number, size: number, c: THREE.Color, a: number, style = 0, rot = 0, y = -999) { const L = this.disc; if (L.n >= CAP.disc) return; const i = L.n++ * 4, [p, q, r] = L.a; p[i] = x; p[i + 1] = z; p[i + 2] = size; p[i + 3] = rot; q[i] = c.r; q[i + 1] = c.g; q[i + 2] = c.b; q[i + 3] = a; r[i] = style; r[i + 1] = y; }
  addRibbon(ax: number, az: number, bx: number, bz: number, w: number, c: THREE.Color, a: number, style: number, bend = 0) { const L = this.rib; if (L.n >= CAP.ribbon) return; const i = L.n++ * 4, [p, q, r] = L.a; p[i] = ax; p[i + 1] = az; p[i + 2] = bx; p[i + 3] = bz; q[i] = c.r; q[i + 1] = c.g; q[i + 2] = c.b; q[i + 3] = a; r[i] = w; r[i + 1] = bend; r[i + 2] = style; r[i + 3] = 0; }
  addSector(x: number, z: number, R: number, facing: number, half: number, c: THREE.Color, a: number, style: number, progress = 0, inner = 0) { const L = this.sec; if (L.n >= CAP.sector) return; const i = L.n++ * 4, [p, q, r] = L.a; p[i] = x; p[i + 1] = z; p[i + 2] = R; p[i + 3] = facing; q[i] = c.r; q[i + 1] = c.g; q[i + 2] = c.b; q[i + 3] = a; r[i] = half; r[i + 1] = style; r[i + 2] = progress; r[i + 3] = inner; }
  addZone(x0: number, z0: number, x1: number, z1: number, c: THREE.Color, a: number) { const L = this.zone; if (L.n >= CAP.zone) return; const i = L.n++ * 4, [p, q] = L.a; p[i] = x0; p[i + 1] = z0; p[i + 2] = x1; p[i + 3] = z1; q[i] = c.r; q[i + 1] = c.g; q[i + 2] = c.b; q[i + 3] = a; }
  end() { this.disc.flush(); this.rib.flush(); this.sec.flush(); this.zone.flush(); }
  dispose() { for (const l of [this.zone, this.sec, this.disc, this.rib]) { l.g.dispose(); (l.mesh.material as THREE.Material).dispose(); } }
}
