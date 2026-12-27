import * as THREE from 'three';
import { HM_H, HM_W, MAP_H, MAP_W } from '@/core/geo';
import { makeNoise } from '@/core/math';
import type { World } from './world';

/** Shared uniforms + GLSL: every material on the map lights, hazes, snows and fogs itself the same way. */
export const U = {
  uA: { value: null as THREE.Texture | null }, uB: { value: null as THREE.Texture | null }, uNoise: { value: null as THREE.Texture | null }, uFow: { value: null as THREE.Texture | null },
  uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(-.8, .5, .2).normalize() }, uSunTan: { value: .5 }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uSkyCol: { value: new THREE.Color(1, 1, 1) }, uGndCol: { value: new THREE.Color(1, 1, 1) },
  uSeason: { value: new THREE.Vector4(0, 1, 0, 0) } /* winter spring summer autumn */, uSnowL: { value: new THREE.Vector2(3, 1) }, uCloud: { value: .5 }, uHaze: { value: new THREE.Vector4(.004, 1, 0, 0) }, uHazeCol: { value: new THREE.Color(.8, .75, .7) }, uHazeSun: { value: new THREE.Color(1.2, .9, .6) }, uNightL: { value: 0 }, uFowOn: { value: 1 },
};
export const DIM = `const vec2 MAP=vec2(${MAP_W.toFixed(1)},${MAP_H.toFixed(1)});`;
export const GROUND = /* glsl */`
uniform sampler2D uA,uB,uNoise,uFow; uniform float uTime,uSunTan,uCloud,uNightL,uFowOn; uniform vec3 uSunDir,uSunCol,uSkyCol,uGndCol,uHazeCol,uHazeSun; uniform vec4 uSeason,uHaze; uniform vec2 uSnowL;
${DIM}
float cloudAt(vec2 p){ vec2 w=vec2(uTime*.0011,uTime*.0004); float a=texture2D(uNoise,p*.0042+w).r, b=texture2D(uNoise,p*.013+w*2.3).g; return smoothstep(.68-uCloud*.12,.84-uCloud*.12,a*.7+b*.34); }
float cloudShade(vec3 p){ return 1.-.5*cloudAt(p.xz+uSunDir.xz/max(uSunDir.y,.2)*(15.-p.y)); }
float hillShade(vec4 A){ return smoothstep(-.05,.07,uSunTan-A.w); }
float sunAt(vec3 p,vec4 A){ return hillShade(A)*cloudShade(p); }
float snowLine(vec2 p){ return uSnowL.x+uSnowL.y*p.y/MAP.y+.75*(1.-smoothstep(8.,62.,p.x)); }
float snowAt(vec2 p,float km,float up,float n){ return smoothstep(-.10,.16,km-snowLine(p)+(n-.5)*.7)*smoothstep(.35,.72,up+n*.12); }
float visAt(vec2 p){ vec2 q=p+(texture2D(uNoise,p*.021+uTime*.0006).rg-.5)*5.; float v=smoothstep(.22,.78,texture2D(uFow,q/MAP).r); return mix(1.,v,uFowOn); }
vec3 fogOfWar(vec3 c,vec2 p){ float v=visAt(p); if(v>.995) return c; float l=dot(c,vec3(.3,.55,.15)); vec3 d=mix(vec3(l),c,.38)*vec3(.56,.60,.70);
  float m=texture2D(uNoise,p*.011+vec2(uTime*.0021,uTime*.0007)).r*.65+texture2D(uNoise,p*.031-vec2(uTime*.0032,0.)).g*.35; d=mix(d,uHazeCol*.55,smoothstep(.42,.78,m)*.42+.06); return mix(d,c,v); }
vec3 skyCol(vec3 d){ float s=pow(max(dot(d,uSunDir),0.),5.); return mix(uHazeCol,uHazeSun,s); }
vec3 haze(vec3 c,vec3 p){ vec3 d=p-cameraPosition; float L=length(d); float f=1.-exp(-pow(L*uHaze.x,1.7)); f*=mix(1.,exp(-max(p.y,0.)*.10),.6); return mix(c,skyCol(d/L),clamp(f*uHaze.y,0.,1.)); }
vec3 atmos(vec3 c,vec3 p){ return haze(fogOfWar(c,p.xz),p); }
vec3 bakedN(vec4 A){ return vec3(A.x,sqrt(max(.02,1.-dot(A.xy,A.xy))),A.y); }
/* cheap lighting for decals and sprites */
vec3 litGround(vec3 alb,vec3 p){ vec4 A=texture2D(uA,p.xz/MAP); vec3 n=bakedN(A); return alb*(uSunCol*max(dot(n,uSunDir),0.)*sunAt(p,A)*.3183+mix(uGndCol,uSkyCol,n.y*.5+.5)*.3183*A.z); }
`;

/** Hook terrain shadows, clouds, snow caps, fog of war and haze into any lit material. */
export function patchLit(m: THREE.Material, o: { snow?: boolean; vis?: boolean; key?: string } = {}) {
  const snow = o.snow !== false, prev = m.onBeforeCompile; const vis = o.vis !== false;
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r); Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 twp=vec4(transformed,1.);\n#ifdef USE_BATCHING\n twp=batchingMatrix*twp;\n#endif\n#ifdef USE_INSTANCING\n twp=instanceMatrix*twp;\n#endif\n vTW=(modelMatrix*twp).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GROUND}\nvarying vec3 vTW;`)
      .replace('#include <lights_fragment_begin>', `vec4 twA=texture2D(uA,vTW.xz/MAP); float twSun=sunAt(vTW,twA); ${snow ? 'vec3 twN=normalize((vec4(normal,0.)*viewMatrix).xyz); float twSn=snowAt(vTW.xz,texture2D(uB,vTW.xz/MAP).r+.02,twN.y,texture2D(uNoise,vTW.xz*.0093).r*.55+texture2D(uNoise,vTW.xz*.0471+.37).g*.45); vec3 twW=vec3(.80,.85,.93); material.diffuseColor=mix(material.diffuseColor,twW,twSn*.9);\n#ifdef STANDARD\nmaterial.diffuseContribution=mix(material.diffuseContribution,twW,twSn*.9);\n#endif\n' : ''}
        ${THREE.ShaderChunk.lights_fragment_begin.replace(/RE_Direct\(/g, 'directLight.color*=twSun; RE_Direct(')}`)
      .replace('#include <fog_fragment>', `gl_FragColor.rgb=${vis ? 'atmos' : 'haze'}(gl_FragColor.rgb,vTW);`);
  };
  const k = m.customProgramCacheKey; m.customProgramCacheKey = () => (k ? k.call(m) : '') + `tw${+snow}${+vis}${o.key ?? ''}`;
  return m;
}
/** ShaderMaterial for things painted onto the ground: blended, but drawn in the opaque queue so models stand on top. */
export function decal(o: { vertex: string; fragment: string; uniforms?: Record<string, THREE.IUniform>; additive?: boolean }) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, ...o.uniforms }, vertexShader: o.vertex, fragmentShader: GROUND + o.fragment, transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: o.additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthWrite: false, side: THREE.DoubleSide });
}
/** Slide a view-space position toward the eye: identical on screen, but wins against the terrain it lies on. */
export const PULL = 'vec4 pull(vec4 mv,float a){ float l=length(mv.xyz); mv.xyz*=max(.3,1.-(a+l*.011)/l); return mv; }';

/* ───────── GPU bakes ───────── */
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
export function pass(r: THREE.WebGLRenderer, frag: string, uniforms: Record<string, THREE.IUniform>, target: THREE.WebGLRenderTarget) {
  const m = new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: frag, depthTest: false, depthWrite: false, blending: THREE.NoBlending }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s = new THREE.Scene(); q.frustumCulled = false; s.add(q);
  const old = r.getRenderTarget(), ac = r.autoClear, sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.autoClear = false; r.setRenderTarget(target); r.render(s, cam); r.setRenderTarget(old); r.autoClear = ac; r.shadowMap.autoUpdate = sh; m.dispose(); q.geometry.dispose();
}
export const rt = (w: number, h: number, type: THREE.TextureDataType, o: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(w, h, { type, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o });

/** tileable RGBA noise: fbm, other fbm, billow, grain */
let noise: THREE.DataTexture | null = null;
export function noiseTexture() {
  if (noise) return noise; const S = 512, d = new Uint8Array(S * S * 4);
  const per = (seed: number, f0: number, oct: number, billow = false) => {
    const acc = new Float32Array(S * S); let amp = .5, tot = 0, f = f0; const { n2 } = makeNoise(seed); void n2;
    for (let o = 0; o < oct && f <= S; o++, f *= 2, amp *= .52) {
      const g = new Float32Array(f * f); let q = seed * 7919 + o * 104729 | 0; for (let i = 0; i < g.length; i++) { q = Math.imul(q ^ (q >>> 15), 2246822519) + 0x9e3779b9 | 0; const z = Math.imul(q ^ (q >>> 13), 3266489917); g[i] = ((z ^ (z >>> 16)) >>> 0) / 4294967296; }
      const st = f / S, xi = new Int32Array(S), xf = new Float32Array(S); for (let i = 0; i < S; i++) { const u = i * st; xi[i] = u | 0; const t = u - xi[i]; xf[i] = t * t * t * (t * (t * 6 - 15) + 10); }
      for (let j = 0; j < S; j++) { const a = xi[j] * f, b = ((xi[j] + 1) % f) * f, v = xf[j]; for (let i = 0; i < S; i++) { const c = xi[i], e = (c + 1) % f, u = xf[i]; let n = (g[a + c] * (1 - u) + g[a + e] * u) * (1 - v) + (g[b + c] * (1 - u) + g[b + e] * u) * v; if (billow) n = 1 - Math.abs(n * 2 - 1); acc[j * S + i] += n * amp; } } tot += amp;
    }
    let lo = 1e9, hi = -1e9; for (const v of acc) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < acc.length; i++) acc[i] = (acc[i] - lo) / (hi - lo); return acc;
  };
  const a = per(11, 4, 7), b = per(23, 4, 7), c = per(37, 6, 6, true), e = per(51, 64, 3); for (let i = 0; i < S * S; i++) { d[i * 4] = a[i] * 255; d[i * 4 + 1] = b[i] * 255; d[i * 4 + 2] = c[i] * 255; d[i * 4 + 3] = e[i] * 255; }
  noise = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); noise.wrapS = noise.wrapT = THREE.RepeatWrapping; noise.minFilter = THREE.LinearMipmapLinearFilter; noise.magFilter = THREE.LinearFilter; noise.generateMipmaps = true; noise.anisotropy = 4; noise.needsUpdate = true; return noise;
}
/** normal.xz, ambient occlusion, horizon tangent toward the sun (A) and elevation km, shore, green, height (B) */
export function bakeGround(r: THREE.WebGLRenderer, w: World, sunAz: THREE.Vector2) {
  const n = HM_W * HM_H, d = new Float32Array(n * 4); for (let i = 0; i < n; i++) { d[i * 4] = w.elev[i] / 1000; d[i * 4 + 1] = w.shore[i]; d[i * 4 + 2] = w.green[i] / 255; d[i * 4 + 3] = w.y[i]; }
  const src = new THREE.DataTexture(d, HM_W, HM_H, THREE.RGBAFormat, THREE.FloatType); src.minFilter = src.magFilter = THREE.NearestFilter; src.needsUpdate = true;
  const A = rt(HM_W, HM_H, THREE.HalfFloatType), B = rt(HM_W, HM_H, THREE.HalfFloatType), head = `precision highp float; uniform sampler2D s; uniform vec2 az; varying vec2 vUv; const vec2 SZ=vec2(${HM_W}.,${HM_H}.); const float C=.2;
    float Y(vec2 p){ p=clamp(p,vec2(0.),SZ-1.001); ivec2 i=ivec2(p); vec2 f=p-vec2(i); return mix(mix(texelFetch(s,i,0).a,texelFetch(s,i+ivec2(1,0),0).a,f.x),mix(texelFetch(s,i+ivec2(0,1),0).a,texelFetch(s,i+ivec2(1,1),0).a,f.x),f.y); }`;
  pass(r, head + `void main(){ vec2 p=gl_FragCoord.xy-.5; float y=Y(p); vec2 g=vec2(Y(p+vec2(1,0))-Y(p-vec2(1,0)),Y(p+vec2(0,1))-Y(p-vec2(0,1)))/(2.*C); vec3 nn=normalize(vec3(-g.x,1.,-g.y));
    float occ=0.; for(int a=0;a<14;a++){ float t=(float(a)+.5)*.4488; vec2 dir=vec2(cos(t),sin(t)); float m=0.; float st=1.4; for(int k=0;k<7;k++){ m=max(m,(Y(p+dir*st)-y)/(st*C)); st*=1.55; } occ+=m/sqrt(1.+m*m); }
    float ao=pow(clamp(1.-occ/14.,0.,1.),1.25);
    float h=0.,st=1.6; for(int k=0;k<90;k++){ h=max(h,(Y(p+az*st)-y-.03)/(st*C)); st*=1.055; } gl_FragColor=vec4(nn.x,nn.z,ao,h); }`, { s: { value: src }, az: { value: sunAz } }, A);
  pass(r, head + 'void main(){ gl_FragColor=texelFetch(s,ivec2(gl_FragCoord.xy),0); }', { s: { value: src }, az: { value: sunAz } }, B);
  src.dispose(); U.uA.value = A.texture; U.uB.value = B.texture; U.uNoise.value = noiseTexture();
  return () => { A.dispose(); B.dispose(); };
}
