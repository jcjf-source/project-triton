import { describe, expect, it } from 'vitest';
import { Sound } from '../src/game/audio';
import { engineMix, laneMix } from '../src/game/engine-voice';
import { fieldMix, JUMP_SECONDS } from '../src/game/jump-sound';
import { steelStrike } from '../src/game/sound-samples';
import { HULLS, SHIP_IDS } from '../src/sim/hulls';

describe('gate sound', () => {
  it('keeps a short attack and a much quieter metal tail with no hard cut', () => {
    const hit = steelStrike();
    const rms = (a: Float32Array) => Math.sqrt(a.reduce((sum, v) => sum + v * v, 0) / a.length);
    expect(hit.every(v => Math.abs(v) <= 1)).toBe(true);
    expect(hit[0]).toBe(0);
    expect(Math.abs(hit[hit.length - 1])).toBeLessThan(.0001);
    expect(rms(hit.slice(0, 2000))).toBeGreaterThan(.2);
    expect(rms(hit.slice(-2000))).toBeLessThan(.01);
  });

  it('keeps the gate hum and lets the knocks through in a long transit', () => {
    for (const t of [9, 9.5, 10, 13.2]) {
      const quiet = fieldMix(t, 17, 1);
      expect(quiet.gain).toBe(0);
      expect(quiet.gate).toBeGreaterThan(0);
      expect(quiet.pull).toBe(0);
    }
  });

  it.each([JUMP_SECONDS, 17])('leaves a beat for both strikes on a %s second jump', length => {
    expect(fieldMix(0, length, 0).gain).toBe(0);
    const inside = fieldMix(2, length, 0);
    const exit = fieldMix(length - .35, length, 0);
    expect(inside.gain).toBeGreaterThan(0);
    expect(exit.gain).toBeGreaterThan(inside.gain);
    expect(exit.pulse).toBeGreaterThan(inside.pulse);
    expect(fieldMix(length - .05, length, 0)).toMatchObject({ gate: 0, gain: 0 });
    expect(fieldMix(length + .05, length, 0)).toMatchObject({ gate: 0, gain: 0 });
  });

  it('accepts travel events before the browser has unlocked audio', () => {
    const s = new Sound();
    s.enterLane();
    s.laneFlight(1, 0);
    s.laneRing(1);
    s.leaveLane();
    s.enterGate(0);
    s.transit(1, JUMP_SECONDS, 0, 0);
    s.arriveGate();
    expect(s.muted).toBe(false);
  });
});

describe('trade lane audio', () => {
  it.each(SHIP_IDS)('keeps the %s drive tonal in manual cruise and guided lanes', ship => {
    const voice = HULLS[ship].engine;
    const entry = laneMix(voice, 0);
    const fast = laneMix(voice, 1);
    expect(fast.cruiseFreq).toBeGreaterThan(entry.cruiseFreq);
    expect(fast.cruiseGain).toBeGreaterThan(0);
    const manual = (['charging', 'on'] as const).map(cruise => engineMix(voice, {
      throttle: 1, speed: 4, cruise, charge: .5, boost: true, turn: 1, drift: false, alive: true,
    }));
    for (const mix of [entry, fast, ...manual]) {
      expect(mix).toMatchObject({
        roarGain: 0, crackleGain: 0, rumbleGain: 0, rcsGain: 0, whineGain: 0, shimmerGain: 0, motorGain: 0,
      });
      expect(mix.cruiseGain).toBeGreaterThan(0);
    }
  });
});
