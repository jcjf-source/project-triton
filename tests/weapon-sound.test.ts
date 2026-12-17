import { describe, expect, it } from 'vitest';
import { Sound } from '../src/game/audio';
import { breechSamples, gunSamples, motorSamples, shieldSamples, WEAPON_RATE } from '../src/game/weapon-sound';

const guns = ['tack', 'longnail', 'sawtooth', 'pirate'] as const;

function rms(data: Float32Array, start: number, end: number) {
  const window = data.subarray(start * WEAPON_RATE, end * WEAPON_RATE);
  return Math.sqrt(window.reduce((sum, n) => sum + n * n, 0) / window.length);
}

describe('weapon sounds', () => {
  it.each(guns)('keeps both bass and speaker-range energy after the %s attack', kind => {
    const data = gunSamples(kind);
    const bass = new Float32Array(data.length), middle = new Float32Array(data.length);
    // Separate the fundamental from the harmonics that carry on small speakers.
    const low = 1 - Math.exp(-2 * Math.PI * 200 / WEAPON_RATE);
    const high = 1 - Math.exp(-2 * Math.PI * 1600 / WEAPON_RATE);
    let filtered = 0;
    for (let i = 1; i < data.length; i++) {
      bass[i] = bass[i - 1] + low * (data[i] - bass[i - 1]);
      filtered += high * (data[i] - filtered);
      middle[i] = filtered - bass[i];
    }
    const attack = rms(data, 0, .04), body = rms(data, .06, .15);
    expect(attack).toBeGreaterThan(.35);
    expect(body).toBeGreaterThan(attack * .26);
    expect(rms(bass, .05, .14)).toBeGreaterThan(.09);
    expect(rms(middle, .05, .14)).toBeGreaterThan(.07);
    expect(rms(data, .45, .55)).toBeLessThan(body * .12);
  });

  it('renders bounded, click-free samples and fits the full bank into one MiB', () => {
    const bank = [...guns.map(gunSamples), motorSamples(), shieldSamples(), breechSamples()];
    for (const data of bank) {
      expect(data.every(v => Math.abs(v) <= 1)).toBe(true);
      expect(Math.abs(data[0])).toBe(0);
      expect(Math.abs(data[data.length - 1])).toBeLessThan(.0001);
    }
    expect(bank.reduce((n, b) => n + b.byteLength, 0)).toBeLessThan(1024 ** 2);
  });

  it('tolerates combat before the first interaction unlocks browser audio', () => {
    const s = new Sound();
    for (const kind of guns) s.fire(kind);
    s.dry();
    s.impact(false);
    s.hurt(true);
    s.missileLaunch();
    s.boom();
    expect(s.muted).toBe(false);
  });
});
