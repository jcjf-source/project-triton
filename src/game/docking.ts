import * as THREE from 'three';
import { BAY, type BayState, type Berth } from './berth';
import { h } from './elements';
import { icon } from './icons';

/*
 * The scenes that carry a ship into a station's hangar and back out again. Each is a list of
 * shots that say where the ship, the camera and the bay's moving parts are at any moment.
 * Nothing here touches the pilot or the rules: Game docks or hands over the helm when a scene ends.
 */

export type SceneKind = 'dock' | 'launch';
export type SceneChoice = 'auto' | 'full' | 'short' | 'off';
export type Cue = 'field' | 'clamp' | 'release' | 'doors' | 'vent';

/** Which cut to play. Automatic shows the full one once per station, then keeps it brief. */
export function sceneLength(choice: SceneChoice, seen: boolean): 'full' | 'short' | null {
  if (choice === 'off') return null;
  if (choice === 'auto') return seen ? 'short' : 'full';
  return choice;
}

export interface Pose { pos: THREE.Vector3; quat: THREE.Quaternion }
export interface View extends Pose { fov: number }

interface Shot {
  length: number;
  /** Ship and camera, given 0..1 through the shot. */
  ship: (u: number) => Pose;
  view: (u: number, ship: Pose) => View;
  bay: (u: number) => BayState;
  /** Sounds and effects, by seconds into the shot. */
  cues?: [number, Cue][];
}

export interface SceneSetup {
  kind: SceneKind;
  short: boolean;
  /** Still cameras, joined by dips to black. */
  calm: boolean;
  /** Screen width over height. The shots are framed for a wide one. */
  aspect: number;
  /** Height of the ship's centre above the floor when it is down, and half its width. */
  rest: number;
  width: number;
  /** Launching: where the pilot takes over, how fast, and the flight camera there. */
  handover?: Pose & { speed: number; view: View };
}

const { lerp, smoothstep } = THREE.MathUtils;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const ease = (u: number, from = 0, to = 1) => smoothstep(u, from, to);
const UP = v(0, 1, 0);

const FADE = .4;
/** Half the length of the dip that joins two still shots. */
const DIP = .22;

export class DockingScene {
  readonly kind: SceneKind;
  readonly length: number;
  t = 0;
  private shots: Shot[];
  private skipped: number | null = null;
  private crossed: { x: number; y: number; at: number } | null = null;

  constructor(private berth: Berth, private setup: SceneSetup) {
    this.kind = setup.kind;
    this.shots = setup.kind === 'dock' ? this.arrival() : this.departure();
    this.length = this.shots.reduce((sum, s) => sum + s.length, 0);
    berth.calm = setup.calm;
  }

  get done(): boolean {
    return this.t >= this.length || (this.skipped !== null && this.t - this.skipped >= FADE / 2);
  }

  /** Cut to black and finish. Safe to call more than once. */
  skip(): void {
    this.skipped ??= this.t;
  }

  /** Moves on and returns the cues passed on the way. */
  step(dt: number): Cue[] {
    const before = this.t, passed: Cue[] = [];
    this.t = Math.min(this.length, this.t + dt);
    let start = 0;
    for (const s of this.shots) {
      for (const [at, cue] of s.cues ?? []) if (start + at >= before && start + at < this.t) passed.push(cue);
      start += s.length;
    }
    if (passed.includes('field')) {
      const p = this.berth.local(this.ship().pos);
      this.crossed = { x: p.x, y: p.y, at: this.t };
    }
    return passed;
  }

  private at(t: number): { shot: Shot; u: number; left: number; index: number } {
    let start = 0;
    for (const [index, shot] of this.shots.entries()) {
      const into = t - start;
      if (into < shot.length || index === this.shots.length - 1) {
        return { shot, u: THREE.MathUtils.clamp(into / shot.length, 0, 1), left: shot.length - into, index };
      }
      start += shot.length;
    }
    throw new Error('A scene needs a shot');
  }

  ship(): Pose {
    const { shot, u } = this.at(this.t);
    return shot.ship(u);
  }

  /** Metres per second, measured along the shot. */
  velocity(): THREE.Vector3 {
    const { shot, u } = this.at(this.t), d = .01, a = Math.min(u, 1 - d);
    return shot.ship(a + d).pos.sub(shot.ship(a).pos).divideScalar(d * shot.length);
  }

  view(): View {
    const { shot, u } = this.at(this.t);
    // A still camera holds the middle of the shot, where the framing is made for.
    const still = this.setup.calm && !(this.setup.handover && shot === this.shots.at(-1));
    return still ? shot.view(.5, shot.ship(.5)) : shot.view(u, shot.ship(u));
  }

  /** Moves the bay's doors, clamps and lights. */
  dress(): void {
    const { shot, u } = this.at(this.t);
    this.berth.set(shot.bay(u), this.setup.width, this.setup.rest);
    this.berth.ripple(this.crossed?.x ?? 0, this.crossed?.y ?? 0, this.crossed ? this.t - this.crossed.at : -1);
  }

  /** Where the ship is once the scene is over, however it ended. */
  finish(): Pose {
    return this.shots.at(-1)!.ship(1);
  }

  /** How black the screen is, 0..1. */
  get curtain(): number {
    let dark = 1 - ease(this.t, 0, FADE);
    if (this.kind === 'dock') dark = Math.max(dark, ease(this.t, this.length - FADE, this.length - .05));
    if (this.setup.calm) {
      const { shot, u, left, index } = this.at(this.t);
      if (index) dark = Math.max(dark, 1 - ease(u * shot.length, 0, DIP));
      if (index < this.shots.length - 1) dark = Math.max(dark, 1 - ease(left, 0, DIP));
    }
    if (this.skipped !== null) dark = Math.max(dark, ease(this.t - this.skipped, 0, FADE / 2));
    return dark;
  }

  /** Leaves the bay the way ships in flight expect to see it. */
  close(): void {
    this.berth.set({ door: 1, clamps: 0, ready: 0, lights: 0 });
    this.berth.ripple(0, 0, -1);
  }

  // ---------------------------------------------------------------- shots

  /** Nose toward `heading` in bay space (0 is out of the mouth), with some pitch and bank. */
  private pose(pos: THREE.Vector3, heading: number, pitch = 0, bank = 0): Pose {
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, heading, bank, 'YXZ'));
    return { pos: this.berth.place(pos), quat: quat.premultiply(this.berth.facing) };
  }

  /** A camera in bay space, looking at a point in the world. */
  private look(eye: THREE.Vector3, target: THREE.Vector3, fov: number): View {
    const pos = this.berth.place(eye);
    return { pos, quat: aim(pos, target), fov: widen(fov, this.setup.aspect) };
  }

  private arrival(): Shot[] {
    const { short, rest } = this.setup;
    const down = Math.PI, hover = rest + 7;
    // How far out the ship is as it slows from the approach to a stop over the pad.
    const glide = (from: number, u: number) => from * (1 - u) ** 2;

    const approach: Shot = {
      length: 3.6,
      ship: u => {
        const k = u * .86 + .14 * u * u;
        return this.pose(v(lerp(-24, 0, ease(u)), lerp(40, hover + 4, ease(u, 0, .92)), lerp(-292, -96, k)),
          down + .13 * (1 - ease(u)), -.1 * Math.sin(Math.PI * u), -.2 * Math.sin(Math.PI * u) * (1 - u));
      },
      // Over the ship's shoulder, falling back as the bay opens up ahead.
      view: (u, ship) => this.look(v(lerp(-48, -20, ease(u)), lerp(50, 36, u), lerp(-338, -178, u * .9 + .1 * u * u)),
        ship.pos.clone().lerp(this.berth.place(v(0, 26, -40)), lerp(.3, .5, u)), 52),
      bay: () => ({ door: 1, clamps: 0, ready: 0, lights: 1 }),
    };

    const from = short ? 82 : 92;
    const entry = short ? 2.2 : 3;
    const inbound = (u: number) => -glide(from, u);
    const enter: Shot = {
      length: entry,
      ship: u => this.pose(v(0, lerp(hover + 4, hover, ease(u)), inbound(u)), down, .05 * Math.sin(Math.PI * ease(u, .3, 1))),
      view: (u, ship) => this.look(v(lerp(-24, -20, u), lerp(17, 20, u), lerp(26, 22, u)),
        ship.pos.clone().add(v(0, 1, 0)), lerp(50, 58, u)),
      bay: () => ({ door: 1, clamps: 0, ready: 0, lights: 1 }),
      cues: [[entry * crossing(inbound), 'field']],
    };

    const settle = short ? 2.1 : 3.4;
    const touch = short ? .42 : .4;
    const land: Shot = {
      length: settle,
      ship: u => this.pose(v(0, lerp(hover, rest, ease(u, 0, touch)), 0), down),
      view: (u, ship) => this.look(v(lerp(17, 13, u), lerp(rest + 5, rest + 9, u), lerp(24, 27, u)),
        ship.pos.clone().add(v(0, .5, 0)), lerp(50, 44, u)),
      bay: u => ({ door: 1, clamps: ease(u, touch - .1, touch + .16), ready: ease(u, touch + .18, touch + .28), lights: 1 }),
      cues: [[settle * (touch - .05), 'vent'], [settle * (touch + .08), 'clamp']],
    };
    return short ? [enter, land] : [approach, enter, land];
  }

  private departure(): Shot[] {
    const { short, rest, width, calm } = this.setup, end = this.setup.handover!;
    const hover = rest + 6;

    const open = short ? 2.2 : 3.4;
    const lift: Shot = {
      length: open,
      ship: u => this.pose(v(0, lerp(rest, hover, ease(u, .45, .95)), -5 * ease(u, .7, 1.3)), 0, -.03 * ease(u, .75, 1)),
      view: (u, ship) => this.look(v(lerp(width + 4, width + 2, u), lerp(rest + 2, rest + 4, u), lerp(20, 24, u)),
        ship.pos.clone().add(this.berth.place(v(0, 13, -60)).sub(ship.pos).multiplyScalar(.45)), 58),
      bay: u => ({ door: ease(u, .08, .72), clamps: 1 - ease(u, .22, .42), ready: 1 - ease(u, .1, .2), lights: 1 }),
      cues: [[open * .06, 'doors'], [open * .2, 'release'], [open * .3, 'vent']],
    };

    const outbound = (u: number) => lerp(-34, -275, u ** 1.6);
    const depart: Shot = {
      length: 2.7,
      ship: u => this.pose(v(0, lerp(hover + 2, hover + 10, ease(u, .3, 1)), outbound(u)), 0, .05 * ease(u, .3, .7)),
      view: (u, ship) => this.look(v(lerp(36, 32, u), lerp(12, 17, u), lerp(-176, -182, u)), ship.pos.clone(), 50),
      bay: () => ({ door: 1, clamps: 0, ready: 0, lights: 1 }),
      cues: [[2.7 * crossing(outbound), 'field']],
    };

    // Swing round from the bow to the flight camera, so the pilot takes over without a cut.
    const swing = short ? 2 : 2.8;
    const forward = v(0, 0, -1).applyQuaternion(end.quat);
    const seat = end.view.pos.clone().sub(end.pos).applyQuaternion(end.quat.clone().invert());
    const radius = Math.hypot(seat.x, seat.z);
    const handover: Shot = {
      length: swing,
      ship: u => ({ pos: end.pos.clone().addScaledVector(forward, -end.speed * swing * (1 - u)), quat: end.quat.clone() }),
      view: (u, ship) => {
        const k = calm ? 1 : ease(u, .05, .95), a = (1 - k) * 2.35, r = radius * lerp(1.45, 1, k);
        const pos = v(Math.sin(a) * r, lerp(seat.y * .35, seat.y, k), Math.cos(a) * r).applyQuaternion(end.quat).add(ship.pos);
        return { pos, quat: aim(pos, ship.pos).slerp(end.view.quat, ease(k, .35, 1)), fov: lerp(48, end.view.fov, k) };
      },
      bay: () => ({ door: 1, clamps: 0, ready: 0, lights: 0 }),
    };
    return short ? [lift, handover] : [lift, depart, handover];
  }
}

/** How far through a shot, 0..1, the ship passes the field at the bay's mouth. `z` runs one way only. */
function crossing(z: (u: number) => number): number {
  let a = 0, b = 1;
  const outside = z(0) < -BAY.mouth;
  for (let i = 0; i < 20; i++) {
    const mid = (a + b) / 2;
    if (z(mid) < -BAY.mouth === outside) a = mid;
    else b = mid;
  }
  return a;
}

/** Opens the lens on a narrow screen, so an upright phone still sees most of the shot. */
function widen(fov: number, aspect: number): number {
  if (aspect >= 1.5) return fov;
  const across = Math.tan(fov * Math.PI / 360) * 1.5;
  return Math.min(88, 360 / Math.PI * Math.atan(across / Math.max(aspect, .3)));
}

function aim(eye: THREE.Vector3, target: THREE.Vector3): THREE.Quaternion {
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, target, UP));
}

/** How a hull sits on the pad: its centre's height over the floor, and how far out the clamps meet it. */
export function stance(mesh: THREE.Group): { rest: number; width: number } {
  const box = new THREE.Box3(), part = new THREE.Box3();
  const plumes = new Set<THREE.Object3D>(mesh.userData.plumes ?? []);
  for (const o of mesh.children) {
    if (!(o instanceof THREE.Mesh) || plumes.has(o) || o.material instanceof THREE.ShaderMaterial) continue;
    o.updateMatrix();
    o.geometry.computeBoundingBox();
    box.union(part.copy(o.geometry.boundingBox!).applyMatrix4(o.matrix));
  }
  if (box.isEmpty()) return { rest: 5, width: 6 };
  return { rest: 1.4 - box.min.y, width: Math.max(box.max.x, -box.min.x) };
}

/** Letterbox bars, the station's name, a way to skip, and the black the scenes fade through. */
export class SceneFrame {
  private place = h('strong');
  private note = h('small');
  private skip = h('button', { type: 'button', className: 'skip' }, h('span', {}, 'Skip'), icon('arrow'));
  private bars = h('div', { className: 'cutscene' }, h('div', { className: 'plate' }, this.note, this.place), this.skip);
  private black = h('div', { className: 'curtain' });

  constructor(root: HTMLElement, onSkip: () => void) {
    this.skip.onclick = onSkip;
    root.append(this.bars, this.black);
  }

  show(note: string, place: string): void {
    this.note.textContent = note;
    this.place.textContent = place;
    this.black.classList.remove('lift');
    this.curtain(1);
  }

  curtain(dark: number): void {
    this.black.style.opacity = dark.toFixed(3);
  }

  /** Let the picture back in once the scene has handed over. */
  lift(): void {
    this.black.classList.add('lift');
    this.curtain(0);
  }
}
