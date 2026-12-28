/** Dev server for the trailer rig: own cache, no hot reload (a reload would ruin a take). npx vite --config tools/trailer/vite.trailer.ts */
import base from '../../vite.config.ts'; import { mergeConfig } from 'vite';
export default mergeConfig(base as object, { cacheDir: 'node_modules/.vite-trailer', server: { port: 5241, hmr: false, watch: null } });
