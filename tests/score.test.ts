import { describe, expect, it } from 'vitest';
import { Sound } from '../src/game/audio';
import { readOptions } from '../src/game/preferences';
import { feltString, phrase, THEMES } from '../src/game/score';
import { SYSTEMS } from '../src/sim/systems';

describe('system music', () => {
  it('has distinct themes for every destination with finite, audible voicings', () => {
    expect(Object.keys(THEMES).sort()).toEqual(Object.keys(SYSTEMS).sort());
    expect(new Set(Object.values(THEMES).map(t => phrase(t, 0).notes.map(n => n.hz).join())).size).toBe(Object.keys(SYSTEMS).length);
    for (const theme of Object.values(THEMES)) {
      for (let bar = 0; bar < 40; bar++) {
        const p = phrase(theme, bar);
        expect(p.notes.every(n => n.step >= 0 && n.step < 16)).toBe(true);
        expect([p.bass, ...p.chord, ...p.notes.map(n => n.hz)].every(f => f >= 40 && f <= 1000)).toBe(true);
        if (bar % 4 === 3) expect(p.notes).toHaveLength(0);
      }
    }
  });

  it('fades the struck string to zero without clipping or a seam', () => {
    const data = feltString();
    const peak = data.reduce((a, n) => Math.max(a, Math.abs(n)), 0);
    expect(peak).toBeGreaterThan(.4);
    expect(peak).toBeLessThan(1);
    expect(Math.abs(data[0]) + Math.abs(data.at(-1)!)).toBe(0);
  });

  it('preserves old settings, clamps music independently and stays inert before a gesture', () => {
    expect(readOptions('{"volume":0}')).toMatchObject({ music: .45, volume: 0 });
    expect(readOptions('{"music":-1}').music).toBe(0);
    expect(readOptions('{"music":12}').music).toBe(1);
    const sound = new Sound();
    sound.mix(1, false, 0);
    sound.score('halden', 'combat');
    sound.clamp(true);
    sound.scanPulse(2);
    sound.click('reward');
    sound.park(.4);
    expect(sound.muted).toBe(false);
  });
});
