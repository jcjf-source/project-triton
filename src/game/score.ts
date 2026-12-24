import { bend, monoSample } from './sound-samples';

export type ScoreScene = 'dock' | 'flight' | 'lane' | 'combat' | 'silent';

interface Theme {
  root: number; // MIDI note
  tempo: number;
  voice: 'strings' | 'choir' | 'brass' | 'glass';
  scale: number[];
  chords: number[]; // scale degrees, relative to the tonic
  motif: number[];
  rhythm: number[]; // eighth notes in a two-measure phrase
}

const major = [0, 2, 4, 5, 7, 9, 11];
const minor = [0, 2, 3, 5, 7, 8, 10];
const dorian = [0, 2, 3, 5, 7, 9, 10];
const lydian = [0, 2, 4, 6, 7, 9, 11];
const phrygian = [0, 1, 3, 5, 7, 8, 10];

/** A melody, cadence and tempo for each part of the map. Scale degrees
 * let a phrase answer itself over a different root on the next pass. */
export const THEMES: Record<string, Theme> = {
  halden:     { root: 38, tempo: 76, voice: 'strings', scale: major,    chords: [0,-2,3,4,0,2,3,1], motif: [4,8,7,2,4,1], rhythm: [2,5,6,10,13] },
  verge:      { root: 40, tempo: 63, voice: 'choir', scale: dorian,   chords: [0,3,-1,0,0,3,2,-1], motif: [1,2,0,4,5,1], rhythm: [1,6,9,10] },
  corvane:    { root: 37, tempo: 89, voice: 'brass', scale: phrygian, chords: [0,1,3,0,4,1,0,-1], motif: [0,4,1,0,2,1], rhythm: [0,3,6,11,14] },
  brackwater: { root: 41, tempo: 81, voice: 'brass', scale: minor,    chords: [0,-1,0,3,0,-2,1,0], motif: [7,3,2,0,6,1], rhythm: [3,5,9,15] },
  hearth:     { root: 43, tempo: 70, voice: 'strings', scale: major,    chords: [0,3,1,4,-2,3,4,0], motif: [2,4,7,8,4,2], rhythm: [2,4,7,8,12] },
  isolde:     { root: 39, tempo: 74, voice: 'glass', scale: lydian,   chords: [0,1,-2,2,4,1,0,2], motif: [4,6,8,3,4,2], rhythm: [1,4,5,8,12,13] },
  aurelian:   { root: 38, tempo: 94, voice: 'brass', scale: dorian,   chords: [0,4,-1,3,0,4,3,2], motif: [0,4,7,6,4,1], rhythm: [0,3,4,9,12] },
  glasswing:  { root: 45, tempo: 56, voice: 'glass', scale: lydian,   chords: [0,4,1,2,0,1,-2,0], motif: [6,8,4,1,7,3], rhythm: [1,2,7,13] },
  sol:        { root: 36, tempo: 68, voice: 'choir', scale: minor,    chords: [0,2,4,3,0,-2,2,-1], motif: [7,6,4,2,1,4], rhythm: [2,6,7,11,14] },
  lammas:     { root: 41, tempo: 66, voice: 'strings', scale: lydian,   chords: [0,4,3,0,1,4,-2,0], motif: [4,2,7,4,9,8], rhythm: [0,4,6,8,14] },
  undertow:   { root: 39, tempo: 72, voice: 'brass', scale: dorian,   chords: [0,0,3,3,-1,-1,4,4], motif: [2,2,5,5,1,7], rhythm: [2,3,8,9] },
  windfall:   { root: 44, tempo: 52, voice: 'glass', scale: dorian,   chords: [0,2,-1,4,0,2,3,1], motif: [8,5,7,2,4,0], rhythm: [1,5,6,14] },
  hush:       { root: 40, tempo: 48, voice: 'choir', scale: phrygian, chords: [0,0,1,0,3,0,1,4], motif: [1,0,4,0,6,7], rhythm: [5,12] },
};

function frequency(theme: Theme, degree: number) {
  const oct = Math.floor(degree / 7);
  return 440 * 2 ** ((theme.root + theme.scale[degree - oct * 7] + 12 * oct - 69) / 12);
}

export function signalPitch(system: string) {
  return frequency(THEMES[system] ?? THEMES.halden, 14);
}

export function checkpointPitch(system: string, index: number, finish: boolean) {
  return frequency(THEMES[system], 14 + (finish ? 7 : [0, 2, 4, 5, 4, 7][index % 6]));
}

export function phrase(theme: Theme, bar: number) {
  const root = theme.chords[bar % theme.chords.length];
  const cycle = Math.floor(bar / theme.chords.length);
  const notes = (bar % 4 === 3 || cycle % 4 === 3) ? [] : theme.rhythm.flatMap((step, i) => {
    // Leave space on the answering bars. Mirror the contour every other cycle.
    if (bar % 2 && i % 2 === 0) return [];
    const index = (i + Math.floor(bar / 2)) % theme.motif.length;
    const degree = theme.motif[cycle % 2 ? theme.motif.length - 1 - index : index];
    const hz = frequency(theme, 14 + degree + (bar % 2 ? root - 2 : 0));
    // Fold the highest answers down an octave. Glasswing also plays a
    // sympathetic overtone, which becomes piercing above this register.
    return [{ step, hz: hz > 1000 ? hz / 2 : hz }];
  });
  return {
    bass: frequency(theme, root),
    chord: [4, 7, bar % 3 === 1 ? 8 : 9, 11].map(interval => frequency(theme, root + interval)),
    notes,
  };
}

// A struck string with slowly beating pairs of partials. The upper modes die
// away first. Render it once rather than starting a bank of oscillators per note.
const RATE = 24000, KEY = 329.63;
export function feltString() {
  const data = new Float32Array(RATE * 4);
  for (const [ratio, weight, seconds] of [
    [1, .42, .91], [1.0024, .33, 1.07], [2.001, .16, .47], [1.998, .11, .39],
    [3.007, .16, .29], [4.014, .07, .21], [5.06, .04, .12], [6.13, .044, .052],
  ]) {
    const phase = 2 * Math.PI * KEY * ratio / RATE;
    const decay = Math.exp(-1 / (seconds * RATE));
    const a = 2 * decay * Math.cos(phase), b = decay * decay;
    let last = 0, value = weight * Math.sin(phase);
    for (let i = 0; i < Math.min(data.length, RATE * seconds * 7); i++) {
      data[i] += value;
      const next = a * value - b * last;
      last = value;
      value = next;
    }
  }
  for (let i = 0; i < data.length; i++) data[i] *= Math.min(1, i / 225, (data.length - i - 1) / 5600);
  return data;
}
const stringSample = monoSample(feltString, RATE);

/** A rolling audio-clock sequencer. Schedule only the next half second.
 * Every voice ends on its own, even if rendering or the tab stops mid-bar. */
export class Score {
  private voices: Record<Theme['voice'], PeriodicWave>;
  private horn: PeriodicWave;
  private master: GainNode;
  private ensemble!: GainNode;
  private left!: StereoPannerNode;
  private right!: StereoPannerNode;
  private scene: ScoreScene = 'silent';
  private system = '';
  private next = 0;
  private step = 0;
  private bar = -1;
  private current!: ReturnType<typeof phrase>;

  constructor(private ctx: BaseAudioContext, dry: AudioNode, verb: AudioNode, gain: number) {
    const wave = (partials: number[]) => ctx.createPeriodicWave(new Float32Array(partials.length), partials);
    this.voices = {
      strings: wave([0, 1, .26, -.21, .12, .088, -.044, .037, .028, -.012]),
      choir: wave([0, 1, .06, .33, .08, -.105, -.085, .047, .037, -.016]),
      brass: wave([0, 1, .52, .48, .21, .105, .086, .04, .019]),
      glass: wave([0, 1, .11, -.033, .06, 0, .032, .013]),
    };
    this.horn = ctx.createPeriodicWave(new Float32Array(8), [0, 1, .63, .37, .26, -.22, .1, -.09]);
    this.master = new GainNode(ctx, { gain });
    this.master.connect(dry);
    this.master.connect(new GainNode(ctx, { gain: 1.35 })).connect(verb);
  }

  volume(level: number) {
    this.master.gain.setTargetAtTime(level, this.ctx.currentTime, .065);
  }

  tick(system: string, scene: ScoreScene) {
    const now = this.ctx.currentTime;
    if (scene === 'silent') {
      if (this.scene !== scene) this.ensemble.gain.setTargetAtTime(0, now, .11);
      this.scene = scene;
      return;
    }
    const theme = THEMES[system] ?? THEMES.halden;
    if (system !== this.system || this.scene === 'silent') {
      this.ensemble?.gain.setTargetAtTime(0, now, .32);
      this.ensemble = new GainNode(this.ctx, { gain: 0 });
      this.ensemble.connect(this.master);
      this.left = new StereoPannerNode(this.ctx, { pan: -.68 });
      this.right = new StereoPannerNode(this.ctx, { pan: .68 });
      this.left.connect(this.ensemble);
      this.right.connect(this.ensemble);
      // Opening Nav, Photo or the survey log shouldn't keep sending a
      // pilot back to the first bar. Resume on the next unscheduled note.
      if (system !== this.system) this.step = 0;
      this.bar = -1;
      this.next = now + .025;
    }
    if (scene !== this.scene || system !== this.system) {
      const depth = { dock: .90, flight: .99, lane: .48, combat: .95 }[scene];
      this.ensemble.gain.setTargetAtTime(depth, now, .35);
      this.scene = scene;
      this.system = system;
    }
    const unit = 30 / theme.tempo;
    // After a stall skip missed notes. Catch-up chords sound like an impact.
    if (this.next < now - .05) {
      const missed = Math.ceil((now - this.next) / unit);
      this.next += unit * missed;
      this.step += missed;
    }
    while (this.next < now + .5) {
      const beat = this.step % 16;
      const bar = Math.floor(this.step / 16);
      if (this.bar !== bar) {
        this.current = phrase(theme, bar);
        this.bar = bar;
        if (beat < 12) this.swell(this.next, (16 - beat) * unit, theme.voice);
      }
      const note = this.current.notes.find(n => n.step === beat);
      if (note && scene !== 'combat') {
        const [lead, echo] = this.step % 2 ? [this.right, this.left] : [this.left, this.right];
        const weight = .158 + .024 * Math.cos(this.step * .51);
        this.pluck(this.next, note.hz, weight, lead);
        this.pluck(this.next + unit * 1.5, note.hz * 1.002, .052, echo);
        if (theme.voice === 'glass') {
          const hz = note.hz * 2.003;
          bend(echo, this.next, null, [[.073, hz, .029], [.72, hz, .014], [3.6, hz * 1.006, 0]]);
        } else if (theme.voice === 'brass' && beat < 8) {
          this.pluck(this.next + .03, note.hz * .5, .098, echo);
        }
      }
      if (scene === 'combat' || scene === 'lane') this.pulse(this.next, beat, unit, scene === 'combat');
      this.step++;
      this.next += unit;
    }
  }

  private swell(t: number, duration: number, voice: Theme['voice']) {
    const { bass, chord } = this.current;
    const wave = this.voices[voice];
    const rest = this.bar % 4 === 3;
    const stop = duration * (rest ? .68 : 1);
    bend(this.ensemble, t, this.horn, [[stop * .16, bass, .154], [stop * .51, bass, .109], [stop + 1.25, bass, 0]]);
    for (const [i, note] of chord.entries()) {
      const v = [.092, .132, .097, .057][i];
      const crest = stop * (.32 + .095 * i);
      for (const dir of [-1, 1]) {
        const ear = dir > 0 ? this.right : this.left;
        const detune = note * (1 + dir * (.0017 + i * .00057));
        bend(ear, t + i * .095, wave, [
          [crest * .47, detune, v * .61], [crest, note + dir * .12, v],
          [stop, detune, v * .38], [stop + 2.52, note, 0],
        ]);
      }
    }
  }

  private pluck(t: number, hz: number, weight: number, out: AudioNode) {
    const note = new AudioBufferSourceNode(this.ctx, { buffer: stringSample(), playbackRate: hz / KEY });
    note.connect(new GainNode(this.ctx, { gain: weight })).connect(out);
    note.start(t);
  }

  private pulse(t: number, step: number, unit: number, combat: boolean) {
    const strong = step % 8 === 0 || step === 6 || step === 11;
    if (!strong && !combat) return;
    const root = this.current.bass;
    const pitch = strong ? root : step % 3 === 0 ? this.current.chord[0] : root * 2;
    const v = strong ? .28 : .118;
    bend(this.ensemble, t, this.horn, [[.017, pitch, v], [unit * .36, pitch, v * .53], [unit, pitch, 0]]);
    if (strong && combat) {
      bend(this.ensemble, t, null, [[.007, 138, .32], [.07, 59, .185], [.39, 44, 0]]);
      this.pluck(t, this.current.chord[step % 3], .22, step % 2 ? this.left : this.right);
    }
  }
}
