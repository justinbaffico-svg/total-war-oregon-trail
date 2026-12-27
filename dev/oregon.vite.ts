/** Own cache dir so this harness can run next to the other owners' dev servers without sharing (or fighting over) node_modules/.vite. */
import base from '../vite.config';
export default { ...base, cacheDir: 'node_modules/.vite-oregon' };
