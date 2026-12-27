import * as THREE from 'three';
import type { BattleSimApi, UnitCat } from '@/core/types';
import { FACTION } from '@/data/factions';
import { clamp, damp } from '@/core/math';
import type { Armies } from './army';

const ICONS = ['infantry', 'spear', 'ranged', 'cavalry', 'siege', 'monster', 'support', 'star', 'flag', 'skull'] as const;
function iconAtlas(): THREE.CanvasTexture {
  const C = 96, c = document.createElement('canvas'); c.width = C * 5; c.height = C * 2; const g = c.getContext('2d')!; g.lineCap = g.lineJoin = 'round';
  const D: Record<(typeof ICONS)[number], () => void> = {
    infantry: () => { g.lineWidth = 9; g.beginPath(); g.moveTo(-26, 28); g.lineTo(26, -28); g.moveTo(26, 28); g.lineTo(-26, -28); g.stroke(); g.lineWidth = 8; g.beginPath(); g.moveTo(-27, 8); g.lineTo(-8, 27); g.moveTo(27, 8); g.lineTo(8, 27); g.stroke(); },
    spear: () => { g.lineWidth = 7; for (const x of [-20, 0, 20]) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x, -14); g.stroke(); g.beginPath(); g.moveTo(x, -36); g.lineTo(x + 9, -12); g.lineTo(x - 9, -12); g.fill(); } },
    ranged: () => { g.lineWidth = 7; g.beginPath(); g.arc(-14, 0, 32, -1.2, 1.2); g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(-3, -30); g.lineTo(-3, 30); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(-32, 0); g.lineTo(22, 0); g.stroke(); g.beginPath(); g.moveTo(38, 0); g.lineTo(18, -12); g.lineTo(18, 12); g.fill(); },
    cavalry: () => { g.lineWidth = 11; g.beginPath(); g.moveTo(-18, 30); g.bezierCurveTo(-42, -10, -26, -34, 0, -34); g.bezierCurveTo(26, -34, 42, -10, 18, 30); g.stroke(); for (const [x, y] of [[-25, -8], [25, -8], [0, -34]]) { g.save(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill(); g.restore(); } },
    siege: () => { g.lineWidth = 9; g.beginPath(); g.arc(0, 14, 19, 0, 7); g.stroke(); g.lineWidth = 12; g.beginPath(); g.moveTo(-22, 8); g.lineTo(26, -28); g.stroke(); g.beginPath(); g.arc(0, 14, 5, 0, 7); g.fill(); },
    monster: () => { for (const [x, y, r] of [[-25, -8, 9], [-9, -25, 10], [11, -25, 10], [27, -8, 9]]) { g.beginPath(); g.ellipse(x, y, r, r * 1.3, 0, 0, 7); g.fill(); } g.beginPath(); g.moveTo(0, -6); g.bezierCurveTo(22, -4, 32, 32, 12, 32); g.bezierCurveTo(4, 32, -4, 32, -12, 32); g.bezierCurveTo(-32, 32, -22, -4, 0, -6); g.fill(); },
    support: () => { g.fillRect(-10, -32, 20, 64); g.fillRect(-32, -10, 64, 20); }, star: () => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i & 1 ? 16 : 38; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); },
    flag: () => { g.lineWidth = 7; g.beginPath(); g.moveTo(-22, 36); g.lineTo(-22, -34); g.stroke(); g.beginPath(); g.moveTo(-22, -34); g.bezierCurveTo(0, -46, 6, -20, 32, -30); g.lineTo(32, 6); g.bezierCurveTo(6, 16, 0, -8, -22, 4); g.fill(); }, skull: () => { g.beginPath(); g.arc(0, -8, 26, 0, 7); g.fill(); g.fillRect(-14, 10, 28, 20); },
  };
  ICONS.forEach((k, i) => { g.save(); g.translate((i % 5) * C + C / 2, Math.floor(i / 5) * C + C / 2); g.scale(1, 1); g.fillStyle = g.strokeStyle = '#fff'; D[k](); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
const CI: Record<UnitCat, number> = { infantry: 0, spear: 1, ranged: 2, cavalry: 3, siege: 4, monster: 5, support: 6 };
const W = 64, H = 84;
interface Mk { x: number; y: number; px: number; py: number; d: number; vis: number; s: number; on: boolean }

/** Screen-space unit standards, drawn after post so they stay crisp and true to colour. */
export class Markers {
  scene = new THREE.Scene(); cam = new THREE.OrthographicCamera(0, 1, 0, 1, -10, 10); m: Mk[]; private a: Float32Array[] = []; private g: THREE.InstancedBufferGeometry; private tex = iconAtlas(); private mat: THREE.ShaderMaterial; private v = new THREE.Vector3(); private order: number[]; hidden = 0; scale = 1; private w = 1; private h = 1; private cols: THREE.Color[];
  constructor(private sim: BattleSimApi, private A: Armies, private groundY: (x: number, z: number) => number) {
    const n = sim.units.length; this.m = sim.units.map(() => ({ x: 0, y: 0, px: 0, py: 0, d: 0, vis: 0, s: 1, on: false })); this.order = sim.units.map((_, i) => i); const raw = (c: string) => new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace);
    this.cols = [0, 1].flatMap(k => { const f = FACTION[sim.setup.sides[k as 0].faction]; return [raw(f.color), raw(f.color2)]; });
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const k of ['a0', 'a1', 'a2', 'a3']) { const f = new Float32Array(n * 4); this.a.push(f); g.setAttribute(k, new THREE.InstancedBufferAttribute(f, 4).setUsage(THREE.DynamicDrawUsage)); } g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: this.tex }, uT: { value: 0 } },
      /* a0 = x,y,scale,alpha   a1 = rgb,icon   a2 = hp,morale,selected,flags(1 enemy 2 rout 4 hover 8 general 16 fighting)  a3 = rgb2, stem px */
      vertexShader: `attribute vec4 a0,a1,a2,a3; varying vec2 vP; varying vec4 v1,v2,v3; varying float vA; void main(){ vec2 q=vec2(position.x-.5,position.y); vP=vec2(q.x*${W}.,q.y*(${H}.+a3.w/a0.z)); v1=a1; v2=a2; v3=a3; vA=a0.w; vec2 p=a0.xy+vec2(vP.x,vP.y-${H - 12}.)*a0.z; v3.w=a3.w/a0.z; gl_Position=projectionMatrix*vec4(p,0.,1.); }`,
      fragmentShader: /* glsl */`uniform sampler2D uA; uniform float uT; varying vec2 vP; varying vec4 v1,v2,v3; varying float vA;
        float bx(vec2 p,vec2 b,float r){ vec2 d=abs(p)-b+r; return length(max(d,0.))+min(max(d.x,d.y),0.)-r; }
        void main(){ float fl=v2.w+.5; bool en=mod(fl,2.)>=1.,rt=mod(fl/2.,2.)>=1.,hv=mod(fl/4.,2.)>=1.,gn=mod(fl/8.,2.)>=1.; float sel=v2.z; vec2 c=vP-vec2(0.,32.);
          // plaque: enemies wear a pointed crest, friends a squared park sign
          float body=en?max(bx(c,vec2(19.,24.),5.),dot(vec2(abs(c.x),c.y),normalize(vec2(1.,1.35)))-19.5):bx(c-vec2(0.,-1.),vec2(19.,21.5),4.); float tail=max(abs(c.x)-max(0.,8.-(c.y-18.)*.8),abs(c.y-24.)-8.); float d=en?body:min(body,tail);
          float aa=.8; vec4 o=vec4(0.); float sh=smoothstep(7.,-2.,d-0.)*.42; o=vec4(0.,0.,0.,sh);
          float stem=step(abs(vP.x),.9)*step(52.,vP.y)*(1.-smoothstep(${H - 14}.+v3.w*.6,${H - 12}.+v3.w,vP.y)); o=mix(o,vec4(vec3(.95,.9,.78),.75),stem);
          vec3 fc=v1.rgb; vec3 rim=en?vec3(.16,.06,.05):vec3(.95,.90,.79); if(sel>.5) rim=vec3(1.,.80,.22); if(hv) rim=mix(rim,vec3(1.),.6); float bw=sel>.5?3.6:2.4;
          o=mix(o,vec4(rim,1.),smoothstep(aa,-aa,d)); vec3 fill=fc*(1.08-.3*smoothstep(8.,56.,vP.y)); fill=mix(fill,v3.rgb,smoothstep(.8,-.8,abs(c.y+20.)-1.2)*.0); 
          if(rt){ float bl=step(.5,fract(uT*1.8)); fill=mix(vec3(.93),vec3(.6,.13,.1),bl); } o=mix(o,vec4(fill,1.),smoothstep(aa,-aa,d+bw));
          float lum=dot(fill,vec3(.3,.59,.11)); vec3 ink=lum>.62?vec3(.13,.09,.06):vec3(1.,.98,.92); vec2 iu=(vP-vec2(0.,25.))/27.+.5; float ic=floor(v1.w+.5); if(iu.x>0.&&iu.x<1.&&iu.y>0.&&iu.y<1.){ vec2 uv=(vec2(mod(ic,5.),floor(ic/5.))+iu)/vec2(5.,2.); uv.y=1.-uv.y; float t=texture2D(uA,uv).a; o=mix(o,vec4(ink,1.),t); }
          vec2 b=vP-vec2(0.,42.5); float bg=bx(b,vec2(14.5,2.6),1.); o=mix(o,vec4(.08,.05,.04,1.),smoothstep(aa,-aa,bg)); float x=(b.x+13.5)/27.; float hp=clamp(v2.x,0.,1.); vec3 hc=mix(vec3(.86,.2,.12),mix(vec3(.95,.7,.16),vec3(.45,.78,.28),smoothstep(.45,.8,hp)),smoothstep(.12,.45,hp)); if(abs(b.y)<1.7&&x>0.&&x<1.) o=vec4(x<hp?hc:vec3(.2,.14,.11),1.);
          vec2 e=vP-vec2(0.,48.); if(!en){ float m2=bx(e,vec2(11.5,1.9),1.); o=mix(o,vec4(.08,.05,.04,1.),smoothstep(aa,-aa,m2)); float mx=(e.x+10.5)/21.,mo=clamp(v2.y,0.,1.); vec3 mc=mix(vec3(.95,.35,.15),vec3(.55,.8,.95),smoothstep(.2,.6,mo)); if(abs(e.y)<1.&&mx>0.&&mx<1.) o=vec4(mx<mo?mc:vec3(.2,.14,.11),1.); }
          else { vec2 p=vP-vec2(0.,48.); }
          if(gn){ vec2 su=(vP-vec2(0.,5.))/19.+.5; if(su.x>0.&&su.x<1.&&su.y>0.&&su.y<1.){ vec2 uv=(vec2(2.,1.)+su)/vec2(5.,2.); uv.y=1.-uv.y; float t=texture2D(uA,uv).a; o=mix(o,vec4(1.,.82,.25,1.),t); } }
          o.a*=vA; if(o.a<.01) discard; gl_FragColor=o; }` });
    const me = new THREE.Mesh(g, this.mat); me.frustumCulled = false; this.scene.add(me);
  }
  resize(w: number, h: number) { this.w = w; this.h = h; this.cam.right = w; this.cam.top = 0; this.cam.bottom = h; this.cam.updateProjectionMatrix(); this.scale = w < 700 ? .74 : clamp(h / 900, .85, 1.25); }
  update(dt: number, t: number, cam: THREE.PerspectiveCamera, sel: ReadonlySet<number>, hover: number, alpha: number, local: 0 | 1 | null) {
    this.mat.uniforms.uT.value = t; const S = this.sim, cx = cam.position.x, cy = cam.position.y, cz = cam.position.z; const low = cam.position.y - this.groundY(cx, cz) < 9; let shown: number[] = this.shown; shown.length = 0;
    for (const u of S.units) { const m = this.m[u.index], x = this.A.ux[u.index], z = this.A.uz[u.index], b = this.A.batches[u.index], d = Math.hypot(cx - x, cy, cz - z); const y = this.groundY(x, z) + b.height + 1.4 + d * .014; this.v.set(x, y, z).project(cam); const on = u.alive > 0 && u.state !== 'dead' && u.state !== 'shattered' && this.v.z < 1 && this.v.z > -1 && Math.abs(this.v.x) < 1.06 && this.v.y < 1.1 && this.v.y > -1.1; m.on = on; m.d = d; const X = (this.v.x * .5 + .5) * this.w, Y = (-this.v.y * .5 + .5) * this.h; m.px = X; m.py = Y; if (m.vis < .02 || !on) { m.x = X; m.y = Y; } const near = clamp((d - 9) / 14); m.vis = damp(m.vis, on ? alpha * near * (hover === u.index || sel.has(u.index) ? 1 : clamp(1.35 - d / 620, .5, 1) * (low ? clamp(1.5 - d / 150, .3, 1) : 1)) : 0, 10, dt); m.s = this.scale * clamp(1.16 - d / (low ? 330 : 900), low ? .5 : .66, 1.05) * (sel.has(u.index) ? 1.12 : 1) * (hover === u.index ? 1.08 : 1); if (m.vis > .02) shown.push(u.index); }
    /* declutter: nearest markers keep their place, others hop upward until clear */
    shown.sort((a, b) => this.m[b].py - this.m[a].py); const tx = this.tx, ty = this.ty; for (let i = 0; i < shown.length; i++) { const m = this.m[shown[i]]; const X = clamp(m.px, 22, this.w - 22); let Y = m.py; for (let k = 0; k < (low ? 3 : 6); k++) { let hit = false; for (let j = 0; j < i; j++) { const o = shown[j], w = 40 * (m.s + this.m[o].s) / 2, h = 50 * (m.s + this.m[o].s) / 2; if (Math.abs(tx[o] - X) < w && Math.abs(ty[o] - Y) < h) { Y = ty[o] - h - 1; hit = true; } } if (!hit) break; } Y = Math.max(Y, m.py - 190); tx[shown[i]] = X; ty[shown[i]] = Y; m.x = damp(m.x, X, 24, dt); m.y = damp(m.y, Y, 16, dt); }
    shown.sort((a, b) => (sel.has(a) ? 1 : 0) - (sel.has(b) ? 1 : 0) || this.m[b].d - this.m[a].d); const [p, q, r, e] = this.a; let n = 0;
    for (const i of shown) { const u = S.units[i], m = this.m[i], k = n++ * 4, c = this.cols[u.side * 2], c2 = this.cols[u.side * 2 + 1], rout = u.state === 'routing', enemy = local !== null ? u.side !== local : u.side === 1; p[k] = m.x; p[k + 1] = m.y; p[k + 2] = m.s; p[k + 3] = m.vis; q[k] = c.r; q[k + 1] = c.g; q[k + 2] = c.b; q[k + 3] = rout ? 8 : CI[u.def.cat]; r[k] = u.alive / u.count; r[k + 1] = u.morale / 100; r[k + 2] = sel.has(i) ? 1 : 0; r[k + 3] = (enemy ? 1 : 0) + (rout ? 2 : 0) + (hover === i ? 4 : 0) + (u.isGeneral ? 8 : 0); e[k] = c2.r; e[k + 1] = c2.g; e[k + 2] = c2.b; e[k + 3] = Math.max(0, m.py - m.y); }
    this.g.instanceCount = n; for (const k of ['a0', 'a1', 'a2', 'a3']) (this.g.attributes[k] as THREE.InstancedBufferAttribute).needsUpdate = true;
  }
  private shown: number[] = []; private tx: number[] = []; private ty: number[] = [];
  /** marker under a CSS-pixel point */
  pick(x: number, y: number): number { let best = -1, bd = 1e9; for (let i = 0; i < this.m.length; i++) { const m = this.m[i]; if (m.vis < .3) continue; const dx = Math.abs(x - m.x), dy = y - (m.y - 38 * m.s); if (dx < 21 * m.s && Math.abs(dy) < 27 * m.s && m.d < bd) { bd = m.d; best = i; } } return best; }
  dispose() { this.g.dispose(); this.mat.dispose(); this.tex.dispose(); }
}
