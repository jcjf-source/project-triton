import type { EngineVoice } from '../sim/hulls';
import { engineMix, laneMix, VOICES, type EngineMix, type EngineState } from './engine-voice';
import { fieldMix, JumpSound } from './jump-sound';

/** All sound is synthesised, so there are no audio files to load. */

export type GunKind = 'tack' | 'longnail' | 'sawtooth' | 'pirate';
export interface Point { x: number; y: number; z: number }

const NPC_VOICES = 3;
/** Most spatial one-shots alive at once. Big fights drop the farthest extras instead of choking the mixer. */
const MAX_SPATIAL = 18;

/** A full engine: hum, turbine whine, exhaust, afterburner, cruise drive and thrusters. */
class EngineSynth {
  readonly out: GainNode;
  private mix: GainNode;
  private top: BiquadFilterNode;
  private ctx: BaseAudioContext;
  private voice: EngineVoice;
  private hum: OscillatorNode;
  private sub: OscillatorNode;
  private humFilter: BiquadFilterNode;
  private humGain: GainNode;
  private whine: OscillatorNode[];
  private whineGain: GainNode;
  private rumbleFilter: BiquadFilterNode;
  private rumbleGain: GainNode;
  private roarFilter: BiquadFilterNode;
  private roarGain: GainNode;
  private crackleGain: GainNode;
  private cruise: OscillatorNode[];
  private cruiseGain: GainNode;
  private shimmerGain: GainNode;
  private chug: OscillatorNode;
  private chugDepth: GainNode;
  private rcsGain: GainNode;
  private nodes: AudioScheduledSourceNode[] = [];

  constructor(ctx: BaseAudioContext, voice: EngineVoice, noise: AudioBuffer, crackle: AudioBuffer, lite = false) {
    this.ctx = ctx;
    this.voice = voice;
    const p = VOICES[voice];
    this.out = new GainNode(ctx, { gain: 1 });
    this.mix = new GainNode(ctx, { gain: 1 });
    this.top = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 20000, Q: 0.5 });
    this.mix.connect(this.top).connect(this.out);
    // Chug: the whole engine pulses through this gain, like a combustion drive.
    const am = new GainNode(ctx, { gain: 1 });
    this.chug = this.osc('sine', 6);
    this.chugDepth = new GainNode(ctx, { gain: 0 });
    this.chug.connect(this.chugDepth).connect(am.gain);
    am.connect(this.mix);

    this.hum = this.osc(p.humType, p.base);
    this.sub = this.osc('sine', p.base / 2);
    this.humFilter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 200, Q: 2.5 });
    this.humGain = new GainNode(ctx, { gain: 0 });
    const shape = new WaveShaperNode(ctx, { curve: driveCurve(p.grit), oversample: '2x' });
    this.hum.connect(this.humFilter);
    this.sub.connect(new GainNode(ctx, { gain: 0.8 })).connect(this.humFilter);
    this.humFilter.connect(shape).connect(this.humGain).connect(am);

    // Two whines a hair apart beat against each other, panned apart for width.
    this.whineGain = new GainNode(ctx, { gain: 0 });
    const whineBand = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 1000, Q: 4 });
    whineBand.connect(this.whineGain).connect(am);
    this.whine = [-1, 1].map((side) => {
      const o = this.osc(p.whineType, 800);
      o.detune.value = side * 7;
      o.connect(new StereoPannerNode(ctx, { pan: lite ? 0 : side * 0.35 })).connect(whineBand);
      return o;
    });
    // Slow wobble on the whine so it never sounds like a test tone.
    const wob = this.osc('sine', 0.37 + Math.random() * 0.2);
    const wobDepth = new GainNode(ctx, { gain: 9 });
    wob.connect(wobDepth);
    for (const o of this.whine) wobDepth.connect(o.detune);

    const rumble = this.loop(noise);
    this.rumbleFilter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 300, Q: 0.7 });
    this.rumbleGain = new GainNode(ctx, { gain: 0 });
    rumble.connect(this.rumbleFilter).connect(this.rumbleGain).connect(am);

    const roar = this.loop(noise, 0.73);
    this.roarFilter = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: p.roarColor, Q: 0.9 });
    this.roarGain = new GainNode(ctx, { gain: 0 });
    roar.connect(this.roarFilter).connect(new WaveShaperNode(ctx, { curve: driveCurve(0.5) })).connect(this.roarGain).connect(this.mix);

    this.crackleGain = new GainNode(ctx, { gain: 0 });
    this.cruiseGain = new GainNode(ctx, { gain: 0 });
    this.shimmerGain = new GainNode(ctx, { gain: 0 });
    this.rcsGain = new GainNode(ctx, { gain: 0 });
    this.cruise = [];
    if (lite) return;

    this.loop(crackle).connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency: 1800 })).connect(this.crackleGain).connect(this.mix);

    // Cruise drive: root, fifth and octave, the fifth panned wide.
    this.cruise = [1, 1.5, 2].map((r, i) => {
      const o = this.osc(i === 1 ? 'triangle' : 'sine', p.cruiseNote * r);
      o.connect(new StereoPannerNode(ctx, { pan: [0, -0.5, 0.5][i] })).connect(this.cruiseGain);
      return o;
    });
    const air = this.loop(noise, 1.31);
    air.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 6000, Q: 1.2 })).connect(new GainNode(ctx, { gain: 0.5 })).connect(this.cruiseGain);
    this.cruiseGain.connect(this.mix);

    [31, 37.3, 44.1].forEach((r, i) => this.osc('sine', p.base * r).connect(new StereoPannerNode(ctx, { pan: i - 1 })).connect(this.shimmerGain));
    this.shimmerGain.connect(this.mix);

    this.loop(noise, 0.41).connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 1700, Q: 0.7 })).connect(this.rcsGain).connect(this.mix);
  }

  private osc(type: OscillatorType, frequency: number): OscillatorNode {
    const o = new OscillatorNode(this.ctx, { type, frequency });
    o.start();
    this.nodes.push(o);
    return o;
  }

  private loop(buffer: AudioBuffer, offset = 0): AudioBufferSourceNode {
    const s = new AudioBufferSourceNode(this.ctx, { buffer, loop: true });
    s.start(0, offset);
    this.nodes.push(s);
    return s;
  }

  /** `pitch` scales every frequency, for doppler on other ships. */
  set(m: EngineMix, pitch = 1, glide = 0.12): void {
    const t = this.ctx.currentTime;
    const to = (param: AudioParam, v: number, k = glide) => param.setTargetAtTime(v, t, k);
    to(this.hum.frequency, m.humFreq * pitch, 0.25);
    to(this.sub.frequency, (m.humFreq / 2) * pitch, 0.25);
    to(this.humFilter.frequency, m.humCutoff, 0.2);
    to(this.humGain.gain, m.humGain);
    for (const o of this.whine) to(o.frequency, m.whineFreq * pitch, 0.3);
    to(this.whineGain.gain, m.whineGain, 0.2);
    to(this.rumbleFilter.frequency, m.rumbleCutoff, 0.2);
    to(this.rumbleGain.gain, m.rumbleGain);
    to(this.roarFilter.frequency, m.roarCutoff, 0.15);
    to(this.roarGain.gain, m.roarGain, 0.08);
    to(this.crackleGain.gain, m.crackleGain, 0.08);
    this.cruise.forEach((o, i) => to(o.frequency, m.cruiseFreq * [1, 1.5, 2][i] * pitch, 0.4));
    to(this.cruiseGain.gain, m.cruiseGain, 0.3);
    to(this.shimmerGain.gain, m.shimmerGain, 0.3);
    to(this.chug.frequency, m.chugRate, 0.3);
    to(this.chugDepth.gain, m.chugDepth, 0.3);
    to(this.rcsGain.gain, m.rcsGain, 0.06);
  }

  /** Cockpit muffling: a gentle high cut on the whole engine. */
  muffle(on: boolean): void {
    this.top.frequency.setTargetAtTime(on ? 1800 : 20000, this.ctx.currentTime, 0.08);
  }

  get kind(): EngineVoice {
    return this.voice;
  }

  stop(): void {
    const t = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(0, t, 0.05);
    for (const n of this.nodes) n.stop(t + 0.4);
    setTimeout(() => this.out.disconnect(), 600);
  }
}

/** Soft clipping curve. drive 0 is a straight line. */
function driveCurve(drive: number): Float32Array<ArrayBuffer> {
  const n = 1024, c = new Float32Array(n), k = 1 + drive * 12;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(k * x) / Math.tanh(k);
  }
  return c;
}

export class Sound {
  private ctx: BaseAudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private verb!: GainNode;
  private noise!: AudioBuffer;
  private crackle!: AudioBuffer;
  private engine: EngineSynth | null = null;
  private jump?: JumpSound;
  /** The player's engine runs through this: open in the chase view, muffled and boomy from the cockpit. */
  private cabin!: BiquadFilterNode;
  private npcEngines: { synth: EngineSynth; panner: PannerNode; id: object | null; closing: number }[] = [];
  private ear: Point = { x: 0, y: 0, z: 0 };
  private spatial = 0;
  private wind!: { filter: BiquadFilterNode; gain: GainNode };
  private drone!: { gain: GainNode };
  private gateHum: { gain: GainNode; sour: OscillatorNode; whisper: GainNode; breath: GainNode } | null = null;
  private engineVoice: EngineVoice = 'turbine';
  muted = false;
  private volume = .7;

  mix(volume: number, muted: boolean) {
    this.volume = volume;
    this.muted = muted;
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : volume * .7, this.ctx.currentTime, .04);
  }

  /**
   * Browsers only allow audio after a click or key press, so call this from one.
   * Pass an OfflineAudioContext to render sounds to a buffer instead.
   */
  start(offline?: BaseAudioContext): void {
    if (this.ctx) return void (this.ctx instanceof AudioContext && this.ctx.resume());
    const ctx = (this.ctx = offline ?? new AudioContext());
    this.master = new GainNode(ctx, { gain: this.muted ? 0 : this.volume * .7 });
    const comp = new DynamicsCompressorNode(ctx, { threshold: -14, knee: 12, ratio: 4, attack: 0.004, release: 0.2 });
    this.master.connect(comp).connect(ctx.destination);

    this.noise = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = this.noise.getChannelData(ch);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    // Sparse pops for the afterburner's crackle.
    this.crackle = ctx.createBuffer(2, ctx.sampleRate * 3, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = this.crackle.getChannelData(ch);
      for (let i = 0; i < d.length; i++) {
        if (Math.random() < 0.0009) {
          const amp = 0.4 + Math.random() * 0.6, len = 20 + Math.floor(Math.random() * 120);
          for (let j = 0; j < len && i + j < d.length; j++) d[i + j] += amp * (Math.random() * 2 - 1) * (1 - j / len);
        }
      }
    }

    // A long dark tail for weapons and explosions. Not realistic in vacuum, but it sells the weight.
    const verb = new ConvolverNode(ctx, { buffer: this.impulse(2.6) });
    this.verb = new GainNode(ctx, { gain: 0.5 });
    this.verb.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 3800 })).connect(verb).connect(this.master);
    this.sfx = new GainNode(ctx, { gain: 1 });
    this.sfx.connect(this.master);
    this.jump = new JumpSound(ctx, this.sfx, this.verb);

    this.cabin = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 20000, Q: 0.7 });
    this.cabin.connect(this.master);
    this.setEngine(this.engineVoice);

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

    this.buildGateHum(ctx);

    for (let i = 0; i < NPC_VOICES; i++) {
      const panner = this.panner();
      panner.connect(this.master);
      this.npcEngines.push({ synth: this.npcSynth('turbine', panner), panner, id: null, closing: 0 });
    }
  }

  /**
   * The note a gate sings when you are near it. A clean fifth while it is healthy. As it sickens the
   * upper note sours into a slow beat and a breathy whisper rises underneath, swelling and falling.
   */
  private buildGateHum(ctx: BaseAudioContext): void {
    const gain = new GainNode(ctx, { gain: 0 });
    const low = new OscillatorNode(ctx, { type: 'sine', frequency: 82.4 });
    const sour = new OscillatorNode(ctx, { type: 'sine', frequency: 123.6 });
    const shine = new OscillatorNode(ctx, { type: 'triangle', frequency: 329.6 });
    const shineGain = new GainNode(ctx, { gain: 0.18 });
    low.connect(gain);
    sour.connect(gain);
    shine.connect(shineGain).connect(gain);
    // The whisper: bandpassed noise, its level breathing on a very slow LFO.
    const src = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true });
    const band = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 1300, Q: 4 });
    const whisper = new GainNode(ctx, { gain: 0 });
    const breath = new GainNode(ctx, { gain: 0 });
    const lfo = new OscillatorNode(ctx, { type: 'sine', frequency: 0.23 });
    lfo.connect(breath).connect(whisper.gain);
    src.connect(band).connect(whisper).connect(gain);
    gain.connect(this.master);
    gain.connect(new GainNode(ctx, { gain: 0.6 })).connect(this.verb);
    for (const o of [low, sour, shine, lfo]) o.start();
    src.start();
    this.gateHum = { gain, sour, whisper, breath };
  }

  /** Call every frame. `near` 0..1 is how close the nearest gate is, `seep` how wrong it is. */
  gate(near: number, seep: number, glide = .4): void {
    if (!this.ctx || !this.gateHum) return;
    const t = this.ctx.currentTime, h = this.gateHum;
    h.gain.gain.setTargetAtTime(near * near * 0.14, t, glide);
    h.sour.frequency.setTargetAtTime(123.6 * (1 - seep * 0.045), t, 2);
    const w = Math.max(0, seep - 0.15) * 0.9;
    h.whisper.gain.setTargetAtTime(w * 0.5, t, 1);
    h.breath.gain.setTargetAtTime(w * 0.5, t, 1);
  }

  enterGate(seep: number) {
    // Silence flight as soon as we commit, before building the destination.
    this.ambience(0, 0, 0);
    this.jump?.enterGate(seep);
    this.gate(.43, seep, .07);
  }

  transit(elapsed: number, length: number, calm: number, seep: number) {
    const field = fieldMix(elapsed, length, calm);
    this.jump?.transit(field);
    this.gate(field.gate, seep, .04);
  }

  arriveGate() { this.jump?.arriveGate(); }
  enterLane() { this.jump?.enterLane(); }
  laneRing(speed: number) { this.jump?.laneRing(speed); }
  leaveLane() { this.jump?.leaveLane(); }

  laneFlight(speed: number, drone: number) {
    this.ambience(null, 0, drone);
    this.engine?.set(laneMix(this.engineVoice, speed));
  }

  /**
   * Somebody talking on an open channel, too broken up to make out. Formant-ish noise bursts in a
   * narrow radio band, with dropouts. `vol` scales it.
   */
  ghostVoice(vol = 1): void {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, 0.45, vol);
    const radio = new BiquadFilterNode(this.ctx, { type: 'bandpass', frequency: 1100, Q: 1.4 });
    radio.connect(b.node);
    let at = b.t + 0.15;
    const syllables = 7 + Math.floor(Math.random() * 6);
    // bus() disconnects after four seconds, so keep the whole message inside that.
    for (let i = 0; i < syllables && at - b.t < 3.2; i++) {
      const len = 0.07 + Math.random() * 0.16;
      const f = 450 + Math.random() * 1400;
      this.burst(radio, at, 'bandpass', f, f * (0.7 + Math.random() * 0.6), len, 1.4, 6, 0.02);
      this.voice(radio, at, 'sawtooth', 95 + Math.random() * 30, 80 + Math.random() * 20, len, 0.05, 0.02);
      // Words, then a gap where the signal drops.
      at += len + (Math.random() < 0.25 ? 0.35 + Math.random() * 0.3 : 0.03 + Math.random() * 0.06);
    }
    this.burst(b.node, b.t, 'highpass', 3000, 2000, at - b.t + 0.2, 0.05, 0.5, 0.05);
  }

  private impulse(seconds: number): AudioBuffer {
    const ctx = this.ctx!, n = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) {
        const t = i / n;
        // Slight pre-delay, then an exponential tail with a few early reflections.
        d[i] = i < 400 ? 0 : (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * (t < 0.03 && Math.random() < 0.02 ? 3 : 1);
      }
    }
    return b;
  }

  private panner(): PannerNode {
    return new PannerNode(this.ctx!, {
      panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 140, maxDistance: 8000, rolloffFactor: 1.1,
    });
  }

  private npcSynth(voice: EngineVoice, out: AudioNode): EngineSynth {
    const s = new EngineSynth(this.ctx!, voice, this.noise, this.crackle, true);
    s.out.connect(out);
    return s;
  }

  /** Swap the player's engine voice, for example after buying a ship. */
  setEngine(voice: EngineVoice): void {
    this.engineVoice = voice;
    if (!this.ctx) return;
    if (this.engine?.kind === voice) return;
    this.engine?.stop();
    this.engine = new EngineSynth(this.ctx, voice, this.noise, this.crackle);
    this.engine.muffle(this.muffle);
    this.engine.out.connect(this.cabin);
  }

  /** Inside the cockpit the engine is felt through the hull: darker, with more weight down low. */
  interior(on: boolean): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.cabin.type = on ? 'lowshelf' : 'lowpass';
    if (on) {
      this.cabin.frequency.setTargetAtTime(220, t, 0.05);
      this.cabin.gain.setTargetAtTime(6, t, 0.05);
    } else {
      this.cabin.frequency.setTargetAtTime(20000, t, 0.05);
      this.cabin.gain.setTargetAtTime(0, t, 0.05);
    }
    // A lowshelf alone keeps the whine; roll the top off on the engine's own output too.
    this.engine?.out.gain.setTargetAtTime(on ? 0.85 : 1, t, 0.05);
    this.muffle = on;
    if (this.engine) this.engine.muffle(on);
  }

  private muffle = false;

  suspend(): void {
    if (this.ctx && this.ctx instanceof AudioContext) void this.ctx.suspend().catch(() => {});
  }

  wake(): void {
    if (this.ctx && this.ctx instanceof AudioContext) void this.ctx.resume().catch(() => {});
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume * .7, this.ctx.currentTime, 0.05);
    return this.muted;
  }

  /**
   * Continuous sounds, each 0..1. Call every frame. `engine` is a rough level for when no
   * detailed flight state is available (menus, the gate tunnel). Pass null if flight() is driving it.
   */
  ambience(engine: number | null, wind: number, drone: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (engine !== null) {
      this.flight({ throttle: engine, speed: engine, boost: false, cruise: 'off', charge: 0, turn: 0, drift: false, alive: engine > 0 });
      this.quietNpcs();
    }
    this.wind.gain.gain.setTargetAtTime(wind * 0.3, t, 0.15);
    this.wind.filter.frequency.setTargetAtTime(250 + wind * 900, t, 0.3);
    this.drone.gain.gain.setTargetAtTime(drone * 0.16, t, 1);
  }

  /** Drive the player's engine from the flight model. Call every frame while flying. */
  flight(state: EngineState): void {
    if (!this.ctx || !this.engine) return;
    this.engine.set(engineMix(this.engineVoice, state));
  }

  /** Place the ears. Call every frame with the camera. */
  listen(pos: Point, forward: Point, up: Point): void {
    this.ear = { x: pos.x, y: pos.y, z: pos.z };
    if (!(this.ctx instanceof AudioContext)) return;
    const l = this.ctx.listener, t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setValueAtTime(pos.x, t);
      l.positionY.setValueAtTime(pos.y, t);
      l.positionZ.setValueAtTime(pos.z, t);
      l.forwardX.setValueAtTime(forward.x, t);
      l.forwardY.setValueAtTime(forward.y, t);
      l.forwardZ.setValueAtTime(forward.z, t);
      l.upX.setValueAtTime(up.x, t);
      l.upY.setValueAtTime(up.y, t);
      l.upZ.setValueAtTime(up.z, t);
    } else {
      l.setPosition(pos.x, pos.y, pos.z);
      l.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
    }
  }

  /**
   * Engines of nearby ships, nearest first. Each gets a spatial voice with doppler.
   * `id` is any stable object for the ship, so a voice stays with the same ship.
   */
  traffic(ships: { id: object; voice: EngineVoice; pos: Point; vel: Point; throttle: number; boost: boolean }[], ear: Point, earVel: Point): void {
    if (!this.ctx) return;
    const near = ships.slice(0, NPC_VOICES);
    const free = this.npcEngines.filter((v) => !near.some((s) => s.id === v.id));
    for (const s of near) {
      let v = this.npcEngines.find((e) => e.id === s.id);
      if (!v) {
        v = free.shift()!;
        v.id = s.id;
        v.closing = 0;
        if (v.synth.kind !== s.voice) {
          v.synth.stop();
          v.synth = this.npcSynth(s.voice, v.panner);
        }
      }
      this.place(v.panner, s.pos);
      // Doppler with a slowed-down speed of sound, so fly-bys are audible at game speeds.
      const dx = s.pos.x - ear.x, dy = s.pos.y - ear.y, dz = s.pos.z - ear.z;
      const d = Math.hypot(dx, dy, dz) || 1;
      const closing = ((earVel.x - s.vel.x) * dx + (earVel.y - s.vel.y) * dy + (earVel.z - s.vel.z) * dz) / d;
      const pitch = Math.min(1.6, Math.max(0.6, 1500 / (1500 - closing)));
      // A close pass at speed gets a whoosh the moment it stops closing and starts receding.
      if (v.closing > 90 && closing <= 0 && d < 220) this.whoosh(s.pos, Math.min(1, v.closing / 400));
      v.closing = closing;
      const mix = engineMix(s.voice, { throttle: s.throttle, speed: s.throttle, boost: s.boost, cruise: 'off', charge: 0, turn: 0, drift: false, alive: true });
      // Other ships are mostly whine and roar at a distance; scale them so the player's own engine stays on top.
      for (const k of ['humGain', 'whineGain', 'rumbleGain', 'roarGain'] as const) mix[k] *= 2.2;
      v.synth.set(mix, pitch, 0.08);
    }
    for (const v of free) {
      v.id = null;
      v.synth.set(engineMix(v.synth.kind, { throttle: 0, speed: 0, boost: false, cruise: 'off', charge: 0, turn: 0, drift: false, alive: false }));
    }
  }

  private quietNpcs(): void {
    for (const v of this.npcEngines) {
      v.id = null;
      v.synth.set(engineMix(v.synth.kind, { throttle: 0, speed: 0, boost: false, cruise: 'off', charge: 0, turn: 0, drift: false, alive: false }));
    }
  }

  private place(p: PannerNode, at: Point): void {
    const t = this.ctx!.currentTime;
    if (p.positionX) {
      p.positionX.setTargetAtTime(at.x, t, 0.02);
      p.positionY.setTargetAtTime(at.y, t, 0.02);
      p.positionZ.setTargetAtTime(at.z, t, 0.02);
    } else p.setPosition(at.x, at.y, at.z);
  }

  // ---------------------------------------------------------------- one-shot building blocks

  /** Where a one-shot goes: straight out (optionally panned), or into 3D space at a point. */
  /**
   * Whether a sound at `at` is worth playing: close enough to hear, and room in the mix.
   * Reserves a spatial slot for about as long as a shot rings.
   */
  private room(at: Point, range: number, hold = 1.2): boolean {
    const d = Math.hypot(at.x - this.ear.x, at.y - this.ear.y, at.z - this.ear.z);
    if (d > range || this.spatial >= MAX_SPATIAL) return false;
    this.spatial++;
    setTimeout(() => this.spatial--, hold * 1000);
    return true;
  }

  private bus(at?: Point, pan = 0, verb = 0.15, vol = 1): { node: AudioNode; t: number } {
    const ctx = this.ctx!;
    const g = new GainNode(ctx, { gain: vol });
    if (at) {
      const p = this.panner();
      this.place(p, at);
      g.connect(p).connect(this.sfx);
    } else if (pan) g.connect(new StereoPannerNode(ctx, { pan })).connect(this.sfx);
    else g.connect(this.sfx);
    if (verb) g.connect(new GainNode(ctx, { gain: verb })).connect(this.verb);
    // Disconnect once it has rung out so finished sounds do not pile up.
    setTimeout(() => g.disconnect(), 4000);
    return { node: g, t: ctx.currentTime + 0.005 };
  }

  private env(gain: AudioParam, t: number, peak: number, attack: number, dur: number): void {
    gain.setValueAtTime(0.0001, t);
    gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  private voice(out: AudioNode, t: number, type: OscillatorType, f0: number, f1: number, dur: number, vol: number, attack = 0.002): OscillatorNode {
    const ctx = this.ctx!;
    const o = new OscillatorNode(ctx, { type, frequency: f0 });
    const g = new GainNode(ctx, { gain: 0 });
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this.env(g.gain, t, vol, attack, dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  private burst(out: AudioNode, t: number, type: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, q = 0.8, attack = 0.002): void {
    const ctx = this.ctx!;
    const s = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true });
    const f = new BiquadFilterNode(ctx, { type, frequency: f0, Q: q });
    const g = new GainNode(ctx, { gain: 0 });
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this.env(g.gain, t, vol, attack, dur);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0): void {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, 0);
    this.voice(b.node, b.t + delay, type, f0, f1, dur, vol);
  }

  private hiss(f0: number, f1: number, dur: number, vol: number, delay = 0): void {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, 0);
    this.burst(b.node, b.t + delay, 'lowpass', f0, f1, dur, vol);
  }

  // ---------------------------------------------------------------- weapons

  /**
   * One shot. `side` pans the player's own guns left or right; `at` puts someone else's gun in 3D.
   * `vol` scales the whole thing.
   */
  fire(kind: GunKind, opts: { side?: number; at?: Point; vol?: number; pitch?: number } = {}): void {
    if (!this.ctx) return;
    if (opts.at && !this.room(opts.at, 3200)) return;
    const v = opts.vol ?? 1, j = (opts.pitch ?? 1) * (1 + (Math.random() - 0.5) * 0.06);
    const pan = (opts.side ?? 0) * 0.25;
    if (kind === 'tack') {
      // Pulse laser: a bright square-wave chirp over a hard click.
      const b = this.bus(opts.at, pan, 0.12, v);
      const f = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: 7000, Q: 3 });
      f.frequency.setValueAtTime(7000, b.t);
      f.frequency.exponentialRampToValueAtTime(900, b.t + 0.1);
      f.connect(b.node);
      this.voice(f, b.t, 'square', 1700 * j, 240 * j, 0.1, 0.17);
      this.voice(f, b.t, 'sawtooth', 2550 * j, 330 * j, 0.08, 0.1);
      this.burst(b.node, b.t, 'highpass', 5000, 3000, 0.018, 0.2);
      this.voice(b.node, b.t, 'sine', 180, 70, 0.05, 0.2);
    } else if (kind === 'longnail') {
      // Mass driver: an FM zap with a sharp crack and a thump you feel in the stick.
      const b = this.bus(opts.at, pan, 0.18, v);
      const ctx = this.ctx;
      const car = new OscillatorNode(ctx, { type: 'sine', frequency: 560 * j });
      const mod = new OscillatorNode(ctx, { type: 'sine', frequency: 560 * j * 3.5 });
      const idx = new GainNode(ctx, { gain: 0 });
      const g = new GainNode(ctx, { gain: 0 });
      car.frequency.setValueAtTime(560 * j, b.t);
      car.frequency.exponentialRampToValueAtTime(150 * j, b.t + 0.15);
      mod.frequency.setValueAtTime(1960 * j, b.t);
      mod.frequency.exponentialRampToValueAtTime(525 * j, b.t + 0.15);
      idx.gain.setValueAtTime(1400, b.t);
      idx.gain.exponentialRampToValueAtTime(10, b.t + 0.12);
      this.env(g.gain, b.t, 0.2, 0.002, 0.17);
      mod.connect(idx).connect(car.frequency);
      car.connect(g).connect(b.node);
      for (const o of [car, mod]) { o.start(b.t); o.stop(b.t + 0.25); }
      this.burst(b.node, b.t, 'bandpass', 3200, 1800, 0.035, 0.35, 1.2);
      this.voice(b.node, b.t, 'sine', 150, 52, 0.09, 0.32);
    } else if (kind === 'sawtooth') {
      // Autocannon: a distorted saw blast, a pressure wave, a sub kick and the autoloader racking.
      const b = this.bus(opts.at, pan, 0.32, v * 0.5);
      const ctx = this.ctx;
      const f = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 3400, Q: 1.5 });
      f.frequency.setValueAtTime(3400, b.t);
      f.frequency.exponentialRampToValueAtTime(170, b.t + 0.3);
      const sh = new WaveShaperNode(ctx, { curve: driveCurve(0.8) });
      f.connect(sh).connect(b.node);
      this.voice(f, b.t, 'sawtooth', 190 * j, 38 * j, 0.34, 0.3);
      this.voice(f, b.t, 'sawtooth', 197 * j, 40 * j, 0.3, 0.2);
      this.burst(b.node, b.t, 'lowpass', 5200, 260, 0.26, 0.42);
      this.voice(b.node, b.t, 'sine', 78, 27, 0.42, 0.62);
      this.voice(b.node, b.t + 0.085, 'square', 2300, 1900, 0.012, 0.045);
      this.burst(b.node, b.t + 0.09, 'bandpass', 3500, 3000, 0.02, 0.07, 4);
    } else {
      // Pirate blaster: two sour, detuned saws through a nasal filter. Cheap and nasty on purpose.
      const b = this.bus(opts.at, pan, 0.15, v);
      const f = new BiquadFilterNode(this.ctx, { type: 'bandpass', frequency: 1300, Q: 2.5 });
      f.connect(b.node);
      this.voice(f, b.t, 'sawtooth', 760 * j, 120 * j, 0.14, 0.2);
      this.voice(f, b.t, 'sawtooth', 781 * j, 116 * j, 0.14, 0.16);
      this.burst(b.node, b.t, 'bandpass', 2600, 900, 0.05, 0.22, 1.5);
    }
  }

  /** Kept for callers that only know how close a shot is. */
  shot(near = 1) { this.fire('pirate', { vol: near }); }

  /** Out of energy: the trigger clicks and nothing happens. */
  dry() { if (this.ctx) { const b = this.bus(undefined, 0, 0, 0.6); this.voice(b.node, b.t, 'square', 3200, 2600, 0.015, 0.05); } }

  /** Your shot landed. Shields ring, hulls clank. */
  impact(shield = true, at?: Point) {
    if (!this.ctx) return;
    if (at && !this.room(at, 3200, 0.4)) return;
    const b = this.bus(at, 0, 0.25, at ? 2.5 : 0.8);
    if (shield) {
      this.voice(b.node, b.t, 'sine', 2300, 1500, 0.28, 0.07);
      this.voice(b.node, b.t, 'sine', 3460, 2210, 0.22, 0.04);
      this.burst(b.node, b.t, 'bandpass', 5200, 3800, 0.18, 0.12, 6);
    } else {
      for (const [r, g] of [[1, 0.14], [2.76, 0.08], [5.4, 0.05], [8.93, 0.03]]) this.voice(b.node, b.t, 'sine', 330 * r, 320 * r, 0.32 / Math.sqrt(r), g);
      this.burst(b.node, b.t, 'lowpass', 2400, 220, 0.11, 0.3);
    }
  }

  /** The player took a hit. */
  hurt(shield = false) {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, 0.2);
    if (shield) {
      this.burst(b.node, b.t, 'bandpass', 3000, 700, 0.3, 0.3, 3);
      this.voice(b.node, b.t, 'sawtooth', 420, 90, 0.2, 0.1);
      this.voice(b.node, b.t, 'sine', 110, 50, 0.18, 0.4);
    } else {
      this.voice(b.node, b.t, 'sawtooth', 170, 50, 0.22, 0.28);
      this.burst(b.node, b.t, 'lowpass', 1500, 120, 0.25, 0.4);
      for (const [r, g] of [[1, 0.2], [2.4, 0.1], [4.1, 0.06]]) this.voice(b.node, b.t, 'sine', 140 * r, 120 * r, 0.6, g);
    }
  }

  /** A ship blows up. `at` places it in space; otherwise `near` is a plain volume. */
  boom(near = 1, at?: Point) {
    if (!this.ctx) return;
    const b = this.bus(at, 0, 0.55, at ? 6 : near);
    this.burst(b.node, b.t, 'highpass', 2200, 900, 0.07, 0.8);
    this.burst(b.node, b.t, 'lowpass', 1400, 50, 1.9, 0.95, 0.9, 0.01);
    this.voice(b.node, b.t, 'sine', 62, 18, 1.3, 0.9, 0.004);
    this.voice(b.node, b.t, 'triangle', 120, 30, 0.6, 0.3);
    // Debris: a scatter of small pops that thins out.
    for (let i = 0; i < 16; i++) {
      const d = 0.12 + Math.pow(Math.random(), 1.6) * 1.6;
      const f = 900 + Math.random() * 3500;
      this.burst(b.node, b.t + d, 'bandpass', f, f * 0.7, 0.02 + Math.random() * 0.05, 0.22 * (1 - d / 2), 3);
    }
  }

  /** Missile seeker tone while acquiring: a short pip. Call faster as the lock firms up. */
  lockTick() {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, 0, 0.7);
    this.voice(b.node, b.t, 'sine', 1760, 1760, 0.04, 0.09, 0.003);
  }

  /** Missile lock achieved: a steady high tone. */
  lockSolid() {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, 0, 0.7);
    this.voice(b.node, b.t, 'sine', 2093, 2093, 0.35, 0.1, 0.005);
    this.voice(b.node, b.t, 'sine', 1046, 1046, 0.35, 0.05, 0.005);
  }

  /** Missile away: ignition crack, then a rocket roar that pulls away. `at` places someone else's launch. */
  missileLaunch(at?: Point) {
    if (!this.ctx || (at && !this.room(at, 3500, 2))) return;
    const b = this.bus(at, 0, 0.3, at ? 3 : 1);
    this.burst(b.node, b.t, 'highpass', 2500, 1200, 0.05, 0.5);
    this.burst(b.node, b.t + 0.02, 'bandpass', 900, 2600, 1.6, 0.45, 0.8, 0.08);
    this.voice(b.node, b.t, 'sawtooth', 70, 140, 1.4, 0.12, 0.05);
  }

  /** A missile is tracking you: urgent, rising triple beeps. Call every half second or so. */
  missileWarn() {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, 0, 0.9);
    for (let i = 0; i < 3; i++) this.voice(b.node, b.t + i * 0.08, 'square', 1500 + i * 180, 1500 + i * 180, 0.05, 0.08, 0.003);
  }

  /** Flares out: pops and a fizzing hiss. */
  flare() {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, 0.25);
    for (let i = 0; i < 4; i++) {
      this.burst(b.node, b.t + i * 0.07, 'bandpass', 1800, 1200, 0.04, 0.4, 2);
      this.voice(b.node, b.t + i * 0.07, 'sine', 160, 70, 0.08, 0.3);
    }
    this.burst(b.node, b.t + 0.05, 'highpass', 5000, 3000, 1.2, 0.12, 0.7, 0.1);
  }

  /** Another ship tears past close by. */
  whoosh(at: Point, strength: number) {
    if (!this.ctx || !this.room(at, 600, 1)) return;
    const b = this.bus(at, 0, 0.2, 1.2 + strength * 1.6);
    this.burst(b.node, b.t, 'bandpass', 3200, 380, 0.7, 0.5, 1.4, 0.12);
    this.voice(b.node, b.t, 'sine', 110, 45, 0.6, 0.3, 0.1);
  }

  /** Afterburner lights. */
  ignite() {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, 0.2);
    this.burst(b.node, b.t, 'bandpass', 260, 1900, 0.32, 0.4, 1.2, 0.03);
    this.voice(b.node, b.t, 'sine', 55, 110, 0.3, 0.35, 0.02);
  }

  click() { this.tone('sine', 1250, 900, 0.05, 0.08); }
  comm() { this.tone('sine', 760, 740, 0.07, 0.09); this.tone('sine', 1010, 990, 0.09, 0.08, 0.08); }
  alarm() { for (let i = 0; i < 3; i++) this.tone('square', 520, 420, 0.16, 0.1, i * 0.22); }
  surge() { this.hiss(200, 5000, 1.1, 0.35); this.tone('sawtooth', 50, 260, 1.1, 0.12); }
  release() { this.hiss(5000, 120, 1.2, 0.4); }
  knock() { this.tone('sine', 95, 42, 0.16, 0.9); this.hiss(380, 80, 0.1, 0.4); }

  /** Your shield just gave out: a falling electrical whine and a crackle. */
  shieldDown() {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, 0.3);
    this.voice(b.node, b.t, 'sawtooth', 1800, 90, 0.7, 0.12);
    this.voice(b.node, b.t, 'square', 1210, 60, 0.6, 0.05);
    this.burst(b.node, b.t, 'bandpass', 6000, 400, 0.5, 0.25, 2);
  }

  /** Shield back online after collapsing: a rising, glassy sweep. */
  shieldUp() {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, 0.3, 0.8);
    this.voice(b.node, b.t, 'sine', 300, 1400, 0.5, 0.08, 0.15);
    this.voice(b.node, b.t + 0.05, 'triangle', 450, 2100, 0.45, 0.04, 0.15);
    this.burst(b.node, b.t, 'bandpass', 1500, 7000, 0.5, 0.06, 4, 0.2);
  }

  /** Hull critical: a two-tone cockpit klaxon. Call every second or two while it applies. */
  warning() {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, 0, 0.8);
    this.voice(b.node, b.t, 'triangle', 880, 880, 0.12, 0.3, 0.005);
    this.voice(b.node, b.t + 0.15, 'triangle', 660, 660, 0.16, 0.3, 0.005);
  }

  /** Target lock: three rising pips, sharper for a hostile. */
  lock(hostile = true) {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, 0, 0.7);
    const base = hostile ? 1320 : 990;
    for (let i = 0; i < 3; i++) this.voice(b.node, b.t + i * 0.045, hostile ? 'square' : 'sine', base * (1 + i * 0.12), base * (1 + i * 0.12), 0.035, 0.14);
  }

  /** Docking clamps: a heavy clunk, a ratchet and air hiss. Undocking runs it backwards-ish. */
  clamp(undock = false) {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, 0.35);
    const t = b.t + (undock ? 0.25 : 0);
    this.voice(b.node, t, 'sine', 70, 35, 0.35, 0.7, 0.003);
    for (const [r, g] of [[1, 0.1], [2.3, 0.06], [3.9, 0.04]]) this.voice(b.node, t, 'sine', 190 * r, 185 * r, 0.4, g);
    for (let i = 0; i < 5; i++) this.burst(b.node, b.t + (undock ? 0 : 0.3) + i * 0.05, 'bandpass', 2500, 2200, 0.02, 0.12, 5);
    this.burst(b.node, b.t + (undock ? 0 : 0.5), 'highpass', 3000, 6000, 0.6, 0.12, 0.7, 0.05);
  }

  /** Scraped or rammed something. `strength` 0..1. */
  bump(strength: number) {
    if (!this.ctx) return;
    const k = Math.min(1, Math.max(0.1, strength));
    const b = this.bus(undefined, 0, 0.3, k);
    this.voice(b.node, b.t, 'sine', 85, 30, 0.4, 0.9, 0.003);
    for (const [r, g] of [[1, 0.16], [1.73, 0.1], [3.1, 0.07], [4.7, 0.05]]) this.voice(b.node, b.t, 'sine', 120 * r, 110 * r, 0.7 / Math.sqrt(r), g);
    this.burst(b.node, b.t, 'lowpass', 1800, 120, 0.35, 0.5);
  }

  /** Cruise drive locks in after charging. */
  engage() {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, 0.4);
    this.voice(b.node, b.t, 'sine', 90, 45, 0.7, 0.5, 0.01);
    this.burst(b.node, b.t, 'lowpass', 4000, 200, 0.6, 0.3);
    const n = VOICES[this.engineVoice].cruiseNote;
    [1, 1.5, 2, 3].forEach((r, i) => this.voice(b.node, b.t + i * 0.03, 'triangle', n * r, n * r, 0.9, 0.05));
  }
}
