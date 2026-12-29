import * as THREE from 'three';

/** Every texture here is painted in code, so the game ships no third-party art. */
export function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}
function tex(c: HTMLCanvasElement, repeat = true, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Tileable grey noise, mean about 0.5: r = coarse, g = fine. */
export function noiseTexture(): THREE.Texture {
  const S = 256, [c, x] = canvas(S, S), img = x.createImageData(S, S), r = rng(3);
  const octave = (n: number) => {
    const g = Float32Array.from({ length: n * n }, r), s = (t: number) => t * t * (3 - 2 * t);
    return (px: number, py: number) => {
      const fx = (px / S) * n, fy = (py / S) * n, ix = fx | 0, iy = fy | 0, u = s(fx - ix), v = s(fy - iy);
      const at = (a: number, b: number) => g[((b + n) % n) * n + ((a + n) % n)];
      return (at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - v) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * v;
    };
  };
  const o = [8, 16, 32, 64, 128].map(octave);
  for (let y = 0; y < S; y++) for (let i = 0; i < S; i++) {
    const v = o.map(f => f(i, y)), k = (y * S + i) * 4;
    img.data[k] = 255 * (v[0] * .45 + v[1] * .3 + v[2] * .25);
    img.data[k + 1] = 255 * (v[2] * .25 + v[3] * .35 + v[4] * .4);
    img.data[k + 2] = 255 * v[1]; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return tex(c, true, false);
}

/** Cluster of leaves on transparent ground. */
export function leafTexture(): THREE.Texture {
  const S = 256, [c, x] = canvas(S, S), r = rng(11);
  for (let i = 0; i < 190; i++) {
    const a = r() * 7, d = Math.sqrt(r()) * 98, px = S / 2 + Math.cos(a) * d, py = S / 2 + Math.sin(a) * d, l = 15 + r() * 13;
    x.save(); x.translate(px, py); x.rotate(a + (r() - .5) * 1.6);
    const g = 120 + (i / 190) * 95 + r() * 30;
    x.fillStyle = `rgb(${g * .86},${g},${g * .62})`;
    x.beginPath(); x.moveTo(-l, 0); x.quadraticCurveTo(0, -l * .5, l, 0); x.quadraticCurveTo(0, l * .5, -l, 0); x.fill();
    x.strokeStyle = `rgba(60,80,30,.35)`; x.lineWidth = 1; x.beginPath(); x.moveTo(-l, 0); x.lineTo(l, 0); x.stroke();
    x.restore();
  }
  return tex(c, false);
}

export function frondTexture(): THREE.Texture {
  const [c, x] = canvas(256, 64), r = rng(5);
  for (let i = 0; i < 74; i++) {
    const px = 6 + (i / 74) * 244, len = 30 * Math.sin(Math.min(1, (i / 74) * 3 + .25) * Math.PI / 2) * (1 - (i / 74) * .55), g = 130 + r() * 80;
    x.strokeStyle = `rgb(${g * .85},${g},${g * .45})`; x.lineWidth = 3;
    for (const s of [-1, 1]) { x.beginPath(); x.moveTo(px, 32); x.lineTo(px + 12, 32 + s * len); x.stroke(); }
  }
  x.strokeStyle = '#b5a45c'; x.lineWidth = 4; x.beginPath(); x.moveTo(0, 32); x.lineTo(250, 32); x.stroke();
  return tex(c, false);
}

export function grassTexture(): THREE.Texture {
  const [c, x] = canvas(128, 128), r = rng(9);
  for (let i = 0; i < 46; i++) {
    const b = 24 + r() * 80, t = b + (r() - .5) * 70, h = 40 + r() * 84, g = 135 + r() * 100;
    x.fillStyle = `rgb(${g * .88},${g},${g * .5})`;
    x.beginPath(); x.moveTo(b - 3, 128); x.quadraticCurveTo(b, 128 - h * .6, t, 128 - h); x.quadraticCurveTo(b + 4, 128 - h * .5, b + 3, 128); x.fill();
  }
  return tex(c, false);
}

export type RoadKind = 'asphalt' | 'lane' | 'dirt' | 'ballast';
export function roadTexture(kind: RoadKind): THREE.Texture {
  const W = 512, H = 512, [c, x] = canvas(W, H), r = rng(kind.length * 7);
  const base = { asphalt: [100, 98, 96], lane: [150, 142, 130], dirt: [166, 137, 104], ballast: [128, 120, 114] }[kind];
  x.fillStyle = `rgb(${base})`; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(${r() < .5 ? '40,38,36' : '215,200,175'},.07)`; x.beginPath(); x.ellipse(r() * W, r() * H, 20 + r() * 60, 30 + r() * 90, 0, 0, 7); x.fill(); }
  for (let i = 0; i < 42000; i++) {
    const v = (r() - .5) * (kind === 'ballast' ? 110 : 58);
    x.fillStyle = `rgba(${base.map(b => Math.round(b + v))},.75)`; x.fillRect(r() * W, r() * H, 1 + r() * 2.2, 1 + r() * 2.2);
  }
  if (kind === 'asphalt') { x.fillStyle = 'rgba(232,228,214,.8)'; x.fillRect(W / 2 - 5, 40, 10, 190); }
  if (kind === 'dirt') { x.fillStyle = 'rgba(205,178,142,.35)'; x.fillRect(90, 0, 95, H); x.fillRect(325, 0, 95, H); }
  if (kind === 'lane') { x.strokeStyle = 'rgba(70,62,52,.45)'; x.lineWidth = 3; for (const y of [2, 258]) { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); } }   // concrete joints
  if (kind === 'ballast') for (let y = 0; y < 8; y++) { x.fillStyle = '#a9a59b'; x.fillRect(72, y * 64 + 16, 368, 24); }
  if (kind !== 'ballast') {     // ragged transparent edges, so the road melts into the ground
    x.globalCompositeOperation = 'destination-out';
    for (let y = 0; y < H; y += 3) for (const s of [0, 1]) for (const [k, a] of [[0, .9], [14, .4], [26, .25]]) {
      const w = 12 + 16 * Math.abs(Math.sin(y * .0491) + Math.sin(y * .1227)) / 2 + r() * 14 + k;
      x.fillStyle = `rgba(0,0,0,${a})`; x.fillRect(s ? W - w : 0, y, w, 3);
    }
  }
  const t = tex(c); t.anisotropy = 8;
  return t;
}

/** Weathered plaster, near white, tiles every 3.3 m. */
export function plasterTexture(): THREE.Texture {
  const S = 512, [c, x] = canvas(S, S), r = rng(77);
  x.fillStyle = '#f4f3f0'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(${r() < .6 ? '125,125,110' : '255,255,255'},.045)`; x.beginPath(); x.ellipse(r() * S, r() * S, 15 + r() * 55, 20 + r() * 70, 0, 0, 7); x.fill(); }
  for (let i = 0; i < 160; i++) { const y = r() * S, h = 20 + r() * 90; x.fillStyle = `rgba(80,82,72,${r() * .055})`; x.fillRect(r() * S, y, 1 + r() * 3, h); }
  for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${r() < .5 ? '90,90,80' : '255,255,255'},.13)`; x.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2); }
  const t = tex(c); t.anisotropy = 8; return t;
}

/** Four 3 m wall bays side by side: plain, window, door, wide window. Plaster is near white so vertex colour can paint it. */
export function facadeTexture(): THREE.Texture {
  const T = 256, [c, x] = canvas(T * 4, T), r = rng(21);
  x.fillStyle = '#ece9e4'; x.fillRect(0, 0, T * 4, T);
  for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${r() < .5 ? '120,110,95' : '255,255,255'},${r() * .1})`; x.fillRect(r() * T * 4, r() * T, 2 + r() * 22, 1 + r() * 7); }
  const dirt = x.createLinearGradient(0, T * .72, 0, T); dirt.addColorStop(0, 'rgba(120,90,60,0)'); dirt.addColorStop(1, 'rgba(120,90,60,.35)');
  x.fillStyle = dirt; x.fillRect(0, T * .72, T * 4, T * .28);
  const win = (cx: number, w: number, top: number, h: number) => {
    x.fillStyle = '#cfc9bd'; x.fillRect(cx - w / 2 - 14, top - 16, w + 28, 9);                         // chajja
    x.fillStyle = 'rgba(60,50,40,.3)'; x.fillRect(cx - w / 2 - 10, top - 7, w + 20, 6);
    x.fillStyle = '#6d4f35'; x.fillRect(cx - w / 2 - 5, top - 5, w + 10, h + 10);
    x.fillStyle = '#26323a'; x.fillRect(cx - w / 2, top, w, h);
    x.fillStyle = 'rgba(150,180,195,.3)'; x.beginPath(); x.moveTo(cx - w / 2, top + h); x.lineTo(cx - w / 2, top + h * .4); x.lineTo(cx + w * .2, top); x.lineTo(cx + w / 2, top); x.fill();
    x.fillStyle = '#8b6a48'; x.fillRect(cx - 3, top, 6, h);
    x.fillStyle = '#4b4b4b'; for (let k = 1; k < 7; k++) x.fillRect(cx - w / 2, top + (h * k) / 7, w, 2);  // grill
  };
  win(T * 1.5, 92, 74, 100);
  x.fillStyle = '#5c3d26'; x.fillRect(T * 2.5 - 52, 66, 104, 190);
  for (const s of [-46, 3]) { x.fillStyle = '#87592f'; x.fillRect(T * 2.5 + s, 74, 43, 182); x.fillStyle = '#6d4524'; for (const y of [86, 144, 202]) x.fillRect(T * 2.5 + s + 7, y, 29, 46); }
  x.fillStyle = '#d8b24a'; x.fillRect(T * 2.5 - 8, 158, 4, 12); x.fillRect(T * 2.5 + 5, 158, 4, 12);
  x.fillStyle = '#e08a1e'; for (let k = 0; k < 11; k++) { x.beginPath(); x.moveTo(T * 2.5 - 52 + k * 9.6, 62); x.lineTo(T * 2.5 - 47 + k * 9.6, 76); x.lineTo(T * 2.5 - 42 + k * 9.6, 62); x.fill(); } // toran
  win(T * 3.5, 150, 80, 88);
  const t = tex(c, false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Rows of clay roof tiles, 3 m across. */
export function clayTexture(): THREE.Texture {
  const S = 512, [c, x] = canvas(S, S), r = rng(21), w = S / 14, h = S / 10;
  for (let row = 0; row < 10; row++) for (let i = 0; i < 14; i++) {
    const v = 175 + r() * 75, d = r() < .16 ? .62 : 1, g = x.createLinearGradient(i * w, 0, (i + 1) * w, 0);
    g.addColorStop(0, `rgb(${v * .5 * d},${v * .5 * d},${v * .5 * d})`); g.addColorStop(.45, `rgb(${v * d},${v * d},${v * d})`); g.addColorStop(1, `rgb(${v * .62 * d},${v * .62 * d},${v * .62 * d})`);
    x.fillStyle = g; x.fillRect(i * w, row * h, w + 1, h + 1); x.fillStyle = 'rgba(0,0,0,.42)'; x.fillRect(i * w, (row + 1) * h - 6, w + 1, 6);
  }
  return tex(c);
}

/** Brown, cream and tan stone cladding in uneven blocks, 1.6 m across. */
export function claddingTexture(): THREE.Texture {
  const S = 256, [c, x] = canvas(S, S), r = rng(31), pal = ['#e6d3ac', '#c79a63', '#8a5836', '#d9bd8c', '#a9743f', '#efe3c6', '#6f4630'];
  for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) {
    x.fillStyle = pal[Math.floor(r() * pal.length)]; x.fillRect(i * 16, j * 16, 16, 16);
    if (r() < .35) x.fillRect(i * 16, j * 16, 32, 16);
  }
  x.fillStyle = 'rgba(60,40,25,.28)'; for (let i = 0; i < 16; i += 2) { x.fillRect(i * 16, 0, 1.5, S); x.fillRect(0, i * 16, S, 1.5); }
  return tex(c);
}

export function roofTexture(): THREE.Texture {   // left half clay tiles, right half corrugated sheet
  const [c, x] = canvas(256, 128), r = rng(2);
  for (let row = 0; row < 8; row++) for (let i = 0; i < 8; i++) {
    const v = 200 + r() * 55; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i * 16, row * 16, 16, 16);
    x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(i * 16, row * 16 + 13, 16, 3); x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(i * 16, row * 16, 2, 16);
  }
  for (let i = 0; i < 16; i++) { const g = x.createLinearGradient(128 + i * 8, 0, 136 + i * 8, 0); g.addColorStop(0, '#999'); g.addColorStop(.5, '#fff'); g.addColorStop(1, '#999'); x.fillStyle = g; x.fillRect(128 + i * 8, 0, 8, 128); }
  return tex(c);
}
