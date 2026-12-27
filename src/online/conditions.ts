/** Where, when and under what sky. Read-only for guests. */
import { loadGeo, project, MAP_H, MAP_W } from '@/core/geo';
import type { AudioApi, Weather } from '@/core/types';
import { REGION, REGIONS } from '@/data/regions';
import { WEATHERS, type RoomOpts } from '@/net/shared';
import { h, ico, tip } from '@/ui/common';
import { BIOME, DIFFICULTY, WEATHER } from '@/ui/lore';
import { borderPath, reliefMap } from '@/ui/usmap';
import { HOURS, WALL_NAMES } from './parts';

export interface Conditions { el: HTMLElement; set(o: RoomOpts, editable: boolean): void }
export function conditions(c: { opts: RoomOpts; editable: boolean; audio: AudioApi; onChange: (p: Partial<RoomOpts>) => void; difficulty?: { get(): number; set(n: number): void }; note?: string }): Conditions {
  let o = c.opts, edit = c.editable; const at = new Map(REGIONS.map(r => [r.id, project(r.lat, r.lon)]));
  const change = (p: Partial<RoomOpts>) => { if (!edit) return; c.audio.sfx('click'); o = { ...o, ...p }; draw(); c.onChange(p); };
  const map = h('div.cn-map', { role: 'group', 'aria-label': 'Choose the battlefield on the map' }), name = h('b'), blurb = h('p.t-soft'), body = h('div.cn-rows');
  let img = '', lines = ''; loadGeo().then(g => { img = reliefMap(g); lines = borderPath(g); draw(); }).catch(() => { /* dots alone will do */ });
  map.addEventListener('click', e => { if (!edit) return; const r = map.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * MAP_W, z = (e.clientY - r.top) / r.height * MAP_H; let best = o.region, d = 1e9; for (const [id, p] of at) { const q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < d) { d = q; best = id; } } if (best !== o.region) change({ region: best }); });
  const seg = <T,>(label: string, opts: [T, string, string?, string?][], cur: T, set: (v: T) => void) => h('div.cn-row', null, h('span.cn-l', null, label), edit ? h('div.seg', { role: 'group', 'aria-label': label }, opts.map(([v, t, i, tt]) => { const b = h('button', { type: 'button', 'aria-pressed': String(v === cur), 'aria-label': i ? t : null, onclick: () => set(v) }, i ? ico(i) : t); return i || tt ? tip(b, tt ?? t) : b; })) : h('b', null, opts.find(x => x[0] === cur)?.[1] ?? ''));
  const select = h('select.field', { 'aria-label': 'Battlefield', onchange: () => change({ region: (select as HTMLSelectElement).value }) }, [...REGIONS].sort((a, b) => a.name.localeCompare(b.name)).map(r => h('option', { value: r.id }, `${r.name}, ${r.state}`))) as HTMLSelectElement;
  function draw() {
    const r = REGION[o.region], p = at.get(o.region)!, left = p.x > 165;
    map.innerHTML = `<svg viewBox="0 0 ${MAP_W} ${MAP_H}" aria-hidden="true"><rect width="${MAP_W}" height="${MAP_H}" fill="#8fb7c4"/>${img ? `<image href="${img}" width="${MAP_W}" height="${MAP_H}" preserveAspectRatio="none"/>` : ''}<path d="${lines}" fill="none" stroke="#6b4a28" stroke-opacity=".6" stroke-width=".9" stroke-dasharray="3 1.500"/>${[...at].map(([id, q]) => id === o.region ? '' : `<circle cx="${q.x}" cy="${q.z}" r="2.600" fill="#f6ecd2" stroke="#21160e" stroke-width=".9"/>`).join('')}<path d="M${p.x} ${p.z}c-8-9-9-13-9-16a9 9 0 0 1 18 0c0 3-1 7-9 16Z" fill="#e8740c" stroke="#21160e" stroke-width="1.500"/><circle cx="${p.x}" cy="${p.z - 16}" r="3.300" fill="#fff6de"/><text x="${p.x + (left ? -12 : 12)}" y="${p.z - 11}" text-anchor="${left ? 'end' : 'start'}" font-family="National Park" font-weight="800" font-size="13" fill="#21160e" stroke="#e8d8b0" stroke-width="3.500" paint-order="stroke">${r.name}</text></svg>`;
    map.classList.toggle('ro', !edit); select.value = o.region; select.hidden = !edit; name.textContent = `${r.name}, ${r.state}`; name.hidden = edit; blurb.textContent = `${BIOME[r.biome] ?? r.biome}. ${r.blurb}`;
    const hour = h('input', { type: 'range', min: 0, max: 23, step: 1, value: o.hour, style: `--fill:${o.hour / 23 * 100}%`, 'aria-label': 'Time of day', oninput: () => { hourOut.textContent = HOURS(+(hour as HTMLInputElement).value); hour.style.setProperty('--fill', +(hour as HTMLInputElement).value / 23 * 100 + '%'); }, onchange: () => change({ hour: +(hour as HTMLInputElement).value }) }), hourOut = h('b.num', null, HOURS(o.hour));
    body.replaceChildren(
      seg('Battle', [['field', 'Open field'], ['siege', 'Siege']], o.mode, v => change({ mode: v as RoomOpts['mode'] })),
      ...(o.mode === 'siege' ? [seg('Walls', WALL_NAMES.map((n, i) => [i, n] as [number, string]), o.walls, v => change({ walls: v as RoomOpts['walls'] }))] : []),
      seg('Weather', WEATHERS.map(w => [w, WEATHER[w].name, WEATHER[w].icon, `${WEATHER[w].name}. ${WEATHER[w].text}`] as [Weather, string, string, string]), o.weather, v => change({ weather: v })),
      h('div.cn-row', null, h('span.cn-l', null, 'Time'), edit ? h('div.cn-hour', null, hour, hourOut) : h('b', null, HOURS(o.hour))),
      seg('Budget', [[3000, '3,000'], [6000, '6,000'], [9000, '9,000'], [12000, '12,000']], o.budget, v => change({ budget: v })),
      seg('Unit size', [[.5, 'Half'], [.75, 'Most'], [1, 'All']], o.scale, v => change({ scale: v })),
      ...(c.difficulty ? [h('div.cn-row', null, h('span.cn-l', null, 'Rival'), h('div.seg', { role: 'group', 'aria-label': 'Difficulty' }, DIFFICULTY.map((d, i) => tip(h('button', { type: 'button', 'aria-pressed': String(c.difficulty!.get() === i), onclick: () => { c.audio.sfx('click'); c.difficulty!.set(i); draw(); } }, ['Easy', 'Normal', 'Hard', 'Donner'][i]), `${d.name}. ${d.text}`))))] : []));
  }
  const el = h('div.cn', null, map, h('div.cn-where', null, select, name, blurb), body, c.note ? h('p.cn-note.t-soft', null, c.note) : null); draw();
  return { el, set(n, e) { const same = JSON.stringify(n) === JSON.stringify(o) && e === edit; o = n; edit = e; if (!same) draw(); } };
}
