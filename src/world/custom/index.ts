import type * as THREE from 'three';
import type { Building, World } from '../data';
import { b1716, b1717 } from './b1716';
import { b1755 } from './b1755';
import { b1775 } from './b1775';

/** Houses rebuilt from photos, by code. Everything else gets the automatic look. */
export const CUSTOM: Record<string, (world: World, b: Building) => THREE.Group> = { 'B-1716': b1716, 'B-1717': b1717, 'B-1755': b1755, 'B-1775': b1775 };
