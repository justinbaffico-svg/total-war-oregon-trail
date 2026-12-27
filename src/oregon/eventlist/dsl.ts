/** Terse builders so the event files read like copy, not like JSON. */
import type { FactionId, Fx, Mods, TrailEventDef } from '@/core/types';
import type { ArtKey } from '../art';
import type { When } from '../effects';

export type Choice = TrailEventDef['choices'][number];
type Outcome = Choice['outcomes'][number];
export const ev = (id: string, title: string, art: ArtKey, weight: number, when: When, text: string, ...choices: Choice[]): TrailEventDef => ({ id, title, text, art, weight, when, choices });
export const ch = (label: string, hint: string, ...outcomes: Outcome[]): Choice => ({ label, ...(hint ? { hint } : {}), outcomes });
export const game = (minigame: 'hunt' | 'river', label: string, hint: string, ...outcomes: Outcome[]): Choice => ({ label, hint, minigame, outcomes });
export const o = (p: number, text: string, ...fx: Fx[]): Outcome => ({ p, text, fx });

export const scrip = (v: number): Fx => ({ t: 'scrip', v });
export const food = (v: number): Fx => ({ t: 'food', v });
export const clout = (v: number): Fx => ({ t: 'clout', v });
export const meter = (v: number): Fx => ({ t: 'meter', v });
export const sup = (v: number): Fx => ({ t: 'supplies', v });
export const mor = (v: number): Fx => ({ t: 'armyMorale', v });
export const order = (v: number): Fx => ({ t: 'order', v });
/** fraction of the army's full monthly movement */
export const time = (v: number): Fx => ({ t: 'mp', v });
export const loss = (pct: number): Fx => ({ t: 'losses', pct });
export const sick = (name: string): Fx => ({ t: 'ailment', name });
export const dead = (cause: string): Fx => ({ t: 'partyDeath', cause });
export const heal: Fx = { t: 'heal' };
export const xp: Fx = { t: 'xp', v: 1 };
export const rel = (w: FactionId, v: number): Fx => ({ t: 'relation', with: w, v });
export const unit = (def: string): Fx => ({ t: 'unit', def });
export const buff = (label: string, turns: number, mods: Mods): Fx => ({ t: 'timed', mods, turns, label });
