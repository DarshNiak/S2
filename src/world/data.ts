/** Loads the baked world (tools/build_world.py) and answers "what is at this spot?". 1 unit = 1 real metre, x = east, z = south. */

export interface Way { k: string; w: number; n?: string; p: number[]; y?: (number | null)[] }
export interface Place { n: string; x: number; z: number }
export interface Meta {
  half: number; grid: number; n: number; lat: number; lon: number; treeCount: number; buildingCount: number;
  ways: Way[]; villages: { n: string; p: number[]; at?: number[]; ok?: boolean }[]; places: Place[];
}
/** `open`: a photo-built house that supplies its own walls through World.extra. */
export interface Building { pts: number[]; h: number; id: number; open?: boolean }
/** Obstacle; with `lo` it hangs that high above the ground, so people pass below it. */
export interface Block { pts: number[]; h: number; lo?: number }

export const CELL = 20;

/** Buckets items by the 20 m cells their bounding box touches. */
export class Grid<T> {
  private cells = new Map<number, T[]>();
  private key(cx: number, cz: number) { return (cx + 512) * 1024 + cz + 512; }
  add(item: T, x0: number, z0: number, x1: number, z1: number) {
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++)
      for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
        const k = this.key(cx, cz), a = this.cells.get(k);
        if (a) a.push(item); else this.cells.set(k, [item]);
      }
  }
  at(x: number, z: number): T[] { return this.cells.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []; }
  near(x: number, z: number, r: number): Set<T> {
    const out = new Set<T>();
    for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++)
      for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++)
        for (const i of this.cells.get(this.key(cx, cz)) ?? []) out.add(i);
    return out;
  }
}

export function inPoly(p: number[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
    if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
  return inside;
}

/** Closest point on the segment a-b to p: [x, z, distance, t]. */
export function closest(ax: number, az: number, bx: number, bz: number, x: number, z: number): [number, number, number, number] {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  const cx = ax + dx * t, cz = az + dz * t;
  return [cx, cz, Math.hypot(x - cx, z - cz), t];
}

interface Deck { ax: number; az: number; ay: number; bx: number; bz: number; by: number; w: number }
interface Platform { pts: number[]; y: number }

export class World {
  readonly buildings: Building[] = [];
  readonly solids = new Grid<Building>();
  readonly extra = new Grid<Block>();
  readonly trunks = new Grid<number>();
  readonly platforms = new Grid<Platform>();
  private decks = new Grid<Deck>();
  readonly tx: Float32Array; readonly tz: Float32Array; readonly th: Float32Array; readonly ts: Uint8Array;

  constructor(readonly meta: Meta, readonly h: Float32Array, readonly level: Float32Array, readonly grass: Uint8Array,
              trees: DataView, blds: Int16Array) {
    const n = meta.treeCount;
    this.tx = new Float32Array(n); this.tz = new Float32Array(n); this.th = new Float32Array(n); this.ts = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      this.tx[i] = trees.getInt16(i * 6, true) / 10; this.tz[i] = trees.getInt16(i * 6 + 2, true) / 10;
      this.th[i] = trees.getUint8(i * 6 + 4) / 8; this.ts[i] = trees.getUint8(i * 6 + 5);
      this.trunks.add(i, this.tx[i], this.tz[i], this.tx[i], this.tz[i]);
    }
    for (let i = 0; i < blds.length;) {
      const c = blds[i], pts: number[] = [];
      for (let k = 0; k < c * 2; k++) pts.push(blds[i + 2 + k] / 10);
      const b = { pts, h: blds[i + 1] / 10, id: this.buildings.length };
      this.buildings.push(b);
      const [x0, z0, x1, z1] = bounds(pts);
      this.solids.add(b, x0, z0, x1, z1);
      i += 2 + c * 2;
    }
    for (const w of meta.ways) if (w.y) for (let i = 0; i + 1 < w.y.length; i++) {
      const ay = w.y[i], by = w.y[i + 1];
      if (ay == null || by == null) continue;
      const [ax, az, bx, bz] = w.p.slice(i * 2, i * 2 + 4), m = w.w;
      this.decks.add({ ax, az, ay, bx, bz, by, w: w.w }, Math.min(ax, bx) - m, Math.min(az, bz) - m, Math.max(ax, bx) + m, Math.max(az, bz) + m);
    }
  }

  /** Terrain height; matches the triangles the terrain mesh draws. */
  heightAt(x: number, z: number): number {
    const { half, grid, n } = this.meta;
    const fx = Math.max(0, Math.min(n - 1.001, (x + half) / grid)), fz = Math.max(0, Math.min(n - 1.001, (z + half) / grid));
    const ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz, i = iz * n + ix;
    const b = this.h[i + 1], c = this.h[i + n];
    if (u + v < 1) { const a = this.h[i]; return a + (b - a) * u + (c - a) * v; }
    const d = this.h[i + n + 1];
    return d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }

  /** Water surface height, or -Infinity where there is no water. */
  waterAt(x: number, z: number): number {
    const { half, grid, n } = this.meta, ix = Math.round((x + half) / grid), iz = Math.round((z + half) / grid);
    const v = ix < 0 || iz < 0 || ix >= n || iz >= n ? NaN : this.level[iz * n + ix];
    return Number.isNaN(v) ? -Infinity : v;
  }

  /** Height a walker standing at `feet` rests on: terrain, a porch, or a bridge deck. */
  floorAt(x: number, z: number, feet: number): number {
    let y = this.heightAt(x, z);
    for (const p of this.platforms.at(x, z)) if (p.y > y && p.y <= feet + .55 && inPoly(p.pts, x, z)) y = p.y;
    for (const d of this.decks.at(x, z)) {
      const [, , dist, t] = closest(d.ax, d.az, d.bx, d.bz, x, z), dy = d.ay + (d.by - d.ay) * t;
      if (dist < d.w / 2 + .3 && dy > y && dy <= feet + .8) y = dy;
    }
    return y;
  }

  private *walls(x: number, z: number, r: number): Generator<Block> {
    for (const b of this.solids.near(x, z, r)) if (!b.open) yield b;
    for (const b of this.extra.near(x, z, r)) if (!b.lo) yield b;
  }

  /** Pushes a circle out of walls and tree trunks. */
  resolve(x: number, z: number, r: number, feet: number): [number, number] {
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const b of this.walls(x, z, r)) {
        if (feet > this.heightAt(x, z) + b.h + 1) continue;
        const inside = inPoly(b.pts, x, z);
        let best: [number, number, number, number] | null = null, p = b.pts;
        for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
          const c = closest(p[j], p[j + 1], p[i], p[i + 1], x, z);
          if (!best || c[2] < best[2]) best = c;
        }
        if (!best || (!inside && best[2] >= r)) continue;
        const [cx, cz, d] = best, s = (inside ? -1 : 1) / (d || 1e-6), push = r + .001;
        x = cx + (x - cx) * s * push; z = cz + (z - cz) * s * push; moved = true;
      }
      for (const i of this.trunks.near(x, z, 1)) {
        const dx = x - this.tx[i], dz = z - this.tz[i], d = Math.hypot(dx, dz), m = r + trunkRadius(this.th[i]);
        if (d < m) { const s = m / (d || 1e-6); x = this.tx[i] + dx * s; z = this.tz[i] + (d ? dz * s : m); moved = true; }
      }
      if (!moved) break;
    }
    const lim = this.meta.half - 15;
    return [Math.max(-lim, Math.min(lim, x)), Math.max(-lim, Math.min(lim, z))];
  }

  /** The building at a point, or the closest one whose wall is within `reach` metres. */
  buildingAt(x: number, z: number, reach = 0): Building | null {
    let best: Building | null = null, d = reach;
    for (const b of this.solids.near(x, z, reach)) {
      if (inPoly(b.pts, x, z)) return b;
      for (let i = 0, p = b.pts, j = p.length - 2; i < p.length; j = i, i += 2) { const c = closest(p[j], p[j + 1], p[i], p[i + 1], x, z)[2]; if (c < d) { d = c; best = b; } }
    }
    return best;
  }

  /** False where a walker's centre would be inside a house (houses can stand closer together than a person is wide). */
  free(x: number, z: number): boolean { for (const b of this.walls(x, z, 0)) if (inPoly(b.pts, x, z)) return false; return true; }

  /** True if a point is inside a building's volume (used by the camera). */
  blocked(x: number, y: number, z: number): boolean {
    const g = this.heightAt(x, z);
    for (const b of this.solids.at(x, z)) if (!b.open && y < g + b.h + .6 && inPoly(b.pts, x, z)) return true;
    for (const b of this.extra.at(x, z)) if (y < g + b.h + .2 && y > g + (b.lo ?? 0) - .15 && inPoly(b.pts, x, z)) return true;
    return false;
  }

  villageAt(x: number, z: number): string | null { return this.meta.villages.find(v => inPoly(v.p, x, z))?.n ?? null; }

  /** True on paving or its gravel edge; built once as one bit per square metre. */
  onRoad(x: number, z: number): boolean {
    const n = this.meta.half * 2;
    if (!this.paved) {
      this.paved = new Uint8Array(Math.ceil(n * n / 8));
      for (const w of this.meta.ways) for (let i = 0; i + 3 < w.p.length; i += 2) {
        const [ax, az, bx, bz] = w.p.slice(i, i + 4), r = w.w / 2 + .7;
        for (let u = Math.floor(Math.min(ax, bx) - r); u <= Math.max(ax, bx) + r; u++) for (let v = Math.floor(Math.min(az, bz) - r); v <= Math.max(az, bz) + r; v++) {
          const k = (v + n / 2) * n + u + n / 2; if (Math.abs(u) < n / 2 - 1 && Math.abs(v) < n / 2 - 1 && closest(ax, az, bx, bz, u + .5, v + .5)[2] < r) this.paved[k >> 3] |= 1 << (k & 7);
        }
      }
    }
    const k = (Math.floor(z) + n / 2) * n + Math.floor(x) + n / 2; return !!(this.paved[k >> 3] >> (k & 7) & 1);
  }
  private paved: Uint8Array | null = null;

  nearestRoad(x: number, z: number): { x: number; z: number; d: number; w: number; name?: string; ang: number } {
    let best = { x, z, d: Infinity, w: 3, ang: 0 } as { x: number; z: number; d: number; w: number; name?: string; ang: number };
    for (const w of this.meta.ways) {
      if (w.k === 'rail') continue;
      for (let i = 0; i + 3 < w.p.length; i += 2) {
        const [cx, cz, d] = closest(w.p[i], w.p[i + 1], w.p[i + 2], w.p[i + 3], x, z);
        if (d < best.d) best = { x: cx, z: cz, d, w: w.w, name: w.n, ang: Math.atan2(w.p[i + 2] - w.p[i], w.p[i + 3] - w.p[i + 1]) };
      }
    }
    return best;
  }
}

export const trunkRadius = (h: number) => .07 + h * .014;

export function bounds(p: number[]): [number, number, number, number] {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
  return [x0, z0, x1, z1];
}

/** WGS84 position to game metres (good to centimetres across this small area). */
export function fromLatLon(meta: Pick<Meta, 'lat' | 'lon'>, lat: number, lon: number): [number, number] {
  const p = (meta.lat * Math.PI) / 180, e2 = .00669437999, s = 1 - e2 * Math.sin(p) ** 2, a = 6378137;
  const north = (a * (1 - e2)) / s ** 1.5, east = (a / Math.sqrt(s)) * Math.cos(p);
  return [((lon - meta.lon) * Math.PI / 180) * east, -((lat - meta.lat) * Math.PI / 180) * north];
}

/** Game metres back to WGS84 [lat, lon]. */
export function toLatLon(meta: Pick<Meta, 'lat' | 'lon'>, x: number, z: number): [number, number] {
  const [ex, nz] = fromLatLon(meta, meta.lat + 1e-3, meta.lon + 1e-3);
  return [meta.lat - (z / -nz) * 1e-3, meta.lon + (x / ex) * 1e-3];
}

/** The code people quote to say which house a photo shows. */
export const codeOf = (b: Building) => `B-${b.id + 1}`;

export function decode(meta: Meta, f: Record<'height' | 'water' | 'grass' | 'trees' | 'buildings', ArrayBuffer>): World {
  const n = meta.n, d = new Int16Array(f.height), h = new Float32Array(n * n);
  for (let z = 0; z < n; z++) for (let x = 0, v = 0; x < n; x++) { v += d[z * n + x]; h[z * n + x] = (v - 1000) / 100; }
  const level = Float32Array.from(new Uint16Array(f.water), v => v ? (v - 1000) / 100 : NaN);
  return new World(meta, h, level, new Uint8Array(f.grass), new DataView(f.trees), new Int16Array(f.buildings));
}

export async function loadWorld(base: string, onProgress: (f: number) => void): Promise<World> {
  const names = ['height', 'water', 'grass', 'trees', 'buildings'] as const;
  let done = 0;
  const step = <T>(v: T) => { onProgress(++done / 6); return v; };
  const get = async (n: string) => {
    const r = await fetch(`${base}${n}`);
    if (!r.ok) throw new Error(`${n}: HTTP ${r.status}`);
    return r;
  };
  const meta = get('world.json').then(r => r.json() as Promise<Meta>).then(step);
  const bins = names.map(async n => {
    let buf = await (await get(`${n}.bin`)).arrayBuffer();
    const b = new Uint8Array(buf);
    if (b[0] === 0x1f && b[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    return [n, step(buf)] as const;
  });
  return decode(await meta, Object.fromEntries(await Promise.all(bins)) as Parameters<typeof decode>[1]);
}
