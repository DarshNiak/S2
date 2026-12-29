import * as THREE from 'three';
import type { Way, World } from './data';
import { roadTexture, type RoadKind } from './textures';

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

export function buildRoads(world: World): THREE.Group {
  const group = new THREE.Group(), strips: Record<RoadKind, Strip> = { asphalt: new Strip, lane: new Strip, dirt: new Strip, ballast: new Strip };
  const steel = new Strip, deck = new Strip, masts: number[][] = [];
  for (const w of world.meta.ways) {
    const { pts, y } = dense(w), rail = w.k === 'rail';
    const kind: RoadKind = rail ? 'ballast' : w.k === 'primary' || w.k === 'secondary' ? 'asphalt' : w.k === 'unknown' || w.k === 'track' ? 'dirt' : 'lane';
    // narrower strips sit a touch higher so junctions do not flicker
    const lift = rail ? .1 : .09 + (kind === 'dirt' ? 0 : kind === 'lane' ? .012 : .024);
    const H = (x: number, z: number, i: number) => y[i] ?? world.heightAt(x, z);
    strips[kind].add(pts, w.w, 0, rail ? 4.8 : 9, (x, z, i) => H(x, z, i) + lift);
    if (y.some(v => v != null)) deck.add(pts, w.w + .8, 0, 6, (x, z, i) => y[i] != null ? y[i]! - .02 : world.heightAt(x, z) - .6);
    if (rail) {
      for (const s of [-.838, .838]) steel.add(pts, .09, s, 5, (_x, _z, i) => H(pts[i][0], pts[i][1], i) + .3);   // 1676 mm Indian broad gauge
      for (let i = 10; i < pts.length - 1; i += 22) {
        const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1];
        masts.push([pts[i][0], H(pts[i][0], pts[i][1], i), pts[i][1], Math.atan2(-dz, dx)]);
      }
    }
  }
  const mat = (k: RoadKind) => new THREE.MeshLambertMaterial({ map: roadTexture(k), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide });
  (Object.keys(strips) as RoadKind[]).forEach(k => { if (strips[k].idx.length) { const m = strips[k].mesh(mat(k)); m.renderOrder = -10 + ['dirt', 'lane', 'asphalt', 'ballast'].indexOf(k); group.add(m); } });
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
