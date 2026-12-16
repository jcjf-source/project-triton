/** All sound is synthesised, so there are no audio files to load. */
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private engine!: { osc: OscillatorNode; filter: BiquadFilterNode; gain: GainNode };
  private wind!: { filter: BiquadFilterNode; gain: GainNode };
  private drone!: { gain: GainNode };
  muted = false;

  /** Browsers only allow audio after a click or key press, so call this from one. */
  start(): void {
    if (this.ctx) return void this.ctx.resume();
    const ctx = (this.ctx = new AudioContext());
    this.master = new GainNode(ctx, { gain: this.muted ? 0 : 0.5 });
    this.master.connect(new DynamicsCompressorNode(ctx)).connect(ctx.destination);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    const osc = new OscillatorNode(ctx, { type: 'sawtooth', frequency: 42 });
    const filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 120, Q: 3 });
    const gain = new GainNode(ctx, { gain: 0 });
    osc.connect(filter).connect(gain).connect(this.master);
    osc.start();
    this.engine = { osc, filter, gain };

    const src = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true });
    const wf = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 400, Q: 0.8 });
    const wg = new GainNode(ctx, { gain: 0 });
    src.connect(wf).connect(wg).connect(this.master);
    src.start();
    this.wind = { filter: wf, gain: wg };

    const dg = new GainNode(ctx, { gain: 0 });
    for (const f of [36.7, 38.9, 55.3]) {
      const o = new OscillatorNode(ctx, { type: 'triangle', frequency: f });
      o.connect(dg);
      o.start();
    }
    dg.connect(this.master);
    this.drone = { gain: dg };
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.05);
    return this.muted;
  }

  /** Continuous sounds, each 0..1. Call every frame. */
  ambience(engine: number, wind: number, drone: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engine.gain.gain.setTargetAtTime(engine * 0.16, t, 0.12);
    this.engine.osc.frequency.setTargetAtTime(38 + engine * 34, t, 0.2);
    this.engine.filter.frequency.setTargetAtTime(90 + engine * 420, t, 0.2);
    this.wind.gain.gain.setTargetAtTime(wind * 0.3, t, 0.15);
    this.wind.filter.frequency.setTargetAtTime(250 + wind * 900, t, 0.3);
    this.drone.gain.gain.setTargetAtTime(drone * 0.16, t, 1);
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = new OscillatorNode(this.ctx, { type, frequency: f0 });
    const g = new GainNode(this.ctx, { gain: 0 });
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur);
  }

  private hiss(f0: number, f1: number, dur: number, vol: number, delay = 0): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const s = new AudioBufferSourceNode(this.ctx, { buffer: this.noise, loop: true });
    const f = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: f0 });
    const g = new GainNode(this.ctx, { gain: 0 });
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t);
    s.stop(t + dur);
  }

  shot(near = 1) { this.tone('square', 900, 160, 0.11, 0.09 * near); }
  impact() { this.hiss(2600, 300, 0.12, 0.25); }
  hurt() { this.tone('sawtooth', 170, 50, 0.22, 0.28); this.hiss(1500, 120, 0.25, 0.35); }
  boom(near = 1) { this.hiss(900, 40, 1.5, 0.9 * near); this.tone('sine', 90, 25, 0.9, 0.7 * near); }
  click() { this.tone('sine', 1250, 900, 0.05, 0.08); }
  comm() { this.tone('sine', 760, 740, 0.07, 0.09); this.tone('sine', 1010, 990, 0.09, 0.08, 0.08); }
  alarm() { for (let i = 0; i < 3; i++) this.tone('square', 520, 420, 0.16, 0.1, i * 0.22); }
  surge() { this.hiss(200, 5000, 1.1, 0.35); this.tone('sawtooth', 50, 260, 1.1, 0.12); }
  release() { this.hiss(5000, 120, 1.2, 0.4); }
  knock() { this.tone('sine', 95, 42, 0.16, 0.9); this.hiss(380, 80, 0.1, 0.4); }
}
