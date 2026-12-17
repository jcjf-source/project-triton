// The gate hum is E and B. The drive starts an octave below it and bends into
// that same fifth. Keep the weight in the centre and let the upper notes spread.
const ROOT = 41.2;
export const JUMP_SECONDS = 4.5;

function smooth(x: number) {
  const v = Math.min(1, Math.max(0, x));
  return v * v * (3 - 2 * v);
}

/** Follow the aperture on screen, even when loading the destination costs a
 * few frames. Pull the field out just before the arrival impact. */
export function fieldMix(elapsed: number, length: number, calm: number) {
  const left = length - elapsed;
  // The aperture opens in the final 26% of a normal trip.
  const pull = smooth(1 - left / (JUMP_SECONDS * .26));
  const swell = smooth((elapsed - 1.16) / .54) * (1 - calm);
  const gap = smooth((left - .07) / .14);
  return {
    pitch: ROOT * (1 + .027 * Math.sin(elapsed * 2.3) - .18 * pull * pull),
    gain: swell * (.25 + .13 * pull) * gap,
    pulse: 3.7 + 2.4 * Math.cos(elapsed * 1.9) + 32 * pull * pull,
    pull,
    gate: (.38 + .20 * calm) * gap,
  };
}

/** The metal and rotor are small mono sources. Synthesise them just once at
 * different rates. The low rotor needs less bandwidth than the steel. */
const STEEL_RATE = 24000;
const ROTOR_RATE = 12000;
const TAU = 2 * Math.PI;

function noiseSource() {
  let seed = 42;
  return () => {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0;
    return seed / 0x80000000;
  };
}

/** A steel stop struck by a bolt. Each group of resonances has a different
 * decay. Upper modes give the hit a body on speakers that can't reproduce
 * the 54 Hz fundamental. */
export function steelStrike() {
  const random = noiseSource();
  const samples = new Float32Array(.89 * STEEL_RATE);
  // Frequency, strength and decay in seconds. Closely spaced modes ring
  // against each other after the rough initial contact.
  for (const [hz, amp, decay] of [
    [114, .35, .071], [185, .29, .088], [268, .22, .083], [412, .18, .14],
    [619, .17, .088], [917, .13, .15], [1271, .15, .038], [1766, .11, .095],
    [2470, .13, .031], [3367, .08, .064], [4409, .07, .023],
  ]) {
    for (let n = 0; n < 5; n++) {
      const step = TAU * hz * (1 + random() * .093) / STEEL_RATE;
      const r = Math.exp(-1 / (decay * STEEL_RATE)), a = 2 * r * Math.cos(step), b = r * r;
      let prev = 0, value = amp * Math.sin(step) * random();
      // Damped oscillator recurrence avoids evaluating sin and exp per sample.
      const end = Math.min(samples.length, Math.round(6.5 * decay * STEEL_RATE));
      for (let i = Math.floor((1 + random()) * 34); i < end; i++) {
        samples[i] += value;
        const next = a * value - b * prev;
        prev = value;
        value = next;
      }
    }
  }
  let contact = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / STEEL_RATE;
    contact += .65 * (random() - contact);
    const body = Math.sin(TAU * (54 * t + .84 * (1 - Math.exp(-t * 91))));
    const strike = samples[i] + .83 * body * Math.exp(-t * 11) + 1.36 * contact * Math.exp(-t * 47);
    samples[i] = Math.tanh(1.4 * strike) * Math.min(1, t * 1900) * smooth((.89 - t) / .06);
  }
  return samples;
}

/** An uneven, overdriven rotor. Modulate each harmonic at a different
 * rate so speeding the sample up sounds like a motor coming under load. */
function rotor() {
  const samples = new Float32Array(3 * ROTOR_RATE);
  const random = noiseSource();
  let jitter = 0, wobble = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / ROTOR_RATE;
    jitter += .055 * (random() - jitter);
    wobble += .008 * (jitter - wobble);
    const phase = TAU * ROOT * t + .56 * Math.sin(13 * t) + .72 * wobble;
    const load = 1.6 + .54 * Math.sin(7 * t) + .43 * Math.sin(4.6 * t);
    const grind = Math.sin(phase * 3.04 + load * Math.sin(phase * 2.02 + jitter));
    const teeth = Math.sin(phase * 9.95 + 2.8 * Math.sin(phase * 3.13 + wobble * 4));
    const contact = .5 + .5 * Math.sin(phase * .503 + Math.sin(6.4 * t));
    samples[i] = Math.tanh(.98 * Math.sin(phase) + .61 * grind + .34 * teeth * contact + .63 * jitter);
  }
  return samples;
}

type Bend = [seconds: number, hz: number, gain: number];

export class JumpSound {
  private readonly steel: AudioBuffer;
  private readonly drive: PeriodicWave;
  private readonly rotor: AudioBuffer;
  private readonly glass: PeriodicWave;
  private readonly out: GainNode;
  private current?: GainNode;
  private field?: { level: GainNode; pulse: OscillatorNode; coils: OscillatorNode[] };

  constructor(private ctx: BaseAudioContext, dry: AudioNode, reverb: AudioNode) {
    const buffer = (data: Float32Array<ArrayBuffer>, rate: number) => {
      const sample = ctx.createBuffer(1, data.length, rate);
      sample.copyToChannel(data, 0);
      return sample;
    };
    this.steel = buffer(steelStrike(), STEEL_RATE);
    this.rotor = buffer(rotor(), ROTOR_RATE);
    this.out = new GainNode(ctx);
    this.out.connect(dry);
    this.out.connect(new GainNode(ctx, { gain: 1.53 })).connect(reverb);
    // Bright upper partials on the coils, a much darker, uneven spectrum on the rotor.
    this.drive = ctx.createPeriodicWave(new Float32Array(10), [0, 1, .44, -.61, .29, .36, -.21, .09, .12, -.05]);
    this.glass = ctx.createPeriodicWave(new Float32Array(8), [0, 1, .12, .39, -.04, .18, 0, -.08]);
  }

  /** A pilot can leave a lane while the coils are still accelerating. Fade
   * those finite sources out and give the next impact its own signal path. */
  private begin() {
    const t = this.ctx.currentTime;
    this.current?.gain.setTargetAtTime(0, t, .015);
    this.current = new GainNode(this.ctx);
    this.current.connect(this.out);
    return t + .006;
  }

  private pan(pan: number): AudioNode {
    const out = this.current ?? this.out;
    if (!pan) return out;
    const panner = new StereoPannerNode(this.ctx, { pan });
    panner.connect(out);
    return panner;
  }

  private hit(at: number, rate: number, level: number, pan = 0) {
    const bolt = new AudioBufferSourceNode(this.ctx, { buffer: this.steel, playbackRate: rate });
    bolt.connect(new GainNode(this.ctx, { gain: level })).connect(this.pan(pan));
    bolt.start(at);
  }

  private latch(at: number, level: number, pitch: number) {
    this.hit(at, 1.57 * pitch, level * .39, -.34);
    this.hit(at + .093, pitch, level);
    this.hit(at + .108, .72 * pitch, level * .49, .26);
    this.hit(at + .205, 1.28 * pitch, level * .28, .28);
    this.hit(at + .263, 1.87 * pitch, level * .14, -.43);
  }

  /** Curved pitch between keyframes with independent amplitude. All short
   * events are clocked in audio time so a busy render thread can't smear them. */
  private bend(at: number, wave: PeriodicWave | AudioBuffer | null, pan: number, ...points: Bend[]) {
    const osc = wave instanceof AudioBuffer
      ? new AudioBufferSourceNode(this.ctx, { buffer: wave })
      : new OscillatorNode(this.ctx, wave ? { periodicWave: wave } : {});
    const pitchParam = osc instanceof OscillatorNode ? osc.frequency : osc.playbackRate;
    const unit = osc instanceof OscillatorNode ? 1 : ROOT;
    const level = new GainNode(this.ctx, { gain: 0 });
    osc.connect(level).connect(this.pan(pan));
    pitchParam.setValueAtTime(points[0][1] / unit, at);
    level.gain.setValueAtTime(0, at);
    for (const [dt, pitch, volume] of points) {
      pitchParam.exponentialRampToValueAtTime(pitch / unit, at + dt);
      level.gain.linearRampToValueAtTime(volume, at + dt);
    }
    osc.start(at);
    osc.stop(at + points[points.length - 1][0]);
  }

  enterGate(seep: number) {
    this.stopField();
    const t = this.begin();
    this.latch(t, .77, .81);
    // Counter-rotating coils wind up, converge, then cut out for a beat.
    this.bend(t + .12, this.drive, 0, [.04, 39, .13], [.38, 42, .22], [.87, 61, .34], [.96, 75, 0]);
    for (const side of [-1, 1]) {
      this.bend(t + .16, this.rotor, side * .72, [.09, 28 + side * 3, .08],
        [.49, 43 + side * 2, .147], [.88, 76 + side, .208], [.934, 105, 0]);
      this.bend(t + .28, this.glass, side * .78,
        [.05, 211 + side * 24, .02], [.61, 233 + side * 9, .061], [.78, 248 + side, .078], [.826, 255, 0]);
      this.bend(t + .33, this.rotor, side * .58, [.06, 61 + side * 6, .018],
        [.5, 89 + side * 5, .07], [.71, 131 + side, .1], [.756, 175, 0]);
    }
    // The jump itself folds down in pitch while the field comes up underneath it.
    const jump = t + 1.24;
    this.hit(jump, .51, .56);
    this.hit(jump + .027, .38, .37, .38);
    this.bend(jump, null, 0, [.009, 112, .50], [.092, 55, .39], [.38, 39, .25], [.95, 34, 0]);
    this.bend(jump, this.rotor, 0, [.006, 116, .36], [.105, 63, .29], [.63, 38, .13], [1.15, 32, 0]);
    for (const side of [-1, 1]) {
      this.bend(jump, this.rotor, side * .87,
        [.02, 53 + side * 8, .13], [.4, 36 + side * 5, .14], [1.5, 32 + side * 1.3, .05], [2.1, 28, 0]);
      this.bend(jump, this.glass, side * .9,
        [.015, 589 + side * 86, .077], [.27, 341 + side * 9, .045], [1.2, 329 + side * 3, .046], [2.08, 329, 0]);
      // Partials scatter out from the impact, then hang in the tunnel.
      this.bend(jump, this.rotor, side * .68, [.05, 134 + side * 20, .165],
        [.39, 85 + side * 6, .104], [.89, 59 + side * 4, .047], [1.35, 54, 0]);
      this.bend(jump + .14, this.glass, side * .63, [.07, 651 + side * 9, .033],
        [.52, 493 + side * 6, .044], [1.33, 495 + side * 2, .02], [2.32, 493, 0]);
    }

    this.startField(t, seep);
  }

  private startField(t: number, seep: number) {
    const level = new GainNode(this.ctx, { gain: 0 });
    const throbbing = new GainNode(this.ctx, { gain: .78 });
    const pulse = new OscillatorNode(this.ctx, { frequency: 4 });
    pulse.connect(new GainNode(this.ctx, { gain: .26 })).connect(throbbing.gain);
    pulse.start(t);
    throbbing.connect(level).connect(this.out);
    // Each partial moves by a different interval as the exit approaches.
    const coils = [0, -1, 1, -.6, .6].map(side => {
      const osc = new OscillatorNode(this.ctx, { detune: side * (9 + 27 * seep) });
      osc.setPeriodicWave(Math.abs(side) === 1 ? this.glass : this.drive);
      if (side) {
        osc.connect(new StereoPannerNode(this.ctx, { pan: side * .77 }))
          .connect(new GainNode(this.ctx, { gain: Math.abs(side) * .3 })).connect(throbbing);
      } else osc.connect(throbbing);
      osc.start(t);
      return osc;
    });
    this.field = { level, pulse, coils };
  }

  transit(mix: ReturnType<typeof fieldMix>) {
    if (!this.field) return;
    const { level, pulse, coils } = this.field, t = this.ctx.currentTime;
    level.gain.setTargetAtTime(mix.gain, t, .026);
    pulse.frequency.setTargetAtTime(mix.pulse, t, .04);
    coils[0].frequency.setTargetAtTime(mix.pitch, t, .04);
    coils[1].frequency.setTargetAtTime(mix.pitch * (4 + 2.3 * mix.pull), t, .04);
    coils[2].frequency.setTargetAtTime(mix.pitch * (6 + 1.3 * mix.pull), t, .04);
    coils[3].frequency.setTargetAtTime(mix.pitch * (7.5 + 6 * mix.pull), t, .04);
    coils[4].frequency.setTargetAtTime(mix.pitch * (12 - 5.5 * mix.pull), t, .04);
  }

  private stopField() {
    if (!this.field) return;
    const { level, pulse, coils } = this.field, t = this.ctx.currentTime;
    level.gain.setTargetAtTime(0, t, .015);
    for (const osc of [pulse, ...coils]) osc.stop(t + .12);
    this.field = undefined;
  }

  arriveGate() {
    this.stopField();
    const t = this.begin();
    this.hit(t, .76, .74);
    this.hit(t + .16, 1.15, .45, .33);
    this.hit(t + .186, 1.64, .19, -.4);
    this.bend(t, null, 0, [.008, 89, .45], [.14, 46, .35], [.62, 35, .07], [.95, 32, 0]);
    this.bend(t, this.rotor, 0, [.018, 74, .32], [.13, 42, .22], [.78, 24, 0]);
    for (const side of [-1, 1]) {
      this.bend(t, this.rotor, side * .68, [.02, 99 + side * 32, .096], [.48, 51 + side * 6, .043], [.9, 41, 0]);
      this.bend(t, this.glass, side * .83,
        [.047, 286 + side * 34, .069], [.31, 247 + side * 3, .055], [.72, 247 + side, .031], [1.6, 247, 0]);
    }
  }

  enterLane() {
    const t = this.begin();
    this.latch(t, .59, .94);
    this.bend(t, this.rotor, 0, [.09, 32, .14], [.39, 39, .22], [.7, 54, .18], [.99, 82, 0]);
    for (const side of [-1, 1]) {
      this.bend(t + .14, this.glass, side * .74, [.1, 147 + side * 12, .02], [.46, 188 + side * 5, .062], [.83, 201, 0]);
      this.bend(t + .2, this.rotor, side * .64, [.14, 49, .035], [.53, 84 + side * 3, .083], [1, 116, 0]);
    }
  }

  laneRing(speed: number) {
    const t = this.ctx.currentTime + .006;
    // Successive magnets pull at slightly different pitches.
    const pitch = .9 + .2 * Math.random();
    this.hit(t, .61 * pitch, .059 * speed);
    this.bend(t, this.rotor, 0, [.022, (48 + 22 * speed) * pitch, .11 + .11 * speed], [.095, 36, .11], [.36, 28, 0]);
    this.bend(t, null, 0, [.024, 85 + 45 * speed, .126], [.19, 65, 0]);
    for (const side of [-1, 1]) {
      this.bend(t, this.glass, side * .78, [.02, (375 + side * 40) * pitch, .049],
        [.12, 206 + side * 9, .032], [.46, 170, 0]);
      this.bend(t + .012, this.rotor, side * .73, [.041, (117 + side * 8) * pitch, .068],
        [.15, 88 + side * 3, .036], [.52, 58, 0]);
    }
  }

  leaveLane() {
    const t = this.begin();
    this.hit(t, .9, .55);
    this.hit(t + .092, 1.65, .25, .32);
    this.bend(t, this.rotor, 0, [.016, 72, .23], [.17, 41, .18], [.58, 26, 0]);
  }
}
