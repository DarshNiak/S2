import { describe, expect, it } from 'vitest';
import { decode, encode, stamp, type Rec } from '../src/survey/record';
import { aim, axes, North, type Raw } from '../src/survey/sensors';

const raw = (alpha: number, beta: number, gamma: number, screen = 0, compass: number | null = null): Raw => ({ alpha, beta, gamma, compass, compassAcc: compass === null ? null : 5, screen });
const near = (a: number | null, b: number) => expect(Math.abs((((a! - b) % 360) + 540) % 360 - 180)).toBeLessThan(.01);

describe('survey camera angles', () => {
  it('reads heading, pitch and roll upright', () => {
    for (const [r, h, p, l] of [[raw(0, 90, 0), 0, 0, 0], [raw(270, 90, 0), 90, 0, 0], [raw(90, 70, 0), 270, -20, 0], [raw(0, 110, 0), 0, 20, 0]] as [Raw, number, number, number][]) { const a = aim(r, 0); near(a.heading, h); near(a.pitch, p); near(a.roll, l); }
  });
  it('reads the same view when held sideways, either way round', () => {
    // left side down: the right edge points up, screen angle 90; right side down: 270
    const a = aim(raw(0, 0, -90, 90), 0), b = aim(raw(0, 0, 90, 270), 0); near(a.pitch, 0); near(a.roll, 0); near(b.pitch, 0); near(b.roll, 0); near(a.heading, 90); near(b.heading, 270);
  });
  it('gives a positive roll when the right side is lower', () => {
    const a = aim(raw(270, 80, 90), 0); expect(axes(270, 80, 90).right[2]).toBeLessThan(0); near(a.heading, 0); near(a.pitch, 0); near(a.roll, 10);
  });
  it('learns north from a leaning phone and keeps it when upright or sideways', () => {
    const n = new North(); n.feed(raw(200, 90, 0, 0, 123), 1); expect(n.offset).toBeNull();      // upright: the compass means nothing
    n.feed(raw(200, 45, 0, 0, 30), 2); near(n.offset, 230);      // sensor says 160, compass says 30
    near(aim(raw(200, 90, 0), n.offset).heading, 30); n.feed(raw(200, 0, -90, 90, 300), 3); near(n.offset, 230);
    const w = new North(); w.feed({ ...raw(200, 45, 0, 0, 30), compassAcc: -1 }, 1); expect(w.offset).toBeNull();
  });
});

it('details survive the QR text, Gujarati note included', () => {
  const r: Rec = { id: 'SABC', time: stamp(new Date(1.7e12)), mode: 'browser', code: 'B-1775', shot: 'FL', floor: '2', note: 'ગેટ; પાસે = 2 m', gps: { lat: 20.8001234, lon: 72.9487654, acc: 4.7, t: 0 }, pin: { lat: 20.80013, lon: 72.94877, x: -146.67, z: -834.59, moved: true }, aim: { heading: 319.4, pitch: -4.1, roll: .1 }, raw: raw(1, 2, 3, 0, 4), northAge: 12, w: 4032, h: 3024, lens: 'Back Camera', zoom: 1 };
  const d = decode(encode(r))!; expect(d).toMatchObject({ c: 'B-1775', s: 'FL', f: '2', x: '-146.67,-834.59', a: '319.4,-4.1,0.1', g: '20.800123,72.948765,4.7', w: '4032x3024', n: 'ગેટ, પાસે = 2 m' });
  expect(r.time).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/); expect(decode('hello')).toBeNull();
});
