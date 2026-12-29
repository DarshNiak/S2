/** Where the phone points, worked out from its motion sensor and compass. Angles in degrees. */
export interface Aim { heading: number | null; pitch: number; roll: number }
export interface Raw { alpha: number; beta: number; gamma: number; compass: number | null; compassAcc: number | null; screen: number }

const D = Math.PI / 180, wrap = (a: number) => ((a % 360) + 360) % 360;
const azimuth = (v: number[]) => wrap(Math.atan2(v[0], v[1]) / D);

/** Phone axes in the world (x east, y north, z up) from the W3C angles: right edge, top edge, and out of the screen. */
export function axes(alpha: number, beta: number, gamma: number) {
  const [sa, ca, sb, cb, sg, cg] = [alpha, beta, gamma].flatMap(v => [Math.sin(v * D), Math.cos(v * D)]);
  return { right: [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg], top: [-sa * cb, ca * cb, sb], out: [ca * sg + sa * sb * cg, sa * sg - ca * sb * cg, cb * cg] };
}

/**
 * Direction of the rear camera. `offset` turns the sensor's own zero direction into north.
 * heading: 0 north, 90 east. pitch: + up. roll: + when the picture's right side is lower.
 */
export function aim(r: Raw, offset: number | null): Aim {
  const { right, top, out } = axes(r.alpha, r.beta, r.gamma), s = Math.sin(r.screen * D), c = Math.cos(r.screen * D), look = out.map(v => -v);
  const up = top.map((v, i) => v * c + right[i] * s), side = right.map((v, i) => v * c - top[i] * s);      // axes of the picture as it is shown
  return { heading: offset === null ? null : wrap(azimuth(look) + offset), pitch: Math.asin(Math.max(-1, Math.min(1, look[2]))) / D, roll: Math.atan2(-side[2], up[2]) / D };
}

/**
 * The compass gives the direction of the phone's TOP edge, which means nothing when the phone stands upright. So north is
 * learnt only while the phone is upright-ish but leaning (top edge has a clear direction), and kept by the gyroscope after that.
 */
export class North {
  offset: number | null = null; at = 0; private x = 0; private y = 0;
  feed(r: Raw, now: number, absolute = false) {
    if (absolute) { this.offset = 0; this.at = now; return; }
    if (r.compass === null || r.compassAcc === null || r.compassAcc < 0) return;
    const { right, top } = axes(r.alpha, r.beta, r.gamma);
    if (r.beta < 0 || r.beta > 90 || Math.hypot(top[0], top[1]) < .3 || Math.abs(right[2]) > .35) return;
    const o = (r.compass - azimuth(top)) * D, k = this.offset === null ? 1 : .04;
    this.x += (Math.cos(o) - this.x) * k; this.y += (Math.sin(o) - this.y) * k; this.offset = wrap(Math.atan2(this.y, this.x) / D); this.at = now;
  }
}

export interface Fix { lat: number; lon: number; acc: number; t: number }
type IosEvent = DeviceOrientationEvent & { webkitCompassHeading?: number; webkitCompassAccuracy?: number };
type Asks = { requestPermission?: () => Promise<string> };

export class Sensors {
  raw: Raw | null = null; fix: Fix | null = null; geoError = ''; north = new North(); onChange = () => {};
  /** Must be called straight from a tap. */
  askMotion(): Promise<boolean> {
    if (typeof DeviceOrientationEvent === 'undefined') return Promise.resolve(false);
    const ask = (DeviceOrientationEvent as unknown as Asks).requestPermission, p = ask ? ask.call(DeviceOrientationEvent).then(r => r === 'granted', () => false) : Promise.resolve(true);
    return p.then(async ok => {
      if (!ok) return false;
      const on = (e: Event) => this.motion(e as IosEvent, e.type === 'deviceorientationabsolute');
      if ('ondeviceorientationabsolute' in window && !ask) addEventListener('deviceorientationabsolute', on); else addEventListener('deviceorientation', on);
      for (let i = 0; i < 20 && !this.raw; i++) await new Promise(r => setTimeout(r, 100));      // a phone answers at once, a computer never
      return !!this.raw;
    });
  }
  private motion(e: IosEvent, absolute: boolean) {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    const has = typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0;
    this.raw = { alpha: e.alpha, beta: e.beta, gamma: e.gamma, compass: has ? e.webkitCompassHeading! : null, compassAcc: has ? e.webkitCompassAccuracy ?? -1 : null, screen: screen.orientation?.angle ?? Number((window as { orientation?: number }).orientation ?? 0) };
    this.north.feed(this.raw, Date.now(), absolute); this.onChange();
  }
  /** Resolves once the first position or a refusal arrives; later positions keep coming. */
  askLocation(): Promise<boolean> {
    if (!navigator.geolocation) { this.geoError = 'This browser has no location.'; return Promise.resolve(false); }
    return new Promise(done => navigator.geolocation.watchPosition(
      p => { this.geoError = ''; this.fix = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, t: p.timestamp }; done(true); this.onChange(); },
      e => { this.geoError = e.code === 1 ? 'refused' : 'No GPS signal yet.'; done(e.code !== 1); this.onChange(); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }));
  }
  aim(): Aim | null { return this.raw && aim(this.raw, this.north.offset); }
  /** Plain-language reasons not to trust the numbers right now. */
  warnings(now = Date.now()): string[] {
    const w: string[] = [], r = this.raw, f = this.fix;
    if (!f) w.push(this.geoError === 'refused' ? 'Location is off. Place the pin by hand.' : 'Waiting for GPS.');
    else if (f.acc > 12) w.push(`GPS is weak (±${Math.round(f.acc)} m). Check the pin by hand.`);
    else if (now - f.t > 60000) w.push('GPS has not updated for a minute. Check the pin.');
    if (!r) w.push('No motion sensor. Angles will be missing.');
    else if (this.north.offset === null) w.push('Compass not set. Hold the phone upright, lean its top away from you, wait a second.');
    else if (r.compassAcc !== null && (r.compassAcc < 0 || r.compassAcc > 20)) w.push(`Compass is weak${r.compassAcc > 0 ? ` (±${Math.round(r.compassAcc)}°)` : ''}. Move away from iron and turn the phone in a figure 8.`);
    else if (now - this.north.at > 120000) w.push('Compass is getting old. Hold the phone upright and lean its top away from you for a second.');
    return w;
  }
}
