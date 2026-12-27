import '@fontsource/national-park/500.css'; import '@fontsource/national-park/700.css'; import '@fontsource/national-park/800.css';
import '@fontsource/overpass/400.css'; import '@fontsource/overpass/600.css';
import { FACTIONS } from '@/data/factions';
import type { FactionId } from '@/core/types';
import { ICON_NAMES, crestSVG, icon, portraitSVG, posterSVG, sceneSVG, type Mood } from '@/portraits';
// ?s=posters|poster:deseret|crests|icons|ports|ports:chaz|leaders|moods|scenes  &small
const q = new URLSearchParams(location.search), s = q.get('s') ?? 'all', [sec, arg] = s.split(':'), main = document.querySelector('main')!;
document.querySelector('nav')!.innerHTML = ['all', 'posters', 'leaders', 'ports', 'moods', 'crests', 'icons', 'scenes'].map(x => `<a href="?s=${x}">${x}</a>`).join('');
const ids = FACTIONS.map(f => f.id), add = (cls: string, html: string[], cols?: number) => { const d = document.createElement('div'); d.className = 'g ' + cls; if (cols) d.style.gridTemplateColumns = `repeat(${cols},1fr)`; d.innerHTML = html.map(x => `<div>${x}</div>`).join(''); main.append(d); };
const on = (x: string) => sec === x || sec === 'all';
if (sec === 'poster') add('', (arg.split(',') as FactionId[]).map(posterSVG), arg.split(',').length);
if (on('posters')) add('posters', ids.map(posterSVG));
if (on('crests')) add('crests', ids.map(crestSVG));
if (on('icons')) add('icons', [...ICON_NAMES, 'nonsense'].map(n => icon(n) + n));
if (on('leaders')) add('', ids.map(f => portraitSVG({ seed: 1, faction: f, role: 'leader' })), 7);
if (on('ports')) add('ports', (arg ? arg.split(',') as FactionId[] : ids).flatMap(f => [portraitSVG({ seed: 1, faction: f, role: 'leader' }), ...[1, 2, 3, 4, 5, 6].map(n => portraitSVG({ seed: n * 7919 + 13, faction: f, role: 'general' })), portraitSVG({ seed: 5, faction: f, role: 'agent' }), portraitSVG({ seed: 77, faction: f, role: 'agent' })]), 9);
if (on('moods')) add('', ids.flatMap(f => (['calm', 'happy', 'angry', 'dead'] as Mood[]).map(m => portraitSVG({ seed: 1, faction: f, role: 'leader', mood: m }))), 12);
if (on('scenes')) add('scenes', ['mountains', 'river', 'desert', 'forest', 'snow', 'city', 'playa', 'camp', 'storm', 'fire', 'road', 'graveyard', 'raccoon', 'wagon', 'bridge', 'coast', 'casino', 'farm', 'goose', 'bear', 'gas', 'sasquatch', 'motel', 'ghosttown'].map(a => sceneSVG(a, 3) + a));
