/** Images the campaign map needs. Loading starts at module import (i.e. while the player is on the title screen). */
export interface MapAssets { color: ImageBitmap; colorPx: Uint8ClampedArray; shore: Uint8Array }
let done: MapAssets | null = null, p: Promise<MapAssets> | null = null;
const PW = 1200, PH = 960;
async function img(u: string) { const b = await fetch(u).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.blob(); }); return b; }
const pixels = (src: CanvasImageSource, w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(src, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
export function loadAssets(base = '/geo/'): Promise<MapAssets> {
  return p ??= (async () => {
    const [cb, sb] = await Promise.all([img(base + 'color.jpg'), img(base + 'shore.png')]);
    const [color, shoreImg] = await Promise.all([createImageBitmap(cb), createImageBitmap(sb, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })]);
    const s = pixels(shoreImg, PW, PH), shore = new Uint8Array(PW * PH); for (let i = 0; i < shore.length; i++) shore[i] = s[i * 4];
    shoreImg.close(); return done = { color, colorPx: pixels(color, PW, PH), shore };
  })();
}
export const assetsNow = () => done;
if (typeof document !== 'undefined') loadAssets().catch(() => { p = null; });
