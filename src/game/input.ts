/** Keyboard and cursor state. Keys use physical positions, so WASD works on any layout. */
export class Input {
  /** Cursor, -1..1 from the centre, y up. */
  x = 0;
  y = 0;
  firing = false;
  private held = new Set<string>();
  onKey: (code: string) => void = () => {};

  constructor(surface: HTMLElement) {
    const typing = (e: Event) => e.target instanceof HTMLInputElement;
    addEventListener('keydown', (e) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (['Tab', 'Space', 'F1'].includes(e.code)) e.preventDefault();
      this.held.add(e.code);
      if (!e.repeat) this.onKey(e.code);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.release());
    addEventListener('pointermove', (e) => {
      this.x = (e.clientX / innerWidth) * 2 - 1;
      this.y = 1 - (e.clientY / innerHeight) * 2;
    });
    surface.addEventListener('pointerdown', (e) => {
      if (e.button === 2) this.onKey('MouseRight');
      else this.firing = true;
    });
    addEventListener('pointerup', () => (this.firing = false));
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  down(code: string): boolean {
    return this.held.has(code);
  }

  axis(neg: string, pos: string): number {
    return (this.down(pos) ? 1 : 0) - (this.down(neg) ? 1 : 0);
  }

  release(): void {
    this.held.clear();
    this.firing = false;
  }
}
