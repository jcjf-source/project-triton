import { describe, expect, it } from 'vitest';
import { MarkerLayout } from '../src/game/marker-layout';

const W = 800, H = 600;

describe('marker layout', () => {
  it('keeps a tag in the corner it used last frame', () => {
    const layout = new MarkerLayout();
    layout.reset();
    const first = layout.place(300, 300, 10, 60, 30, W, H, 'a')!;
    const firstX = first.x, firstY = first.y;
    // Next frame a neighbour sits where the default first corner would be, and leaves again.
    layout.reset();
    layout.reserve(firstX, firstY, 30, 15);
    const moved = layout.place(300, 300, 10, 60, 30, W, H, 'a')!;
    expect(moved.x !== firstX || moved.y !== firstY).toBe(true);
    const movedX = moved.x, movedY = moved.y;
    layout.reset();
    const again = layout.place(300, 300, 10, 60, 30, W, H, 'a')!;
    expect([again.x, again.y]).toEqual([movedX, movedY]);
  });

  it('keeps the remembered corner when it is only grazed', () => {
    const layout = new MarkerLayout();
    layout.reset();
    const t = layout.place(300, 300, 10, 60, 30, W, H, 'a')!;
    const tx = t.x, ty = t.y;
    layout.reset();
    layout.reserve(300, 300, 10);
    layout.place(300, 300, 10, 60, 30, W, H, 'a');
    // A box 2px clear of the tag would block a fresh placement (3px padding) but not a sticky one.
    layout.reset();
    layout.reserve(tx + 30 + 2 + 5, ty, 5);
    const sticky = layout.place(300, 300, 10, 60, 30, W, H, 'a')!;
    expect([sticky.x, sticky.y]).toEqual([tx, ty]);
  });

  it('forgets markers that disappear and remembers which were shown', () => {
    const layout = new MarkerLayout();
    layout.reset();
    layout.shown('a');
    layout.place(300, 300, 10, 60, 30, W, H, 'a');
    layout.reset();
    expect(layout.wasShown('a')).toBe(true);
    expect((layout as unknown as { slots: Map<string, number> }).slots.has('a')).toBe(true);
    layout.reset();
    expect(layout.wasShown('a')).toBe(false);
    layout.reset();
    expect((layout as unknown as { slots: Map<string, number> }).slots.has('a')).toBe(false);
  });
});
