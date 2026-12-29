import { codeOf, fromLatLon, type Building, type World } from '../world/data';

/** Map drawn from the same data as the 3D world, used by the corner map and the full map. */
export class VillageMap {
  private sheet = document.createElement('canvas'); private mini = document.querySelector<HTMLCanvasElement>('#mini')!;
  private full = document.querySelector<HTMLCanvasElement>('#fullmap')!; private dlg = document.querySelector<HTMLDialogElement>('#map')!;
  private go = document.querySelector<HTMLButtonElement>('#go')!; private hint = document.querySelector<HTMLElement>('#maphint')!;
  private target: [number, number] | null = null; private me = { x: 0, z: 0, a: 0 }; private view = { x: 0, z: 0, s: 1 }; private ptr = new Map<number, [number, number]>(); private moved = 0;
  private note = ''; private readonly S = 2048;

  constructor(private world: World, ground: CanvasImageSource, private travel: (x: number, z: number) => void, private pick: (b: Building | null) => void, onOpen: (open: boolean) => void) {
    const { S } = this, g = (this.sheet.width = this.sheet.height = S, this.sheet.getContext('2d')!), H = world.meta.half, k = S / (2 * H), P = (v: number) => (v + H) * k;
    g.drawImage(ground, 0, 0, S, S); g.fillStyle = 'rgba(255,255,240,.12)'; g.fillRect(0, 0, S, S);
    const { n, grid } = world.meta; g.fillStyle = '#4d8fae';
    for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) if (world.level[z * n + x] > world.h[z * n + x]) g.fillRect((x - .5) * grid * k, (z - .5) * grid * k, grid * k + .6, grid * k + .6);
    g.lineJoin = g.lineCap = 'round';
    for (const pass of [0, 1]) for (const w of world.meta.ways) {
      g.beginPath(); for (let i = 0; i < w.p.length; i += 2) g.lineTo(P(w.p[i]), P(w.p[i + 1]));
      const main = w.k === 'primary', wd = w.k === 'rail' ? 2.4 : main ? 6 : 3.4;
      g.strokeStyle = w.k === 'rail' ? '#2b2b33' : pass ? (main ? '#ffd76a' : '#fff') : 'rgba(60,50,40,.7)'; g.lineWidth = pass ? wd : wd + 2; g.stroke();
    }
    g.fillStyle = '#d9643f'; g.strokeStyle = 'rgba(70,20,10,.65)'; g.lineWidth = .7;
    for (const b of world.buildings) { g.beginPath(); for (let i = 0; i < b.pts.length; i += 2) g.lineTo(P(b.pts[i]), P(b.pts[i + 1])); g.closePath(); g.fill(); g.stroke(); }
    g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.9)';
    for (const v of world.meta.villages) if (v.ok) { g.beginPath(); for (let i = 0; i < v.p.length; i += 2) g.lineTo(P(v.p[i]), P(v.p[i + 1])); g.closePath(); g.stroke(); }

    this.mini.addEventListener('click', () => { this.target = null; this.note = ''; this.dlg.showModal(); const { clientWidth: a, clientHeight: b } = this.full; this.view = { x: this.me.x, z: this.me.z, s: Math.min(2.6, Math.max(a, b) / Math.min(a, b)) }; onOpen(true); this.draw(); });
    document.querySelector('#closemap')!.addEventListener('click', () => this.dlg.close()); this.dlg.addEventListener('close', () => onOpen(false));
    this.go.addEventListener('click', () => { if (this.target) this.travel(...this.target); this.dlg.close(); });
    document.querySelector('#locate')!.addEventListener('click', () => this.locate());
    const f = this.full, pos = (e: PointerEvent): [number, number] => { const r = f.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    f.addEventListener('pointerdown', e => { f.setPointerCapture(e.pointerId); this.ptr.set(e.pointerId, pos(e)); if (this.ptr.size === 1) this.moved = 0; });
    f.addEventListener('pointermove', e => {
      const o = this.ptr.get(e.pointerId); if (!o) return; const p = pos(e), other = [...this.ptr].find(([i]) => i !== e.pointerId)?.[1];
      if (other) { this.zoom(Math.hypot(p[0] - other[0], p[1] - other[1]) / Math.max(1, Math.hypot(o[0] - other[0], o[1] - other[1]))); this.moved = 99; }
      else { const m = this.mpp(); this.view.x -= (p[0] - o[0]) * m; this.view.z -= (p[1] - o[1]) * m; this.moved += Math.hypot(p[0] - o[0], p[1] - o[1]); }
      this.ptr.set(e.pointerId, p); this.draw();
    });
    const up = (e: PointerEvent) => { if (this.ptr.delete(e.pointerId) && !this.ptr.size && this.moved < 8 && e.type === 'pointerup') { const p = pos(e), m = this.mpp(); this.target = [this.view.x + (p[0] - f.clientWidth / 2) * m, this.view.z + (p[1] - f.clientHeight / 2) * m]; this.note = ''; const b = this.world.buildingAt(...this.target, 6 * m); this.pick(b); if (b) this.note = `${codeOf(b)} · `; this.draw(); } };
    f.addEventListener('pointerup', up); f.addEventListener('pointercancel', up);
    f.addEventListener('wheel', e => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2); this.draw(); }, { passive: false });
    addEventListener('resize', () => { if (this.dlg.open) this.draw(); });
  }
  /** Marks where the phone really is. The position is never stored or sent anywhere. */
  private locate() {
    const say = (t: string) => { this.hint.textContent = t; };
    if (!navigator.geolocation) return say('This browser cannot share a location');
    say('Finding you…');
    navigator.geolocation.getCurrentPosition(p => {
      if (!this.dlg.open) return;
      const [x, z] = fromLatLon(this.world.meta, p.coords.latitude, p.coords.longitude), H = this.world.meta.half - 15;
      if (Math.abs(x) > H || Math.abs(z) > H) return say(`You are ${(Math.hypot(x, z) / 1000).toFixed(1)} km from Sarikhurad, outside this map`);
      this.target = [x, z]; this.view = { x, z, s: 9 }; this.note = `GPS ±${Math.round(p.coords.accuracy)} m · `; this.draw();
    }, e => say(e.code === 1 ? 'Allow location for this page, then try again' : 'Could not find your location'), { enableHighAccuracy: true, timeout: 15000 });
  }
  private mpp() { return (2 * this.world.meta.half) / (Math.min(this.full.clientWidth, this.full.clientHeight) * this.view.s); }
  private zoom(k: number) { this.view.s = Math.max(1, Math.min(9, this.view.s * k)); }
  toggle() { if (this.dlg.open) this.dlg.close(); else this.mini.click(); }

  private draw() {
    const f = this.full, dpr = Math.min(2, devicePixelRatio), W = f.clientWidth, h = f.clientHeight, H = this.world.meta.half; f.width = W * dpr; f.height = h * dpr;
    const g = f.getContext('2d')!, m = this.mpp(), hx = Math.max(0, H - (W / 2) * m), hz = Math.max(0, H - (h / 2) * m), v = this.view;
    v.x = Math.max(-hx, Math.min(hx, v.x)); v.z = Math.max(-hz, Math.min(hz, v.z));
    const X = (x: number) => (x - v.x) / m + W / 2, Z = (z: number) => (z - v.z) / m + h / 2;
    g.scale(dpr, dpr); g.fillStyle = '#5f6b40'; g.fillRect(0, 0, W, h); g.imageSmoothingQuality = 'high'; g.drawImage(this.sheet, X(-H), Z(-H), (2 * H) / m, (2 * H) / m);
    g.textAlign = 'center'; g.lineJoin = 'round';
    const used: number[][] = [], label = (t: string, x: number, y: number, font: string, col: string) => { g.font = font; const w = g.measureText(t).width / 2 + 4, box = [x - w, y - 18, x + w, y + 4]; if (used.some(u => u[0] < box[2] && u[2] > box[0] && u[1] < box[3] && u[3] > box[1])) return; used.push(box); g.lineWidth = 4; g.strokeStyle = 'rgba(20,25,15,.85)'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); };
    for (const vil of this.world.meta.villages) {
      let x = 0, z = 0, c = 0; for (let i = 0; i < vil.p.length; i += 2) if (Math.abs(vil.p[i]) < H && Math.abs(vil.p[i + 1]) < H) { x += vil.p[i]; z += vil.p[i + 1]; c++; }
      if (vil.at) [x, z, c] = [vil.at[0], vil.at[1], 1];
      if (vil.at || c > 1) label(vil.n, X(x / c), Z(z / c), `700 ${vil.n === 'Sarikhurad' ? 20 : 15}px system-ui`, '#fff');
    }
    for (const p of this.world.meta.places) { g.fillStyle = '#fff'; g.beginPath(); g.arc(X(p.x), Z(p.z), 4, 0, 7); g.fill(); if (v.s > 1.6 || W > 700) label(p.n, X(p.x), Z(p.z) - 9, '600 12px system-ui', '#ffe9a8'); }
    this.arrow(g, X(this.me.x), Z(this.me.z), this.me.a, 11);
    if (this.target) { const [x, z] = [X(this.target[0]), Z(this.target[1])]; g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(x, z, 9, 0, 7); g.stroke(); g.strokeStyle = '#d6336c'; g.lineWidth = 3; g.stroke(); }
    const steps = [500, 200, 100, 50, 20], s = steps.find(q => q / m < W * .35) ?? 20;
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(14, h - 14); g.lineTo(14 + s / m, h - 14); g.stroke(); g.textAlign = 'left'; label(`${s} m`, 14, h - 22, '600 13px system-ui', '#fff');
    this.go.disabled = !this.target; this.hint.textContent = this.target ? `${this.note}${Math.round(Math.hypot(this.target[0] - this.me.x, this.target[1] - this.me.z))} m from you` : 'Tap a house for its code, or any spot to travel there';
  }
  private arrow(g: CanvasRenderingContext2D, x: number, y: number, a: number, r: number) {
    g.save(); g.translate(x, y); g.rotate(Math.PI - a); g.beginPath(); g.moveTo(0, -r); g.lineTo(r * .7, r * .8); g.lineTo(0, r * .4); g.lineTo(-r * .7, r * .8); g.closePath(); g.fillStyle = '#2f7bff'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.stroke(); g.fill(); g.restore();
  }
  update(x: number, z: number, heading: number, yaw: number) {
    this.me = { x, z, a: heading };
    const c = this.mini, S = c.width, g = c.getContext('2d')!, H = this.world.meta.half, k = this.S / (2 * H), z0 = S / 260;   // 260 m across
    g.save(); g.clearRect(0, 0, S, S); g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, 7); g.clip(); g.fillStyle = '#5f6b40'; g.fillRect(0, 0, S, S);
    g.translate(S / 2, S / 2); g.rotate(yaw); g.scale(z0 / k, z0 / k); g.drawImage(this.sheet, -(x + H) * k, -(z + H) * k); g.restore();
    this.arrow(g, S / 2, S / 2, heading - yaw, S * .065);
    const a = yaw - Math.PI / 2, r = S / 2 - S * .08; g.fillStyle = 'rgba(20,20,20,.75)'; g.beginPath(); g.arc(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, S * .07, 0, 7); g.fill();
    g.fillStyle = '#ff8a6b'; g.font = `700 ${S * .1}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r);
  }
}
