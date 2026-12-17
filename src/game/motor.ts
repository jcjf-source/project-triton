import type { EngineVoice } from '../sim/hulls';
import { noiseSource, smooth } from './sound-samples';

export const MOTOR_RATE = 12000;
const seconds = 4.8;
const join = .36;
const TAU = 2 * Math.PI;

interface Motor {
  /** Drive speed, injector timing variation, coupling of the pistons to the hull. */
  hz: number;
  scatter: number;
  pulse: number;
  /** Modes of the engine casing in Hz, with relative level and decay time. */
  modes: [number, number, number][];
}

const motors: Record<EngineVoice, Motor> = {
  turbine: {
    hz: 73, scatter: .10, pulse: .28,
    modes: [[44, .71, .047], [75, .92, .031], [115, .44, .04], [162, .4, .018],
      [224, .32, .013], [292, .18, .044], [390, .16, .024], [529, .08, .022]],
  },
  diesel: {
    hz: 36, scatter: .065, pulse: .84,
    modes: [[37, .94, .022], [54, .86, .034], [87, .65, .022], [110, .52, .031],
      [146, .33, .013], [214, .24, .012], [268, .28, .01], [608, .11, .007]],
  },
  reactor: {
    hz: 46, scatter: .14, pulse: .61,
    modes: [[39, 1, .031], [64, .85, .047], [93, .74, .026], [121, .32, .017],
      [186, .33, .025], [245, .19, .016], [299, .17, .01], [446, .08, .014]],
  },
  ion: {
    hz: 82, scatter: .035, pulse: .31,
    modes: [[54, .66, .073], [82, .93, .057], [123, .68, .073], [168, .43, .041],
      [247, .27, .083], [329, .14, .13], [414, .081, .16], [494, .068, .11]],
  },
  howler: {
    hz: 103, scatter: .08, pulse: .44,
    modes: [[52, .82, .034], [88, .87, .021], [109, .71, .031], [165, .57, .023],
      [253, .4, .021], [307, .29, .011], [419, .26, .013], [611, .14, .017]],
  },
  snarl: {
    hz: 57, scatter: .21, pulse: .7,
    modes: [[45, .88, .023], [63, .95, .043], [103, .7, .02], [167, .43, .017],
      [239, .38, .014], [354, .27, .008], [546, .25, .01], [733, .1, .007]],
  },
};

/** Irregular injection pulses excite a bank of damped resonators. Each
 * mode is panned once. Keeping the low modes centred preserves the weight
 * when the two channels meet on a mono speaker. No raw noise reaches the mix. */
export function motorSample(voice: EngineVoice) {
  const m = motors[voice];
  const random = noiseSource(m.hz);
  const frames = Math.round(MOTOR_RATE * seconds), seam = Math.round(MOTOR_RATE * join);
  const pressure = new Float32Array(frames + seam);
  const left = new Float32Array(frames), right = new Float32Array(frames);
  const period = MOTOR_RATE / m.hz;
  let count = 0;
  for (let at = 0; at < pressure.length; at += period * (1 + random() * m.scatter)) {
    const cylinder = [1, .48, .81, .34, .72][count++ % 5];
    pressure[Math.floor(at)] = (1 + .34 * random()) * cylinder * m.pulse * Math.sqrt(period);
  }
  for (const [hz, volume, decay] of m.modes) {
    const a = TAU * hz / MOTOR_RATE, d = Math.exp(-1 / (decay * MOTOR_RATE));
    const cos = Math.cos(a) * d, sin = Math.sin(a) * d;
    const pan = Math.min(hz / 310, .78) * random();
    const gain = Math.sqrt(1 - d*d) * volume * .38;
    let x = 0, y = 0;
    for (let i = 0; i < pressure.length; i++) {
      const old = x;
      x = cos * x - sin * y + gain * (pressure[i] + random() * .78);
      y = sin * old + cos * y;
      // Overlap the last part with the beginning for a continuous loop.
      const t = i < seam ? smooth(i / seam) : i < frames ? 1 : 1 - smooth((i - frames) / seam);
      const n = i < frames ? i : i - frames;
      // Read the quadrature component. It contains the response of the
      // casing without the high end of the driving impulse.
      left[n] += y * t * (1 + pan);
      right[n] += y * t * (1 - pan);
    }
  }
  let energy = 0;
  for (let i = 0; i < frames; i++) energy += ((left[i] + right[i]) * .5) ** 2;
  const level = .218 / Math.sqrt(energy / frames);
  for (const side of [left, right]) {
    let mean = 0;
    for (let i = 0; i < frames; i++) mean += side[i];
    mean /= frames;
    for (let i = 0; i < frames; i++) side[i] = Math.tanh((side[i] - mean) * level);
  }
  return [left, right];
}

/** Each hull costs one looping source and one gain, regardless of mode count. */
const buffers = new Map<EngineVoice, AudioBuffer>();
export function prepareMotor(voice: EngineVoice) {
  if (typeof requestIdleCallback === 'function' && !buffers.has(voice)) {
    requestIdleCallback(() => motorBuffer(voice));
  }
}

export function motorBuffer(voice: EngineVoice) {
  let buffer = buffers.get(voice);
  if (!buffer) {
    const channels = motorSample(voice);
    buffer = new AudioBuffer({ length: channels[0].length, numberOfChannels: 2, sampleRate: MOTOR_RATE });
    channels.forEach((data, i) => buffer!.copyToChannel(data, i));
    buffers.set(voice, buffer);
  }
  return buffer;
}
