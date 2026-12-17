/** Pointer deflection relative to the stick centre, clamped to its circular travel. */
export function stickVector(dx: number, dy: number, radius: number) {
  const r = Math.max(1, radius, Math.hypot(dx, dy));
  return { x: dx / r, y: -dy / r };
}

export function steeringCurve(axis: number, sensitivity: number) {
  const a = Math.max(0, Math.abs(axis) - .05) / .75;
  return Math.sign(axis) * Math.min(1, Math.pow(a, 1.25) * sensitivity);
}

/** Keys use physical positions. Pointer holds are independent of keyboard holds
 * and of one another, so lifting a thumb never releases someone else's input. */
export class Input {
  x = 0;
  y = 0;
  stickX = 0;
  stickY = 0;
  throttle: number | null = null;
  touch = false;
  active = false;
  private held = new Set<string>();
  private pointers = new Map<number, string>();
  onKey: (code: string) => void = () => {};
  onClear = () => {};

  constructor(surface: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLSelectElement || document.querySelector('dialog[open]')) return;
      if (this.active && ['Tab', 'Space', 'F1'].includes(e.code)) e.preventDefault();
      if (this.active && e.code.startsWith('Arrow')) {
        e.preventDefault();
        this.x = this.y = 0;
      }
      if (this.active) this.held.add(e.code);
      if (!e.repeat) this.onKey(e.code);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.release());
    const cursor = (e: PointerEvent) => {
      if (!this.active || this.touch || e.pointerType === 'touch') return;
      this.x = e.clientX / innerWidth * 2 - 1;
      this.y = 1 - e.clientY / innerHeight * 2;
    };
    surface.addEventListener('pointermove', cursor);
    surface.addEventListener('pointerdown', (e) => {
      if (!this.active || this.touch || e.pointerType === 'touch') return;
      cursor(e);
      if (e.button === 2) this.onKey('MouseRight');
      else if (e.button === 0) this.hold(e.pointerId, 'Fire');
    });
    const up = (e: PointerEvent) => {
      if (e.type === 'pointerup' && (e.buttons & 1)) return;
      this.pointers.delete(e.pointerId);
    };
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  hold(id: number, code: string): void {
    if (this.active) this.pointers.set(id, code);
  }

  lift(id: number): void {
    this.pointers.delete(id);
  }

  down(code: string): boolean {
    if (this.held.has(code)) return true;
    for (const value of this.pointers.values()) if (value === code) return true;
    return false;
  }

  get firing(): boolean {
    return this.down('Fire');
  }

  axis(neg: string, pos: string): number {
    return Number(this.down(pos)) - Number(this.down(neg));
  }

  release(): void {
    this.held.clear();
    this.pointers.clear();
    this.throttle = null;
    this.x = this.y = this.stickX = this.stickY = 0;
    this.onClear();
  }
}
