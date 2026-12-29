import * as THREE from 'three';

export const SUN = new THREE.Vector3(-.55, .62, .5).normalize();       // a clear winter afternoon
export const HAZE = new THREE.Color(0xcfd9da);

export function buildSky(time: { value: number }): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uSun: { value: SUN }, uHaze: { value: HAZE }, uTime: time },
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec3 vD; uniform vec3 uSun, uHaze; uniform float uTime;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1))) * 43758.5); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){
        vec3 d = normalize(vD); float y = max(d.y, 0.), s = max(dot(d,uSun),0.);
        vec3 c = mix(uHaze, vec3(.20,.42,.74), pow(y,.55));
        c += vec3(1.,.85,.6) * (pow(s, 900.) * 3. + pow(s, 24.) * .12);
        if (d.y > .03) { vec2 p = d.xz / (d.y + .12) * 1.5 + uTime * .004; float f = n(p)*.5 + n(p*2.1)*.25 + n(p*4.3)*.14 + n(p*8.7)*.08;
          c = mix(c, vec3(1.,.98,.95), smoothstep(.52,.82,f) * .75 * smoothstep(.03,.25,d.y)); }
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(new THREE.SphereGeometry(3000, 24, 16), m); o.renderOrder = -100; o.frustumCulled = false;
  return o;
}
