/** Online UI without the rest of the game: ?s=menu|custom|boards&board=daily&join=CODE. Battles run headless with a text readout unless ?real=1. */
import '@fontsource/national-park/500.css'; import '@fontsource/national-park/700.css'; import '@fontsource/national-park/800.css'; import '@fontsource/overpass/400.css'; import '@fontsource/overpass/600.css'; import '@fontsource/overpass/800.css'; import '@fontsource/vt323/400.css';
import '@/ui/tokens.css'; import '@/ui/base.css';
import type { AudioApi, BattleResult, BattleSetup, BattleSimApi, BoardId } from '@/core/types';
import { createNet } from '@/net/client';
import { showCustomBattle, showLeaderboards, showOnlineMenu } from '@/online';

const q = new URLSearchParams(location.search), ui = document.getElementById('ui')!, audio = new Proxy({}, { get: () => () => {} }) as AudioApi, net = createNet();
/** headless battle: steps the sim every frame, shows numbers, resolves like the real one */
async function runBattle(sim: BattleSimApi, setup: BattleSetup, o?: { onView?: (v: never) => void }): Promise<BattleResult> {
  const box = document.createElement('pre'); box.style.cssText = 'position:absolute;inset:0;margin:0;padding:70px 20px;font:14px monospace;color:#f2e6c9;background:#2e1a0f'; ui.prepend(box); o?.onView?.(undefined as never); (window as never as { sim: BattleSimApi }).sim = sim;
  if (q.get('auto') !== null) sim.begin(); const barks: string[] = [];
  return new Promise(res => { let ended = 0; const f = () => { sim.step(.016); for (const e of sim.drain()) { if (e.t === 'end' && !ended) ended = performance.now(); if (e.t === 'bark' || e.t === 'announce') barks.push(e.text); } const alive = [0, 1].map(s => sim.units.reduce((n, u) => n + (u.side === s ? u.alive : 0), 0)); box.textContent = `side ${setup.playerSide} ${sim.phase} ${sim.time.toFixed(1)}s ready ${sim.ready}\nalive ${alive.join(' v ')} balance ${sim.balance.toFixed(2)}\n${barks.slice(-12).join('\n')}`; if (ended && performance.now() - ended > 800) { box.remove(); return res(sim.result()); } requestAnimationFrame(f); }; f(); });
}
(window as never as { net: unknown }).net = net;
const s = q.get('s') ?? 'menu';
if (s === 'custom') void showCustomBattle(ui, undefined as never, audio).then(r => { (window as never as { out: unknown }).out = r; });
else if (s === 'boards') void showLeaderboards(ui, net, audio, (q.get('board') ?? 'daily') as BoardId);
else void showOnlineMenu(ui, { engine: undefined as never, audio, net, join: q.get('join') ?? undefined, runBattle: runBattle as never });
