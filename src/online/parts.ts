import type { FactionId } from '@/core/types';
import { crest, h, type Kid } from '@/ui/common';
import { FACTION } from '@/data/factions';
import type { RoomOpts } from '@/net/shared';

/** Interstate at night, flat poster shapes. One shared backdrop for every online and custom-battle screen. */
const STARS = Array.from({ length: 70 }, (_, i) => { const a = Math.imul(i + 3, 2654435761) >>> 0, b = Math.imul(i + 11, 1597334677) >>> 0; return `<circle cx="${a % 1600}" cy="${b % 380}" r="${1 + (a >>> 9) % 3 * .6}" opacity="${.35 + (b >>> 7) % 6 * .1}"/>`; }).join('');
export const nightRoad = () => h('div.onl-bg', { 'aria-hidden': 'true', html: `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice"><defs><linearGradient id="nr-road" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#4a3650"/><stop offset="1" stop-color="#241a2b"/></linearGradient></defs>
<rect width="1600" height="900" fill="#1b1a3d"/><path d="M0 190h1600v710H0z" fill="#292352"/><path d="M0 330h1600v570H0z" fill="#46305f"/><path d="M0 430h1600v470H0z" fill="#75405f"/><path d="M0 505h1600v395H0z" fill="#ad5a55"/><path d="M0 560h1600v340H0z" fill="#dc8a55"/>
<g fill="#f6ecd2">${STARS}</g><circle cx="1395" cy="452" r="190" fill="#f6ecd2" opacity=".06"/><circle cx="1395" cy="452" r="135" fill="#f6ecd2" opacity=".09"/><circle cx="1395" cy="452" r="84" fill="#f4e3b4"/><path transform="translate(155 152)" d="M1212 262a14 14 0 1 0 .1 0M1262 318a20 20 0 1 0 .1 0M1254 250a8 8 0 1 0 .1 0" fill="#e2c98e"/>
<path d="M0 520h70l22-70h176l26 70h120l14 34h170l30-120 18-16h132l22 20 34 100h130l24 34h180l20-64h150l18 30h110l24-58h110v220H0z" fill="#54305a"/><path d="M0 592l120-34h170l60 26 170-18 120 22h330l150-34 150 22 130-24 200 30v130H0z" fill="#3a2349"/>
<path d="M0 628c300-26 520-22 800-14s560-16 800 8v278H0z" fill="#2b1c33"/><path d="M784 616h32l520 284H264z" fill="url(#nr-road)"/><path d="M780 616h4L282 900h-34zM816 616h4l532 284h-34z" fill="#e8b23a" opacity=".8"/><path d="M798.500 628h3l1 14h-5zM797 654h6l2 24h-10zM794 694h12l4 38h-20zM789 756h22l7 62h-36zM780 842h40l7 58h-54z" fill="#f2e6c9" opacity=".85"/>
<g fill="#ffd977"><path d="M772 611h5v4h-5zM762 610h4v4h-4zM704 612h3v3h-3zM690 610h3v3h-3zM676 612h3v3h-3zM902 611h3v3h-3zM920 612h3v3h-3zM946 610h3v3h-3z"/><circle cx="806" cy="620" r="2.500" fill="#fff6de"/><circle cx="812" cy="620" r="2.500" fill="#fff6de"/></g>
<g fill="none" stroke="#1c1224" stroke-linecap="round" stroke-linejoin="round"><path d="M150 930V690M150 812h-46v-62M150 772h42v-52" stroke-width="30"/><path d="M1452 930V742M1452 846h40v-52M1452 818h-34v-40" stroke-width="24"/><path d="M262 930v-92M262 884h-19v-26" stroke-width="13"/></g></svg>` });

/** Room code as the licence plate it deserves. */
export const plate = (code: string, note: string, onclick?: () => void) => h(onclick ? 'button.lplate' : 'div.lplate', { type: onclick ? 'button' : null, onclick, 'aria-label': `Room code ${[...code].join(' ')}. ${note}` }, h('span.lplate-top', null, 'Oregon Trail'), h('span.lplate-code', null, code), h('span.lplate-bot', null, note));
export const ratingShield = (elo: number, cls = '') => h('span.shield', { class: cls, 'aria-label': `Rating ${elo}`, role: 'img' }, h('span.shield-crown', null, 'Rating'), h('span.shield-num', null, elo));
export const fc = (f: FactionId) => { const F = FACTION[f]; return `--fc:${F.color};--fc2:${F.color2};--fa:${F.accent}`; };
export const crestBox = (f: FactionId, cls = '') => h('span.cbox', { class: cls }, crest(f));
/** amber variable-message sign */
export const vms = () => { const el = h('div.vms', { role: 'status', 'aria-live': 'polite' }, h('div.vms-in')); return { el, set(...lines: string[]) { const t = lines.join('|'); if (el.dataset.t === t) return; el.dataset.t = t; el.firstElementChild!.replaceChildren(...lines.map(l => h('span', null, l))); } }; };
export const screen = (cls: string, ...kids: Kid[]) => h('div.onl', { class: cls }, nightRoad(), ...kids);

export const WALL_NAMES = ['No walls', 'Fence', 'Wall', 'Big wall'];
export const HOURS = (n: number) => `${(n + 11) % 12 + 1} ${n < 12 ? 'AM' : 'PM'}`;
export const describeOpts = (o: RoomOpts) => o.mode === 'siege' ? `Siege, ${WALL_NAMES[o.walls].toLowerCase()}` : 'Open field';
export async function copyText(t: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* fall through to the old way */ }
  try { const a = h('textarea', { style: 'position:fixed;opacity:0' }) as HTMLTextAreaElement; a.value = t; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch { return false; }
}
