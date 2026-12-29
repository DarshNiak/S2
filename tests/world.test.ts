import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { SPEED, Walker } from '../src/player/controller';
import { codeOf, decode, fromLatLon, inPoly, toLatLon, type Meta } from '../src/world/data';

const raw = (n: string) => { const b = gunzipSync(readFileSync(`public/world/${n}.bin`)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
const meta = JSON.parse(readFileSync('public/world/world.json', 'utf8')) as Meta;
const fresh = () => decode(meta, { height: raw('height'), water: raw('water'), grass: raw('grass'), trees: raw('trees'), buildings: raw('buildings') });
const world = fresh();
const FROZEN = [[-1425.4,1454.1],[-799.6,1038.4],[1480.9,1483.2]];
const still = { x: 0, z: 0, run: false, jump: false };

describe('the baked village', () => {
  it('decodes completely', () => {
    expect(world.buildings.length).toBe(meta.buildingCount);
    expect(world.h.length).toBe(meta.n ** 2);
    expect(world.h.every(v => v > -8 && v < 25)).toBe(true);
    expect(world.tx.every(v => Math.abs(v) < meta.half)).toBe(true);
  });
  it('is 1:1: a known latitude/longitude gap has its real length in metres', () => {
    // 0.01 degree of latitude at 20.79 N is 1107.2 m, of longitude 1040.9 m (WGS84)
    const [x, z] = fromLatLon(meta, meta.lat + .01, meta.lon + .01);
    expect(-z).toBeCloseTo(1107.2, 0); expect(x).toBeCloseTo(1040.9, 0);
  });
  it('puts the high school pin at its real position', () => {
    const p = meta.places.find(q => q.n.includes('Naik'))!, [x, z] = fromLatLon(meta, 20.79375, 72.95114);
    expect(Math.hypot(p.x - x, p.z - z)).toBeLessThan(2);
  });
  it('gives every house a unique code that leads back to it, and a correct real-world position', () => {
    expect(new Set(world.buildings.map(codeOf)).size).toBe(world.buildings.length);
    const [lat, lon] = toLatLon(meta, 1200, -900), [x, z] = fromLatLon(meta, lat, lon);
    expect(Math.hypot(x - 1200, z + 900)).toBeLessThan(.5);
    const b = world.buildings[1041], cx = (b.pts[0] + b.pts[4]) / 2, cz = (b.pts[1] + b.pts[5]) / 2; expect(codeOf(world.buildingAt(cx, cz)!)).toBe('B-1042');
  });
  it('uses the village outline drawn by a villager', () => {
    const p = meta.places.find(q => q.n.includes('Naik'))!;
    expect(world.villageAt(p.x, p.z)).toBe('Sarikhurad'); expect(world.villageAt(-60, -600)).toBe('Sarikhurad');
    expect(world.villageAt(-60, -1290)).toBe('Saribujrang'); expect(world.villageAt(250, 430)).not.toBe('Sarikhurad');
  });
  it('never renumbers houses, because people have sent photos with these codes', () => {
    expect([1, 1042, 3233].map(n => world.buildings[n - 1].pts.slice(0, 2))).toEqual(FROZEN);
  });
  it('keeps every road out of the water', () => {
    for (const w of meta.ways) for (let i = 0; i < w.p.length; i += 2) if (w.y?.[i / 2] == null) expect(world.heightAt(w.p[i], w.p[i + 1])).toBeGreaterThan(world.waterAt(w.p[i], w.p[i + 1]));
  });
});

describe('the walker', () => {
  const road = world.nearestRoad(200, -60);
  const go = (run: boolean, len: number) => {
    const w = new Walker(fresh(), road.x, road.z), dir = { x: Math.sin(road.ang) * len, z: Math.cos(road.ang) * len, run, jump: false };
    for (let i = 0; i < 60; i++) w.step(1 / 60, dir);
    const x = w.x, z = w.z; for (let i = 0; i < 120; i++) w.step(1 / 60, dir);
    return Math.hypot(w.x - x, w.z - z) / 2;
  };
  it('walks, jogs and runs at real speeds', () => {
    expect(go(false, .6)).toBeCloseTo(SPEED.walk, 1); expect(go(false, 1)).toBeCloseTo(SPEED.jog, 1); expect(go(true, 1)).toBeCloseTo(SPEED.run, 0);
  });
  it('jumps and lands', () => {
    const w = new Walker(world, road.x, road.z), y = w.y; let top = y; w.step(1 / 60, { ...still, jump: true });
    for (let i = 0; i < 120; i++) { w.step(1 / 60, still); top = Math.max(top, w.y); }
    expect(top - y).toBeGreaterThan(.8); expect(top - y).toBeLessThan(1.1); expect(w.grounded).toBe(true); expect(w.y).toBeCloseTo(y, 2);
  });
  it('never ends up inside a house, even running at walls', () => {
    let seed = 5; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, bad: string[] = [];
    for (let k = 0; k < 150; k++) {
      const b = world.buildings[Math.floor(r() * world.buildings.length)], a = r() * 6.28, w = new Walker(world, 0, 0); w.place(b.pts[0] + Math.cos(a) * 6, b.pts[1] + Math.sin(a) * 6);
      for (let i = 0; i < 180; i++) { w.step(1 / 30, { x: b.pts[4] - w.x, z: b.pts[5] - w.z, run: true, jump: i % 50 === 0 }); if ([...world.solids.at(w.x, w.z)].some(q => inPoly(q.pts, w.x, w.z))) bad.push(`${b.id}@${i}`); }
    }
    expect(bad).toEqual([]);
  });
  /** Builds one photo-made house in a fresh world; returns how far from the target a runner ends up. */
  const visit = async (code: string, ox: number, oz: number, ux: number, uz: number) => {
    const { CUSTOM } = await import('../src/world/custom'), own = fresh(), g = globalThis as { document?: unknown }, had = g.document;
    g.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) }) };
    try { CUSTOM[code](own, own.buildings.find(q => codeOf(q) === code)!); } finally { g.document = had; }
    const at = (u: number, v: number): [number, number] => [ox + ux * u + uz * v, oz + uz * u - ux * v];
    return (u: number, v: number, u1: number, v1: number) => { const w = new Walker(own, ...at(u, v)), [x, z] = at(u1, v1); for (let i = 0; i < 150; i++) w.step(1 / 30, { x: x - w.x, z: z - w.z, run: true, jump: false }); return Math.hypot(w.x - x, w.z - z); };
  };
  it('B-1775, built from photos: closed walls, open parking', async () => {
    const [nx, nz, sx, sz] = world.buildings.find(q => codeOf(q) === 'B-1775')!.pts.slice(4, 8), l = Math.hypot(sx - nx, sz - nz), ux = (sx - nx) / l, uz = (sz - nz) / l;
    const walk = await visit('B-1775', sx - ux * 6.6, sz - uz * 6.6, ux, uz);
    expect(walk(1.8, -4, 1.8, 6)).toBeLessThan(.7);          // in under the house
    expect(walk(.6, -10, .6, -3)).toBeLessThan(.7);          // in through the open gate leaf
    expect(walk(5, -4, 5, 1.2)).toBeGreaterThan(.9);         // slotted front wall stops you
    expect(walk(9, 8, 5.5, 8)).toBeGreaterThan(.9);          // side wall stops you
  });
  it('B-1755, built from a photo: gate and porch open, walls closed', async () => {
    const a = -4.7 * Math.PI / 180, walk = await visit('B-1755', -182.82, -808.92, Math.sin(a), -Math.cos(a));
    expect(walk(10.5, -8, 10.1, -3.9)).toBeLessThan(.7);     // in through the open gate leaf
    expect(walk(7.8, -3, 4.6, 1)).toBeLessThan(.7);          // across the yard to the porch
    expect(walk(2.6, -3, 2.6, 1.5)).toBeLessThan(.7);        // up the steps
    expect(walk(8.8, -8, 8.8, -3)).toBeGreaterThan(1.5);     // closed gate leaf stops you
    expect(walk(11, 7, 7, 7)).toBeGreaterThan(1);            // side wall stops you
  });
  it('the hedge across the lane keeps to the roadside all the way', async () => {
    const walk = await visit('B-1775', 0, 0, 1, 0);
    for (let z = -826; z > -855; z -= 2) { const r = world.nearestRoad(-174.5, z); expect(walk(r.x + 1, -r.z, r.x - 1.4, -r.z)).toBeLessThan(.15); expect(walk(r.x, -r.z, r.x - 4, -r.z)).toBeGreaterThan(1.2); }
  });
  it('B-1775 entrance: walk in from the lane between the planter walls to the parked car, not over the walls', async () => {
    const [nx, nz, sx, sz] = world.buildings.find(q => codeOf(q) === 'B-1775')!.pts.slice(4, 8), l = Math.hypot(sx - nx, sz - nz), ux = (sx - nx) / l, uz = (sz - nz) / l;
    const walk = await visit('B-1775', sx - ux * 6.6, sz - uz * 6.6, ux, uz);
    expect(walk(1, -9.5, 1.05, -5)).toBeLessThan(.4); expect(walk(1.5, -5, 1.6, 8.5)).toBeLessThan(.4);
    expect(walk(1.7, -4, 5, -4)).toBeGreaterThan(1.5); expect(walk(1.7, -4, -2, -4)).toBeGreaterThan(1.5);
  });
  it('keeps the lane where the photos show it, between B-1755 and B-1775', () => {
    const r = world.nearestRoad(-174.9, -816); expect(Math.hypot(r.x + 174.9, r.z + 816)).toBeLessThan(1);      // moved 1.3 m west by the survey photos of 29 Dec 2026
  });
  it('the mango farm beside B-1775: hedge on both roads, no wild trees or grass, reachable from the yard', async () => {
    const walk = await visit('B-1775', 0, 0, 1, 0), w = (x: number, z: number, x1: number, z1: number) => walk(x, -z, x1, -z1);      // plain world positions
    expect(w(-158.6, -859, -158.6, -851.5)).toBeGreaterThan(1.5);   // main road hedge stops you
    expect(w(-170.5, -850, -165.5, -850)).toBeGreaterThan(1.5);     // lane hedge stops you
    expect(w(-165.6, -846.5, -164.6, -852)).toBeLessThan(.7);       // free to walk between the plants
    for (const [x, z] of [[-171.1, -850], [-160, -862.1], [-185, -861.6]]) expect(world.onRoad(x, z)).toBe(true);
    for (let i = 0; i < world.tx.length; i++) expect(world.tx[i] > -168 && world.tx[i] < -145 && world.tz[i] > -856 && world.tz[i] < -844).toBe(false);
    expect(world.grass[Math.round((-850 + meta.half) / meta.grid) * meta.n + Math.round((-160 + meta.half) / meta.grid)]).toBe(0);
  });
  it('knows paving from field, so no grass grows on the road', () => {
    expect(world.onRoad(-173.6, -816)).toBe(true); expect(world.onRoad(-190, -845)).toBe(false);
    const r = world.nearestRoad(200, -60); expect(world.onRoad(r.x, r.z)).toBe(true);
  });
  it('stops at deep water', () => {
    const { n, grid, half } = meta; let deep = 0; for (let i = 0; i < n * n; i++) if (world.level[i] - world.h[i] > (world.level[deep] - world.h[deep] || 0)) deep = i;
    const x = (deep % n) * grid - half, z = Math.floor(deep / n) * grid - half, w = new Walker(world, x, z - 250); w.place(x, z - 250); let max = 0;
    for (let i = 0; i < 2400; i++) { w.step(1 / 30, { x: x - w.x, z: z - w.z, run: true, jump: false }); max = Math.max(max, w.wade); }
    expect(max).toBeLessThan(1.3);
  });
});
