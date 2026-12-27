import * as THREE from 'three';
/** Shared by every structure/foliage material. Views drive these once per frame. */
export const structureUniforms = {
  /** seconds */ uTime: { value: 0 },
  /** 0 day .. 1 night: lights windows and neon */ uNight: { value: 0 },
  /** wind strength multiplier */ uWind: { value: 1 },
  /** 0..1 snow settling on up-facing facets */ uSnow: { value: 0 },
};
export interface StructureMatOpts { roughness?: number; metalness?: number; side?: THREE.Side; /** private snow amount instead of the shared uniform */ snow?: number; /** tint multiplier */ color?: THREE.ColorRepresentation; transparent?: boolean; opacity?: number }
function patch(m: THREE.MeshStandardMaterial, foliage: boolean, snow?: number) {
  const u = { ...structureUniforms, ...(snow === undefined ? {} : { uSnow: { value: snow } }) };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute float glow; attribute float sway; uniform float uTime, uWind; varying float vGlow; varying float vUp;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vGlow = glow;
{ vec3 wp = vec3(modelMatrix[3]); vec3 un = normal;
#ifdef USE_INSTANCING
  wp += instanceMatrix[3].xyz; un = mat3(instanceMatrix) * un;
#endif
  vUp = normalize(mat3(modelMatrix) * un).y;
  float ph = wp.x * .13 + wp.z * .17, q = position.x * .9 + position.z * .7 + position.y * .4;
  float gust = .55 + .45 * sin(uTime * .37 + ph * .35);
  transformed.x += sway * uWind * gust * (sin(uTime * 1.3 + ph) + .35 * sin(uTime * 3.7 + ph + q));
  transformed.z += sway * uWind * gust * (.6 * cos(uTime * 1.1 + ph * 1.3) + .35 * sin(uTime * 4.3 + q)); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uNight, uSnow; varying float vGlow; varying float vUp;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float sn = smoothstep(.35, .75, vUp) * uSnow * step(vGlow, .55); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82, .87, .95), sn * .9); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ float win = vGlow <= .505 ? vGlow * 2. : 0., neon = vGlow > .505 ? (vGlow - .5) * 2. : 0.;
  totalEmissiveRadiance += vec3(1., .44, .1) * win * uNight * 1.5;
  totalEmissiveRadiance += vColor.rgb * neon * mix(.22 + .75 * pow(neon, 8.), 2.3, uNight); }`);
    if (foliage) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
reflectedLight.indirectDiffuse += diffuseColor.rgb * .045 * (1. - uNight);`);
  };
  m.customProgramCacheKey = () => 'tw-struct-' + foliage + (snow === undefined ? '' : 's'); return m;
}
let shared: THREE.MeshStandardMaterial | null = null, sharedF: THREE.MeshStandardMaterial | null = null;
/** No opts → one shared instance (don't dispose it). */
export function structureMaterial(o?: StructureMatOpts): THREE.MeshStandardMaterial {
  if (!o && shared) return shared; const { snow, ...rest } = o ?? {};
  const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, metalness: .02, ...rest }), false, snow); if (!o) shared = m; return m;
}
export function foliageMaterial(o?: StructureMatOpts): THREE.MeshStandardMaterial {
  if (!o && sharedF) return sharedF; const { snow, ...rest } = o ?? {};
  const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, metalness: 0, ...rest }), true, snow); if (!o) sharedF = m; return m;
}
