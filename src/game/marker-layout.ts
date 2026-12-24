/** Screen coordinates are in CSS pixels, with the origin at the top left.
 * Each label gets a clear rectangle, even on a high-DPI phone. */
interface Box { x: number; y: number; halfW: number; halfH: number }

/** A tag slot as an absolute corner: bit 0 set = left of the contact, bit 1 set = below it. */
const slotX = (slot: number) => (slot & 1 ? -1 : 1);
const slotY = (slot: number) => (slot & 2 ? 1 : -1);

export class MarkerLayout {
  private boxes: Box[] = [];
  private count = 0;
  /** Last tag corner per marker, so a label doesn't hop when a neighbour moves a pixel. */
  private slots = new Map<string, number>();
  /** Markers drawn last frame and this frame, for hysteresis on hiding. */
  private shownBefore = new Set<string>();
  private shownNow = new Set<string>();
  private tagged = new Set<string>();

  /** Start a frame. Forget tag corners of markers that weren't labelled last frame. */
  reset() {
    this.count = 0;
    for (const key of this.slots.keys()) if (!this.tagged.has(key)) this.slots.delete(key);
    this.tagged.clear();
    [this.shownBefore, this.shownNow] = [this.shownNow, this.shownBefore];
    this.shownNow.clear();
  }

  /** Whether this marker was drawn last frame. */
  wasShown(key: string) { return this.shownBefore.has(key); }

  /** Record that this marker is drawn this frame. */
  shown(key: string) { this.shownNow.add(key); }

  reserve(x: number, y: number, halfW: number, halfH = halfW) {
    const cell = this.boxes[this.count] ??= { x, y, halfW, halfH };
    cell.x = x;
    cell.y = y;
    cell.halfW = halfW;
    cell.halfH = halfH;
    this.count++;
    return cell;
  }

  /** Keep a screen rectangle (left, top, right, bottom) clear of markers and tags. */
  reserveRect(left: number, top: number, right: number, bottom: number) {
    return this.reserve((left + right) / 2, (top + bottom) / 2, (right - left) / 2, (bottom - top) / 2);
  }

  blocked(x: number, y: number, halfW: number, halfH = halfW) {
    for (let i = 0; i < this.count; i++) {
      const m = this.boxes[i];
      if (Math.abs(m.x - x) < m.halfW + halfW && Math.abs(m.y - y) < m.halfH + halfH) return true;
    }
    return false;
  }

  /** Put a tag on the outward side of the contact if possible. Flip sides
   * at the edges. With a key, the corner used last frame is tried first and
   * kept unless it's clearly blocked. Returns null if all four are busy. */
  place(x: number, y: number, radius: number, tagWidth: number, tagHeight: number, width: number, height: number, key?: string) {
    const a = tagWidth / 2, b = tagHeight / 2;
    const sign = x < width / 2 ? -1 : 1;
    const last = key === undefined ? undefined : this.slots.get(key);
    if (key !== undefined) this.tagged.add(key);
    for (let i = -1; i < 4; i++) {
      let slot: number;
      if (i < 0) {
        if (last === undefined) continue;
        slot = last;
      } else {
        slot = ((i % 2 ? -sign : sign) < 0 ? 1 : 0) | (i < 2 ? 0 : 2);
        if (slot === last) continue;
      }
      const tx = x + slotX(slot) * (radius + 15 + a);
      const ty = y + slotY(slot) * (radius + 14 + b);
      if (tx - a < 8 || tx + a > width - 8 || ty - b < 8 || ty + b > height - 8) continue;
      const pad = i < 0 ? 0 : 3;
      if (!this.blocked(tx, ty, a + pad, b + pad)) {
        if (key !== undefined) this.slots.set(key, slot);
        return this.reserve(tx, ty, a, b);
      }
    }
    return null;
  }
}
