/** Small three.js kit shared by the title and faction-select scenes: vertex-coloured solids, WPA sky, dust and sparks. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const C = (c: string | number) => new THREE.Color(c);
export function paint(g: THREE.BufferGeometry, col: string, jitter = 0, rnd: () => number = Math.random): THREE.BufferGeometry {
  let f = g.index ? g.toNonIndexed() : g; f.deleteAttribute('uv'); f.deleteAttribute('uv1'); f.computeVertexNormals(); const n = f.attributes.position.count, a = new Float32Array(n * 3), c = C(col);
  for (let i = 0; i < n; i += 3) { const k = 1 + (rnd() - .5) * jitter; for (let j = 0; j < 3; j++) a.set([c.r * k, c.g * k, c.b * k], (i + j) * 3); }
  f.setAttribute('color', new THREE.BufferAttribute(a, 3)); return f;
}
export const at = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
/** box with optional top taper */
export function box(w: number, hh: number, d: number, tw = 1, td = 1, ox = 0): THREE.BufferGeometry { const g = new THREE.BoxGeometry(w, hh, d), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * tw + ox, p.getY(i), p.getZ(i) * td); g.translate(0, hh / 2, 0); return g; }
export const merge = (g: THREE.BufferGeometry[]) => { const m = mergeGeometries(g)!; g.forEach(x => x.dispose()); return m; };
export const solid = (o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .85, ...o });

/** The game's mascot: a minivan wearing a Conestoga bonnet. Faces +Z. ~5 m long. */
export function wagonVan(body: string, canvas: string, seed = 1): { body: THREE.BufferGeometry; wheel: THREE.BufferGeometry; wheels: [number, number, number][] } {
  let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, g: THREE.BufferGeometry[] = [], add = (geo: THREE.BufferGeometry, c: string, j = .1) => g.push(paint(geo, c, j, r));
  add(at(box(1.9, .75, 4.7, .97, .985), 0, .42, 0), body); add(at(box(1.82, .68, 3.35, .82, .84), 0, 1.16, -.42), '#1e2a33', .25); // glass
  add(at(box(1.5, .1, 2.8), 0, 1.82, -.45), body); for (const z of [-1.95, -.75, .45]) for (const x of [-1, 1]) add(at(box(.09, .72, .14), x * .85, 1.14, z, 0, 0, x * .19), body);
  add(at(box(1.98, .2, .3), 0, .4, 2.35), '#2a2420'); add(at(box(1.98, .2, .3), 0, .4, -2.35), '#2a2420'); add(at(box(1.93, .09, 4.2), 0, .86, 0), '#7a4d2a', .3); // bumper, woodie trim
  add(at(box(1.93, .3, 2.5), 0, .52, -.4), '#8a5a33', .3);
  for (let i = 0; i < 2; i++) add(at(box(.34, .22, .08), i ? .66 : -.66, .72, 2.36), '#fff1c4', 0);
  // bonnet: ribbed canvas arch over the roof
  const N = 9, M = 10, pos: number[] = [], L = 3.9, prof = (t: number, k: number) => { const a = Math.PI * t, w = 1.12 + .06 * k, hh = 1.28 + .1 * k; return [Math.cos(a) * w, 1.72 + Math.sin(a) * hh]; };
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = (ii: number, jj: number): [number, number, number] => { const u = ii / N, rib = ii % 2 ? -.9 : .8, flare = Math.pow(Math.abs(u - .5) * 2, 3) * .34, [x, y] = prof(jj / M, rib); return [x * (1 + flare * .35), y + flare * .62, -2.3 + u * L + (u - .5) * .5 * Math.sin(Math.PI * jj / M)]; }; const a = q(i, j), b = q(i + 1, j), c = q(i + 1, j + 1), d = q(i, j + 1); pos.push(...a, ...b, ...c, ...a, ...c, ...d, ...a, ...c, ...b, ...a, ...d, ...c); }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); add(cg, canvas, .12);
  add(at(box(.9, .5, .7), -.45, .9, -2.75), '#6d4a2c', .3); add(at(box(.5, .42, .5), .5, .95, -2.7), '#3f6f73', .2); add(at(new THREE.CylinderGeometry(.22, .22, .5, 8), .95, 1.2, .2, 0, 0, Math.PI / 2), '#b0803f'); // tailgate cargo, water keg
  add(at(new THREE.CylinderGeometry(.03, .03, 2.1, 5), -.9, 2.6, -2.1), '#40301f');
  const w: THREE.BufferGeometry[] = [], tyre = (geo: THREE.BufferGeometry, c: string) => w.push(paint(geo, c, .15, r)); tyre(at(new THREE.CylinderGeometry(.46, .46, .3, 14), 0, 0, 0, 0, 0, Math.PI / 2), '#1c1713'); tyre(at(new THREE.CylinderGeometry(.27, .27, .34, 8), 0, 0, 0, 0, 0, Math.PI / 2), '#a5865a'); for (let i = 0; i < 4; i++) tyre(at(box(.36, .5, .07), 0, -.25, 0, i * Math.PI / 4), '#6b4a28');
  return { body: merge(g), wheel: merge(w), wheels: [[-.92, .46, 1.5], [.92, .46, 1.5], [-.92, .46, -1.45], [.92, .46, -1.45]] };
}

/** Flat poster sky: stepped bands, sun disc, optional rays. Colours are linear scene values (pre tone-map). */
export function posterSky(o: { top: string; mid: string; low: string; sun: string; sunDir: THREE.Vector3; rays?: number; bands?: number; sunSize?: number; gain?: number }): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: C(o.top) }, b: { value: C(o.mid) }, c: { value: C(o.low) }, s: { value: C(o.sun) }, d: { value: o.sunDir.clone().normalize() }, rays: { value: o.rays ?? 0 }, bands: { value: o.bands ?? 9 }, sz: { value: o.sunSize ?? .085 }, gain: { value: o.gain ?? 1.6 }, t: { value: 0 } },
    vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position,1.)).xyww; }',
    fragmentShader: `varying vec3 v; uniform vec3 a,b,c,s,d; uniform float rays,bands,sz,gain,t;
      void main(){ vec3 n = normalize(v); float ang = acos(clamp(dot(n,d),-1.,1.)); float hgt = clamp(n.y*2.1 + ang*.22, 0., 1.);
        float q = (floor(hgt*bands)+smoothstep(.0,.06,fract(hgt*bands)))/bands; vec3 k = q<.42 ? mix(c,b,q/.42) : mix(b,a,(q-.42)/.58);
        vec3 r = normalize(cross(d,vec3(0.,1.,0.))), u = cross(r,d); float th = atan(dot(n,u),dot(n,r)); float ray = smoothstep(.0,.04,sin(th*14.+t*.015)); k = mix(k, k*1.0+s*.16, ray*rays*exp(-ang*1.1));
        k = mix(k, s*1.05, (1.-smoothstep(sz*1.75,sz*1.79,ang))*.32); k = mix(k, s*1.9, 1.-smoothstep(sz,sz*1.03,ang)); gl_FragColor = vec4(k*gain,1.); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 24), m); mesh.renderOrder = -10; mesh.frustumCulled = false; return mesh;
}

const dot = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.4, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };
export interface Motes { points: THREE.Points; update(dt: number, t: number): void; dispose(): void }
/** CPU point cloud; `step` moves particle i (return false to respawn). */
export function motes(n: number, size: number, color: THREE.Color, blend: THREE.Blending, spawn: (p: THREE.Vector3, v: THREE.Vector3) => number, opacity = 1, gravity = 0): Motes {
  const pos = new Float32Array(n * 3), al = new Float32Array(n), vel: THREE.Vector3[] = [], life = new Float32Array(n), max = new Float32Array(n), p = new THREE.Vector3(), g = new THREE.BufferGeometry(), tex = dot();
  const born = (i: number) => { const v = vel[i] ??= new THREE.Vector3(); max[i] = life[i] = spawn(p, v); p.toArray(pos, i * 3); };
  for (let i = 0; i < n; i++) { born(i); life[i] *= Math.random(); const a = max[i] - life[i]; pos[i * 3] += vel[i].x * a; pos[i * 3 + 1] += vel[i].y * a; pos[i * 3 + 2] += vel[i].z * a; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('al', new THREE.BufferAttribute(al, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: blend, uniforms: { map: { value: tex }, col: { value: color }, size: { value: size }, h: { value: innerHeight }, op: { value: opacity } },
    vertexShader: 'attribute float al; varying float vA; uniform float size,h; void main(){ vA=al; vec4 e=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*e; gl_PointSize=min(180.,size*(.6+.8*(1.-al*.5))*h/max(1.,-e.z)); }',
    fragmentShader: 'uniform sampler2D map; uniform vec3 col; uniform float op; varying float vA; void main(){ float a=texture2D(map,gl_PointCoord).a*vA*op; if(a<.004) discard; gl_FragColor=vec4(col,a); }' });
  const points = new THREE.Points(g, m); points.frustumCulled = false;
  return { points, dispose() { g.dispose(); m.dispose(); tex.dispose(); }, update(dt) { m.uniforms.h.value = innerHeight; for (let i = 0; i < n; i++) { if ((life[i] -= dt) <= 0) born(i); const v = vel[i]; v.y += gravity * dt; pos[i * 3] += v.x * dt; pos[i * 3 + 1] += v.y * dt; pos[i * 3 + 2] += v.z * dt; const u = life[i] / max[i]; al[i] = Math.min(1, u * 3) * Math.min(1, (1 - u) * 5); } g.attributes.position.needsUpdate = true; g.attributes.al.needsUpdate = true; } };
}
export function disposeTree(o: THREE.Object3D) { o.traverse(x => { const m = x as THREE.Mesh; m.geometry?.dispose(); const k = m.material; if (Array.isArray(k)) k.forEach(y => y.dispose()); else k?.dispose(); }); }
