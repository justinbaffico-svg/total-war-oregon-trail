import * as THREE from 'three';
import { HM_H, HM_W, MAP_H, MAP_W } from '@/core/geo';
import { settings } from '@/core/settings';
import { GROUND, U } from './ground';
import type { Territory } from './territory';
import { CELL, type World } from './world';
const TX = 150, TZ = 120;
/** ring/marker painted straight onto the terrain: x, z, radius, strength */
export const PAINT = { uSel: { value: new THREE.Vector4(0, 0, 0, 0) }, uSelCol: { value: new THREE.Color('#fff0c0') }, uHov: { value: new THREE.Vector4(0, 0, 0, 0) }, uHovCol: { value: new THREE.Color('#fff0c0') }, uEnd: { value: new THREE.Vector4(0, 0, 0, 0) }, uEndCol: { value: new THREE.Color('#fff0c0') }, uFire: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) } };
/** Real elevation as tiled, LOD'd geometry; all shading is per-pixel from baked maps so LOD changes are invisible. */
export class TerrainMesh {
  group = new THREE.Group(); material: THREE.MeshStandardMaterial; private tiles: { m: THREE.Mesh; lod: THREE.BufferGeometry[]; c: THREE.Vector3; cur: number }[] = []; private colorTex: THREE.Texture;
  constructor(w: World, color: ImageBitmap, terr: Territory, aniso: number) {
    this.colorTex = new THREE.Texture(color); this.colorTex.colorSpace = THREE.SRGBColorSpace; this.colorTex.flipY = false; this.colorTex.anisotropy = settings.quality === 'low' ? 2 : Math.min(8, aniso); this.colorTex.generateMipmaps = true; this.colorTex.minFilter = THREE.LinearMipmapLinearFilter; this.colorTex.needsUpdate = true;
    this.material = new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0 }); this.hook(terr);
    const idx = [1, 2, 3].map(st => this.index(st));
    for (let tz = 0; tz < HM_H / TZ; tz++) for (let tx = 0; tx < HM_W / TX; tx++) {
      const nx = TX + 1, nz = TZ + 1, per = 2 * (nx + nz), pos = new Float32Array((nx * nz + per) * 3); let o = 0, lo = 1e9, hi = -1e9;
      const put = (i: number, j: number, drop: number) => { if (tx * TX + i <= 0 || tz * TZ + j <= 0 || tx * TX + i >= HM_W - 1 || tz * TZ + j >= HM_H - 1) drop = 0; const I = Math.min(HM_W - 1, tx * TX + i), J = Math.min(HM_H - 1, tz * TZ + j), y = w.y[J * HM_W + I]; pos[o++] = (I + .5) * CELL; pos[o++] = y - drop; pos[o++] = (J + .5) * CELL; lo = Math.min(lo, y); hi = Math.max(hi, y); };
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) put(i, j, 0);
      for (let i = 0; i < nx; i++) put(i, 0, .8); for (let i = 0; i < nx; i++) put(i, nz - 1, .8); for (let j = 0; j < nz; j++) put(0, j, .8); for (let j = 0; j < nz; j++) put(nx - 1, j, .8);
      const attr = new THREE.BufferAttribute(pos, 3), c = new THREE.Vector3((tx + .5) * TX * CELL, (lo + hi) / 2, (tz + .5) * TZ * CELL), sph = new THREE.Sphere(c, Math.hypot(TX * CELL / 2, TZ * CELL / 2, (hi - lo) / 2 + .8));
      const lod = idx.map(ix => { const g = new THREE.BufferGeometry(); g.setAttribute('position', attr); g.setIndex(ix); g.boundingSphere = sph; return g; });
      const m = new THREE.Mesh(lod[1], this.material); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = 0; this.group.add(m); this.tiles.push({ m, lod, c, cur: 1 });
    }
  }
  private index(st: number) {
    const nx = TX + 1, a: number[] = [], V = (i: number, j: number) => j * nx + i;
    for (let j = 0; j < TZ; j += st) for (let i = 0; i < TX; i += st) { const p = V(i, j), q = V(i + st, j), r = V(i, j + st), s = V(i + st, j + st); a.push(p, r, q, q, r, s); }
    const b = nx * (TZ + 1), S = [(i: number) => [V(i, 0), b + i], (i: number) => [V(i, TZ), b + nx + i], (j: number) => [V(0, j), b + 2 * nx + j], (j: number) => [V(TX, j), b + 2 * nx + TZ + 1 + j]];
    S.forEach((f, e) => { const n = e < 2 ? TX : TZ; for (let i = 0; i < n; i += st) { const [t0, b0] = f(i), [t1, b1] = f(i + st); if (e === 0 || e === 3) a.push(t0, t1, b0, t1, b1, b0); else a.push(t0, b0, t1, t1, b0, b1); } });
    return new THREE.BufferAttribute(new Uint16Array(a), 1);
  }
  update(cam: THREE.Vector3) {
    const k = { low: .55, medium: .8, high: 1.15, ultra: 1.6 }[settings.quality];
    for (const t of this.tiles) { const d = Math.max(0, cam.distanceTo(t.c) - 19), l = d < 34 * k ? 0 : d < 150 * k ? 1 : 2; if (l !== t.cur) { t.cur = l; t.m.geometry = t.lod[l]; } }
  }
  private hook(terr: Territory) {
    const cheap = settings.quality === 'low';
    this.material.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, terr.u, PAINT, { uColor: { value: this.colorTex } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTW=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${cheap ? '#define CHEAP' : ''}\n${GROUND}\n${FRAG}`)
        .replace('#include <map_fragment>', 'surface(diffuseColor.rgb);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
        .replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize((viewMatrix*vec4(gN,0.)).xyz); vec3 nonPerturbedNormal=normal;').replace('#include <normal_fragment_maps>', '')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gEmit;')
        .replace('#include <lights_fragment_begin>', 'float twSun=gSun;\n' + THREE.ShaderChunk.lights_fragment_begin.replace(/RE_Direct\(/g, 'directLight.color*=twSun; RE_Direct('))
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=gA.z; reflectedLight.directDiffuse*=mix(1.,gA.z,.35); reflectedLight.indirectSpecular*=gA.z;')
        .replace('#include <opaque_fragment>', 'outgoingLight+=gSpec;\n#include <opaque_fragment>')
        .replace('#include <fog_fragment>', 'gl_FragColor.rgb=atmos(gl_FragColor.rgb,vTW); gl_FragColor.rgb=overlay(gl_FragColor.rgb);');
    };
    this.material.customProgramCacheKey = () => 'twTerrain' + cheap;
  }
  dispose() { for (const t of this.tiles) t.lod.forEach(g => g.dispose()); this.material.dispose(); this.colorTex.dispose(); }
}

const FRAG = /* glsl */`
varying vec3 vTW; uniform sampler2D uColor,uTerr,uTerrOld,uRegion,uSelTex; uniform vec4 uRip,uSel,uHov,uEnd,uFire[4]; uniform vec3 uSelCol,uHovCol,uEndCol,uSelTint; uniform float uSelOn,uReachOn;
vec3 gN,gEmit,gSpec; vec4 gA,gB; float gRough,gSun,gWater,gDist;
vec3 lum3(vec3 c){ return vec3(dot(c,vec3(.3,.58,.12))); }
vec2 detailN(vec2 p,float f){ vec2 e=vec2(.004,0.); float h=texture2D(uNoise,p*f).r; return vec2(texture2D(uNoise,p*f+e.xy).r-h,texture2D(uNoise,p*f+e.yx).r-h); }
vec3 terrPaint(sampler2D t,vec2 uv,vec3 col,vec2 p,float px,inout float glow,inout vec3 gc){
  vec4 T=texture2D(t,uv); float d=T.a*4.; vec3 c=T.rgb*T.rgb*(.4+.6*T.rgb); float on=smoothstep(.10,.30,max(T.r,max(T.g,T.b))); 
  float w=.58+px*4.8; float seam=1.-smoothstep(.05*w,.10*w,d);
  float band=smoothstep(.06*w,.10*w,d)*(1.-smoothstep(.34*w,.42*w,d)), thin=smoothstep(.52*w,.56*w,d)*(1.-smoothstep(.62*w,.68*w,d));
  float st=.5+.5*sin((p.x+p.y*.8)*26.); st=mix(st,.62,smoothstep(.02,.06,px)); /* satin stitch, only up close */
  float grad=exp(-d*.85);
  col=mix(col,col*(.38+c*1.7)+c*.06,on*(.34*grad+.20+.16*smoothstep(.08,.26,px)));
  col=mix(col,c*(.50+.75*st),on*band*.95); col=mix(col,vec3(.80,.72,.52),on*(1.-smoothstep(.030*w,.060*w,abs(d-.22*w)))*smoothstep(.45,.75,gA.x*gA.x+gA.y*gA.y<.99?sqrt(max(0.,1.-gA.x*gA.x-gA.y*gA.y)):0.)*smoothstep(.35,.62,.5+.5*sin((p.x-p.y*.7)*(9.-5.*smoothstep(.03,.12,px))))*.75); col=mix(col,c*1.15,on*thin*.65);
  col=mix(col,vec3(.018,.012,.010),seam*.72*on); glow+=on*(band*.28+grad*.05); gc=c; return col; }
void surface(inout vec3 outc){
  vec3 wp=vTW; vec2 p=wp.xz,uv=p/MAP; gDist=length(wp-cameraPosition); float close=1.-smoothstep(14.,70.,gDist), vclose=1.-smoothstep(6.,30.,gDist);
  gA=texture2D(uA,uv); gB=texture2D(uB,uv); gEmit=vec3(0.); gSpec=vec3(0.);
  vec4 n0=texture2D(uNoise,p*.031), n1=texture2D(uNoise,p*.17+.3), n2=texture2D(uNoise,p*.83);
  vec3 N=bakedN(gA); vec3 raw=texture2D(uColor,uv).rgb; vec3 col=raw;
  float sh=gB.y+(n1.r-.5)*.10+(n2.g-.5)*.05*close; gWater=1.-smoothstep(-.02,.03,sh); float km=gB.x;
  /* ── land ── */
  float lum=dot(col,vec3(.33)); float green=smoothstep(.98,1.35,col.g/max(col.r,.004)); float red=smoothstep(1.9,3.2,col.r/max(col.b,.01))*smoothstep(1.25,1.7,col.r/max(col.g,.01));
  col=pow(col,vec3(1.18))*1.02; col=mix(lum3(col),col,1.12); 
  float salt=smoothstep(.55,.85,lum)*(1.-smoothstep(1.7,2.3,km)); col=mix(col,vec3(.60,.565,.50),salt*.55);
  col*=.80+.42*mix(texture2D(uNoise,p*.0137+.2).r,n0.r,.55); float farK=1.-smoothstep(70.,210.,gDist); col*=mix(1.,.62+.76*n1.g,.06+.32*farK+.27*close); col*=mix(1.,.70+.62*n2.r,.75*close); 
  #ifndef CHEAP
  if(close>.01){ vec4 n3=texture2D(uNoise,p*3.7), n4=texture2D(uNoise,p*1.61+.5); float tuft=smoothstep(.52,.80,n3.b*.6+n4.r*.5); col*=mix(1.,.62+.76*n3.a,close*.7); col=mix(col,col*mix(vec3(.50,.56,.40),vec3(.62,.80,.42),green),tuft*close*.62*(1.-salt)); float peb=smoothstep(.80,.90,n3.a*.55+n4.a*.55); col=mix(col,vec3(.36,.32,.28)*(.7+.6*n3.r),peb*vclose*.6); }
  #endif
  float up=N.y, steep=smoothstep(.16,.46,1.-up+(n1.b-.5)*.16);
  float strata=.5+.5*sin(wp.y*(21.+6.*n0.r)+n1.r*5.); vec3 rock=mix(vec3(.235,.205,.180),vec3(.36,.155,.085),clamp(red*1.3+smoothstep(144.,158.,p.y)*smoothstep(110.,140.,p.x)*(1.-smoothstep(172.,186.,p.x))*.7,0.,1.)); rock*=.66+.5*strata*(.4+.6*close)+.45*(n1.b-.4);
  col=mix(col,rock,steep*(.62-.30*green)); col=mix(col,vec3(.27,.255,.245)*(.7+.7*n1.r),smoothstep(3.05,3.5,km+n1.g*.3)*.6);
  float moist=clamp(green*.6+smoothstep(.62,.30,lum)*.5+.25*smoothstep(150.,30.,p.y),0.,1.)*(1.-salt)*(1.-steep*.7);
  vec3 g0=lum3(col);
  col=mix(col,mix(g0,col,.8)*vec3(.72,1.22,.50)+vec3(.0,.012,.0),uSeason.y*moist*.62);
  col=mix(col,col*vec3(1.10,1.0,.76),uSeason.z*(1.-green)*.36); 
  col=mix(col,mix(g0,col,.7)*vec3(1.42,.98,.46),uSeason.w*moist*(.30+.45*smoothstep(.42,.62,n1.r)));
  col=mix(col,mix(g0,col,.55)*vec3(1.02,.95,.88),uSeason.x*.7);
  vec2 bn=vec2(texture2D(uNoise,p*.0093).r,texture2D(uNoise,p*.0471+.37).g); float sn=snowAt(p,km,up,mix(bn.x*.55+bn.y*.45,n1.g*.6+bn.y*.4,.3+.4*close)); vec3 snowC=mix(vec3(.74,.80,.90),vec3(.90,.92,.95),n1.r);
  col=mix(col,snowC,sn*mix(.94,.66,gB.z*(1.-close)));
  /* sand and wet edge */
  col=mix(col,vec3(.50,.42,.29)*(.8+.4*n2.a),(1.-smoothstep(.06,.30,sh))*(1.-sn)*.75); col*=mix(.55,1.,smoothstep(.0,.10,sh));
  vec2 dn=(detailN(p,.21)*1.6+detailN(p.yx,.93)*1.3*close)*(1.-sn*.65);
  #ifndef CHEAP
  if(close>.01){ vec2 e=vec2(.004,0.),q=p*(.55+.0*steep); float h=texture2D(uNoise,q).b; dn+=vec2(texture2D(uNoise,q+e.xy).b-h,texture2D(uNoise,q+e.yx).b-h)*close*(.55+3.*steep)*(1.-sn*.5); dn+=detailN(p,3.3)*vclose*1.1*(1.-sn*.8); }
  #endif 
  N=normalize(vec3(N.x-dn.x*(4.2+3.*steep),N.y,N.z-dn.y*(4.2+3.*steep)));
  gRough=mix(.96,.62,sn);
  if(sn>.02){ vec4 q=texture2D(uNoise,p*5.1); float tw=pow(max(0.,sin(q.a*60.+dot(cameraPosition.xz-p,vec2(1.7,1.1)))),24.)*step(.60,q.a); gSpec+=uSunCol*sn*tw*(1.-smoothstep(12.,60.,gDist))*.16; }
  /* wildfire glow and burn scar */
  for(int i=0;i<4;i++){ if(uFire[i].z<=0.) continue; vec2 e=p-uFire[i].xy; float r=length(e)+(n1.r-.5)*2.2, R=uFire[i].w; float burn=1.-smoothstep(R*.6,R,r); col=mix(col,vec3(.03,.026,.024),burn*.88); float rim=smoothstep(R*.55,R*.92,r)*(1.-smoothstep(R*.95,R*1.12,r)); float fl=texture2D(uNoise,p*.7+vec2(uTime*.07,-uTime*.05)).b; gEmit+=vec3(3.6,.85,.10)*uFire[i].z*(rim*smoothstep(.35,.85,fl)*2.2+exp(-max(r-R,0.)*1.1)*.10*(.7+.3*sin(uTime*7.+float(i)*2.))); }
  /* ── territory ── */
  float px=gDist*.0011, glow=0.; vec3 gc=vec3(0.); vec2 land=vec2(0.); 
  if(gWater<.99){ vec3 a=terrPaint(uTerr,uv,col,p,px,glow,gc); if(uRip.z>=0.){ float g2=0.; vec3 c2; vec3 b=terrPaint(uTerrOld,uv,col,p,px,g2,c2); float r=length(p-uRip.xy)+(n1.r-.5)*1.6; float in_=1.-smoothstep(uRip.z-.4,uRip.z,r); a=mix(b,a,in_); float front=exp(-abs(r-uRip.z)*1.5)*(1.-smoothstep(12.,32.,uRip.z)); gEmit+=gc*front*1.6; glow=mix(g2,glow,in_); } 
    float rd=texture2D(uRegion,uv).r*4.; a=mix(a,a*.60,(1.-smoothstep(.03,.05+px*1.6,rd))*.5); col=a; gEmit+=gc*glow*(.12+uNightL*.25); }
  /* ── water ── */
  if(gWater>.001){
    bool sea=wp.y<.05; float t=uTime; float dep=sea?smoothstep(0.,.46,-km)*.75+.25*smoothstep(0.,2.6,-sh):smoothstep(.05,1.5,-sh)*.62;
    vec3 wc=mix(vec3(.026,.150,.175),vec3(.005,.040,.095),dep); wc=mix(vec3(.075,.255,.225),wc,smoothstep(0.,.5,-sh)); wc*=.86+.3*n0.g;
    vec2 gs=(p-vec2(130.8,116.8))/vec2(6.5,10.); float gsl=1.-smoothstep(.75,1.1,length(gs)); if(!sea&&gsl>0.){ float ns=smoothstep(-.12,.10,gs.y+gs.x*.55+(n1.r-.5)*.25); wc=mix(wc,mix(vec3(.38,.155,.165),vec3(.10,.235,.185),ns)*(.8+.4*n1.g),gsl*.85); }
    float fr=1.-smoothstep(30.,150.,gDist); vec2 w1=detailN(p+vec2(t*.05,t*.03),.33)*1.5+detailN(p*1.1-vec2(t*.04,-t*.05),.97)*1.2*fr; 
    #ifndef CHEAP
    w1+=detailN(p+vec2(-t*.03,t*.05),3.1)*.55*vclose;
    #endif
    w1*=1.-.85*smoothstep(70.,190.,gDist); vec3 Nw=normalize(vec3(-w1.x*2.6,1.,-w1.y*2.6)); 
    float swell=sin(dot(p,vec2(1.,-.15))*1.5+n0.r*9.-t*.55)*.5+.5; if(sea) wc*=.92+.14*swell*(1.-smoothstep(60.,190.,gDist));
    float fb=-sh; float ph=fb*8.5-t*.8+n1.r*7.; float foam=(1.-smoothstep(.0,.055,fb))*.9+smoothstep(.72,1.,sin(ph))*(1.-smoothstep(.10,.75,fb))*smoothstep(.40,.62,n2.r+.12)*.75; if(!sea) foam*=.32;
    wc=mix(wc,vec3(.80,.84,.82),clamp(foam,0.,1.)*.85);
    float ice=(!sea)?smoothstep(.55,1.,uSeason.x)*smoothstep(-.1,.3,km-snowLine(p))*smoothstep(.25,.5,n1.r+.25):0.; wc=mix(wc,vec3(.62,.72,.80)*(.8+.3*n1.b),ice*.85);
    vec3 V=normalize(cameraPosition-wp),R=reflect(-V,Nw); float F=.02+.98*pow(1.-max(dot(V,Nw),0.),5.); R.y=abs(R.y); vec3 refl=mix(uSkyCol*.5,skyCol(R),.4)*F*.7; 
    vec3 hv=normalize(V+uSunDir); float sp=pow(max(dot(Nw,hv),0.),mix(90.,340.,fr)); float gl=pow(max(dot(normalize(vec3(Nw.x*1.8,1.,Nw.z*1.8)),hv),0.),60.)*step(.80,texture2D(uNoise,p*2.3+vec2(t*.05,t*.02)).a+n2.b*.2)*fr;
    gSun=hillShade(gA)*cloudShade(wp); gSpec=mix(gSpec,refl+uSunCol*gSun*(sp*1.1+gl*.8),gWater); gEmit*=1.-gWater;
    col=mix(col,wc,gWater); N=normalize(mix(N,Nw,gWater)); gRough=mix(gRough,.62,gWater); gA.z=mix(gA.z,1.,gWater);
  } else gSun=sunAt(wp,gA);
  /* ── selected region, movement range, rings ── */
  if(uSelOn>.5){ float d=(texture2D(uSelTex,uv).r-.5)*8.; float e=smoothstep(.0,.07+px,d)*(1.-smoothstep(.16+px*2.,.26+px*3.,d)); col=mix(col,vec3(1.,.90,.62),e*.55*(1.-gWater)); gEmit+=uSelTint*(e*(.42+.14*sin(uTime*2.4))+smoothstep(0.,.3,d)*.012)*(1.-gWater*.8); }
  gN=N; outc=col;
}
float ring(vec2 p,vec4 s,float dash,float sp){ vec2 d=p-s.xy; float r=length(d),R=s.z; if(r>R*1.6) return 0.; float w=max(.045,gDist*.0016); float a=1.-smoothstep(w*.6,w*1.3,abs(r-R)); float ang=atan(d.y,d.x)/6.28318+uTime*sp; a*=mix(1.,smoothstep(.18,.26,abs(fract(ang*dash)-.5)),step(.5,dash)); a+=.45*(1.-smoothstep(w*.4,w*.9,abs(r-R*1.16))); return a*s.w+.16*s.w*smoothstep(R*.35,R,r)*step(r,R); }
/* after haze so gameplay marks stay legible */
vec3 overlay(vec3 c){ vec2 p=vTW.xz;
  if(uReachOn>.5){ float r=texture2D(uFow,p/MAP).g+(texture2D(uNoise,p*.13).r-.5)*.10; float in_=smoothstep(.44,.52,r), w=.03+gDist*.0006, e=smoothstep(.5-w*2.4,.5,r)*(1.-smoothstep(.5,.5+w*2.4,r)); float dash=.65+.35*sin((p.x-p.y)*5.-uTime*2.5); c=mix(c*mix(.70,1.,in_),c*1.10+vec3(.050,.040,.018),in_*.75); c=mix(c,vec3(1.5,1.22,.70),e*dash*.9*(1.-gWater*.7)); }
  c+=uSelCol*ring(p,uSel,10.,.035)*1.2; c+=uHovCol*ring(p,uHov,0.,0.)*.6; c+=uEndCol*ring(p,uEnd,8.,-.06)*1.3; return c; }
`;

/** The physical model: cut-away strata sides, walnut museum frame, table, and the sky it all sits under. */
export function buildTable(w: World) {
  const g = new THREE.Group(), pts: [number, number][] = []; const A = CELL / 2, X = MAP_W - A, Z = MAP_H - A;
  for (let x = A; x < X; x += CELL) pts.push([x, Z]); for (let z = Z; z > A; z -= CELL) pts.push([X, z]); for (let x = X; x > A; x -= CELL) pts.push([x, A]); for (let z = A; z < Z; z += CELL) pts.push([A, z]); pts.push([A, Z]);
  const pos: number[] = [], top: number[] = [], ix: number[] = []; let s = 0; for (const [i, [x, z]] of pts.entries()) { const y = w.groundY(x, z), wet = w.shoreAt(x, z) < 0 ? 1 : 0; pos.push(x, y, z, x, -3.2, z); top.push(y, wet, s, y, wet, s); if (i) { const k = i * 2; ix.push(k - 2, k - 1, k, k, k - 1, k + 1); s += CELL; } }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('aT', new THREE.Float32BufferAttribute(top, 3)); sg.setIndex(ix);
  const side = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, vertexShader: 'attribute vec3 aT; varying vec3 vP,vT; void main(){ vP=position; vT=aT; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: GROUND + `varying vec3 vP,vT; void main(){ float d=vT.x-vP.y; vec2 q=vec2(vT.z,vP.y); float n=texture2D(uNoise,q*vec2(.02,.11)).r, m=texture2D(uNoise,q*vec2(.09,.4)).g; float b=vP.y*2.1+n*2.6; float k=fract(b); vec3 a=mix(vec3(.30,.17,.09),vec3(.42,.29,.17),step(.5,k)); a=mix(a,vec3(.20,.12,.08),step(.82,k)); a*=.7+.6*m; a=mix(vec3(.10,.065,.035),a,smoothstep(.05,.22,d)); vec3 wc=mix(vec3(.05,.24,.25),vec3(.010,.045,.085),smoothstep(0.,2.6,d))+.05*pow(m,3.); a=mix(a,wc,vT.y); gl_FragColor=vec4(haze(a*(uSkyCol*.32+uSunCol*.10),vP),1.); }` });
  const sm = new THREE.Mesh(sg, side); sm.frustumCulled = false; g.add(sm);
  const mkWood = (side: THREE.Side) => new THREE.ShaderMaterial({ side, uniforms: U, vertexShader: 'varying vec3 vP,vN; varying vec2 vG; attribute vec2 aG; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; vN=normal; vG=aG; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }', fragmentShader: GROUND + `varying vec3 vP,vN; varying vec2 vG; void main(){ vec2 q=vG; float r=texture2D(uNoise,q*vec2(.012,.16)).r, f=texture2D(uNoise,q*vec2(.05,1.1)).a, k=texture2D(uNoise,q*vec2(.004,.045)).g; float rings=.5+.5*sin((q.y*1.7+r*9.+k*6.)*2.2); vec3 a=mix(vec3(.085,.040,.020),vec3(.23,.115,.052),rings*.65+r*.35); a*=.72+.5*f; vec3 n=normalize(vN); float l=max(dot(n,uSunDir),0.); vec3 V=normalize(cameraPosition-vP); float sp=pow(max(dot(n,normalize(V+uSunDir)),0.),42.)*.35*(.4+f); vec3 c=a*(uSunCol*l*.3183+uSkyCol*.36)+uSunCol*sp*.10; vec2 o=max(max(-vP.xz,vP.xz-MAP),0.); float sh=vP.y<-3.?.35+.65*smoothstep(4.,30.,length(o)):1.; gl_FragColor=vec4(haze(c*sh,vP),1.); }` });
  /* mitred frame with a routed bevel */
  const prof: [number, number][] = [[.0, -3.4], [.0, .55], [.5, .95], [1.1, .95], [1.35, .70], [1.75, .70], [2.0, 1.05], [5.4, 1.05], [6.1, .5], [6.3, -3.4]], fp: number[] = [], fn: number[] = [], fg: number[] = [];
  const cs = (o: number): [number, number][] => [[-o, -o], [MAP_W + o, -o], [MAP_W + o, MAP_H + o], [-o, MAP_H + o]];
  for (let e = 0; e < 4; e++) for (let i = 0; i < prof.length - 1; i++) { const [o0, y0] = prof[i], [o1, y1] = prof[i + 1], a = cs(o0), b = cs(o1), f = (e + 1) % 4, P = [[a[e], y0], [a[f], y0], [b[f], y1], [b[e], y1]] as [[number, number], number][]; const out = [[0, -1], [1, 0], [0, 1], [-1, 0]][e], L = Math.hypot(o1 - o0, y1 - y0), ny = (o1 - o0) / L, no = -(y1 - y0) / L; for (const v of [0, 1, 2, 0, 2, 3]) { const [[x, z], y] = P[v]; fp.push(x, y, z); fn.push(out[0] * -no * -1, ny, out[1] * -no * -1); const along = e % 2 ? z : x; fg.push(along + e * 311, (v < 2 && v !== 2 ? o0 : o1) + y); } }
  const fgeo = new THREE.BufferGeometry(); fgeo.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fgeo.setAttribute('normal', new THREE.Float32BufferAttribute(fn, 3)); fgeo.setAttribute('aG', new THREE.Float32BufferAttribute(fg, 2));
  const fm = new THREE.Mesh(fgeo, mkWood(THREE.DoubleSide)); fm.frustumCulled = false; g.add(fm);
  const tg = new THREE.PlaneGeometry(1600, 1600); tg.rotateX(-Math.PI / 2); tg.translate(MAP_W / 2, -3.4, MAP_H / 2); { const p = tg.getAttribute('position'), a = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { a[i * 2] = p.getX(i) * .35; a[i * 2 + 1] = p.getZ(i) * .28; } tg.setAttribute('aG', new THREE.BufferAttribute(a, 2)); } const tm = new THREE.Mesh(tg, mkWood(THREE.FrontSide)); g.add(tm);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position=p.xyww; }', fragmentShader: GROUND + 'varying vec3 vD; void main(){ vec3 d=normalize(vD); vec3 c=mix(skyCol(d),uSkyCol*.42,smoothstep(.0,.55,d.y)); c+=uHazeSun*pow(max(dot(d,uSunDir),0.),220.)*3.; gl_FragColor=vec4(c,1.); }' })); sky.frustumCulled = false; sky.renderOrder = 5; g.add(sky);
  g.traverse(o => { o.matrixAutoUpdate = false; }); return { group: g, dispose() { g.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); } };
}
