/**
 * Deterministic battlefield generator. Pure TS, no DOM / three.
 * Metres, origin at centre. Attacker (side 0) deploys at -z, defender at +z.
 *
 * Wall ring convention: segments run so that the OUTWARD normal of a segment a->b is
 * (dz, -dx) / len with d = b - a. Short segments flagged `tower` are towers, `gate` segments sit on a road.
 * `field.walls` is empty for unwalled towns. Water surface (river and sea) is a single plane at `waterY`.
 */
import type { ArchStyle, BattleField, BattleSetup, Biome, PropKind, Rect, StructureKind, TreeKind, WallSeg } from '@/core/types';
import { RNG, hash } from '@/core/rng';
import { clamp, lerp, makeNoise, smooth } from '@/core/math';

export const FIELD_SIZE = 700, FIELD_GRID = 257;
/** cost grid: 2 m cells */
export const COST_CELL = 2, COST_N = FIELD_SIZE / COST_CELL;
export const WALL_HEIGHT = [0, 1.4, 4, 9] as const;
const WALL_HP = [0, 350, 1500, 2600] as const;
const HALF = FIELD_SIZE / 2;

interface Town { x: number; z0: number; z1: number; hw: number; cz: number; chamfer: number }

const TREES: Record<Biome, { kinds: [TreeKind, number][]; clumps: number; per: number; spread: number; scatter: number }> = {
  rainforest: { kinds: [['fir', 6], ['redwood', 3], ['dead', 1], ['rock', .5]], clumps: 26, per: 20, spread: 24, scatter: 60 },
  forest: { kinds: [['pine', 5], ['fir', 3], ['aspen', 2], ['rock', .6]], clumps: 20, per: 18, spread: 24, scatter: 50 },
  alpine: { kinds: [['fir', 5], ['aspen', 3], ['pine', 2], ['rock', 2]], clumps: 18, per: 15, spread: 22, scatter: 70 },
  plains: { kinds: [['oak', 3], ['sage', 5], ['rock', .5]], clumps: 6, per: 9, spread: 18, scatter: 60 },
  farmland: { kinds: [['oak', 5], ['aspen', 1], ['dead', 1]], clumps: 9, per: 8, spread: 16, scatter: 25 },
  coast: { kinds: [['oak', 2], ['palm', 4], ['pine', 1], ['rock', 1]], clumps: 9, per: 9, spread: 20, scatter: 45 },
  desert: { kinds: [['cactus', 5], ['joshua', 4], ['sage', 6], ['rock', 2]], clumps: 9, per: 10, spread: 34, scatter: 90 },
  redrock: { kinds: [['redrock', 3], ['sage', 6], ['dead', 1], ['pine', 1]], clumps: 9, per: 9, spread: 30, scatter: 90 },
  sagebrush: { kinds: [['sage', 9], ['pine', 1], ['dead', 1], ['rock', 1]], clumps: 12, per: 13, spread: 32, scatter: 120 },
  playa: { kinds: [['dead', 1]], clumps: 0, per: 0, spread: 0, scatter: 3 },
};
/** kinds that make a forest (slow going). The rest is decoration or solid rock. */
const FOREST = new Set<TreeKind>(['fir', 'redwood', 'pine', 'aspen', 'oak']);
const PROP_R: Partial<Record<PropKind, number>> = { car: 2.2, bus: 5, rv: 3.6, billboard: 3, sign_highway: 2, wagon: 2, cart: 1.4, portapotty: .8, trampoline: 1.8, tent: 2, hay: 1.1, couch: 1.1, powerline: .4, fence: 2, barricade: 1.4 };
const SOLID = new Set<PropKind>(['car', 'bus', 'rv', 'wagon']);
const BIOME_PROPS: Record<Biome, PropKind[]> = {
  rainforest: ['tent', 'cooler', 'sign_trail', 'barrel', 'tombstone', 'crate'], forest: ['tent', 'cooler', 'sign_trail', 'wagon', 'crate', 'tombstone'],
  plains: ['wagon', 'hay', 'fence', 'tombstone', 'barrel', 'sign_trail'], farmland: ['hay', 'hay', 'fence', 'fence', 'wagon', 'mailbox', 'crate'],
  desert: ['tombstone', 'barrel', 'wagon', 'sign_trail', 'couch', 'portapotty'], redrock: ['tent', 'sign_trail', 'cooler', 'barrel', 'wagon', 'tombstone'],
  alpine: ['sign_trail', 'tent', 'cooler', 'crate', 'barrel', 'tombstone'], playa: ['portapotty', 'portapotty', 'tent', 'couch', 'cart', 'barrel', 'cooler', 'trampoline', 'flamingo'],
  coast: ['cooler', 'tent', 'couch', 'barrel', 'grill', 'trampoline'], sagebrush: ['wagon', 'tombstone', 'fence', 'barrel', 'sign_trail', 'couch'],
};
const HOUSES: Record<ArchStyle, { kinds: [StructureKind, number][]; h: [number, number] }> = {
  beehive: { kinds: [['house', 6], ['shop', 2], ['hall', 2]], h: [6, 12] }, autonomous: { kinds: [['shop', 4], ['house', 3], ['tent', 3], ['tower', 1]], h: [5, 13] },
  suburb: { kinds: [['house', 9], ['shop', 1]], h: [6, 8] }, timber: { kinds: [['shop', 4], ['house', 4], ['hall', 1]], h: [6, 12] },
  glass: { kinds: [['tower', 4], ['shop', 3], ['hall', 2]], h: [8, 30] }, ranch: { kinds: [['house', 4], ['barn', 4], ['shop', 2]], h: [5, 9] },
  alpine: { kinds: [['house', 6], ['shop', 3], ['hall', 1]], h: [7, 13] }, casino: { kinds: [['tower', 3], ['shop', 4], ['hall', 3]], h: [8, 28] },
  farm: { kinds: [['barn', 4], ['house', 5], ['shop', 1]], h: [5, 10] }, backwoods: { kinds: [['house', 5], ['barn', 2], ['ruin', 2]], h: [4, 7] },
  playa: { kinds: [['tent', 8], ['hall', 1], ['shop', 1]], h: [3, 7] }, ruin: { kinds: [['ruin', 7], ['house', 2], ['shop', 2]], h: [4, 9] },
};

export function makeField(setup: BattleSetup): BattleField {
  const seed = (setup.seed ^ hash(setup.region + setup.biome)) >>> 0, rng = new RNG(seed), noise = makeNoise(seed & 0xffff), biome = setup.biome, siege = setup.siege;
  const N = FIELD_GRID, step = FIELD_SIZE / (N - 1), heights = new Float32Array(N * N);
  const side = rng.chance(.5) ? 1 : -1, swing = rng.range(10, 34), phase = rng.range(0, 6.28), rx0 = siege ? 0 : rng.range(-50, 50);

  /* ── town outline ── */
  let town: Town | null = null;
  if (siege) { const s = siege.size, hw = 78 + s * 16, z0 = 30, z1 = z0 + 150 + s * 24; town = { x: 0, z0, z1, hw, cz: z0 + (z1 - z0) * .56, chamfer: 34 }; }
  const townDist = (x: number, z: number) => { // <0 inside
    if (!town) return 1e9; const dx = Math.abs(x - town.x) - town.hw, dz = Math.max(town.z0 - z, z - town.z1), c = (dx + dz + town.chamfer) * .7071;
    return Math.max(dx, dz, c);
  };

  /* ── roads ── */
  const roadX = (z: number) => { const x = rx0 + Math.sin(z / 115 + phase) * swing; return town ? lerp(x, 0, smooth(-130, -30, z)) : x; };
  const roads: { x: number; z: number }[][] = [], main: { x: number; z: number }[] = [];
  const mainEnd = town ? town.cz - 14 : HALF; for (let z = -HALF; z < mainEnd; z += 14) main.push({ x: roadX(z), z }); main.push({ x: roadX(mainEnd), z: mainEnd }); roads.push(main);
  let gate2: { x: number; z: number } | null = null;
  if (town && siege!.size >= 3) { gate2 = { x: side * town.hw, z: town.cz }; const r: { x: number; z: number }[] = []; for (let x = 14; x <= HALF; x += 16) r.push({ x: side * x, z: town.cz + Math.max(0, x - town.hw - 20) * .12 }); roads.push(r); }
  else if (!town && rng.chance(.45)) { const z0 = rng.range(150, 220) * (rng.chance(.5) ? 1 : -1), r: { x: number; z: number }[] = []; for (let x = -HALF; x <= HALF; x += 20) r.push({ x, z: z0 + Math.sin(x / 90) * 12 }); roads.push(r); }
  const roadDist = (x: number, z: number) => { let b = 1e9; for (const r of roads) for (let i = 1; i < r.length; i++) { const a = r[i - 1], c = r[i], dx = c.x - a.x, dz = c.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)), ex = a.x + dx * t - x, ez = a.z + dz * t - z, d = ex * ex + ez * ez; if (d < b) b = d; } return Math.sqrt(b); };

  /* ── river ── */
  const hasRiver = setup.river, rw = rng.range(18, 26), rz0 = town ? -88 : rng.range(-22, 10), ra = town ? 10 : rng.range(12, 26), rp = rng.range(0, 6.28);
  const riverZ = (x: number) => rz0 + Math.sin(x / 88 + rp) * ra + Math.sin(x / 41 + rp * 2) * ra * .22;
  let roadFord = roadX(rz0); for (let i = 0; i < 6; i++) roadFord = roadX(riverZ(roadFord));
  const fords = [roadFord, roadFord + rng.range(85, 125), roadFord - rng.range(85, 125), roadFord + 235, roadFord - 235];
  const fordAt = (x: number) => { let k = 0; for (let i = 0; i < fords.length; i++) { const d = Math.abs(x - fords[i]), hw = i === 0 ? 13 : 19; k = Math.max(k, 1 - smooth(hw, hw + 8, d)); } return k; };

  /* ── heights ── */
  const f = noise.fbm, base = (x: number, z: number): number => {
    switch (biome) {
      case 'alpine': { const c = Math.sin(z / 150 + phase) * 26, e = Math.abs(x - c); return f(x / 70, z / 70) * 13 + Math.pow(smooth(120, 360, e), 1.25) * 95 + f(x / 24 + 9, z / 24) * 2.5; }
      case 'redrock': { const t = f(x / 150 + 40, z / 150), m = smooth(95, 170, Math.abs(x - rx0 * .5)); return f(x / 90, z / 90) * 7 + m * (smooth(.47, .5, t) * 17 + smooth(.58, .605, t) * 15 + smooth(.67, .69, t) * 10); }
      case 'rainforest': return f(x / 95, z / 95) * 24 + f(x / 30, z / 30) * 2.5;
      case 'forest': return f(x / 105, z / 105) * 21 + f(x / 32, z / 32) * 2;
      case 'desert': { const d = f(x / 80 + z / 260, z / 170); return f(x / 160, z / 160) * 10 + (1 - Math.abs(d * 2 - 1)) * 5; }
      case 'sagebrush': return f(x / 130, z / 130) * 17;
      case 'coast': return f(x / 110, z / 110) * 12;
      case 'farmland': return f(x / 170, z / 170) * 8;
      case 'playa': return f(x / 200, z / 200) * .35;
      default: return f(x / 150, z / 150) * 13;
    }
  };
  let min = 1e9; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const h = base(i * step - HALF, j * step - HALF); heights[j * N + i] = h; if (h < min) min = h; }
  const lift = 1.4 - min; for (let k = 0; k < heights.length; k++) heights[k] += lift;
  const raw = (x: number, z: number) => { // bilinear
    const gx = clamp((x + HALF) / step, 0, N - 1.001), gz = clamp((z + HALF) / step, 0, N - 1.001), i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, o = j * N + i;
    return (heights[o] * (1 - u) + heights[o + 1] * u) * (1 - v) + (heights[o + N] * (1 - u) + heights[o + N + 1] * u) * v;
  };
  /* road grade: centreline heights, blurred */
  const grades = roads.map(r => { let g = r.map(p => raw(p.x, p.z)); for (let k = 0; k < 3; k++) g = g.map((h, i) => (g[Math.max(0, i - 1)] + h * 2 + g[Math.min(g.length - 1, i + 1)]) / 4); return g; });
  let townH = 0; if (town) { let s = 0, n = 0; for (let z = town.z0; z <= town.z1; z += 20) for (let x = -town.hw; x <= town.hw; x += 20) { s += raw(x, z); n++; } townH = s / n; if (biome === 'alpine') townH = Math.min(townH, 14); }
  const flat = new Float32Array(heights);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * step - HALF, z = j * step - HALF; let h = heights[j * N + i];
    let bd = 1e9, bh = h;
    for (let q = 0; q < roads.length; q++) { const r = roads[q], g = grades[q]; for (let k = 1; k < r.length; k++) { const a = r[k - 1], c = r[k]; if (Math.min(Math.abs(a.x - x), Math.abs(c.x - x)) > 34 || Math.min(Math.abs(a.z - z), Math.abs(c.z - z)) > 34) continue; const dx = c.x - a.x, dz = c.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)), d = Math.hypot(a.x + dx * t - x, a.z + dz * t - z); if (d < bd) { bd = d; bh = lerp(g[k - 1], g[k], t); } } }
    h = lerp(bh, h, smooth(5, 22, bd));
    if (town) h = lerp(townH, h, smooth(10, 62, townDist(x, z)));
    if (biome === 'coast') h = lerp(h, -5, smooth(225, 318, side * x + Math.sin(z / 60 + phase) * 10));
    if (hasRiver) {
      const d = Math.abs(z - riverZ(x)); h = lerp(1.1, h, smooth(rw * .5 + 2, rw * .5 + 58, d));
      if (d < rw * .5 + 5) { const deep = -2.2 * (1 - smooth(rw * .2, rw * .5 + 5, d)) , k = fordAt(x), road = 1 - smooth(9, 15, Math.abs(x - roadFord)), bed = lerp(deep + (1 - smooth(0, rw * .5 + 5, d)) * -.2 + smooth(rw * .3, rw * .5 + 5, d) * 1.1, lerp(-.35, 1.1, smooth(rw * .3, rw * .5 + 5, d)), k); h = lerp(bed, Math.max(bed, .3), road); }
    }
    flat[j * N + i] = h;
  }
  heights.set(flat);
  const waterY = hasRiver || biome === 'coast' ? 0 : null;
  const river = hasRiver ? Array.from({ length: 51 }, (_, i) => { const x = -HALF + i * 14; return { x, z: riverZ(x), w: rw, ford: fordAt(x) > .5 }; }) : null;

  /* ── walls ── */
  const walls: WallSeg[] = [], lvl = siege?.walls ?? 0;
  if (town && lvl > 0) {
    const { hw, z0, z1, chamfer: c } = town, H = WALL_HEIGHT[lvl], HP = WALL_HP[lvl];
    // outward normal (dz,-dx): walk front edge from -x... a->b with dx>0 gives normal -z.
    const P: [number, number][] = [[-hw + c, z0], [hw - c, z0], [hw, z0 + c], [hw, z1 - c], [hw - c, z1], [-hw + c, z1], [-hw, z1 - c], [-hw, z0 + c]];
    const T = lvl === 1 ? 0 : 8, G = 15;
    const add = (ax: number, az: number, bx: number, bz: number, gate: boolean, tower: boolean) => { const hp = Math.round(gate ? HP * .55 : tower ? HP * 1.7 : HP); walls.push({ id: walls.length, ax, az, bx, bz, height: tower ? H * 1.35 : H, hp, hpMax: hp, gate, tower, broken: false }); };
    const run = (ax: number, az: number, bx: number, bz: number) => { const L = Math.hypot(bx - ax, bz - az); if (L < 1) return; const n = Math.max(1, Math.round(L / 24)); for (let i = 0; i < n; i++) add(lerp(ax, bx, i / n), lerp(az, bz, i / n), lerp(ax, bx, (i + 1) / n), lerp(az, bz, (i + 1) / n), false, false); };
    for (let e = 0; e < 8; e++) {
      const a = P[e], b = P[(e + 1) % 8], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, at = (t: number): [number, number] => [a[0] + dx * t, a[1] + dz * t];
      let gt = -1; if (e === 0) gt = -a[0]; if (gate2 && (side > 0 ? e === 2 : e === 6)) gt = Math.abs(gate2.z - a[1]);
      if (T) { const q = at(T); add(a[0], a[1], q[0], q[1], false, true); } // corner tower
      if (gt < 0) { const s = at(T); run(s[0], s[1], b[0], b[1]); }
      else {
        const s = at(T), l0 = at(gt - G / 2 - T), l1 = at(gt - G / 2), r0 = at(gt + G / 2), r1 = at(gt + G / 2 + T);
        run(s[0], s[1], l0[0], l0[1]); if (T) add(l0[0], l0[1], l1[0], l1[1], false, true); add(l1[0], l1[1], r0[0], r0[1], true, false); if (T) add(r0[0], r0[1], r1[0], r1[1], false, true); run(r1[0], r1[1], b[0], b[1]);
      }
    }
  }

  /* ── structures ── */
  const structures: BattleField['structures'] = [];
  const build = (x: number, z: number, w: number, d: number, h: number, kind: StructureKind) => { structures.push({ x, z, r: Math.hypot(w, d) / 2, w, d, h, kind, seed: rng.int(0, 1e6) }); };
  let capture: BattleField['capture'] = null;
  if (town && siege) {
    capture = { x: 0, z: town.cz, r: 24 }; build(0, town.cz, 13, 13, siege.arch === 'glass' || siege.arch === 'casino' ? 46 : 30, 'landmark');
    const A = HOUSES[siege.arch], cw = 23, cd = 21, nx = Math.floor((town.hw - 16) / cw);
    for (let j = 0, z = town.z0 + 28; z < town.z1 - 16; z += cd, j++) for (let i = -nx; i <= nx; i++) {
      if (i === 0) continue; const x = i * cw - Math.sign(i) * 4; if (townDist(x, z) > -15) continue;
      if (Math.hypot(x, z - town.cz) < 42 || (gate2 && Math.abs(z - town.cz) < 15 && Math.sign(x) === side)) continue;
      if ((j % 3 === 2 && rng.chance(.6)) || rng.chance(.16 - siege.size * .02)) { if (rng.chance(.5)) continue; }
      const kind = rng.weighted(A.kinds, k => k[1])[0], big = kind === 'hall' || kind === 'barn', w = big ? rng.range(12, 15) : rng.range(8, 12), d = big ? rng.range(10, 12.5) : rng.range(7.5, 11);
      const h = kind === 'tower' ? rng.range((A.h[0] + A.h[1]) / 2, A.h[1]) : kind === 'tent' ? rng.range(3, 5) : rng.range(A.h[0], Math.min(A.h[1], A.h[0] + 6)); build(x + rng.range(-1.5, 1.5), z + rng.range(-1.5, 1.5), w, d, h, kind);
    }
    for (let k = 0; k < 5 + siege.size * 2; k++) { const x = rng.range(75, 210) * (rng.chance(.5) ? 1 : -1), z = rng.range(town.z0 - 75, town.z0 + 120); if (townDist(x, z) < 26 || roadDist(x, z) < 14 || (hasRiver && Math.abs(z - riverZ(x)) < rw + 10) || raw(x, z) < .5) continue; build(x, z, rng.range(8, 11), rng.range(7, 10), rng.range(5, 7), rng.weighted(A.kinds, q => q[1])[0] === 'tent' ? 'tent' : rng.chance(.3) ? 'ruin' : 'house'); }
  } else {
    const n = biome === 'farmland' ? 7 : biome === 'playa' ? 5 : biome === 'plains' ? 4 : biome === 'coast' ? 5 : 3, K: StructureKind[] = biome === 'farmland' ? ['barn', 'house', 'barn'] : biome === 'playa' ? ['tent', 'tent', 'tower'] : biome === 'plains' ? ['barn', 'house', 'ruin'] : ['ruin', 'house', 'shop'];
    for (let k = 0; k < n * 3 && structures.length < n; k++) { const z = rng.range(-240, 240), x = roadX(z) + rng.range(24, 200) * (rng.chance(.5) ? 1 : -1); if (Math.abs(x) > 300 || raw(x, z) < .8 || (hasRiver && Math.abs(z - riverZ(x)) < rw + 12) || Math.abs(raw(x + 6, z) - raw(x - 6, z)) > 2.5 || roadDist(x, z) < 15 || structures.some(s => Math.hypot(s.x - x, s.z - z) < 24)) continue; const kind = rng.pick(K); build(x, z, kind === 'tower' ? 5 : rng.range(8, 13), kind === 'tower' ? 5 : rng.range(8, 11), kind === 'tower' ? 14 : kind === 'tent' ? 4 : rng.range(5, 9), kind); }
  }
  const clear = (x: number, z: number, pad: number) => Math.abs(x) < HALF - 3 && Math.abs(z) < HALF - 3 && raw(x, z) > (waterY === null ? -99 : .45) && !structures.some(s => Math.abs(s.x - x) < s.w / 2 + pad && Math.abs(s.z - z) < s.d / 2 + pad);

  /* ── trees ── */
  const trees: BattleField['trees'] = [], T = TREES[biome];
  const plant = (x: number, z: number) => {
    if (!clear(x, z, 3) || roadDist(x, z) < 8 || townDist(x, z) < 12) return; if (Math.abs(raw(x + 3, z) - raw(x - 3, z)) + Math.abs(raw(x, z + 3) - raw(x, z - 3)) > 9) return;
    const kind = rng.weighted(T.kinds, k => k[1])[0], s = rng.range(.75, 1.3); if ((kind === 'rock' || kind === 'redrock') && Math.abs(x) < 110 && Math.abs(z) < 230 && rng.chance(.7)) return;
    trees.push({ x, z, s, r: kind === 'redwood' ? 1.3 * s : kind === 'rock' ? 1.5 * s : kind === 'redrock' ? 2.4 * s : kind === 'sage' ? .5 * s : .4 * s, kind });
  };
  for (let c = 0; c < T.clumps; c++) { // keep the middle of the field mostly open
    let x = rng.range(-HALF, HALF); const z = rng.range(-HALF, HALF); if (Math.abs(x) < 130 && Math.abs(z) < 240 && rng.chance(.72)) x = (130 + rng.range(0, 190)) * (x < 0 ? -1 : 1);
    const n = Math.round(T.per * rng.range(.6, 1.4)); for (let k = 0; k < n; k++) { const a = rng.range(0, 6.283), r = Math.sqrt(rng.next()) * T.spread * rng.range(.7, 1.2); plant(x + Math.sin(a) * r, z + Math.cos(a) * r); }
  }
  for (let k = 0; k < T.scatter; k++) plant(rng.range(-HALF, HALF), rng.range(-HALF, HALF));
  if (T.scatter > 10) for (let k = 0; k < 170; k++) { const a = rng.range(0, 6.283), r = rng.range(285, 345); plant(Math.sin(a) * r * 1.02, Math.cos(a) * r); }

  /* ── props ── */
  const props: BattleField['props'] = [];
  const put = (kind: PropKind, x: number, z: number, pad = 1.5, inTown = false) => { const r = PROP_R[kind] ?? .5; if (!clear(x, z, pad + r * .5) || (!inTown && townDist(x, z) < 6)) return; if (inTown && SOLID.has(kind) && Math.hypot(x, z - town!.cz) < 30) return; props.push({ x, z, r, kind, seed: rng.int(0, 1e6) }); };
  if (biome !== 'playa') {
    for (let z = -330; z < (town ? town.z0 - 24 : 330); z += rng.range(26, 62)) { const s = rng.chance(.5) ? 1 : -1; put(rng.weighted(['car', 'rv', 'bus'] as PropKind[], k => k === 'car' ? 7 : k === 'rv' ? 1.4 : .8), roadX(z) + s * rng.range(5.5, 9), z); }
    for (let z = -330; z < (town ? town.z0 - 20 : 330); z += 44) put('powerline', roadX(z) - 13 * side, z, 1);
    put('sign_highway', roadX(-120) + 9, -120); put('sign_highway', roadX(150) - 9, 150); for (let k = 0; k < 3; k++) { const z = rng.range(-300, 300); put('billboard', roadX(z) + side * rng.range(17, 24), z); }
    for (let z = -300; z < (town ? town.z0 - 25 : 300); z += rng.range(50, 110)) put(rng.pick(['cone', 'cone', 'barrel', 'cooler'] as PropKind[]), roadX(z) + rng.range(-4, 4), z);
  }
  for (let k = 0; k < (biome === 'playa' ? 54 : 26); k++) put(rng.pick(BIOME_PROPS[biome]), rng.range(-250, 250), rng.range(-300, 300), 2);
  for (const s of structures) { // yard clutter
    if (s.kind === 'landmark') continue; const suburb = siege?.arch === 'suburb' || (!siege && biome === 'farmland'), K: PropKind[] = suburb ? ['flamingo', 'flamingo', 'mailbox', 'grill', 'trampoline', 'fence'] : ['crate', 'barrel', 'couch', 'mailbox', 'grill', 'cart'];
    const n = rng.int(0, suburb ? 3 : 2); for (let k = 0; k < n; k++) put(rng.pick(K), s.x + (s.w / 2 + 1.5) * (rng.chance(.5) ? 1 : -1), s.z + rng.range(-s.d / 2, s.d / 2), .6, true);
  }
  if (!siege && biome === 'farmland') for (let q = 0; q < 3; q++) { const z = rng.range(-200, 200), x = rng.range(40, 170) * (rng.chance(.5) ? 1 : -1); for (let k = 0; k < 9; k++) put('fence', x + k * 4, z); }
  if (town && siege) {
    for (let z = town.z0 + 16; z < town.cz - 30; z += 24) { put('streetlight', -8, z, .3, true); put('streetlight', 8, z + 12, .3, true); }
    for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + .5; put(rng.pick(['streetlight', 'tombstone', 'couch', 'cart'] as PropKind[]), Math.sin(a) * 27, town.cz + Math.cos(a) * 27, .3, true); }
    for (let k = 0; k < 8; k++) put(rng.pick(['barricade', 'cone', 'barrel', 'portapotty'] as PropKind[]), rng.range(-45, 45), town.z0 - rng.range(14, 50), 1);
  }

  /* ── cost grid ── */
  const C = COST_N, cost = new Uint8Array(C * C), mark = (x0: number, z0: number, x1: number, z1: number, v: number) => { const i0 = Math.max(0, Math.floor((x0 + HALF) / COST_CELL)), i1 = Math.min(C - 1, Math.floor((x1 + HALF) / COST_CELL)), j0 = Math.max(0, Math.floor((z0 + HALF) / COST_CELL)), j1 = Math.min(C - 1, Math.floor((z1 + HALF) / COST_CELL)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (cost[j * C + i] < v) cost[j * C + i] = v; };
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
    const x = (i + .5) * COST_CELL - HALF, z = (j + .5) * COST_CELL - HALF, sx = (raw(x + 2, z) - raw(x - 2, z)) / 4, sz = (raw(x, z + 2) - raw(x, z - 2)) / 4, s = Math.hypot(sx, sz), h = raw(x, z);
    let c = s > 1.05 ? 2 : s > .5 ? 1 : 0; if (waterY !== null) { if (h < -1) c = 2; else if (h < .02) c = Math.max(c, 1); } if (i < 2 || j < 2 || i > C - 3 || j > C - 3) c = 2; cost[j * C + i] = c;
  }
  for (const t of trees) { if (FOREST.has(t.kind)) mark(t.x - 3, t.z - 3, t.x + 3, t.z + 3, 1); else if (t.kind === 'rock' || t.kind === 'redrock') mark(t.x - t.r * .6, t.z - t.r * .6, t.x + t.r * .6, t.z + t.r * .6, 2); }
  for (const s of structures) mark(s.x - s.w / 2, s.z - s.d / 2, s.x + s.w / 2, s.z + s.d / 2, 2);
  for (const p of props) if (SOLID.has(p.kind)) mark(p.x - .9, p.z - .9, p.x + .9, p.z + .9, 2);

  const deploy: [Rect, Rect] = town
    ? [{ x0: -180, z0: -285, x1: 180, z1: hasRiver ? -125 : -110 }, { x0: -town.hw + 10, z0: town.z0 + 6, x1: town.hw - 10, z1: town.z1 - 10 }]
    : [{ x0: -180, z0: -240, x1: 180, z1: -90 }, { x0: -180, z0: 90, x1: 180, z1: 240 }];
  return {
    size: FIELD_SIZE, grid: N, heights, heightAt: raw,
    costAt: (x, z) => { const i = ((x + HALF) / COST_CELL) | 0, j = ((z + HALF) / COST_CELL) | 0; return x < -HALF || z < -HALF || i >= C || j >= C ? 2 : cost[j * C + i]; },
    waterY, river, trees, structures, props, roads, walls, capture, deploy, seed,
  };
}
