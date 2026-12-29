/** Thumbstick on the left half of the screen, look on the right, plus keyboard, mouse and gamepad. */
export class Input {
  yaw = 0; pitch = .16; zoom = 4.4; lastLook = -99; enabled = true; runToggle = false;
  /** A quick touch or click that was not a drag. */
  onTap: (x: number, y: number) => void = () => {};
  private downs = new Map<number, [number, number, number]>();
  private keys = new Set<string>(); private stick: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  private look: { id: number; x: number; y: number } | null = null; private jumpQ = false; private padRun = false;
  private base = document.querySelector<HTMLElement>('#stick')!; private knob = document.querySelector<HTMLElement>('#knob')!;
  private runBtn = document.querySelector<HTMLElement>('#run')!;

  constructor(surface: HTMLElement) {
    const R = () => this.base.offsetWidth / 2;
    surface.addEventListener('pointerdown', e => {
      if (!this.enabled) return;
      surface.setPointerCapture(e.pointerId); this.downs.set(e.pointerId, [e.clientX, e.clientY, e.timeStamp]);
      if (e.pointerType !== 'mouse' && e.clientX < innerWidth * .5 && !this.stick) {
        const r = R(), x = Math.max(r + 8, e.clientX), y = Math.min(innerHeight - r - 8, Math.max(r + 8, e.clientY));
        this.stick = { id: e.pointerId, x, y, dx: 0, dy: 0 };
        this.base.style.left = `${x - r}px`; this.base.style.top = `${y - r}px`; this.base.style.bottom = 'auto'; this.base.classList.add('on');
        this.drag(e.clientX, e.clientY);
      } else if (!this.look) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    surface.addEventListener('pointermove', e => {
      if (this.stick?.id === e.pointerId) this.drag(e.clientX, e.clientY);
      else if (this.look?.id === e.pointerId) { this.turn((e.clientX - this.look.x) * .0052, (e.clientY - this.look.y) * .0042); this.look.x = e.clientX; this.look.y = e.clientY; }
    });
    const up = (e: PointerEvent) => {
      const d = this.downs.get(e.pointerId); this.downs.delete(e.pointerId);
      if (d && e.type === 'pointerup' && e.timeStamp - d[2] < 350 && Math.hypot(e.clientX - d[0], e.clientY - d[1]) < 9) this.onTap(e.clientX, e.clientY);
      if (this.stick?.id === e.pointerId) this.release(); if (this.look?.id === e.pointerId) this.look = null; };
    surface.addEventListener('pointerup', up); surface.addEventListener('pointercancel', up);
    surface.addEventListener('wheel', e => { e.preventDefault(); this.zoom = Math.max(2.2, Math.min(14, this.zoom * (1 + Math.sign(e.deltaY) * .1))); }, { passive: false });
    surface.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('keydown', e => { if (!this.enabled) return; if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) this.jumpQ = true; } this.keys.add(e.code); });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.reset());
    this.runBtn.addEventListener('pointerdown', e => { e.preventDefault(); this.setRun(!this.runToggle); });
    document.querySelector('#jump')!.addEventListener('pointerdown', e => { e.preventDefault(); this.jumpQ = true; });
  }
  setRun(on: boolean) { this.runToggle = on; this.runBtn.classList.toggle('on', on); this.runBtn.setAttribute('aria-pressed', String(on)); }
  reset() { this.keys.clear(); this.look = null; this.release(); }
  private release() { this.stick = null; this.base.removeAttribute('style'); this.base.classList.remove('on'); this.knob.style.transform = ''; }
  private turn(dx: number, dy: number) { this.yaw -= dx; this.pitch = Math.max(-.5, Math.min(1.25, this.pitch + dy)); this.lastLook = performance.now() / 1000; }
  private drag(x: number, y: number) {
    const s = this.stick!, r = this.base.offsetWidth / 2 - 6; let dx = (x - s.x) / r, dy = (y - s.y) / r; const l = Math.hypot(dx, dy);
    if (l > 1) { dx /= l; dy /= l; }
    s.dx = dx; s.dy = dy; this.knob.style.transform = `translate(${dx * r * .62}px, ${dy * r * .62}px)`;
  }

  /** Movement relative to the camera, x = right, y = forward. */
  read(dt: number): { x: number; y: number; run: boolean; jump: boolean } {
    let x = 0, y = 0, run = this.runToggle; const k = (...c: string[]) => c.some(q => this.keys.has(q));
    if (this.stick) { const l = Math.hypot(this.stick.dx, this.stick.dy); if (l > .12) { x = this.stick.dx; y = -this.stick.dy; } }
    const kx = +k('KeyD', 'ArrowRight') - +k('KeyA', 'ArrowLeft'), ky = +k('KeyW', 'ArrowUp') - +k('KeyS', 'ArrowDown');
    if (kx || ky) { const l = Math.hypot(kx, ky); x = kx / l; y = ky / l; if (k('AltLeft', 'KeyC')) { x *= .55; y *= .55; } }
    if (k('ShiftLeft', 'ShiftRight')) run = true;
    if (k('KeyQ')) this.turn(-dt * 1.8, 0);
    if (k('KeyE')) this.turn(dt * 1.8, 0);
    const pad = navigator.getGamepads?.().find(p => p);
    if (pad && this.enabled) {
      const d = (v: number) => Math.abs(v) < .14 ? 0 : v, [a, b, c, e] = pad.axes.map(d);
      if (a || b) { x = a; y = -b; }
      if (c || e) this.turn(c * dt * 2.6, e * dt * 1.8);
      if (pad.buttons[10]?.pressed || pad.buttons[7]?.pressed) run = true;
      if (pad.buttons[0]?.pressed && !this.padRun) this.jumpQ = true;
      this.padRun = !!pad.buttons[0]?.pressed;
    }
    const jump = this.jumpQ; this.jumpQ = false;
    return this.enabled ? { x, y, run, jump } : { x: 0, y: 0, run: false, jump: false };
  }
}
