import * as THREE from 'three';
import type { World } from './data';
import { frondTexture, grassTexture, leafTexture, rng } from './textures';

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

/** Round orchard tree (mango, chikoo) 1 m tall, made of leaf cards; scaled to the measured height. */
function broadleaf(cards: number, size: number, seed: number, trunk: boolean): [THREE.BufferGeometry, THREE.BufferGeometry | null] {
  const r = rng(seed), leaf = new Parts, C = [0, .64, 0], R = [.36, .35, .36];
  const shade = (x: number, y: number, z: number): [number, number, number] => { const d = Math.hypot(x / R[0], (y - C[1]) / R[1], z / R[2]), k = (.34 + .42 * Math.min(1, d)) * (.72 + .5 * (y - .3)); return [.40 * k, .50 * k, .24 * k]; };
  const N = (x: number, y: number, z: number) => unit(x, (y - C[1]) * 1.1 + .16, z);
  for (let i = 0; i < cards; i++) {
    const v = 1 - 2 * (i + .5) / cards, a = i * 2.39996 + r(), s = Math.sqrt(1 - v * v), k = .62 + r() * .34;
    const g = new THREE.PlaneGeometry(size, size), o = new THREE.Object3D(); o.position.set(Math.cos(a) * s * R[0] * k, C[1] + v * R[1] * k, Math.sin(a) * s * R[2] * k);
    o.lookAt(o.position.x * 2.4 + (r() - .5) * .5, C[1] + (o.position.y - C[1]) * 2.4 + (r() - .5) * .5, o.position.z * 2.4 + (r() - .5) * .5); o.rotateZ(r() * 6); o.updateMatrix();
    leaf.add(g.applyMatrix4(o.matrix), shade, N);
  }
  if (!trunk) return [leaf.geometry(), null];
  const wood = new Parts, bark = (): [number, number, number] => [.30, .22, .15];
  wood.add(new THREE.CylinderGeometry(.016, .026, .46, 7).translate(0, .21, 0), bark, undefined, [.5, .5]);
  for (let i = 0; i < 4; i++) wood.add(new THREE.CylinderGeometry(.007, .014, .36, 5).translate(0, .18, 0).rotateZ(.62).rotateY(i * 1.6 + .4).translate(0, .36, 0), bark, undefined, [.5, .5]);
  return [leaf.geometry(), wood.geometry()];
}

/** Coconut palm, 1 unit tall. */
function palm(fronds: number, seg: number, wide = .16): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const leaf = new Parts, wood = new Parts, r = rng(4), bend = (y: number) => .05 * y * y;
  const t = new THREE.CylinderGeometry(.011, .017, .9, 7, 6).translate(0, .45, 0), p = t.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + bend(p.getY(i)));
  wood.add(t, (_x, y) => { const k = .8 + .2 * Math.sin(y * 90); return [.42 * k, .36 * k, .28 * k]; }, undefined, [.5, .5]);
  for (let i = 0; i < fronds; i++) {
    const g = new THREE.PlaneGeometry(.40, wide, seg, 2).rotateX(-Math.PI / 2).translate(.2, 0, 0), q = g.attributes.position, up = 1.35 - 2.3 * ((i * .618) % 1), a = i * 2.39996 + r() * .3;
    for (let k = 0; k < q.count; k++) { const x = q.getX(k); q.setY(k, x * up - x * x * (up > 0 ? 2.6 : 1.1) - Math.abs(q.getZ(k)) * .5); q.setX(k, x * (1 - Math.abs(up) * .32)); }
    leaf.add(g.rotateY(a).translate(bend(.9), .9, 0), (x, _y, z) => { const k = .5 + Math.hypot(x, z) * .8; return [.48 * k, .58 * k, .26 * k]; }, (x, _y, z) => unit(x, .35, z));
  }
  return [leaf.geometry(), wood.geometry()];
}

/** One detailed coconut palm, 1 unit tall, for photo-built places. */
export function palmParts(): THREE.Mesh[] {
  const [leaf, wood] = palm(30, 9, .1), l = new THREE.MeshLambertMaterial({ map: frondTexture(), alphaTest: .35, vertexColors: true, side: THREE.DoubleSide });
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
    const lm = this.leafMat(leafTexture(), .45), fm = this.leafMat(frondTexture(), .35), wood = new THREE.MeshLambertMaterial({ vertexColors: true });
    const make = (g: THREE.BufferGeometry | null, m: THREE.Material, max: number, shadow: boolean): Layer | null => {
      if (!g) return null;
      const mesh = new THREE.InstancedMesh(g, m, max); mesh.frustumCulled = false; mesh.castShadow = shadow; mesh.receiveShadow = false; mesh.count = 0;
      mesh.setColorAt(0, new THREE.Color(1, 1, 1)); this.group.add(mesh); return { mesh, n: 0 };
    };
    const set = (a: (Layer | null)[]) => a.filter((l): l is Layer => !!l), max = world.meta.treeCount;
    const [l0, w0] = broadleaf(84, .27, 1, true), [l1, w1] = broadleaf(18, .46, 2, true), [p0, q0] = palm(17, 6), [p1, q1] = palm(9, 3);
    const blob = (detail: number) => {      // distant crown: a lumpy ball standing on its trunk
      const p = new Parts, g = new THREE.IcosahedronGeometry(1, detail), q = g.attributes.position;
      for (let i = 0; i < q.count; i++) { const [x, y, z] = [q.getX(i), q.getY(i), q.getZ(i)], k = detail ? 1 + .13 * Math.sin(x * 5 + 1) * Math.cos(z * 6 + y * 4) : 1.03; q.setXYZ(i, x * .40 * k, .60 + y * .39 * k, z * .40 * k); }
      p.add(g, (x, y, z) => { const k = (.20 + .34 * y) * (1 + .3 * Math.sin(x * 31 + y * 23) * Math.sin(z * 29 + y * 17)); return [.30 * k, .44 * k, .15 * k]; }, (x, y, z) => unit(x, y - .46, z), [.5, .5]);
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
      const v = .82 + ((s * 13) % 64) / 180; c.setRGB(v * (.94 + (s % 9) * .028), v * .91, v * .84);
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
