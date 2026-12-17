/**
 * Comfort settings read from the player's system. With "reduce motion" on, the gates stop
 * stuttering and the tunnel stops dipping. The horror stays in the colours, sounds and words.
 *
 * Everything that dims or brightens on its own is also kept slow and smooth for everyone, well
 * under three changes a second, so nothing in the gates flashes.
 */
export const reduceFlicker: boolean =
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 0..1, how far the inner ring of a gate has sagged at time `t`. Smooth, peaks every few seconds. */
export function ringSag(t: number, still = reduceFlicker): number {
  return still ? 0 : Math.pow(Math.max(0, Math.sin(t * 0.9) * Math.sin(t * 0.37 + 1)), 3);
}

/** 0..1, a brief look at the shape in the tunnel. Fades in and out over about a second. */
export function tunnelGlimpse(t: number, still = reduceFlicker): number {
  return still ? 0 : Math.pow(Math.max(0, Math.sin(t * 0.9)), 12);
}
