import type * as THREE from 'three';
import type { Building, World } from '../data';
import { b1775 } from './b1775';

/** Houses rebuilt from photos, by code. Everything else gets the automatic look. */
export const CUSTOM: Record<string, (world: World, b: Building) => THREE.Group> = { 'B-1775': b1775 };
