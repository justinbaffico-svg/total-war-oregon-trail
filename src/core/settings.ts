import { bus } from './bus';
export interface Settings { quality: 'low' | 'medium' | 'high' | 'ultra'; master: number; music: number; sfx: number; edgeScroll: boolean; battleSize: number /* unit scale .5|.75|1 */; reducedMotion: boolean; fastAI: boolean }
const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const def: Settings = { quality: touch ? 'low' : 'high', master: .7, music: .5, sfx: .8, edgeScroll: false, battleSize: touch ? .5 : 1, reducedMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches, fastAI: false };
let s = { ...def };
try { s = { ...def, ...JSON.parse(localStorage.getItem('twot.settings') ?? '{}') }; } catch { /* storage unavailable */ }
export const settings = s;
export function saveSettings(p: Partial<Settings>) { Object.assign(settings, p); try { localStorage.setItem('twot.settings', JSON.stringify(settings)); } catch { /* ignore */ } bus.emit('settings', undefined); }
export const isTouch = touch;
