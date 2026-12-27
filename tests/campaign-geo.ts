import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Geo } from '@/core/geo';
let g: Geo | null = null;
/** loads the real map from disk for Node tests */
export function testGeo(): Geo {
  if (g) return g; const f = (n: string) => readFileSync(fileURLToPath(new URL('../public/geo/' + n, import.meta.url)));
  const h = f('height.bin'), n = f('nav.bin'); return g = { height: new Uint16Array(h.buffer.slice(h.byteOffset, h.byteOffset + h.byteLength)), nav: new Uint8Array(n), vec: JSON.parse(f('geo.json').toString()) };
}
import { project } from '@/core/geo'; import { REGION } from '@/data/regions';
export const projectOf = (id: string) => project(REGION[id].lat, REGION[id].lon);
