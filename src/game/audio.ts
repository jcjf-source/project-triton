import type { EngineVoice } from '../sim/hulls';
import type { SiteKind } from '../sim/exploration';
import { engineMix, laneMix, VOICES, type EngineMix, type EngineState } from './engine-voice';
import { fieldMix, JumpSound } from './jump-sound';
import { crackle, noise } from './sound-samples';
import { PanelSound, type PanelCue } from './panel-sound';
import { AfterburnerSound } from './afterburner-sound';
import { motorBuffer, prepareMotor } from './motor';
import { checkpointPitch, signalPitch, Score, type ScoreScene } from './score';
import { WeaponSound, type GunKind } from './weapon-sound';

export type { GunKind } from './weapon-sound';

/** All sound is synthesised, so there are no audio files to load. */

export interface Point { x: number; y: number; z: number }

const NPC_VOICES = 3;
/** Most spatial one-shots alive at once. Big fights drop the farthest extras instead of choking the mixer. */
const MAX_SPATIAL = 18;

// A target keeps gliding on the audio thread until it is changed. Only use
// this helper for continuous parameters that have no other automation.
const targets = new WeakMap<AudioParam, { value: number; glide: number }>();
function follow(param: AudioParam, value: number, t: number, glide: number) {
  const last = targets.get(param);
  if (last) {
    if (last.glide === glide && Math.abs(last.value - value) <= Math.abs(value) * .0001) return;
    last.value = value;
    last.glide = glide;
  } else targets.set(param, { value, glide });
  param.setTargetAtTime(value, t, glide);
}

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
  private motor?: AudioBufferSourceNode;
  private motorGain?: GainNode;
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
    this.roarFilter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 200, Q: .9 });
    this.roarGain = new GainNode(ctx, { gain: 0 });
    roar.connect(this.roarFilter).connect(new WaveShaperNode(ctx, { curve: driveCurve(.22) })).connect(this.roarGain).connect(am);

    this.crackleGain = new GainNode(ctx, { gain: 0 });
    this.cruiseGain = new GainNode(ctx, { gain: 0 });
    this.shimmerGain = new GainNode(ctx, { gain: 0 });
    this.rcsGain = new GainNode(ctx, { gain: 0 });
    this.cruise = [];
    if (lite) return;

    this.motor = this.loop(motorBuffer(voice));
    this.motorGain = new GainNode(ctx, { gain: 0 });
    this.motor.connect(this.motorGain).connect(am);

    this.loop(crackle).connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency: 1800 })).connect(this.crackleGain).connect(this.mix);

    // Cruise stays tonal. Slight detuning gives the coils a slow beat.
    this.cruise = [1, 1.5, 2].map((r, i) => {
      const o = this.osc('sine', p.cruiseNote * r * .24);
      o.detune.value = [0, -6, 9][i];
      o.connect(new GainNode(ctx, { gain: [1, .61, .35][i] }))
        .connect(new StereoPannerNode(ctx, { pan: [0, -.5, .5][i] })).connect(this.cruiseGain);
      return o;
    });
    this.cruiseGain.connect(this.mix);

    [31, 37.3, 44.1].forEach((r, i) => this.osc('sine', p.base * r).connect(new StereoPannerNode(ctx, { pan: i - 1 })).connect(this.shimmerGain));
    this.shimmerGain.connect(this.mix);

    this.loop(noise, 0.41).connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 410, Q: 1.5 })).connect(this.rcsGain).connect(this.mix);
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
    const to = (param: AudioParam, v: number, k = glide) => follow(param, v, t, k);
    to(this.hum.frequency, m.humFreq * pitch, 0.25);
    to(this.sub.frequency, (m.humFreq / 2) * pitch, 0.25);
    to(this.humFilter.frequency, m.humCutoff, 0.2);
    const normal = !!this.motor && m.motorGain > 0;
    if (this.motor && this.motorGain) {
      to(this.motor.playbackRate, m.motorRate, .29);
      to(this.motorGain.gain, m.motorGain);
    }
    to(this.humGain.gain, m.humGain * (normal ? .26 : 1));
    for (const o of this.whine) to(o.frequency, m.whineFreq * pitch, 0.3);
    to(this.whineGain.gain, m.whineGain * (normal ? .42 : 1), 0.2);
    to(this.rumbleFilter.frequency, m.rumbleCutoff, 0.2);
    to(this.rumbleGain.gain, m.rumbleGain);
    to(this.roarFilter.frequency, m.roarCutoff, 0.15);
    to(this.roarGain.gain, m.roarGain, 0.08);
    to(this.crackleGain.gain, m.crackleGain, 0.08);
    this.cruise.forEach((o, i) => to(o.frequency, m.cruiseFreq * [1, 1.5, 2][i] * pitch, 0.4));
    to(this.cruiseGain.gain, m.cruiseGain, 0.3);
    to(this.shimmerGain.gain, m.shimmerGain * (normal ? .3 : 1), 0.3);
    to(this.chug.frequency, m.chugRate, 0.3);
    to(this.chugDepth.gain, m.chugDepth * (normal ? .53 : 1), 0.3);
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

/** Catch coincident muzzle flashes and explosions that get through during
 * the compressor's attack. Unity slope up to .7, then a smooth ceiling. */
function peakCurve(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1) * 2 - 1) * 2;
    curve[i] = Math.abs(x) <= .7 ? x : Math.sign(x) * (.7 + .23 * Math.tanh((Math.abs(x) - .7) / .23));
  }
  return curve;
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
  private weapons!: WeaponSound;
  private panel!: PanelSound;
  private burner!: AfterburnerSound;
  /** The player's engine runs through this: open in the chase view, muffled and boomy from the cockpit. */
  private cabin!: BiquadFilterNode;
  private npcEngines: { synth: EngineSynth; panner: PannerNode; id: object | null; closing: number }[] = [];
  private ear: Point = { x: 0, y: 0, z: 0 };
  private spatial = 0;
  private drive: EngineState['cruise'] | 'lane' = 'off';
  private drone!: { gain: GainNode };
  private gateHum: { gain: GainNode; sour: OscillatorNode; whisper: GainNode; breath: GainNode } | null = null;
  private engineVoice: EngineVoice = 'turbine';
  muted = false;
  private volume = .7;
  private music = .45;
  private track?: Score;

  mix(volume: number, muted: boolean, music = this.music) {
    this.volume = volume;
    this.muted = muted;
    this.music = music;
    this.track?.volume(music);
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : volume * .7, this.ctx.currentTime, .04);
  }

  score(system: string, scene: ScoreScene) {
    if (!this.ctx) return;
    if (scene === 'silent' || this.muted || !this.music || !this.volume) {
      this.track?.tick(system, 'silent');
      return;
    }
    this.track ??= new Score(this.ctx, this.master, this.verb, this.music);
    this.track.tick(system, scene);
  }

  park(seep: number) {
    this.drive = 'off';
    this.ambience(0, seep * .6);
    this.gate(0, 0);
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
    this.master.connect(comp).connect(new GainNode(ctx, { gain: .5 }))
      .connect(new WaveShaperNode(ctx, { curve: peakCurve() })).connect(ctx.destination);

    this.noise = noise();
    this.crackle = crackle();

    // A long dark tail for weapons and explosions. Not realistic in vacuum, but it sells the weight.
    const verb = new ConvolverNode(ctx, { buffer: this.impulse(2.6) });
    this.verb = new GainNode(ctx, { gain: 0.5 });
    this.verb.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 3800 })).connect(verb).connect(this.master);
    this.sfx = new GainNode(ctx, { gain: 1 });
    this.sfx.connect(this.master);
    this.jump = new JumpSound(ctx, this.sfx, this.verb);
    this.weapons = new WeaponSound(ctx);
    this.panel = new PanelSound(ctx);
    this.burner = new AfterburnerSound(ctx);

    this.cabin = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 20000, Q: 0.7 });
    this.cabin.connect(this.master);
    this.setEngine(this.engineVoice);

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
    follow(h.gain.gain, near * near * 0.14, t, glide);
    follow(h.sour.frequency, 123.6 * (1 - seep * 0.045), t, 2);
    const w = Math.max(0, seep - 0.15) * 0.9;
    follow(h.whisper.gain, w * 0.5, t, 1);
    follow(h.breath.gain, w * 0.5, t, 1);
  }

  enterGate(seep: number) {
    // Silence flight as soon as we commit, before building the destination.
    this.drive = 'off';
    this.ambience(0, 0);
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
    this.drive = 'lane';
    this.burner?.stop();
    this.ambience(null, drone);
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
      for (let i = 400; i < n; i++) {
        const t = i / n, v = 1 - t;
        // Slight pre-delay, then an exponential tail with a few early reflections.
        d[i] = (Math.random() * 2 - 1) * v * v * v * (.8 + .2 * v) * (t < 0.03 && Math.random() < 0.02 ? 3 : 1);
      }
    }
    return b;
  }

  private panner(at?: Point): PannerNode {
    return new PannerNode(this.ctx!, {
      positionX: at?.x, positionY: at?.y, positionZ: at?.z,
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
    if (!this.ctx) return prepareMotor(voice);
    if (this.engine?.kind === voice) return;
    this.burner.stop();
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
  ambience(engine: number | null, drone: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (engine !== null) {
      this.burner.stop();
      // A silent pause must not re-trigger cruise lock on resume.
      if (engine > 0) this.drive = 'off';
      this.engine?.set(engineMix(this.engineVoice, {
        throttle: engine, speed: engine, boost: false, cruise: 'off', charge: 0, turn: 0, drift: false, alive: engine > 0,
      }));
      this.quietNpcs();
    }
    follow(this.drone.gain.gain, drone * 0.16, t, 1);
  }

  /** Drive the player's engine from the flight model. Call every frame while flying. */
  flight(state: EngineState): void {
    if (!this.ctx || !this.engine) return;
    if (state.boost && state.cruise === 'off' && state.alive && !state.drift) {
      if (!this.burner.lit) {
        const attack = this.bus(undefined, 0, .36);
        this.burner.ignite(attack.node, attack.t, this.engineVoice);
      }
    } else if (this.burner.lit) {
      if (state.alive && state.cruise === 'off') this.burner.stop(this.bus(undefined, 0, .23).node, this.engineVoice);
      else this.burner.stop();
    }
    // Listen to the drive itself, so touch, keyboard and autopilot agree.
    if (state.alive && state.cruise !== this.drive) {
      if (state.cruise === 'on') this.jump?.cruiseLock(VOICES[this.engineVoice].cruiseNote);
      else if (this.drive === 'on') this.jump?.cruiseRelease();
    }
    this.drive = state.alive ? state.cruise : 'off';
    this.engine.set(engineMix(this.engineVoice, state));
  }

  /** Place the ears. Call every frame with the camera. */
  listen(pos: Point, forward: Point, up: Point): void {
    this.ear = { x: pos.x, y: pos.y, z: pos.z };
    if (!this.ctx) return;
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
    if (!ships.length) return this.quietNpcs();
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
      const inField = this.drive !== 'off';
      if (!inField && v.closing > 90 && closing <= 0 && d < 220) this.whoosh(s.pos, Math.min(1, v.closing / 400));
      v.closing = closing;
      // Hear only the Doppler-shifted engine core through the cruise field.
      const mix = engineMix(s.voice, { throttle: s.throttle, speed: s.throttle, boost: s.boost, cruise: inField ? 'on' : 'off', charge: 0, turn: 0, drift: false, alive: true });
      // Keep nearby traffic behind the player's engine even at closest approach.
      mix.humGain *= .84;
      mix.roarGain *= .74;
      v.synth.set(mix, pitch, 0.08);
    }
    this.quietNpcs(free);
  }

  private quietNpcs(voices = this.npcEngines): void {
    for (const v of voices) {
      if (v.id === null) continue;
      v.id = null;
      v.synth.set(engineMix(v.synth.kind, { throttle: 0, speed: 0, boost: false, cruise: 'off', charge: 0, turn: 0, drift: false, alive: false }));
    }
  }

  private place(p: PannerNode, at: Point): void {
    const t = this.ctx!.currentTime;
    if (p.positionX) {
      follow(p.positionX, at.x, t, 0.02);
      follow(p.positionY, at.y, t, 0.02);
      follow(p.positionZ, at.z, t, 0.02);
    } else p.setPosition(at.x, at.y, at.z);
  }

  // ---------------------------------------------------------------- one-shot building blocks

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
    // Position the attack immediately. Both the direct sound and its tail
    // need the same distance falloff or faraway shots fill the cockpit.
    const output = at ? g.connect(this.panner(at))
      : pan ? g.connect(new StereoPannerNode(ctx, { pan })) : g;
    output.connect(this.sfx);
    if (verb) output.connect(new GainNode(ctx, { gain: verb })).connect(this.verb);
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
   * `delay` schedules a lab burst on the audio clock, in seconds.
   */
  fire(kind: GunKind, opts: { side?: number; at?: Point; vol?: number; pitch?: number; delay?: number } = {}): void {
    if (!this.ctx) return;
    if (opts.at && !this.room(opts.at, 3200)) return;
    const b = this.bus(opts.at, (opts.side ?? 0) * .28, .54, opts.vol ?? 1);
    this.weapons.fire(b.node, b.t + (opts.delay ?? 0), kind, opts.pitch ?? 1);
  }

  /** Kept for callers that only know how close a shot is. */
  shot(near = 1) { this.fire('pirate', { vol: near }); }

  /** Out of energy: the trigger clicks and nothing happens. */
  dry() {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, .13);
    this.weapons.dry(b.node, b.t);
  }

  /** Your shot landed. Shields ring, hulls clank. */
  impact(shield = true, at?: Point) {
    if (!this.ctx) return;
    if (at && !this.room(at, 3200, 0.4)) return;
    const b = this.bus(at, 0, .38, at ? .47 : .36);
    this.weapons.impact(b.node, b.t, shield, false);
  }

  /** Inside the struck ship, feel a slower, heavier shock through the frame. */
  hurt(shield = false) {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, .63, .63);
    this.weapons.impact(b.node, b.t, shield, true);
  }

  /** A ship or warhead blows up. Scale the blast before distance falloff. */
  boom(near = 1, at?: Point) {
    if (!this.ctx) return;
    const b = this.bus(at, 0, .72, Math.sqrt(near));
    this.weapons.detonate(b.node, b.t);
    this.burst(b.node, b.t, 'highpass', 2200, 900, .09, .46);
    this.burst(b.node, b.t, 'lowpass', 1650, 50, 1.9, .72, .9, .01);
    this.voice(b.node, b.t, 'sine', 62, 18, 1.6, .58, .006);
    // Debris rattles as the blast dies away.
    for (let i = 0; i < 7; i++) {
      const d = 0.12 + Math.pow(Math.random(), 1.6) * 1.6;
      const f = 900 + Math.random() * 3500;
      this.burst(b.node, b.t + d, 'bandpass', f, f * 0.7, .07 + Math.random() * .12, .18 * (1 - d / 2), 2);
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
    const b = this.bus(at, 0, .48);
    this.weapons.launch(b.node, b.t);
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
    const b = this.bus(at, 0, .32, .46 + strength * .75);
    this.burst(b.node, b.t, 'lowpass', 740, 180, .68, .63, 1.4, .08);
    this.voice(b.node, b.t, 'triangle', 290, 73, .75, .22, .063);
    this.voice(b.node, b.t, 'sine', 112, 34, .82, .39, .089);
  }

  click(cue: PanelCue = 'select') {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, cue === 'select' ? .045 : .21);
    this.panel.press(b.node, b.t, cue);
  }

  comm() {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, .15);
    this.panel.comm(b.node, b.t);
  }

  alarm() {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, .29);
    this.panel.alert(b.node, b.t);
  }

  scanPulse(found = 0) {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, .73);
    this.panel.pulse(b.node, b.t, found);
  }

  discovery(kind: SiteKind, system: string) {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, .71);
    this.panel.discovery(b.node, b.t, kind, signalPitch(system));
  }

  checkpoint(system: string, index: number, finish: boolean) {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, .33);
    this.panel.checkpoint(b.node, b.t, checkpointPitch(system, index, finish), finish);
  }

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

  lock(hostile = true) {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, .12);
    this.panel.lock(b.node, b.t, hostile);
  }

  clamp(undock = false) {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, .54);
    this.panel.clamp(b.node, b.t, undock);
  }

  /** Hangar doors: a heavy motor takes the load, runs, and stops against the frame. */
  hangarDoors() {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, .5, .8);
    this.voice(b.node, b.t, 'triangle', 38, 62, 1.9, .34, .25);
    this.voice(b.node, b.t, 'sine', 118, 141, 1.8, .08, .3);
    this.burst(b.node, b.t, 'lowpass', 260, 420, 1.9, .3, .9, .3);
    this.voice(b.node, b.t + 1.85, 'sine', 74, 34, .5, .5);
  }

  /** Air and coolant let go around a ship on the pad. */
  vent() {
    if (!this.ctx) return;
    const b = this.bus(undefined, 0, .4, .7);
    this.burst(b.node, b.t, 'bandpass', 3400, 1300, 1.1, .16, .7, .05);
    this.burst(b.node, b.t + .12, 'highpass', 5200, 3000, .7, .06, .7, .08);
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
}
