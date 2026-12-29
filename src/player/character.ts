import * as THREE from 'three';

/** A 1.72 m villager in shirt, trousers and chappals, posed in code. */
export class Character {
  readonly root = new THREE.Group();
  private hips = new THREE.Group(); private chest = new THREE.Group(); private head = new THREE.Group();
  private arms: { up: THREE.Group; low: THREE.Group }[] = []; private legs: { up: THREE.Group; low: THREE.Group; foot: THREE.Group }[] = [];
  private phase = 0; private t = 0; private run = 0; private air = 0; private move = 0;

  constructor() {
    const mat = (c: number, rough = .85) => new THREE.MeshStandardMaterial({ color: c, roughness: rough });
    const skin = mat(0x9c6644, .65), shirt = mat(0x7fb0d6), trouser = mat(0x6b6256), hair = mat(0x17120f, .6), sole = mat(0x4b2f1f), white = mat(0xf4f1ea, .4), dark = mat(0x1a120d, .4), belt = mat(0x2a1c12);
    const add = (p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
    const limb = (r0: number, r1: number, l: number) => new THREE.LatheGeometry([[0, .0 + r0 * .7], [r0 * .72, r0 * .5], [r0, -r0 * .2], [(r0 + r1) / 2 + .003, -l / 2], [r1, -l], [r1 * .6, -l - r1 * .6], [0, -l - r1 * .8]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 14);
    const lathe = (pts: number[][], sx: number, sz: number) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 20).scale(sx, 1, sz);
    this.root.add(this.hips); this.hips.position.y = .93;
    add(this.hips, lathe([[0, -.12], [.13, -.1], [.165, 0], [.155, .09], [.15, .1]], 1, .74), trouser);
    add(this.hips, lathe([[.154, .075], [.158, .08], [.158, .11], [.152, .115]], 1.01, .76), belt);
    this.hips.add(this.chest); this.chest.position.y = .09;
    add(this.chest, lathe([[.158, -.06], [.162, .0], [.156, .12], [.178, .27], [.192, .37], [.186, .415], [.155, .455], [.07, .487], [0, .49]], 1, .64), shirt);
    add(this.chest, new THREE.BoxGeometry(.012, .42, .01), white, 0, .2, .117).rotation.x = -.03;
    for (const s of [-1, 1]) add(this.chest, new THREE.BoxGeometry(.075, .022, .03), shirt, s * .045, .478, .055).rotation.set(.5, s * -.4, s * -.5);
    add(this.chest, new THREE.CylinderGeometry(.052, .06, .12, 12), skin, 0, .52, 0);
    this.chest.add(this.head); this.head.position.y = .56;
    add(this.head, new THREE.SphereGeometry(.105, 20, 16).scale(.9, 1.16, .98), skin, 0, .105, .008);
    add(this.head, new THREE.SphereGeometry(.07, 14, 10).scale(.88, .7, .8), skin, 0, .03, .034);
    add(this.head, new THREE.SphereGeometry(.112, 20, 14, 0, 7, 0, 1.75).scale(.92, 1.12, .98), hair, 0, .118, -.010).rotation.x = -.42;
    add(this.head, new THREE.ConeGeometry(.017, .05, 8), skin, 0, .096, .113).rotation.x = -.25;
    add(this.head, new THREE.BoxGeometry(.062, .012, .014), hair, 0, .062, .1);     // moustache
    for (const s of [-1, 1]) {
      add(this.head, new THREE.SphereGeometry(.0145, 10, 8), white, s * .037, .122, .092); add(this.head, new THREE.SphereGeometry(.0085, 8, 8), dark, s * .037, .122, .102);
      add(this.head, new THREE.BoxGeometry(.036, .008, .012), hair, s * .038, .146, .1).rotation.z = s * -.1;
      add(this.head, new THREE.SphereGeometry(.022, 8, 8).scale(.5, 1, .8), skin, s * .095, .1, 0);
      const up = new THREE.Group(), low = new THREE.Group(); up.position.set(s * .183, .40, 0); this.chest.add(up); up.add(low); low.position.y = -.275;
      add(up, limb(.062, .042, .275), skin); add(up, limb(.068, .058, .19), shirt); add(low, limb(.043, .028, .235), skin);
      add(low, new THREE.SphereGeometry(.04, 10, 8).scale(.62, 1.25, .95), skin, 0, -.29, .005);
      this.arms.push({ up, low });
      const lu = new THREE.Group(), ll = new THREE.Group(), foot = new THREE.Group(); lu.position.set(s * .088, -.05, 0); this.hips.add(lu); lu.add(ll); ll.position.y = -.42; ll.add(foot); foot.position.y = -.41;
      add(lu, limb(.088, .062, .42), trouser); add(ll, limb(.063, .05, .37), trouser); add(ll, limb(.036, .032, .4), skin);
      add(foot, new THREE.SphereGeometry(.045, 10, 8).scale(.95, .75, 2.35), skin, 0, -.005, .055); add(foot, new THREE.BoxGeometry(.092, .022, .25), sole, 0, -.038, .052);
      add(foot, new THREE.TorusGeometry(.044, .009, 6, 12, Math.PI), sole, 0, -.01, .085);
      this.legs.push({ up: lu, low: ll, foot });
    }
  }

  /** speed in m/s over the ground; stride length keeps feet from sliding. */
  update(dt: number, speed: number, grounded: boolean, vy: number, wade: number) {
    const k = (r: number) => 1 - Math.exp(-r * dt);
    this.t += dt; this.move += ((speed > .15 ? 1 : 0) - this.move) * k(10);
    this.run += (Math.max(0, Math.min(1, (speed - 2.2) / 2.6)) - this.run) * k(8); this.air += ((grounded ? 0 : 1) - this.air) * k(14);
    const stride = 1.05 + speed * .33; this.phase += (speed * dt / stride) * Math.PI;
    const r = this.run, m = this.move * (1 - this.air), amp = m * Math.min(1, .35 + speed * .4) * (.48 + r * .42);
    this.legs.forEach((l, i) => {
      const p = this.phase + i * Math.PI, s = Math.sin(p), lift = Math.max(0, Math.cos(p));
      l.up.rotation.x = -s * amp - r * m * .22 - this.air * (i ? .75 : .2);
      l.low.rotation.x = m * (.10 + lift * (.75 + r * 1.05)) + r * m * .15 + this.air * (i ? 1.1 : .55);
      l.foot.rotation.x = m * (s * .3 - lift * .15) + this.air * .35;
    });
    this.arms.forEach((a, i) => {
      const s = Math.sin(this.phase + i * Math.PI), side = i ? 1 : -1;
      a.up.rotation.set(s * amp * .85 - this.air * .5, 0, side * (.12 + r * .06 + this.air * .55 + wade * .5)); a.low.rotation.x = -.16 - m * (.12 + r * 1.35) - this.air * .4;
    });
    const breathe = Math.sin(this.t * 1.7) * .012 * (1 - m);
    this.hips.position.y = .93 - m * (.012 + r * .045) + Math.abs(Math.sin(this.phase + .8)) * m * (.028 + r * .05) + breathe * .3;
    this.hips.rotation.y = Math.sin(this.phase) * -.09 * m; this.chest.rotation.set(.03 + r * .2 * m + breathe + this.air * Math.max(-.1, Math.min(.15, -vy * .02)), Math.sin(this.phase) * .16 * m, 0);
    this.head.rotation.set(-r * .14 * m - breathe, Math.sin(this.t * .5) * .16 * (1 - m), 0);
  }
}
