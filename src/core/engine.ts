import * as THREE from 'three';
import type { Screen } from './types';
import { settings } from './settings';
/** One renderer for the whole app; screens (campaign view, battle view, menu diorama, dev pages) take turns. */
export class Engine {
  renderer: THREE.WebGLRenderer; canvas: HTMLCanvasElement; screen: Screen | null = null;
  private last = 0; private t = 0; paused = false; fps = 60;
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping; /* tone mapping happens in post */ this.renderer.info.autoReset = false;
    addEventListener('resize', () => this.resize()); this.resize();
    this.renderer.setAnimationLoop(ms => this.frame(ms));
  }
  get w() { return this.canvas.clientWidth || innerWidth; } get h() { return this.canvas.clientHeight || innerHeight; }
  resize() { const cap = { low: 1, medium: 1.25, high: 1.5, ultra: 2 }[settings.quality]; this.renderer.setPixelRatio(Math.min(devicePixelRatio, cap)); this.renderer.setSize(innerWidth, innerHeight, false); this.screen?.resize?.(innerWidth, innerHeight); }
  set(s: Screen | null) { this.screen?.dispose(); this.screen = s; s?.resize?.(innerWidth, innerHeight); }
  private frame(ms: number) {
    const dt = Math.min(.1, (ms - this.last) / 1000 || 0); this.last = ms; this.fps += ((1 / Math.max(dt, .001)) - this.fps) * .05;
    if (this.paused || !this.screen) return; this.t += dt; this.renderer.info.reset(); this.screen.update(dt, this.t);
  }
}
