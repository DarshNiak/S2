import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { World } from '../data';
import { foliage, leafBall, palmParts, rosette, teakShoot } from '../trees';
import { frondTexture, photo, rng } from '../textures';
import { roadDetail } from '../roads';
import type { House } from './kit';

/**
 * The young mango farm between B-1775, the lane and the main road, with the junction behind it, from one photo taken on the
 * rear balcony of B-1775 (Dec 2026). The camera spot was solved from the lane, the main road and a palm already located in
 * other photos; every plant, pole and hedge below stands where its foot appears. Coordinates are world x, z.
 * Two survey photos from the lane (Dec 2026) then fixed the hedge line, its fence, the farm gate, the poles and the teaks.
 * NOT seen: the farm's east end. The hedge there simply stops at the edge of the picture.
 */
type Bush = [x: number, z: number, h: number, r: number, yellow?: number];
const MANGO: Bush[] = [[-164.1, -843.7, 1.97, 1.1], [-160, -843.7, 2.2, 1.1], [-160.5, -846.2, 2.25, .96], [-159.8, -848.3, 2.55, 1.26], [-157.2, -844.2, 2.25, .92], [-162, -853.3, 2.1, .8], [-156.6, -848.9, 2.75, 1.16], [-154.4, -846.8, 1.7, 1.2],
  [-156.2, -851.6, 1.6, .65], [-152.8, -853.5, 2.8, 1.55], [-153.2, -850.7, 2.35, 1.2, .55], [-150.6, -847.3, 2.4, 1.33, .5], [-151.4, -844.3, 2.25, 1.65, .2]];
const SAPLING: Bush[] = [[-156.9, -845.6, 1.6, .42, .3], [-154.2, -843.6, 1, .24], [-162.9, -843.6, .5, .3]];
const COCO: Bush[] = [[-161.3, -855.1, 1.5, .8], [-158.1, -855.2, 2.6, 1.45], [-155.6, -855.7, 2.4, 1.3]];

export function farm(world: World, h: House): THREE.Group {
  const g = new THREE.Group(), [ox, oz] = h.at(0, 0), [ax, az] = h.at(1, 0), [bx, bz] = h.at(0, 1);
  const L = (x: number, z: number) => [(x - ox) * (ax - ox) + (z - oz) * (az - oz), (x - ox) * (bx - ox) + (z - oz) * (bz - oz)];      // world to house plan
  const gy = (x: number, z: number) => world.heightAt(x, z), RUST = 0x58382c;

  // ---- dug red-brown soil, cut from the photo
  const soil = (inside: (x: number, z: number) => number, x0: number, x1: number, z0: number, z1: number, tint: number) => {
    const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], nx = Math.round(x1 - x0) * 2 + 1, nz = Math.round(z1 - z0) * 2 + 1, c = new THREE.Color(tint);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i / 2, z = z0 + j / 2; pos.push(x, gy(x, z) + .045, z); uv.push(x / 4.27, z / 4.27); col.push(c.r, c.g, c.b, Math.max(0, Math.min(1, inside(x, z)))); if (i && j) { const d = j * nx + i, e = d - nx; idx.push(e - 1, d - 1, e, e, d - 1, d); } }
    const b = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); b.setIndex(idx); b.computeVertexNormals();
    const m = new THREE.Mesh(b, new THREE.MeshLambertMaterial({ map: photo('soil'), vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); m.receiveShadow = true; m.renderOrder = -13; g.add(m);
  };
  soil((x, z) => {
    const [u, v] = L(x, z), north = z + 858.2 - .02 * (x + 160), south = v < 6.6 ? -3 - u : v < 16.2 ? .1 - u : 3 - u;
    return Math.min((v + 8.6) * 2, north * 2, south * 2, (19 - v) / 5);
  }, -171, -140, -859, -834, 0xcfcad0);
  soil((x, z) => Math.min(-(z + 867.6), (z + 889) / 5, (x + 173) / 3, (-142 - x) / 6) * (.75 + .2 * Math.sin(x * 1.3) * Math.sin(z * 1.1 + x * .4)), -174, -141, -890, -867, 0xc9b8ae);

  // ---- clipped hedge along the lane, round the corner and along the main road
  const HEDGE = [0x9cc4b4, 0x90b8a0, 0xb0c0b0, 0x84ac90, 0xb4b8b0], RED = [0xbcb4b8, 0xa4b4a8, 0x98bca8, 0xc8a8a4, 0xa8c0b4], corner = [-167.15, -855.9], end = [-145.5, -857.7];
  const hedge = (a: number[], b: number[], hh: number, w: number, c: number[], seed: number) => { const [u0, v0] = L(a[0], a[1]), [u1, v1] = L(b[0], b[1]); h.hedge(u0, v0, u1, v1, hh, w, c, seed); };
  const lane = [h.at(-3.3, -8.05), h.at(-16.7, -7.8)]; hedge(lane[0], h.at(-10, -7.95), 1.15, .9, HEDGE, 1); hedge(h.at(-10, -7.95), lane[1], 1.15, .9, RED, 2); hedge(lane[1], corner, 1.1, .95, RED, 8); hedge(corner, [-159, -855.95], 1.12, .95, RED, 3); hedge([-159, -855.95], [-152, -857.05], 1.15, .95, HEDGE, 4); hedge([-152, -857.05], end, 1.15, .95, HEDGE, 5);
  // the far side of the lane, and wild growth beyond the main road
  const OLIVE = [0x8c9c78, 0x7c9068, 0x98a080, 0x6c8058], wild = (p: number[][], hh: number, r: number, seed: number) => h.thicket(p.map(q => L(q[0], q[1])), hh, r, OLIVE, seed);
  const FRESH = [0x9cc878, 0x84b464, 0xb0cc88, 0x74a058, 0x98a880];
  // the hedge follows the lane: always the same distance from its middle, so it can never stand on the paving
  const west = (z: number, off: number) => { const r = world.nearestRoad(-174.5, z), s = Math.sign(Math.cos(r.ang)) || 1; return [r.x - Math.cos(r.ang) * off * s, r.z + Math.sin(r.ang) * off * s]; }, cuts = [-824, -831.5, -839, -846.5, -853.5];
  for (let i = 0; i < 4; i++) hedge(west(cuts[i], 2.65), west(cuts[i + 1], 2.65), 1.27, 1, FRESH, [9, 6, 10, 7][i]); wild([west(-853.8, 2.85), west(-855, 3.4), [-177.4, -856.6]], 1.25, .75, 21);
  wild([[-179.5, -868], [-174.5, -868.6]], 2, 1.2, 22); wild([[-170.6, -867.8], [-165.2, -867.9]], 1.1, .75, 23); wild([[-161.2, -868.2], [-157, -868.4], [-150, -869.4]], 2.2, 1.35, 24);

  // ---- fence in front of the lane hedge: old concrete posts, barbed wire, green net on the far part
  const F = (k: number, off = 0) => h.at(-3.12 - 13.4 * k, -8.6 + .28 * k - off), fy = (k: number) => gy(...F(k)) - h.y0, fl = (k: number, t: number, off = 0) => { const p = L(...F(k, off) as [number, number]); return [p[0], fy(k) + t, p[1]]; };
  for (let i = 0; i <= 5; i++) { const k = i / 5, p = fl(k, 0); h.box(p[0] - .06, p[0] + .06, p[1] - .2, p[1] + 1.38, p[2] - .06, p[2] + .06, 0xa89c8a); }
  for (const t of [.3, .62, .94, 1.24]) for (let i = 0; i < 5; i++) { const m = fl(i / 5 + .1, t - .03, .07); h.rod(fl(i / 5, t, .07), m, .005, 0x8d8a82); h.rod(m, fl(i / 5 + .2, t, .07), .005, 0x8d8a82); }
  { const pos: number[] = [], idx: number[] = []; for (let i = 0; i <= 10; i++) { const k = .2 + i * .08, [x, z] = F(k, -.03); pos.push(x, gy(x, z), z, x, gy(x, z) + 1.02 + .06 * Math.sin(i * 2.3), z); if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1); }
    const n = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); n.setIndex(idx); n.computeVertexNormals(); g.add(new THREE.Mesh(n, new THREE.MeshLambertMaterial({ color: 0x1f4f3a, transparent: true, opacity: .55, side: THREE.DoubleSide, depthWrite: false }))); }

  const block = (x: number, z: number, w: number, hh: number) => { const [u, v] = L(x, z); h.block(u - w, u + w, v - w, v + w, hh); };
  // ---- plants: each bush is a few leafy lobes over a dark core
  const balls: THREE.Matrix4[] = [], tint: THREE.Color[] = [], teak: THREE.Matrix4[] = [], teakTint: THREE.Color[] = [], guava: THREE.Matrix4[] = [], cores: THREE.Matrix4[] = [], stems: THREE.Matrix4[] = [], stars: THREE.Matrix4[] = [], starTint: THREE.Color[] = [], r = rng(41);
  const put = (list: THREE.Matrix4[], x: number, y: number, z: number, w: number, hh: number) => list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.283), new THREE.Vector3(w, hh, w)));
  type Lobe = [x: number, y: number, z: number, w: number, hh: number, yellow: number]; let lobes: Lobe[] = [];
  const lobe = (x: number, y: number, z: number, w: number, hh: number, yellow = 0) => { lobes.push([x, y, z, w, hh, yellow]); put(balls, x, y, z, w, hh); const v = .85 + r() * .3; tint.push(new THREE.Color(v * (.6 + yellow * .8), v * (.72 + yellow * .55), v * .66)); if (w > .3) put(cores, x, y, z, w * .6, hh * .6); };
  // leaf stars over the outside of the lobes, about one hand apart, facing out and up
  const dress = (big = 1) => {
    for (const [i, [x, y, z, w, hh, yellow]] of lobes.entries()) for (let k = 0, n = Math.round(3.4 * Math.PI * w * (w + hh) / .062 / big / big); k < n; k++) {
      const v = 1 - 1.65 * (k + .5) / n, a = k * 2.4 + i, s = Math.sqrt(1 - v * v), N = new THREE.Vector3(Math.cos(a) * s, v, Math.sin(a) * s), f = .84 + r() * r() * .5, P = new THREE.Vector3(x + N.x * w * f, y + v * hh * f, z + N.z * w * f);
      if (lobes.some((o, j) => j !== i && ((P.x - o[0]) / o[3]) ** 2 + ((P.y - o[1]) / o[4]) ** 2 + ((P.z - o[2]) / o[3]) ** 2 < .8)) continue;
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(N.x + (r() - .5) * .5, Math.max(.15, v) + .55, N.z + (r() - .5) * .5).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28)), e = (.17 + r() * .09) * big;
      stars.push(new THREE.Matrix4().compose(P, q, new THREE.Vector3(e, e, e))); const l = (.5 + .5 * (v + .65) / 1.65) * (.75 + r() * .5), fresh = r() < .02 + yellow * .55, m = r();
      starTint.push(fresh ? new THREE.Color((.24 + m * .12) * l, (.31 + m * .06) * l, .06 * l) : new THREE.Color((.15 + m * .05) * l, .235 * l, (.09 - m * .03) * l));
    }
    lobes = [];
  };
  const stem = (x: number, y: number, z: number, w: number, hh: number) => stems.push(new THREE.Matrix4().makeScale(w, hh, w).setPosition(x, y + hh / 2, z));
  for (const [x, z, H, R, y = 0] of MANGO) {
    const b = gy(x, z); stem(x, b, z, .05, H * .5); lobe(x, b + H * .56, z, R * .6, H * .42, y * .5);
    for (let i = 0, n = 8; i < n; i++) { const a = i * 6.283 / n + r() * .7, k = .42 + r() * .3, s = .34 + r() * .16; lobe(x + Math.cos(a) * R * k, b + H * (.28 + r() * .26), z + Math.sin(a) * R * k, R * s, H * (.2 + r() * .1), r() < .5 ? y : 0); }
    dress();
  }
  // dark mango growth behind the lane hedge, leafy right down to it (survey photos from the gate)
  for (const [x, z, H, R] of [[-182.2, -831.8, 11, 3.2], [-180.6, -836.6, 9, 2.7], [-182.2, -841.5, 11.5, 3.2], [-180.2, -845.4, 8, 2.5], [-183, -849.5, 10, 3.1]]) {
    const b = gy(x, z); stem(x, b, z, .18, H * .6);
    for (let i = 0; i < 13; i++) { const a = i * 2.4 + r(), k = i < 11 ? .62 : .15; lobe(x + Math.cos(a) * R * k, b + H * (.13 + .062 * i), z + Math.sin(a) * R * k, R * (.5 + r() * .12), H * .14); }
    dress(2.1); block(x, z, .3, 6);
  }
  for (const [x, z, H, R, y = 0] of SAPLING) { const b = gy(x, z); stem(x, b, z, .025, H * .7); lobe(x, b + H * .74, z, R, H * .27, y); dress(); }
  for (const [x, z, H, R] of [[-155.6, -840.9, 2.9, .9], [-157, -841.3, 2.5, .8], [-154.4, -841.4, 2.3, .75], [-152.5, -841.2, 1.5, .5]]) { const b = gy(x, z); stem(x, b, z, .05, H * .6); put(guava, x, b + H * .55, z, R, H * .47); put(cores, x, b + H * .5, z, R * .6, H * .38); }      // guava by the house wall
  const TEAK = [[-179.2, -853.9, 15.5, 3], [-177.2, -856.2, 9.6, 2.5], [-179.4, -849.6, 16.5, 2.8], [-176.2, -853.6, 12.5, 2.6], [-176.9, -848.6, 14, 2.9], [-177.3, -845.6, 13.5, 2.9], [-177.6, -842.3, 13, 2.8], [-177.8, -835.8, 11.5, 2.2]], shoots: THREE.Matrix4[] = [], shootTint: THREE.Color[] = [];
  // teaks across the lane, tall and gappy with big yellowing leaves
  for (const [x, z, H, R] of TEAK) {
    const b = gy(x, z); stem(x, b, z, .15, H * .9);
    for (let i = 0, n = Math.round(H * 2); i < n; i++) { const k = (i + r() * .8) / n, a = i * 2.4 + r(), s = R * (.36 - .1 * k) * (.7 + r() * .7), o = R * (1.05 - k * .62) * Math.sqrt(r()) * 1.15; put(teak, x + Math.cos(a) * o, b + H * (.24 + .74 * k), z + Math.sin(a) * o, s, s * .8); const v = .42 + .4 * k + r() * .2; teakTint.push(new THREE.Color(v * .95, v * .95, v * .72));
      const [cx, cy, cz] = [x + Math.cos(a) * o, b + H * (.24 + .74 * k), z + Math.sin(a) * o]; for (let q = 0; q < 24; q++) { const w = 1 - 1.8 * (q + .5) / 24, c = q * 2.4 + i, l = Math.sqrt(1 - w * w), f = .85 + r() * .4, e = .25 + r() * .19, y = r(), t = .55 + r() * .6; shoots.push(new THREE.Matrix4().compose(new THREE.Vector3(cx + Math.cos(c) * l * s * f, cy + w * s * .8 * f, cz + Math.sin(c) * l * s * f), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - .5) * .9 + Math.sin(c) * .5, r() * 6.28, (r() - .5) * .9 - Math.cos(c) * .5)), new THREE.Vector3(e, e, e))); shootTint.push(y < .2 ? new THREE.Color(.42 * t, .38 * t, .07 * t) : y < .3 ? new THREE.Color(.3 * t, .19 * t, .08 * t) : new THREE.Color(.17 * t, .23 * t, .07 * t)); } }
  }
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], colors?: THREE.Color[], cast = true) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((q, i) => { m.setMatrixAt(i, q); if (colors) m.setColorAt(i, colors[i]); }); m.castShadow = cast; m.receiveShadow = true; m.computeBoundingSphere(); g.add(m); };
  inst(leafBall(0, 44, .7, 31, 1.3), foliage(), balls.map(q => q.clone().scale(new THREE.Vector3(.86, .86, .86))), tint.map(c => c.clone().multiplyScalar(.6)));
  const leaf = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); leaf.onBeforeCompile = foliage().onBeforeCompile; 
  { inst(rosette(), leaf, stars.map(m => m.clone().premultiply(new THREE.Matrix4().makeTranslation(157, 0, 848))), starTint, false); const near = g.children[g.children.length - 1], lod = new THREE.LOD(); lod.position.set(-157, 0, -848); const big = new THREE.Group(); inst(teakShoot(), leaf, shoots.map(m => m.clone().premultiply(new THREE.Matrix4().makeTranslation(157, 0, 848))), shootTint); big.add(near, g.children[g.children.length - 1]); lod.addLevel(big, 0); inst(leafBall(2, 26, 1.12, 32), foliage(), teak.map(m => m.clone().premultiply(new THREE.Matrix4().makeTranslation(157, 0, 848))), teakTint); const far = new THREE.Group(); far.add(g.children[g.children.length - 1]); lod.addLevel(far, 110); g.add(lod);
    lod.update = c => { THREE.LOD.prototype.update.call(lod, c); if (roadDetail.lite) { big.visible = false; far.visible = true; } }; }      // single leaves only matter close by
  inst(leafBall(3, 70, .6, 33, 1.7), foliage(), guava);
  inst(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0x2b3a1e }), cores, undefined, false); inst(new THREE.CylinderGeometry(.75, 1, 1, 7), new THREE.MeshLambertMaterial({ color: 0x7a6650 }), stems);
  for (const [x, z, H, R] of MANGO) block(x, z, R * .45, H);
  for (const [x, z] of TEAK) block(x, z, .25, 6);

  // ---- young coconut palms along the hedge: fronds straight from the ground
  const fr = new THREE.MeshLambertMaterial({ map: frondTexture(), alphaTest: .35, side: THREE.DoubleSide, color: 0xf0eab8 });
  for (const [x, z, H, R] of COCO) for (let i = 0; i < 11; i++) {
    const k = i / 10, a = i * 2.4 + x, p = new THREE.PlaneGeometry(1, R * .42, 8, 2).rotateX(-Math.PI / 2).translate(.5, 0, 0), q = p.attributes.position, out = R * (.35 + .8 * k), up = H * (1.05 - .3 * k);
    for (let j = 0; j < q.count; j++) { const t = q.getX(j); q.setXYZ(j, out * (t * .45 + t * t * .55), up * (1.55 * t - (.55 + .5 * k) * t * t) - Math.abs(q.getZ(j)) * .55, q.getZ(j) * Math.min(1, .25 + t * 2)); }
    p.rotateY(a); p.computeVertexNormals(); const m = new THREE.Mesh(p, fr); m.position.set(x, gy(x, z), z); m.castShadow = true; g.add(m);
  }

  // ---- tall coconut palm at the corner; its bent trunk follows the photo
  const px = -166.1, pz = -853.9, pf = gy(px, pz), tr = new THREE.CatmullRomCurve3([[0, -.2, 0], [.28, 2.37, -.28], [.26, 3.9, -.26], [.13, 5.76, -.13], [-.02, 7.6, .02], [-.22, 9.8, .22], [-.34, 11.6, .35], [-.38, 13.9, .39]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const tube = new THREE.TubeGeometry(tr, 60, 1, 9), tp = tube.attributes.position, tc: number[] = [];
  for (let i = 0; i < tp.count; i++) { const s = Math.floor(i / 10) / 60, c = tr.getPointAt(s), w = .13 + .06 * (1 - s) + .1 * Math.max(0, 1 - s * 14), k = .82 + .18 * Math.sin(s * 330); tp.setXYZ(i, c.x + (tp.getX(i) - c.x) * w, c.y + (tp.getY(i) - c.y) * w, c.z + (tp.getZ(i) - c.z) * w); tc.push(.21 * k, .185 * k, .155 * k); }
  tube.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3)); const trunk = new THREE.Mesh(tube, new THREE.MeshLambertMaterial({ vertexColors: true })); trunk.position.set(px, pf, pz); trunk.castShadow = true; g.add(trunk);
  const crown = palmParts()[0], S = 10.5; crown.scale.setScalar(S); crown.position.set(px - .38 - .0405 * S, pf + 13.9 - .9 * S, pz + .39); g.add(crown);
  for (let i = 0; i < 9; i++) { const n = new THREE.Mesh(new THREE.SphereGeometry(.13, 8, 6), new THREE.MeshLambertMaterial({ color: i % 3 ? 0xa5862e : 0x7e8a34 })); n.position.set(px - .38 + Math.cos(i * 2.4) * .33, pf + 13.65 - (i % 3) * .16, pz + .39 + Math.sin(i * 2.4) * .33); g.add(n); }
  block(px, pz, .22, 6);

  // ---- rusty iron pole with a green cable pipe, its stay, and the transformer across the main road
  const bar = (a: number[], b: number[], w: number, color: number) => { const A = new THREE.Vector3(...a as [number, number, number]), B = new THREE.Vector3(...b as [number, number, number]), m = new THREE.Mesh(new THREE.BoxGeometry(w, A.distanceTo(B), w), new THREE.MeshLambertMaterial({ color })); m.position.copy(A).add(B).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); m.castShadow = true; g.add(m); };
  const disc = (x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.09, .13, .2, 10), new THREE.MeshLambertMaterial({ color: 0x4a2a20 })); m.position.set(x, y, z); g.add(m); };
  const X = -167.3, Z = -856.75, y = gy(X, Z), dx = .77, dz = -.64;      // d = across the picture
  for (const s of [-.09, .09]) bar([X + dx * s, y, Z + dz * s], [X + dx * s * .7, y + 8.9, Z + dz * s * .7], .09, RUST);
  for (let i = 0; i < 9; i++) bar([X - dx * .1, y + 2 + i * .72, Z - dz * .1], [X + dx * .1, y + 2.3 + i * .72, Z + dz * .1], .035, RUST);
  bar([X + dx * .75, y, Z + dz * .75], [X + dx * .1, y + 6.6, Z + dz * .1], .1, RUST);
  bar([X - dx * .1, y, Z - dz * .1], [X - dx * .1, y + 1.95, Z - dz * .1], .15, 0x3f7f74);
  for (const [t, w] of [[4.6, .55], [5.35, .4], [5.7, .4], [7.4, .75], [8.3, .5]]) bar([X - dx * w, y + t, Z - dz * w], [X + dx * w, y + t, Z + dz * w], .07, RUST);
  for (const w of [-.7, -.35, .35, .7]) disc(X + dx * w, y + 7.55, Z + dz * w); for (const w of [-.45, 0, .45]) disc(X + dx * w, y + (w ? 8.45 : 9), Z + dz * w);
  block(X, Z, .2, 6);
  const P = [-174.8, -868.4], Q = [-171.9, -868], y1 = gy(P[0], P[1]), at = (k: number, t: number) => [P[0] + (Q[0] - P[0]) * k, y1 + t, P[1] + (Q[1] - P[1]) * k];
  for (const k of [0, 1]) { bar(at(k, 0), at(k, 7), .16, RUST); block(k ? Q[0] : P[0], k ? Q[1] : P[1], .15, 6); }
  for (const t of [2.5, 3.1, 5, 6.35]) bar(at(-.05, t), at(t > 6 ? 1.25 : 1.05, t), .1, RUST);
  const box = (k: number, t: number, w: number, hh: number, d: number, color: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), new THREE.MeshLambertMaterial({ color })), p = at(k, t); m.position.set(p[0], p[1], p[2]); m.rotation.y = -.14; m.castShadow = true; g.add(m); };
  box(.55, 2.95, 1, .75, .6, 0x9aa0a0); for (const k of [.4, .52, .64]) { const p = at(k, 3.45); disc(p[0], p[1], p[2]); } box(-.12, 1.35, 1.2, .8, .45, 0x6a463a);
  for (const k of [-.05, .5, 1.05]) { const p = at(k, 6.5); disc(p[0], p[1], p[2]); }
  const wire = (a: number[], b: number[], sag: number) => { const pts = Array.from({ length: 17 }, (_, i) => { const t = i / 16; return new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t); }); g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x3f3f3f }))); };
  for (const w of [-.45, 0, .45]) { const a = [X + dx * w, y + (w ? 8.55 : 9.1), Z + dz * w]; wire(a, at(.5 + w * 1.2, 6.6), .35); wire(a, [-215 + w, y + 7.6, -858 + w], 1.2); wire(at(.5 + w * 1.2, 6.6), [-128, y1 + 7.4, -872 + w], 1.3); }
  // second, leaning iron pole with a street lamp, props and yellow sleeves; a thick black cable runs from here down the lane
  const ex = -168, ez = -857, tip = [ex - 1.05, y + 5.9, ez + .1], along = [-172.3, y + 7.2, -820.5];
  bar([ex, y - .1, ez], tip, .12, RUST); for (const [k, w] of [[.97, .45], [.82, .5]]) { const c = [ex - 1.05 * k, y + 5.9 * k, ez + .1 * k]; bar([c[0] - dx * w, c[1] - .05, c[2] - dz * w], [c[0] + dx * w, c[1] + .08, c[2] + dz * w], .06, RUST); disc(c[0] - dx * w, c[1] + .08, c[2] - dz * w); disc(c[0] + dx * w, c[1] + .2, c[2] + dz * w); }
  for (const [a, b] of [[-.55, .25], [-.4, -.3], [.3, .35]]) bar([ex + a, y, ez + b], [ex - .1, y + 1.15, ez], .07, 0x2c2826);
  bar([ex + .1, y, ez], [ex + .16, y + 5.2, ez], .08, 0x35383a); bar([ex + .1, y + .7, ez], [ex + .11, y + 1.75, ez], .1, 0xd8b21c); bar([ex + .45, y + .9, ez + .1], [ex + .38, y + 1.7, ez + .1], .09, 0xd8b21c); bar([ex + .45, y, ez + .1], [ex + .3, y + 5, ez + .1], .07, 0x35383a);
  bar([ex - .5, y + 2.9, ez], [ex - .95, y + 3.15, ez + .3], .11, 0xc9cdcc); { const [mx, mz] = h.at(-16.5, -8.75), my = gy(mx, mz); bar([mx, my, mz], [mx, my + .42, mz], .17, 0xe0b400); }
  block(ex, ez, .3, 5);
  for (const w of [-.6, -.2, .2, .6]) wire([X + dx * w, y + 7.5, Z + dz * w], [along[0] + w * .8, along[1], along[2]], .5);
  { const pts = Array.from({ length: 13 }, (_, i) => { const t = i / 12; return new THREE.Vector3(X + (along[0] - X) * t, y + 6.6 + (along[1] - y - 7.3) * t - 2.2 * t * (1 - t), Z + (along[2] - Z) * t); }); const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .035, 5), new THREE.MeshLambertMaterial({ color: 0x17181a })); g.add(m); }

  // ---- road sign seen from behind, village name board, farm gate over the road, tiller
  const sx = -175.4, sz = -859.1, sy = gy(sx, sz); bar([sx, sy, sz], [sx, sy + 2.2, sz], .05, 0x33302e);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(.62, .62, .03).rotateZ(Math.PI / 4), new THREE.MeshLambertMaterial({ color: 0x8b8d88 })); sign.position.set(sx, sy + 1.85, sz); sign.rotation.y = .7; g.add(sign);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(.62, .16, .03), new THREE.MeshLambertMaterial({ color: 0xb9b49a })); plate.position.set(sx, sy + 1.25, sz); plate.rotation.y = .7; g.add(plate); block(sx, sz, .08, 2.2);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const c2 = cv.getContext('2d')!; c2.fillStyle = '#6d6a62'; c2.fillRect(0, 0, 256, 256); c2.fillStyle = '#e4e1d6'; c2.font = 'bold 62px sans-serif'; c2.textAlign = 'center'; c2.fillText('સરીખુરદ', 128, 100, 236);
  const face = new THREE.CanvasTexture(cv); face.colorSpace = THREE.SRGBColorSpace; const board = new THREE.Mesh(new THREE.BoxGeometry(.8, .8, .08), new THREE.MeshLambertMaterial({ map: face })); board.position.set(-166, gy(-166, -857.1) + 1.3, -857.1); board.rotation.y = .7; board.castShadow = true; g.add(board);
  for (let i = 0; i <= 14; i++) bar([-164.1 + i * .145, gy(-163, -868) + .05, -868.2 + i * .02], [-164.1 + i * .145, gy(-163, -868) + 1.3, -868.2 + i * .02], i % 7 ? .022 : .07, 0x8a4a34);
  for (const t of [.15, .75, 1.2]) bar([-164.1, gy(-163, -868) + t, -868.2], [-162.07, gy(-163, -868) + t, -867.92], .045, 0x8a4a34);
  { const [u0, v0] = L(-164.1, -868.2), [u1, v1] = L(-162.1, -867.9); h.blockRun([u0, v0], [u1, v1], .1, 1.3); }
  const tx = -165.7, tz = -842.6, ty = gy(tx, tz); for (const [a, b, c, w, hh, d, k] of [[0, .42, 0, .95, .2, .5, 0x7d2f26], [-.1, .6, 0, .35, .22, .3, 0x3a3634], [.5, .45, 0, .08, .34, .6, 0x8c2f24]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), new THREE.MeshLambertMaterial({ color: k })); m.position.set(tx + a, ty + b, tz + c); m.castShadow = true; g.add(m); }
  for (const a of [-.35, .3]) bar([tx + a, ty, tz + .1], [tx + a, ty + .35, tz + .1], .07, 0xa9a49a); for (const s of [-.15, .15]) bar([tx - .2, ty + .55, tz + s], [tx - .95, ty + .95, tz + s * 1.6], .035, 0x3a3634);
  return tidy(g);
}

/** Joins the many small plain parts into one mesh per material kind, so the whole farm costs a few draw calls. */
function tidy(g: THREE.Group): THREE.Group {
  const kinds = new Map<string, { m: THREE.Material; parts: THREE.BufferGeometry[]; cast: boolean }>(), white = new THREE.Color(1, 1, 1);
  for (const o of [...g.children] as THREE.Mesh[]) {
    if ((o as unknown as THREE.LOD).isLOD) continue;
    const line = (o as unknown as THREE.Line).isLine, m = o.material as THREE.MeshLambertMaterial; if ((o as THREE.InstancedMesh).isInstancedMesh || m.transparent) continue;
    o.updateMatrix(); let q = o.geometry.clone().applyMatrix4(o.matrix);
    if (line) { const p = q.attributes.position, idx: number[] = []; for (let i = 0; i + 1 < p.count; i++) idx.push(i, i + 1); q.setIndex(idx); } else if (!q.index) q.setIndex(Array.from({ length: q.attributes.position.count }, (_, i) => i));
    const c = m.map ? white : m.color, n = q.attributes.position.count; if (!line && !q.attributes.color) q.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
    const key = line ? 'line' : m.map ? m.map.uuid + m.vertexColors : 'plain', k = kinds.get(key) ?? { m: line || m.map ? m : new THREE.MeshLambertMaterial({ vertexColors: true }), parts: [], cast: !line }; k.parts.push(q); kinds.set(key, k); g.remove(o);
  }
  for (const [key, k] of kinds) { const q = mergeGeometries(k.parts)!, o = key === 'line' ? new THREE.LineSegments(q, k.m) : new THREE.Mesh(q, k.m); o.castShadow = k.cast; o.receiveShadow = k.cast; g.add(o); }
  return g;
}
