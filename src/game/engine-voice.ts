import type { EngineVoice } from '../sim/hulls';

/**
 * How each engine sounds, and how flight state turns into synth settings.
 * Pure numbers, no Web Audio, so it can be tested and tuned without a browser.
 */
export interface VoiceProfile {
  /** Fundamental at idle, in Hz, and how far it climbs at full revs (multiplier). */
  base: number;
  rise: number;
  hum: number;
  humType: OscillatorType;
  /** Turbine whine as a multiple of the fundamental. */
  whine: number;
  whineAmt: number;
  whineType: OscillatorType;
  /** Waveshaper drive on the hum, 0 = clean. */
  grit: number;
  /** Combustion-style amplitude pulsing: depth and rate range in Hz. */
  chug: number;
  chugRate: [number, number];
  /** Exhaust rumble and afterburner roar. */
  noise: number;
  roar: number;
  roarColor: number;
  crackle: number;
  /** Cruise drive: a tuned chord that rises as it charges. */
  cruiseNote: number;
  /** High, glassy partials, mostly for the ion drive. */
  shimmer: number;
}

export const VOICES: Record<EngineVoice, VoiceProfile> = {
  // Wren: a smooth, mid-range turbine. The reference everything else is measured against.
  turbine: {
    base: 52, rise: 1.9, hum: 0.16, humType: 'sawtooth', whine: 15, whineAmt: 0.05, whineType: 'triangle',
    grit: 0.15, chug: 0, chugRate: [0, 0], noise: 0.22, roar: 0.32, roarColor: 900, crackle: 0.08, cruiseNote: 196, shimmer: 0,
  },
  // Kestrel: high, angry and raspy, with a lot of whine and a crackling burner.
  howler: {
    base: 74, rise: 2.4, hum: 0.13, humType: 'sawtooth', whine: 19, whineAmt: 0.075, whineType: 'sawtooth',
    grit: 0.55, chug: 0.08, chugRate: [18, 42], noise: 0.18, roar: 0.42, roarColor: 1500, crackle: 0.22, cruiseNote: 247, shimmer: 0.01,
  },
  // Drayhorse: a deep, chugging bulk drive you feel more than hear.
  diesel: {
    base: 31, rise: 1.6, hum: 0.15, humType: 'square', whine: 9, whineAmt: 0.025, whineType: 'triangle',
    grit: 0.35, chug: 0.45, chugRate: [5, 13], noise: 0.2, roar: 0.36, roarColor: 420, crackle: 0.05, cruiseNote: 131, shimmer: 0,
  },
  // Bastion: a throbbing reactor drive, deep and slow-pulsing, with a heavy burner.
  reactor: {
    base: 38, rise: 1.8, hum: 0.14, humType: 'square', whine: 16, whineAmt: 0.045, whineType: 'triangle',
    grit: 0.45, chug: 0.2, chugRate: [3, 7], noise: 0.2, roar: 0.38, roarColor: 600, crackle: 0.12, cruiseNote: 147, shimmer: 0.02,
  },
  // Pirate raiders: a rough, misfiring drive held together with tape. You hear them before you see them.
  snarl: {
    base: 44, rise: 2.1, hum: 0.15, humType: 'sawtooth', whine: 12, whineAmt: 0.045, whineType: 'square',
    grit: 0.85, chug: 0.3, chugRate: [9, 21], noise: 0.26, roar: 0.4, roarColor: 700, crackle: 0.3, cruiseNote: 175, shimmer: 0,
  },
  // Lantern: an electric hum with a glassy halo. Almost no combustion noise.
  ion: {
    base: 61, rise: 1.7, hum: 0.17, humType: 'triangle', whine: 24, whineAmt: 0.06, whineType: 'sine',
    grit: 0, chug: 0.12, chugRate: [2.2, 6], noise: 0.12, roar: 0.22, roarColor: 2600, crackle: 0, cruiseNote: 220, shimmer: 0.012,
  },
};

export interface EngineState {
  /** 0..1 */
  throttle: number;
  /** Current speed over the hull's normal top speed. Boost and cruise go past 1. */
  speed: number;
  boost: boolean;
  cruise: 'off' | 'charging' | 'on';
  /** 0..1 while charging. */
  charge: number;
  /** 0..1, how hard the ship is turning or strafing. Drives the thruster hiss. */
  turn: number;
  drift: boolean;
  /** False when the ship is gone. Silences everything. */
  alive: boolean;
}

export interface EngineMix {
  motorRate: number;
  motorGain: number;
  humFreq: number;
  humGain: number;
  humCutoff: number;
  whineFreq: number;
  whineGain: number;
  rumbleGain: number;
  rumbleCutoff: number;
  roarGain: number;
  roarCutoff: number;
  crackleGain: number;
  cruiseFreq: number;
  cruiseGain: number;
  shimmerGain: number;
  chugRate: number;
  chugDepth: number;
  rcsGain: number;
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function engineMix(voice: EngineVoice, s: EngineState): EngineMix {
  const p = VOICES[voice];
  const live = s.alive ? 1 : 0;
  const thr = clamp(s.drift ? s.throttle * 0.25 : s.throttle);
  // The field takes over from the exhaust, including during spin-up. There
  // is no broadband thrust, thruster hiss or turbine whistle inside it.
  const exhaust = s.cruise === 'off' ? live : 0;
  const boost = s.boost && exhaust ? 1 : 0;
  const on = s.cruise === 'on' ? 1 : 0;
  const charge = s.cruise === 'charging' ? clamp(s.charge) : on;
  // Revs follow the throttle, with the burner and the cruise drive pushing past the redline.
  const rpm = 0.18 + 0.62 * thr + 0.28 * boost + 0.2 * on + 0.08 * clamp(s.speed - 1, 0, 1);
  // Load is how hard the drive is pushing: throttle, but also the drag of slowing down from speed.
  const load = clamp(0.12 + 0.88 * Math.max(thr, boost, on * 0.7, clamp(s.speed) * 0.5));
  // Slightly load the motor in turns. Cruise uses only the tuned field.
  const turn = clamp(s.turn) * exhaust;
  const humFreq = p.base * lerp(1, p.rise, clamp(rpm, 0, 1.3)) * (1 - .065 * turn);
  return {
    humFreq,
    motorRate: .61 + .46 * rpm + .04 * turn,
    motorGain: exhaust * (.049 + .103 * load + .057 * boost),
    // The ignition has its own attack. Leave room for music and radio
    // under sustained thrust, keeping the existing cruise field.
    humGain: live * p.hum * (.36 + .51 * load + .12 * boost) * lerp(boost ? .59 : .46, .43, charge),
    humCutoff: lerp(122 + 190 * load * load + 140 * boost + 58 * turn, 164, charge),
    whineFreq: humFreq * p.whine * (1 + 0.35 * charge),
    whineGain: exhaust * p.whineAmt * (.082 + .33 * Math.pow(clamp(rpm, 0, 1.3), 1.6)) * (boost ? .56 : .51),
    rumbleGain: exhaust * p.noise * (.18 + .49 * load) * (1 + .24 * boost),
    rumbleCutoff: 86 + 121 * load + 122 * boost,
    roarGain: live * p.roar * boost * .37,
    roarCutoff: 92 + p.roarColor * (.12 + .04 * clamp(s.speed - 1, 0, 1.5)),
    crackleGain: live * p.crackle * boost * .16,
    cruiseFreq: p.cruiseNote * lerp(.24, .5, charge),
    cruiseGain: live * .052 * Math.pow(charge, 1.2),
    shimmerGain: exhaust * p.shimmer * (0.25 + 0.45 * load),
    chugRate: lerp(lerp(p.chugRate[0], p.chugRate[1], clamp(rpm)) + 2.4 * boost + 1.7 * turn, p.cruiseNote / 83, charge),
    chugDepth: lerp(p.chug + .12 * boost, .19, charge),
    rcsGain: .029 * turn,
  };
}

/** The lane pulls the ship through its rings. Keep the hull's own pitched
 * drive underneath, with no burner roar or crackle competing with the coils. */
export function laneMix(voice: EngineVoice, speed: number): EngineMix {
  const rate = clamp(speed);
  const mix = engineMix(voice, {
    throttle: .25 + .35 * rate, speed: rate, boost: false, cruise: 'on',
    charge: 1, turn: 0, drift: false, alive: true,
  });
  mix.cruiseFreq *= .68 + .32 * rate;
  mix.cruiseGain = .023 + .013 * rate;
  mix.humCutoff = 165 + 75 * rate;
  mix.chugRate += 2 + 4 * rate;
  mix.chugDepth += .17;
  return mix;
}
