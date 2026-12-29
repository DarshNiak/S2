import * as THREE from 'three';
import type { House } from './kit';

/**
 * Parked saloons at their real sizes. Car axes: x to the right seen from behind, y up, z = distance from the tail towards the nose.
 * The body is one skin wrapped round the car, from the middle of the tail (c = 0) round the corner (1), along the side (2) and
 * round the front corner (3). Plates stay blank.
 */
type V3 = [number, number, number];
interface Car {
  L: number; W: number; axle: number; base: number; paint: number;
  tailR: number; noseR: number;               // how far the rounded corners reach along the car
  top: number[][];                            // [z, y] upper edge of the body: boot, belt line, bonnet
  roof: number[][];                           // [z, y] outline of the cabin; first and last point lie on the body
  slope: [number, number];                    // z where the rear window ends and the windscreen begins, on the roof
  shape: number[][];                          // [y share, width share, tail pulled in, nose pulled in]
  lean: number; pillar: number;               // cabin sides lean inwards; z of the middle door pillar
  windows: [number, number]; spokes: number;
  dress: (p: Painter) => void;
}
interface Painter { on: (rows: number[][], color: number, off?: number, both?: boolean) => void; box: (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number) => void; }

/** Smooth curve through [x, y] points. */
const curve = (p: number[][], x: number, k = 1) => {
  if (x <= p[0][0]) return p[0][k]; const n = p.length - 1; if (x >= p[n][0]) return p[n][k];
  let i = 0; while (x > p[i + 1][0]) i++;
  const m = (j: number) => j <= 0 || j >= n ? (p[Math.min(n, j + 1)][k] - p[Math.max(0, j - 1)][k]) / (p[Math.min(n, j + 1)][0] - p[Math.max(0, j - 1)][0]) : (() => { const a = (p[j][k] - p[j - 1][k]) / (p[j][0] - p[j - 1][0]), b = (p[j + 1][k] - p[j][k]) / (p[j + 1][0] - p[j][0]); return a * b <= 0 ? 0 : 2 * a * b / (a + b); })();
  const d = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / d, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p[i][k] + (t3 - 2 * t2 + t) * d * m(i) + (3 * t2 - 2 * t3) * p[i + 1][k] + (t3 - t2) * d * m(i + 1);
};
const SILL = .2, HUB = .3, ARCH = .345, GLASS = 0x0b1013, CHROME = 0xd4d8da, BLACK = 0x111214, RED = 0x9c0f14;

let shiny: THREE.Material | null = null, dull: THREE.Material | null = null;
/** Paint and glass mirror a small painted surrounding: bright sky, trees, ground. */
function materials() {
  if (!shiny) {
    const W = 64, H = 32, d = new Uint8Array(W * H * 4);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const up = (j + .5) / H * 2 - 1, tree = .16 + .1 * Math.sin(i * .59) + .06 * Math.sin(i * 1.77), c = up > tree ? [200 + 30 * up, 214 + 20 * up, 232] : up > -.02 ? [58, 74, 40] : [112, 100, 84];
      d.set([...c, 255], (j * W + i) * 4);
    }
    const env = new THREE.DataTexture(d, W, H); env.mapping = THREE.EquirectangularReflectionMapping; env.colorSpace = THREE.SRGBColorSpace; env.magFilter = env.minFilter = THREE.LinearFilter; env.needsUpdate = true;
    shiny = new THREE.MeshPhongMaterial({ vertexColors: true, envMap: env, combine: THREE.AddOperation, reflectivity: .055, specular: 0x555555, shininess: 90 });
    dull = new THREE.MeshLambertMaterial({ vertexColors: true });
  }
  return [shiny, dull!];
}

export function parkCar(h: House, K: Car, u: number, y: number, v: number) {
  const [gloss, matt] = materials(), parts = [0, 1].map(() => ({ pos: [] as number[], col: [] as number[], idx: [] as number[] }));
  /** Smooth sheet over a grid of points; `flip` when it is drawn on the left side. */
  const sheet = (g: V3[][], color: number, flip: boolean, part = 0) => {
    const B = parts[part], c = new THREE.Color(color), s = B.pos.length / 3, n = g[0].length;
    for (const row of g) for (const [x, q, z] of row) { B.pos.push(flip ? -x : x, q, -z); B.col.push(c.r, c.g, c.b); }
    for (let i = 0; i + 1 < g.length; i++) for (let j = 0; j + 1 < n; j++) { const a = s + i * n + j, b = a + 1, e = a + n, f = e + 1; B.idx.push(...(flip ? [a, e, b, b, e, f] : [a, b, e, b, f, e])); }
  };
  const both = (g: V3[][], color: number, part = 0) => { sheet(g, color, false, part); sheet(g, color, true, part); };
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number, part = 1) => {
    const P = (a: number, b: number, c: number): V3 => [a ? x1 : x0, b ? y1 : y0, c ? z1 : z0];
    for (const f of [[P(0, 0, 0), P(1, 0, 0), P(0, 1, 0), P(1, 1, 0)], [P(1, 0, 1), P(0, 0, 1), P(1, 1, 1), P(0, 1, 1)], [P(1, 0, 0), P(1, 0, 1), P(1, 1, 0), P(1, 1, 1)], [P(0, 0, 1), P(0, 0, 0), P(0, 1, 1), P(0, 1, 0)], [P(0, 1, 0), P(1, 1, 0), P(0, 1, 1), P(1, 1, 1)]]) sheet([[f[0], f[1]], [f[2], f[3]]], color, false, part);
  };

  // ---- body skin
  const half = K.W / 2, sq = (t: number) => Math.pow(Math.max(0, t), .56), axles = [K.axle, K.axle + K.base];
  const skin = (c: number, share: number, off = 0): V3 => {
    const w = (half + off) * curve(K.shape, share), a = curve(K.shape, share, 2) - off, b = K.L - curve(K.shape, share, 3) + off;
    if (c <= 1) { const t = c * Math.PI / 2; return [w * sq(Math.sin(t)), 0, a + K.tailR * (1 - sq(Math.cos(t)))]; }
    if (c >= 2) { const t = (3 - c) * Math.PI / 2; return [w * sq(Math.sin(t)), 0, b - K.noseR * (1 - sq(Math.cos(t)))]; }
    return [w, 0, a + K.tailR + (b - K.noseR - a - K.tailR) * (c - 1)];
  };
  const at = (c: number, share: number, off = 0): V3 => {
    const p = skin(c, share, off), hi = curve(K.top, p[2]); let q = SILL + (hi - SILL) * share;
    if (c > .8 && c < 2.2) for (const z of axles) { const d = Math.abs(p[2] - z); if (d < ARCH) q = Math.max(q, HUB + Math.sqrt(ARCH * ARCH - d * d)); }
    return [p[0], q, p[2]];
  };
  const span = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + (b - a) * i / n), bend = [0, .012, .03, .06, .1, ...span(.15, 1, 22)];
  const cs = [...bend, ...span(1, 2, 80), 2, ...bend.slice(1).reverse().map(c => 3 - c), 3], rows = Array.from({ length: 25 }, (_, i) => i / 24);
  both(rows.map(s => cs.map(c => at(c, s))), K.paint);
  both(Array.from({ length: 6 }, (_, i) => cs.map((c): V3 => { const [x, q, z] = at(c, 1), t = 1 - i / 5; return [x * t, q + .028 * (1 - t * t) * Math.min(1, x / half), z]; })), K.paint);      // boot and bonnet, slightly domed
  const zc = (z: number) => { const a = curve(K.shape, .6, 2) + K.tailR, b = K.L - curve(K.shape, .6, 3) - K.noseR; return 1 + (z - a) / (b - a); };
  /** Something that lies on the skin: rows of [c, lower y, upper y]. */
  const on: Painter['on'] = (r, color, off = .006, two = true) => {
    const fine = r.flatMap((p, i) => { const q = r[i + 1]; if (!q) return [p]; return span(0, 1, Math.max(1, Math.min(30, Math.ceil(Math.abs(q[0] - p[0]) / .012)))).map(t => p.map((a, k) => a + (q[k] - a) * t)); });
    const share = (c: number, q: number) => { const z = skin(c, .6)[2]; return (q - SILL) / (curve(K.top, z) - SILL); }, g = span(0, 1.125, 9).map(t => fine.map(([c, a, b]) => at(c, share(c, a + (b - a) * t), off)));
    if (two) both(g, color); else sheet(g, color, false);
  };

  // ---- cabin: sides lean in, the top follows the roof outline and is slightly domed
  const z0 = K.roof[0][0], z1 = K.roof[K.roof.length - 1][0], EDGE = .5;
  const cabin = (z: number, s: number, off = 0): V3 => {
    const lo = curve(K.top, z) - .015, hi = Math.max(lo, curve(K.roof, z)), end = Math.min(1, (z - z0) / .5, (z1 - z) / .7), base = half * (.9 - .1 * (1 - Math.sqrt(Math.max(0, end)))), H = hi - lo, e = base - H * K.lean - .02, r = Math.min(.07, H * .45);
    if (s <= EDGE) { const t = s / EDGE; return [base - (H - r) * t * K.lean + .025 * Math.sin(Math.PI * t) * Math.min(1, H * 3) + off, lo + (H - r) * t, z]; }
    const t = (s - EDGE) / (1 - EDGE); if (t < .2) { const a = t / .2 * Math.PI / 2; return [e - r * .9 + (r * .9 + .02) * Math.cos(a) + off * Math.cos(a), hi - r + r * Math.sin(a) + off, z]; }
    const k = (t - .2) / .8; return [(e - r * .9) * (1 - k), hi + .022 * (1 - (1 - k) ** 2) + off, z];
  };
  const zs = Array.from({ length: 49 }, (_, i) => z0 + (z1 - z0) * i / 48), ss = [0, .125, .25, .375, .5, .533, .567, .6, .7, .8, .9, 1];
  both(ss.map(s => zs.map(z => cabin(z, s))), K.paint);
  const steps = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), [r0, r1] = K.slope;
  for (const [a, b] of [[z0 + .05, r0 - .03], [r1 + .03, z1 - .04]]) both([.61, .7, .8, .9, 1].map(s => steps(a, b, 14).map((z): V3 => { const p = cabin(z, s, .005); return p; })), GLASS);      // rear window and windscreen
  const [w0, w1] = K.windows;
  const side = (a: number, b: number, lo: number, hi: number, color: number, off: number) => both([0, .25, .5, .75, 1].map(t => steps(a, b, 26).map((z): V3 => {
    const H = curve(K.roof, z) - curve(K.top, z), up = lo + (Math.min(hi, Math.max(lo, EDGE * (1 - .045 / Math.max(.05, H)))) - lo) * Math.min(1, .35 + (z - w0) / .32); return cabin(z, lo + (up - lo) * t, off);
  })), color);
  side(w0 - .03, w1 + .03, .03, .5, BLACK, .003); side(w0, K.pillar - .04, .055, .47, GLASS, .007); side(K.pillar + .04, w1, .055, .47, GLASS, .007);

  // ---- doors, handles, mirrors, underside
  const seam = (z: number) => { const c = zc(z), w = .0022; on([[c - w, .3, curve(K.top, z) - .02], [c + w, .3, curve(K.top, z) - .02]], 0x2b2d30, .003); };
  seam(K.pillar); seam(w1 + .12); seam(K.axle + .42);
  for (const z of [K.pillar - .17, K.pillar + .92]) on([[zc(z - .09), .845, .875], [zc(z + .09), .845, .875]], K.paint === 0x15171c ? 0x3c4046 : CHROME, .022);
  for (const s of [-1, 1]) { const a = half * .87, b = half + .13, q = curve(K.top, w1 - .1); box(Math.min(s * a, s * b), Math.max(s * a, s * b), q + .02, q + .16, w1 - .17, w1 - .07, K.paint, 0); }
  box(-half + .23, half - .23, .19, .62, .25, K.L - .5, 0x0c0d0e); box(-half + .06, half - .06, .19, .3, K.axle + .42, K.axle + K.base - .42, 0x0c0d0e);
  K.dress({ on, box: (a, b, c, d, e, f, k) => box(a, b, c, d, e, f, k, 0) });

  for (const [i, B] of parts.entries()) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3)); g.setIndex(B.idx); g.computeVertexNormals();
    h.mesh(g, i ? matt : gloss, u, y, v);
  }
  // ---- wheels, 185/60 R15
  for (const s of [-1, 1]) for (const z of axles) {
    const cx = u + s * (half - .115), put = (g: THREE.BufferGeometry, color: number) => h.solid(g, color, cx, y + HUB, v + z);
    put(new THREE.CylinderGeometry(.3, .3, .185, 28).rotateZ(Math.PI / 2), 0x17181a); put(new THREE.CylinderGeometry(.196, .196, .19, 24).rotateZ(Math.PI / 2), 0x2a2c2e);
    put(new THREE.TorusGeometry(.188, .011, 6, 28).rotateY(Math.PI / 2).translate(s * .094, 0, 0), 0xb4b8bb); put(new THREE.CylinderGeometry(.036, .036, .02, 12).rotateZ(Math.PI / 2).translate(s * .1, 0, 0), 0xb4b8bb);
    for (let i = 0; i < K.spokes; i++) put(new THREE.BoxGeometry(.014, .17, .026).translate(s * .098, .1, 0).rotateX(i / K.spokes * Math.PI * 2), 0xb4b8bb);
  }
  h.block(u - half, u + half, v, v + K.L, 1.45);
}

/** c for a point x metres from the middle of the tail of a car of width W. */
const tail = (W: number, rows: number[][]) => rows.map(([x, a, b]) => [Math.asin(Math.pow(x / (W / 2), 1 / .56)) * 2 / Math.PI, a, b]);
const PLATE = 0xc9cbc8, LAMP = 0x7f8c92;
/** Toyota Etios saloon: tall three-cornered tail lamps, chrome bar across the boot, plate low in the bumper. */
export const ETIOS: Car = {
  L: 4.265, W: 1.695, axle: .93, base: 2.55, paint: 0xc3c7c9, tailR: .5, noseR: .75, spokes: 12,
  top: [[0, 1.0], [.12, 1.035], [.5, 1.035], [1.3, .98], [2.4, .955], [3.1, .95], [3.7, .87], [4.1, .74], [4.265, .66]],
  roof: [[.4, 1.03], [.62, 1.17], [.9, 1.33], [1.16, 1.43], [1.5, 1.49], [1.95, 1.51], [2.35, 1.48], [2.62, 1.41], [2.95, 1.22], [3.32, .935]],
  slope: [1.12, 2.66], windows: [.9, 3.0], pillar: 1.86, lean: .36,
  shape: [[0, .93, .07, .1], [.12, .965, .02, .03], [.3, .985, 0, 0], [.5, 1, .01, 0], [.56, 1, .055, .02], [.75, .995, .075, .06], [.9, .975, .08, .13], [.97, .95, .095, .2], [1, .915, .13, .28]],
  dress: ({ on, box }) => {
    const t = (rows: number[][]) => tail(1.695, rows), RIM = [[.84, .635, .9], [.88, .64, .84], [.91, .65, .74]];
    on([...t([[.5, .655, .665], [.54, .645, .76], [.58, .64, .86], [.63, .638, .955], [.67, .636, .985], [.72, .634, .98], [.78, .634, .95]]), ...RIM], RED, .008);
    on(t([[.54, .668, .715], [.6, .662, .735], [.68, .66, .738], [.76, .66, .725]]), 0xb4a6a2, .012);       // clear part of the lamp
    on(t([[0, .925, .955], [.3, .925, .955], [.5, .93, .95], [.58, .938, .946]]), 0x70767a, .014);
    on(t([[0, .858, .908], [.03, .86, .906], [.055, .872, .894]]), CHROME, .016); on(t([[0, .87, .896], [.034, .877, .889]]), 0x6d7276, .018);
    on(t([[0, .615, .622], [.4, .615, .622], [.52, .62, .627]]), 0x55595c, .004); on(t([[.495, .62, .66], [.5, .62, .66]]), 0x55595c, .004);     // boot lid gap
    on(t([[0, .4, .53], [.29, .4, .53]]), 0xa3a7a9, .004); box(-.25, .25, .405, .52, -.012, .02, PLATE);
    on([[0, .2, .27], [.6, .2, .27], [.8, .2, .25]], 0x3a3d40, .004);
    on([[2.12, .6, .7], [2.3, .57, .7], [2.5, .55, .67], [2.62, .54, .62]], LAMP); on([[2.66, .46, .6], [2.85, .46, .61], [3, .46, .61]], 0x2b2d30); on([[2.64, .53, .55], [3, .53, .55]], CHROME, .014); on([[2.7, .28, .42], [3, .28, .42]], BLACK);
  },
};
/** Honda Amaze, third generation: slim lamps that wrap round the corners, plate in the boot lid, black lower bumper, fin on the roof. */
export const AMAZE: Car = {
  L: 3.995, W: 1.733, axle: .725, base: 2.47, paint: 0x15171c, tailR: .42, noseR: .6, spokes: 10,
  top: [[0, 1.03], [.08, 1.05], [.4, 1.03], [1.1, .985], [2.2, .965], [2.85, .97], [3.4, .93], [3.85, .82], [3.995, .74]],
  roof: [[.24, 1.04], [.42, 1.17], [.66, 1.32], [.9, 1.42], [1.2, 1.475], [1.6, 1.5], [2.05, 1.475], [2.33, 1.41], [2.68, 1.21], [3.03, .955]],
  slope: [.86, 2.37], windows: [.66, 2.72], pillar: 1.6, lean: .34,
  shape: [[0, .94, .07, .08], [.12, .97, .015, .02], [.3, .99, 0, 0], [.42, 1, .01, 0], [.52, .995, .05, .01], [.72, 1, .055, .02], [.88, .985, .05, .05], [.96, .96, .055, .1], [1, .925, .085, .17]],
  dress: ({ on, box }) => {
    const t = (rows: number[][]) => tail(1.733, rows);
    on([...t([[.45, .805, .885], [.55, .79, .9], [.68, .785, .91], [.8, .78, .915]]), [.82, .785, .915], [.88, .8, .905], [.91, .82, .9]], RED, .009);
    on([...t([[.48, .836, .85], [.65, .835, .852], [.8, .835, .852]]), [.86, .837, .852]], 0x3a0507, .012);
    on(t([[0, .89, .95], [.034, .89, .95]]), CHROME, .012); on(t([[0, .905, .935], [.022, .905, .935]]), 0x15171c, .014);
    on(t([[0, .665, .83], [.3, .665, .83], [.36, .69, .81]]), 0x0b0c0e, .004); box(-.25, .25, .69, .8, .035, .066, PLATE);
    on(t([[0, .6, .606], [.45, .6, .606], [.6, .61, .616]]), 0x030303, .004);
    on([[0, .2, .4], [.4, .2, .4], [.7, .2, .34], [.84, .2, .27]], 0x0a0a0b, .005); on(t([[.6, .42, .45], [.77, .42, .45]]), 0x7c1015, .01);
    box(-.018, .018, 1.5, 1.565, .98, 1.12, 0x15171c);
    on([[2.15, .68, .76], [2.35, .65, .76], [2.5, .64, .74], [2.62, .65, .72]], LAMP); on([[2.66, .5, .7], [2.85, .5, .71], [3, .5, .71]], 0x0a0b0c); on([[2.55, .72, .735], [3, .72, .735]], CHROME, .014);
  },
};
