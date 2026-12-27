import '@fontsource/national-park/500.css'; import '@fontsource/national-park/700.css'; import '@fontsource/national-park/800.css';
import '@fontsource/overpass/400.css'; import '@fontsource/overpass/600.css'; import '@fontsource/overpass/800.css'; import '@fontsource/vt323/400.css';
import './ui/tokens.css';
import { App } from './game';
const app = new App(document.getElementById('gl') as HTMLCanvasElement, document.getElementById('ui')!);
(window as unknown as { app: App }).app = app;
app.boot();
