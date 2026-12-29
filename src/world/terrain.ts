import * as THREE from 'three';
import type { World } from './data';

const CHUNK = 30;      // grid cells per chunk side (150 m)

/** The ground: 150 m chunks, 5 m triangles nearby and 10 m further off, coloured by the satellite image. */
export class Terrain {
  readonly group = new THREE.Group();
  private chunks: { x: number; z: number; ix: number; iz: number; near?: THREE.Mesh; far: THREE.Mesh }[] = [];

  constructor(private world: World, map: THREE.Texture, noise: THREE.Texture) {
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    this.mat = new THREE.MeshLambertMaterial({ map });
    this.mat.onBeforeCompile = s => {
      s.uniforms.uNoise = { value: noise };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position.xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vW; uniform sampler2D uNoise;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          float n1 = texture2D(uNoise, vW * .021).r, n2 = texture2D(uNoise, vW * .19).g, n3 = texture2D(uNoise, vW * .57).g, n4 = texture2D(uNoise, vW.yx * 1.9).g;
          float close = 1. - smoothstep(20., 90., length(vViewPosition));
          diffuseColor.rgb *= .32 + .30 * n1 + .30 * n2 + .50 * mix(.5, n3, close) + .36 * mix(.5, n4, close);
          float green = clamp((diffuseColor.g - max(diffuseColor.r, diffuseColor.b)) * 12., 0., 1.);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(1.22,1.04,.74), vec3(.80,1.06,.72), n2), .55 * green + .15);`);
    };
    const n = (world.meta.n - 1) / CHUNK, size = CHUNK * world.meta.grid;
    for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) {
      const far = this.build(ix, iz, 2);
      this.group.add(far);
      this.chunks.push({ x: -world.meta.half + (ix + .5) * size, z: -world.meta.half + (iz + .5) * size, ix, iz, far });
    }
    // flat land beyond the mapped square, so the horizon is never empty
    const apron = new THREE.Mesh(new THREE.RingGeometry(world.meta.half * .98, 7000, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6f7c48 }));
    apron.position.y = -3; this.group.add(apron);
  }
  private mat: THREE.MeshLambertMaterial;

  private build(cx: number, cz: number, step: number): THREE.Mesh {
    const { n, grid, half } = this.world.meta, h = this.world.h, k = CHUNK / step + 1;
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    const H = (x: number, z: number) => h[Math.max(0, Math.min(n - 1, z)) * n + Math.max(0, Math.min(n - 1, x))];
    const vert = (i: number, j: number, drop: number) => {
      const gx = cx * CHUNK + i * step, gz = cz * CHUNK + j * step, x = gx * grid - half, z = gz * grid - half;
      pos.push(x, H(gx, gz) - drop, z);
      const v = new THREE.Vector3(H(gx - 1, gz) - H(gx + 1, gz), 2 * grid, H(gx, gz - 1) - H(gx, gz + 1)).normalize();
      nor.push(v.x, v.y, v.z); uv.push((x + half) / (2 * half), 1 - (z + half) / (2 * half));
      return pos.length / 3 - 1;
    };
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) vert(i, j, 0);
    for (let j = 0; j < k - 1; j++) for (let i = 0; i < k - 1; i++) { const a = j * k + i, b = a + 1, c = a + k, d = c + 1; idx.push(a, c, b, b, c, d); }
    const skirt = (f: (t: number) => [number, number], flip: boolean) => {      // hides cracks between detail levels
      for (let t = 0; t < k - 1; t++) {
        const [i, j] = f(t), [i2, j2] = f(t + 1), a = j * k + i, b = j2 * k + i2, a2 = vert(i, j, 2), b2 = vert(i2, j2, 2);
        if (flip) idx.push(a, b, a2, b, b2, a2); else idx.push(a, a2, b, b, a2, b2);
      }
    };
    skirt(t => [t, 0], true); skirt(t => [t, k - 1], false); skirt(t => [0, t], false); skirt(t => [k - 1, t], true);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.matrixAutoUpdate = false;
    return m;
  }

  update(x: number, z: number, view: number) {
    for (const c of this.chunks) {
      const d = Math.max(Math.abs(c.x - x), Math.abs(c.z - z)) - 75, near = d < 160;
      if (near && !c.near) this.group.add(c.near = this.build(c.ix, c.iz, 1));
      if (c.near) c.near.visible = near;
      c.far.visible = !near && d < view;
    }
  }
}
