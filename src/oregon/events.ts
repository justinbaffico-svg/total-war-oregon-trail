import type { TrailEventDef } from '@/core/types';
import { TRAIL } from './eventlist/trail';
import { TOWNS } from './eventlist/towns';
import { FACTION_EVENTS } from './eventlist/factions';

export const TRAIL_EVENTS: TrailEventDef[] = [...TRAIL, ...TOWNS, ...FACTION_EVENTS];
