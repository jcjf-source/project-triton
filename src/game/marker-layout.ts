/** Screen coordinates are in CSS pixels, with the origin at the top left.
 * Each label gets a clear rectangle, even on a high-DPI phone. */
interface Box { x: number; y: number; halfW: number; halfH: number }

export class MarkerLayout {
  private boxes: Box[] = [];
  private count = 0;

  reset() { this.count = 0; }

  reserve(x: number, y: number, halfW: number, halfH = halfW) {
    const cell = this.boxes[this.count] ??= { x, y, halfW, halfH };
    cell.x = x;
    cell.y = y;
    cell.halfW = halfW;
    cell.halfH = halfH;
    this.count++;
    return cell;
  }

  blocked(x: number, y: number, halfW: number, halfH = halfW) {
    for (let i = 0; i < this.count; i++) {
      const m = this.boxes[i];
      if (Math.abs(m.x - x) < m.halfW + halfW && Math.abs(m.y - y) < m.halfH + halfH) return true;
    }
    return false;
  }

  /** Put a tag on the outward side of the contact if possible. Flip sides
   * at the edges. If all four positions are busy the marker still survives. */
  place(x: number, y: number, radius: number, tagWidth: number, tagHeight: number, width: number, height: number) {
    const a = tagWidth / 2, b = tagHeight / 2;
    const sign = x < width / 2 ? -1 : 1;
    for (let i = 0; i < 4; i++) {
      const tx = x + (i % 2 ? -sign : sign) * (radius + 15 + a);
      const ty = y + (i < 2 ? -1 : 1) * (radius + 14 + b);
      if (tx - a < 8 || tx + a > width - 8 || ty - b < 8 || ty + b > height - 8) continue;
      if (!this.blocked(tx, ty, a + 3, b + 3)) return this.reserve(tx, ty, a, b);
    }
    return null;
  }
}
