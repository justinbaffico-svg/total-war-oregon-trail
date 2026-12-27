import { h } from '@/core/dom';
import { bus } from '@/core/bus';
import { hash } from '@/core/rng';
import { settings } from '@/core/settings';
import type { AudioApi, Character, FactionId, Mods, UnitDef } from '@/core/types';
import { FACTION } from '@/data/factions';
import { crestSVG, icon as iconSVG, portraitSVG, posterSVG } from '@/portraits';
import { renderUnitIcon } from '@/models/units';
import { ABILITY, CAT, modLines, TRAIT } from './lore';

export { h, fmt, sign, clear } from '@/core/dom';
export type Kid = Parameters<typeof h>[2];

export const wait = (ms: number) => new Promise<void>(r => setTimeout(r, settings.reducedMotion ? Math.min(ms, 250) : ms));

const syncMotion = () => document.documentElement.classList.toggle('reduce-motion', settings.reducedMotion); syncMotion(); bus.on('settings', syncMotion);

/* ── art ── */
export const ico = (name: string, cls = '') => { const s = h('span.ico-w', { class: cls, html: iconSVG(name) }); s.setAttribute('aria-hidden', 'true'); return s; };
/** Owner art is SVG text with ids inside; wrap as <img> so ids never collide and the browser can cache the raster. */
const svgCache = new Map<string, string>();
const svgURL = (key: string, make: () => string) => { let u = svgCache.get(key); if (!u) { let s = make(); if (!/xmlns=/.test(s.slice(0, 400))) s = s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'); u = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); svgCache.set(key, u); } return u; };
export type Mood = 'calm' | 'angry' | 'happy' | 'dead';
export const portrait = (o: { seed: number; faction: FactionId; role?: 'leader' | 'general' | 'agent'; mood?: Mood }, alt = '') => h('img.portrait', { src: svgURL(`p${o.seed}|${o.faction}|${o.role}|${o.mood}`, () => portraitSVG(o)), alt, draggable: 'false' });
export const charPortrait = (c: Character, mood: Mood = 'calm') => portrait({ seed: c.seed, faction: c.faction, role: c.role, mood }, c.name);
export const leaderPortrait = (f: FactionId, mood: Mood = 'calm') => portrait({ seed: hash('leader:' + f), faction: f, role: 'leader', mood }, FACTION[f].leader.name);
export const crest = (f: FactionId, cls = '') => h('img.crest', { class: cls, src: svgURL('c' + f, () => crestSVG(f)), alt: '', draggable: 'false' });
/** inline, because poster lettering needs the page's webfonts */
export const poster = (f: FactionId) => h('span.poster', { role: 'img', 'aria-label': FACTION[f].name + ' travel poster', html: posterSVG(f) });
const icons = new Map<string, string>();
/** Unit picture: category glyph until the 3D icon has rendered. */
export function unitArt(def: UnitDef, w = 96, hgt = 96): HTMLElement {
  const key = def.id + w + 'x' + hgt, box = h('span.uart'), have = icons.get(key), put = (u: string) => box.replaceChildren(h('img', { src: u, alt: '', draggable: 'false' }));
  if (have) { put(have); return box; }
  box.append(ico(CAT[def.cat].icon)); renderUnitIcon(def, w, hgt).then(u => { icons.set(key, u); put(u); }).catch(() => { /* glyph stays */ });
  return box;
}

/* ── readable colours on faction backgrounds ── */
export const lum = (c: string) => { const n = parseInt(c.slice(1), 16), f = (v: number) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(n >> 16) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255); };
export const inkOn = (c: string) => lum(c) > .22 ? '#21160e' : '#fbf6e6';

/* ── tooltips ── */
type TipFn = () => Node | string | null;
const tips = new WeakMap<Element, TipFn>(); let box: HTMLElement | null = null, anchor: Element | null = null, timer = 0, lastHide = 0, installed = false, eatClick = false;
export function tip<T extends HTMLElement>(el: T, f: TipFn | string): T { tips.set(el, typeof f === 'string' ? () => f : f); el.dataset.tip = ''; install(); return el; }
export function hideTip() { clearTimeout(timer); if (box?.isConnected) { box.remove(); lastHide = performance.now(); } anchor = null; }
function find(t: EventTarget | null) { let e = t instanceof Element ? t.closest('[data-tip]') : null; while (e && !tips.has(e)) e = e.parentElement?.closest('[data-tip]') ?? null; return e; }
function show(e: Element) {
  const c = tips.get(e)?.(); if (!c || !e.isConnected) return; box ??= h('div.tipbox.own', { role: 'tooltip' }); box.replaceChildren(c); (document.getElementById('ui') ?? document.body).append(box); anchor = e; box.style.left = box.style.top = '0';
  const r = e.getBoundingClientRect(), w = box.offsetWidth, hh = box.offsetHeight, m = 8, vw = innerWidth, vh = innerHeight; let x = r.left + r.width / 2 - w / 2, y = r.top - hh - 9;
  if (y < m) y = r.bottom + 9; if (y + hh > vh - m) { y = Math.max(m, Math.min(vh - hh - m, r.top + r.height / 2 - hh / 2)); x = r.right + 9 + w < vw - m ? r.right + 9 : r.left - w - 9; }
  box.style.left = Math.max(m, Math.min(vw - w - m, x)) + 'px'; box.style.top = Math.round(y) + 'px';
}
function install() {
  if (installed) return; installed = true;
  document.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const t = find(e.target); if (t === anchor) return; hideTip(); if (t) { anchor = t; timer = window.setTimeout(() => show(t), performance.now() - lastHide < 250 ? 60 : 380); } });
  document.addEventListener('pointerdown', e => { eatClick = false; hideTip(); if (e.pointerType !== 'touch') return; const t = find(e.target); if (t) timer = window.setTimeout(() => { show(t); eatClick = true; }, 460); });
  document.addEventListener('pointermove', e => { if (e.pointerType === 'touch' && Math.hypot(e.movementX, e.movementY) > 4 && !eatClick) clearTimeout(timer); if (box?.isConnected && anchor && !anchor.isConnected) hideTip(); });
  document.addEventListener('pointerup', e => { if (e.pointerType === 'touch') clearTimeout(timer); });
  document.addEventListener('click', e => { if (eatClick) { eatClick = false; e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('focusin', e => { const t = find(e.target); if (t && (e.target as Element).matches(':focus-visible')) { hideTip(); timer = window.setTimeout(() => show(t), 500); } });
  document.addEventListener('focusout', () => hideTip()); addEventListener('blur', hideTip); document.addEventListener('wheel', hideTip, { passive: true });
}
export const tipCard = (title: string, text?: string | null, ...more: Kid[]) => h('div', null, h('div.tip-h', null, title), text ? h('p', null, text) : null, ...more);
export const rows = (r: { label: string; v: string; good?: boolean | null }[]) => h('table.tip-t', null, h('tbody', null, r.map(x => h('tr', null, h('td', null, x.label), h('td.num', { class: x.good == null ? '' : x.good ? 'good' : 'bad' }, x.v)))));
export const modList = (m: Mods, times = 1) => { const l = modLines(m, times); return l.length ? h('ul.mods', null, l.map(x => h('li', { class: x.good ? 'good' : 'bad' }, x.text))) : null; };

/* ── escape stack, modals ── */
const esc: (() => void)[] = [];
addEventListener('keydown', e => { if (e.key !== 'Escape' || !esc.length) return; e.preventDefault(); e.stopImmediatePropagation(); esc[esc.length - 1](); }, true);
export const overlayOpen = () => esc.length > 0;
export function pushEsc(f: () => void) { esc.push(f); return () => { const i = esc.lastIndexOf(f); if (i >= 0) esc.splice(i, 1); }; }
export interface Layer { el: HTMLElement; close(): void }
/** Mounts el as a dialog: focus moves in, Tab is trapped, Esc calls onEsc, focus returns on close. */
export function layer(root: HTMLElement, el: HTMLElement, label: string, onEsc: (() => void) | null): Layer {
  const prev = document.activeElement as HTMLElement | null, offEsc = pushEsc(() => onEsc?.()); let open = true;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', label); el.tabIndex = -1; hideTip();
  el.addEventListener('keydown', e => {
    e.stopPropagation(); if (e.key !== 'Tab') return; const f = [...el.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,textarea,a[href]')].filter(x => x.offsetParent); if (!f.length) return;
    const a = document.activeElement; if (e.shiftKey && (a === f[0] || a === el)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });
  root.append(el); el.focus({ preventScroll: true });
  return { el, close() { if (!open) return; open = false; offEsc(); hideTip(); el.remove(); if (prev?.isConnected) prev.focus({ preventScroll: true }); } };
}
/** Wood-framed notice board with a paper body. */
export function board(root: HTMLElement, o: { title: string; icon?: string; body: Kid; head?: Kid; foot?: Kid; cls?: string; modal?: boolean; onClose?: (() => void) | null; audio?: AudioApi }): Layer & { body: HTMLElement } {
  let l: Layer; const close = () => { l.close(); o.audio?.sfx('close'); o.onClose?.(); }, closable = o.onClose !== null;
  const body = h('div.board-body.paper', null, o.body);
  const scrim = h('div.scrim.own', { class: o.modal ? 'modal' : '', onpointerdown: (e: PointerEvent) => { if (e.target === scrim && closable) close(); } },
    h('section.board.sign', { class: o.cls }, h('header.board-head', null, o.icon ? ico(o.icon, 'head-ico') : null, h('h2', null, o.title), o.head, h('span.spacer'), closable ? h('button.picto.x', { 'aria-label': 'Close', onclick: close }, ico('close')) : null), body, o.foot ? h('footer.board-foot', null, o.foot) : null));
  l = layer(root, scrim, o.title, closable ? close : null); o.audio?.sfx('open');
  return { el: scrim, body, close: () => l.close() };
}
export function confirmBox(root: HTMLElement, title: string, text: string, yes: string, audio?: AudioApi, danger = true): Promise<boolean> {
  return new Promise(res => { const b = board(root, { title, body: h('p.lead', null, text), cls: 'narrow', modal: true, audio, onClose: () => res(false), foot: [h('button.btn.btn-ghost', { onclick: () => { b.close(); res(false); } }, 'Never mind'), h('button.btn', { class: danger ? 'btn-danger' : 'btn-primary', onclick: () => { b.close(); res(true); } }, yes)] }); });
}

/* ── small parts ── */
export const bar = (v: number, max = 100, color = 'var(--gold)', label?: string) => { const p = Math.max(0, Math.min(100, v / max * 100)); return h('span.bar', { style: `--v:${p}%;--c:${color}`, role: 'img', 'aria-label': label ?? `${Math.round(p)}%` }, h('i')); };
export const btn = (label: Kid, onclick: () => void, o: { cls?: string; icon?: string; disabled?: boolean; tip?: TipFn | string; key?: string; label?: string } = {}) => { const b = h('button.btn', { type: 'button', class: o.cls, onclick, disabled: o.disabled, 'data-key': o.key, 'aria-label': o.label }, o.icon ? ico(o.icon) : null, label); return o.tip ? wrapTip(b, o.tip, !!o.disabled) : b; };
export const picto = (name: string, label: string, onclick: () => void, o: { on?: boolean; disabled?: boolean; tip?: TipFn | string; cls?: string; key?: string; badge?: number | string } = {}) => { const b = h('button.picto', { type: 'button', class: o.cls, 'aria-label': label, 'aria-pressed': o.on == null ? null : String(o.on), onclick, disabled: o.disabled, 'data-key': o.key ?? label }, ico(name), o.badge ? h('span.badge', null, o.badge) : null); return wrapTip(b, o.tip ?? label, !!o.disabled); };
/** disabled buttons swallow pointer events, so their tooltip lives on a wrapper */
const wrapTip = (b: HTMLElement, t: TipFn | string, disabled: boolean) => disabled ? tip(h('span.tipwrap', null, b), t) : tip(b, t);
export const ftag = (f: FactionId, text?: string) => h('span.ftag', { style: `--fc:${FACTION[f].color};--fi:${inkOn(FACTION[f].color)}` }, text ?? FACTION[f].short);
export const reduced = () => settings.reducedMotion;

/** Stats table used on recruit cards, faction select and battle offers. */
export function unitTip(d: UnitDef, count?: number, xp?: number, extra?: Kid): HTMLElement {
  const s = (label: string, v: number, max: number) => h('div.ust', null, h('span', null, label), bar(v, max, '#e8b23a', `${label} ${v}`), h('b.num', null, v));
  return h('div.utip', null,
    h('div.utip-top', null, unitArt(d, 128, 128), h('div', null, h('div.tip-h', null, d.name), h('div.t-soft', null, `${CAT[d.cat].name}, tier ${d.tier}. ${count == null ? d.count + ' soldiers' : `${count} of ${d.count} left`}${xp ? `, rank ${xp}` : ''}.`), h('p.utip-blurb', null, d.blurb))),
    h('div.usts', null, s('Attack', d.atk, 60), s('Defense', d.def, 60), s('Damage', d.dmg, 90), s('Armor', d.armor, 70), s('Charge', d.charge, 80), s('Morale', d.morale, 100), s('Speed', Math.round(d.speed * 10), 90), d.range ? s('Range', d.range, 300) : null),
    d.traits.length || d.abilities.length ? h('ul.utraits', null, d.traits.map(t => h('li', null, h('b', null, TRAIT[t]?.[0] ?? t), ' ', TRAIT[t]?.[1])), d.abilities.map(a => h('li.abil', null, h('b', null, ABILITY[a]?.[0] ?? a), ' ', ABILITY[a]?.[1]))) : null, extra);
}

/* ── toasts ── */
const KIND_ICON: Record<string, string> = { war: 'war', peace: 'treaty', city: 'flag', army: 'sword', event: 'wagon', death: 'skull', economy: 'scrip', info: 'map' };
export const kindIcon = (k?: string) => KIND_ICON[k ?? 'info'] ?? 'map';
export function toast(text: string, kind?: string) {
  const ui = document.getElementById('ui') ?? document.body; let t = ui.querySelector<HTMLElement>(':scope > .toasts'); if (!t) ui.append(t = h('div.toasts.own', { role: 'status', 'aria-live': 'polite' }));
  const e = h('div.toast', { class: kind === 'war' || kind === 'death' ? 'warn' : 'guide', onclick: () => e.remove() }, ico(kindIcon(kind)), h('span', null, text)); t.append(e); while (t.children.length > 3) t.firstElementChild!.remove();
  setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 260); }, 2600 + text.length * 45);
}
