import qrcode from 'qrcode-generator';
import type { AudioApi } from '@/core/types';
import { bus } from '@/core/bus';
import { isTouch } from '@/core/settings';
import { deviceName, type Cloud, type LocalSave } from '@/net/cloud';
import type { Net } from '@/net/client';
import { LINK_LEN, RECOVERY_LEN, cleanLink, spaced, type SaveMeta } from '@/net/shared';
import { board, btn, confirmBox, h, ico, toast, type Kid } from './common';

export interface DeviceShell { audio: AudioApi; net: Net; cloud: Cloud; /** put the game in progress into its slot before anything is shared */ keep(): void; /** trade saves now, and ask about any that disagree */ sync(): void }
const NO_SIGNAL = 'No signal. Check your connection and try again.';
export const when = (at: number) => new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const thing = (d: string) => /^(Another|Your)/.test(d) ? 'your other device' : `your ${d}`;

/** One line for menus. */
export function cloudNote(c: Cloud): string {
  if (!c.on) return 'The game also saves itself at the end of every month. Saves stay in this browser until you link another device.';
  if (c.offline) return 'No signal. Saves stay here and go out when it comes back.';
  return `Saves are shared with your linked devices.${c.syncedAt ? ` Last sent ${new Date(c.syncedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : ''}`;
}
function qr(text: string) {
  const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  return h('div.dv-qr', { role: 'img', 'aria-label': 'QR code that links your other device', html: `<svg viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 8}v${n + 8}H0z"/><path fill="#21160e" d="${d}"/></svg>` });
}

/** Trade a code for this device's own key. Returns a sentence when it did not work. */
async function redeem(g: DeviceShell, code: string): Promise<string | null> {
  g.keep(); const token = g.net.freshToken(), r = await g.net.post<{ ok: boolean; id?: string; name?: string; reason?: string }>('link/use', { code, token, device: deviceName() }); if (!r) return NO_SIGNAL; if (!r.ok || !r.id) return r.reason ?? 'That code did not work.';
  g.net.adopt(r.id, token, r.name ?? ''); g.cloud.enable(true); g.audio.sfx('levelup'); toast(`Linked. You are ${g.net.callsign} on this ${deviceName().replace(/^Another device$/, 'device')} too.`); bus.emit('saves', undefined); return null;
}
/** Somebody scanned a code. Ask first: a stranger's link would make this device somebody else. */
export async function acceptLink(root: HTMLElement, g: DeviceShell, raw: string) {
  const code = cleanLink(raw); if (!code) { toast('That link has a typo in it. Get a fresh code from your other device.', 'war'); return; }
  if (!await confirmBox(root, 'Link this device?', 'It will share campaigns, callsign and online rating with the device that showed you this code. Only say yes if that device is yours.', 'Link it', g.audio, false)) return;
  const bad = await redeem(g, code); if (bad) { g.audio.sfx('error'); toast(bad, 'war'); } else g.sync();
}

export function showDevices(root: HTMLElement, g: DeviceShell) {
  const { audio, net, cloud } = g, page = h('div.dv'), touch = isTouch; let open = true, watch = 0;
  const b = board(root, { title: 'Switch device', icon: 'swap', cls: 'mid', modal: true, audio, body: page, onClose: () => { open = false; clearInterval(watch); offBus(); } });
  const close = () => { open = false; clearInterval(watch); offBus(); b.close(); }, set = (...k: Kid[]) => { clearInterval(watch); page.replaceChildren(h('div.dv-in', null, ...k)); };
  const bad = (t: string) => { audio.sfx('error'); toast(t, 'war'); };
  let atHome = true; const offBus = bus.on('saves', () => { if (open && atHome && !page.contains(document.activeElement?.closest('input') ?? null)) home(); });
  let busy = false; const once = (f: () => Promise<void>) => async () => { if (busy) return; busy = true; try { await f(); } finally { busy = false; } };

  function enter() {
    const input = h('input.field.dv-code', { maxlength: 23, placeholder: 'ABCD EFGH', 'aria-label': 'Link code or recovery code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go', oninput: () => { const c = input.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, RECOVERY_LEN), v = spaced(c); if (input.selectionStart === input.value.length) input.value = v; go.disabled = c.length !== LINK_LEN && c.length !== RECOVERY_LEN; } }) as HTMLInputElement;
    const submit = once(async () => { const c = cleanLink(input.value); if (!c) return bad('Codes are 8 or 16 letters, and never use I, L, O, Q, U or V.'); go.disabled = true; const r = await redeem(g, c); go.disabled = false; if (!open) return; if (r) { bad(r); input.focus(); } else { close(); g.sync(); } });
    const go = h('button.btn.btn-primary', { type: 'submit' }, 'Link') as HTMLButtonElement; go.disabled = true;
    return h('form.dv-form', { onsubmit: (e: Event) => { e.preventDefault(); void submit(); } }, input, go);
  }
  function home() {
    atHome = true; const n = cloud.others, on = cloud.on;
    set(h('p.lead', null, !on ? 'Start a campaign on your computer, carry on from your phone, then go back. No account and no email.' : n ? `Linked with ${n} other device${n === 1 ? '' : 's'}. Stop on one, pick up on the other.` : 'Your campaigns are in the cloud. No other device is linked yet.'),
      on ? h('p.dv-note', null, ico('save'), cloudNote(cloud)) : null,
      h('section.dv-way', null, ico('flag'), h('div', null, h('h3.t-head', null, on ? 'Add another device' : 'My campaign is on this device'), h('p', null, 'Get a code, then open it on the other one.')), btn('Show a code', once(show), { cls: 'btn-primary', key: 'dvshow' })),
      h('section.dv-way.dv-col', null, h('div.dv-row', null, ico('target'), h('div', null, h('h3.t-head', null, on ? 'I have a code' : 'My campaign is on another device'), h('p', null, 'Open Switch device over there and type the code it shows. A recovery code works here too.'))), enter()),
      on ? h('div.dv-foot', null, btn('Recovery code', recovery, { icon: 'lock', cls: 'btn-sm' }), n ? btn('Unlink all others', once(() => drop(true)), { cls: 'btn-sm' }) : null, btn(n ? 'Unlink this device' : 'Stop sharing saves', once(() => drop(false)), { cls: 'btn-sm' })) : null);
  }
  /** a code on screen, and a watch for whoever uses it */
  async function show() {
    g.keep(); const r = await net.post<{ ok: boolean; code?: string; reason?: string }>('link/new'); if (!open) return; if (!r?.ok || !r.code) return bad(r?.reason ?? NO_SIGNAL);
    const first = !cloud.on; cloud.enable(); if (first) bus.emit('saves', undefined); atHome = false; void cloud.sync(['auto', '1', '2', '3']); const code = r.code, host = location.host, had = (await net.post<{ ok: boolean; others?: number }>('saves'))?.others ?? 0; if (!open) return; audio.sfx('open');
    set(h('div.dv-show', null, touch ? null : qr(`${location.origin}/#link=${code}`),
      h('div', null, touch ? h('p.lead', null, 'On your computer:') : h('p.lead', null, 'Point your phone’s camera at this and tap the link.'), touch ? null : h('p.dv-alt', null, 'No camera?'),
        h('ol.dv-steps', null, h('li', null, 'Go to ', h('b', null, host)), h('li', null, 'Press ', h('b', null, 'Switch device')), h('li', null, 'Type this code')),
        h('div.dv-big', { 'aria-label': `Code ${[...code].join(' ')}` }, spaced(code)), h('p.t-soft', null, 'Works once, for ten minutes.'))),
      h('p.dv-wait', { role: 'status' }, h('i'), 'Waiting for the other device'), h('div.dv-foot', null, btn('Back', home, { cls: 'btn-sm' })));
    const until = Date.now() + 10 * 60e3; let asking = false;
    watch = window.setInterval(async () => {
      if (Date.now() > until) { toast('That code expired. Ask for another when you are ready.'); return home(); } if (asking || document.hidden) return; asking = true; const s = await net.post<{ ok: boolean; others?: number; newest?: string | null }>('saves'); asking = false; if (!open || atHome || !s?.ok || (s.others ?? 0) <= had) return;
      cloud.others = s.others!; cloud.newest = s.newest ?? null; audio.sfx('levelup'); bus.emit('saves', undefined);
      set(h('div.dv-done', null, ico('check'), h('div', null, h('h3.t-head', null, `${s.newest ?? 'Your other device'} is linked`), h('p', null, 'Your campaigns are over there now. Every turn you finish on one shows up on the other.'))),
        h('p', null, 'One more thing worth a minute: a recovery code brings everything back if you lose both devices.'), h('div.dv-foot', null, btn('Recovery code', recovery, { icon: 'lock' }), btn('Done', close, { cls: 'btn-primary' })));
    }, 3000);
  }
  function recovery() {
    atHome = false;
    set(h('p.lead', null, 'A recovery code links a new device when you no longer have an old one. It does not expire.'), h('p', null, 'Anyone who has it can play as you, so keep it somewhere private. Making a new one cancels the last one.'),
      h('div.dv-foot', null, btn('Back', home, { cls: 'btn-sm' }), btn('Make a recovery code', once(async () => {
        const r = await net.post<{ ok: boolean; code?: string; reason?: string }>('link/recovery'); if (!open) return; if (!r?.ok || !r.code) return bad(r?.reason ?? NO_SIGNAL); const code = spaced(r.code); audio.sfx('coin');
        set(h('p.lead', null, 'Write this down. It is only shown once.'), h('div.dv-big.long', { 'aria-label': `Recovery code ${[...r.code].join(' ')}` }, code), h('p', null, 'To use it: open ', h('b', null, location.host), ', press ', h('b', null, 'Switch device'), ' and type it in.'),
          h('div.dv-foot', null, btn('Copy', async () => { try { await navigator.clipboard.writeText(code); toast('Copied. Paste it somewhere private.'); } catch { toast('Could not copy. Write it down instead.', 'war'); } }, { cls: 'btn-sm' }), btn('I have it', home, { cls: 'btn-primary' })));
      }), { cls: 'btn-primary', icon: 'lock' })));
  }
  async function drop(others: boolean) {
    const alone = !others && !cloud.others;
    if (!await confirmBox(root, others ? 'Unlink every other device?' : alone ? 'Stop sharing saves?' : 'Unlink this device?', others ? 'They keep the campaigns they already have, but nothing new goes back and forth. Codes and recovery codes stop working too.' : alone ? 'Campaigns on this device stay here. New turns are no longer sent to the cloud.' : 'Campaigns on this device stay here, but your callsign and rating stay with the other one.', others ? 'Unlink them' : alone ? 'Stop sharing' : 'Unlink', audio)) return;
    const r = await net.post<{ ok: boolean; left?: boolean; reason?: string }>('link/drop', { others }); if (!r?.ok) return bad(r?.reason ?? NO_SIGNAL);
    if (others) { cloud.others = 0; cloud.newest = null; toast('Every other device is unlinked.'); } else { cloud.disable(); if (r.left) net.forget(); toast(r.left ? `Unlinked. This device is ${net.callsign} again.` : 'Saves stay on this device from now on.'); }
    bus.emit('saves', undefined); if (open) home();
  }
  home(); if (cloud.on) void net.post<{ ok: boolean; others?: number }>('saves').then(r => { if (r?.ok && r.others !== cloud.others) { cloud.others = r.others ?? null; bus.emit('saves', undefined); } });
}

/** Two devices moved on without each other. null = not now. */
export function showSplit(root: HTMLElement, audio: AudioApi, here: LocalSave, there: SaveMeta, parks: boolean, me = deviceName()): Promise<'here' | 'there' | null> {
  return new Promise(res => {
    const end = (v: 'here' | 'there' | null) => { b.close(); res(v); }, later = here.at >= there.at ? 'here' : 'there';
    const card = (side: 'here' | 'there', from: string, label: string, at: number) => h('button.dv-pick', { type: 'button', onclick: () => { audio.sfx('coin'); end(side); } }, h('span.t-soft', null, from), h('b', null, label), h('span', null, when(at)), h('em', null, later === side ? 'Most recent' : ''), h('span.btn.btn-primary', { 'aria-hidden': 'true' }, 'Keep this one'));
    const b = board(root, { title: 'The trail forked', icon: 'swap', cls: 'mid', modal: true, audio, onClose: () => res(null), body: h('div.dv', null, h('p.lead', null, `Two devices played on without hearing from each other${there.slot === 'auto' ? '' : ` in slot ${there.slot}`}. Which one is the real one?`),
      h('div.dv-picks', null, card('here', `This ${me === 'Another device' ? 'device' : me}`, here.label, here.at), card('there', there.device === me ? `Your other ${me}` : `Your ${there.device}`.replace('Your Another device', 'Your other device'), there.label, there.at)),
      h('p.t-soft', null, parks ? 'The other one is kept in a spare save slot.' : 'Your save slots are full, so the other one will be lost. Close this and clear a slot if you want both.')) });
  });
}
