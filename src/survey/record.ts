import qrcode from 'qrcode-generator';
import type { Aim, Fix, Raw } from './sensors';

export const FLOORS = { G: 'Ground', '1': 'First floor', '2': 'Second floor', T: 'Terrace' } as const;
export type Floor = `${keyof typeof FLOORS}`;
/** The eight pictures of a house. Left and right are as seen when facing the front. */
export const SHOTS: Record<string, [name: string, help: string]> = {
  F: ['Front', 'Face the front door side. Fit the whole house, with ground and roof.'],
  FL: ['Front-left corner', 'Stand off the left corner so the front and the left side both show.'],
  L: ['Left side', 'The side on your left when you face the front.'],
  BL: ['Back-left corner', 'Show the left side and the back together.'],
  B: ['Back', 'Whole back wall, with ground and roof.'],
  BR: ['Back-right corner', 'Show the back and the right side together.'],
  R: ['Right side', 'The side on your right when you face the front.'],
  FR: ['Front-right corner', 'Show the right side and the front together.'],
  X: ['Extra', 'Anything else: a view from a floor, a gate, a tree, a detail.'],
};
export const NEEDED = Object.keys(SHOTS).filter(s => s !== 'X');

export interface Rec {
  id: string; time: string; mode: 'browser' | 'iphone' | 'card'; code: string; shot: string; floor: Floor; note: string;
  gps: Fix | null; pin: { lat: number; lon: number; x: number; z: number; moved: boolean }; aim: Aim | null; raw: Raw | null; northAge: number | null;
  w: number; h: number; lens: string; zoom: number | null;
}

/** 2026-12-29T10:30:05+05:30, in the phone's own time zone. */
export function stamp(d = new Date()): string {
  const p = (n: number, l = 2) => String(Math.abs(Math.trunc(n))).padStart(l, '0'), o = -d.getTimezoneOffset();
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${o < 0 ? '-' : '+'}${p(o / 60)}:${p(o % 60)}`;
}
const cutBytes = (s: string, max: number) => { const e = new TextEncoder(); if (e.encode(s).length <= max) return s; let o = ''; for (const c of s) { if (e.encode(o + c).length > max - 3) break; o += c; } return `${o}…`; };
const num = (v: number | null | undefined, d: number) => v === null || v === undefined || !Number.isFinite(v) ? '' : String(+v.toFixed(d));

/** Short text inside the QR code. Read back by tools/read_survey.py. */
export function encode(r: Rec): string {
  const clean = (s: string) => s.replace(/[;\n\r]/g, ','), f: [string, string][] = [
    ['id', r.id], ['t', r.time], ['m', r.mode], ['c', r.code], ['s', r.shot], ['f', r.floor],
    ['g', r.gps ? [num(r.gps.lat, 6), num(r.gps.lon, 6), num(r.gps.acc, 1)].join() : ''], ['p', [num(r.pin.lat, 6), num(r.pin.lon, 6), r.pin.moved ? '1' : '0'].join()], ['x', [num(r.pin.x, 2), num(r.pin.z, 2)].join()],
    ['a', r.aim ? [num(r.aim.heading, 1), num(r.aim.pitch, 1), num(r.aim.roll, 1)].join() : ''],
    ['r', r.raw ? [num(r.raw.alpha, 1), num(r.raw.beta, 1), num(r.raw.gamma, 1), num(r.raw.compass, 1), num(r.raw.compassAcc, 0), String(r.raw.screen), num(r.northAge, 0)].join() : ''],
    ['w', r.w ? `${r.w}x${r.h}` : ''], ['z', num(r.zoom, 2)], ['l', cutBytes(clean(r.lens), 40)], ['n', cutBytes(clean(r.note), 80)]];
  return `SKR1;${f.filter(q => q[1]).map(q => q.join('=')).join(';')}`;
}
export function decode(s: string): Record<string, string> | null {
  const [head, ...f] = s.split(';'); return head === 'SKR1' ? Object.fromEntries(f.map(q => [q.slice(0, q.indexOf('=')), q.slice(q.indexOf('=') + 1)])) : null;
}

export function lines(r: Rec): string[] {
  const a = r.aim, sg = (v: number, up: string, dn: string) => `${Math.abs(v).toFixed(1)}° ${v >= 0 ? up : dn}`;
  return [
    `${r.code || 'No house code'}  ·  ${SHOTS[r.shot]?.[0] ?? r.shot}  ·  ${FLOORS[r.floor]}`,
    `Heading ${a?.heading != null ? `${a.heading.toFixed(1)}°${r.raw?.compassAcc != null && r.raw.compassAcc >= 0 ? ` (±${r.raw.compassAcc.toFixed(0)}°)` : ''}` : 'missing'}   ${a ? `Pitch ${sg(a.pitch, 'up', 'down')}   Roll ${sg(a.roll, 'right low', 'left low')}` : 'Pitch and roll missing'}`,
    `Game x ${r.pin.x.toFixed(2)}   z ${r.pin.z.toFixed(2)}   (${r.pin.moved ? 'pin placed by hand' : 'pin at GPS'})`,
    `Pin ${r.pin.lat.toFixed(6)}, ${r.pin.lon.toFixed(6)}`,
    r.gps ? `GPS ${r.gps.lat.toFixed(6)}, ${r.gps.lon.toFixed(6)}  ±${r.gps.acc.toFixed(1)} m` : 'GPS missing',
    `${r.w ? `Picture ${r.w} × ${r.h}` : 'Details card, photo taken separately'}${r.zoom != null ? `   Zoom ${+r.zoom.toFixed(2)}x` : ''}${r.lens ? `   ${r.lens}` : ''}`,
    `${r.time.replace('T', '  ')}   ${r.id}`, ...(r.note ? [`Note: ${r.note}`] : []),
  ];
}

/** Draws the picture with the details strip under it; without a picture it makes a card. Shrinks only if the phone cannot make one that big. */
export async function compose(src: CanvasImageSource | null, w: number, h: number, rec: Rec): Promise<{ blob: Blob; w: number; h: number }> {
  for (const s of [1, Math.min(1, Math.sqrt(16e6 / Math.max(1, w * h * 1.25))), .5, .35]) {
    const W = src ? Math.round(w * s) : 1600, H = src ? Math.round(h * s) : 0, c = document.createElement('canvas');
    if (src) { rec.w = W; rec.h = H; }
    const qr = qrcode(0, 'M'); (qrcode as unknown as { stringToBytes: (s: string) => number[] }).stringToBytes = t => [...new TextEncoder().encode(t)];
    qr.addData(encode(rec), 'Byte'); qr.make();
    const n = qr.getModuleCount(), long = !src || W > H, pad = Math.round(W * .012), m = Math.max(2, Math.round(W * (long ? .235 : .33) / (n + 8))), side = m * (n + 8), tx = side + pad, room = W - tx - pad;
    const g0 = c.getContext('2d')!, font = (px: number, b = false) => `${b ? '700' : '500'} ${px}px -apple-system, Helvetica, Arial, sans-serif`, all = lines(rec);
    let fs = Math.round(W * (long ? .0195 : .0262)), rows: string[] = [];
    for (; fs > 6; fs--) {      // wrap to the width, then make it fit the height of the QR code
      rows = []; g0.font = font(fs, true);
      for (const l of all) { let row = ''; for (const word of l.split(' ')) { const t = row ? `${row} ${word}` : word; if (row && g0.measureText(t).width > room) { rows.push(row); row = word; } else row = t; } rows.push(row); }
      if (rows.length * fs * 1.32 <= side - pad && rows.every(q => g0.measureText(q).width <= room)) break;
    }
    c.width = W; c.height = H + side; const g = c.getContext('2d'); if (!g) continue;
    try {
      if (src) g.drawImage(src, 0, 0, W, H);
      g.fillStyle = '#fff'; g.fillRect(0, H, W, side); g.fillStyle = '#000';
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + 4) * m, H + (y + 4) * m, m, m);
      g.textBaseline = 'top'; rows.forEach((l, i) => { g.font = font(fs, !i); g.fillText(l, tx, H + pad + i * fs * 1.32); });
      const p = g.getImageData(W - 2, H + side - 2, 1, 1).data; if (p[0] !== 255 || p[3] !== 255) continue;      // the phone silently refused this size
      const blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', 1)); if (blob && blob.size > 5000) return { blob, w: W, h: H + side };
    } catch { /* try smaller */ } finally { c.width = c.height = 0; }
  }
  throw new Error('This phone could not make the picture.');
}

/** Lens and time that the iPhone wrote into a JPEG, if they are still there. */
export function exif(buf: ArrayBuffer): { focal35?: number; time?: string } {
  const v = new DataView(buf), out: { focal35?: number; time?: string } = {};
  try {
    if (v.getUint16(0) !== 0xffd8) return out;
    for (let p = 2; p + 4 < v.byteLength && v.getUint8(p) === 0xff; p += 2 + v.getUint16(p + 2)) {
      if (v.getUint16(p) === 0xffda) break; if (v.getUint16(p) !== 0xffe1 || v.getUint32(p + 4) !== 0x45786966) continue;
      const t = p + 10, le = v.getUint16(t) === 0x4949, u16 = (o: number) => v.getUint16(t + o, le), u32 = (o: number) => v.getUint32(t + o, le);
      const dir = (o: number, f: (tag: number, e: number) => void) => { for (let i = 0; i < u16(o); i++) f(u16(o + 2 + i * 12), o + 2 + i * 12); };
      dir(u32(4), (tag, e) => { if (tag === 0x8769) dir(u32(e + 8), (k, q) => { if (k === 0xa405) out.focal35 = u16(q + 8); if (k === 0x9003) out.time = Array.from({ length: 19 }, (_, i) => String.fromCharCode(v.getUint8(t + u32(q + 8) + i))).join(''); }); });
    }
  } catch { /* damaged header: no lens information */ }
  return out;
}
