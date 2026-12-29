import * as THREE from 'three';
import type { Way, World } from './data';
import { grassTexture, roadTexture } from './textures';

export interface RoadMaps { asphalt: THREE.Texture; gravel: THREE.Texture; litter: THREE.Texture; wear: THREE.Texture; noise: THREE.Texture }

/** Road surfaces cut from photos of the lane between B-1755 and B-1775, flattened to a top-down view and made seamless. */
export async function loadRoadMaps(base: string, noise: THREE.Texture): Promise<RoadMaps> {
  const l = new THREE.TextureLoader(), get = async (n: string, colour = false) => { const t = await l.loadAsync(`${base}${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = colour ? 4 : 1; if (colour) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const [asphalt, gravel, litter, wear] = await Promise.all([get('asphalt').then(relief), get('gravel').then(relief), get('litter', true), get('roadwear')]);
  return { asphalt, gravel, litter, wear, noise };
}

/** Packs height (red) and its slopes (green, blue) into one texture, so the shader reads each surface once. */
function relief(t: THREE.Texture): THREE.Texture {
  const i = t.image as HTMLImageElement, n = i.width, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d')!; x.drawImage(i, 0, 0);
  const s = x.getImageData(0, 0, n, n).data, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let u = 0; u < n; u++) { const k = (y * n + u) * 4, h = s[k]; d[k] = h; d[k + 1] = 128 + (h - s[(y * n + (u + 1) % n) * 4]) / 2; d[k + 2] = 128 + (h - s[(((y + 1) % n) * n + u) * 4]) / 2; d[k + 3] = 255; }
  const r = new THREE.DataTexture(d, n, n); r.wrapS = r.wrapT = THREE.RepeatWrapping; r.magFilter = THREE.LinearFilter; r.minFilter = THREE.LinearMipmapLinearFilter; r.generateMipmaps = true; r.anisotropy = 4; r.needsUpdate = true; t.dispose(); return r;
}

/** Low quality leaves out the second texture layer and the relief. Materials pick this up when recompiled. */
export const roadDetail = { lite: false };

const VERGE = 2.3;                                    // gravel, straw and leaves on each side, metres
enum Kind { Lane, Main, Dirt, Gravel, Straw }
/** Height of the road above the bare ground, `d` metres out from the edge of a road `half` wide. */
export const roadLift = (d: number, half: number) => d < 0 ? .1 + .035 * (1 - ((d + half) / half) ** 2) : d < VERGE ? .1 - .075 * d / VERGE : 0;

/** Ground patches known from photos: centre line, half width at both ends. */
const PATCHES: { k: Kind; p: number[][]; h: [number, number] }[] = [
  { k: Kind.Gravel, h: [1.75, 3.1], p: [[-178.34, -819.08], [-177.14, -819.18], [-175.65, -819.3], [-174.05, -819.43]] },
  { k: Kind.Gravel, h: [1.45, 2.6], p: [[-169.21, -836.96], [-170.4, -837.13], [-171.59, -837.29], [-172.78, -837.45]] },
  { k: Kind.Gravel, h: [1.05, 1.05], p: [[-168.76, -852.24], [-169.29, -848.28], [-169.83, -844.31], [-170.37, -840.35], [-170.91, -836.39], [-171.44, -832.42], [-171.98, -828.46]] },
  { k: Kind.Lane, h: [1.5, 3.6], p: [[-171.1, -855.4], [-171.2, -857.2], [-171.4, -858.8], [-171.6, -860]] },      // the lane opens out into the main road
  { k: Kind.Straw, h: [5.3, 5.3], p: [[-183.99, -820.66], [-184.21, -823.35], [-184.41, -825.85], [-184.66, -828.84], [-184.86, -831.33]] },
];

class Ribbon {
  pos: number[] = []; road: number[] = []; dir: number[] = []; idx: number[] = [];
  /** `half` = half width of the paving; the ribbon runs `verge` further out. */
  add(pts: number[][], half: (i: number) => number, verge: number, kind: Kind, bare: (i: number) => boolean, height: (x: number, z: number, i: number, d: number) => number) {
    const rows: number[] = []; let dist = 0;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, h = half(i);
      if (i) dist += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      const cols = [-h - verge, -h - verge * .45, -h, -h * .5, 0, h * .5, h, h + verge * .45, h + verge]; rows.push(this.pos.length / 3);
      cols.forEach((t, c) => {
        const x = p[0] - uz * t, z = p[1] + ux * t; this.pos.push(x, height(x, z, i, Math.abs(t) - h), z); this.road.push(t, h, dist, kind + (bare(i) ? .5 : 0)); this.dir.push(ux, uz);
        if (i && c) { const d = rows[i] + c, e = rows[i - 1] + c; this.idx.push(e - 1, e, d - 1, e, d, d - 1); }
      });
    });
  }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('aRoad', new THREE.Float32BufferAttribute(this.road, 4)); g.setAttribute('aDir', new THREE.Float32BufferAttribute(this.dir, 2));
    g.setIndex(this.idx); g.computeVertexNormals(); return g;
  }
}

class Strip {
  pos: number[] = []; uv: number[] = []; idx: number[] = [];
  /** Lays a ribbon of `across` columns over points; y comes from `height`. */
  add(pts: number[][], w: number, off: number, vlen: number, height: (x: number, z: number, i: number) => number) {
    const cols = Math.max(2, Math.ceil(w / 1.6) + 1), start = this.pos.length / 3;
    let dist = 0;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
      if (i) dist += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      for (let c = 0; c < cols; c++) {
        const t = off + (c / (cols - 1) - .5) * w, x = p[0] + nx * t, z = p[1] + nz * t;
        this.pos.push(x, height(x, z, i), z); this.uv.push(c / (cols - 1), dist / vlen);
        if (i && c) { const d = start + i * cols + c, e = d - cols; this.idx.push(e - 1, e, d - 1, e, d, d - 1); }
      }
    });
  }
  mesh(mat: THREE.Material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
  }
}

function dense(w: Way): { pts: number[][]; y: (number | null)[] } {
  const pts: number[][] = [], y: (number | null)[] = [];
  for (let i = 0; i < w.p.length / 2; i++) {
    const x = w.p[i * 2], z = w.p[i * 2 + 1], d = w.y?.[i] ?? null;
    if (i) { const p = pts[pts.length - 1], q = y[y.length - 1]; pts.push([(p[0] + x) / 2, (p[1] + z) / 2]); y.push(q != null && d != null ? (q + d) / 2 : null); }
    pts.push([x, z]); y.push(d);
  }
  return { pts, y };
}

/** Two passes share this: first the verges of every road, then all paving on top, so junctions stay clean. */
function surface(maps: RoadMaps, paving: boolean): THREE.Material {
  const m = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: paving ? -3 : -2, polygonOffsetUnits: paving ? -6 : -4, side: THREE.DoubleSide });
  m.customProgramCacheKey = () => `road${paving}${roadDetail.lite}`;
  m.onBeforeCompile = s => {
    const lite = roadDetail.lite;
    Object.assign(s.uniforms, { tAsphalt: { value: maps.asphalt }, tGravel: { value: maps.gravel }, tLitter: { value: maps.litter }, tWear: { value: maps.wear }, tNoise: { value: maps.noise } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aRoad; attribute vec2 aDir; varying vec4 vRoad; varying vec2 vDir, vXZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = aRoad; vDir = aDir; vXZ = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vRoad; varying vec2 vDir, vXZ; uniform sampler2D tAsphalt, tGravel, tLitter, tWear, tNoise; vec2 bump;
      vec3 lin(float r, float g, float b) { return pow(vec3(r, g, b) / 255., vec3(2.2)); }
      float band(float x, float w) { return 1. - smoothstep(w * .4, w, abs(x)); }
      vec3 relief(sampler2D t, vec2 uv) { vec3 a = texture2D(t, uv).rgb; return vec3(a.x, (a.yz - .502) * 2.); }`)
      .replace('#include <map_fragment>', `
        vec2 A = vec2(vRoad.z, vRoad.x); float L = abs(vRoad.x), half_ = vRoad.y, kind = floor(vRoad.w + .01), bare = step(.3, fract(vRoad.w + .01)), far = length(vViewPosition), close = 1. - smoothstep(18., 70., far);
        ${paving ? 'if (kind > 2.5 || L > half_ + .3) discard;' : 'if (bare > .5 || (kind < 2.5 && L < half_ - .32)) discard;'}      // skip what the other pass covers
        vec3 big = texture2D(tNoise, vXZ * .031).rgb; float n1 = big.r, n4 = big.b, n2 = texture2D(tNoise, vXZ * .13).g, n3 = texture2D(tNoise, vXZ * .61).g;
        float d = L - half_ + (n2 - .5) * .24 + (n3 - .5) * .12; vec3 col; float alpha = 1.; bump = vec2(0.);
        ${paving ? `
        vec4 wear = texture2D(tWear, A / 8. + n1 * .02), wear2 = texture2D(tWear, A.yx / 13.7 + .37);
        vec3 a = relief(tAsphalt, A / 2.56), b = ${lite ? 'a' : 'relief(tAsphalt, A / 1.71 + .31)'}; float mixer = smoothstep(.35, .65, n4);
        float grain = mix(a.x, b.x, mixer) * 2.; bump = mix(a.yz, b.yz, mixer) * 1.1;
        if (kind < 1.5) {
          float main = step(.5, kind);
          col = mix(lin(133., 118., 103.), lin(98., 96., 94.), main * .8);                                // sun-bleached old bitumen
          col *= mix(1., pow(grain, 1.5), .35 + .65 * close);
          col *= .74 + .30 * wear.g + .26 * n1 + .16 * wear2.g;                                               // stains and old patches
          col = mix(col, lin(134., 115., 93.), clamp(.38 * smoothstep(-.75, 0., d) + .30 * smoothstep(.52, .8, wear2.g), 0., .6));   // tan dust, thick at the edges
          float track = band(L - half_ * .47, .42); col *= 1. - .09 * track;            // polished by tyres
          float rough = smoothstep(.34, .62, n3) * smoothstep(.25, .6, n1 * .7 + n4 * .3);
          float seam = max(band(d + .33 + (n2 - .5) * .10, .075), .7 * band(d + .14 + (n3 - .5) * .08, .05)) * rough * (1. - main);  // broken seams beside both edges
          col *= 1. - .52 * seam; bump += (vec2(n3, n2) - .5) * seam * .25;
          float crack = smoothstep(.18, .5, wear.r) * (.35 + .65 * smoothstep(.45, .6, n4)), pit = smoothstep(.35, .7, wear.b);
          col *= 1. - .62 * crack * (.3 + .7 * close) - .45 * pit * close;
          if (main > .5) { float paint = max(band(vRoad.x, .09) * step(fract(A.x / 9.), .36), band(L - half_ + .28, .08)); col = mix(col, lin(214., 208., 190.), paint * smoothstep(.36, .56, grain * .4 + n3 * .55) * .85); }
        } else {                                                                                               // earth track with two wheel ruts
          vec3 g = relief(tGravel, A / 1.9); vec3 l = texture2D(tLitter, A / 2.4).rgb; float rut = band(L - .72, .5);
          col = mix(lin(150., 122., 92.) * mix(1., g.x * 2.1, .5), l * vec3(1.35, 1.2, 1.), .45 * (1. - rut)) * (.8 + .4 * n1); col = mix(col, lin(176., 150., 118.) * (.8 + .4 * wear.g), .5 * rut); bump = g.yz * .7 * (1. - .7 * rut);
          alpha *= 1. - .55 * (1. - smoothstep(.12, .42, L)) * smoothstep(.4, .6, n2);
        }
        alpha *= 1. - smoothstep(-.025 - .1 * step(1.5, kind), .025 + .1 * step(1.5, kind), d + (grain - 1.) * .06);` : `
        vec3 g = relief(tGravel, vXZ / 1.45), g2 = ${lite ? 'g' : 'relief(tGravel, vXZ.yx / 1.02 + .4)'}; vec3 l = texture2D(tLitter, vXZ / 2.56).rgb, l2 = ${lite ? 'l' : 'texture2D(tLitter, vXZ.yx / 3.3 + .2).rgb'};
        float mixer = smoothstep(.4, .6, n4), stone = mix(g.x, g2.x, mixer); vec3 litter = mix(l, l2, mixer); vec2 gb = mix(g.yz, g2.zy, mixer);
        float straw = smoothstep(.40, .60, n2 * .55 + n1 * .5), fib = texture2D(tNoise, vec2(dot(vXZ, vec2(.8, .6)) * .35, dot(vXZ, vec2(-.6, .8)) * 3.1)).g;
        vec3 gravel = mix(lin(88., 80., 73.), lin(108., 93., 77.), smoothstep(.35, .65, n2)) * pow(stone * 2.15, 1.35);
        vec3 dry = litter * mix(vec3(1.02, .86, .74), vec3(1.9, 1.42, .86) * (.55 + .9 * fib), straw);
        float lum = dot(litter, vec3(.33));
        if (kind > 3.5) { col = dry; bump = vec2(dFdx(lum), dFdy(lum)) * 1.5 * close; alpha = (1. - smoothstep(-1.6, 0., L - half_ + (n2 - .5) * 1.6)) * .92; }
        else if (kind > 2.5) { col = gravel * vec3(1.75, 1.55, 1.3); bump = gb * 1.5; alpha = 1. - smoothstep(-.35, .05, d + (stone - .5) * .3); }
        else {
          float reach = .62 + (n1 - .5) * .5, t = smoothstep(-.16, .16, d - reach + (lum * 2.2 - stone) * .22);
          col = mix(gravel, dry, t); bump = gb * 1.5 * (1. - t) + vec2(dFdx(lum), dFdy(lum)) * 1.5 * t * close;
          col = mix(col, lin(128., 88., 68.) * (.6 + .8 * stone), .5 * band(d - .06, .16) * smoothstep(.4, .6, n4));     // reddish earth squeezed out at the edge
          col *= 1. - .42 * band(d - .015, .05) * (1. - step(1.5, kind));                                               // shade under the broken lip
          alpha = 1. - smoothstep(1.0, 2.05, d + (n2 - .5) * .9 + (.5 - stone) * .3); if (kind > 1.5) alpha *= .75;
        }
        `}
        diffuseColor = vec4(col, alpha);`)
      .replace('#include <normal_fragment_maps>', lite ? '' : `
        vec3 along = vec3(vDir.x, 0., vDir.y), side = vec3(-vDir.y, 0., vDir.x); ${paving ? '' : 'along = vec3(1., 0., 0.); side = vec3(0., 0., 1.);'}
        normal = normalize(normal + (viewMatrix * vec4(along * bump.x + side * bump.y, 0.)).xyz * 2.6 * (1. - smoothstep(6., 34., length(vViewPosition))));`);
  };
  return m;
}

export function buildRoads(world: World, maps: RoadMaps): THREE.Group {
  const group = new THREE.Group(), all = new Ribbon, ballast = new Strip, steel = new Strip, deck = new Strip, masts: number[][] = [];
  const ways = world.meta.ways.filter(w => w.k !== 'rail').map(w => ({ w, k: w.k === 'primary' || w.k === 'secondary' || w.k === 'tertiary' ? Kind.Main : w.k === 'unknown' || w.k === 'track' ? Kind.Dirt : Kind.Lane })), rank = [Kind.Dirt, Kind.Lane, Kind.Main];
  for (const { w, k } of ways.sort((a, b) => rank.indexOf(a.k) - rank.indexOf(b.k) || a.w.w - b.w.w)) {     // big roads paint over small ones
    const { pts, y } = dense(w);
    all.add(pts, () => w.w / 2, VERGE, k, i => y[i] != null, (x, z, i, d) => (y[i] ?? world.heightAt(x, z)) + roadLift(d, w.w / 2));
    if (y.some(v => v != null)) deck.add(pts, w.w + .8, 0, 6, (x, z, i) => y[i] != null ? y[i]! - .02 : world.heightAt(x, z) - .6);
  }
  for (const { k, p, h } of PATCHES) all.add(p, i => h[0] + (h[1] - h[0]) * i / (p.length - 1), .3, k, () => false, (x, z) => world.heightAt(x, z) + .06);
  const g = all.geometry(); [false, true].forEach(paving => { const m = new THREE.Mesh(g, surface(maps, paving)); m.receiveShadow = true; m.renderOrder = paving ? -9 : -12; m.frustumCulled = false; group.add(m); });

  for (const w of world.meta.ways) {
    if (w.k !== 'rail') continue;
    const { pts, y } = dense(w), H = (x: number, z: number, i: number) => y[i] ?? world.heightAt(x, z);
    ballast.add(pts, w.w, 0, 4.8, (x, z, i) => H(x, z, i) + .1);
    if (y.some(v => v != null)) deck.add(pts, w.w + .8, 0, 6, (x, z, i) => y[i] != null ? y[i]! - .02 : world.heightAt(x, z) - .6);
    for (const s of [-.838, .838]) steel.add(pts, .09, s, 5, (_x, _z, i) => H(pts[i][0], pts[i][1], i) + .3);   // 1676 mm Indian broad gauge
    for (let i = 10; i < pts.length - 1; i += 22) {
      const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1];
      masts.push([pts[i][0], H(pts[i][0], pts[i][1], i), pts[i][1], Math.atan2(-dz, dx)]);
    }
  }
  const bed = ballast.mesh(new THREE.MeshLambertMaterial({ map: roadTexture('ballast'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide })); bed.renderOrder = -7; group.add(bed);
  if (deck.idx.length) group.add(deck.mesh(new THREE.MeshLambertMaterial({ color: 0x9c978d, side: THREE.DoubleSide })));
  group.add(steel.mesh(new THREE.MeshStandardMaterial({ color: 0x8a8683, metalness: .7, roughness: .35, side: THREE.DoubleSide })));
  // overhead line masts: a 7.4 m post with a cantilever arm over the track
  const post = new THREE.InstancedMesh(new THREE.BoxGeometry(.22, 7.4, .22).translate(0, 3.7, 0), new THREE.MeshLambertMaterial({ color: 0x8d9294 }), masts.length);
  const arm = new THREE.InstancedMesh(new THREE.BoxGeometry(.07, .07, 2.9).translate(0, 5.9, -1.4), post.material, masts.length);
  const o = new THREE.Object3D();
  masts.forEach(([x, y, z, a], i) => { o.position.set(x, y, z); o.rotation.y = a; o.updateMatrix(); o.translateZ(2.45); o.updateMatrix(); post.setMatrixAt(i, o.matrix); arm.setMatrixAt(i, o.matrix); });
  post.frustumCulled = arm.frustumCulled = false; group.add(post, arm);
  return group;
}

/** Real stones, curled dry leaves and straw along the roadsides near the player. The same spot always gets the same things. */
export class Roadside {
  readonly group = new THREE.Group(); private lx = Infinity; private lz = Infinity; private stones; private leaves; private straw; private ways: Way[];
  constructor(private world: World, private reach = 24) {
    this.ways = world.meta.ways.filter(w => w.k !== 'rail');
    const rock = new THREE.IcosahedronGeometry(1, 0), p = rock.attributes.position; for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], k = .8 + .35 * Math.sin(x * 9 + y * 5 + z * 7); p.setXYZ(i, x * k, y * k * .62, z * k); } rock.computeVertexNormals();
    // a mango or teak leaf: long, pointed, folded on its rib and curling at both ends
    const leaf = new THREE.PlaneGeometry(1, .42, 6, 2).rotateX(-Math.PI / 2), q = leaf.attributes.position;
    for (let i = 0; i < q.count; i++) { const x = q.getX(i), w = Math.pow(Math.max(0, 1 - (2 * x) ** 2), .7); q.setXYZ(i, x, .05 + Math.abs(q.getZ(i)) * .5 * w + .75 * x * x * (x > 0 ? 1.2 : .6), q.getZ(i) * w); } leaf.computeVertexNormals();
    const tuft = [0, 1.05, 2.1].map(a => new THREE.PlaneGeometry(.8, .4).translate(0, .16, 0).rotateY(a)), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    for (const t of tuft) { const s = pos.length / 3; pos.push(...t.attributes.position.array); uv.push(...t.attributes.uv.array); for (let i = 0; i < 4; i++) nor.push(0, 1, 0); idx.push(...Array.from(t.index!.array, i => i + s)); }
    const grass = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); grass.setIndex(idx);
    const make = (g: THREE.BufferGeometry, m: THREE.Material, n: number, cast: boolean) => { const i = new THREE.InstancedMesh(g, m, n); i.frustumCulled = false; i.receiveShadow = true; i.castShadow = cast; i.setColorAt(0, new THREE.Color()); i.count = 0; this.group.add(i); return i; };
    const straw = new THREE.MeshLambertMaterial({ map: grassTexture(), alphaTest: .4, side: THREE.DoubleSide });
    straw.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };
    this.stones = make(rock, new THREE.MeshLambertMaterial({ flatShading: true }), 2600, false); this.leaves = make(leaf, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 2200, false);
    this.straw = make(grass, straw, 900, false);
  }
  update(x: number, z: number, on: boolean) {
    this.group.visible = on; if (!on || Math.hypot(x - this.lx, z - this.lz) < 3) return; this.lx = x; this.lz = z;
    const R = this.reach, m = new THREE.Matrix4(), e = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), c = new THREE.Color(); let ns = 0, nl = 0, nt = 0;
    const segs: { w: Way; i: number }[] = []; for (const w of this.ways) for (let i = 0; i + 3 < w.p.length; i += 2) if (Math.hypot(w.p[i] - x, w.p[i + 1] - z) < R + 8 && !w.y?.[i / 2]) segs.push({ w, i });
    const onRoad = (a: number, b: number, own: Way) => segs.some(({ w, i }) => { if (w === own) return false; const [ax, az, bx, bz] = w.p.slice(i, i + 4), t = Math.max(0, Math.min(1, ((a - ax) * (bx - ax) + (b - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2))); return Math.hypot(a - ax - (bx - ax) * t, b - az - (bz - az) * t) < w.w / 2 + .1; });
    for (const { w, i } of segs) {
      const [ax, az, bx, bz] = w.p.slice(i, i + 4), l = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / l, uz = (bz - az) / l, dirt = w.k === 'unknown' || w.k === 'track';
      let q = Math.imul(Math.round(ax * 10), 374761393) ^ Math.imul(Math.round(az * 10), 668265263); const r = () => { q = Math.imul(q ^ (q >>> 15), 2246822519) + 0x9e3779b9 | 0; const t = Math.imul(q ^ (q >>> 13), 3266489917); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
      const put = (mesh: THREE.InstancedMesh, k: number, d: number, side: number, s: number, tilt: number, sy = s): boolean => {
        const t = r() * l, a = r() * 6.283, b1 = (r() - .5) * tilt, b2 = (r() - .5) * tilt, o = side * (w.w / 2 + d), px = ax + ux * t - uz * o, pz = az + uz * t + ux * o, dist = Math.hypot(px - x, pz - z);
        if (dist > R || k >= mesh.instanceMatrix.count || onRoad(px, pz, w) || !this.world.free(px, pz)) return false;
        if (mesh === this.straw && px > -173.5 && px < -166 && pz > -859 && pz < -823) return false;      // bare gravel in front of B-1775 (survey photos)
        const f = Math.min(1, (R - dist) / 5); m.compose(V.set(px, this.world.heightAt(px, pz) + roadLift(d, w.w / 2), pz), Q.setFromEuler(e.set(b1, a, b2)), S.set(s * f, sy * f, s * f)); mesh.setMatrixAt(k, m); return true;
      };
      for (const side of [-1, 1]) {
        for (let k = 0; k < 60; k++) { const u = r(), d = .02 + r() * r() * 1.1, s = .008 + u * u * .03; if (put(this.stones, ns, d, side, s, .9)) { const v = .16 + r() * .22; this.stones.setColorAt(ns++, c.setRGB(v * 1.1, v, v * .88)); } }
        for (let k = 0; k < 46; k++) { const d = r() < .09 ? -r() * w.w * .6 : .35 + r() * 1.55, s = .07 + r() * .12; if (put(this.leaves, nl, d, side, s, .7)) { const v = .5 + r() * .8, y = r(); this.leaves.setColorAt(nl++, c.setRGB(.36 * v, (.19 + .10 * y) * v, (.085 + .07 * y) * v)); } }
        if (!dirt || r() < .6) for (let k = 0; k < 7; k++) { const s = .3 + r() * .42; if (put(this.straw, nt, .95 + r() * 1.35, side, s, .1, s * (.5 + r() * .7))) { const v = .75 + r() * .45, y = r() < .25 ? 1 : 0; this.straw.setColorAt(nt++, c.setRGB(1.0 * v * (1 - .5 * y), .5 * v, .6 * v)); } }
      }
    }
    for (const [mesh, k] of [[this.stones, ns], [this.leaves, nl], [this.straw, nt]] as const) { mesh.count = k; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true; }
  }
}
