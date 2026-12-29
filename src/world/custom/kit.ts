import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Building, World } from '../data';
import { bounds } from '../data';
import { claddingTexture, clayTexture, plasterTexture, rng } from '../textures';
import { foliage, leafCell } from '../trees';

export type Hole = [a0: number, a1: number, y0: number, y1: number];
type RGB = number;
type Skin = 'plaster' | 'clay' | 'stone';
type Bucket = Record<'pos' | 'nor' | 'uv' | 'col' | 'idx', number[]>;
const PER_METRE: Record<Skin, number> = { plaster: .3, clay: .333, stone: .62 };

/**
 * Builds one house in its own axes, in metres:
 * u = along the front, left to right as seen from the road; v = from the front towards the back; y = up from the plinth.
 */
export class House {
  readonly group = new THREE.Group();
  readonly y0: number;
  private skins = new Map<Skin, Bucket>();
  private glass: THREE.BufferGeometry[] = [];

  constructor(readonly world: World, readonly b: Building, private ox: number, private oz: number, private ux: number, private uz: number, w: number, d: number) {
    let y = -Infinity;
    for (const [u, v] of [[0, 0], [w, 0], [w, d], [0, d]]) y = Math.max(y, world.heightAt(...this.at(u, v)));
    this.y0 = y + .06; b.open = true;
  }
  /** Local plan position to world x, z. */
  at(u: number, v: number): [number, number] { return [this.ox + this.ux * u + this.uz * v, this.oz + this.uz * u - this.ux * v]; }
  private P(u: number, y: number, v: number) { const [x, z] = this.at(u, v); return [x, this.y0 + y, z]; }

  /** Any flat face, corners counter-clockwise from outside. */
  quad(p: number[][], color: RGB, skin: Skin = 'plaster') {
    let B = this.skins.get(skin); if (!B) this.skins.set(skin, B = { pos: [], nor: [], uv: [], col: [], idx: [] });
    const c = new THREE.Color(color), q = p.map(([u, y, v]) => this.P(u, y, v)), s = B.pos.length / 3, k = PER_METRE[skin];
    const n = new THREE.Vector3().subVectors(new THREE.Vector3(...q[1]), new THREE.Vector3(...q[0])).cross(new THREE.Vector3().subVectors(new THREE.Vector3(...q[2]), new THREE.Vector3(...q[0]))).normalize();
    // clay rows follow the slope: across the slope, then up it
    const across = new THREE.Vector3(0, 1, 0).cross(n).normalize(), up = n.clone().cross(across), dot = (a: THREE.Vector3, t: number[]) => a.x * t[0] + a.y * t[1] + a.z * t[2];
    p.forEach(([u, y, v], i) => {
      B.pos.push(...q[i]); B.nor.push(n.x, n.y, n.z); B.col.push(c.r, c.g, c.b);
      if (skin === 'clay') B.uv.push((dot(across, q[i]) - dot(across, q[0])) * k, (dot(up, q[i]) - dot(up, q[0])) * k);
      else B.uv.push((Math.abs(n.y) > .7 ? u : u + v) * k, (Math.abs(n.y) > .7 ? v : y) * k);
    });
    for (let i = 1; i + 1 < p.length; i++) B.idx.push(s, s + i, s + i + 1);
  }
  /** Upright slab of any outline standing on the plan line a-b: gables, arches, gate leaves. Outline = [distance from a, height]; thickness goes away from the viewer who sees a on the left. */
  panel(a: number[], b: number[], thick: number, outline: number[][], color: RGB, skin: Skin = 'plaster') {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), du = (b[0] - a[0]) / L, dv = (b[1] - a[1]) / L, at = (s: number, y: number, t: number) => [a[0] + du * s - dv * t, y, a[1] + dv * s + du * t];
    if (THREE.ShapeUtils.isClockWise(outline.map(([s, y]) => new THREE.Vector2(s, y)))) outline = outline.slice().reverse();
    for (const t of THREE.ShapeUtils.triangulateShape(outline.map(([s, y]) => new THREE.Vector2(s, y)), [])) {
      const q = t.map(i => outline[i]); this.quad(q.map(([s, y]) => at(s, y, 0)), color, skin); this.quad(q.slice().reverse().map(([s, y]) => at(s, y, thick)), color, skin);
    }
    outline.forEach(([s, y], i) => { const [r, z] = outline[(i + 1) % outline.length]; this.quad([at(s, y, 0), at(s, y, thick), at(r, z, thick), at(r, z, 0)], color, skin); });
  }
  /** Straight wall between two plan points. */
  run(a: number[], b: number[], thick: number, y0: number, y1: number, color: RGB, skin: Skin = 'plaster') {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); this.panel(a, b, thick, [[0, y0], [L, y0], [L, y1], [0, y1]], color, skin);
  }
  /** Flat slab of any plan shape. */
  slab(plan: number[][], y0: number, y1: number, color: RGB) {
    const v = plan.map(([a, b]) => new THREE.Vector2(a, b)), p = THREE.ShapeUtils.isClockWise(v) ? plan.slice().reverse() : plan;
    for (const t of THREE.ShapeUtils.triangulateShape(p.map(([a, b]) => new THREE.Vector2(a, b)), [])) { const q = t.map(i => p[i]); this.quad(q.slice().reverse().map(([a, b]) => [a, y1, b]), color); this.quad(q.map(([a, b]) => [a, y0, b]), color); }
    p.forEach(([a, b], i) => { const [c, d] = p[(i + 1) % p.length]; this.quad([[a, y0, b], [a, y1, b], [c, y1, d], [c, y0, d]], color); });
  }
  /** Black iron railing with crossed bars between two plan points. */
  ironRail(a: number[], b: number[], y: number, h: number, color: RGB = 0x24262a) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / .5)), t = .025;
    for (const q of [.06, h * .72, h - .04]) this.run(a, b, .03, y + q, y + q + .035, color);
    for (let i = 0; i <= n; i++) { const s = Math.min(L - t, L * i / n); this.panel(a, b, .03, [[s, y], [s + t, y], [s + t, y + h], [s, y + h]], color); }
    for (let i = 0; i < n; i++) { const s = L * i / n, e = L * (i + 1) / n, y0 = y + .08, y1 = y + h * .72; this.panel(a, b, .02, [[s, y0], [s + t, y0], [e, y1], [e - t, y1]], color); this.panel(a, b, .02, [[e - t, y0], [e, y0], [s + t, y1], [s, y1]], color); }
  }
  /** Obstacle along a plan line. */
  blockRun(a: number[], b: number[], w: number, h: number) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nu = -(b[1] - a[1]) / L * w / 2, nv = (b[0] - a[0]) / L * w / 2;
    const pts = [this.at(a[0] + nu, a[1] + nv), this.at(b[0] + nu, b[1] + nv), this.at(b[0] - nu, b[1] - nv), this.at(a[0] - nu, a[1] - nv)].flat(); this.world.extra.add({ pts, h }, ...bounds(pts));
  }
  /** Height of the real ground at a plan point, relative to the plinth. */
  ground(u: number, v: number) { return this.world.heightAt(...this.at(u, v)) - this.y0; }
  /** Sagging electric wire between two points [u, y, v]. */
  wire(a: number[], b: number[], sag: number) {
    const pts = Array.from({ length: 13 }, (_, i) => { const t = i / 12; return new THREE.Vector3(...this.P(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t) as [number, number, number]); });
    this.group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x3a3a3a })));
  }
  /** Solid with straight sides whose top may be a different size: box when `t` is left out. */
  box(u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, color: RGB, t: number[] = [u0, u1, v0, v1], skin: Skin = 'plaster') {
    const a = [[u0, y0, v0], [u1, y0, v0], [u1, y0, v1], [u0, y0, v1]], b = [[t[0], y1, t[2]], [t[1], y1, t[2]], [t[1], y1, t[3]], [t[0], y1, t[3]]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad([a[i], a[j], b[j], b[i]], color, skin); }
    this.quad([b[0], b[1], b[2], b[3]], color, skin); this.quad([a[3], a[2], a[1], a[0]], color, skin);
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
  /** Small plain part; all of them, and the round bars, end up in one mesh. */
  solid(g: THREE.BufferGeometry, color: RGB, u: number, y: number, v: number) {
    const [x, z] = this.at(u, v), c = new THREE.Color(color), n = g.attributes.position.count; if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
    g.rotateY(Math.atan2(-this.uz, this.ux)).translate(x, this.y0 + y, z); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3)); this.rods.push(g);
  }
  /** Round bar between two plan points [u, y, v]. */
  rod(a: number[], b: number[], r: number, color: RGB) {
    const A = new THREE.Vector3(...this.P(a[0], a[1], a[2]) as [number, number, number]), B = new THREE.Vector3(...this.P(b[0], b[1], b[2]) as [number, number, number]), g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), r > .012 ? 6 : 3, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())).translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
    const c = new THREE.Color(color), n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3)); this.rods.push(g);
  }
  private rods: THREE.BufferGeometry[] = [];

  /** Leafy hedge following the ground between two plan points. */
  hedge(u0: number, v0: number, u1: number, v1: number, h: number, w: number, colors: RGB[], seed = 1, crown?: RGB[]) {
    const L = Math.hypot(u1 - u0, v1 - v0), r = rng(seed), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], n = Math.round(L * 52);
    const ground = (u: number, v: number) => this.world.heightAt(...this.at(u, v)) - this.y0, du = (u1 - u0) / L, dv = (v1 - v0) / L;
    for (let i = 0; i < Math.ceil(L / 2); i++) {      // dark core so gaps between leaves stay closed
      const a = i * 2, e = Math.min(L, a + 2), u = u0 + du * (a + e) / 2, v = v0 + dv * (a + e) / 2, g = ground(u, v), k = w * .3, a1 = Math.max(a, .3), e1 = Math.min(e, L - .3), A = [u0 + du * a1 - dv * -k, v0 + dv * a1 + du * -k], E = [u0 + du * e1 - dv * -k, v0 + dv * e1 + du * -k]; if (e1 <= a1) continue;
      this.run(A, E, k * 2, g - .3, g + h * .85, 0x2c2a18); this.blockRun([u0 + du * a, v0 + dv * a], [u0 + du * e, v0 + dv * e], k * 2, h);
    }
    for (let i = 0; i < n; i++) {
      const cap = r() < 2.4 / L, a = cap ? (r() < .5 ? .12 : L - .12) : r() * L, side = r() * 2 - 1, up = r(), top = up > .62, y = top ? h * (.92 + r() * .1) : .1 + r() * h * .85, off = (top || cap ? side : Math.sign(side)) * w * .42;
      const u = u0 + du * a - dv * off, v = v0 + dv * a + du * off, s = .235 + r() * .11, [x, z] = this.at(u, v), pick = crown && y > h * .8 ? crown : colors, c = new THREE.Color(pick[Math.floor(r() * pick.length)]).multiplyScalar((.5 + .6 * y / h) * (.8 + r() * .4));
      const o = new THREE.Object3D(), [nx, nz] = [this.at(u - dv * off, v + du * off)[0] - x, this.at(u - dv * off, v + du * off)[1] - z]; o.position.set(x, this.world.heightAt(x, z) + y, z);
      o.lookAt(x + nx + (r() - .5) * .3, o.position.y + (top ? .5 : .12), z + nz + (r() - .5) * .3); o.rotateZ(r() * 6); o.updateMatrix();
      const b = pos.length / 3, N = new THREE.Vector3(nx, top ? .6 : .25, nz).normalize();
      for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const t = new THREE.Vector3(p * s, q * s, 0).applyMatrix4(o.matrix); pos.push(t.x, t.y, t.z); nor.push(N.x, N.y, N.z); uv.push(...leafCell(1, i, (p + 1) / 2, (q + 1) / 2)); col.push(c.r, c.g, c.b); }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, shared().leaf); m.receiveShadow = true; this.group.add(m);
  }
  /** Wild roadside growth: overlapping leafy lumps of uneven height, following the ground. */
  thicket(line: number[][], h: number, r: number, colors: RGB[], seed = 1) {
    const rnd = rng(seed), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], o = new THREE.Object3D(), t = new THREE.Vector3(), N = new THREE.Vector3(), cores: number[][] = [];
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i], line[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); this.blockRun(a, b, r * 1.1, h);
      for (let s = 0; s < L; s += r * .62) {
        const k = s / L, R = r * (.72 + rnd() * .5), H = h * (.62 + rnd() * .5), [x, z] = this.at(a[0] + (b[0] - a[0]) * k + (rnd() - .5) * r * .5, a[1] + (b[1] - a[1]) * k + (rnd() - .5) * r * .5), g = this.world.heightAt(x, z), hue = rnd();
        cores.push([x, g, z, R * .74, H * .82]);
        for (let q = 0, n = Math.round(44 * R * (H + R)); q < n; q++) {
          const w = rnd() * 6.283, y = Math.pow(rnd(), .8), f = Math.sqrt(Math.max(0, 1 - y * y * .92)) * (.86 + rnd() * .24), size = .3 + rnd() * .17, ex = rnd() < .05 ? 1.16 : 1;
          N.set(Math.cos(w) * f / R, y / H * 1.1, Math.sin(w) * f / R).normalize(); o.position.set(x + Math.cos(w) * f * R * ex, g + .05 + y * H * ex, z + Math.sin(w) * f * R * ex);
          o.lookAt(o.position.x + N.x + (rnd() - .5) * .9, o.position.y + N.y + (rnd() - .5) * .9, o.position.z + N.z + (rnd() - .5) * .9); o.rotateZ(rnd() * 6); o.updateMatrix();
          const c = new THREE.Color(colors[Math.floor((hue * .6 + rnd() * .4) * colors.length)]).multiplyScalar((.42 + .7 * y) * (.75 + rnd() * .5)), B = pos.length / 3;
          for (const [p, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { t.set(p * size, v * size, 0).applyMatrix4(o.matrix); pos.push(t.x, t.y, t.z); nor.push(N.x, N.y, N.z); uv.push(...leafCell(q % 5 ? 0 : 3, q, (p + 1) / 2, (v + 1) / 2)); col.push(c.r, c.g, c.b); }
          idx.push(B, B + 1, B + 2, B, B + 2, B + 3);
        }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, shared().leaf); m.receiveShadow = true; this.group.add(m);
    const core = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 9, 5, 0, 6.2832, 0, 1.5708), new THREE.MeshLambertMaterial({ color: 0x141c0d }), cores.length); cores.forEach(([x, y, z, a, b], i) => core.setMatrixAt(i, new THREE.Matrix4().makeScale(a, b, a).setPosition(x, y - .05, z))); core.castShadow = true; core.computeBoundingSphere(); this.group.add(core);
  }
  finish(): THREE.Group {
    for (const [skin, B] of this.skins) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3)); g.setIndex(B.idx);
      const m = new THREE.Mesh(g, shared()[skin]); m.castShadow = m.receiveShadow = true; this.group.add(m);
    }
    for (const p of this.glass) this.group.add(new THREE.Mesh(p, shared().glass));
    if (this.rods.length) { const m = new THREE.Mesh(mergeGeometries(this.rods)!, new THREE.MeshLambertMaterial({ vertexColors: true })); m.castShadow = m.receiveShadow = true; this.group.add(m); }
    return this.group;
  }
}

let mats: { clay: THREE.Material; stone: THREE.Material; plaster: THREE.Material; glass: THREE.Material; leaf: THREE.Material } | null = null;
function shared() {
  return mats ??= {
    plaster: new THREE.MeshLambertMaterial({ map: plasterTexture(), vertexColors: true }),
    clay: new THREE.MeshLambertMaterial({ map: clayTexture(), vertexColors: true }),
    stone: new THREE.MeshLambertMaterial({ map: claddingTexture(), vertexColors: true }),
    glass: new THREE.MeshLambertMaterial({ color: 0x9fb4b8, transparent: true, opacity: .32, side: THREE.DoubleSide, depthWrite: false }),
    leaf: foliage(),
  };
}
