import type { World } from '../world/data';

export const SPEED = { walk: 1.6, jog: 3.4, run: 7 };   // m/s: a stroll, a jog, a fast run
const GRAVITY = 9.81, JUMP = 4.4, RADIUS = .3, MAX_WADE = 1.05;

export interface Intent { x: number; z: number; run: boolean; jump: boolean }   // x, z: world direction with length 0..1

/** Moves the walker. No rendering here, so it can be tested on its own. */
export class Walker {
  vx = 0; vz = 0; vy = 0; y: number; heading = 0; grounded = true;
  constructor(private world: World, public x: number, public z: number) { this.y = world.heightAt(x, z); }

  get speed() { return Math.hypot(this.vx, this.vz); }
  get wade() { return Math.max(0, this.world.waterAt(this.x, this.z) - this.y); }

  place(x: number, z: number) {
    const w = this.world, ok = (p: [number, number]) => w.free(...p) && w.waterAt(...p) - w.floorAt(p[0], p[1], 99) < .4;
    let spot = w.resolve(x, z, RADIUS, -99);
    for (let r = 1; !ok(spot) && r < 400; r += 1) for (let a = 0; a < 12 && !ok(spot); a++) spot = w.resolve(x + Math.cos(a * .5236) * r, z + Math.sin(a * .5236) * r, RADIUS, -99);
    [this.x, this.z] = spot;
    this.vx = this.vz = this.vy = 0; this.y = this.world.floorAt(this.x, this.z, this.world.heightAt(this.x, this.z) + .8); this.grounded = true;
  }

  step(dt: number, i: Intent) {
    const len = Math.min(1, Math.hypot(i.x, i.z)), top = i.run && len > .1 ? SPEED.run : len < .6 ? (len / .6) * SPEED.walk : SPEED.walk + ((len - .6) / .4) * (SPEED.jog - SPEED.walk);
    const slow = 1 / (1 + this.wade * 2.2), tx = len ? (i.x / Math.hypot(i.x, i.z)) * top * slow : 0, tz = len ? (i.z / Math.hypot(i.x, i.z)) * top * slow : 0;
    const k = 1 - Math.exp(-(this.grounded ? 9 : 2) * dt); this.vx += (tx - this.vx) * k; this.vz += (tz - this.vz) * k;
    if (len > .05) { const d = Math.atan2(i.x, i.z) - this.heading; this.heading += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-11 * dt)); }
    if (i.jump && this.grounded) { this.vy = JUMP; this.grounded = false; }

    const n = Math.max(1, Math.ceil((this.speed * dt) / .2));
    for (let s = 0; s < n; s++) {
      const ox = this.x, oz = this.z, [x, z] = this.world.resolve(ox + (this.vx * dt) / n, oz + (this.vz * dt) / n, RADIUS, this.y);
      if (!this.world.free(x, z)) { this.vx *= .5; this.vz *= .5; break; }                 // gap too narrow for a person
      const f = this.world.floorAt(x, z, this.y), depth = this.world.waterAt(x, z) - f;
      if (depth > MAX_WADE && depth > this.world.waterAt(ox, oz) - this.world.floorAt(ox, oz, this.y)) { this.vx = this.vz = 0; break; }   // too deep to wade
      this.x = x; this.z = z;
      if (this.grounded) this.y = f - this.y > -.6 ? f : this.y;
      if (this.grounded && this.y > f + .01) this.grounded = false;
    }
    if (!this.grounded) {
      this.vy -= GRAVITY * dt; this.y += this.vy * dt;
      const f = this.world.floorAt(this.x, this.z, this.y + .3);
      if (this.y <= f) { this.y = f; this.vy = 0; this.grounded = true; }
    }
  }
}
