import * as THREE from 'three';
import type { World } from './data';

/** Creeks, ponds and the Ambika. */
export function buildWater(world: World, noise: THREE.Texture, sky: THREE.Color, time: { value: number }): THREE.Mesh {
  const { n, grid, half } = world.meta, L = world.level, pos: number[] = [], idx: number[] = [];
  const at = (x: number, z: number) => (x < 0 || z < 0 || x >= n || z >= n ? NaN : L[z * n + x]);
  const ids = new Map<number, number>();
  const vert = (x: number, z: number) => {
    const k = z * n + x, old = ids.get(k);
    if (old !== undefined) return old;
    let y = at(x, z);
    if (Number.isNaN(y)) { let s = 0, c = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const v = at(x + i, z + j); if (!Number.isNaN(v)) { s += v; c++; } } y = s / c; }
    pos.push(x * grid - half, y, z * grid - half); ids.set(k, pos.length / 3 - 1);
    return pos.length / 3 - 1;
  };
  for (let z = 0; z < n - 1; z++) for (let x = 0; x < n - 1; x++) {
    if ([at(x, z), at(x + 1, z), at(x, z + 1), at(x + 1, z + 1)].every(Number.isNaN)) continue;
    const a = vert(x, z), b = vert(x + 1, z), c = vert(x, z + 1), d = vert(x + 1, z + 1);
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.ShaderMaterial({
    transparent: true, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uSky: { value: sky }, uSun: { value: new THREE.Vector3() } }]),
    vertexShader: `varying vec3 vP;
      #include <fog_pars_vertex>
      void main(){ vP = position; vec4 mvPosition = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `varying vec3 vP; uniform sampler2D uNoise; uniform float uTime; uniform vec3 uSky, uSun;
      #include <common>
      #include <fog_pars_fragment>
      void main(){
        vec2 a = texture2D(uNoise, vP.xz*.035 + vec2(uTime*.010,uTime*.006)).rg, b = texture2D(uNoise, vP.xz*.11 - vec2(uTime*.018,-uTime*.011)).rg;
        vec3 N = normalize(vec3((a.x+b.x-1.)*.30, 1., (a.y+b.y-1.)*.30)), V = normalize(cameraPosition - vP);
        float f = .04 + .62 * pow(1. - max(dot(N,V),0.), 3.);
        vec3 col = mix(vec3(.060,.075,.042), uSky, f*.62);
        col += vec3(1.,.9,.7) * pow(max(dot(reflect(-V,N), uSun),0.), 160.) * .9;
        gl_FragColor = vec4(col, .9);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  m.uniforms.uNoise = { value: noise }; m.uniforms.uTime = time;
  return new THREE.Mesh(g, m);
}
