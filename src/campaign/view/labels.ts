import * as THREE from 'three';
import type { FactionId } from '@/core/types';
import { h } from '@/core/dom';
import { FACTION } from '@/data/factions';
import { crestSVG } from '@/portraits/crest';

const CSS = `
.twv{position:fixed;inset:0;overflow:hidden;pointer-events:none;font-family:'Overpass',system-ui,sans-serif;color:var(--cream,#f2e6c9);-webkit-user-select:none;user-select:none;contain:strict;font-variant-numeric:tabular-nums}
.twv>*{position:absolute;left:0;top:0;will-change:transform}
.twv .in{transform:translate(-50%,0);transition:opacity .18s;width:max-content}
.twv .hide .in{opacity:0}
.twv .town .in{display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 2px 2px rgba(20,8,2,.55))}
.twv .post{position:absolute;top:70%;height:15px;width:3px;background:linear-gradient(90deg,#5a371f,#2e1a0f);z-index:-1}.twv .post:nth-child(1){left:22%}.twv .post:nth-child(2){right:22%}
.twv .twsign{display:flex;align-items:center;gap:5px;height:21px;padding:0 8px 0 4px;background:linear-gradient(180deg,#66402a,#4a2c1a 45%,#3a2113);clip-path:polygon(5px 0,calc(100% - 5px) 0,100% 5px,100% calc(100% - 5px),calc(100% - 5px) 100%,5px 100%,0 calc(100% - 5px),0 5px);box-shadow:inset 0 0 0 1px rgba(242,230,201,.0);position:relative}
.twv .twsign:before{content:'';position:absolute;inset:1.5px;border:1px solid rgba(242,230,201,.55);clip-path:inherit;pointer-events:none}
.twv .mine .twsign{background:linear-gradient(180deg,#7a4d2e,#553319 45%,#44270f)}.twv .mine .twsign:before{border-color:#e8b23a}
.twv .crest{width:17px;height:17px;flex:none;background:center/contain no-repeat;filter:drop-shadow(0 0 1px rgba(0,0,0,.6))}
.twv .nm{font:700 12.5px/1 'National Park','Overpass',sans-serif;letter-spacing:.025em;text-transform:uppercase;white-space:nowrap;padding-top:1px;text-shadow:0 1px 0 #1c0d05}
.twv .cap .nm{font-size:14.5px;font-weight:800}.twv .cap .twsign{height:25px}.twv .cap .crest{width:21px;height:21px}
.twv .gar{font:800 12px/1 'Overpass';padding:3px 4px 1px;background:rgba(18,8,3,.55);border-radius:2px;color:#ffe9b0}
.twv .twsub{display:flex;gap:4px;align-items:center;margin-top:2px;font:600 11px/1 'Overpass';background:rgba(33,17,8,.82);border-radius:3px;padding:3px 6px 2px;white-space:nowrap}
.twv .pips{display:flex;gap:2px}.twv .pips i{width:6px;height:6px;transform:rotate(45deg) scale(.82);background:rgba(242,230,201,.22)}.twv .pips i.on{background:#e8b23a}
.twv .nick{font-style:italic;opacity:.86}
.twv .twflag{font:800 11px/1 'Overpass';padding:3px 5px 2px;border-radius:3px;background:var(--caution,#e8740c);color:#21160e;text-transform:uppercase;letter-spacing:.03em}.twv .twflag.b{background:#0b5d43;color:#f2e6c9}.twv .twflag:empty{display:none}
.twv[data-z="0"] .twsub,.twv[data-z="0"] .gar,.twv[data-z="0"] .post{display:none}.twv[data-z="0"] .nm{font-size:11.5px}.twv[data-z="0"] .cap .nm{font-size:13px}.twv[data-z="0"] .twsign{height:18px;padding-right:6px;gap:4px}.twv[data-z="0"] .cap .twsign{height:21px}.twv[data-z="0"] .crest{width:14px;height:14px}.twv[data-z="0"] .cap .crest{width:18px;height:18px}
.twv[data-z="1"] .nick{display:none}
.twv .sel .twsign{filter:brightness(1.3)}.twv .sel .twsign:before{border-color:#fff0c0;border-width:2px}
.twv .army .in{display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 2px 2px rgba(10,4,2,.6))}
.twv .twplate{position:relative;display:flex;align-items:center;gap:4px;height:19px;padding:0 6px 0 3px;border-radius:3px;background:linear-gradient(180deg,rgba(255,255,255,.18),rgba(0,0,0,.25)),var(--c);box-shadow:inset 0 0 0 1.5px var(--c2),0 0 0 1px rgba(20,8,2,.75)}
.twv .twplate b{font:800 13px/1 'Overpass';padding-top:2px;color:#fff;text-shadow:0 0 3px rgba(0,0,0,.85),0 1px 0 rgba(0,0,0,.7)}.twv .twplate .crest{width:14px;height:14px}
.twv .sup{height:4px;width:58px;margin-top:2px;background:rgba(20,8,2,.75);border-radius:2px;overflow:hidden;box-shadow:0 0 0 1px rgba(20,8,2,.75)}.twv .sup i{display:block;height:100%;background:#8fc05a}.twv .sup.low i{background:#e8740c}.twv .sup.out i{background:#d3332a}
.twv .gen{font:700 12px/1 'National Park','Overpass';text-shadow:0 0 3px #1c0d05,0 1px 2px #1c0d05,0 0 6px #1c0d05;margin-top:3px;white-space:nowrap;display:none}.twv[data-z="2"] .gen,.twv .sel .gen{display:block}
.twv .sel .twplate{box-shadow:inset 0 0 0 1.5px var(--c2),0 0 0 2px #fff0c0}
.twv .st{font:800 11px/1 'Overpass';color:#ffe9b0;padding-top:2px;text-shadow:0 1px 1px #000}
.twv .tomb,.twv .end{z-index:5}.twv .tomb .in{transform:translate(-50%,-100%);background:linear-gradient(180deg,#a7a297,#7d786e);color:#21160e;padding:14px 16px 12px;border-radius:46px 46px 4px 4px;text-align:center;max-width:230px;width:auto;min-width:130px;box-shadow:inset 0 0 0 2px rgba(255,255,255,.25),inset 0 0 0 5px rgba(33,22,14,.12),0 6px 16px rgba(10,5,2,.5)}
.twv .tomb small{display:block;font:700 11px/1.1 'Overpass';text-transform:uppercase;opacity:.85}.twv .tomb strong{display:block;font:800 17px/1.15 'National Park';margin:3px 0}.twv .tomb em{font:italic 600 13px/1.25 'Overpass'}
.twv .end .in{transform:translate(-50%,-100%);display:flex;align-items:center;gap:6px;background:var(--e,#0b5d43);color:var(--ef,#f2e6c9);font:800 13px/1 'Overpass';padding:6px 9px 4px;border-radius:4px;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.65),0 3px 8px rgba(0,0,0,.45);white-space:nowrap;margin-top:-12px}
.twv .clash .in{transform:translate(-50%,-50%);width:64px;height:64px;animation:twvclash 1.15s both}.twv .clash svg{width:100%;height:100%;filter:drop-shadow(0 3px 4px rgba(20,5,0,.7))}
@keyframes twvclash{0%{opacity:0;scale:2.2}14%{opacity:1;scale:.9}22%{scale:1.12}30%,75%{scale:1;opacity:1}100%{opacity:0;scale:1.1;translate:0 -14px}}
.twv .toastlet .in{transform:translate(-50%,-100%);font:800 14px/1.1 'National Park';color:#fff2cf;text-shadow:0 0 4px #1c0d05,0 2px 3px #1c0d05,0 0 9px #1c0d05;animation:twvrise 1.5s both;white-space:nowrap}
@keyframes twvrise{0%{opacity:0;translate:0 10px}15%{opacity:1}75%{opacity:1}100%{opacity:0;translate:0 -26px}}
@media (prefers-reduced-motion:reduce){.twv .clash .in,.twv .toastlet .in{animation-timing-function:step-end}}
@media (pointer:coarse){.twv .nm{font-size:13px}}
`;
const urls = new Map<string, string>();
export function crestURL(f: FactionId) { let u = urls.get(f); if (!u) { let s = ''; try { s = crestSVG(f); } catch { /* portraits not ready */ } if (!/<svg/.test(s)) s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M3 2h14l1 8-8 9-8-9z" fill="${FACTION[f].color}" stroke="#f2e6c9" stroke-width="1.6"/></svg>`; if (!/xmlns=/.test(s)) s = s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'); u = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); urls.set(f, u); } return u; }
const CLASH = '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="27" fill="#7a160f" stroke="#f2e6c9" stroke-width="3"/><circle cx="32" cy="32" r="23" fill="none" stroke="#f2e6c9" stroke-opacity=".4" stroke-width="1"/><g stroke="#f2e6c9" stroke-width="4" stroke-linecap="round" fill="#f2e6c9"><path d="M19 45 40 24M45 45 24 24"/><path d="m38 18 9-2-2 9-4 3-5-5zM26 18l-9-2 2 9 4 3 5-5z" stroke-width="1.5"/><path d="m16 42 6 6M48 42l-6 6" stroke-width="3.4"/></g></svg>';

export interface Label { el: HTMLElement; in: HTMLElement; pos: THREE.Vector3; dy: number; pri: number; w: number; h: number; x: number; y: number; vis: boolean; want: boolean; solid: boolean; key: string; ax: number }
export class Labels {
  root = h('div.twv', { 'aria-hidden': 'true' }); private style = h('style', { html: CSS }); private all = new Set<Label>(); private n = 0; private tier = -1; private v = new THREE.Vector3(); private sw = innerWidth; private sh = innerHeight; private last = performance.now(); private timer = 0; minPri = 15;
  constructor(after: HTMLElement) { document.head.append(this.style); after.after(this.root); this.timer = window.setInterval(() => { this.root.style.visibility = performance.now() - this.last > 500 ? 'hidden' : 'visible'; }, 200); }
  add(cls: string, solid: boolean): Label { const i = h('div.in'), el = h('div.' + cls.split(' ').join('.'), { class: 'hide' }, i), l: Label = { el, in: i, pos: new THREE.Vector3(), dy: 0, pri: 0, w: 0, h: 0, x: 0, y: 0, vis: false, want: true, solid, key: '', ax: .5 }; this.root.append(el); this.all.add(l); return l; }
  html(l: Label, s: string) { if (l.key === s) return; l.key = s; l.in.innerHTML = s; l.w = 0; }
  remove(l: Label) { l.el.remove(); this.all.delete(l); }
  flash(cls: 'clash' | 'toastlet', p: THREE.Vector3, text = '', ms = 1200) { const l = this.add(cls, false); l.pos.copy(p); l.in.innerHTML = cls === 'clash' ? CLASH : ''; if (text) l.in.textContent = text; l.vis = true; l.el.classList.remove('hide'); setTimeout(() => this.remove(l), ms); }
  resize(w: number, h: number) { this.sw = w; this.sh = h; for (const l of this.all) l.w = 0; }
  /** rect hit test so signs are clickable without stealing drags */
  hit(x: number, y: number): Label | null { let best: Label | null = null; for (const l of this.all) { if (!l.solid || !l.vis || !l.want) continue; if (Math.abs(x - l.x) < l.w / 2 + 3 && y > l.y - 3 && y < l.y + l.h + 3 && (!best || l.pri > best.pri)) best = l; } return best; }
  update(cam: THREE.PerspectiveCamera, dist: number) {
    this.last = performance.now(); const t = dist > 118 ? 0 : dist > 42 ? 1 : 2; if (t !== this.tier) { this.tier = t; this.root.dataset.z = String(t); for (const l of this.all) l.w = 0; }
    const v = this.v; for (const l of this.all) { if (!l.want) { l.x = -1e4; continue; } v.copy(l.pos).project(cam); if (v.z > 1 || Math.abs(v.x) > 1.15 || Math.abs(v.y) > 1.15) { l.x = -1e4; if (l.vis && l.solid) { l.vis = false; l.el.classList.add('hide'); l.el.style.transform = 'translate(-999px,-999px)'; } else l.el.style.transform = 'translate(-999px,-999px)'; continue; } l.x = (v.x * .5 + .5) * this.sw; l.y = (.5 - v.y * .5) * this.sh + l.dy; l.el.style.transform = `translate3d(${l.x.toFixed(1)}px,${l.y.toFixed(1)}px,0)`; }
    if (this.n++ % 6) return; const min = t === 0 ? this.minPri : -1, rows = [...this.all].filter(l => l.solid && l.want && l.x > -999 && (l.pri >= min || (l.vis && (l.vis = false, l.el.classList.add('hide'), false)))).sort((a, b) => b.pri + (b.vis ? .4 : 0) - a.pri - (a.vis ? .4 : 0)), placed: Label[] = [];
    for (const l of rows) if (!l.w) { l.w = l.in.offsetWidth; l.h = l.in.offsetHeight; }
    const pad = t === 0 ? 3 : 1; for (const l of rows) { let ok = true; if (l.pri < 100) for (const p of placed) if (Math.abs(l.x - p.x) < (l.w + p.w) / 2 + pad && l.y < p.y + p.h + pad && l.y + l.h + pad > p.y) { ok = false; break; } if (ok) placed.push(l); if (ok !== l.vis) { l.vis = ok; l.el.classList.toggle('hide', !ok); } }
    for (const l of this.all) if (l.solid && !l.want && l.vis) { l.vis = false; l.el.classList.add('hide'); } else if (!l.solid) l.el.classList.toggle('hide', !l.want);
  }
  dispose() { clearInterval(this.timer); this.root.remove(); this.style.remove(); }
}
