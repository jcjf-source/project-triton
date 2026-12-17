import { describe, expect, it } from 'vitest';
import { ringSag, tunnelGlimpse } from '../src/game/comfort';

/** Largest brightness swings per second, sampled at 60 fps over two minutes. */
function swingsPerSecond(f: (t: number) => number): number {
  let swings = 0, dir = 0, last = f(0);
  for (let i = 1; i <= 60 * 120; i++) {
    const v = f(i / 60);
    const d = Math.sign(v - last);
    // Count reversals of a meaningful change, which is what reads as a flash.
    if (d && d !== dir && Math.abs(v - last) > 1e-4) { swings++; dir = d; }
    last = v;
  }
  return swings / 2 / 120;
}

describe('gate effects are safe to look at', () => {
  it('never flash: slow, smooth changes only', () => {
    for (const f of [(t: number) => ringSag(t, false), tunnelGlimpse]) {
      expect(swingsPerSecond(f)).toBeLessThan(3);
      for (let i = 1; i <= 60 * 60; i++) expect(Math.abs(f(i / 60) - f((i - 1) / 60))).toBeLessThan(0.1);
    }
  });

  it('go still when reduced motion is on', () => {
    for (let t = 0; t < 30; t += 0.1) expect(ringSag(t, true)).toBe(0);
  });
});
