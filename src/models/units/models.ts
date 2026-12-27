/** ModelSpec -> { near + far geometry, baked clips }. Everything cached by content. */
import * as THREE from 'three';
import type { ModelSpec } from '@/core/types';
import { Builder } from './build';
import { HN, bake, type Baked, type ClipSet } from './rig';
import { buildBody, look } from './human';
import { offhand, weapon, weaponInfo } from './gear';
import { emitHuman, humanClips, type HumanCtx } from './motion';
import { mountFor } from './mounts';
import { machineFor } from './machines';
import { creatureFor } from './creatures';
export interface Built { hi: THREE.BufferGeometry; mid: THREE.BufferGeometry; lo: THREE.BufferGeometry; baked: Baked; height: number; radius: number; scale: number; /** ± size variation */ vary: number; triHi: number; triMid: number; triLo: number; key: string; /** first crew bone (skin/hair variety per crew member) */ crew: number }
/** any non-plain-human archetype implements this */
export interface Archetype { key: string; bones: number; clips: () => ClipSet; build: (b: Builder) => void; scale?: number; vary?: number; height?: number; radius?: number; aoScale?: number; farMin?: number; farTol?: number }
const cache = new Map<string, Built>();
export function humanCtx(m: ModelSpec): HumanCtx {
  const w = weaponInfo(m), o = m.offhand ?? 'none', g = m.girth ?? 0;
  return { wc: w.wc, g2: w.g2, two: w.two, off: o === 'none' || o === 'beer' && w.two ? 'none' : ['torch', 'lantern', 'beer'].includes(o) ? 'item' : o === 'umbrella' ? 'brolly' : 'shield', glide: m.mount === 'skates' ? 'skates' : m.mount === 'skis' ? 'skis' : undefined, girth: g, w: g, back: !['none', 'cape', undefined].includes(m.back), cape: m.back === 'cape', skirt: m.bottom === 'prairie', long: ['golfclub', 'umbrella', 'skipole', 'hockey', 'cue', 'shovel', 'axe', 'hammer'].includes(m.weapon ?? '') && !w.two };
}
function humanArch(m: ModelSpec): Archetype {
  const c = humanCtx(m), mt = mountFor(m); if (mt) c.mount = mt.rig;
  const key = ['h', c.wc, c.g2, c.two, c.off, c.glide, mt?.rig.key, c.girth, c.back, c.long, c.cape, c.skirt].join('|');
  return { key, bones: mt ? HN + mt.rig.bones : HN, clips: () => humanClips(c)(emitHuman(0)), vary: .06, height: mt ? mt.height : undefined, radius: mt?.radius, build: b => { const L = look(b, m); buildBody(L); weapon(L); offhand(L); mt?.build(b, HN); } };
}
export function getModel(m: ModelSpec): Built {
  const key = JSON.stringify(m), hit = cache.get(key); if (hit) return hit;
  const a: Archetype = m.kind === 'human' ? humanArch(m) : m.kind === 'creature' ? creatureFor(m) : machineFor(m), baked = bake(a.key, a.bones, a.clips), hi = new Builder(0), md = new Builder(1), lo = new Builder(2); if (a.farMin) { lo.minSize = a.farMin; md.minSize = a.farMin * .55; } if (a.farTol) { lo.tol = a.farTol; md.tol = a.farTol * .5; } a.build(hi); a.build(md); a.build(lo);
  const gh = hi.finish(baked.rest, a.aoScale), gm = md.finish(baked.rest, a.aoScale), gl = lo.finish(baked.rest, a.aoScale), bb = gh.boundingBox!, sc = (m.scale ?? 1) * (a.scale ?? 1);
  const r: Built = { hi: gh, mid: gm, lo: gl, baked, height: (a.height ?? (m.kind === 'human' ? 1.8 : bb.max.y)) * sc, radius: (a.radius ?? (m.kind === 'human' ? .45 : Math.max(bb.max.x, -bb.min.x, bb.max.z, -bb.min.z))) * sc, scale: sc, vary: a.vary ?? .04, triHi: hi.tris, triMid: md.tris, triLo: lo.tris, key, crew: m.kind === 'vehicle' || m.kind === 'engine' ? 8 : 0 }; cache.set(key, r); return r;
}
