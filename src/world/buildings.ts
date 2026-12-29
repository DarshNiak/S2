import * as THREE from 'three';
import type { Building, World } from './data';
import { bounds, closest, codeOf } from './data';
import { CUSTOM } from './custom';
import { facadeTexture, rng, roofTexture } from './textures';

const PAINT = [0xf3efe6, 0xf0e4c8, 0xf4dfa6, 0xcfe3cf, 0xbcd9dc, 0xf0c9b8, 0xe9d3df, 0xd9d2c4, 0xf2c98f, 0xb9b4aa, 0xc9d7ea, 0xe8b9a0];
const TILE = [0xa4553a, 0x8f4a35, 0xb0623f, 0x7d4b3b], SHEET = [0x9aa3a8, 0x6f8fa8, 0xb8b4a8, 0x8a5a4a];

class Mesh3 {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; idx: number[] = [];
  /** Quad a-b-c-d counter-clockwise seen from outside, uv corners matching. */
  quad(a: number[], b: number[], c: number[], d: number[], uv: number[], col: THREE.Color) {
    const s = this.pos.length / 3, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1; n = n.map(t => t / l);
    for (const p of [a, b, c, d]) { this.pos.push(...p); this.nor.push(...n); this.col.push(col.r, col.g, col.b); }
    this.uv.push(...uv); this.idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  box(c: number[], ax: number[], hx: number, hz: number, y0: number, y1: number, col: THREE.Color, uv: number[]) {
    const [ux, uz] = ax, k = (s: number, t: number, y: number) => [c[0] + ux * s * hx - uz * t * hz, y, c[1] + uz * s * hx + ux * t * hz];
    const r = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
    for (let i = 0; i < 4; i++) { const p = r[i], q = r[(i + 1) % 4]; this.quad(k(p[0], p[1], y0), k(q[0], q[1], y0), k(q[0], q[1], y1), k(p[0], p[1], y1), uv, col); }
    this.quad(k(-1, 1, y1), k(1, 1, y1), k(1, -1, y1), k(-1, -1, y1), uv, col);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setIndex(this.idx);
    return g;
  }
}
const bay = (t: number, flat = false) => { const a = t / 4 + .004, b = (t + 1) / 4 - .004; return flat ? [a, .5, b, .5, b, .9, a, .9] : [a, .01, b, .01, b, .99, a, .99]; };
const PLAIN = bay(0, true);

/** Real footprint and height; paint, doors, windows and roof type are our own dressing until real photos arrive. */
function house(b: Building, world: World, wall: Mesh3, roof: Mesh3) {
  const p = b.pts, n = p.length / 2, r = rng(b.id * 7919 + 13), [x0, z0, x1, z1] = bounds(p), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const ys = Array.from({ length: n }, (_, i) => world.heightAt(p[i * 2], p[i * 2 + 1])), lo = Math.min(...ys) - .3, base = Math.max(...ys) + .32, top = base + b.h;
  const paint = new THREE.Color(PAINT[Math.floor(r() * PAINT.length)]).multiplyScalar(.88 + r() * .12), plinth = new THREE.Color(0x9b8f80), white = new THREE.Color(0xe6e1d6);
  const floors = Math.max(1, Math.round(b.h / 3.1)), fh = b.h / floors;
  const e = Array.from({ length: n }, (_, i) => { const j = (i + 1) % n, ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1]; return { ax, az, bx, bz, l: Math.hypot(bx - ax, bz - az) }; });
  const area = Math.abs(e.reduce((s, q) => s + q.ax * q.bz - q.bx * q.az, 0) / 2), shed = area < 22;
  const road = world.nearestRoad(cx, cz);
  let front = 0, best = Infinity;
  e.forEach((q, i) => { if (q.l < 1.6) return; const d = Math.hypot((q.ax + q.bx) / 2 - road.x, (q.az + q.bz) / 2 - road.z) - Math.min(q.l, 8) * .15; if (d < best) { best = d; front = i; } });

  e.forEach((q, i) => {
    if (q.l < .05) return;
    const P = (t: number, y: number) => [q.ax + (q.bx - q.ax) * t, y, q.az + (q.bz - q.az) * t];
    wall.quad(P(0, lo), P(1, lo), P(1, base), P(0, base), PLAIN, plinth);
    const nb = Math.max(1, Math.round(q.l / 3.2)), door = i === front ? Math.floor(r() * nb) : -1;
    for (let f = 0; f < floors; f++) for (let k = 0; k < nb; k++) {
      const wide = q.l / nb, t = f === 0 && k === door ? 2 : wide < 2 || (shed && r() < .7) ? 0 : r() < .62 ? (r() < .3 ? 3 : 1) : 0;
      wall.quad(P(k / nb, base + f * fh), P((k + 1) / nb, base + f * fh), P((k + 1) / nb, base + (f + 1) * fh), P(k / nb, base + (f + 1) * fh), bay(t), paint);
    }
    if (door >= 0) {                      // otla: the raised step where people sit
      const ux = (q.bx - q.ax) / q.l, uz = (q.bz - q.az) / q.l, nx = -uz, nz = ux, m = (door + .5) / nb, dep = shed ? .5 : 1.1, hw = shed ? .6 : Math.min(q.l / 2, 2.4);
      const mid = Math.max(hw, Math.min(q.l - hw, m * q.l)), ox = q.ax + ux * mid, oz = q.az + uz * mid, c = [ox + nx * dep / 2, oz + nz * dep / 2];
      wall.box(c, [ux, uz], hw, dep / 2, lo, base, plinth, PLAIN);
      wall.box([c[0] + nx * (dep / 2 + .18), c[1] + nz * (dep / 2 + .18)], [ux, uz], .7, .18, lo, base - .2, plinth, PLAIN);
      const pts: number[] = []; for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) pts.push(ox + ux * hw * s + nx * dep * t, oz + uz * hw * s + nz * dep * t);
      const bb = bounds(pts); world.platforms.add({ pts, y: base }, ...bb);
      if (!shed) wall.box(c, [ux, uz], hw + .15, dep / 2 + .1, base + 2.55, base + 2.65, white, PLAIN);    // slab over the door
    }
  });

  const gable = n === 4 && b.h < 4.6 && area < 170 && r() < .62;
  if (gable) {
    const s = e[0].l + e[2].l >= e[1].l + e[3].l ? 0 : 1, c = (i: number) => [p[((i + s) % 4) * 2], p[((i + s) % 4) * 2 + 1]];
    const [A, B, C, D] = [c(0), c(1), c(2), c(3)], w = Math.hypot(C[0] - B[0], C[1] - B[1]), rise = Math.min(2.2, w * .24), sheet = shed || r() < .3;
    const col = new THREE.Color((sheet ? SHEET : TILE)[Math.floor(r() * 4)]).multiplyScalar(.85 + r() * .25), l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / l, uz = (B[1] - A[1]) / l, o = .45;
    const M = [(A[0] + D[0]) / 2, (A[1] + D[1]) / 2], N = [(B[0] + C[0]) / 2, (B[1] + C[1]) / 2], vx = (D[0] - A[0]) / (w || 1), vz = (D[1] - A[1]) / (w || 1), dip = (rise / (w / 2 || 1)) * o;
    const eave = (q: number[], a: number, b2: number) => [q[0] + ux * o * a + vx * o * b2, top - dip + .06, q[1] + uz * o * a + vz * o * b2], ridge = (q: number[], a: number) => [q[0] + ux * o * a, top + rise + .06, q[1] + uz * o * a];
    const u0 = sheet ? .5 : 0, rep = Math.max(1, Math.round(l / (sheet ? 1.2 : 2.4)));
    for (let k = 0; k < rep; k++) {      // the texture half repeats along the ridge
      const mix = (a: number[], b2: number[], t: number) => a.map((v, i) => v + (b2[i] - v) * t), f = k / rep, g = (k + 1) / rep, uv = [u0, 0, u0 + .5, 0, u0 + .5, w / 4, u0, w / 4];
      roof.quad(mix(eave(A, -1, -1), eave(B, 1, -1), f), mix(eave(A, -1, -1), eave(B, 1, -1), g), mix(ridge(M, -1), ridge(N, 1), g), mix(ridge(M, -1), ridge(N, 1), f), uv, col);
      roof.quad(mix(eave(C, 1, 1), eave(D, -1, 1), f), mix(eave(C, 1, 1), eave(D, -1, 1), g), mix(ridge(N, 1), ridge(M, -1), g), mix(ridge(N, 1), ridge(M, -1), f), uv, col);
    }
    const T = (q: number[], y: number) => [q[0], y, q[1]];
    wall.quad(T(B, top), T(C, top), T(N, top + rise), T(N, top + rise), PLAIN, paint); wall.quad(T(D, top), T(A, top), T(M, top + rise), T(M, top + rise), PLAIN, paint);
  } else {                                 // flat slab with a parapet
    const par = shed ? .08 : .75, slab = new THREE.Color(0xb9b2a5).multiplyScalar(.85 + r() * .2), out = (i: number, k: number) => [p[i * 2] + (cx - p[i * 2]) * k, p[i * 2 + 1] + (cz - p[i * 2 + 1]) * k];
    const shape = THREE.ShapeUtils.triangulateShape(Array.from({ length: n }, (_, i) => new THREE.Vector2(p[i * 2], p[i * 2 + 1])), []), s = wall.pos.length / 3;
    for (let i = 0; i < n; i++) { wall.pos.push(p[i * 2], top, p[i * 2 + 1]); wall.nor.push(0, 1, 0); wall.uv.push(.1, .6); wall.col.push(slab.r, slab.g, slab.b); }
    for (const t of shape) wall.idx.push(s + t[0], s + t[1], s + t[2], s + t[2], s + t[1], s + t[0]);
    e.forEach((q, i) => {
      if (q.l < .05) return;
      const k = Math.min(.12, .3 / Math.max(2, Math.hypot(cx - q.ax, cz - q.az))), a = out(i, k), c = out((i + 1) % n, k), y = top + par;
      wall.quad([q.ax, top, q.az], [q.bx, top, q.bz], [q.bx, y, q.bz], [q.ax, y, q.az], PLAIN, paint);
      wall.quad([c[0], top, c[1]], [a[0], top, a[1]], [a[0], y, a[1]], [c[0], y, c[1]], PLAIN, paint);
      wall.quad([q.ax, y, q.az], [q.bx, y, q.bz], [c[0], y, c[1]], [a[0], y, a[1]], PLAIN, white);
    });
    if (!shed && area > 45 && r() < .55) {  // black water tank
      const black = new THREE.Color(0x1d1f22), tx = cx + (r() - .5) * 2, tz = cz + (r() - .5) * 2;
      for (const a of [0, Math.PI / 4]) wall.box([tx, tz], [Math.cos(a), Math.sin(a)], .52, .52, top + .25, top + 1.45, black, PLAIN);
      wall.box([tx, tz], [1, 0], .6, .6, top, top + .25, plinth, PLAIN);
    }
  }
}

export function buildBuildings(world: World): { group: THREE.Group; update(x: number, z: number, view: number): void } {
  const S = 150, cells = new Map<string, Building[]>(), group = new THREE.Group();
  for (const b of world.buildings) { const k = `${Math.floor(b.pts[0] / S)},${Math.floor(b.pts[1] / S)}`; (cells.get(k) ?? cells.set(k, []).get(k)!).push(b); }
  const facade = facadeTexture(), wm = new THREE.MeshLambertMaterial({ map: facade, vertexColors: true }), rm = new THREE.MeshLambertMaterial({ map: roofTexture(), vertexColors: true, side: THREE.DoubleSide });
  const list: { x: number; z: number; g: THREE.Group }[] = [];
  for (const [k, bs] of cells) {
    const wall = new Mesh3, roof = new Mesh3, g = new THREE.Group(), [ix, iz] = k.split(',').map(Number);
    for (const b of bs) { const own = CUSTOM[codeOf(b)]; if (own) g.add(own(world, b)); else house(b, world, wall, roof); }
    for (const [m, mat] of [[wall, wm], [roof, rm]] as const) if (m.idx.length) { const o = new THREE.Mesh(m.geometry(), mat); o.castShadow = o.receiveShadow = true; g.add(o); }
    group.add(g); list.push({ x: (ix + .5) * S, z: (iz + .5) * S, g });
  }
  return { group, update(x, z, view) { for (const c of list) c.g.visible = Math.hypot(c.x - x, c.z - z) < view + 110; } };
}

/** Name boards for the mapped places, set on the building nearest to the map pin. */
export function buildSigns(world: World): THREE.Group {
  const group = new THREE.Group();
  for (const p of world.meta.places) {
    let y = world.heightAt(p.x, p.z) + 3.4, x = p.x, z = p.z, best = 40;
    for (const b of world.solids.near(p.x, p.z, 40)) for (let i = 0; i < b.pts.length; i += 2) {
      const j = (i + 2) % b.pts.length, d = closest(b.pts[i], b.pts[i + 1], b.pts[j], b.pts[j + 1], p.x, p.z);
      if (d[2] < best) { best = d[2]; [x, z] = d; y = world.heightAt(x, z) + b.h + 2; }
    }
    const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = 1024; c.height = 128;
    g.font = '600 52px system-ui, sans-serif'; const w = Math.min(1000, g.measureText(p.n).width + 60);
    g.fillStyle = '#14532d'; g.beginPath(); g.roundRect(512 - w / 2, 16, w, 96, 14); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 5; g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.n, 512, 66, 960);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, fog: true })); s.scale.set(9, 9 / 8, 1); s.position.set(x, y, z); group.add(s);
  }
  return group;
}
