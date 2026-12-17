import { bend, strike } from './sound-samples';
import type { SiteKind } from '../sim/exploration';

export type PanelCue = 'select' | 'buy' | 'sell' | 'contract' | 'reward';

function side(out: AudioNode, pan: number) {
  const channel = new StereoPannerNode(out.context, { pan });
  channel.connect(out);
  return channel;
}

/** Cockpit controls share short resonant keys. The pitch intervals, timing
 * and stereo positions identify which action just completed. */
export class PanelSound {
  private motor: PeriodicWave;
  private tine: PeriodicWave;
  private contact = 0;

  constructor(ctx: BaseAudioContext) {
    this.motor = ctx.createPeriodicWave(new Float32Array(9), [0, 1, .66, .27, -.13, .21, -.06, .08, .08]);
    this.tine = ctx.createPeriodicWave(new Float32Array(7), [0, 1, .12, -.09, .04, 0, -.055]);
  }

  private key(out: AudioNode, t: number, hz: number, v: number, length: number) {
    const l = length;
    bend(out, t, this.tine, [[.004, hz * 1.012, v], [l * .22, hz, v * .51], [l * .59, hz, v * .13], [l, hz, 0]]);
    // A second, inharmonic tine gives a glass edge to the attack.
    bend(out, t, null, [[.002, hz * 2.703, v * .22], [l * .14, hz * 2.68, v * .05], [l * .39, hz * 2.67, 0]]);
  }

  /** The first few milliseconds of a filtered impact sound like a sprung
   * switch. Cut off the ring before it acquires a recognisable pitch. */
  private switch(out: AudioNode, t: number, pitch: number, volume: number) {
    const damper = new GainNode(out.context, { gain: 0 });
    damper.gain.setValueAtTime(volume, t);
    damper.gain.exponentialRampToValueAtTime(.0001, t + .079);
    damper.connect(new BiquadFilterNode(out.context, { type: 'highpass', frequency: 360 })).connect(out);
    strike(damper, t, pitch, 1);
  }

  press(out: AudioNode, t: number, cue: PanelCue) {
    const pitch = [1, .974, 1.018, .988][this.contact++ % 4];
    this.switch(out, t, 1.62 * pitch, .24);
    this.switch(out, t + .027, 2 * pitch, .106);
    this.key(out, t + .008, 814 * pitch, .039, .085);
    if (cue === 'select') return;
    const notes = { buy: [493.88, 329.63], sell: [369.99, 554.37], contract: [220, 329.63, 440], reward: [277.18, 415.3, 554.37, 830.61] };
    notes[cue].forEach((hz, i) => this.key(out, t + [.023, .092, .14, .23][i], hz, .087 - i * .01, .38 + .072 * i));
  }

  checkpoint(out: AudioNode, t: number, hz: number, finish: boolean) {
    strike(out, t, .69 + hz * .00061, .181);
    bend(out, t, this.motor, [[.009, 117, .22], [.086, 65, .17], [.37, 52, 0]]);
    this.key(out, t + .041, hz, .18, .71);
    this.key(out, t + .089, hz * 1.5, .091, .81);
    if (finish) {
      strike(out, t + .163, .72, .51);
      this.key(out, t + .167, hz * .5, .13, .88);
      this.key(out, t + .25, hz, .11, .94);
      this.key(out, t + .33, hz * 2, .064, 1.16);
    }
  }

  /** The close scan resolves into the sound of the contact. Tune its
   * resonances to the local theme, including when music is turned off. */
  discovery(out: AudioNode, t: number, kind: SiteKind, hz: number) {
    this.switch(out, t, 1.2, .19);
    switch (kind) {
      case 'derelict':
        // A tap on the hull comes back through the hollow frame.
        strike(out, t + .026, .48, .24);
        strike(out, t + .341, .43, .098);
        bend(out, t, this.motor, [[.03, hz * .5, .16], [.31, hz * .25, .11], [1.45, hz * .24, 0]]);
        this.key(out, t + .36, hz * .75, .085, 1.32);
        break;
      case 'cache':
        this.switch(out, t + .07, 1.72, .45);
        strike(out, t + .16, 1.05, .11);
        for (const [i, ratio] of [1, 1.5, 2].entries()) this.key(out, t + .18 + i * .09, hz * ratio, .12, .73);
        break;
      case 'beacon':
        for (const [delay, length] of [[0, .13], [.21, .34], [.65, .14]]) {
          bend(out, t + delay, this.tine, [[.016, hz * 1.5, .133], [length * .79, hz * 1.5, .09], [length, hz * 1.5, 0]]);
        }
        this.key(out, t + .86, hz, .087, .64);
        break;
      case 'anomaly':
        for (const dir of [-1, 1]) {
          const ear = side(out, dir * .67);
          bend(ear, t, this.tine, [[.07, hz * (1 + dir * .28), .09], [.38, hz, .118], [1.57, hz + dir * 3, 0]]);
          bend(ear, t, null, [[.31, hz * 2 + dir * 3, .063], [.75, hz * 1.5, .044], [1.82, hz, 0]]);
        }
        break;
      case 'wake':
        for (const [i, ratio] of [1, 1.5, 2].entries()) {
          const pitch = hz * .5 * ratio;
          bend(side(out, .57 * (i - 1)), t + i * .084, this.motor, [[.1, pitch, .07], [.28, pitch * 1.42, .15],
            [.67, pitch * .59, .062], [1.32, pitch * .48, 0]]);
        }
        break;
    }
  }

  comm(out: AudioNode, t: number) {
    this.switch(out, t, 1.1, .22);
    this.key(out, t + .023, 587.33, .064, .121);
    this.key(out, t + .112, 783.99, .054, .147);
    this.switch(out, t + .18, 1.27, .095);
  }

  lock(out: AudioNode, t: number, hostile: boolean) {
    const hz = hostile ? 880 : 660;
    this.switch(out, t, 1.46, .18);
    for (let i = 0; i < 3; i++) this.key(out, t + i * .052, hz * [1, 1.26, 1.5][i], .078, i === 2 ? .17 : .063);
    if (hostile) bend(out, t + .102, this.motor, [[.009, 220, .11], [.037, 220, .068], [.16, 216, 0]]);
  }

  alert(out: AudioNode, t: number) {
    this.switch(out, t, .8, .22);
    for (const a of [t, t + .415]) {
      bend(out, a, this.motor, [[.009, 82, .18], [.085, 77, .11], [.39, 73, 0]]);
      for (const dir of [-1, 1]) {
        const ear = side(out, dir * .4);
        bend(ear, a, this.motor, [[.023, 255, .062], [.104, 265 + dir * 7, .098], [.174, 265 + dir * 5, .07], [.29, 262, 0]]);
        bend(ear, a, this.tine, [[.013, 520 + dir * 9, .049], [.148, 532 + dir * 5, .038], [.22, 528, 0]]);
      }
    }
  }

  /** A low carrier opens out into a pair of stereo harmonics. New returns
   * answer with up to three separate notes over the scanner's visible wave. */
  pulse(out: AudioNode, t: number, found: number) {
    this.switch(out, t, 1.16, .38);
    bend(out, t, this.motor, [[.005, 123, .27], [.125, 57, .18], [.89, 43, 0]]);
    for (const dir of [-1, 1]) {
      const ear = side(out, dir * .74);
      bend(ear, t, this.motor, [[.017, 93, .07], [.19, 118 + dir * 5, .079], [.56, 174, .046], [1.38, 165, 0]]);
      bend(ear, t + .028, this.tine, [[.012, 761 + dir * 4, .076], [.155, 744 + dir * 2, .053], [.58, 731 + dir, .013], [1.89, 729, 0]]);
      bend(ear, t + .04, null, [[.023, 1510, .037], [.21, 1488 + dir * 5, .024], [.92, 1475, 0]]);
      for (let i = 1; i <= 3; i++) {
        this.key(ear, t + .19 * i + dir * .02, 723 - i * 4, .034 / i, .24);
      }
    }
    for (let i = 0; i < Math.min(3, found); i++) {
      this.key(out, t + .78 + i * .153, 1108, .046, .16);
    }
  }

  /** Two independent docking arms, a heavy latch, then a settling motor.
   * The launch ratchet takes tension first and unwinds into the flight drive. */
  clamp(out: AudioNode, t: number, launch: boolean) {
    const left = side(out, -.48), right = side(out, .48);
    if (launch) {
      strike(left, t, 1.46, .28);
      strike(right, t + .056, 1.86, .19);
      bend(out, t, this.motor, [[.015, 88, .082], [.18, 104, .11], [.24, 132, 0]]);
      strike(out, t + .24, .82, .66);
      strike(left, t + .274, .59, .29);
      for (let i = 0; i < 4; i++) this.switch(i % 2 ? left : right, t + .39 + .054 * i, 1.2 + i * .14, .39 - i * .07);
      bend(out, t + .243, this.motor, [[.013, 48, .25], [.18, 59, .23], [.5, 92, .12], [1.39, 117, 0]]);
      bend(left, t + .295, this.tine, [[.025, 135, .055], [.41, 226, .077], [1.03, 229, 0]]);
      bend(right, t + .345, this.tine, [[.05, 197, .061], [.42, 328, .063], [1.32, 330, 0]]);
    } else {
      strike(left, t, 1.15, .38);
      strike(right, t + .064, 1.01, .36);
      strike(out, t + .19, .67, .74);
      strike(left, t + .22, .51, .32);
      bend(out, t + .19, this.motor, [[.004, 81, .3], [.09, 53, .23], [.5, 42, .067], [.85, 40, 0]]);
      bend(right, t + .245, this.motor, [[.085, 178, .065], [.31, 147, .086], [.48, 108, 0]]);
      strike(right, t + .605, 1.27, .26);
      strike(out, t + .697, .96, .35);
      strike(left, t + .768, 1.66, .12);
    }
  }
}
