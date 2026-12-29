import * as THREE from 'three';
import type { World } from './data';
import { frondTexture, grassTexture, photo, rng } from './textures';

/** Merges simple parts into one indexed geometry with vertex colours. part = 0 bark (untextured), 1 leaves. */
class Parts {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; idx: number[] = [];
  add(g: THREE.BufferGeometry, color: (x: number, y: number, z: number) => [number, number, number], normal?: (x: number, y: number, z: number) => [number, number, number], uv?: [number, number]) {
    const s = this.pos.length / 3, p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      this.pos.push(x, y, z); this.nor.push(...(normal ? normal(x, y, z) : [n.getX(i), n.getY(i), n.getZ(i)])); this.col.push(...color(x, y, z));
      this.uv.push(uv ? uv[0] : t.getX(i), uv ? uv[1] : t.getY(i));
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(s + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.idx.push(s + i);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setIndex(this.idx);
    return g;
  }
}
const unit = (x: number, y: number, z: number): [number, number, number] => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

/** Place of a leaf card inside the photo sheet: row 0 mango, 1 hedge, 2 teak, 3 guava; any of the four sprays. */
export const leafCell = (row: number, i: number, u: number, v: number): [number, number] => [((i & 3) + .01 + u * .98) / 4, (3 - row + .01 + v * .98) / 4];
let leafMaterial: THREE.MeshLambertMaterial | null = null;
/** Photo leaves for everything that does not sway: both faces are lit as part of the crown. */
export function foliage(): THREE.MeshLambertMaterial {
  if (leafMaterial) return leafMaterial;
  leafMaterial = new THREE.MeshLambertMaterial({ map: photo('leaves'), alphaTest: .35, vertexColors: true, side: THREE.DoubleSide });
  leafMaterial.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };
  return leafMaterial;
}
/** One spray of photo leaves at a point, leaning outwards but never lying flat, so the outline stays ragged. */
function spray(p: Parts, r: () => number, row: number, i: number, at: number[], out: number[], size: number, wild: number, shade: (x: number, y: number, z: number) => [number, number, number], normal: (x: number, y: number, z: number) => [number, number, number]) {
  const g = new THREE.PlaneGeometry(size, size), t = g.attributes.uv, o = new THREE.Object3D(); for (let q = 0; q < 4; q++) t.setXY(q, ...leafCell(row, i, t.getX(q), t.getY(q)));
  o.position.set(at[0], at[1], at[2]); o.lookAt(at[0] + out[0] + (r() - .5) * wild, at[1] + out[1] + (r() - .5) * wild, at[2] + out[2] + (r() - .5) * wild); o.rotateZ(r() * 6.3); o.updateMatrix(); p.add(g.applyMatrix4(o.matrix), shade, normal);
}
/** Leafy ball of radius 1 made of photo sprays, bright on top and dark inside and below. */
export function leafBall(row: number, cards: number, size: number, seed: number, wild = 2.4): THREE.BufferGeometry {
  const r = rng(seed), p = new Parts;
  for (let i = 0; i < cards; i++) {
    const v = 1 - 2 * (i + .5) / cards, a = i * 2.39996 + r(), s = Math.sqrt(1 - v * v), k = .55 + r() * .5, e = size * (.75 + r() * .5), d = [Math.cos(a) * s, v, Math.sin(a) * s];
    spray(p, r, row, i, d.map(q => q * k), [d[0], d[1] + .3, d[2]], e, wild, (x, y, z) => { const l = (.24 + .68 * Math.min(1.1, Math.hypot(x, y, z))) * (.8 + .32 * y); return [l, l, l]; }, (x, y, z) => unit(x, y + .35, z));
  }
  return p.geometry();
}

/** Tip of a mango branch: ten long leaves drooping round it like a star, 1 unit from the middle to the leaf tips. */
export function rosette(): THREE.BufferGeometry {
  const p = new Parts, r = rng(12);
  for (let i = 0; i < 10; i++) {
    const lit = [1.25, .62, 1, .8, 1.35, .7, 1.1, .55, 1.2, .85][i], up = i < 3 ? .75 : .3 - r() * .25, len = (i < 3 ? .7 : .85) + r() * .2, w = .115 + r() * .03, at = (t: number) => [t * len * (1 - up * .3), up * t - (.35 + up * .6) * t * t], [mx, my] = at(.45), [ex, ey] = at(1);
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, mx, my, w, mx, my, -w, ex, ey, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]);      // two triangles, bent in the middle
    p.add(g.rotateY(i * 2.4 + r() * .4), (x, _y, z) => { const k = (.34 + .72 * Math.min(1, Math.hypot(x, z) * 1.6)) * lit; return [k, k, k]; }, (x, _y, z) => unit(x * .7, .9, z * .7), [.5, .5]);
  }
  return p.geometry();
}

/** Teak shoot: six big oval leaves hanging off a twig, 1 unit from the middle to the leaf tips. */
export function teakShoot(): THREE.BufferGeometry {
  const p = new Parts, r = rng(14);
  for (let i = 0; i < 6; i++) {
    const up = .35 - i * .1, len = .8 + r() * .25, w = .24 + r() * .08, lit = [1.15, .7, 1, .82, 1.25, .6][i], at = (t: number) => [t * len, up * t - (.3 + r() * .1) * t * t], P = [.06, .4, .78, 1].map(at), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...P[0], 0, ...P[1], w, ...P[1], -w, ...P[2], w * .72, ...P[2], -w * .72, ...P[3], 0], 3)); g.setIndex([0, 1, 2, 2, 1, 4, 4, 1, 3, 4, 3, 5]);
    p.add(g.rotateY(i * 2.4 + r() * .5), (x, _y, z) => { const k = (.5 + .5 * Math.min(1, Math.hypot(x, z) * 1.4)) * lit; return [k, k, k]; }, (x, _y, z) => unit(x * .8, .8, z * .8), [.5, .5]);
  }
  return p.geometry();
}

/** Wide orchard tree (mango, chikoo) 1 m tall: a crown of several uneven lobes reaching low, as in the photos; scaled to the measured height. */
function broadleaf(cards: number, size: number, trunk: boolean): [THREE.BufferGeometry, THREE.BufferGeometry | null] {
  const q = rng(77), lobes = [[0, .72, 0, .25]], leaf = new Parts, r = rng(cards);      // same lobes at every detail level
  for (let i = 0; i < 8; i++) { const a = i * 2.4 + q() * .5, low = i % 2; lobes.push([Math.cos(a) * (.2 + low * .06), .5 - low * .15 + q() * .1, Math.sin(a) * (.2 + low * .06), .16 + q() * .06]); }
  const shade = (x: number, y: number, z: number): [number, number, number] => { const d = Math.hypot(x / .42, (y - .5) / .46, z / .42), k = (.2 + .66 * Math.min(1.05, d)) * (.56 + .56 * y); return [.80 * k, .96 * k, .72 * k]; };
  for (let i = 0; i < cards; i++) {
    const L = lobes[i % lobes.length], j = Math.floor(i / lobes.length), v = 1 - 1.6 * (j + .35) / Math.ceil(cards / lobes.length), a = j * 2.4 + i, s = Math.sqrt(Math.max(0, 1 - v * v)), k = L[3] * (.72 + r() * .28), d = [Math.cos(a) * s, v, Math.sin(a) * s];
    spray(leaf, r, 0, i, [L[0] + d[0] * k, L[1] + d[1] * k, L[2] + d[2] * k], [d[0] + L[0] * 2, d[1] + .3, d[2] + L[2] * 2], size * (.85 + r() * .3), 1.5, shade, (x, y, z) => unit(x + d[0] * .12, y - .42 + d[1] * .12, z + d[2] * .12));
  }
  if (!trunk) return [leaf.geometry(), null];
  const wood = new Parts, dark = (): [number, number, number] => [.05, .075, .028], bark = (): [number, number, number] => [.13, .105, .085];
  for (const L of cards > 100 ? lobes : lobes.slice(0, 5)) wood.add(new THREE.IcosahedronGeometry(L[3] * .52, 0).translate(L[0], L[1], L[2]), dark, undefined, [.5, .5]);
  wood.add(new THREE.CylinderGeometry(.018, .03, .46, 7).translate(0, .21, 0), bark, undefined, [.5, .5]);
  for (let i = 0; i < 4; i++) wood.add(new THREE.CylinderGeometry(.008, .016, .36, 5).translate(0, .18, 0).rotateZ(.62).rotateY(i * 1.6 + .4).translate(0, .26, 0), bark, undefined, [.5, .5]);
  return [leaf.geometry(), wood.geometry()];
}

/** Coconut palm, 1 unit tall. */
function palm(fronds: number, seg: number, wide = .16, real = false): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const leaf = new Parts, wood = new Parts, r = rng(4), bend = (y: number) => .05 * y * y;
  const t = new THREE.CylinderGeometry(.011, .017, .9, 7, 6).translate(0, .45, 0), p = t.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + bend(p.getY(i)));
  wood.add(t, (_x, y) => { const k = .8 + .2 * Math.sin(y * 90); return [.27 * k, .235 * k, .20 * k]; }, undefined, [.5, .5]);
  for (let i = 0; i < fronds; i++) {
    const g = new THREE.PlaneGeometry(.40, wide, seg, 2).rotateX(-Math.PI / 2).translate(.2, 0, 0), q = g.attributes.position, up = 1.8 - 2.5 * (i + .5) / fronds, a = i * 2.39996 + r() * .3;
    for (let k = 0; k < q.count; k++) { const x = q.getX(k); q.setY(k, x * up - x * x * (up > 0 ? 2.9 : 1.3) - Math.abs(q.getZ(k)) * .5); q.setX(k, x * (1 - Math.min(.55, Math.abs(up) * .32))); }
    if (real) {      // full-length fronds that rise, spread or hang and then arch over, as on the corner palm in the photo
      const n = (i + .5) / fronds, e0 = 1.42 - 2.05 * n + (r() - .5) * .2, sag = .75 + .5 * r() + .5 * Math.sin(n * 3.1), len = .43 * (.88 + r() * .2);
      for (let k = 0; k < q.count; k++) {
        const t = (k % (seg + 1)) / seg; let X = 0, Y = 0; for (let m = 0; m < 12; m++) { const w = e0 - sag * ((m + .5) / 12 * t) ** 1.5; X += Math.cos(w) * t / 12; Y += Math.sin(w) * t / 12; }
        const side = q.getZ(k); q.setXYZ(k, X * len, Y * len - Math.abs(side) * .55, side);
      }
    }
    leaf.add(g.rotateY(a).translate(bend(.9), .9, 0), (x, y, z) => { const k = .5 + Math.hypot(x, z) * .8; const e = Math.max(0, .84 - y) * 5; return [(.80 + e * .35) * k, (.86 + e * .1) * k, .62 * k]; }, (x, _y, z) => unit(x, .35, z));
  }
  return [leaf.geometry(), wood.geometry()];
}

/** One detailed coconut palm, 1 unit tall, for photo-built places. */
export function palmParts(): THREE.Mesh[] {
  const [leaf, wood] = palm(34, 9, .115, true), l = new THREE.MeshLambertMaterial({ map: frondTexture(), alphaTest: .35, vertexColors: true, side: THREE.DoubleSide, color: new THREE.Color(1.75, 1.45, 1.7) });
  l.onBeforeCompile = foliage().onBeforeCompile;      // sunlight comes through the leaves, so undersides are not black
  return [new THREE.Mesh(leaf, l), new THREE.Mesh(wood, new THREE.MeshLambertMaterial({ vertexColors: true }))].map(m => { m.castShadow = true; return m; });
}

interface Layer { mesh: THREE.InstancedMesh; n: number }
export interface TreeRange { near: number; mid: number; soft: number; far: number }

/** Every tree the canopy survey found. Four detail levels, refilled as the player moves. */
export class Trees {
  readonly group = new THREE.Group();
  private broad: Layer[][]; private palms: Layer[][]; private lx = Infinity; private lz = Infinity; private lr = 0;
  private uTime: { value: number };

  constructor(private world: World, time: { value: number }) {
    this.uTime = time;
    const lm = this.leafMat(photo('leaves'), .35), fm = this.leafMat(frondTexture(), .35), wood = new THREE.MeshLambertMaterial({ vertexColors: true });
    const make = (g: THREE.BufferGeometry | null, m: THREE.Material, max: number, shadow: boolean): Layer | null => {
      if (!g) return null;
      const mesh = new THREE.InstancedMesh(g, m, max); mesh.frustumCulled = false; mesh.castShadow = shadow; mesh.receiveShadow = false; mesh.count = 0;
      mesh.setColorAt(0, new THREE.Color(1, 1, 1)); this.group.add(mesh); return { mesh, n: 0 };
    };
    const set = (a: (Layer | null)[]) => a.filter((l): l is Layer => !!l), max = world.meta.treeCount;
    const [l0, w0] = broadleaf(153, .215, true), [l1, w1] = broadleaf(45, .31, true), [p0, q0] = palm(22, 6, .15), [p1, q1] = palm(12, 3, .17);
    const blob = (detail: number) => {      // distant crown: a lumpy ball standing on its trunk
      const p = new Parts, g = new THREE.IcosahedronGeometry(1, detail), q = g.attributes.position;
      for (let i = 0; i < q.count; i++) { const [x, y, z] = [q.getX(i), q.getY(i), q.getZ(i)], k = detail ? 1 + .13 * Math.sin(x * 5 + 1) * Math.cos(z * 6 + y * 4) : 1.03; q.setXYZ(i, x * .40 * k, .60 + y * .39 * k, z * .40 * k); }
      p.add(g, (x, y, z) => { const k = (.20 + .34 * y) * (1 + .3 * Math.sin(x * 31 + y * 23) * Math.sin(z * 29 + y * 17)); return [.32 * k, .40 * k, .19 * k]; }, (x, y, z) => unit(x, y - .46, z), [.5, .5]);
      if (detail) p.add(new THREE.CylinderGeometry(.016, .024, .3, 4, 1, true).translate(0, .14, 0), () => [.16, .12, .08], undefined, [.5, .5]);
      return p.geometry();
    };
    this.broad = [set([make(l0, lm, 900, true), make(w0, wood, 900, true)]), set([make(l1, lm, 6000, false), make(w1, wood, 6000, false)]), set([make(blob(1), wood, 14000, false)]), set([make(blob(0), wood, max, false)])];
    this.palms = [set([make(p0, fm, 300, true), make(q0, wood, 300, true)]), set([make(p1, fm, 2500, false), make(q1, wood, 2500, false)]), [], []];
  }

  private leafMat(map: THREE.Texture, cut: number) {
    const m = new THREE.MeshLambertMaterial({ map, alphaTest: cut, vertexColors: true, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      s.uniforms.uTime = this.uTime;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = instanceMatrix[3].x * .3 + instanceMatrix[3].z * .2 + position.x * 5. + position.z * 4.;
        transformed.xz += vec2(sin(uTime * 1.3 + ph), cos(uTime * 1.1 + ph)) * .006 * position.y;`);
      // both faces of a leaf card use the crown normal, and leaves touching the camera dissolve
      s.fragmentShader = s.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
        .replace('#include <map_fragment>', '#include <map_fragment>\nif (length(vViewPosition) < 2.6 + 2. * fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.99, 78.2))) * 43758.5)) discard;');
    };
    return m;
  }

  update(x: number, z: number, r: TreeRange) {
    if (Math.hypot(x - this.lx, z - this.lz) < 9 && r.far === this.lr) return;
    this.lx = x; this.lz = z; this.lr = r.far;
    const { tx, tz, th, ts } = this.world, all = [...this.broad, ...this.palms].flat(); for (const l of all) l.n = 0;
    const m = new THREE.Matrix4(), c = new THREE.Color(), n2 = r.near ** 2, m2 = r.mid ** 2, s2 = r.soft ** 2, f2 = r.far ** 2;
    for (let i = 0; i < tx.length; i++) {
      const d = (tx[i] - x) ** 2 + (tz[i] - z) ** 2;
      if (d > f2) continue;
      const h = th[i], s = ts[i], isPalm = h > 8 && s < 46, lod = d < n2 ? 0 : d < m2 ? 1 : d < s2 ? 2 : 3, layers = isPalm && lod < 2 ? this.palms[lod] : this.broad[lod];
      const a = s * .3927 + i, w = isPalm ? 1 : .85 + ((s * 7) % 32) / 90, cs = Math.cos(a) * h * w, sn = Math.sin(a) * h * w;
      const slim = isPalm && lod >= 2 ? .5 : 1;
      m.set(cs * slim, 0, sn * slim, tx[i], 0, h * 1.04, 0, this.world.heightAt(tx[i], tz[i]) - .05, -sn * slim, 0, cs * slim, tz[i], 0, 0, 0, 1);
      const v = .82 + ((s * 13) % 64) / 180; c.setRGB(v * (.74 + (s % 9) * .025), v * .92, v * .80);
      for (const l of layers) if (l.n < l.mesh.instanceMatrix.count) { l.mesh.setMatrixAt(l.n, m); l.mesh.setColorAt(l.n++, c); }
    }
    for (const l of all) { l.mesh.count = l.n; l.mesh.instanceMatrix.needsUpdate = true; if (l.mesh.instanceColor) l.mesh.instanceColor.needsUpdate = true; }
  }
}

/** Grass tufts in a ring around the player, where the satellite shows green ground. */
export class Grass {
  readonly mesh: THREE.InstancedMesh; private lx = Infinity; private lz = Infinity;
  constructor(private world: World, time: { value: number }, private radius = 25) {
    const p = new Parts, one = (): [number, number, number] => [1, 1, 1], up = (): [number, number, number] => [0, 1, 0];
    for (const a of [0, 1.05, 2.1]) p.add(new THREE.PlaneGeometry(.75, .42).translate(0, .2, 0).rotateY(a), one, up);
    const mat = new THREE.MeshLambertMaterial({ map: grassTexture(), alphaTest: .4, side: THREE.DoubleSide });
    mat.onBeforeCompile = s => {
      s.uniforms.uTime = time;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += sin(uTime * 1.8 + instanceMatrix[3].x + instanceMatrix[3].z * .7) * .05 * position.y;');
      s.fragmentShader = s.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    };
    this.mesh = new THREE.InstancedMesh(p.geometry(), mat, 6000); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.setColorAt(0, new THREE.Color());
  }
  update(x: number, z: number, on: boolean) {
    this.mesh.visible = on;
    if (!on || Math.hypot(x - this.lx, z - this.lz) < 3) return;
    this.lx = x; this.lz = z;
    const { half, grid, n } = this.world.meta, R = this.radius, st = .66, m = new THREE.Matrix4(), c = new THREE.Color(); let k = 0;
    for (let iz = Math.floor((z - R) / st); iz * st < z + R; iz++) for (let ix = Math.floor((x - R) / st); ix * st < x + R; ix++) {
      let q = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263); q = Math.imul(q ^ (q >>> 13), 1274126177); q ^= q >>> 16;
      const a = (q & 255) / 255, b = ((q >>> 8) & 255) / 255, d = ((q >>> 16) & 255) / 255, gx = (ix + a) * st, gz = (iz + b) * st, dist = Math.hypot(gx - x, gz - z);
      if (dist > R || k >= 6000) continue;
      const cell = this.world.grass[Math.min(n - 1, Math.max(0, Math.round((gz + half) / grid))) * n + Math.min(n - 1, Math.max(0, Math.round((gx + half) / grid)))] ?? 0;
      if (d * 255 > cell * 1.15 || this.world.onRoad(gx, gz)) continue;
      const s = (.38 + b * .55) * Math.min(1, (R - dist) / 8), e = a * 6.28;
      m.set(Math.cos(e) * s, 0, Math.sin(e) * s, gx, 0, s, 0, this.world.heightAt(gx, gz), -Math.sin(e) * s, 0, Math.cos(e) * s, gz, 0, 0, 0, 1);
      this.mesh.setMatrixAt(k, m); c.setRGB(.28 + b * .20, .22 + b * .08, .2); this.mesh.setColorAt(k++, c);
    }
    this.mesh.count = k; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
  }
}
