/** HMR is off so two connected browsers do not reload in the middle of a battle.  npx vite --config dev/vite.online.ts   (talks to `npx wrangler dev --port 8799`; API_PORT=8798 for another) */
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({ root: fileURLToPath(new URL('..', import.meta.url)), resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } }, cacheDir: 'node_modules/.vite-online', server: { host: '127.0.0.1', port: 5209, strictPort: true, hmr: false, proxy: { '/api': { target: `http://127.0.0.1:${process.env.API_PORT ?? 8799}`, ws: true } } } });
