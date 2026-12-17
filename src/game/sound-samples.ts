const STEEL_RATE = 24000;
const TAU = 2 * Math.PI;

/** Buffers need no audio context or user gesture. Let the browser prepare
 * each during idle time at the title. An immediate first tap (or a browser
 * without idle callbacks) can still request the identical sample on demand. */
function sample(render: () => AudioBuffer) {
  let buffer: AudioBuffer | undefined;
  const get = () => buffer ??= render();
  if (typeof requestIdleCallback === 'function') requestIdleCallback(get);
  return get;
}

export function monoSample(render: () => Float32Array<ArrayBuffer>, sampleRate: number) {
  return sample(() => {
    const data = render();
    const buffer = new AudioBuffer({ length: data.length, numberOfChannels: 1, sampleRate });
    buffer.copyToChannel(data, 0);
    return buffer;
  });
}

/** Only conventional thrust, brief impacts and radio effects use these.
 * Buffer sources resample to the device's actual output rate. */
function stereo(seconds: number, fill: (channel: Float32Array) => void) {
  return sample(() => {
    const buffer = new AudioBuffer({ length: seconds * 44100, numberOfChannels: 2, sampleRate: 44100 });
    for (let ch = 0; ch < 2; ch++) fill(buffer.getChannelData(ch));
    return buffer;
  });
}

export const noise = stereo(2, data => {
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
});

export const crackle = stereo(3, data => {
  // Skip directly between the sparse pops of the afterburner.
  const gap = () => 1 + Math.floor(-Math.log(1 - Math.random()) / .0009);
  for (let i = gap(); i < data.length; i += gap()) {
    const amp = .4 + Math.random() * .6, len = 20 + Math.floor(Math.random() * 120);
    for (let j = 0; j < len && i + j < data.length; j++) data[i + j] += amp * (Math.random() * 2 - 1) * (1 - j / len);
  }
});

export function smooth(x: number) {
  const v = Math.min(1, Math.max(0, x));
  return v * v * (3 - 2 * v);
}

export function noiseSource(seed = 42) {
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

/** One shared impact for the ship's structure, locks and armatures. */
export const steel = monoSample(steelStrike, STEEL_RATE);

/** Pitch and gain keyframes use the audio clock, independent of frame rate.
 * The reference frequency permits a pitched recording in place of an oscillator. */
export type Bend = [seconds: number, hz: number, gain: number];

export function bend(out: AudioNode, at: number, wave: PeriodicWave | AudioBuffer | null, points: Bend[], reference = 1) {
  const ctx = out.context;
  const osc = wave instanceof AudioBuffer
    ? new AudioBufferSourceNode(ctx, { buffer: wave })
    : new OscillatorNode(ctx, wave ? { periodicWave: wave } : {});
  const pitch = osc instanceof OscillatorNode ? osc.frequency : osc.playbackRate;
  const unit = osc instanceof OscillatorNode ? 1 : reference;
  const level = new GainNode(ctx, { gain: 0 });
  osc.connect(level).connect(out);
  pitch.setValueAtTime(points[0][1] / unit, at);
  level.gain.setValueAtTime(0, at);
  for (const [dt, hz, volume] of points) {
    pitch.exponentialRampToValueAtTime(hz / unit, at + dt);
    level.gain.linearRampToValueAtTime(volume, at + dt);
  }
  osc.start(at);
  osc.stop(at + points[points.length - 1][0]);
}

export function strike(out: AudioNode, at: number, rate: number, level: number) {
  const bolt = new AudioBufferSourceNode(out.context, { buffer: steel(), playbackRate: rate });
  bolt.connect(new GainNode(out.context, { gain: level })).connect(out);
  bolt.start(at);
}
