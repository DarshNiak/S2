import * as THREE from 'three';
import { foliage, leafBall } from '../trees';
import { rng } from '../textures';
import type { House } from './kit';

/**
 * Entrance of B-1775 from one survey photo taken inside the gate (29 Dec 2026): tiled drive between two low planter
 * walls, wire pergola, tiled parking floor with a dark saloon, tractor and cultivator beside the shed, lawn on the right.
 * The camera spot was solved from the house front. Pots stand where their feet appear. Name and number plates stay blank.
 */
export function drive(h: House, gy: (u: number, v: number) => number) {
  const r = rng(77), IRON = 0x24282a, STONE = 0x827f6c, V0 = -6.85, shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex(THREE.SRGBColorSpace);
  const flat = (u0: number, u1: number, v0: number, v1: number, y: number, c: number) => h.quad([[u0, y, v0], [u1, y, v0], [u1, y, v1], [u0, y, v1]], c);

  // ---- 30 cm chequer tiles: red in the middle, cream along both walls, dark joints
  const LI = (v: number) => .5 - .44 * v / V0, RI = (v: number) => 2.92 - .32 * v / V0;      // inner faces of the two walls: each runs into its gate pillar
  // black frame overhead: from the house to the posts on the two gate pillars
  const PL = (v: number) => .05 + .33 * v / 7.07, PR = (v: number) => 3.22 + .22 * v / 7.07, PY = (v: number) => 2.4 - .15 * v / 7.07, bar = (v: number) => h.box(PL(v), PR(v), PY(v) - .02, PY(v) + .02, v - .02, v + .02, IRON);
  h.box(LI(V0), RI(V0), -.35, .002, V0, -.02, 0x6e5046, [LI(V0), RI(V0), V0, -.02]); h.floor(.2, 2.75, V0, -.02, .01);
  const rows = 22, d = (-.02 - V0) / rows, g = .003;
  for (let j = 0; j < rows; j++) for (let i = 0; i < 8; i++) {
    const v = V0 + j * d, cut = (q: number, w: number) => { const a = LI(w) + .33, b = RI(w) - .33; return q === 0 ? LI(w) : q === 8 ? RI(w) : a + (b - a) * (q - 1) / 6; }, a = v + g, b = v + d - g, edge = i === 0 || i === 7 || j === rows - 1;
    h.quad([[cut(i, a) + g, .008, a], [cut(i + 1, a) - g, .008, a], [cut(i + 1, b) - g, .008, b], [cut(i, b) + g, .008, b]], edge ? shade(0xbcb3a0, .92 + r() * .12) : shade(r() < .2 ? 0x7c4a40 : 0x8a584c, .93 + r() * .14));
  }
  // parking floor: maroon panels between cream bands, dark mat on the step
  flat(.46, 3.04, 0, 15.6, .008, 0xc4bca8);
  for (const [a, b] of [[.35, 1.6], [2, 3.95], [4.4, 7.9], [8.4, 11.9], [12.4, 15.3]]) flat(.75, 2.75, a, b, .014, 0x70463e);
  h.box(.5, 2.98, .01, .03, -.16, .22, 0x3f4244); h.box(2.3, 2.95, .015, .03, .75, 1.2, 0x8c1f2c);
  for (const v of [4.1, 8.1, 12.1]) h.box(.04, 3.45, 2.02, 2.3, v, v + .3, 0xb4b9ac);
  for (const u of [.12, 3.12]) h.box(u, u + .26, 2.05, 2.3, .4, 15.4, 0xb4b9ac);
  // two swings on ropes between the left pillars
  for (const v of [2.4, 6.3]) { h.box(.02, .5, .48, .56, v - .6, v + .6, 0x5b4a3c); for (const s of [-.52, .52]) for (const u of [.08, .44]) h.rod([.26, 2.3, v + s * .9], [u, .54, v + s], .009, 0x3a3634); h.block(.02, .5, v - .6, v + .6, .6); }

  // ---- stepped planter walls
  const wall = (left: boolean, steps: number[][]) => { for (const [a, b, y] of steps) { const f = (v: number) => left ? LI(v) - .3 : RI(v), A = [f(b), b], B = [f(a), a]; h.run(A, B, .3, -.35, y, STONE); h.run(A, B, .3, y, y + .012, 0x9d8b74); h.blockRun([f(b) + .15, b], [f(a) + .15, a], .3, y); } };
  wall(true, [[V0, -4.5, .3], [-4.5, -2.5, .4], [-2.5, 0, .48]]); wall(false, [[V0, -4.2, .34], [-4.2, -2, .4], [-2, 0, .48]]);
  const top = (left: boolean, v: number) => left ? (v < -4.5 ? .3 : v < -2.5 ? .4 : .48) : v < -4.2 ? .34 : v < -2 ? .4 : .48;

  const leaves: THREE.Matrix4[] = [], tint: THREE.Color[] = [], tuft = (u: number, y: number, v: number, w: number, hh: number, c: number) => { const [x, z] = h.at(u, v); leaves.push(new THREE.Matrix4().compose(new THREE.Vector3(x, h.y0 + y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28), new THREE.Vector3(w, hh, w))); tint.push(new THREE.Color(c).multiplyScalar(1.5 + r() * .7)); };
  const CREAM = 0xa89f8c, WHITE = 0xc6c7c0, BLACK = 0x36383a, LEAF = 0x86b060, PINK = 0x9a9870, DEEP = 0x5c8c48;
  const solid = (geo: THREE.BufferGeometry, c: number, u: number, y: number, v: number) => h.solid(geo, c, u, y, v);
  const pot = (left: boolean, v: number, R: number, H: number, c: number, plant: number, size = 1) => { const u = left ? LI(v) - .15 : RI(v) + .15, y = top(left, v) + .012; solid(new THREE.CylinderGeometry(R, R * .84, H, 14), c, u, y + H / 2, v); solid(new THREE.CylinderGeometry(R * .9, R * .9, .01, 14), 0x4a382c, u, y + H + .003, v); tuft(u, y + H + .08 * size, v, R * 1.35 * size, .16 * size, plant); };
  for (const [v, R, H, c, p, s] of [[-5.2, .14, .24, CREAM, PINK, 1.1], [-4.85, .13, .22, 0x6a5a48, LEAF, 1.5], [-4.3, .16, .24, BLACK, LEAF, .8], [-3.85, .11, .19, 0x8c5250, LEAF, .7], [-3.4, .13, .22, CREAM, LEAF, 1.1], [-3, .13, .21, CREAM, PINK, 1], [-2.1, .14, .23, CREAM, LEAF, 1], [-1.65, .12, .22, WHITE, LEAF, .8], [-1.25, .08, .2, CREAM, LEAF, .8], [-.95, .1, .2, 0x4a7476, DEEP, 1], [-.55, .13, .16, BLACK, DEEP, 1.2]]) pot(true, v, R, H, c, p, s);
  for (const [v, R, H, c, p, s] of [[-5.55, .17, .28, WHITE, PINK, 1.2], [-4.75, .1, .12, 0xb8ae98, PINK, .9], [-4.05, .16, .24, CREAM, PINK, 1.1], [-2.35, .12, .16, BLACK, LEAF, 1.4], [-1.85, .1, .14, 0x4c7c70, LEAF, 1.1], [-1, .16, .23, WHITE, DEEP, 1.1], [-.5, .1, .16, 0x7a5844, LEAF, .9]]) pot(false, v, R, H, c, p, s);
  h.box(2.84, 3.12, .41, .6, -3.5, -2.8, BLACK); for (const v of [-3.35, -3.1, -2.9]) tuft(2.98, .66, v, .19, .11, PINK);      // long trough
  for (let i = 0; i < 9; i++) tuft(LI(-6) - .4 + r() * .3, .3 + r() * .12, -6.5 + i * .14, .22, .17, i % 3 ? 0xb0a860 : 0xb0807c);                 // trailing portulaca over the wall
  for (let i = 0; i < 26; i++) { const u = -.4 - r() * 1.4, v = -5.4 + r() * 2.2; tuft(u, gy(u, v) + .16, v, .24, .2, DEEP); }               // leafy bed on the left
  // climber on the house corner, and a vine up a rope from the pergola
  for (let i = 0; i < 12; i++) tuft(-.12 + (r() - .5) * .3, .55 + i * .13, -.28 + (r() - .5) * .25, .13 + .02 * Math.min(i, 8), .16, 0x78a068);
  h.rod([PL(-1.4), .2, -1.4], [PL(-1.4), PY(-1.4), -1.4], .012, 0x6a5038); for (let i = 0; i < 12; i++) tuft(PL(-1.4), .45 + i * .11, -1.4, .075, .09, 0x6c9c54);
  for (const [u, v] of [[PL(-5.6), -5.6], [PR(-5.9), -5.9]]) { h.rod([u, .2, v], [u, PY(v), v], .012, 0x6a5038); for (let i = 0; i < 16; i++) tuft(u + (r() - .5) * .12, .5 + i * .13, v + (r() - .5) * .12, .1 + .07 * Math.sin(i / 5), .13, 0x78a854); }      // climbers near the gate
  // two rose bushes and the lawn
  const flowers: number[][] = [];
  for (const [u, v] of [[3.75, -3.9], [3.8, -5]]) { for (let i = 0; i < 6; i++) { const a = i * 2.4, k = .16 + r() * .12, y = gy(u, v) + .4 + i * .09; h.rod([u, gy(u, v), v], [u + Math.cos(a) * k, y, v + Math.sin(a) * k], .007, 0x5a6a3a); tuft(u + Math.cos(a) * k, y, v + Math.sin(a) * k, .11, .08, 0x7ca058); if (i > 3) flowers.push([u + Math.cos(a) * k, y + .07, v + Math.sin(a) * k]); } }
  for (const [u, y, v] of flowers) solid(new THREE.IcosahedronGeometry(.045, 1), 0xc4164e, u, y, v);
  const N = 9, M = 7, U = (i: number) => 3.32 + i * .87, V = (j: number) => -6.5 + j * .9;
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const p = (a: number, b: number) => [U(a), gy(U(a), V(b)) + .04, V(b)]; h.quad([p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)], j === M - 1 ? 0x5a4636 : shade(0x7f9850, .93 + r() * .14)); }
  h.quad([[3.04, 0, -.006], [6.6, 0, -.006], [6.6, .1, -.006], [3.04, .1, -.006]], 0x57564a); for (let i = 0; i < 9; i++) { const u = 3.04 + i * .3955, y = .16 + r() * .1, e = .16 + r() * .1; h.quad([[u, .1, -.005], [u + .3955, .1, -.005], [u + .3955, e, -.005], [u, y, -.005]], 0x85897a); }      // damp foot of the wall

  // ---- black pergola frame with wires
  h.rod([PL(-.05), PY(0), -.05], [PL(-7.07), PY(-7.07), -7.07], .032, IRON); h.rod([PR(-.05), PY(0), -.05], [PR(-7.07), PY(-7.07), -7.07], .032, IRON);
  for (const v of [-.05, -.77, -2.3, -4.4]) bar(v);
  for (let i = 1; i < 14; i++) { const v = -.05 - i * .5; h.rod([PL(v), PY(v) + .03, v], [PR(v), PY(v) + .03, v], .004, 0x4a4c4c); }
  for (let i = 1; i < 6; i++) { const k = i / 6, a = -.05, b = -7.07; h.rod([PL(a) + (PR(a) - PL(a)) * k, PY(a) + .035, a], [PL(b) + (PR(b) - PL(b)) * k, PY(b) + .035, b], .004, 0x4a4c4c); }

  // ---- small red tractor, nose to the shed, with a seven-tine cultivator behind it
  const RED = 0x80262a, DARK = 0x2a2a2c, wheel = (u: number, v: number, R: number, w: number) => { const y = gy(u, v) + R; solid(new THREE.CylinderGeometry(R, R, w, 20).rotateZ(Math.PI / 2), DARK, u, y, v); solid(new THREE.CylinderGeometry(R * .55, R * .55, w + .02, 14).rotateZ(Math.PI / 2), 0xd8cda8, u, y, v); solid(new THREE.CylinderGeometry(R * .16, R * .16, w + .05, 8).rotateZ(Math.PI / 2), DARK, u, y, v); };
  const tu = -.85, G = gy(tu, -1.2); for (const s of [-1, 1]) { wheel(tu + s * .36, -1.55, .42, .2); wheel(tu + s * .33, -.35, .26, .13); h.box(tu + s * .36 - .13, tu + s * .36 + .13, G + .86, G + .91, -1.95, -1.15, RED); h.box(tu + s * .36 - .13, tu + s * .36 + .13, G + .6, G + .88, -1.17, -1.12, RED); }
  h.box(tu - .2, tu + .2, G + .5, G + .98, -1.1, .02, RED, [tu - .17, tu + .17, -1.1, -.03]); h.box(tu - .16, tu + .16, G + .3, G + .55, -1.8, 0, DARK); h.box(tu - .18, tu + .18, G + .52, G + .94, .02, .04, DARK);
  h.box(tu - .2, tu + .2, G + .92, G + 1, -1.8, -1.42, DARK); h.box(tu - .2, tu + .2, G + 1, G + 1.3, -1.85, -1.78, DARK); h.rod([tu, G + .95, -.95], [tu, G + 1.25, -1.15], .02, DARK); solid(new THREE.TorusGeometry(.16, .016, 6, 18).rotateX(1.1), DARK, tu, G + 1.26, -1.16);
  h.block(tu - .5, tu + .5, -2, .05, 1.3);
  const cu = -1.05, cv = -2.45, C = 0x6e2c30; for (const v of [cv, cv + .28]) h.box(cu - .72, cu + .72, G + .5, G + .57, v, v + .07, C); h.rod([cu + .2, G + .55, cv + .3], [tu, G + .5, -1.8], .03, C); h.rod([cu - .3, G + .55, cv + .3], [tu, G + .85, -1.8], .02, C);
  for (let i = 0; i < 7; i++) { const u = cu - .66 + i * .22, v = cv + (i % 2 ? .3 : .02), P = [[.66, 0], [.38, -.03], [.2, .02], [.06, .12]]; h.box(u - .04, u + .04, G + .44, G + .68, v - .03, v + .09, C); for (let k = 0; k < 3; k++) h.rod([u, G + P[k][0], v + P[k][1]], [u, G + P[k + 1][0], v + P[k + 1][1]], .022, C); }
  h.block(cu - .74, cu + .74, cv - .05, cv + .4, .7);

  // ---- dark saloon at the back of the parking, tail towards the lane
  const c0 = .95, c1 = 2.6, a = 9.6, b = 13.7, B = 0x1c1e22, GLASS = 0x3a444a;
  h.box(c0, c1, .24, .56, a, b, B); h.box(c0, c1, .56, .9, a, b, B, [c0 + .08, c1 - .08, a + .08, b - .12]); h.box(c0 + .1, c1 - .1, .9, 1.36, a + .5, b - 1.05, GLASS, [c0 + .28, c1 - .28, a + 1.05, b - 1.75]); h.box(c0 + .27, c1 - .27, 1.355, 1.41, a + 1, b - 1.7, B);
  for (const u of [c0 + .06, c1 - .36]) h.box(u, u + .3, .64, .76, a + .01, a + .06, 0x9c1c1c); h.box(1.55, 2, .52, .63, a - .015, a + .01, 0xc8cac8);
  for (const u of [c0 + .1, c1 - .1]) for (const v of [a + .8, b - .8]) solid(new THREE.CylinderGeometry(.3, .3, .2, 16).rotateZ(Math.PI / 2), 0x18191a, u, .31, v);
  h.block(c0, c1, a, b, 1.4);

  const m = new THREE.InstancedMesh(leafBall(1, 34, .5, 51, 1.6), foliage(), leaves.length); leaves.forEach((q, i) => { m.setMatrixAt(i, q); m.setColorAt(i, tint[i]); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); h.group.add(m);
}
