import type { EngineVoice } from '../sim/hulls';
import { bend, strike } from './sound-samples';

const drive: Record<EngineVoice, { ratio: number; pulses: number; ring: number }> = {
  turbine: { ratio: 1, pulses: 2, ring: .95 },
  diesel:  { ratio: .66, pulses: 5, ring: .36 },
  reactor: { ratio: .79, pulses: 3, ring: .72 },
  ion:     { ratio: 1.12, pulses: 1, ring: 1.52 },
  howler:  { ratio: 1.25, pulses: 3, ring: 1.04 },
  snarl:   { ratio: .88, pulses: 4, ring: .41 },
};

/** Short, pitched ignition and release. The steady motor takes over after
 * spool-up. Tapping boost cuts the rise short on the same audio clock. */
export class AfterburnerSound {
  private rotor: PeriodicWave;
  private coil: PeriodicWave;
  private active: GainNode | null = null;
  private last = -1;

  constructor(private ctx: BaseAudioContext) {
    this.rotor = ctx.createPeriodicWave(new Float32Array(10), [0, 1, .68, -.32, .42, .26, -.09, .12, .11, .04]);
    this.coil = ctx.createPeriodicWave(new Float32Array(8), [0, 1, .26, -.08, .19, .06, -.04, .05]);
  }

  get lit() { return !!this.active; }

  ignite(out: AudioNode, t: number, voice: EngineVoice) {
    if (this.active) return;
    const { ratio: k, pulses, ring } = drive[voice];
    const channel = this.active = new GainNode(this.ctx, { gain: t - this.last < .28 ? .24 : 1 });
    channel.connect(out);
    this.last = t;
    // The inlet valve opens and the first pressure wave hits the hull.
    this.valve(channel, t, k, .17);
    bend(channel, t + .016, this.rotor, [[.006, 136 * k, .26], [.07, 71 * k, .29], [.25, 52, .11], [.65, 43, 0]]);
    bend(channel, t + .02, null, [[.034, 46, .26], [.19, 58, .15], [.63, 86, .052], [.98, 99, 0]]);
    for (let i = 0; i < pulses; i++) {
      const at = t + .062 + i * .072 / k;
      bend(channel, at, this.rotor, [[.011, 91 * k + 7 * i, .128], [.061, 78 * k, .084], [.17, 72 * k, 0]]);
    }
    // Slightly different spool speeds. The upper harmonics come together
    // over the initial punch, then recede as the sustained drive takes over.
    for (const dir of [-1, 1]) {
      const ear = new StereoPannerNode(this.ctx, { pan: .76 * dir });
      ear.connect(channel);
      bend(ear, t, this.rotor, [[.022, 59 * k, .09], [.19, 106 * k + 5 * dir, .083],
        [.51, 146 * k + 2 * dir, .059], [.95, 167 * k + dir, .026], [1.82, 169 * k, 0]]);
      bend(ear, t + .035, this.coil, [[.052, 128 * k, .04 * ring], [.31, 251 * k + 8 * dir, .06 * ring],
        [.67, 331 * k + 3 * dir, .025 * ring], [1.12, 359 * k + 4 * dir, .011 * ring], [1.74, 349 * k, 0]]);
    }
  }

  // Close the valve before the metal can ring like a checkpoint chime.
  private valve(out: AudioNode, at: number, ratio: number, volume: number) {
    const g = new GainNode(this.ctx);
    g.gain.setValueAtTime(volume, at);
    g.gain.exponentialRampToValueAtTime(.0001, at + .119);
    g.connect(new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: 960, Q: .52 })).connect(out);
    strike(g, at, .69 * ratio, 1);
    strike(g, at + .018, 1.35 * ratio, 1);
  }

  stop(out?: AudioNode, voice?: EngineVoice) {
    if (!this.active) return;
    const t = this.ctx.currentTime + .005;
    this.active.gain.setTargetAtTime(0, t, .041);
    this.active = null;
    if (!out || !voice || t - this.last < .23) return;
    const { ratio: k, ring } = drive[voice];
    // The magnetic clutch falls away as the throttles close.
    bend(out, t, this.rotor, [[.023, 128 * k, .116], [.094, 95 * k, .106], [.41, 59 * k, 0]]);
    bend(out, t, this.coil, [[.037, 279 * k, .036 * ring], [.17, 192 * k, .032 * ring], [.54, 154 * k, 0]]);
    this.valve(out, t + .045, k, .11);
  }
}
