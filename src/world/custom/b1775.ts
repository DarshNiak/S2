import * as THREE from 'three';
import type { Building, World } from '../data';
import { palmParts } from '../trees';
import { drive } from './drive';
import { farm } from './farm';
import { House } from './kit';

/**
 * B-1775, from two photos (Dec 2026); the entrance is in drive.ts. Positions were solved from both photos together, so the front and the
 * parts of the sides that are visible are measured. NOT seen, therefore plain: the back wall, the rooms inside.
 * The satellite outline is house + car shed; the house itself is 6.6 m wide and 15.9 m deep and faces west.
 */
export function b1775(world: World, b: Building): THREE.Group {
  const W = 6.6, D = 15.9, [nwx, nwz, swx, swz] = [b.pts[4], b.pts[5], b.pts[6], b.pts[7]], l = Math.hypot(swx - nwx, swz - nwz), ux = (swx - nwx) / l, uz = (swz - nwz) / l;
  const h = new House(world, b, swx - ux * W, swz - uz * W, ux, uz, W, D);
  b.h = 9.3;
  const MINT = 0xcdd6c8, ROUGH = 0xd6d2bd, BLUE = 0x7e889c, WHITE = 0xe2e3e6, DARK = 0x4a4744, GREY = 0x8d9096, FLOOR = 0x9b968c, SHADE = 0x77796f, TIN = 0xb9bcb8, IRON = 0x24282a, t = .22;

  // ---- open parking under the house
  h.box(-.1, W, -1, 0, 0, D, FLOOR); h.floor(-.1, W, 0, D, 0);
  h.box(.04, W - .04, 2.3, 2.5, .05, D - .04, SHADE); h.ceiling(0, W, 0, D, 2.3, 9.3);
  const pillar = (u: number, v: number, w = .42) => { h.box(u, u + w, 0, 2.3, v, v + w, MINT); h.block(u, u + w, v, v + w, 2.3); };
  pillar(.03, .02, .48); for (const v of [4.1, 8.1, 12.1, 15.4]) pillar(.03, v); for (const v of [4.1, 8.1, 12.1, 15.4]) pillar(3.05, v);
  const slits = [3.55, 4.12, 4.71, 5.3, 5.88].map(u => [u, u + .2, .28, 2.25] as [number, number, number, number]);
  h.wall('u', 3.04, W, 0, 2.98, 0, t, MINT, slits); h.block(3.04, W, 0, t, 2.98);
  h.wall('u', 0, 3.04, 2.26, 2.98, 0, t, MINT);
  h.box(1.35, 2.01, 2.43, 2.8, -.03, 0, 0x35373a); h.box(1.39, 1.97, 2.47, 2.76, -.04, -.03, 0x1c1d1f);           // name plate, left blank
  for (let i = 0; i < 12; i++) h.box(3.4, 4.6, 0, .19 * (i + 1), 2.2 + i * .27, 2.2 + (i + 1) * .27, 0xb4afa3);  // stairs
  h.block(3.4, 4.6, 2.2, 5.5, 2.3); h.box(4.62, 4.66, .1, 2.3, 1.4, 5.6, 0x2f9c74);                              // green net

  // ---- side and back walls
  h.wall('v', 0, 2.6, 0, 6.68, W - t, W, ROUGH, [[.66, .8, 5.86, 6.42], [1.24, 1.38, 5.86, 6.42], [1.8, 1.94, 5.86, 6.42]]);
  h.wall('v', 2.6, D, 0, 9.35, W - t, W, ROUGH); h.block(W - t, W, 0, D, 9);
  const slot: [number, number, number, number] = [.95, 1.3, 3.2, 8];
  h.wall('v', 0, 2.5, 2.98, 9.35, 0, t, MINT, [slot]); h.wall('v', 0, 2.5, 2.62, 8.9, -.09, 0, BLUE, [slot]);
  h.box(-.1, .05, 2.5, 2.98, 0, 2.5, MINT); h.wall('v', 2.5, 15.4, 2.5, 9.35, 0, t, MINT); h.wall('u', 0, W, 2.5, 9.35, D - t, D, MINT);
  for (let y = 3; y < 9.1; y += .52) h.box(-.012, 0, y, y + .03, 2.5, 6.2, 0x8c958a);                            // grooves in the plaster
  h.box(.95 - 1, .02, 3.45, 3.48, .9, 1.35, 0xc4c8cc); h.box(-.05, .02, 3.65, 3.68, .9, 1.35, 0xc4c8cc);
  h.box(-.5, 0, 4.42, 4.5, .75, 1.5, 0x3b3b3b);                                                                  // small dark awning

  // ---- first floor verandah
  h.wall('u', 0, W, 2.98, 4.72, 0, t, MINT, [[.36, 3.12, 2.98, 4.6], [3.52, 6.31, 2.98, 4.6]]);
  h.wall('u', t, W - t, 2.5, 5.0, 2.6, 2.75, DARK); h.box(t, W - t, 4.6, 4.95, t, 2.6, SHADE); h.wall('v', t, 2.6, 2.98, 4.6, t, t + .03, 0x6d6f66, [slot]); h.box(W - t - .03, W - t, 2.98, 4.6, t, 2.6, 0x6d6f66); h.box(t, W - t, 2.5, 2.96, t, 2.6, FLOOR);
  for (const [u, w, y, hh, c] of [[1, .9, 2.55, 2, 0x5b3a25], [2.6, .8, 3.3, 1, 0x20262a], [4.2, .8, 3.3, 1, 0x20262a], [5.3, .8, 3.3, 1, 0x20262a]]) h.box(u, u + w, y, y + hh, 2.55, 2.6, c);
  h.railing(.36, 3.12, 2.98, .78, .06, 3); h.railing(3.52, 6.31, 2.98, .78, .06, 3);
  h.quad([[-.35, 4.44, -.72], [7, 4.4, -.72], [7, 4.66, .02], [-.35, 4.66, .02]], TIN); h.quad([[-.35, 4.65, .02], [7, 4.65, .02], [7, 4.39, -.72], [-.35, 4.43, -.72]], 0xc4c2b0);

  for (let i = 0; i < 9; i++) { const u = -.2 + i * .85; h.rod([u, 4.4, -.68], [u, 4.6, 0], .014, IRON); } h.rod([-.35, 4.42, -.7], [7, 4.38, -.7], .014, IRON);      // struts under the sheet
  // ---- second floor: blue tower with the white frame
  h.wall('u', 0, 3.42, 4.72, 9.35, 0, t, MINT, [[.75, 2.35, 5.75, 7.57]]);
  h.wall('u', -.09, 3.42, 4.72, 8.45, -.07, 0, BLUE, [[.6, 2.55, 4.72, 7.7]]);
  for (const y of [5.35, 5.95, 6.55, 7.15, 7.75]) { h.box(2.72, 3.42, y, y + .025, -.078, -.07, 0x59627a); h.box(-.09, .44, y, y + .025, -.078, -.07, 0x59627a); }
  h.wall('u', .46, 2.68, 4.7, 7.81, -.2, 0, WHITE, [[.75, 2.35, 5.75, 7.57], [.75, 2.35, 4.86, 5.75]]); h.box(.75, 2.35, 4.86, 5.75, -.12, 0, WHITE);
  h.railing(.75, 2.35, 5.75, .66, .05, 2); h.wall('u', t, 3.42, 4.95, 8.5, 2.6, 2.75, 0x8d9288, [[1.1, 2, 4.95, 7]]); h.box(1.1, 2, 4.95, 7, 2.68, 2.74, 0x5b3a25);
  h.box(t, 3.42, 8.05, 8.25, t, 2.6, SHADE); h.box(.81, 2.48, 9, 9.1, -.012, 0, 0xb29c7c);
  h.wall('v', t, 2.6, 4.72, 9.35, 3.3, 3.42, ROUGH);
  // slim wing beside the tower, then the terrace parapet with its diamonds
  h.wall('u', 3.42, 4.5, 4.72, 8.2, 0, t, MINT, [[3.64, 3.79, 5.85, 7.6], [4.03, 4.2, 5.85, 7.6]]); h.box(4.42, 4.5, 6.4, 8.2, 0, .5, GREY);
  h.wall('u', 4.5, W, 4.72, 6.66, 0, t, MINT); h.box(6.36, W + .02, 6.66, 6.74, 0, .24, MINT);
  for (let i = 0; i < 6; i++) { const u = 3.74 + i * .497, r = .095, y = 5.26; h.quad([[u, y - r, -.015], [u + r, y, -.015], [u, y + r, -.015], [u - r, y, -.015]], GREY); }
  h.box(3.42, W - t, 4.95, 5.05, t, 2.6, FLOOR);
  h.wall('u', 3.42, W, 4.95, 9.35, 2.6, 2.75, MINT, [[4.4, 5.3, 5.05, 7.1]]); h.box(4.4, 5.3, 5.05, 7.1, 2.68, 2.74, 0x5b3a25);
  h.wall('v', 0, 2.6, 8, 8.2, 3.42, 4.5, GREY, []); h.box(4.5, W, 8, 8.2, 1.75, 2.6, GREY);                      // sunshade round the terrace

  // ---- windows
  h.boxWindow(1, W, 3.45, 5.3, 3.25, 4.8, .45, GREY); h.boxWindow(1, W, 3.45, 5.3, 6.25, 7.8, .45, GREY);
  for (const y of [5.75, 8.75]) { h.box(W, W + .05, y - .08, y + .98, 7.7, 8.85, WHITE); h.grill(1, W + .05, 7.8, 8.75, y, y + .9, 0xb4bbb8, 0xd3d6d3); }
  for (const y of [4.3, 7.4]) { h.grill(1, W, 10.4, 10.8, y, y + .6); h.box(W, W + .35, y + .68, y + .78, 10.25, 10.95, GREY); }
  h.boxWindow(1, W, 12.4, 14.1, 4.8, 7.7, .45, GREY, 6.1);
  h.boxWindow(-1, 0, 6.95, 8.1, 4.7, 7.8, .45, BLUE, 5.6); h.grill(-1, 0, 7.2, 8, 3, 4.6);
  h.boxWindow(-1, 0, 10.7, 12.4, 6.1, 7.6, .45, BLUE); h.boxWindow(-1, 0, 10.7, 12.4, 3.4, 4.8, .45, BLUE);
  h.grill(-1, 0, 5, 5.4, 7.1, 7.75); h.box(-.35, 0, 7.82, 7.92, 4.9, 5.5, GREY);
  for (const [u0, u1, v, y0] of [[-.12, 0, 6.3, 0], [-.12, 0, 6.55, 0], [W, W + .11, 2.95, 0], [W, W + .11, 9.9, 0]]) h.box(u0, u1, y0, 9, v, v + .11, u0 < 0 ? 0x8b93a0 : 0xc9c8bd); // drain pipes

  // ---- roof: slab, parapet at 9.35 m, stair cabin, water tank, solar panels
  h.box(t, W - t, 8.4, 8.55, 2.7, D - t, FLOOR); h.box(t, 3.3, 8.4, 8.55, t, 2.7, FLOOR);
  h.box(4.1, W, 9.35, 11.25, 6.8, 9.7, ROUGH); h.box(4.1, W - t, 8.55, 9.35, 6.8, 9.7, ROUGH); h.box(4, W + .08, 11.25, 11.37, 6.7, 9.8, MINT);
  const lam = (color: number) => new THREE.MeshLambertMaterial({ color }), black = lam(0x24262a);
  h.mesh(new THREE.CylinderGeometry(.55, .58, 1.05, 18), black, 5.1, 11.9, 7.7); h.mesh(new THREE.CylinderGeometry(.24, .52, .2, 18), black, 5.1, 12.5, 7.7);
  for (let i = 0; i < 4; i++) h.mesh(new THREE.TorusGeometry(.575, .025, 5, 18).rotateX(Math.PI / 2), black, 5.1, 11.55 + i * .24, 7.7);
  // solar panel: high edge north, low edge south, about 21 degrees
  const N0 = -.16, S0 = 3.4, hi = 12.6, lo = 11.2, V0 = 4, V1 = 8.8, at = (k: number) => [N0 + (S0 - N0) * k, hi + (lo - hi) * k];
  const strip = (k0: number, k1: number, v0: number, v1: number, up: number, color: number, below: boolean) => { const [a, ya] = at(k0), [c, yc] = at(k1), q = [[a, ya + up, v0], [c, yc + up, v0], [c, yc + up, v1], [a, ya + up, v1]]; h.quad(below ? q.reverse() : q, color); };
  strip(0, 1, V0, V1, 0, 0x1d2a44, false); strip(0, 1, V0, V1, -.04, 0x9b9d9c, true);
  for (let i = 0; i <= 4; i++) { const v = V0 + (V1 - V0 - .05) * i / 4; strip(0, 1, v, v + .05, .01, 0xc8ccd0, false); strip(0, 1, v, v + .06, -.1, 0x595c5e, true); }
  for (const k of [.02, .34, .66, .96]) strip(k, k + .02, V0, V1, -.12, 0x595c5e, true);
  strip(.49, .51, V0, V1, .01, 0xc8ccd0, false);
  for (const v of [V0 + .5, (V0 + V1) / 2, V1 - .5]) for (const k of [.08, .9]) { const [u, y] = at(k); h.box(Math.max(.05, u), Math.max(.05, u) + .06, 8.5, y - .1, v, v + .06, GREY); }

  // ---- car shed on the left
  const shed = (u: number) => 2.12 + (u + 4.3) * .055;
  const WOOD = 0x8a5a34, B = 6.4, U = -3.1;      // rear corner of the roof, from the balcony photo
  {      // milky clear sheet, bright from below
    const g = new THREE.BufferGeometry(), q = [[-4.4, -1.1], [.6, -1.1], [.6, B], [U, B]].map(([u, v]) => { const [x, z] = h.at(u, v); return [x, h.y0 + shed(u), z]; });
    g.setAttribute('position', new THREE.Float32BufferAttribute(q.flat(), 3)); g.setIndex([0, 2, 1, 0, 3, 2]); g.computeVertexNormals();
    h.group.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xc8ced2, emissive: 0x7c8488, transparent: true, opacity: .85, side: THREE.DoubleSide, depthWrite: false })));
    for (const k of [0, .25, .5, .75, 1]) { const a = [-4.3 + 4.75 * k, -1], b = [U + (.45 - U) * k, B]; h.rod([a[0], shed(a[0]) - .05, a[1]], [b[0], shed(b[0]) - .05, b[1]], .025, WOOD); }
  }
  for (let i = 0; i <= 8; i++) { const v = -1 + i * .915, a = -4.3 + (U + 4.3) * i / 8; h.quad([[a, shed(a) - .06, v], [.6, shed(.6) - .06, v], [.6, shed(.6) - .06, v + .06], [a, shed(a) - .06, v + .06]], WOOD); h.quad([[a, shed(a) - .12, v], [.6, shed(.6) - .12, v], [.6, shed(.6), v], [a, shed(a), v]], WOOD); }
  for (const [u, v] of [[-4.2, -.9], [-.12, -.95], [-3.6, 3], [-3, 6.2], [-1.6, 6.2]]) { h.box(u, u + .07, -.8, 1.35, v, v + .07, IRON); h.box(u, u + .07, 1.35, shed(u), v, v + .07, WOOD); }
  h.box(-4.3, -.1, -1, -.06, -1, 6.4, 0x8a7a63); h.floor(-4.3, -.1, -1, 6.4, -.06);
  // parked white saloon, tail towards the lane
  const c0 = -3.35, c1 = -1.68, body = 0xe9ebec, glass = 0x2a3238, g = -.06;
  h.box(c0, c1, g + .24, g + .86, .3, 4.45, body, [c0 + .05, c1 - .05, .34, 4.4]); h.box(c0 + .1, c1 - .1, g + .86, g + 1.36, .85, 3.35, glass, [c0 + .28, c1 - .28, 1.5, 2.75]); h.box(c0 + .27, c1 - .27, g + 1.355, g + 1.42, 1.45, 2.8, body);
  for (const u of [c0 + .04, c1 - .34]) h.box(u, u + .3, g + .55, g + .8, .28, .34, 0xa3231f);
  h.box(c0 + .02, c1 - .02, g + .24, g + .42, .24, .5, body);
  for (const u of [c0 + .08, c1 - .08]) for (const v of [1.05, 3.65]) h.mesh(new THREE.CylinderGeometry(.3, .3, .2, 16).rotateZ(Math.PI / 2), black, u, g + .3, v);
  h.block(c0, c1, .3, 4.45, 1.4);

  // ---- hedge, gate and palm at the lane
  const gy = (u: number, v: number) => world.heightAt(...h.at(u, v)) - h.y0;
  h.group.add(farm(world, h)); const GREENISH = [0xa8b898, 0x94a884, 0xb4b490, 0xa09c80], FLAME = [0xe87c60, 0xe06450, 0xd89474, 0xb8a080];
  h.hedge(3.1, -7.1, 11.6, -7.1, 1.15, .85, GREENISH, 2, FLAME); h.hedge(11.6, -7.1, 11.4, 5, 1.1, .8, GREENISH, 3, FLAME);
  const bars = (u0: number, v0: number, u1: number, v1: number, y: number, top: number, n: number) => {
    for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n, v = v0 + (v1 - v0) * i / n; h.box(u - .02, u + .02, y + .08, y + top, v - .02, v + .02, IRON); }
    for (const q of [.12, top - .06]) h.box(Math.min(u0, u1) - .02, Math.max(u0, u1) + .02, y + q, y + q + .06, Math.min(v0, v1) - .02, Math.max(v0, v1) + .02, IRON);
  };
  const y = gy(1.2, -7);
  {      // farm gate: black frame with wire mesh, hung on the last fence post
    const a = [-3.05, -8.2], b = [-.5, -7.15], P = (k: number) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], line = (k0: number, y0: number, k1: number, y1: number, r: number, c = IRON) => { const p = P(k0), q = P(k1); h.rod([p[0], y + y0, p[1]], [q[0], y + y1, q[1]], r, c); };
    for (const t of [.1, .75, 1.35]) line(0, t, 1, t, .025); for (const k of [0, .5, 1]) line(k, .1, k, 1.35, .025);
    for (let i = -5; i < 16; i++) for (const s of [1, -1]) { let k0 = i / 16, k1 = k0 + .49, y0 = .1, y1 = 1.35; if (k0 < 0) { y0 += -k0 / .49 * 1.25; k0 = 0; } if (k1 > 1) { y1 -= (k1 - 1) / .49 * 1.25; k1 = 1; } line(s > 0 ? k0 : 1 - k0, y0, s > 0 ? k1 : 1 - k1, y1, .004, 0x55595a); }
    h.blockRun(a, b, .08, 1.35);
  }
  for (const u of [-.3, 2.6]) { h.box(u, u + .36, y - .4, y + 1.55, -7.25, -6.89, 0xb5b0a3); h.block(u, u + .36, -7.25, -6.89, 1.6); h.mesh(new THREE.SphereGeometry(.15, 14, 10), lam(0xf3f1ea), u + .18, y + 1.72, -7.07); }
  bars(1.32, -7.07, 2.58, -7.07, y, 1.55, 11); h.block(1.32, 2.6, -7.12, -7.02, 1.55); bars(.12, -7.05, .12, -5.8, y, 1.55, 11);   // left leaf stands open so you can walk in
  for (const u of [-.3, 2.98]) h.box(u, u + .05, y, y + 2.6, -7.1, -7.05, IRON);
  h.box(-.3, 3.03, y + 2.55, y + 2.6, -7.1, -7.05, IRON);
  {      // rough concrete strip from the gate to the lane
    const e = [-10.15, -10.05, -10.3, -10.1, -10.25, -9.95, -10.2, -10.05, -9.9]; for (let i = 0; i < 8; i++) { const u = -.75 + i * .54, w = u + .54; for (let j = 0; j < 3; j++) { const V = (q: number, k: number) => -7 + (e[q] + 7) * k / 3, p = [[u, V(i, j + 1)], [w, V(i + 1, j + 1)], [w, V(i + 1, j)], [u, V(i, j)]]; h.quad(p.map(([a, b]) => [a, gy(a, b) + .15, b]), 0x94826c, 'plaster'); } }
  }
  drive(h, gy);
  // coconut palm: in line with the one at the junction, 6 m out from the house front (the owner's word; two photos say 5 to 6 m)
  const palm = palmParts(), [px, pz] = h.at(-6.1, -6), [tx, tz] = h.at(-4.9, -6.2), H = 10, C = 7, T = 7.5, foot = world.heightAt(px, pz) - .1;
  const sx = (tx - px) / .9 - .33, sz = (tz - pz) / .9;
  palm[0].matrix.set(C, 0, 0, px + sx * .9, 0, C, 0, foot + (H - C) * .9, 0, 0, C, pz + sz * .9, 0, 0, 0, 1);      // crown stays level
  palm[1].matrix.set(T, sx, 0, px, 0, H, 0, foot, 0, sz, T, pz, 0, 0, 0, 1);                        // trunk leans
  for (const o of palm) { o.matrixAutoUpdate = false; o.frustumCulled = false; h.group.add(o); }
  h.block(-6.25, -5.95, -6.15, -5.85, 4);
  return h.finish();
}
