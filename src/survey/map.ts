import { codeOf, inPoly, type Building, type World } from '../world/data';

export type State = 'done' | 'some' | '';
/** Survey map: crisp at any zoom, with a pin that can be dragged by its head. */
export class SurveyMap {
  view = { x: 0, z: 0, s: 5 };      // centre in game metres, pixels per metre
  pin = { x: 0, z: 0 }; gps: { x: number; z: number; acc: number } | null = null; heading: number | null = null; selected = ''; state: (code: string) => State = () => '';
  private g: CanvasRenderingContext2D; private ptr = new Map<number, [number, number]>(); private grab: [number, number] | null = null; private moved = 0; private queued = false;

  constructor(private c: HTMLCanvasElement, private world: World, on: { pin: () => void; house: (b: Building) => void }) {
    this.g = c.getContext('2d')!; const at = (e: PointerEvent): [number, number] => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); const p = at(e), q = this.px(this.pin.x, this.pin.z); this.ptr.set(e.pointerId, p); if (this.ptr.size > 1) { this.grab = null; return; } this.moved = 0; this.grab = Math.hypot(p[0] - q[0], p[1] - q[1] + 26) < 34 ? [q[0] - p[0], q[1] - p[1]] : null; });
    c.addEventListener('pointermove', e => {
      const o = this.ptr.get(e.pointerId); if (!o) return; const p = at(e), b = [...this.ptr].find(([i]) => i !== e.pointerId)?.[1]; this.moved += Math.hypot(p[0] - o[0], p[1] - o[1]);
      if (b) { this.view.s = Math.min(40, Math.max(.35, this.view.s * Math.hypot(p[0] - b[0], p[1] - b[1]) / Math.max(1, Math.hypot(o[0] - b[0], o[1] - b[1])))); this.moved = 99; }
      else if (this.grab) { if (this.moved > 4) { [this.pin.x, this.pin.z] = this.world2(p[0] + this.grab[0], p[1] + this.grab[1]); on.pin(); } }
      else { this.view.x -= (p[0] - o[0]) / this.view.s; this.view.z -= (p[1] - o[1]) / this.view.s; }
      this.ptr.set(e.pointerId, p); this.draw();
    });
    const up = (e: PointerEvent) => { if (!this.ptr.delete(e.pointerId) || this.ptr.size) return; if (e.type === 'pointerup' && this.moved < 8 && !this.grab) { const [x, z] = this.world2(...at(e)), b = world.buildings.find(q => inPoly(q.pts, x, z)) ?? world.buildingAt(x, z, 10 / this.view.s); if (b) on.house(b); } this.grab = null; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', e => { e.preventDefault(); this.view.s = Math.min(40, Math.max(.35, this.view.s * (e.deltaY < 0 ? 1.2 : 1 / 1.2))); this.draw(); }, { passive: false });
    new ResizeObserver(() => this.draw()).observe(c);
  }
  private world2(px: number, py: number): [number, number] { return [this.view.x + (px - this.c.clientWidth / 2) / this.view.s, this.view.z + (py - this.c.clientHeight / 2) / this.view.s]; }
  px(x: number, z: number): [number, number] { return [(x - this.view.x) * this.view.s + this.c.clientWidth / 2, (z - this.view.z) * this.view.s + this.c.clientHeight / 2]; }
  draw() { if (!this.queued) { this.queued = true; requestAnimationFrame(() => { this.queued = false; this.paint(); }); } }
  private paint() {
    const { c, g, view: { s } } = this, W = c.clientWidth, H = c.clientHeight, d = Math.min(3, devicePixelRatio || 1); if (!W || !H) return;
    if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#dfe6cf'; g.fillRect(0, 0, W, H); g.lineJoin = g.lineCap = 'round';
    const [x0, z0] = this.world2(-20, -20), [x1, z1] = this.world2(W + 20, H + 20), path = (p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(...this.px(p[i], p[i + 1])); };
    for (const pass of [0, 1]) for (const w of this.world.meta.ways) { path(w.p); g.strokeStyle = w.k === 'rail' ? '#44444c' : pass ? '#fff' : '#a7a08e'; g.lineWidth = (w.k === 'rail' ? 1.5 : Math.max(2, w.w * s)) + (pass ? 0 : 2); g.stroke(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 12px -apple-system, sans-serif';
    for (const b of this.world.buildings) {
      if (b.pts[0] < x0 - 30 || b.pts[0] > x1 + 30 || b.pts[1] < z0 - 30 || b.pts[1] > z1 + 30) continue;
      const code = codeOf(b), st = this.state(code), me = code === this.selected; path(b.pts); g.closePath(); g.fillStyle = me ? '#ffd21f' : st === 'done' ? '#2e9d57' : st === 'some' ? '#ef9a34' : '#c9a98f'; g.fill(); g.strokeStyle = me ? '#6b4d00' : '#7d5f4a'; g.lineWidth = me ? 2.5 : 1; g.stroke();
      if (s > 3.2 || me) { let x = 0, z = 0; const n = b.pts.length / 2; for (let i = 0; i < n; i++) { x += b.pts[i * 2] / n; z += b.pts[i * 2 + 1] / n; } const [a, q] = this.px(x, z), t = st === 'done' ? `✓ ${code}` : code; g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.85)'; g.strokeText(t, a, q); g.fillStyle = '#2a1c12'; g.fillText(t, a, q); }
    }
    if (this.gps) { const [a, q] = this.px(this.gps.x, this.gps.z); g.beginPath(); g.arc(a, q, Math.max(6, this.gps.acc * s), 0, 7); g.fillStyle = 'rgba(30,110,240,.14)'; g.fill(); g.strokeStyle = 'rgba(30,110,240,.6)'; g.lineWidth = 1.5; g.stroke(); g.beginPath(); g.arc(a, q, 5, 0, 7); g.fillStyle = '#1e6ef0'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
    const [a, q] = this.px(this.pin.x, this.pin.z);
    if (this.heading !== null) { const h = (this.heading - 90) * Math.PI / 180; g.beginPath(); g.moveTo(a, q); g.arc(a, q, 78, h - .46, h + .46); g.closePath(); g.fillStyle = 'rgba(210,40,40,.22)'; g.fill(); }
    g.beginPath(); g.moveTo(a, q); g.bezierCurveTo(a - 5, q - 12, a - 13, q - 18, a - 13, q - 28); g.arc(a, q - 28, 13, Math.PI, 0); g.bezierCurveTo(a + 13, q - 18, a + 5, q - 12, a, q); g.fillStyle = '#d22828'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.beginPath(); g.arc(a, q - 28, 4.5, 0, 7); g.fillStyle = '#fff'; g.fill();
  }
}
