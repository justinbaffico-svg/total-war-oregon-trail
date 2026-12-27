type Child = Node | string | number | null | undefined | false | Child[];
type Props = Record<string, unknown> & { class?: string; style?: string | Partial<CSSStyleDeclaration>; html?: string };
/** Tiny hyperscript: h('div.card#id', {onclick, class, html, style, 'data-x'}, ...children) */
export function h<K extends keyof HTMLElementTagNameMap>(sel: K | string, props?: Props | null, ...kids: Child[]): HTMLElement {
  const [, tag = 'div', rest = ''] = /^([a-z0-9]*)(.*)$/i.exec(sel)!;
  const e = document.createElement(tag || 'div');
  for (const m of rest.matchAll(/([.#])([\w-]+)/g)) m[1] === '.' ? e.classList.add(m[2]) : (e.id = m[2]);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className += ' ' + v; else if (k === 'html') e.innerHTML = String(v);
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  add(e, kids); return e;
}
function add(e: HTMLElement, k: Child) { if (Array.isArray(k)) k.forEach(c => add(e, c)); else if (k != null && k !== false) e.append(k instanceof Node ? k : String(k)); }
export const clear = (e: HTMLElement) => { e.replaceChildren(); return e; };
export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
export const sign = (n: number) => (n >= 0 ? '+' : '−') + fmt(Math.abs(n));
