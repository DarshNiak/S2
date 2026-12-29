import * as THREE from 'three';
import type { Building, World } from '../data';
import { House } from './kit';

/**
 * White two-storey house at the junction (map outlines B-1716 and B-1717 together), from the B-1775 rear balcony photo (Dec 2026).
 * Seen through trees from 45 m: width, heights, balcony, dark verandah and tin roof are from the photo; the rest is plain.
 * The photo puts it 3 m east of the satellite outline, like both roads here.
 */
export function b1716(world: World, b: Building): THREE.Group {
  const W = 13.4, D = 13.1, h = new House(world, b, -191.7, -873, 1, 0, W, D), WHITE = 0xffffff, SHADE = 0xbdbdb6, DARK = 0x2a2c2f, TIN = 0xe6e4d2, t = .22;
  b.h = 6.9;
  h.wall('u', 0, W, -.4, 2.6, 0, t, WHITE, [[1.2, 2, .9, 2], [8.2, 9.2, 0, 2.1], [10.4, 11.6, .9, 2]]); h.box(.3, W - .3, 0, 2.4, .5, .6, DARK);
  h.wall('v', 0, D, -.4, 6.3, 0, t, WHITE, [[3, 4, 3.6, 4.8], [8, 9, 3.6, 4.8]]); h.wall('v', 0, D, -.4, 6.3, W - t, W, WHITE, [[3.5, 4.6, 3.6, 4.8], [8, 9, 3.6, 4.8], [3.5, 4.6, .9, 2]]); h.wall('u', 0, W, -.4, 6.3, D - t, D, WHITE); h.box(.5, W - .5, 0, 5.4, 2.9, D - .5, SHADE);
  h.block(0, W, 0, D, 6.5);
  // upper floor: solid west part, open verandah behind the balcony
  h.box(0, W, 2.6, 2.8, 0, D, WHITE); h.wall('u', 0, 3.4, 2.8, 5.9, 0, t, WHITE); h.box(3.4, 3.75, 2.8, 5.8, 0, .35, WHITE); h.box(W - .35, W, 2.8, 5.5, 0, .35, WHITE); h.box(8.6, 8.8, 2.8, 5.5, .1, .3, 0x8a8c8c);
  h.wall('u', 3.4, 7.2, 2.8, 5.6, 2.6, 2.75, WHITE, [[4.8, 5.7, 2.8, 4.9]]); h.box(4.8, 5.7, 2.8, 4.9, 2.7, 2.74, 0x6c675d); h.box(7.2, W - t, 2.8, 5.6, 2.5, 2.7, DARK);
  // balcony with round balusters, its corner cut at an angle on the east
  h.slab([[2.6, .1], [2.6, -1], [3.2, -1.3], [12.2, -1.3], [13.4, -.5], [13.4, .1]], 2.45, 2.8, WHITE);
  const edge = [[2.7, -1], [3.2, -1.25], [12.2, -1.25], [13.3, -.45]];
  for (let i = 0; i < 3; i++) { h.run(edge[i], edge[i + 1], .14, 2.8, 3, WHITE); h.run(edge[i], edge[i + 1], .18, 3.62, 3.78, WHITE); }
  h.run([9.8, -1.26], [12.2, -1.26], .14, 3, 3.62, WHITE); h.run([12.2, -1.25], [13.3, -.45], .14, 3, 3.62, WHITE);
  const post = new THREE.LatheGeometry([[.05, 0], [.075, .08], [.095, .22], [.05, .4], [.045, .52], [.07, .62]].map(([x, y]) => new THREE.Vector2(x, y)), 8), geo = new THREE.InstancedMesh(post, new THREE.MeshLambertMaterial({ color: WHITE }), 32);
  for (let i = 0; i < 32; i++) { const [x, z] = h.at(3.3 + i * .205, -1.17); geo.setMatrixAt(i, new THREE.Matrix4().setPosition(x, h.y0 + 3, z)); } geo.computeBoundingSphere(); h.group.add(geo);
  // tin roof falling to the road, ribs every 60 cm
  const top = 6.75, low = 5.55; h.quad([[2.9, low + .3, -.7], [14.1, low, -.7], [14.1, top, 5], [2.9, top, 5]], TIN); h.quad([[2.9, top - .04, 5], [14.1, top - .04, 5], [14.1, low - .04, -.7], [2.9, low + .26, -.7]], 0x8b8d88);
  for (let u = 3.1; u < 14; u += .6) { const y = low + .3 * (14.1 - u) / 11.2; h.quad([[u, y + .04, -.7], [u + .08, y + .04, -.7], [u + .08, top + .04, 5], [u, top + .04, 5]], 0xcfcdbb); }
  h.quad([[7, top - .1, 4.2], [11, top - .1, 4.2], [11, top + .25, 5.6], [7, top + .25, 5.6]], 0x7d7468); h.box(0, W, 6.2, 6.4, 0, D, SHADE); h.wall('u', 0, 3, 5.9, 6.6, 0, t, WHITE); h.wall('v', 0, D, 6.3, 6.7, 0, t, WHITE); h.wall('u', 0, W, 6.3, 6.7, D - t, D, WHITE); h.wall('v', 0, D, 6.3, 6.7, W - t, W, WHITE);
  return h.finish();
}
/** Its other half is drawn by B-1716. */
export function b1717(_world: World, b: Building): THREE.Group { b.open = true; b.h = 6.9; return new THREE.Group(); }
