import * as THREE from 'three';
import type { Building, World } from '../data';
import { House } from './kit';

/**
 * B-1755, from one photo taken on the terrace of B-1775 (Dec 2026). The camera spot is known, and a parked van of known
 * wheelbase sets the scale, so everything on the east (lane) and north sides is measured. NOT seen, therefore plain:
 * the south and west walls and the rooms. u runs south to north along the lane, v runs west from the lane.
 */
export function b1755(world: World, b: Building): THREE.Group {
  const a = -4.7 * Math.PI / 180, h = new House(world, b, -182.82, -808.92, Math.sin(a), -Math.cos(a), 9.1, 13);
  b.h = 8;
  const CREAM = 0xf0e7d2, OLD = 0xbdb5a4, DIRTY = 0x8f897c, ORANGE = 0xc27a5e, CLAY = 0xc99482, WOOD = 0x4a2c20, IRON = 0x24262a, WHITE = 0xffffff, DARK = 0x262422, SHUT = 0xd5ccb2, t = .22;
  const S0 = 2.38, S1 = 2.63, FL = 2.72, TOP = 7.95;      // slab under and over, upper floor, parapet top

  // ---- main block
  h.wall('v', 5.44, 12.9, 0, TOP, 8.15 - t, 8.15, CREAM); h.wall('v', 5.44, 12.9, 0, TOP, 0, t, CREAM); h.wall('u', 0, 8.15, 0, TOP, 12.9 - t, 12.9, CREAM);
  h.wall('u', 0, 8.15, FL, TOP, 5.44, 5.44 + t, CREAM, [[4.95, 5.65, 5, 6.02]]); h.wall('u', 0, 8.15, 0, FL, 5.44, 5.44 + t, CREAM);
  h.box(.1, 8.05, 7.3, 7.45, 5.55, 12.8, OLD); h.box(-.06, 5.6, TOP - .12, TOP + .02, 5.38, 5.72, OLD); h.box(-.06, .28, TOP - .12, TOP + .02, 5.44, 12.95, OLD); h.box(7.9, 8.21, TOP - .12, TOP + .02, 8.5, 12.95, OLD); h.box(-.06, 8.21, TOP - .12, TOP + .02, 12.66, 12.96, OLD);
  h.block(0, 8.15, 5.44, 12.9, 8);
  // stair tower roof: four clay slopes
  h.box(5.45, 8.3, 7.98, 8.2, 5.29, 8.62, 0xd5c2aa); h.wall('v', 5.44, 8.47, TOP - .1, 7.98, 5.6, 5.82, CREAM); h.wall('u', 5.6, 8.15, TOP - .1, 7.98, 8.25, 8.47, CREAM);
  const T = [6.88, 9.04, 6.96], e = [[5.4, 8.2, 5.24], [8.35, 8.2, 5.24], [8.35, 8.2, 8.67], [5.4, 8.2, 8.67]]; e.forEach((p, i) => h.quad([p, e[(i + 1) % 4], T], CLAY, 'clay'));

  // ---- front wing with the gable and the two orange columns
  h.wall('u', .1, 3.8, FL, 6.2, 1.15, 1.15 + t, CREAM, [[3.12, 3.72, FL, 5.6], [.2, .84, 4.95, 5.95]]); h.box(3.12, 3.72, FL, 5.6, 1.25, 1.3, WOOD);
  h.wall('v', 1.15, 5.44, FL, 6.2, 3.55, 3.8, CREAM, [[2.75, 3.65, 4.95, 6]]); h.wall('v', 1.15, 5.44, 0, 6.2, 0, t, CREAM); h.box(3.72, 3.97, FL, 6.2, 2.25, 2.55, CREAM);
  const shut = (u0: number, u1: number, v: number) => { h.box(u0, u1, 4.95, 6, v + .1, v + .14, DARK); const w = (u1 - u0) / 2; for (const s of [u0, u0 + w]) { h.box(s, s + .09, 4.95, 6, v - .02, v + .1, SHUT); h.box(s + w - .09, s + w, 4.95, 6, v - .02, v + .1, SHUT); h.box(s, s + w, 4.95, 5.15, v - .02, v + .1, SHUT); } };
  shut(.2, .84, 1.17); shut(4.95, 5.65, 5.46);
  h.box(3.6, 3.65, 4.95, 6, 2.75, 3.65, DARK); for (const v of [2.75, 3.14, 3.56]) h.box(3.6, 3.82, 4.95, 6, v, v + .09, SHUT); h.box(3.6, 3.82, 4.95, 5.15, 2.75, 3.65, SHUT);
  h.box(1.35, 2.1, 5.75, 6, .95, 1.15, 0xcfcbbf);                                                              // old air cooler over the door
  h.wall('u', 0, 3.93, S1, 4.09, 0, .15, OLD); h.wall('v', 0, 1.1, S1, 4.09, 3.78, 3.93, DIRTY); h.wall('v', 0, 1.15, S1, 4.09, 0, .15, OLD);
  h.ironRail([.4, .05], [3.55, .05], 4.09, .62); h.ironRail([3.88, .4], [3.88, 1.1], 4.09, .62);
  h.box(1.2, 1.6, 4.35, 4.85, .1, .16, 0xb9b6b8); h.box(1.95, 2.35, 4.3, 4.8, .1, .16, 0x3f5575);                  // washing on the rail
  const col = (u: number, y0: number, y1: number) => h.mesh(new THREE.CylinderGeometry(.18, .18, y1 - y0, 18), new THREE.MeshLambertMaterial({ color: ORANGE }), u, (y0 + y1) / 2, .19);
  col(.19, 4.09, 5.98); col(3.74, 4.09, 5.98); col(.19, .75, S0); col(3.74, .75, S0);
  h.box(-.05, 4, 5.98, 6.2, -.12, .3, OLD); h.box(3.72, 4.05, 5.98, 6.2, .3, 6.1, OLD); h.box(-.1, .2, 5.98, 6.2, .3, 5.44, OLD); h.box(0, 3.9, 6, 6.1, .2, 5.44, CREAM);
  // two stepped clay roofs, the lower one in front
  const roof = (y0: number, yr: number, v0: number, v1: number, ov: number) => {
    const m = 1.965, L = -ov, R = 3.93 + ov;
    h.quad([[m, yr, v0], [R, y0, v0], [R, y0, v1], [m, yr, v1]], CLAY, 'clay'); h.quad([[L, y0, v0], [m, yr, v0], [m, yr, v1], [L, y0, v1]], CLAY, 'clay');
    h.quad([[m, yr - .1, v0], [R, y0 - .1, v0], [R, y0 - .1, v1], [m, yr - .1, v1]].reverse(), DIRTY); h.quad([[L, y0 - .1, v0], [m, yr - .1, v0], [m, yr - .1, v1], [L, y0 - .1, v1]].reverse(), DIRTY);
    h.panel([0, v0 - .03], [3.93, v0 - .03], .1, [[L, y0 - .14], [m, yr - .14], [R, y0 - .14], [R, y0 + .05], [m, yr + .07], [L, y0 + .05]], DIRTY);
    h.box(m - .07, m + .07, yr - .02, yr + .07, v0, v1, DIRTY);
  };
  roof(6.22, 7.39, -.22, 1.15, .22); roof(6.22, 7.39, 1.15, 5.44, .22);
  h.panel([0, -.08], [3.93, -.08], .15, [[0, 6.2], [3.93, 6.2], [1.965, 7.28]], CREAM);
  roof(6.76, 7.93, 1.07, 5.44, -.95 + .02); h.panel([1, 1.1], [2.93, 1.1], .15, [[0, 6.75], [1.93, 6.75], [.965, 7.85]], OLD);

  // ground floor of the wing: stone dado, grills, steps
  h.wall('u', 0, 1.7, -.4, .82, 0, .2, WHITE); h.box(-.01, 1.71, -.4, .8, -.02, .21, WHITE, undefined, 'stone'); h.box(3.5, 3.98, -.4, .75, -.03, .45, WHITE, undefined, 'stone'); h.block(0, 1.7, 0, .3, 2.4); h.block(3.5, 3.93, 0, .45, 2.4);
  h.box(3.74, 3.95, -.4, .75, .4, 2.45, WHITE, undefined, 'stone'); h.box(3.72, 3.96, -.3, S0, 2.45, 5.44, WHITE, undefined, 'stone'); h.block(3.72, 3.96, .4, 5.44, 2.4); h.block(0, t, 0, 5.44, 2.4);
  for (let u = .1; u < 1.7; u += .13) h.box(u, u + .02, .82, S0, .08, .1, IRON); for (let v = .45; v < 2.45; v += .13) h.box(3.84, 3.86, .75, S0, v, v + .02, IRON);
  for (const y of [1.3, 1.9]) { h.box(.1, 1.7, y, y + .03, .08, .1, IRON); h.box(3.84, 3.86, y, y + .03, .45, 2.45, IRON); }
  h.wall('u', t, 3.72, 0, S0, 2.45, 2.6, CREAM, [[2.3, 3.1, .3, 2.2]]); h.box(2.3, 3.1, .3, 2.2, 2.55, 2.59, WOOD); h.block(t, 3.72, 2.45, 2.6, 2.4);
  h.box(t, 3.72, -.3, .3, .2, 2.45, 0x8d8f8e); h.floor(t, 3.72, 0, 2.45, .3); for (const [v, y] of [[-.45, .15], [-.9, 0]]) h.box(1.75, 3.45, -.5, y, v, .2, 0x9a9c9a);
  h.ironRail([1.72, -.9], [1.72, 0], .1, .75);

  // ---- slab and terrace over the car porch; its edge steps out, then angles back to the tower
  const edge = [[3.93, .9], [4.35, 2], [4.8, 2.95], [7.1, 3.53], [8.15, 5.44]];
  h.slab([[-.68, -.68], [4.61, -.68], [4.75, .7], [5.15, 1.7], [5.5, 2.3], [7.78, 2.78], [8.8, 4.95], [8.65, 8.2], [8.1, 8.2], [8.1, 5.5], [-.68, 5.5]], S0, S1 - .05, OLD);
  h.slab([[0, 0], [3.93, 0], ...edge, [8.1, 5.5], [0, 5.5]], S1 - .05, FL, DIRTY);
  h.box(8.15, 8.65, S0, S1 - .05, 8.2, 10.4, OLD);
  for (let i = 0; i + 1 < edge.length; i++) { h.run(edge[i], edge[i + 1], .15, S1, 3.02, DIRTY); h.ironRail(edge[i], edge[i + 1], 3.02, .68); }
  for (const [u, v] of [[4.62, 2.95], [6.8, 3.4]]) { h.box(u - .02, u + .3, S1, 3.72, v, v + .32, CREAM); h.box(u - .1, u + .38, 3.72, 3.85, v - .08, v + .4, OLD); }
  h.panel([4.57, 5.05], [5.9, 5.05], .6, [[0, 6.08], [1.33, 6.08], [1.33, 6.22], [0, 6.22]], OLD);                      // sunshade over the window
  // ladder, rolled pipe and drum left on the terrace
  for (const s of [0, .42]) h.panel([4.1 + s, 4.2], [5.9 + s, 4.2], .05, [[1.75, FL], [1.82, FL], [.1, 6.9], [.03, 6.9]], WOOD);
  for (let i = 0; i < 12; i++) { const y = 3 + i * .33, u = 4.1 + 1.78 - (y - FL) * .41; h.box(u, u + .44, y, y + .035, 4.2, 4.24, WOOD); }
  h.mesh(new THREE.TorusGeometry(.62, .05, 8, 30), new THREE.MeshLambertMaterial({ color: IRON }), 5.3, FL + .66, 5.3);
  h.mesh(new THREE.CylinderGeometry(.27, .27, .8, 16).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x2f6f9c }), 5.4, FL + .28, 4.2);

  // ---- car porch: chamfered arches on a stone-clad pier
  h.panel([3.93, 2.95], [7.1, 3.53], .3, [[0, S0], [3.22, S0], [3.22, 1.27], [2.85, 1.27], [2.1, 1.9], [.75, 1.9], [0, 1.3]], CREAM);
  h.panel([7.12, 3.5], [8.15, 5.44], .28, [[0, S0], [2.2, S0], [2.2, 1.15], [1.95, 1.5], [1.35, 1.95], [.95, 1.95], [.4, 1.3], [0, 1.27]], CREAM);
  h.box(6.77, 7.12, -.3, 1.28, 3.42, 3.8, WHITE, undefined, 'stone'); h.block(6.77, 7.12, 3.42, 3.8, 2.4);
  h.box(3.95, 7.9, -.3, S0, 5.36, 5.45, WHITE, undefined, 'stone'); h.mesh(new THREE.CylinderGeometry(.05, .05, 2.5, 8), new THREE.MeshLambertMaterial({ color: 0xdedbd0 }), 7.2, 1.1, 3.42);
  h.ceiling(0, 8.1, 0, 5.44, 2.4, 7.5);

  // ---- north side: sunshade, windows, pipes, and the second gable with its balcony
  h.box(8.1, 8.52, 6.12, 6.26, 5.44, 8.95, OLD); h.box(8.15, 8.32, S0, 6.12, 7.05, 7.5, CREAM);
  for (const [v0, v1, y0, y1] of [[6.07, 6.61, 5.1, 5.92], [6.03, 6.55, 1.8, 2.36], [7.65, 7.92, 5, 5.8], [7.6, 7.95, 1.6, 2.36]]) h.grill(1, 8.15, v0, v1, y0, y1, 0x3a3a36, 0x8d887a);
  for (const [v, c] of [[8.1, 0x2f6a5a], [8.3, 0x4a4f4c]]) h.box(8.15, 8.24, 0, 6.1, v, v + .08, c);
  h.box(8.15, 8.2, 7.05, 7.12, 6.9, 7.6, 0x6d8a83);
  h.slab([[8.1, 9.07], [9.06, 9.07], [9.06, 12.9], [8.1, 12.9]], S0, FL, OLD);
  h.wall('u', 8.15, 9.06, S1, 4.22, 9.07, 9.22, CREAM); h.wall('v', 9.07, 12.9, S1, 4.22, 8.91, 9.06, OLD); h.ironRail([8.15, 9.1], [8.85, 9.1], 4.22, .62); h.ironRail([9.02, 9.35], [9.02, 12.8], 4.22, .62);
  h.box(8.8, 9.14, S1, 4.92, 9.0, 9.34, CREAM); h.box(8.72, 9.22, 4.92, 5.06, 8.92, 9.42, OLD);
  h.box(8.72, 9.06, S1, 6.05, 10.6, 11, CREAM); h.box(8.72, 9.06, S1, 6.05, 12.6, 12.9, CREAM); h.wall('v', 9.07, 12.9, 0, S0, 8.84, 9.06, CREAM); h.wall('u', 8.15, 9.06, 0, S0, 9.07, 9.22, CREAM); h.block(8.15, 9.06, 9.07, 12.9, 8);
  h.grill(1, 8.15, 9.7, 10.3, 4.9, 5.9, DARK, 0x8d887a); h.box(8.15, 8.19, FL, 4.9, 11.2, 12, WOOD);
  const E0 = 8.85, E1 = 13.11, M = 10.98, yb = 6.14, yt = 7.85, N = 9.3, B = 7.88;
  h.quad([[N, yb, E0], [N, yt, M], [B, yt, M], [B, yb, E0]], CLAY, 'clay'); h.quad([[N, yt, M], [N, yb, E1], [B, yb, E1], [B, yt, M]], CLAY, 'clay');
  h.quad([[N, yb - .1, E0], [N, yt - .1, M], [B, yt - .1, M], [B, yb - .1, E0]].reverse(), DIRTY); h.quad([[N, yt - .1, M], [N, yb - .1, E1], [B, yb - .1, E1], [B, yt - .1, M]].reverse(), DIRTY);
  h.panel([9.1, 9.0], [9.1, 12.96], .14, [[0, 6.1], [3.96, 6.1], [1.98, 7.68]], OLD); h.panel([N, E0], [N, E1], .1, [[0, yb - .15], [2.13, yt - .16], [4.26, yb - .15], [4.26, yb + .04], [2.13, yt + .06], [0, yb + .04]], DIRTY);
  h.box(8.15, N, 5.98, 6.12, E0 + .05, E1 - .05, OLD);

  // ---- brick-paved yard, gate, vehicles
  const pave = [[3.98, 5.3], [3.98, -.6], [8.2, -5.3], [11.3, -5.3], [11.6, -1], [9.2, 2.6], [8.1, 5.3]], cu = 7.6, cv = -.6;
  pave.forEach((p, i) => { const q = pave[(i + 1) % pave.length], y = (r: number[]) => Math.max(h.ground(r[0], r[1]) + .05, -.3); h.quad([q, [cu, cv], p].map(r => [r[0], y(r), r[1]]), 0x93705f); });
  const g = (u: number, v: number) => h.ground(u, v), gy = g(9.6, -5.4);
  for (const u of [8, 11.12]) { h.box(u, u + .42, gy - .5, gy + 1.5, -5.6, -5.18, CREAM); h.box(u - .1, u + .52, gy + 1.5, gy + 1.6, -5.7, -5.08, OLD); h.box(u - .06, u + .48, gy + 1.6, gy + 1.92, -5.66, -5.12, OLD, [u + .1, u + .32, -5.5, -5.28]); h.block(u, u + .42, -5.6, -5.18, 1.9); }
  const leaf = (p: number[], q: number[]) => {      // rises to the middle, with a loop on every bar
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), top = (s: number) => 1.3 + .38 * Math.sin(s / L * Math.PI / 2);
    for (let i = 0; i <= 11; i++) { const s = (L - .03) * i / 11, y = gy + top(s); h.panel(p, q, .03, [[s, gy + .08], [s + .025, gy + .08], [s + .025, y], [s, y]], WOOD); h.panel(p, q, .02, [[s - .03, y + .06], [s + .012, y], [s + .055, y + .06], [s + .012, y + .16]], WOOD); }
    for (const y of [.1, .75]) h.run(p, q, .035, gy + y, gy + y + .05, WOOD); for (let i = 0; i < 8; i++) { const s = L * i / 8, r = L * (i + 1) / 8; h.panel(p, q, .035, [[s, gy + top(s) - .08], [r, gy + top(r) - .08], [r, gy + top(r) - .03], [s, gy + top(s) - .03]], WOOD); }
    h.blockRun(p, q, .08, 1.6);
  };
  leaf([8.42, -5.4], [9.76, -5.4]); leaf([11.1, -5.36], [10.95, -4.03]);      // right leaf stands open so you can walk in
  const car = (u: number, v: number, turn: number, build: (put: (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number, t?: number[]) => void) => void, wb: number, half: number, len: number) => {
    const c = Math.cos(turn), s = Math.sin(turn), W = (x: number, z: number) => [u + x * c - z * s, v + x * s + z * c], y = Math.max(g(u, v) + .05, -.3);
    build((x0, x1, y0, y1, z0, z1, k, t = [x0, x1, z0, z1]) => {
      const lo = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => W(x, z)), up = [[t[0], t[2]], [t[1], t[2]], [t[1], t[3]], [t[0], t[3]]].map(([x, z]) => W(x, z));
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; h.quad([[lo[i][0], y + y0, lo[i][1]], [lo[j][0], y + y0, lo[j][1]], [up[j][0], y + y1, up[j][1]], [up[i][0], y + y1, up[i][1]]], k); }
      h.quad(up.map(p => [p[0], y + y1, p[1]]), k);
    });
    for (const x of [-half + .1, half - .1]) for (const z of [-wb / 2, wb / 2]) { const [a1, b1] = W(x, z); h.mesh(new THREE.CylinderGeometry(.28, .28, .18, 16).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x1c1d1f }), a1, y + .28, b1, -turn); }
    h.blockRun(W(0, -len / 2), W(0, len / 2), half * 2, 1.5);
  };
  car(10.52, -1.42, -.36, put => {      // boxy van, tail to the lane
    const P = 0xb9b7ae, G = 0x2b3034;
    put(-.7, .7, .25, .95, -1.68, 1.68, P); put(-.7, .7, .62, .74, -1.69, 1.69, 0x4b4d4a); put(-.695, .695, .95, 1.62, -1.62, 1.35, G, [-.62, .62, -1.5, .85]); put(-.64, .64, 1.6, 1.74, -1.52, .9, 0xdad9d2, [-.6, .6, -1.45, .82]);
    for (const z of [-1.6, -.62, .32]) for (const x of [-.71, .63]) put(x, x + .08, .95, 1.64, z, z + .1, P, x < 0 ? [x + .08, x + .16, z + .1, z + .2] : [x - .08, x, z + .1, z + .2]);
    for (const x of [-.7, .56]) put(x, x + .14, .5, .85, -1.71, -1.66, 0xa3261f);
    for (const x of [-.55, .5]) put(x, x + .04, 1.84, 1.88, -1.4, .6, IRON); for (let z = -1.4; z <= .6; z += .33) put(-.55, .54, 1.83, 1.86, z, z + .03, IRON);
  }, 1.84, .7, 3.37);
  car(6, 3.35, -.12, put => {      // dark saloon in the porch, tail out
    const P = 0x34302f, G = 0x15181a;
    put(-.86, .86, .25, .95, -2, 2, P, [-.82, .82, -1.95, 1.95]); put(-.78, .78, .95, 1.45, -1.55, 1.1, G, [-.6, .6, -.85, .45]); put(-.6, .6, 1.44, 1.5, -.88, .48, P); for (const x of [-.84, .4]) put(x, x + .44, .66, .82, -2.02, -1.95, 0xa3261f);
  }, 2.5, .86, 4);

  // ---- hedges and poles along the lane
  const GREEN = [0x8c9c78, 0x7c9068, 0x98a080, 0x6c8058, 0xa09c78];
  h.thicket([[-7, -5.9], [0, -5.9], [7.1, -5.7]], 1.15, .85, GREEN, 11); h.thicket([[12.1, -5.9], [14.6, -6.8], [17.5, -7.5], [21, -8.1]], 1.75, .95, GREEN, 12);
  h.thicket([[-9, -13.2], [-3, -13.6], [4, -14.3], [9.4, -14.9], [13, -15.6]], 2.2, 1.6, [0x84986c, 0x748c5c, 0x90a074, 0x647c50, 0xa0a47c], 13);      // wild growth on the B-1775 side
  const pole = (u: number, v: number, H: number, r: number, c: number) => { h.mesh(new THREE.CylinderGeometry(r * .75, r, H, 10), new THREE.MeshLambertMaterial({ color: c }), u, g(u, v) + H / 2 - .1, v); h.block(u - r, u + r, v - r, v + r, H); };
  pole(.1, -7.1, 7.8, .13, 0x6d5442); pole(10.7, -11.4, 7.4, .14, 0x5d5348); pole(14.1, -13.1, 4.6, .07, 0x8b8f8d);
  h.box(-.2, .3, 7.35, 7.45, -7.2, -6.9, IRON); h.box(10.2, 11.2, 7, 7.1, -11.45, -11.35, IRON); h.box(-.2, .4, g(0, -7) + 2.3, g(0, -7) + 3, -7.28, -7.25, 0xe2d23a);      // yellow board, left blank
  for (const k of [-.12, .22]) { h.wire([.1 + k, 7.45, -7.1], [10.7 + k, 7.1, -11.4], .35); h.wire([10.7 + k, 7.1, -11.4], [33 + k, 7.6, -13.6], .7); h.wire([.1 + k, 7.45, -7.1], [-30 + k, 7.6, -7.2], .8); }
  h.wire([10.7, 6.9, -11.4], [3.6, 5.9, .1], .4);
  return h.finish();
}
