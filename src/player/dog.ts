import * as THREE from 'three';
import { rng } from '../world/textures';

/**
 * The player: a German Shepherd modelled after the owner's own dog (two photos, Dec 2026). 60 cm at the shoulder, tan with a
 * black saddle, black muzzle and eye rims, large upright ears, white chest patch, black collar.
 * One smooth skin over a small skeleton; paws are placed on the ground first and the leg joints follow, so they do not slide.
 * Nose points to +z. All joints turn round the x axis unless noted.
 */
type V2 = [y: number, z: number];
type Ring = [x: number, y: number, z: number, rx: number, ry: number];
type Paint = (x: number, y: number, z: number, up: number, k: number) => THREE.Color;
interface Leg { side: number; hind: boolean; up: number; low: number; hock: number; paw: number; hip: V2; knee: V2; ankle: V2; foot: V2 }

const C = (h: number) => new THREE.Color(h), TAN = C(0xa57748), RED = C(0x885c37), SAND = C(0xc8a477), CREAM = C(0xe0cdb0), BLACK = C(0x1b1715), SMOKE = C(0x3a2f2a), WHITE = C(0xf0e8dc);
const mix = (a: THREE.Color, b: THREE.Color, t: number) => a.clone().lerp(b, Math.max(0, Math.min(1, t))), ramp = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const turn = ([y, z]: V2, a: number): V2 => [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)], sub = (a: V2, b: V2): V2 => [a[0] - b[0], a[1] - b[1]], plus = (a: V2, b: V2): V2 => [a[0] + b[0], a[1] + b[1]], dir = (a: V2) => Math.atan2(a[1], a[0]), len = (a: V2) => Math.hypot(...a), lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const PELVIS: V2 = [.5, -.22], CHEST: V2 = [.5, .02], NECK: V2 = [.55, .23], HEAD: V2 = [.745, .385];

export class Dog {
  readonly root = new THREE.Group();
  private bones: THREE.Bone[] = []; private at: V2[] = []; private legs: Leg[] = []; private ears: THREE.Object3D[] = []; private jaw = new THREE.Group(); private tail: number[] = [];
  private pelvis: number; private chest: number; private neck: number; private head: number;
  private phase = 0; private t = 0; private move = 0; private trot = 0; private gallop = 0; private air = 0; private sit = 0; private still = 0; private swim = 0; private pant = 0;

  constructor() {
    const bone = (p: V2, parent = -1, x = 0) => { const b = new THREE.Bone(), i = this.bones.length, q = parent < 0 ? [0, 0] : this.at[parent], px = parent < 0 ? 0 : this.bones[parent].userData.x; b.position.set(x - px, p[0] - q[0], p[1] - q[1]); b.userData.x = x; (parent < 0 ? this.root : this.bones[parent]).add(b); this.bones.push(b); this.at.push(p); return i; };
    this.pelvis = bone(PELVIS); this.chest = bone(CHEST, this.pelvis); this.neck = bone(NECK, this.chest); this.head = bone(HEAD, this.neck);
    const T: V2[] = [[.53, -.35], [.46, -.43], [.36, -.49], [.26, -.53]]; T.forEach((p, i) => this.tail.push(bone(p, i ? this.tail[i - 1] : this.pelvis)));
    for (const side of [1, -1]) for (const hind of [false, true]) {
      const hip: V2 = hind ? [.47, -.24] : [.46, .19], knee: V2 = hind ? [.305, -.145] : [.285, .125], ankle: V2 = hind ? [.17, -.335] : [.05, .19], foot: V2 = hind ? [.045, -.29] : ankle, x = side * (hind ? .082 : .085);
      const up = bone(hip, hind ? this.pelvis : this.chest, x), low = bone(knee, up, x), hock = hind ? bone(ankle, low, x) : low, paw = bone(foot, hock, x); this.legs.push({ side, hind, up, low, hock, paw, hip, knee, ankle, foot });
    }

    // ---- skin: rings of points along each part, tied to one or two bones
    const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], si: number[] = [], sw: number[] = [], r = rng(9), N = 22;
    const loft = (st: Ring[], chain: number[], joints: number[], paint: Paint, soft = .5, fine = 5) => {
      const curve = (k: number, s: number) => { const i = Math.min(st.length - 2, Math.floor(s)), f = s - i, a = st[Math.max(0, i - 1)][k], b = st[i][k], c = st[i + 1][k], d = st[Math.min(st.length - 1, i + 2)][k]; return b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); };
      const rings = (st.length - 1) * fine, base = pos.length / 3; let along = 0;
      for (let i = 0; i <= rings; i++) {
        const s = i / fine, [x, y, z, rx, ry] = [0, 1, 2, 3, 4].map(k => curve(k, s)), e = .04, s0 = Math.max(0, s - e), s1 = Math.min(st.length - 1, s + e), ty = curve(1, s1) - curve(1, s0), tz = curve(2, s1) - curve(2, s0), l = Math.hypot(ty, tz) || 1, v = joints.reduce((n, j) => n + ramp(j - soft, j + soft, s), 0), b0 = Math.min(chain.length - 1, Math.floor(v)), b1 = Math.min(chain.length - 1, b0 + 1);
        if (i) along += Math.hypot(y - curve(1, (i - 1) / fine), z - curve(2, (i - 1) / fine));
        for (let j = 0; j <= N; j++) {
          const a = j / N * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), X = x + c * Math.max(0, rx), Y = y + q * Math.max(0, ry) * tz / l, Z = z - q * Math.max(0, ry) * ty / l, o = paint(X, Y, Z, q, s).clone().multiplyScalar(.9 + r() * .2);
          pos.push(X, Y, Z); uv.push(j / N * 3, along * 5); col.push(o.r, o.g, o.b); si.push(chain[b0], chain[b1], 0, 0); sw.push(1 - (v - b0), v - b0, 0, 0);
          if (i && j) { const d = base + i * (N + 1) + j, p = d - N - 1; idx.push(p - 1, p, d - 1, p, d, d - 1); }
        }
      }
    };
    const wave = (x: number, z: number) => Math.sin(x * 61 + z * 37) * .5 + Math.sin(z * 83 - x * 29) * .5;
    const coat: Paint = (x, y, z, up) => {
      const w = wave(x, z) * .07; let c = mix(mix(TAN, RED, ramp(.1, .8, up) * .5), SAND, ramp(-.05, -.6, up + w));
      c = mix(c, CREAM, ramp(-.55, -.95, up + w) * ramp(.26, .1, z)); c = mix(c, SMOKE, ramp(-.02, .3, up + w) * ramp(-.34, -.22, z) * ramp(.27, .16, z) * .75);
      c = mix(c, BLACK, ramp(.2, .5, up + w) * ramp(-.31, -.2, z) * ramp(.2, .08, z)); return mix(c, WHITE, ramp(.27, .31, z) * ramp(.045, .02, Math.abs(x)) * ramp(.52, .48, y) * ramp(.38, .42, y));
    };
    loft([[0, .515, -.375, 0, 0], [0, .512, -.36, .062, .07], [0, .503, -.29, .102, .108], [0, .508, -.19, .098, .098], [0, .502, -.07, .104, .108], [0, .485, .05, .115, .135], [0, .475, .16, .117, .152], [0, .49, .25, .103, .138], [0, .515, .315, .07, .1], [0, .525, .345, 0, 0]], [this.pelvis, this.chest], [4], coat, 1.6);
    const nape: Paint = (x, y, _z, up) => mix(mix(mix(TAN, RED, ramp(0, .8, up)), SMOKE, ramp(.55, .95, up + wave(x, y) * .1) * ramp(.72, .6, y) * .8), mix(SAND, WHITE, ramp(.55, .5, y) * ramp(.05, .02, Math.abs(x))), ramp(-.1, -.7, up));
    loft([[0, .46, .13, .06, .08], [0, .525, .2, .1, .128], [0, .605, .285, .088, .103], [0, .685, .35, .076, .084], [0, .75, .395, .067, .07], [0, .78, .415, .03, .03]], [this.chest, this.neck, this.head], [1.6, 3.7], nape, .8);
    const EY: V2 = [.789, .497], face: Paint = (x, y, z, up) => {
      let c = mix(mix(TAN, RED, ramp(.3, .9, up)), SAND, ramp(.1, -.6, up)); const eye = Math.hypot(Math.abs(x) - .047, (y - EY[0]) * 1.1, (z - EY[1]) * .7);
      c = mix(c, SMOKE, ramp(.525, .56, z) * .85); c = mix(c, BLACK, ramp(.555, .6, z + wave(x, y) * .006)); c = mix(c, BLACK, ramp(.031, .015, eye) * .95); return mix(c, SMOKE, ramp(.012, .003, Math.abs(x)) * ramp(.6, .9, up) * ramp(.5, .4, z) * .35);
    };
    loft([[0, .76, .355, 0, 0], [0, .765, .37, .052, .05], [0, .772, .42, .074, .066], [0, .773, .465, .07, .062], [0, .763, .505, .052, .051], [0, .75, .54, .036, .038], [0, .745, .59, .0305, .033], [0, .744, .632, .026, .028], [0, .746, .65, .017, .018], [0, .747, .655, 0, 0]], [this.head], [], face, .5, 6);
    const brush: Paint = (x, y, _z, up) => mix(mix(TAN, SAND, ramp(-.2, .8, up)), BLACK, ramp(.15, -.5, up + wave(x, y) * .1) * .85);
    loft([[0, .535, -.32, .03, .03], [0, .525, -.36, .033, .034], [0, .455, -.432, .04, .044], [0, .36, -.49, .043, .05], [0, .26, -.53, .036, .042], [0, .185, -.553, .018, .02], [0, .165, -.558, 0, 0]], this.tail, [1.9, 3, 4], brush, .6);
    for (const l of this.legs) {
      const x = l.side * (l.hind ? .082 : .085), m = l.side, limb: Paint = (_x, y, _z, up) => mix(mix(mix(TAN, SAND, ramp(.42, .12, y) * .75), RED, l.hind ? ramp(.2, .45, y) * .5 : 0), SMOKE, l.hind ? ramp(-.4, -.95, up) * ramp(.3, .2, y) * .35 : ramp(.75, .98, up) * ramp(.2, .12, y) * ramp(.05, .1, y) * .3);
      if (l.hind) loft([[x - m * .03, .565, -.25, .02, .04], [x - m * .02, .5, -.245, .054, .1], [x - m * .008, .42, -.215, .056, .098], [x, .33, -.175, .046, .072], [x, .27, -.215, .033, .048], [x, .21, -.29, .022, .03], [x, .17, -.33, .02, .027], [x, .11, -.312, .018, .021], [x, .05, -.291, .02, .022], [x, .03, -.285, .018, .018]], [l.up, l.low, l.hock, l.paw], [3.3, 6, 8], limb, .7);
      else loft([[x - m * .035, .57, .15, .02, .04], [x - m * .02, .5, .175, .046, .085], [x - m * .008, .42, .172, .046, .078], [x, .34, .145, .038, .06], [x, .285, .133, .032, .042], [x, .2, .152, .025, .031], [x, .12, .172, .021, .024], [x, .06, .188, .021, .023], [x, .03, .192, .019, .019]], [l.up, l.low, l.paw], [3.8, 7], limb, .7);
      const [fy, fz] = [l.foot[0], l.foot[1]], toe: Paint = (_x, y) => mix(SAND, TAN, ramp(.02, .05, y)); void fy;
      loft([[x, .026, fz - .03, 0, 0], [x, .027, fz - .02, .02, .02], [x, .03, fz + .012, .028, .027], [x, .025, fz + .045, .03, .022], [x, .018, fz + .068, .023, .015], [x, .014, fz + .078, 0, 0]], [l.paw], [], toe, .5, 3);
      for (const q of [-.021, -.0075, .0075, .021]) loft([[x + q, .02, fz + .035, 0, 0], [x + q, .02, fz + .042, .0085, .013], [x + q, .015, fz + .078 - Math.abs(q) * .5, .0085, .013], [x + q, .01, fz + .09 - Math.abs(q) * .5, .003, .004], [x + q, .005, fz + .098 - Math.abs(q) * .5, 0, 0]], [l.paw], [], (_x, _y, z) => z > fz + .083 - Math.abs(q) * .5 ? CREAM : toe(0, .04, 0, 0, 0), .5, 2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(idx); g.computeVertexNormals();
    { const n = g.attributes.normal; for (let i = 0; i + N < n.count; i += N + 1) { const v = new THREE.Vector3(n.getX(i) + n.getX(i + N), n.getY(i) + n.getY(i + N), n.getZ(i) + n.getZ(i + N)).normalize(); n.setXYZ(i, v.x, v.y, v.z); n.setXYZ(i + N, v.x, v.y, v.z); } }      // no seam where a ring closes
    const fur = furTexture(), skin = new THREE.MeshStandardMaterial({ vertexColors: true, map: fur, bumpMap: fur, bumpScale: 1.2, roughness: .88 });
    const body = new THREE.SkinnedMesh(g, skin); body.castShadow = body.receiveShadow = true; body.frustumCulled = false; this.root.add(body); this.root.updateMatrixWorld(true); body.bind(new THREE.Skeleton(this.bones));

    // ---- parts that ride on the head
    const mat = (c: number, rough: number) => new THREE.MeshStandardMaterial({ color: c, roughness: rough }), on = (p: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, o: V2 = HEAD) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y - o[0], z - o[1]); q.castShadow = true; p.add(q); return q; }, H = this.bones[this.head], ball = (rad: number) => new THREE.SphereGeometry(rad, 14, 10);
    const wet = mat(0x0d0b0b, .25), iris = mat(0x7a4a22, .2), pupil = mat(0x050404, .08);
    on(H, ball(.0145).scale(1.15, .85, .8), wet, 0, .762, .648);
    for (const s of [-1, 1]) for (const [rad, m, out] of [[.0145, wet, 0], [.0098, iris, .0055], [.0058, pupil, .0101]] as [number, THREE.Material, number][]) on(H, ball(rad), m, s * (.0438 + out * .5), EY[0] - .0015 + out * .22, EY[1] - .002 + out * .83);
    for (const s of [-1, 1]) on(H, ball(.0015), new THREE.MeshBasicMaterial({ color: 0xffffff }), s * .0503, EY[0] + .0028, EY[1] + .0118);
    for (const s of [-1, 1]) on(H, ball(.0168).scale(1, .62, 1), mat(0x1d1512, .8), s * .0432, EY[0] + .0068, EY[1] - .0025).rotation.set(.12, 0, s * -.3);      // upper lids
    for (const s of [-1, 1]) {      // ears: tall cupped leaves, open to the front
      const e = new THREE.Group(); e.position.set(s * .05, .808 - HEAD[0], .405 - HEAD[1]); e.rotation.set(.02, s * .3, s * -.3); H.add(e); this.ears.push(e);
      const inside = C(0x6a5148);
      for (const back of [false, true]) {
        const p: number[] = [], c: number[] = [], ix: number[] = [], U = 12, W = 10;
        for (let i = 0; i <= U; i++) for (let j = 0; j <= W; j++) { const t = i / U, a = (j / W - .5) * 2, wd = .049 * Math.pow(Math.sin(Math.PI * Math.min(1, .2 + t * .8)), .55) * (1 - .12 * t), cup = (1 - a * a) * .03 * (1 - t * .75), th = back ? -.0035 : 0; p.push(a * wd + s * t * .008, -.03 + t * .158, -cup + th * (1 - a * a) - t * .012); const edge = ramp(.7, 1, Math.max(Math.abs(a), t)), q = back ? mix(mix(TAN, SMOKE, .3 + t * .3), BLACK, edge * .3) : mix(mix(inside, SAND, ramp(.3, .8, Math.abs(a)) * .5), TAN, edge); c.push(q.r, q.g, q.b); if (i && j) { const d = i * (W + 1) + j, b = d - W - 1; if (back) ix.push(b - 1, d - 1, b, b, d - 1, d); else ix.push(b - 1, b, d - 1, b, d, d - 1); } }
        const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); q.setIndex(ix); q.computeVertexNormals(); const o = new THREE.Mesh(q, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 })); o.castShadow = true; e.add(o);
      }
    }
    this.jaw.position.set(0, .735 - HEAD[0], .5 - HEAD[1]); H.add(this.jaw); const J: V2 = [.735, .5];
    on(this.jaw, ball(.03).scale(.86, .42, 2.05), mat(0x1d1816, .8), 0, .724, .56, J); on(this.jaw, ball(.02).scale(.85, .22, 2.3), mat(0xc4606a, .45), 0, .737, .578, J);
    const band = new THREE.Mesh(new THREE.TorusGeometry(.0865, .0085, 8, 30).scale(1, 1.17, 2), mat(0x141414, .7)); band.position.set(0, .625 - NECK[0], .303 - NECK[1]); band.rotation.x = -.86; band.castShadow = true; this.bones[this.neck].add(band);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.017, .0028, 6, 16), new THREE.MeshStandardMaterial({ color: 0x9a9c9e, metalness: .8, roughness: .35 })); ring.position.set(0, .54 - NECK[0], .372 - NECK[1]); this.bones[this.neck].add(ring);
    this.pose(0, 0);
  }

  /** speed in m/s over the ground; vy = climbing speed; wade = depth of the water he stands in. */
  update(dt: number, speed: number, grounded: boolean, vy: number, wade: number) {
    const k = (r: number) => 1 - Math.exp(-r * dt), ease = (a: number, b: number, r: number) => a + (b - a) * k(r);
    this.t += dt; this.still = speed > .15 || !grounded || wade > .05 ? 0 : this.still + dt;
    this.move = ease(this.move, speed > .15 ? 1 : 0, 9); this.trot = ease(this.trot, ramp(1.5, 2.4, speed), 7); this.gallop = ease(this.gallop, ramp(4.2, 5.4, speed), 6);
    this.air = ease(this.air, grounded ? 0 : 1, 13); this.swim = ease(this.swim, wade > .4 ? 1 : 0, 6); this.sit = ease(this.sit, this.still > 5 ? 1 : 0, this.still > 0 ? 3.2 : 11); this.pant = ease(this.pant, speed > 3.8 ? 1 : 0, speed > 3.8 ? 1.2 : .22);
    this.root.position.y += Math.max(0, wade - .36);      // floats with the back just above water
    this.pose(speed, vy); this.phase = (this.phase + dt * (this.swim > .5 ? 1.7 : speed / this.stride())) % 1;
  }
  private duty() { return lerp(lerp(.62, .4, this.trot), .22, this.gallop); }
  private sweep() { return lerp(lerp(.4, .42, this.trot), .5, this.gallop); }
  private stride() { return this.sweep() / this.duty(); }

  private pose(speed: number, vy: number) {
    const TAU = Math.PI * 2, m = this.move * (1 - this.air) * (1 - this.swim), g = this.gallop * m, tr = this.trot * (1 - this.gallop) * m, S = this.sit, p = this.phase * TAU, B = this.bones, sin = Math.sin, idle = (1 - this.move) * (1 - this.air), breath = sin(this.t * (2.2 + this.pant * 14)) * (.006 + this.pant * .006) * (1 - m);
    // ---- trunk: absolute pitch of rump and chest (negative = front up)
    const flex = sin(p + .6) * g, bob = Math.abs(sin(p + .5)) * .014 * tr + sin(p + 1.9) * .028 * g + sin(p * 2) * .004 * m;
    const pel: V2 = [lerp(PELVIS[0] - .012 * m + bob, .185, S) + this.air * .02, lerp(PELVIS[1], -.13, S)], tip = Math.max(-.4, Math.min(.3, -vy * .07)) * this.air;
    const pr = lerp(flex * .3 + tip, -.86, S), cr = lerp(-flex * .13 + tip + sin(p + 2.2) * .07 * g, -.78, S) + breath, che = plus(pel, turn(sub(CHEST, PELVIS), pr));
    B[this.pelvis].position.set(0, pel[0], pel[1]); B[this.pelvis].rotation.set(pr, sin(p) * .05 * m * (1 - g), sin(p) * .035 * m * (1 - g)); B[this.chest].rotation.set(cr - pr, sin(p) * -.08 * m * (1 - g), -sin(p) * .03 * m * (1 - g));
    // ---- neck and head: low and forward at speed, looking about when standing
    const look = sin(this.t * .43) * sin(this.t * .19 + 1) * idle, nr = lerp(.12 * m + .42 * g + sin(p * 2) * .03 * m - flex * .12 - this.swim * .5, -.16, S), hr = lerp(.06 * this.trot * m - .02 * g - flex * .05 - this.swim * .1, .04, S) + breath;
    B[this.neck].rotation.set(nr - cr, look * .35, 0); B[this.head].rotation.set(hr - nr, look * .55, sin(this.t * .31) ** 9 * .28 * idle);
    this.ears.forEach((e, i) => { const s = i ? 1 : -1, flick = Math.max(0, sin(this.t * 1.3 + i * 2.1) - .97) * 9 * idle; e.rotation.set(-.62 * g - .12 * tr + .04 * sin(p * 2) * m + .02, s * (.3 + flick), s * (-.3 + .1 * g)); });
    this.jaw.rotation.x = .03 + this.pant * (.33 + sin(this.t * 14) * .05);
    // ---- tail: hangs in a curve, streams out in a gallop, wags when standing
    const wag = sin(this.t * lerp(5, 8.5, S)) * idle * (.24 + .2 * sin(this.t * .37)), up = .25 * tr + .95 * g + this.air * .7 + this.swim * .8;
    this.tail.forEach((b, i) => B[b].rotation.set((i ? .1 + .1 * i : 0) + up * (i ? .12 : .75) + lerp(0, [-.15, .8, .42, .15][i], S) + sin(p * 2 - i) * .05 * m, 0, 0) && (B[b].rotation.y = (wag + sin(p - i * .7) * .07 * m) * (i ? .8 : .6)));
    // ---- legs: where each paw is in its step, then the joints that reach it
    const duty = this.duty(), sweep = this.sweep();
    for (const l of this.legs) {
      const L = l.side > 0, off = l.hind ? (L ? 0 : lerp(.5, .12, this.gallop)) : L ? lerp(lerp(.25, .5, this.trot), .5, this.gallop) : lerp(lerp(.75, 1, this.trot), .62, this.gallop), f = (this.phase + off) % 1, parent = l.hind ? pr : cr, joint = l.hind ? plus(pel, turn(sub(l.hip, PELVIS), pr)) : plus(che, turn(sub(l.hip, CHEST), cr));
      let step = 0, lift = 0, curl = 0;
      if (f < duty) step = .5 - f / duty; else { const s = (f - duty) / (1 - duty); step = -.5 + (s * s * (3 - 2 * s)); lift = sin(Math.PI * s) * lerp(lerp(.055, .085, this.trot), .15, this.gallop); curl = sin(Math.PI * Math.min(1, s * 1.25)) * lerp(.7, 1.15, this.gallop); }
      let y = l.foot[0] + lift * m, z = l.foot[1] + step * sweep * m, c = curl * m;
      if (this.swim > .01) { const q = p + off * TAU; y = lerp(y, .13 + sin(q) * .07, this.swim); z = lerp(z, l.foot[1] + Math.cos(q) * .13, this.swim); c = lerp(c, .5, this.swim); }
      y += this.air * (l.hind ? .07 : .2); z += this.air * (l.hind ? -.17 : .1); c += this.air * (l.hind ? .9 : 1);
      if (l.hind) { y = lerp(y, .035, S); z = lerp(z, .045, S); } else z = lerp(z, .2, S);
      // hind: the bone above the paw leans with the step; lying on the ground when he sits
      const shank = l.hind ? lerp(-step * .55 * m + c * .55, -1.02, S) : 0, target: V2 = l.hind ? plus([y, z], turn(sub(l.ankle, l.foot), shank)) : [y, z];
      const a = len(sub(l.knee, l.hip)), b = len(sub(l.ankle, l.knee)), way = sub(target, joint), d = Math.max(Math.abs(a - b) + .01, Math.min(a + b - .003, len(way))), bend = Math.acos(Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)))), dirUp = dir(way) + (l.hind ? -bend : bend) , knee = plus(joint, [Math.cos(dirUp) * a, Math.sin(dirUp) * a]), end = plus(joint, [Math.cos(dir(way)) * d, Math.sin(dir(way)) * d]), dirLow = dir(sub(end, knee));
      const u = dirUp - dir(sub(l.knee, l.hip)), w = dirLow - dir(sub(l.ankle, l.knee)); B[l.up].rotation.x = u - parent; B[l.low].rotation.x = w - u;
      if (l.hind) { B[l.hock].rotation.x = shank - w; B[l.paw].rotation.x = c * .8 - shank; } else B[l.paw].rotation.x = c - w;
    }
    void speed;
  }
}

/** Short fur: fine light and dark hairs lying along the body. */
function furTexture(): THREE.Texture {
  const c = document.createElement('canvas'), n = 256, r = rng(3); c.width = c.height = n; const x = c.getContext('2d')!; x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, n, n);
  for (let i = 0; i < 5200; i++) { const a = r() * n, b = r() * n, l = 7 + r() * 16, v = r() < .5 ? 255 : 128; x.strokeStyle = `rgba(${v},${v},${v},${.12 + r() * .22})`; x.lineWidth = .6 + r() * .8; for (const [p, q] of [[0, 0], [n, 0], [-n, 0], [0, -n], [0, n]]) { x.beginPath(); x.moveTo(a + p, b + q); x.lineTo(a + p + (r() - .5) * 4, b + q + l); x.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
