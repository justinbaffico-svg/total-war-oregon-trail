/** Own cache dir so this harness runs beside the other owners' dev servers without sharing node_modules/.vite. */
import base from '../vite.config';
export default { ...base, cacheDir: 'node_modules/.vite-units', optimizeDeps: { entries: ['dev/units.html'] } };
