import { MathUtils, Vector3 } from 'three';
import { CRUISE_CHARGE, LANE_SPEED } from '../sim/hulls';
import { IDLE, type Controls, type FlightBody } from './flight';
import type { Lane, Solid } from './world';

export { LANE_SPEED };
export const ARRIVAL_RANGE = 380;

/** Count from the entrance the pilot used, including rejoining mid-lane. */
export function laneProgress({ lane, s, sign }: { lane: Lane; s: number; sign: number }) {
  const fraction = Math.max(0, Math.min(1, (sign > 0 ? s : lane.length - s) / lane.length));
  const { rings, name } = lane.def;
  return { name, fraction, rings, ring: Math.floor(fraction * (rings - 1) + 1e-8) + 1 };
}

/** The two mouths have their own latch. Count each interior ring once,
 * including a frame that ends exactly on the plane, in either direction. */
export function crossedRing(before: number, after: number, length: number, rings: number): boolean {
  if (after < before) return crossedRing(length - before, length - after, length, rings);
  const step = length / (rings - 1);
  const next = Math.floor(before / step) + 1;
  return next < rings - 1 && after >= next * step;
}

const offset = new Vector3();
const aperture = 57; // Inside the lit rim of laneRings.

/** Free flight can cross a ring obliquely, including either mouth. Test the
 * ship's path at the plane itself. A proximity check misses fast crossings
 * and fires repeatedly if the pilot stops inside the hoop. */
export function crossedFreeRing(start: Vector3, end: Vector3, lanes: readonly Lane[]): boolean {
  for (const { from, dir, length, def } of lanes) {
    const step = length / (def.rings - 1);
    const a = offset.subVectors(start, from).dot(dir);
    const b = offset.subVectors(end, from).dot(dir);
    // Only one plane can be crossed per flight step. Count its end, never
    // its start. Allow for roundoff when projecting onto an angled lane.
    const sign = Math.sign(b - a);
    if (!sign) continue;
    const index = sign * (Math.floor(sign * a / step + 1e-10) + 1);
    if (index < 0 || index >= def.rings || sign * b / step + 1e-10 < sign * index) continue;
    const t = Math.min(1, (index * step - a) / (b - a));
    offset.lerpVectors(start, end, t).sub(from).addScaledVector(dir, -index * step);
    if (offset.lengthSq() <= aperture * aperture) return true;
  }
  return false;
}

export interface Destination {
  pos: Vector3;
  /** For planets, measure the stop distance from the surface. */
  radius?: number;
}

export interface Passage {
  lane: Lane;
  entry: Vector3;
  exit: Vector3;
  sign: 1 | -1;
}

export function remaining(from: Vector3, to: Destination) {
  return Math.max(0, from.distanceTo(to.pos) - (to.radius ?? 0));
}

/** Cheapest path through the lane mouths. Ordinary flight can connect any
 * pair. Allow for spool-up, capture and deceleration before committing to a
 * shortcut. Re-evaluate on exit, so an interruption never skips a leg. */
export function fastestLane(from: Vector3, to: Destination, lanes: Lane[], cruise: number): Passage | null {
  const flight = (d: number) => d / cruise + Math.min(CRUISE_CHARGE, d / 350);
  const rides = lanes.flatMap(lane => [
    { lane, sign: 1 as const, entry: lane.from, exit: lane.to },
    { lane, sign: -1 as const, entry: lane.to, exit: lane.from },
  ]);
  const costs = rides.map(r => flight(from.distanceTo(r.entry)) + 2 + r.lane.length / LANE_SPEED);
  const first = rides.slice();
  const settled = new Set<number>();
  let best = flight(remaining(from, to)) * .9;
  let next: Passage | null = null;
  for (;;) {
    let index = -1;
    for (let i = 0; i < rides.length; i++) {
      if (!settled.has(i) && costs[i] < best && (index < 0 || costs[i] < costs[index])) index = i;
    }
    if (index < 0) break;
    const { exit } = rides[index];
    const arrived = costs[index] + flight(remaining(exit, to));
    if (arrived < best) {
      best = arrived;
      next = first[index];
    }
    settled.add(index);
    for (let j = 0; j < rides.length; j++) {
      if (settled.has(j)) continue;
      const r = rides[j];
      const cost = costs[index] + flight(exit.distanceTo(r.entry)) + 2 + r.lane.length / LANE_SPEED;
      if (cost < costs[j]) {
        costs[j] = cost;
        first[j] = first[index];
      }
    }
  }
  return next;
}

/** Plan once per leg, not once per frame. Split an obstructed segment at a
 * point outside the nearest body and resolve both new sight lines. Pad for
 * steering lag, and favour climbing out of a flat asteroid belt. */
export function clearancePoints(start: Vector3, goal: Vector3, solids: Solid[]): Vector3[] {
  const points: Vector3[] = [];
  const delta = new Vector3();
  const resolve = (a: Vector3, b: Vector3, depth: number): void => {
    const length = a.distanceTo(b);
    if (depth >= 9 || length < 40 || points.length >= 32) return;
    const dir = b.clone().sub(a).normalize();
    let obstacle: Solid | null = null, along = Infinity, radius = 0;
    for (const o of solids) {
      const t = delta.subVectors(o.pos, a).dot(dir);
      if (t <= .1 || t >= length - .1 || t >= along) continue;
      const r = Math.min(o.r + MathUtils.clamp(o.r * .15, 100, 500), a.distanceTo(o.pos) - 1, b.distanceTo(o.pos) - 1);
      if (r <= 0 || delta.lengthSq() - t * t >= r * r) continue;
      obstacle = o;
      along = t;
      radius = r;
    }
    if (!obstacle) return;
    const out = a.clone().addScaledVector(dir, along).sub(obstacle.pos);
    if (out.lengthSq() < 1) {
      const axis = Math.abs(dir.y) > .9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
      out.copy(axis).addScaledVector(dir, -dir.dot(axis));
    }
    const via = out.setLength(radius * 1.16).add(obstacle.pos);
    resolve(a, via, depth + 1);
    points.push(via);
    resolve(via, b, depth + 1);
  };
  resolve(start, goal, 0);
  return points;
}

export interface Course {
  destination: Vector3;
  passage: Passage | null;
  waypoints: Vector3[];
  end: Vector3;
}

export function plotCourse(from: Vector3, to: Destination, lanes: Lane[], solids: Solid[], cruise: number): Course {
  const passage = fastestLane(from, to, lanes, cruise);
  const distance = from.distanceTo(to.pos);
  const standOff = ARRIVAL_RANGE + (to.radius ?? 0);
  const end = passage?.entry ?? to.pos.clone().lerp(from, Math.min(1, standOff / Math.max(1, distance)));
  return { destination: to.pos.clone(), passage, waypoints: clearancePoints(from, end, solids), end };
}

/** Close the throttle while turning around. Drop out of cruise early enough
 * to brake with this hull's actual speed and acceleration. */
export function followCourse(body: FlightBody, course: Course): Controls | 'board' | 'arrived' {
  const { waypoints, end, passage } = course;
  while (waypoints.length && body.pos.distanceTo(waypoints[0]) < 55) waypoints.shift();
  const point = waypoints[0] ?? end;
  const d = body.pos.distanceTo(point);
  if (!waypoints.length && d < (passage ? 165 : 52)) {
    body.throttle = 0;
    body.dropCruise();
    return passage ? 'board' : 'arrived';
  }
  const steer = body.steer(point, 2.2);
  const { cruise, accel, speed } = body.stats;
  const stop = body.vel.length() / accel;
  if (body.cruise === 'off' && d > 1100 && steer.off < .2) body.toggleCruise();
  if (d < cruise / accel + 165 || steer.off > .45) body.dropCruise();
  const braking = MathUtils.clamp((d - stop - 12) / speed, .25, 1);
  body.throttle = braking * (1 - MathUtils.smoothstep(steer.off, .25, 1.2));
  return { ...IDLE, pitch: steer.pitch, yaw: steer.yaw };
}
