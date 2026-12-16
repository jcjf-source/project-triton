import { describe, expect, it } from 'vitest';
import { LOOKS, resolveLook } from '../src/sim/look';
import { PLANET_STYLES } from '../src/sim/planets';
import { SYSTEMS } from '../src/sim/systems';

const hex = /^#[0-9a-f]{6}$/i;

describe('system looks', () => {
  it('fills every field from the old colours when a system sets no look', () => {
    const look = resolveLook({ nebula: ['#123a52', '#7a3f1d'], sun: { color: '#ffd9a0' } });
    expect(look.nebula.colors).toEqual(['#123a52', '#7a3f1d', '#ffd9a0']);
    expect(look.exposure).toBe(1);
    expect(look.grade.saturation).toBe(1);
  });

  it('lets a preset override only what it names', () => {
    const look = resolveLook({ nebula: ['#000000', '#000000'], sun: { color: '#ffffff' }, look: { ...LOOKS.ember, grade: { contrast: 2 } } });
    expect(look.grade.contrast).toBe(2);
    expect(look.grade.saturation).toBe(1);
    expect(look.nebula.style).toBe('clouds');
  });

  it('resolves for every system with valid colours', () => {
    for (const sys of Object.values(SYSTEMS)) {
      const look = resolveLook(sys);
      for (const c of [...look.nebula.colors, look.haze.color, look.grade.tint, look.grade.shadows, look.dust]) expect(c).toMatch(hex);
    }
  });
});

describe('planet styles', () => {
  it('use valid colours and sensible rings', () => {
    for (const s of Object.values(PLANET_STYLES)) {
      expect(s.low).toMatch(hex);
      expect(s.high).toMatch(hex);
      if (s.air) expect(s.air).toMatch(hex);
      const r = (s as { rings?: { inner: number; outer: number } }).rings;
      if (r) expect(r.outer).toBeGreaterThan(r.inner);
    }
  });
});
