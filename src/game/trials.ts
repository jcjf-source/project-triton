import { Vector3 } from 'three';
import type { ShipId } from '../sim/hulls';
import { SYSTEMS } from '../sim/systems';

export interface TrialCourse {
  name: string;
  system: string;
  ship: ShipId;
  description: string;
  /** Azimuth, altitude, forward distance and offset from the first planet, in radii. */
  vista: [number, number, number, number];
  radius: number;
  /** Heading to the right, climb (degrees) and leg length (metres) at each ring. */
  legs: [number, number, number][];
  /** Seconds, fastest first. */
  medals: [number, number, number];
}

export const TRIALS: TrialCourse[] = [
  {
    name: 'Harbor Lights', system: 'halden', ship: 'wren', description: 'Easy turns over Halden Prime',
    vista: [54, 1.08, 1.48, .47], radius: 83, medals: [14, 17, 23],
    legs: [[0, 0, 335], [5, 0, 310], [19, 3, 330], [13, 5, 310], [-8, 1, 310], [-17, -5, 310], [0, -6, 360]],
  },
  {
    name: 'Bluewater Bend', system: 'hearth', ship: 'drayhorse', description: 'Wide banks in a heavy freighter',
    vista: [-139, .9, 1.43, -.77], radius: 90, medals: [28, 32, 39],
    legs: [[0, 0, 280], [-13, 0, 290], [-32, -5, 300], [-46, -7, 270], [-25, 3, 300],
      [-4, 8, 315], [19, 6, 285], [35, 0, 280], [42, -8, 300]],
  },
  {
    name: 'Kiln Run', system: 'corvane', ship: 'bastion', description: 'A low slalom above molten rock',
    vista: [-20, 1.07, 1.82, -.36], radius: 74, medals: [24, 30, 40],
    legs: [[0, 0, 330], [15, -4, 360], [37, -10, 315], [8, 0, 300], [-26, 9, 355],
      [-34, 6, 305], [0, -12, 310], [33, -5, 330], [13, 9, 320], [-18, 12, 330]],
  },
  {
    name: 'Rimefall', system: 'glasswing', ship: 'lantern', description: 'Steep dives and climbing turns',
    vista: [70, 1.21, 1.8, .35], radius: 79, medals: [22, 29, 42],
    legs: [[0, 0, 390], [-10, -17, 345], [-8, -39, 330], [13, -21, 360], [29, 11, 310],
      [17, 39, 320], [-16, 49, 380], [-28, 18, 365], [-23, -16, 355], [8, -28, 385], [34, -3, 390]],
  },
  {
    name: 'Royal Halo', system: 'isolde', ship: 'kestrel', description: 'High-speed switchbacks at Isolde',
    vista: [150, .88, 1.24, .64], radius: 70, medals: [22, 29, 43],
    legs: [[0, 0, 425], [18, 8, 350], [52, 16, 370], [16, -5, 350], [-24, -24, 360],
      [-59, -5, 365], [-23, 19, 375], [18, 31, 370], [50, 3, 365], [19, -31, 390],
      [-20, -15, 345], [-51, 14, 380], [-9, 8, 445]],
  },
];

export const MEDALS = ['Gold', 'Silver', 'Bronze'];
export function trialTime(seconds: number) {
  const ticks = Math.round(seconds * 100);
  return Math.floor(ticks / 6000) + ':' + (Math.floor(ticks / 100) % 60).toString().padStart(2, '0')
    + '.' + (ticks % 100).toString().padStart(2, '0');
}

type Ring = { pos: Vector3; normal: Vector3 };

const radians = Math.PI / 180;
export function trialRoute(course: TrialCourse) {
  const planet = SYSTEMS[course.system].planets[0];
  const [azimuth, height, distance, offset] = course.vista;
  const right = new Vector3(Math.cos(azimuth * radians), 0, Math.sin(azimuth * radians));
  const forward = new Vector3(right.z, 0, -right.x);
  const launch = new Vector3(...planet.pos).addScaledVector(forward, -distance * planet.radius)
    .addScaledVector(right, -offset * planet.radius);
  launch.y += height * planet.radius;
  const point = launch.clone();
  const rings: Ring[] = [];
  for (const [turn, climb, length] of course.legs) {
    const normal = forward.clone().multiplyScalar(Math.cos(turn * radians))
      .addScaledVector(right, Math.sin(turn * radians)).multiplyScalar(Math.cos(climb * radians));
    normal.y = Math.sin(climb * radians);
    // Bisect the incoming and outgoing legs so a pilot can cut the corner.
    rings.at(-1)?.normal.add(normal).normalize();
    rings.push({ pos: point.addScaledVector(normal, length).clone(), normal });
  }
  return { launch, forward, rings };
}

/** Intersect the actual motion segment with the disc. A miss can be recovered from either side. */
const relative = new Vector3(), delta = new Vector3();
function crossing(a: Vector3, b: Vector3, ring: Ring, radius: number) {
  relative.subVectors(a, ring.pos);
  delta.subVectors(b, a);
  const along = delta.dot(ring.normal);
  if (!along) return null;
  const t = -relative.dot(ring.normal) / along;
  if (t <= 0 || t > 1 || relative.addScaledVector(delta, t).lengthSq() > radius ** 2) return null;
  return t;
}

export class TrialRun {
  readonly route: ReturnType<typeof trialRoute>;
  /** Split times in seconds, zero at the start line. */
  readonly splits: number[] = [];
  elapsed = 0;

  constructor(readonly course: TrialCourse) {
    this.route = trialRoute(course);
  }

  get next() { return this.route.rings[this.splits.length]; }
  get finished() { return this.splits.length === this.route.rings.length; }

  reset() {
    this.splits.length = 0;
    this.elapsed = 0;
  }

  step(a: Vector3, b: Vector3, dt: number) {
    if (this.finished) return false;
    const t = crossing(a, b, this.next, this.course.radius);
    if (t !== null) {
      if (this.splits.length) this.elapsed += dt * t;
      this.splits.push(Math.round(this.elapsed * 100) / 100);
      if (!this.finished) this.elapsed += dt * (1 - t);
      return true;
    }
    if (this.splits.length) this.elapsed += dt;
    return false;
  }
}

/** Separate from pilot saves and exports. Keep session records even in private browsing. */
export class TrialRecords {
  private session = new Map<string, number[]>();

  best(course: TrialCourse): number[] | undefined {
    let best = this.session.get(course.system);
    try {
      const record: unknown = JSON.parse(localStorage.getItem(this.key(course)) ?? 'null');
      if (Array.isArray(record) && record.length === course.legs.length && record[0] === 0 &&
          record.every((s, i) => Number.isFinite(s) && (!i || s > record[i - 1])) &&
          (!best || record.at(-1) < best.at(-1)!)) best = record;
    } catch { /* Local storage may be disabled or corrupt. */ }
    return best;
  }

  finish(run: TrialRun) {
    if (!run.finished) return false;
    const best = this.best(run.course);
    if (best && best.at(-1)! <= run.splits.at(-1)!) return false;
    this.session.set(run.course.system, run.splits.slice());
    try { localStorage.setItem(this.key(run.course), JSON.stringify(run.splits)); } catch { /* Session only. */ }
    return true;
  }

  private key(course: TrialCourse) { return 'triton.trials.v1.' + course.system; }
}
