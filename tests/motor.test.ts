import { describe, expect, it } from 'vitest';
import { VOICES } from '../src/game/engine-voice';
import { motorSample, MOTOR_RATE } from '../src/game/motor';
import type { EngineVoice } from '../src/sim/hulls';

const voices = Object.keys(VOICES) as EngineVoice[];

describe('engine resonance loops', () => {
  it.each(voices)('%s stays balanced and continuous on a mono speaker', voice => {
    const [left, right] = motorSample(voice);
    expect(left.length).toBeGreaterThan(MOTOR_RATE * 4);
    expect(right.length).toBe(left.length);
    const mono = left.map((v, i) => (v + right[i]) / 2);
    const rms = (a: Float32Array) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
    const level = rms(mono);
    expect(level).toBeGreaterThan(.18);
    expect(level).toBeLessThan(.23);
    expect(Math.abs(mono.reduce((s, v) => s + v) / mono.length)).toBeLessThan(.005);
    const diff = mono.map((v, i) => v - mono.at(i - 1)!);
    expect(rms(diff) / level).toBeLessThan(.12);
    expect(Math.abs(diff[0])).toBeLessThan(5 * rms(diff));
    const width = rms(left.map((v, i) => (v - right[i]) / 2));
    expect(width).toBeGreaterThan(.01);
    expect(width).toBeLessThan(level * .35);
  });

  it('gives each motor its own repeatable rhythm', () => {
    const signature = (v: EngineVoice) => motorSample(v)[0].slice(0, 24).join();
    const first = voices.map(signature);
    expect(new Set(first).size).toBe(voices.length);
    expect(voices.map(signature)).toEqual(first);
  });
});
