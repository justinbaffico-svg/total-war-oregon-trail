/** Procedural static models. Stable API: see docs/DESIGN.md row F. All geometry: position, normal, color, glow, sway. */
import type * as THREE from 'three';
import type { ArchStyle, LandmarkId, PropKind, StructureKind, TreeKind } from '@/core/types';
import { makeStructure } from './buildings';
import { makeLandmark } from './landmarks';
import { makeSettlement } from './settlement';
import { makeTree } from './trees';
import { makeWall } from './walls';
import { makeProp } from './props';
export { structureMaterial, foliageMaterial, structureUniforms, type StructureMatOpts } from './material';
export function buildStructure(kind: StructureKind, arch: ArchStyle, w: number, d: number, h: number, seed: number, color: string): THREE.BufferGeometry { return makeStructure(kind, arch, w, d, h, seed, color); }
export function buildLandmark(id: LandmarkId, color: string): THREE.BufferGeometry { return makeLandmark(id, color); }
export function buildSettlement(o: { region: string; level: number; arch: ArchStyle; walls: number; landmark?: LandmarkId; seed: number; color: string }): THREE.BufferGeometry { return makeSettlement(o); }
export function buildWall(arch: ArchStyle, len: number, height: number, level: number, part: 'wall' | 'gate' | 'tower' | 'rubble'): THREE.BufferGeometry { return makeWall(arch, len, height, level, part); }
export function buildTree(kind: TreeKind, lod: 0 | 1, seed: number): THREE.BufferGeometry { return makeTree(kind, lod, seed); }
export function buildProp(kind: PropKind, seed: number, color?: string): THREE.BufferGeometry { return makeProp(kind, seed, color); }
