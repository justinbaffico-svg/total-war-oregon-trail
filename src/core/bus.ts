import type { Selection, SimEvent, Vec2, BattleEvent } from './types';
/** App-wide typed events. View -> HUD/Game and back. */
export interface BusMap {
  select: Selection; hoverRegion: string | null;
  /** right click / long-press / tap-with-army-selected on the map */ order: { x: number; z: number };
  /** pointer hovering a would-be move while an army is selected */ hoverOrder: { x: number; z: number } | null;
  focus: Vec2; simEvents: SimEvent[]; stateChanged: void; toast: { text: string; kind?: string; at?: Vec2 };
  openPanel: string; battleEvents: BattleEvent[]; battleSelect: number[]; settings: void; /** the list of saved campaigns, or how it is shared, changed */ saves: void;
}
type Fn<T> = (v: T) => void;
class Bus {
  private m = new Map<string, Set<Fn<never>>>();
  on<K extends keyof BusMap>(k: K, f: Fn<BusMap[K]>): () => void { let s = this.m.get(k); if (!s) this.m.set(k, s = new Set()); s.add(f as Fn<never>); return () => s!.delete(f as Fn<never>); }
  emit<K extends keyof BusMap>(k: K, v: BusMap[K]) { for (const f of [...(this.m.get(k) ?? [])]) (f as Fn<BusMap[K]>)(v); }
}
export const bus = new Bus();
