import * as THREE from 'three';
import { BloomEffect, BrightnessContrastEffect, EffectComposer, EffectPass, HueSaturationEffect, KernelSize, NoiseEffect, BlendFunction, RenderPass, SMAAEffect, TiltShiftEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect, type Effect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { settings } from './settings';
export interface PostOpts { ao?: number /* world radius */; bloom?: number; bloomThreshold?: number; tiltShift?: number /* 0..1 */; saturation?: number; contrast?: number; brightness?: number; vignette?: number; extra?: Effect[] }
export interface Post { composer: EffectComposer; render(dt: number): void; resize(w: number, h: number): void; dispose(): void; setCamera(c: THREE.Camera): void; tilt: TiltShiftEffect | null; bloom: BloomEffect; vignette: VignetteEffect; hue: HueSaturationEffect; bc: BrightnessContrastEffect }
/** Shared HDR pipeline: scene → AO → bloom → AgX tone map → grade → SMAA. Quality-tiered from settings. */
export function makePost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, o: PostOpts = {}): Post {
  const q = settings.quality, composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
  composer.addPass(new RenderPass(scene, camera));
  if (o.ao && (q === 'high' || q === 'ultra')) {
    const ao = new N8AOPostPass(scene, camera, innerWidth, innerHeight); Object.assign(ao.configuration, { aoRadius: o.ao, distanceFalloff: 1, intensity: 2.6, color: new THREE.Color(0x140a18), halfRes: q !== 'ultra', gammaCorrection: false }); ao.setQualityMode(q === 'ultra' ? 'Medium' : 'Low'); composer.addPass(ao as never);
  }
  const bloom = new BloomEffect({ intensity: o.bloom ?? .7, luminanceThreshold: o.bloomThreshold ?? 1, luminanceSmoothing: .3, mipmapBlur: true, radius: .72 });
  const tm = new ToneMappingEffect({ mode: ToneMappingMode.AGX }), hue = new HueSaturationEffect({ saturation: o.saturation ?? .18 }), bc = new BrightnessContrastEffect({ contrast: o.contrast ?? .12, brightness: o.brightness ?? .02 }), vignette = new VignetteEffect({ darkness: o.vignette ?? .42, offset: .28 });
  const tilt = o.tiltShift && q !== 'low' ? new TiltShiftEffect({ focusArea: .55, feather: .35, kernelSize: KernelSize.SMALL }) : null;
  if (tilt) composer.addPass(new EffectPass(camera, tilt));
  const fx: Effect[] = [...(q === 'low' ? [] : [bloom]), ...(o.extra ?? []), tm, hue, bc, vignette];
  if (q !== 'low') { const n = new NoiseEffect({ blendFunction: BlendFunction.SOFT_LIGHT, premultiply: false }); n.blendMode.opacity.value = .045; fx.push(n); }
  composer.addPass(new EffectPass(camera, ...fx)); composer.addPass(new EffectPass(camera, new SMAAEffect()));
  return { composer, tilt, bloom, vignette, hue, bc, render: dt => composer.render(dt), resize: (w, h) => composer.setSize(w, h), dispose: () => composer.dispose(), setCamera: c => composer.setMainCamera(c) };
}
