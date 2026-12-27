import { render } from './samples';
/** renders samples off the main thread so first use never hitches a frame */
const w = self as unknown as { onmessage: ((e: MessageEvent<{ key: string; rate: number }>) => void) | null; postMessage(m: unknown, t: Transferable[]): void };
w.onmessage = e => { const { key, rate } = e.data; try { const r = render(key, rate); w.postMessage({ key, sr: r.sr, ch: r.ch }, r.ch.map(c => c.buffer)); } catch { w.postMessage({ key }, []); } };
