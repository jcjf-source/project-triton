import { monoSample, noiseSource, steel } from './sound-samples';

export type GunKind = 'tack' | 'longnail' | 'sawtooth' | 'pirate';

// Render the moving partials and pressure waves once. A burst then needs
// only a few mono buffer sources per shot, even on the four-gun Kestrel.
export const WEAPON_RATE = 24000;
const TAU = 2 * Math.PI;
const { sin, exp, tanh } = Math;

const GUNS = {
  // Low resonance in Hz, decay time, time to the breech stop and its level.
  tack:     { root: 68, decay: .076, travel: .057, stop: .25 },
  longnail: { root: 55, decay: .099, travel: .093, stop: .29 },
  sawtooth: { root: 47, decay: .116, travel: .076, stop: .36 },
  pirate:   { root: 61, decay: .074, travel: .114, stop: .13 },
};

/** A pressure wave, the growl of the barrel and a brighter discharge. The
 * integrated exponential gives a fast bend with continuous phase at the
 * join to the much longer, low resonant tail. */
export function gunSamples(kind: GunKind) {
  const { root, decay } = GUNS[kind];
  const data = new Float32Array(WEAPON_RATE * .75);
  const random = noiseSource(root);
  let crack = 0, cone = 0, low = 0, dc = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / WEAPON_RATE;
    crack += .81 * (random() - crack);
    cone += .27 * (crack - cone);
    low += .071 * (cone - low);
    dc += .013 * (low - dc);
    const decayEnv = exp(-t / decay);
    const pressure = TAU * (root * t + 1.84 * (1 - exp(-t * 59)) + .28 * (low - dc));
    const shell = pressure * 2.38 + .86 * sin(pressure * 1.72) + cone;
    const thump = .94 * sin(pressure) + .42 * sin(shell) + .27 * sin(pressure * 4.17 + low * 2);
    const blast = (2.3 * (low - dc) + .67 * cone) * decayEnv + 1.61 * crack * exp(-t * 70);
    let bolt: number;
    if (kind === 'tack') {
      // Twin plasma rails discharge into a falling, slightly split arc.
      const p = TAU * (306 * t + 36 * (1 - exp(-t * 44)));
      bolt = (.74 * sin(p + 1.2 * sin(p * 1.57)) + .61 * sin(1.045 * p + cone)) * exp(-t * 17)
        + .3 * sin(p * 2.03 + .58 * sin(pressure)) * decayEnv
        + (.86 * cone + .45 * sin(pressure * 1.23)) * exp(-t * 11);
    } else if (kind === 'longnail') {
      // Sharp sabot separation followed by a longer, glassy rail resonance.
      const p = TAU * (441 * t + 65 * (1 - exp(-t * 35)));
      bolt = 1.12 * (crack - cone) * exp(-t * 44)
        + .49 * sin(p + 1.87 * sin(p * .727)) * exp(-t * 14)
        + .3 * sin(p * .49 + .48 * sin(p * 1.93)) * exp(-t * 8.6)
        + .19 * sin(TAU * (1102 * t - 130 * t * t) + .74 * low) * exp(-t * 8.5);
    } else if (kind === 'sawtooth') {
      // Gas piston slams a second time as the muzzle brakes vent.
      const vent = Math.max(0, t - .029);
      bolt = (4.1 * (low - dc) + 1.8 * cone + .42 * sin(shell * 2.41 + 1.3 * crack)) *
        (exp(-t * 17) + .8 * Math.min(1, vent * 650) * exp(-vent * 24));
    } else {
      // An unsteady pair of coils running at odds with one another.
      const p = TAU * (106 * t + 23 * (1 - exp(-t * 25)));
      bolt = (1.1 * sin(p + 3.6 * sin(p * 1.59)) + .93 * sin(p * 1.12 + 3.2 * sin(p * 2.04))) * decayEnv;
    }
    const edge = Math.min(1, t * 3200, (.75 - t) * 55);
    data[i] = edge * tanh(1.2 * thump * decayEnv + blast + bolt);
  }
  return data;
}

/** The shorter metallic action is separate so its timing and pitch can
 * change independently of the shot. It also works with an empty chamber. */
export function breechSamples() {
  const data = new Float32Array(WEAPON_RATE * .23);
  for (const [hz, strength, decay] of [
    [241, .57, .034], [374, .43, .042], [769, .41, .02], [1156, .29, .032],
    [1694, .29, .023], [2279, .24, .046], [3748, .39, .014], [5341, .35, .007],
  ]) {
    const step = TAU * hz / WEAPON_RATE;
    for (let i = 0; i < data.length; i++) data[i] += strength * sin(step * i) * exp(-i / (WEAPON_RATE * decay));
  }
  const random = noiseSource(98);
  for (let i = 0; i < data.length; i++) {
    const contact = 1.05 * random() * exp(-i / (WEAPON_RATE * .011));
    data[i] = tanh(data[i] + contact) * Math.min(1, i / 6, (data.length - i) / 480);
  }
  return data;
}

/** A shield buckles, then the high field oscillations recover over a much
 * slower shock. Break up the leading edge as the current arcs across it. */
export function shieldSamples() {
  const data = new Float32Array(WEAPON_RATE * .56);
  const random = noiseSource(91);
  let arc = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / WEAPON_RATE;
    arc += .45 * (random() - arc);
    const p = TAU * (94 * t + 2.18 * (1 - exp(-t * 79)));
    const field = TAU * (475 * t + 8.9 * (1 - exp(-t * 42)));
    const glass = .4 * sin(field + 1.87 * sin(field * .78)) + .26 * sin(field * 1.54 + .8 * arc);
    const shock = .86 * sin(p + arc) + .43 * sin(p * 2.43 + sin(p * 3.3));
    const flare = .31 * sin(field * 2.81 + 3.6 * sin(p * .51) + 1.13 * arc);
    const surge = (glass + flare) * exp(-t * 8) + shock * exp(-t * 16) + 1.8 * arc * exp(-t * 32);
    data[i] = tanh(surge) * Math.min(1, i / 12, (data.length - i) / 1200);
  }
  return data;
}

/** Uneven combustion in the launch tube. Close down the high end as the
 * motor recedes, leaving only the flutter of the exhaust in the distance. */
export function motorSamples() {
  const data = new Float32Array(WEAPON_RATE * 1.6);
  const random = noiseSource(219);
  let hot = 0, low = 0, dc = 0, phase = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / WEAPON_RATE;
    hot += .42 * (random() - hot);
    low += .064 * (hot - low);
    dc += .011 * (low - dc);
    const rise = 1 - exp(-t * 14);
    phase += TAU / WEAPON_RATE * (52 + 105 * rise * exp(-t * 1.4) + 45 * low);
    const flutter = sin(phase * .36 + 4 * dc);
    const roar = 6 * (low - dc) + .62 * sin(phase + 2.1 * low) + .77 * hot * exp(-t * 4);
    const flare = sin(phase * 3.28 + 2.3 * sin(phase * 2.04 + hot));
    const tail = (.81 + .17 * flutter) * exp(-t * 3.6) * Math.min(1, t * 70, (1.6 - t) * 10);
    data[i] = tail * tanh(roar + .47 * flare);
  }
  return data;
}

const shot = (kind: GunKind) => monoSample(() => gunSamples(kind), WEAPON_RATE);
const bolts = {
  tack: shot('tack'), longnail: shot('longnail'), sawtooth: shot('sawtooth'), pirate: shot('pirate'),
};
const breech = monoSample(breechSamples, WEAPON_RATE);
const motor = monoSample(motorSamples, WEAPON_RATE);
const shieldImpact = monoSample(shieldSamples, WEAPON_RATE);

export class WeaponSound {
  constructor(private ctx: BaseAudioContext) {}

  private play(out: AudioNode, t: number, buffer: AudioBuffer, rate: number, gain: number) {
    const source = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: rate });
    source.connect(new GainNode(this.ctx, { gain })).connect(out);
    source.start(t);
  }

  fire(out: AudioNode, t: number, kind: GunKind, pitch: number) {
    const { travel, stop } = GUNS[kind];
    const rate = pitch * (.958 + .084 * Math.random());
    this.play(out, t, bolts[kind](), rate, kind === 'pirate' ? .43 : .62);
    if (kind === 'pirate') {
      this.play(out, t + .055 + .01 * Math.random(), bolts.pirate(), rate * .76, .35);
    } else if (kind === 'sawtooth') {
      this.play(out, t + .022 + .016 * Math.random(), bolts.sawtooth(), rate * .74, .22);
    } else {
      this.play(out, t + .006 * Math.random(), breech(), rate * 1.6, .18);
    }
    const recoil = t + travel * (.89 + .22 * Math.random()) / pitch;
    this.play(out, recoil, breech(), pitch * (.7 + .17 * Math.random()), stop);
    this.play(out, recoil + .031, breech(), pitch * 1.27, stop * .54);
  }

  dry(out: AudioNode, t: number) {
    this.play(out, t, breech(), 1.64, .23);
    this.play(out, t + .041, breech(), .96, .17);
  }

  launch(out: AudioNode, t: number) {
    this.play(out, t, breech(), 1.19, .35);
    this.play(out, t + .038, bolts.sawtooth(), .82, .48);
    this.play(out, t + .125, motor(), .97 + .06 * Math.random(), .73);
  }

  detonate(out: AudioNode, t: number) {
    this.play(out, t, bolts.sawtooth(), .72, .51);
    this.play(out, t + .037, motor(), .58 + .1 * Math.random(), .87);
  }

  impact(out: AudioNode, t: number, shield: boolean, onboard: boolean) {
    const pitch = (onboard ? .71 : 1.29) * (.9 + .2 * Math.random());
    this.play(out, t, shield ? shieldImpact() : steel(), pitch, 1);
    if (onboard) this.play(out, t + .017, steel(), .55, shield ? .29 : .54);
    if (!shield) this.play(out, t + .023, breech(), pitch * 1.25, .51);
  }
}
