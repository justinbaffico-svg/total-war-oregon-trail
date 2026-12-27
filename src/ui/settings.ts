import { isTouch, saveSettings, settings, type Settings } from '@/core/settings';
import { board, h, type Kid } from './common';

const seg = <T,>(opts: [T, string][], get: () => T, set: (v: T) => void, label: string) => { const w = h('div.seg', { role: 'group', 'aria-label': label }), draw = () => w.replaceChildren(...opts.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(get() === v), onclick: () => { set(v); draw(); } }, t))); draw(); return w; };
const range = (k: 'master' | 'music' | 'sfx', label: string) => { const out = h('b.num'), i = h('input', { type: 'range', min: 0, max: 100, value: Math.round(settings[k] * 100), 'aria-label': label, oninput: () => { const v = +(i as HTMLInputElement).value; saveSettings({ [k]: v / 100 } as Partial<Settings>); up(); } }) as HTMLInputElement, up = () => { out.textContent = i.value; i.style.setProperty('--fill', i.value + '%'); }; up(); return h('div.set-range', null, i, out); };
const row = (label: string, hint: string | null, control: Kid) => h('div.set-row', null, h('div', null, h('b', null, label), hint ? h('p.t-soft', null, hint) : null), h('div.set-ctl', null, control));
const onoff = (k: 'edgeScroll' | 'reducedMotion' | 'fastAI', label: string) => seg<boolean>([[true, 'On'], [false, 'Off']], () => settings[k], v => saveSettings({ [k]: v }), label);
export function settingsBody(): HTMLElement {
  return h('div.set', null,
    h('h3.t-head', null, 'Sound'), row('Everything', null, range('master', 'Master volume')), row('Music', null, range('music', 'Music volume')), row('Effects', null, range('sfx', 'Effects volume')),
    h('h3.t-head', null, 'Picture'), row('Quality', 'Lower this if the map stutters. Some changes apply on the next map or battle.', seg<Settings['quality']>([['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], () => settings.quality, v => saveSettings({ quality: v }), 'Quality')),
    row('Soldiers per unit', 'Changes how many people you see, not who wins.', seg<number>([[.5, 'Half'], [.75, 'Most'], [1, 'All']], () => settings.battleSize, v => saveSettings({ battleSize: v }), 'Soldiers per unit')),
    row('Reduce motion', 'Turns off camera sweeps and sign animations.', onoff('reducedMotion', 'Reduce motion')),
    h('h3.t-head', null, 'Play'), row('Skip rival moves', 'Rival turns resolve without following their armies.', onoff('fastAI', 'Skip rival moves')), isTouch ? null : row('Edge scrolling', 'Push the map by moving the pointer to the screen edge.', onoff('edgeScroll', 'Edge scrolling')));
}
export function showSettings(root: HTMLElement) { return board(root, { title: 'Settings', icon: 'settings', cls: 'mid', body: settingsBody(), modal: true }); }
