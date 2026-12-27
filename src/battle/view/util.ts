import * as THREE from 'three';
import { makeNoise } from '@/core/math';

export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export const Q_IDX: Record<Quality, number> = { low: 0, medium: 1, high: 2, ultra: 3 };
export const TAU = Math.PI * 2;

/** Uniforms shared by every custom material in the battle scene. Mutated in place. */
export interface SharedU {
  uTime: { value: number }; uNoise: { value: THREE.Texture }; uSunDir: { value: THREE.Vector3 }; uSunCol: { value: THREE.Color };
  uSkyCol: { value: THREE.Color }; uHorizon: { value: THREE.Color }; uWind: { value: THREE.Vector2 }; uAmbient: { value: THREE.Color };
}

let noiseTex: THREE.DataTexture | null = null;
/** 256² tiling RGBA: R fbm, G fbm (detail), B worley F1, A worley edge distance. Shared, never disposed. */
export function noiseTexture(): THREE.DataTexture {
  if (noiseTex) return noiseTex;
  const N = 256, d = new Uint8Array(N * N * 4);
  // periodic gradient noise: no lattice blocks, so slopes derived from it stay organic
  const mk = (seed: number, per0: number, oct: number) => {
    const grids: Float32Array[] = []; let p = per0;
    for (let o = 0; o < oct; o++) { const g = new Float32Array(p * p * 2), { n2 } = makeNoise(seed + o * 17); for (let i = 0; i < p * p; i++) { const an = n2(i % p, Math.floor(i / p)) * TAU; g[i * 2] = Math.cos(an); g[i * 2 + 1] = Math.sin(an); } grids.push(g); p *= 2; }
    return (x: number, y: number) => {
      let s = 0, a = .5, per = per0, tot = 0;
      for (let o = 0; o < oct; o++) {
        const fx = x / N * per, fy = y / N * per, xi = Math.floor(fx), yi = Math.floor(fy), u0 = fx - xi, v0 = fy - yi, u = u0 * u0 * u0 * (u0 * (u0 * 6 - 15) + 10), v = v0 * v0 * v0 * (v0 * (v0 * 6 - 15) + 10), g = grids[o], x0 = xi % per, x1 = (xi + 1) % per, y0 = (yi % per) * per, y1 = ((yi + 1) % per) * per, d = (k: number, dx: number, dy: number) => g[k * 2] * dx + g[k * 2 + 1] * dy;
        s += a * ((d(y0 + x0, u0, v0) * (1 - u) + d(y0 + x1, u0 - 1, v0) * u) * (1 - v) + (d(y1 + x0, u0, v0 - 1) * (1 - u) + d(y1 + x1, u0 - 1, v0 - 1) * u) * v); tot += a; a *= .5; per *= 2;
      }
      return s / tot * 1.15 + .5;
    };
  };
  const a = mk(11, 4, 6), b = mk(97, 16, 4), C = 14, { n2 } = makeNoise(5);
  const px = new Float32Array(C * C), py = new Float32Array(C * C); for (let i = 0; i < C * C; i++) { px[i] = n2(i, 3); py[i] = n2(i, 91); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = (y * N + x) * 4, cx = x / N * C, cy = y / N * C, xi = Math.floor(cx), yi = Math.floor(cy); let f1 = 9, f2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = ((yi + j + C) % C) * C + (xi + i + C) % C, dx = xi + i + px[q] - cx, dy = yi + j + py[q] - cy, r = Math.hypot(dx, dy); if (r < f1) { f2 = f1; f1 = r; } else if (r < f2) f2 = r; }
    d[k] = Math.min(255, Math.max(0, (a(x, y) - .5) * 1.7 + .5) * 255); d[k + 1] = Math.min(255, Math.max(0, (b(x, y) - .5) * 1.5 + .5) * 255); d[k + 2] = Math.min(255, f1 * 230); d[k + 3] = Math.min(255, (f2 - f1) * 400);
  }
  noiseTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.anisotropy = 8; noiseTex.needsUpdate = true;
  return noiseTex;
}

export const col = (c: string | number) => new THREE.Color(c);
export const mixC = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, t);
/** make a color bright enough to read on terrain while keeping hue */
export function vivid(c: string, minL = .42, minS = .35): THREE.Color { const k = new THREE.Color(c), h = { h: 0, s: 0, l: 0 }; k.getHSL(h); return k.setHSL(h.h, h.s < .06 ? h.s : Math.max(h.s, minS), Math.max(minL, Math.min(.72, h.l))); }

export function disposeTree(o: THREE.Object3D, keepMat = new Set<THREE.Material>()) {
  o.traverse(x => { const m = x as THREE.Mesh; if (m.geometry) m.geometry.dispose(); if (m.material) for (const k of Array.isArray(m.material) ? m.material : [m.material]) if (!keepMat.has(k)) k.dispose(); if ((x as THREE.InstancedMesh).isInstancedMesh) (x as THREE.InstancedMesh).dispose(); });
}
