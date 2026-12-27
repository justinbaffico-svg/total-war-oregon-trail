/** Shared skinned-crowd shader: 3x4 bone matrices come from the baked pose texture, per-instance tint from the seed. */
import * as THREE from 'three';
import type { Baked } from './rig';
export const clock = { value: 0 };
export interface UnitUniforms { uPose: { value: THREE.Texture }; uTeam: { value: THREE.Color }; uTrim: { value: THREE.Color }; uT: { value: number }; uRim: { value: THREE.Color }; uCrew: { value: number } }
const VERT = /* glsl */`
uniform highp sampler2D uPose; uniform float uT, uCrew; uniform vec3 uTeam, uTrim;
attribute vec4 aDat; attribute vec4 aCol; attribute vec4 iA; attribute vec4 iB; attribute vec4 iC;
varying vec3 vUCol; varying vec4 vUFx; varying vec3 vULoc;
float uHash(float k){ return fract(sin(iB.w * 91.7 + k * 17.31) * 43758.5453); }
void uRow(int x, int y, out vec4 a, out vec4 b, out vec4 c){ a = texelFetch(uPose, ivec2(x, y), 0); b = texelFetch(uPose, ivec2(x + 1, y), 0); c = texelFetch(uPose, ivec2(x + 2, y), 0); }
vec3 uP, uN;
void uSkin(vec3 p, vec3 n){
  int mask = int(aDat.y + .5); float opt = 1.;
  if (mask == 7) opt = step(uHash(4.), .26); else if (mask == 8) opt = step(uHash(5.), .38) * step(.38, uHash(6.)); else if (mask == 9) opt = step(.38, uHash(6.)); else if (mask == 10) opt = 1. - step(.38, uHash(6.));
  p *= opt; float fl = aDat.w / 255.;
  if (fl > 0.) { float a = uT * (4.5 + iC.z * .7) + iB.w * 40. - p.y * 5. + p.x * 3.; p.z += fl * sin(a) * (.045 + min(iC.z, 8.) * .008); p.x += fl * cos(a * .8) * .025; }
  int x = int(aDat.x + .5) * 3, y = int(iB.x); float f = iB.x - float(y); vec4 a, b, c, a1, b1, c1; uRow(x, y, a, b, c); uRow(x, y + 1, a1, b1, c1); a = mix(a, a1, f); b = mix(b, b1, f); c = mix(c, c1, f);
  if (iB.z > .001) { uRow(x, int(iB.y + .5), a1, b1, c1); a = mix(a, a1, iB.z); b = mix(b, b1, iB.z); c = mix(c, c1, iB.z); }
  vec4 q = vec4(p, 1.); vec3 w = vec3(dot(a, q), dot(b, q), dot(c, q)) * iC.y; uN = vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n)); float s = sin(iA.w), k = cos(iA.w);
  uP = vec3(w.x * k + w.z * s, w.y, w.z * k - w.x * s) + iA.xyz; uN = normalize(vec3(uN.x * k + uN.z * s, uN.y, uN.z * k - uN.x * s) + 1e-6);
}
vec3 uSkinTone(float h){ h *= 5.999; int i = int(h); vec3 t[6]; t[0] = vec3(.93,.63,.45); t[1] = vec3(.85,.52,.34); t[2] = vec3(.68,.36,.18); t[3] = vec3(.42,.19,.075); t[4] = vec3(.22,.088,.036); t[5] = vec3(.115,.043,.02); vec3 c = t[i]; return i < 5 ? mix(c, t[i + 1], fract(h) * .6) : c; }
vec3 uCrewTone(float h){ h *= 6.999; int i = int(h); vec3 t[7]; t[0] = vec3(.014,.01,.009); t[1] = vec3(.035,.018,.01); t[2] = vec3(.085,.036,.015); t[3] = vec3(.19,.075,.022); t[4] = vec3(.5,.27,.08); t[5] = vec3(.32,.31,.29); t[6] = vec3(.26,.045,.012); return t[i]; }
void uTint(){
  vec3 c = aCol.rgb * aCol.rgb; int m = int(aDat.y + .5); float cw = max(0., floor((aDat.x - uCrew) / 19. + .001)) * 1.7; float h1 = pow(uHash(1. + cw), 1.3), h2 = uHash(2. + cw), h3 = uHash(3.), h7 = uHash(7.);
  if (m == 1) c *= uSkinTone(h1); else if (m == 2 || m == 8) c *= uCrewTone(h2); else if (m == 9 || m == 10) c *= uCrewTone(h2);
  else if (m == 3) c *= (.82 + .36 * h3) * (1. + .09 * vec3(h7 - .5, .4 - h1 * .8, .5 - h7)); else if (m == 4) c *= .78 + .42 * h7; else if (m == 12) c *= mix(vec3(.62,.66,.8), vec3(1.25,1.18,1.05), h7 * h7 + .15 * h3);
  else if (m == 5) c *= uTeam; else if (m == 6) c *= uTrim;
  vUCol = c; float fx = aDat.z; vUFx = vec4(fx > 127.5 ? 0. : fx / 127., fx > 127.5 ? (fx - 128.) / 127. : 0., m == 11 ? 1. : 0., iC.x); vULoc = position; vUCol += iC.w * vec3(.5, .42, .35);
}
`;
const FRAG = /* glsl */`
varying vec3 vUCol; varying vec4 vUFx; varying vec3 vULoc; uniform float uT; uniform vec3 uRim;
`;
export function unitMaterials(b: Baked, team: string, trim: string, crew = 0): { mat: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial; u: UnitUniforms } {
  const u: UnitUniforms = { uPose: { value: b.tex }, uTeam: { value: new THREE.Color(team) }, uTrim: { value: new THREE.Color(trim) }, uT: clock, uRim: { value: new THREE.Color('#ffd98a') }, uCrew: { value: crew } };
  const mat = new THREE.MeshStandardMaterial({ roughness: .86, metalness: 0, side: THREE.DoubleSide, envMapIntensity: .9 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <beginnormal_vertex>', 'uSkin(position, normal); uTint(); vec3 objectNormal = uN;').replace('#include <begin_vertex>', 'vec3 transformed = uP;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG).replace('#include <color_fragment>', 'diffuseColor.rgb = vUCol;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .26, vUFx.x);')
      .replace('#include <emissivemap_fragment>', /* glsl */`
        { vec3 uV = normalize(vViewPosition); float fr = 1. - saturate(dot(normal, uV)); totalEmissiveRadiance += vUCol * vUFx.y * 2.6; totalEmissiveRadiance += vUCol * (.11 + fr * fr * .3);
          if (vUFx.z > .5) { vec3 g = floor(vULoc * 34.); float r = fract(sin(dot(g, vec3(12.98, 78.23, 37.7))) * 43758.5), t = fract(r * 7. + uT * .35 + dot(normal, uV) * 2.5); diffuseColor.rgb *= .72 + .7 * r; totalEmissiveRadiance += (vUCol * .6 + .4) * smoothstep(.9, 1., t) * 1.5; }
          totalEmissiveRadiance += uRim * vUFx.w * (pow(fr, 3.2) * 1.5 + .018); }`);
  };
  mat.customProgramCacheKey = () => 'unit-v2';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <begin_vertex>', 'uSkin(position, vec3(0., 1., 0.)); vec3 transformed = uP; vUCol = vec3(0.); vUFx = vec4(0.); vULoc = position;'); };
  depth.customProgramCacheKey = () => 'unit-depth-v1'; return { mat, depth, u };
}
