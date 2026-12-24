import { describe, expect, it } from 'vitest';
import { guessTier, pickTier, TIERS } from '../src/game/render/quality';

function store(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}

describe('quality tiers', () => {
  it('guesses from the GPU name', () => {
    expect(guessTier('Google SwiftShader')).toBe('low');
    expect(guessTier('llvmpipe (LLVM 15.0.7, 256 bits)')).toBe('low');
    expect(guessTier('Intel(R) Iris(R) Xe Graphics')).toBe('medium');
    expect(guessTier('NVIDIA GeForce RTX 4070')).toBe('high');
    expect(guessTier('NVIDIA GeForce RTX 4070', true)).toBe('low');
    expect(guessTier('Adreno (TM) 642L')).toBe('low');
    expect(guessTier('Apple GPU')).toBe('medium');
  });

  it('prefers the URL, saves it, and honours auto', () => {
    const s = store();
    expect(pickTier('?quality=low', s, () => 'NVIDIA')).toBe('low');
    expect(s.m.get('triton.quality')).toBe('low');
    expect(pickTier('', s, () => 'NVIDIA')).toBe('low');
    expect(pickTier('?quality=auto', s, () => 'NVIDIA')).toBe('high');
    expect(s.m.has('triton.quality')).toBe(false);
    expect(pickTier('?quality=bogus', null, () => 'SwiftShader')).toBe('low');
  });

  it('lower tiers never cost more than higher ones', () => {
    const order = [TIERS.low, TIERS.medium, TIERS.high];
    for (let i = 1; i < order.length; i++) {
      for (const k of ['pixelRatio', 'msaa', 'shadowMap', 'atmoSteps', 'atmoLight', 'planets', 'skySize'] as const) {
        expect(order[i][k]).toBeGreaterThanOrEqual(order[i - 1][k]);
      }
    }
  });
});
