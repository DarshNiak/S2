import * as THREE from 'three';
import type { Building, World } from '../data';
import { bounds } from '../data';
import { leafTexture, plasterTexture, rng } from '../textures';

export type Hole = [a0: number, a1: number, y0: number, y1: number];
type RGB = number;

/**
 * Builds one house in its own axes, in metres:
 * u = along the front, left to right as seen from the road; v = from the front towards the back; y = up from the plinth.
 */
export class House {
  readonly group = new THREE.Group();
  readonly y0: number;
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private col: number[] = []; private idx: number[] = [];
  private glass: THREE.BufferGeometry[] = [];

  constructor(readonly world: World, readonly b: Building, private ox: number, private oz: number, private ux: number, private uz: number, w: number, d: number) {
    let y = -Infinity;
    for (const [u, v] of [[0, 0], [w, 0], [w, d], [0, d]]) y = Math.max(y, world.heightAt(...this.at(u, v)));
    this.y0 = y + .06; b.open = true;
  }
  /** Local plan position to world x, z. */
  at(u: number, v: number): [number, number] { return [this.ox + this.ux * u + this.uz * v, this.oz + this.uz * u - this.ux * v]; }
  private P(u: number, y: number, v: number) { const [x, z] = this.at(u, v); return [x, this.y0 + y, z]; }

  /** Any four-sided face, corners counter-clockwise from outside. */
  quad(p: number[][], color: RGB) {
    const c = new THREE.Color(color), q = p.map(([u, y, v]) => this.P(u, y, v)), s = this.pos.length / 3;
    const n = new THREE.Vector3().subVectors(new THREE.Vector3(...q[1]), new THREE.Vector3(...q[0])).cross(new THREE.Vector3().subVectors(new THREE.Vector3(...q[2]), new THREE.Vector3(...q[0]))).normalize();
    p.forEach(([u, y, v], i) => { this.pos.push(...q[i]); this.nor.push(n.x, n.y, n.z); this.col.push(c.r, c.g, c.b); this.uv.push((Math.abs(n.y) > .7 ? u : u + v) * .3, (Math.abs(n.y) > .7 ? v : y) * .3); });
    this.idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  /** Solid with straight sides whose top may be a different size: box when `t` is left out. */
  box(u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, color: RGB, t: number[] = [u0, u1, v0, v1]) {
    const a = [[u0, y0, v0], [u1, y0, v0], [u1, y0, v1], [u0, y0, v1]], b = [[t[0], y1, t[2]], [t[1], y1, t[2]], [t[1], y1, t[3]], [t[0], y1, t[3]]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad([a[i], a[j], b[j], b[i]], color); }
    this.quad([b[0], b[1], b[2], b[3]], color); this.quad([a[3], a[2], a[1], a[0]], color);
  }
  /** Wall with openings. side 'u': runs along the front, occupying depth d0..d1; side 'v': runs front to back. */
  wall(side: 'u' | 'v', a0: number, a1: number, y0: number, y1: number, d0: number, d1: number, color: RGB, holes: Hole[] = []) {
    const cut = (lo: number, hi: number, k: number) => [...new Set([lo, hi, ...holes.flatMap(h => [h[k], h[k + 1]]).filter(t => t > lo && t < hi)])].sort((p, q) => p - q);
    const A = cut(a0, a1, 0), Y = cut(y0, y1, 2), put = (p: number, q: number, r: number, s: number) => side === 'u' ? this.box(p, q, r, s, d0, d1, color) : this.box(d0, d1, r, s, p, q, color);
    for (let j = 0; j + 1 < Y.length; j++) {
      let from: number | null = null; const ym = (Y[j] + Y[j + 1]) / 2;
      for (let i = 0; i + 1 < A.length; i++) {
        const m = (A[i] + A[i + 1]) / 2, hole = holes.some(h => m > h[0] && m < h[1] && ym > h[2] && ym < h[3]);
        if (!hole && from === null) from = A[i];
        if (from !== null && (hole || i + 2 === A.length)) { put(from, hole ? A[i] : A[i + 1], Y[j], Y[j + 1]); from = null; }
      }
    }
  }
  /** Steel and glass railing along the front (side 'u'). */
  railing(u0: number, u1: number, y: number, h: number, v: number, posts: number) {
    const steel = 0xc4c8cc;
    this.box(u0, u1, y + h - .04, y + h, v, v + .05, steel); this.box(u0, u1, y + .08, y + .1, v, v + .03, steel); this.box(u0, u1, y + h - .16, y + h - .14, v, v + .03, steel);
    for (let i = 0; i <= posts; i++) { const u = u0 + (u1 - u0) * i / posts; this.box(u - .02, u + .02, y, y + h, v, v + .04, steel); }
    this.pane([[u0, y + .1, v + .02], [u1, y + .1, v + .02], [u1, y + h - .16, v + .02], [u0, y + h - .16, v + .02]]);
  }
  pane(p: number[][]) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.flatMap(([u, y, v]) => this.P(u, y, v)), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); this.glass.push(g);
  }
  /** Window in a projecting frame on a side wall. s = +1 right wall, -1 left wall. */
  boxWindow(s: 1 | -1, wallU: number, v0: number, v1: number, y0: number, y1: number, out: number, frame: RGB, glassFrom = y0) {
    const a = Math.min(wallU, wallU + s * out), b = Math.max(wallU, wallU + s * out), t = .13;
    this.box(a, b, y1 - t, y1, v0, v1, frame); this.box(a, b, y0, y0 + t, v0, v1, frame); this.box(a, b, y0, y1, v0, v0 + t, frame); this.box(a, b, y0, y1, v1 - t, v1, frame);
    if (glassFrom > y0) this.box(a, b, y0, glassFrom, v0, v1, frame);
    this.grill(s, wallU, v0 + t, v1 - t, Math.max(y0 + t, glassFrom), y1 - t);
  }
  grill(s: 1 | -1, wallU: number, v0: number, v1: number, y0: number, y1: number, dark: RGB = 0x23282b, bar: RGB = 0x74797c) {
    const f = (d: number) => [Math.min(wallU, wallU + s * d), Math.max(wallU, wallU + s * d)] as const;
    this.box(...f(.02), y0, y1, v0, v1, dark);
    for (let y = y0 + .09; y < y1 - .04; y += .11) this.box(...f(.045), y, y + .022, v0, v1, bar);
    this.box(...f(.05), y0, y1, (v0 + v1) / 2 - .02, (v0 + v1) / 2 + .02, bar);
  }
  /** Something a walker cannot pass; `lo` is the clear height below it. */
  block(u0: number, u1: number, v0: number, v1: number, h: number) {
    const pts = [this.at(u0, v0), this.at(u1, v0), this.at(u1, v1), this.at(u0, v1)].flat(); this.world.extra.add({ pts, h }, ...bounds(pts));
  }
  /** Overhead volume that only the camera has to avoid. */
  ceiling(u0: number, u1: number, v0: number, v1: number, lo: number, h: number) {
    const pts = [this.at(u0, v0), this.at(u1, v0), this.at(u1, v1), this.at(u0, v1)].flat(); this.world.extra.add({ pts, h, lo }, ...bounds(pts));
  }
  /** Flat floor a walker stands on. */
  floor(u0: number, u1: number, v0: number, v1: number, y: number) {
    const pts = [this.at(u0, v0), this.at(u1, v0), this.at(u1, v1), this.at(u0, v1)].flat(); this.world.platforms.add({ pts, y: this.y0 + y }, ...bounds(pts));
  }
  mesh(g: THREE.BufferGeometry, m: THREE.Material, u: number, y: number, v: number, turn = 0) {
    const o = new THREE.Mesh(g, m), [x, z] = this.at(u, v); o.position.set(x, this.y0 + y, z); o.rotation.y = Math.atan2(-this.uz, this.ux) + turn; o.castShadow = o.receiveShadow = true; this.group.add(o); return o;
  }
  /** Leafy hedge following the ground between two plan points. */
  hedge(u0: number, v0: number, u1: number, v1: number, h: number, w: number, colors: RGB[], seed = 1) {
    const L = Math.hypot(u1 - u0, v1 - v0), r = rng(seed), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], n = Math.round(L * 95);
    const ground = (u: number, v: number) => this.world.heightAt(...this.at(u, v)) - this.y0, du = (u1 - u0) / L, dv = (v1 - v0) / L;
    for (let i = 0; i < Math.ceil(L / 2); i++) {      // dark core so gaps between leaves stay closed
      const a = i * 2, e = Math.min(L, a + 2), u = u0 + du * (a + e) / 2, v = v0 + dv * (a + e) / 2, g = ground(u, v), k = w * .3;
      this.box(Math.min(u0 + du * a, u0 + du * e) - Math.abs(dv) * k, Math.max(u0 + du * a, u0 + du * e) + Math.abs(dv) * k, g - .3, g + h * .85, Math.min(v0 + dv * a, v0 + dv * e) - Math.abs(du) * k, Math.max(v0 + dv * a, v0 + dv * e) + Math.abs(du) * k, 0x2c2a18);
      this.block(Math.min(u0 + du * a, u0 + du * e) - Math.abs(dv) * k, Math.max(u0 + du * a, u0 + du * e) + Math.abs(dv) * k, Math.min(v0 + dv * a, v0 + dv * e) - Math.abs(du) * k, Math.max(v0 + dv * a, v0 + dv * e) + Math.abs(du) * k, h);
    }
    for (let i = 0; i < n; i++) {
      const a = r() * L, side = r() * 2 - 1, up = r(), top = up > .62, y = top ? h * (.92 + r() * .1) : .1 + r() * h * .85, off = (top ? side : Math.sign(side)) * w * .42;
      const u = u0 + du * a - dv * off, v = v0 + dv * a + du * off, s = .13 + r() * .08, [x, z] = this.at(u, v), c = new THREE.Color(colors[Math.floor(r() * colors.length)]).multiplyScalar((.6 + .7 * y / h) * (.8 + r() * .4));
      const o = new THREE.Object3D(), [nx, nz] = [this.at(u - dv * off, v + du * off)[0] - x, this.at(u - dv * off, v + du * off)[1] - z]; o.position.set(x, this.world.heightAt(x, z) + y, z);
      o.lookAt(x + nx + (r() - .5) * .3, o.position.y + (top ? .5 : .12), z + nz + (r() - .5) * .3); o.rotateZ(r() * 6); o.updateMatrix();
      const b = pos.length / 3, N = new THREE.Vector3(nx, top ? .6 : .25, nz).normalize();
      for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const t = new THREE.Vector3(p * s, q * s, 0).applyMatrix4(o.matrix); pos.push(t.x, t.y, t.z); nor.push(N.x, N.y, N.z); uv.push((p + 1) / 2, (q + 1) / 2); col.push(c.r, c.g, c.b); }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, shared().leaf); m.receiveShadow = true; this.group.add(m);
  }
  finish(): THREE.Group {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setIndex(this.idx);
    const m = new THREE.Mesh(g, shared().plaster); m.castShadow = m.receiveShadow = true; this.group.add(m);
    for (const p of this.glass) this.group.add(new THREE.Mesh(p, shared().glass));
    return this.group;
  }
}

let mats: { plaster: THREE.Material; glass: THREE.Material; leaf: THREE.Material } | null = null;
function shared() {
  return mats ??= {
    plaster: new THREE.MeshLambertMaterial({ map: plasterTexture(), vertexColors: true }),
    glass: new THREE.MeshLambertMaterial({ color: 0x9fb4b8, transparent: true, opacity: .32, side: THREE.DoubleSide, depthWrite: false }),
    leaf: new THREE.MeshLambertMaterial({ map: leafTexture(), alphaTest: .45, vertexColors: true, side: THREE.DoubleSide }),
  };
}
