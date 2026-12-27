import * as THREE from 'three';
import { FACTION } from '@/data/factions';
import { REGIONS } from '@/data/regions';
import type { CampaignSimApi, FactionId } from '@/core/types';
import { DIM, U, noiseTexture, pass, rt } from './ground';
import type { World } from './world';
const GW = 240, GH = 192, TW = 1200, TH = 960;
const FIDS = Object.keys(FACTION) as FactionId[];
/** Who owns what, painted: smooth borders with true distance, fog of war, reachable range, selected region. */
export class Territory {
  u = { uTerr: { value: null as THREE.Texture | null }, uTerrOld: { value: null as THREE.Texture | null }, uRip: { value: new THREE.Vector4(0, 0, -1, 0) }, uRegion: { value: null as THREE.Texture | null }, uSelTex: { value: null as THREE.Texture | null }, uSelOn: { value: 0 }, uReachOn: { value: 0 }, uSelTint: { value: new THREE.Color('#fff3cf') } };
  owners: Record<string, FactionId> = {}; version = 0;
  private grid: THREE.DataTexture; private pal: THREE.DataTexture; private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget; private reg: THREE.WebGLRenderTarget; private selT: THREE.WebGLRenderTarget; private frag: string;
  private fow: THREE.DataTexture; private cur = new Float32Array(GW * GH); private goal = new Float32Array(GW * GH); private reach = new Uint8Array(GW * GH); private settling = true; private reachDirty = false; private first = true; private selId: string | null = null;
  constructor(private r: THREE.WebGLRenderer, private sim: CampaignSimApi, w: World) {
    /* flood regions out to sea so borders end at the coast, not on a grid step */
    const src = sim.regionGrid, g = new Uint8Array(GW * GH).fill(255), q: number[] = []; for (let i = 0; i < g.length; i++) if (src[i] !== 255) { g[i] = src[i]; q.push(i); }
    const dist = new Uint8Array(GW * GH); for (let h = 0; h < q.length; h++) { const i = q[h], x = i % GW, z = (i / GW) | 0; if (dist[i] > 9) continue; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Z = z + dz, k = Z * GW + X; if (X < 0 || Z < 0 || X >= GW || Z >= GH || g[k] !== 255 || w.shoreAt(X + .5, Z + .5) > .35) continue; g[k] = g[i]; dist[k] = dist[i] + 1; q.push(k); } }
    this.grid = new THREE.DataTexture(g, GW, GH, THREE.RedFormat); this.grid.minFilter = this.grid.magFilter = THREE.NearestFilter; this.grid.unpackAlignment = 1; this.grid.needsUpdate = true;
    this.pal = new THREE.DataTexture(new Uint8Array(256 * 4), 256, 1, THREE.RGBAFormat); this.pal.minFilter = this.pal.magFilter = THREE.NearestFilter;
    this.a = rt(TW, TH, THREE.UnsignedByteType); this.b = rt(TW, TH, THREE.UnsignedByteType); this.reg = rt(TW, TH, THREE.UnsignedByteType); this.selT = rt(TW / 2, TH / 2, THREE.UnsignedByteType);
    const kern = /* glsl */`precision highp float; uniform sampler2D g,pal,n; uniform float sel; varying vec2 vUv; ${DIM}
      float erfinv(float x){ float l=log(max(1e-6,1.-x*x)),t=4.3307+l*.5; return sqrt(max(0.,-t+sqrt(t*t-l*6.8027))); }
      const float SG=1.12; vec2 warp(vec2 p){ return p+(texture2D(n,p*.019).rg-.5)*3.4+(texture2D(n,p*.09).gr-.5)*.9; }`;
    this.frag = kern + /* glsl */`
      void main(){ vec2 p=warp(vUv*MAP); ivec2 c=ivec2(floor(p)); float w[18]; vec3 col[18]; for(int i=0;i<18;i++){ w[i]=0.; col[i]=vec3(0.); }
        for(int j=-3;j<=3;j++) for(int i=-3;i<=3;i++){ ivec2 q=clamp(c+ivec2(i,j),ivec2(0),ivec2(${GW - 1},${GH - 1})); vec2 d=vec2(c+ivec2(i,j))+.5-p; float e=exp(-dot(d,d)/(2.*SG*SG)); int r=int(texelFetch(g,q,0).r*255.+.5); vec4 P=texelFetch(pal,ivec2(r,0),0); int o=int(P.a*255.+.5); w[o]+=e; col[o]=P.rgb; }
        float a=0.,b=0.,t=0.; int k=0; for(int i=0;i<18;i++){ t+=w[i]; if(w[i]>a){ b=a; a=w[i]; k=i; } else if(w[i]>b) b=w[i]; }
        float x=clamp((a-b)/max(a+b,1e-4),0.,.9999); gl_FragColor=vec4(col[k],clamp(SG*1.4142*erfinv(x)/4.,0.,1.)); }`;
    /* thin provincial lines, never change */
    pass(r, kern + `void main(){ vec2 p=warp(vUv*MAP); ivec2 c=ivec2(floor(p)); float ws[49]; int id[49]; int m=0; for(int j=-3;j<=3;j++) for(int i=-3;i<=3;i++){ ivec2 q=clamp(c+ivec2(i,j),ivec2(0),ivec2(${GW - 1},${GH - 1})); vec2 d=vec2(c+ivec2(i,j))+.5-p; float e=exp(-dot(d,d)/(2.*SG*SG)); int r=int(texelFetch(g,q,0).r*255.+.5); int f=-1; for(int z=0;z<m;z++) if(id[z]==r){ f=z; break; } if(f<0){ f=m; id[m]=r; ws[m]=0.; m++; } ws[f]+=e; }
      float a=0.,b=0.; for(int i=0;i<m;i++){ if(ws[i]>a){ b=a; a=ws[i]; } else if(ws[i]>b) b=ws[i]; } gl_FragColor=vec4(clamp(SG*1.4142*erfinv(clamp((a-b)/max(a+b,1e-4),0.,.9999))/4.,0.,1.)); }`, { g: { value: this.grid }, pal: { value: this.pal }, n: { value: noiseTexture() }, sel: { value: 0 } }, this.reg);
    this.selFrag = kern + `void main(){ vec2 p=warp(vUv*MAP); ivec2 c=ivec2(floor(p)); float a=0.,t=0.; for(int j=-3;j<=3;j++) for(int i=-3;i<=3;i++){ ivec2 q=clamp(c+ivec2(i,j),ivec2(0),ivec2(${GW - 1},${GH - 1})); vec2 d=vec2(c+ivec2(i,j))+.5-p; float e=exp(-dot(d,d)/(2.*SG*SG)); t+=e; if(abs(texelFetch(g,q,0).r*255.-sel)<.5) a+=e; } float x=clamp(a/t*2.-1.,-.9999,.9999); gl_FragColor=vec4(.5+sign(x)*SG*1.4142*erfinv(abs(x))/8.); }`;
    this.u.uRegion.value = this.reg.texture; this.u.uSelTex.value = this.selT.texture;
    this.fow = new THREE.DataTexture(new Uint8Array(GW * GH * 2), GW, GH, THREE.RGFormat); this.fow.minFilter = this.fow.magFilter = THREE.LinearFilter; this.fow.unpackAlignment = 1; U.uFow.value = this.fow;
    this.sync(); this.refreshFog();
  }
  private selFrag: string;
  private bake(t: THREE.WebGLRenderTarget) {
    const d = this.pal.image.data as Uint8Array; d.fill(0); for (let i = 0; i < REGIONS.length; i++) { const o = this.owners[REGIONS[i].id]; const c = parseInt(FACTION[o].color.slice(1), 16); if (o !== 'wild') { d[i * 4] = c >> 16; d[i * 4 + 1] = (c >> 8) & 255; d[i * 4 + 2] = c & 255; } d[i * 4 + 3] = o === 'wild' ? 0 : FIDS.indexOf(o) + 1; }
    d[255 * 4 + 3] = 0; this.pal.needsUpdate = true; pass(this.r, this.frag, { g: { value: this.grid }, pal: { value: this.pal }, n: { value: noiseTexture() } }, t); this.version++;
  }
  /** snap to sim state */
  sync() { let ch = false; for (const r of REGIONS) { const o = this.sim.state.regions[r.id]?.owner ?? 'wild'; if (this.owners[r.id] !== o) { this.owners[r.id] = o; ch = true; } } if (ch) { this.bake(this.a); this.u.uTerr.value = this.a.texture; this.u.uTerrOld.value = this.a.texture; this.u.uRip.value.z = -1; } }
  /** repaint with a wave of colour spreading from the captured town */
  capture(region: string, to: FactionId, x: number, z: number) { this.owners[region] = to; this.bake(this.b);[this.a, this.b] = [this.b, this.a]; this.u.uTerr.value = this.a.texture; this.u.uTerrOld.value = this.b.texture; this.u.uRip.value.set(x, z, 0, 1); }
  select(id: string | null) { if (id === this.selId) return; this.selId = id; this.u.uSelOn.value = id ? 1 : 0; if (id) pass(this.r, this.selFrag, { g: { value: this.grid }, pal: { value: this.pal }, n: { value: noiseTexture() }, sel: { value: REGIONS.findIndex(r => r.id === id) } }, this.selT); }
  setReach(cells: Set<number> | null) { this.u.uReachOn.value = cells?.size ? 1 : 0; if (!cells) return; this.reach.fill(0); for (const c of cells) this.reach[c] = 255; const s = this.reach.slice(); for (let z = 1; z < GH - 1; z++) for (let x = 1; x < GW - 1; x++) { const k = z * GW + x; this.reach[k] = (s[k] * 4 + (s[k - 1] + s[k + 1] + s[k - GW] + s[k + GW]) * 2 + s[k - GW - 1] + s[k - GW + 1] + s[k + GW - 1] + s[k + GW + 1]) / 16; } this.reachDirty = true; }
  refreshFog() {
    const s = new Float32Array(GW * GH); for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) s[z * GW + x] = this.sim.visible(x + .5, z + .5) ? 1 : 0;
    for (let z = 0; z < GH; z++) for (let x = 0; x < GW; x++) { let a = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) a += s[Math.min(GH - 1, Math.max(0, z + j)) * GW + Math.min(GW - 1, Math.max(0, x + i))]; this.goal[z * GW + x] = a / 9; }
    if (this.first) { this.cur.set(this.goal); this.first = false; } this.settling = true;
  }
  update(dt: number) {
    if (this.u.uRip.value.w > 0) { this.u.uRip.value.z += dt * 9; if (this.u.uRip.value.z > 34) { this.u.uRip.value.set(0, 0, -1, 0); this.u.uTerrOld.value = this.u.uTerr.value; } }
    if (!this.settling && !this.reachDirty) return; const d = this.fow.image.data as Uint8Array, k = 1 - Math.exp(-3 * dt); let mv = 0;
    for (let i = 0; i < this.cur.length; i++) { const e = this.goal[i] - this.cur[i]; if (e) { this.cur[i] = Math.abs(e) < .01 ? this.goal[i] : this.cur[i] + e * k; mv = 1; } d[i * 2] = this.cur[i] * 255; d[i * 2 + 1] = this.reach[i]; }
    this.settling = !!mv; this.reachDirty = false; this.fow.needsUpdate = true;
  }
  dispose() { for (const t of [this.a, this.b, this.reg, this.selT, this.grid, this.pal, this.fow]) t.dispose(); }
}
