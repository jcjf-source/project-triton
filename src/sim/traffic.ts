import { SYSTEMS } from './systems';
import type { SystemDef, Vec3 } from './types';

/*
 * Civilian traffic: ships that fly straight between stations and gates, as
 * opposed to the haulers that ride the lanes. Only routes that miss every
 * planet and star are used.
 */

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Closest distance from p to the segment a-b. */
export function segmentDistance(p: Vec3, a: Vec3, b: Vec3): number {
  const ab = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1)));
  const q: Vec3 = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t];
  return Math.hypot(...sub(p, q));
}

export interface TrafficRoute { from: Vec3; to: Vec3; label: string }

/** How many civilian ships a system keeps in flight. 0 for none. */
export function trafficCount(sys: SystemDef): number {
  return Math.round((sys.traffic ?? 0.5) * 8);
}

/** Every station-to-station and station-to-gate run that misses the planets, rings and stars. */
export function trafficRoutes(sys: SystemDef): TrafficRoute[] {
  const ends = [...sys.stations.map((s) => ({ pos: s.pos, name: s.name, station: true })), ...sys.gates
    // Nobody runs scheduled traffic to a dead system's gate.
    .filter((g) => SYSTEMS[g.to]?.traffic !== 0)
    .map((g) => ({ pos: g.pos, name: g.name, station: false }))];
  const bodies = [
    ...sys.planets.map((p) => ({ pos: p.pos, r: p.radius * (p.rings ? Math.max(1.1, p.rings.inner) : 1.1) + 1200 })),
    { pos: sys.sun.pos, r: sys.sun.radius * 2 },
    ...(sys.companion ? [{ pos: sys.companion.pos, r: sys.companion.radius * 2 }] : []),
  ];
  const routes: TrafficRoute[] = [];
  for (let i = 0; i < ends.length; i++) {
    for (let j = i + 1; j < ends.length; j++) {
      const a = ends[i], b = ends[j];
      if (!a.station && !b.station) continue;
      if (bodies.some((o) => segmentDistance(o.pos, a.pos, b.pos) < o.r)) continue;
      routes.push({ from: a.pos, to: b.pos, label: `${a.name} to ${b.name}` });
    }
  }
  return routes;
}
