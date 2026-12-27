import { h } from './common';
import { HM_H, HM_W, loadGeo, MAP_H, MAP_W, NAV_H, NAV_W, project, type Geo } from '@/core/geo';
import type { FactionId } from '@/core/types';
import { FACTION, PLAYABLE } from '@/data/factions';
import { REGION } from '@/data/regions';
let base = '', lines = '';
/** Poster-toned relief of the West from the same grids the campaign uses. Rendered once. */
export function reliefMap(g: Geo): string {
  if (base) return base; const W = NAV_W, H = NAV_H, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!, d = x.createImageData(W, H), hgt = (i: number, j: number) => g.height[Math.min(HM_H - 1, j * 2.5 | 0) * HM_W + Math.min(HM_W - 1, i * 2.5 | 0)];
  const pal: Record<number, number[]> = { 2: [226, 206, 152], 3: [233, 207, 158], 4: [168, 176, 118], 5: [205, 180, 125], 6: [190, 158, 116], 7: [238, 230, 210] };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = (j * W + i) * 4, t = g.nav[j * W + i], T = t & 15; let r: number[]; if (T < 2) r = T ? [104, 154, 168] : [124, 172, 184]; else { const s = Math.max(-1, Math.min(1, (hgt(i, j) - hgt(i + 1, j + 1)) / -340)), f = 1 - s * -.34; r = (t & 16 ? [116, 160, 170] : pal[T] ?? pal[2]).map(v => v * (.86 + .14 * f + s * .2)); } d.data[k] = r[0]; d.data[k + 1] = r[1]; d.data[k + 2] = r[2]; d.data[k + 3] = 255; }
  x.putImageData(d, 0, 0); return base = c.toDataURL('image/png');
}
export const borderPath = (g: Geo) => lines ||= g.vec.states.map(s => 'M' + s.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')).join('');
/** Trailhead locator map: state lines, home regions, capital, everyone else's capital as a dot. */
export function locator(f: FactionId): HTMLElement {
  const F = FACTION[f], el = h('div.locator'), draw = (img: string, d: string) => { const c = project(REGION[F.capital].lat, REGION[F.capital].lon), left = c.x > 160;
    el.innerHTML = `<svg viewBox="0 0 ${MAP_W} ${MAP_H}" role="img" aria-label="${F.name} starts in ${REGION[F.capital].name}"><rect width="${MAP_W}" height="${MAP_H}" fill="#8fb7c4"/>${img ? `<image href="${img}" width="${MAP_W}" height="${MAP_H}" preserveAspectRatio="none"/>` : ''}<path d="${d}" fill="none" stroke="#6b4a28" stroke-opacity=".65" stroke-width=".9" stroke-dasharray="3 1.500"/>
    ${PLAYABLE.filter(p => p.id !== f).map(p => { const q = project(REGION[p.capital].lat, REGION[p.capital].lon); return `<circle cx="${q.x}" cy="${q.z}" r="3" fill="${p.color}" stroke="#21160e" stroke-width=".7"/>`; }).join('')}
    ${F.startRegions.map(r => { const q = project(REGION[r].lat, REGION[r].lon); return `<circle cx="${q.x}" cy="${q.z}" r="13" fill="${F.color}" opacity=".42"/>`; }).join('')}
    <path d="M${c.x} ${c.z}c-8-9-9-13-9-16a9 9 0 0 1 18 0c0 3-1 7-9 16Z" fill="${F.color}" stroke="#21160e" stroke-width="1.6"/><circle cx="${c.x}" cy="${c.z - 16}" r="3.400" fill="#fff6de"/>
    <text x="${c.x + (left ? -12 : 12)}" y="${c.z - 11}" text-anchor="${left ? 'end' : 'start'}" font-family="National Park" font-weight="800" font-size="14" fill="#21160e" stroke="#e8d8b0" stroke-width="3.500" paint-order="stroke">${REGION[F.capital].name}</text></svg>`; };
  draw(base, lines); if (!base) loadGeo().then(g => draw(reliefMap(g), borderPath(g))).catch(() => { /* plain map */ }); return el;
}
