import * as THREE from 'three';
import type { BattleSetup, Biome } from '@/core/types';
import { clamp, lerp, smooth } from '@/core/math';
import { Effect, EffectAttribute, BlendFunction } from 'postprocessing';
import { col, noiseTexture, type SharedU } from './util';

export interface Env {
  sunDir: THREE.Vector3; sunCol: THREE.Color; sunI: number; zenith: THREE.Color; horizon: THREE.Color; glow: THREE.Color; ground: THREE.Color; hemiI: number;
  fog: number; fogH: number; fogCol: THREE.Color; clouds: number; cloudDark: number; cloudShadow: number; rays: number; night: number; wet: number; snow: number; wind: THREE.Vector2; bg: 'alpine' | 'forest' | 'hills' | 'mesa' | 'buttes' | 'flat' | 'coast';
  dust: THREE.Color; elev: number; hot: number;
}
type Key = [e: number, sun: string, sunI: number, zen: string, hor: string, glow: string, hemi: number];
/* sun elevation in degrees → palette */
const DAY: Key[] = [
  [-8, '#a9bdf5', 1.7, '#0b1430', '#2a3b62', '#3a4f7d', 1.55],
  [2, '#ff7a3c', 2.1, '#2a3c70', '#f0906a', '#ff8a4a', 1.05],
  [9, '#ffa05a', 3.7, '#39639c', '#f2bd8c', '#ffb163', 1.1],
  [20, '#ffc98c', 4.3, '#3d7ab8', '#dfd2bd', '#ffd9a0', 1.15],
  [40, '#ffe6bf', 4.5, '#3579bf', '#b5d2e2', '#ffeccb', 1.2],
  [65, '#fff0d8', 4.5, '#2f74bd', '#a9cde2', '#fff3de', 1.25],
];
const GROUND: Record<Biome, string> = { rainforest: '#4a5a34', forest: '#56603a', plains: '#7c7a44', desert: '#a5855a', redrock: '#a85f3c', alpine: '#6d7560', playa: '#cbbba0', coast: '#6c7a4c', sagebrush: '#8b8560', farmland: '#7c7a40' };
const DUST: Record<Biome, string> = { rainforest: '#6e5f49', forest: '#7b6a4e', plains: '#a89668', desert: '#c9a878', redrock: '#c98a62', alpine: '#94897a', playa: '#e3d6bd', coast: '#a29a78', sagebrush: '#b8a67e', farmland: '#a08860' };

export function makeEnv(s: BattleSetup): Env {
  const h = s.hour, t = (h - 5.6) / 14.6, winter = s.month === 11 || s.month <= 1;
  let el = Math.sin(clamp(t, -.12, 1.12) * Math.PI) * (winter ? 40 : 60); if (h < 5 || h > 20.8) el = -8;
  const night = smooth(1, -6, el);
  let i = 0; while (i < DAY.length - 2 && DAY[i + 1][0] < el) i++;
  const A = DAY[i], B = DAY[i + 1], k = clamp((el - A[0]) / (B[0] - A[0])), mix = (j: 1 | 3 | 4 | 5) => col(A[j]).lerp(col(B[j]), k);
  const sunCol = mix(1), zenith = mix(3), horizon = mix(4), glow = mix(5); let sunI = lerp(A[2], B[2], k), hemiI = lerp(A[6], B[6], k);
  if (h < 10 && el > 0 && el < 22) { horizon.lerp(col('#ffc0b4'), .35 * smooth(22, 4, el)); zenith.lerp(col('#5a78b8'), .2); }
  // Sun sweeps side to side and stays just ahead of the player's line, so formations read with a lit flank and a rim.
  const vis = night > .5 ? 38 : Math.max(el, 11), e = vis * Math.PI / 180, az = lerp(1.18, -1.18, clamp(t)) + (night > .5 ? 1.5 : 0);
  const sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(e), Math.sin(e), (.16 + .1 * Math.cos(az)) * Math.cos(e) * (s.playerSide === 1 ? -1 : 1)).normalize();
  const hi = clamp((s.elevation - 900) / 2200), ground = col(GROUND[s.biome]);
  const E: Env = {
    sunDir, sunCol, sunI, zenith, horizon, glow, ground, hemiI, fog: 1 / 3600, fogH: .010, fogCol: horizon.clone(), clouds: .42, cloudDark: 0, cloudShadow: .3, rays: el < 24 ? .75 : .3, night, wet: 0, snow: 0,
    wind: new THREE.Vector2(.8, .35), bg: 'hills', dust: col(DUST[s.biome]), elev: hi, hot: 0,
  };
  E.bg = ({ rainforest: 'forest', forest: 'forest', plains: 'hills', desert: 'mesa', redrock: 'buttes', alpine: 'alpine', playa: 'flat', coast: 'coast', sagebrush: 'mesa', farmland: 'hills' } as const)[s.biome];
  if (s.biome === 'rainforest') { E.fog *= 1.7; E.clouds = .62; } if (s.biome === 'desert' || s.biome === 'redrock' || s.biome === 'playa') { E.clouds = .28; E.hot = 1; E.fog *= .85; } if (s.biome === 'alpine') { E.fog *= .75; E.zenith.multiplyScalar(.88); }
  if (s.biome === 'alpine' && (winter || s.month === 10 || s.month === 2)) E.snow = .75; else if (s.biome === 'alpine') E.snow = .12; else if (winter && s.elevation > 1300) E.snow = .55;
  const grey = (c: THREE.Color, t2: number, g: string) => c.lerp(col(g), t2), n = 1 - night * .8;
  switch (s.weather) {
    case 'rain': E.sunI *= .6; grey(E.sunCol, .45, '#cfd8e6'); grey(E.zenith, .82 * n, '#4b5866'); grey(E.horizon, .7 * n, '#a3aeb4'); grey(E.glow, .4, '#d7d3c4'); E.hemiI *= 1.4; E.fog *= 2.6; E.clouds = .8; E.cloudDark = .55; E.cloudShadow = .22; E.wet = 1; E.wind.set(2.2, .8); E.rays = .5; break;
    case 'snow': E.sunI *= .78; grey(E.sunCol, .3, '#fff2e2'); grey(E.zenith, .7 * n, '#8fa3b8'); grey(E.horizon, .75 * n, '#dfe6ec'); E.hemiI *= .92; E.fog *= 2.5; E.clouds = .7; E.cloudDark = .15; E.snow = 1; E.cloudShadow = .15; E.wind.set(1.4, .6); break;
    case 'dust': E.sunI *= .72; grey(E.sunCol, .45, '#ffb468'); grey(E.zenith, .72 * n, '#a3825a'); grey(E.horizon, .8 * n, '#dcb27c'); grey(E.glow, .5, '#ffcf8a'); E.fog *= 5.2; E.fogH = .012; E.clouds = .2; E.wind.set(5, 1.6); E.rays = 1; break;
    case 'fog': E.sunI *= .75; grey(E.zenith, .6 * n, '#93a5b0'); grey(E.horizon, .7 * n, '#ccd3d2'); E.fog *= 5; E.fogH = .034; E.clouds = .7; E.rays = 1.15; E.wind.set(.4, .2); break;
    case 'smoke': E.sunI *= .95; E.hemiI *= 1.35; grey(E.sunCol, .5, '#ffa060'); grey(E.zenith, .8 * n, '#77604f'); grey(E.horizon, .8 * n, '#d29a68'); grey(E.glow, .7, '#ff8f4c'); E.fog *= 4.4; E.clouds = .75; E.cloudDark = .3; E.rays = 1; E.hot = 0; break;
  }
  E.fogCol = E.horizon.clone().lerp(E.zenith, .22); if (E.snow > .4) E.ground.lerp(col('#dfe8f2'), .75 * E.snow);
  return E;
}

const SKY_GLSL = /* glsl */`
uniform vec3 uZen, uHor, uGlow, uSunC, uGround; uniform vec3 uSunD; uniform float uClouds, uDark, uNight, uT; uniform vec2 uWindS; uniform sampler2D uN;
float hash1(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
vec3 skyBase(vec3 d){
  float h=max(d.y,0.); vec3 c=mix(uHor,uZen,1.-exp(-h*4.2)); float s=max(dot(d,uSunD),0.);
  float low=1.-smoothstep(.0,.5,uSunD.y);
  c=mix(c,uGlow*1.25,pow(s,5.)*(.28+.42*low)*exp(-h*2.2));
  c+=uGlow*(pow(s,40.)*.35+pow(s,220.)*.9)*(1.-uNight*.7);
  return c;
}
`;
const CLOUD_GLSL = /* glsl */`
float cl(vec2 p, float cov, float y){ vec4 a=texture2D(uN,p*.00011+vec2(y*.00002,-y*.000015)); vec4 b=texture2D(uN,p*.00052+vec2(y*.00042,y*.00031)); vec4 e=texture2D(uN,p*.0017+vec2(-y*.0013,y*.0011)); float n=a.r*.64+b.r*.24+e.r*.12; return clamp((n-mix(.72,.26,cov))*4.2,0.,1.); }
vec4 clouds(vec3 d, vec3 sky){
  if(d.y<.018) return vec4(0.);
  float dens=0.; vec3 acc=vec3(0.); float T=1.; float cov=uClouds;
  float base=900., top=1500.;
  float jit=.5;
  for(int i=0;i<STEPS;i++){
    float f=(float(i)+jit)/float(STEPS); float y=mix(base,top,f); vec2 p=d.xz/(d.y+.03)*y;
    float prof=f*f*.85; // flat bases, billowing tops
    float n=cl(p,cov,y)-prof; if(n<=0.) continue;
    float a=clamp(n*4.5,0.,1.)*(6.5/float(STEPS)); a=min(a,.96);
    float l=cl(p+uSunD.xz*(380.+f*160.),cov,y+260.)-prof*.6; float lit=exp(-max(l,0.)*2.2)*(.35+.75*f);
    float s=max(dot(d,uSunD),0.);
    vec3 dark=mix(mix(uZen,uHor,.55)*.72,vec3(.16,.18,.21),uDark); vec3 c=dark+uSunC*(lit*(.78-.52*uDark))+uGlow*pow(s,8.)*lit*.55*(1.-uDark*.6);
    acc+=T*a*c; T*=1.-a; if(T<.04) break;
  }
  float fade=smoothstep(.018,.16,d.y); return vec4(acc*fade,(1.-T)*fade);
}`;

/** Clouds are ray-marched once into a cube map at high quality; the dome shader adds the live sun, stars and slow drift. */
export class Sky {
  mesh: THREE.Mesh; mat: THREE.ShaderMaterial; private rt: THREE.WebGLCubeRenderTarget;
  constructor(env: Env, renderer: THREE.WebGLRenderer, steps: number, size: number) {
    const U = () => ({ uZen: { value: env.zenith }, uHor: { value: env.horizon }, uGlow: { value: env.glow }, uSunC: { value: env.sunCol.clone().multiplyScalar(Math.min(1.5, .35 + env.sunI * .27)) }, uGround: { value: env.fogCol }, uSunD: { value: env.sunDir }, uClouds: { value: env.clouds }, uDark: { value: env.cloudDark }, uNight: { value: env.night }, uT: { value: 0 }, uWindS: { value: env.wind }, uN: { value: noiseTexture() } });
    this.rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const bake = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, defines: { STEPS: steps }, uniforms: U(), vertexShader: 'varying vec3 vD; void main(){ vD=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: SKY_GLSL + CLOUD_GLSL + 'varying vec3 vD; void main(){ vec3 d=normalize(vD); vec4 k=clouds(d,vec3(0.)); gl_FragColor=k; }', blending: THREE.NoBlending })), sc = new THREE.Scene(), cc = new THREE.CubeCamera(.1, 50, this.rt); sc.add(bake); const ar = renderer.autoClear; renderer.autoClear = true; cc.update(renderer, sc); renderer.autoClear = ar; bake.geometry.dispose(); (bake.material as THREE.Material).dispose();
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, uniforms: { ...U(), uCube: { value: this.rt.texture } },
      vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
      fragmentShader: SKY_GLSL + /* glsl */`uniform samplerCube uCube; varying vec3 vD;
      void main(){ vec3 d=normalize(vD); vec3 c=skyBase(d); float s=dot(d,uSunD); vec3 q=d; if(d.y>.01){ q=vec3(d.xz/(d.y+.03)+uWindS*uT*.00045,1.).xzy; q=normalize(q); } vec4 k=textureCube(uCube,vec3(-q.x,q.yz));
        float disc=smoothstep(.99962,.99985,s); c+=uSunC*disc*mix(9.,2.2,uNight)*(1.-uDark*.8);
        if(uNight>.2){ vec3 q2=floor(d*260.); float st=step(.9972,hash1(q2))*hash1(q2+7.); c+=vec3(.8,.9,1.)*st*uNight*1.4*smoothstep(.02,.3,d.y); }
        c=c*(1.-k.a)+k.rgb; c=mix(uGround,c,smoothstep(-.02,.045,d.y)); gl_FragColor=vec4(c,1.); }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10; this.mesh.name = 'sky';
  }
  update(t: number) { this.mat.uniforms.uT.value = t; }
  dispose() { this.rt.dispose(); this.mesh.geometry.dispose(); this.mat.dispose(); }
}

/** Screen-space aerial perspective, sun in-scatter, drifting cloud shadows, light shafts, hero desaturation. Runs inside the shared post pass in linear HDR. */
export class AtmosphereEffect extends Effect {
  private vp = new THREE.Matrix4(); private v = new THREE.Vector3();
  constructor(private cam: THREE.PerspectiveCamera, private env: Env, samples: number, groundY: number) {
    super('Atmosphere', /* glsl */`
    uniform mat4 uInv; uniform vec3 uCam, uFogC, uGlowC, uSunDr, uSunCl, uTint; uniform vec4 uF; uniform vec2 uSunUv; uniform float uRay, uCs, uTm, uFlash, uGray; uniform vec2 uWd; uniform sampler2D uNs;
    float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
    void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor){
      vec3 c=inputColor.rgb; vec4 p=uInv*vec4(uv*2.-1.,depth*2.-1.,1.); vec3 w=p.xyz/p.w; vec3 rd=w-uCam; float d=length(rd); rd/=max(d,1e-4);
      float s=max(dot(rd,uSunDr),0.);
      if(depth<.999999){
        float cs=texture2D(uNs,(w.xz-uSunDr.xz/max(uSunDr.y,.2)*w.y)*.0011+uWd*uTm*.0022).r; c*=1.-uCs*smoothstep(.44,.66,cs)*exp(-d*.0009);
        float dy=rd.y*d; float k=uF.y; float dens=uF.x*exp(-k*max(uCam.y-uF.z,-20.)); float x=k*dy; float od=dens*d*(abs(x)>.001?(1.-exp(-x))/x:1.);
        od=clamp(od,0.,6.); float f=1.-exp(-od); f*=smoothstep(4.,60.,d);
        vec3 fc=mix(uFogC,uGlowC,pow(s,6.)*.62+pow(s,2.)*.14); c=mix(c,fc,f*uF.w);
      }
      #if RAYS > 0
      if(uRay>.001){
        vec2 dl=(uSunUv-uv)/float(RAYS); vec2 q=uv+dl*ign(gl_FragCoord.xy); float a=0.,wt=1.,ws=0.;
        for(int i=0;i<RAYS;i++){ if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) a+=wt*step(.999995,readDepth(q)); else a+=wt*.35; ws+=wt; wt*=.955; q+=dl; }
        a/=ws; c+=uGlowC*a*uRay*(pow(s,5.)*.3+pow(s,24.)*.24);
      }
      #endif
      c*=uTint; c+=uFlash; float l=dot(c,vec3(.25,.6,.15)); c=mix(c,vec3(l)*vec3(1.02,.98,.95),uGray);
      outputColor=vec4(max(c,0.),inputColor.a);
    }`, {
      blendFunction: BlendFunction.NORMAL, attributes: EffectAttribute.DEPTH, defines: new Map([['RAYS', String(samples)]]),
      uniforms: new Map<string, THREE.Uniform>([['uInv', new THREE.Uniform(new THREE.Matrix4())], ['uCam', new THREE.Uniform(new THREE.Vector3())], ['uFogC', new THREE.Uniform(env.fogCol)], ['uGlowC', new THREE.Uniform(env.glow.clone().multiplyScalar(1.15 - env.night * .6))], ['uSunDr', new THREE.Uniform(env.sunDir)], ['uSunCl', new THREE.Uniform(env.sunCol)],
        ['uF', new THREE.Uniform(new THREE.Vector4(env.fog, env.fogH, groundY, .97))], ['uSunUv', new THREE.Uniform(new THREE.Vector2())], ['uRay', new THREE.Uniform(0)], ['uCs', new THREE.Uniform(env.cloudShadow)], ['uTm', new THREE.Uniform(0)], ['uWd', new THREE.Uniform(env.wind)], ['uNs', new THREE.Uniform(noiseTexture())], ['uFlash', new THREE.Uniform(0)], ['uGray', new THREE.Uniform(0)], ['uTint', new THREE.Uniform(new THREE.Color(1, 1, 1))]]),
    });
  }
  set gray(v: number) { this.uniforms.get('uGray')!.value = v; }
  set flash(v: number) { this.uniforms.get('uFlash')!.value = v; }
  sync(t: number) {
    const c = this.cam, u = this.uniforms; c.updateMatrixWorld();
    this.vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).invert(); u.get('uInv')!.value.copy(this.vp); (u.get('uCam')!.value as THREE.Vector3).setFromMatrixPosition(c.matrixWorld); u.get('uTm')!.value = t;
    const v = this.v.copy(this.env.sunDir).multiplyScalar(1000).add(u.get('uCam')!.value as THREE.Vector3).project(c), front = v.z < 1 && v.z > -1;
    (u.get('uSunUv')!.value as THREE.Vector2).set(v.x * .5 + .5, v.y * .5 + .5); const off = Math.max(Math.abs(v.x), Math.abs(v.y));
    u.get('uRay')!.value = front ? this.env.rays * smooth(2.4, 1.1, off) : 0;
  }
}

/** Key light with a tight shadow box that follows the view, plus sky/ground fill and a warm bounce. */
export class Lights {
  sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; bounce: THREE.DirectionalLight; fires: THREE.PointLight[] = []; group = new THREE.Group();
  private bx = new THREE.Vector3(); private by = new THREE.Vector3(); private c = new THREE.Vector3();
  constructor(private env: Env, mapSize: number, nFires: number) {
    this.sun = new THREE.DirectionalLight(env.sunCol, env.sunI * 1.2); const s = this.sun.shadow; this.sun.castShadow = mapSize > 0; s.mapSize.set(mapSize || 512, mapSize || 512); s.bias = -.0004; s.normalBias = .035; s.radius = 2.2; s.camera.near = 1; s.camera.far = 900;
    this.hemi = new THREE.HemisphereLight(env.zenith.clone().lerp(env.horizon, .42).lerp(new THREE.Color(1, 1, 1), .12), env.ground.clone().lerp(env.sunCol, .18), env.hemiI * (1.28 + .3 * smooth(.4, .1, env.sunDir.y)));
    this.bounce = new THREE.DirectionalLight(env.horizon.clone().lerp(env.zenith, .3), .9 * env.hemiI); this.bounce.position.set(-env.sunDir.x, .55, -env.sunDir.z);
    this.group.add(this.sun, this.sun.target, this.hemi, this.bounce, this.bounce.target);
    for (let i = 0; i < nFires; i++) { const l = new THREE.PointLight(0xff7a2a, 0, 60, 1.6); this.fires.push(l); this.group.add(l); }
    const up = new THREE.Vector3(0, 1, 0); this.bx.crossVectors(up, env.sunDir).normalize(); this.by.crossVectors(env.sunDir, this.bx).normalize();
  }
  /** centre: ground point the shadow box follows; r: half extent */
  follow(x: number, y: number, z: number, r: number) {
    const s = this.sun.shadow, cam = s.camera, tx = 2 * r / s.mapSize.x; this.c.set(x, y, z);
    // snap to texels in light space so shadows never shimmer while panning
    const u = this.c.dot(this.bx), v = this.c.dot(this.by); this.c.addScaledVector(this.bx, Math.round(u / tx) * tx - u).addScaledVector(this.by, Math.round(v / tx) * tx - v);
    this.sun.target.position.copy(this.c); this.sun.position.copy(this.c).addScaledVector(this.env.sunDir, 420); this.sun.target.updateMatrixWorld(); this.sun.updateMatrixWorld();
    if (Math.abs(cam.right - r) > .01) { cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.updateProjectionMatrix(); s.normalBias = .02 + r * .0006; }
  }
}

export function sharedUniforms(env: Env): SharedU {
  return { uTime: { value: 0 }, uNoise: { value: noiseTexture() }, uSunDir: { value: env.sunDir }, uSunCol: { value: env.sunCol.clone().multiplyScalar(env.sunI) }, uSkyCol: { value: env.zenith }, uHorizon: { value: env.horizon }, uWind: { value: env.wind }, uAmbient: { value: env.zenith.clone().lerp(env.horizon, .5).multiplyScalar(env.hemiI) } };
}
export { SKY_GLSL };
