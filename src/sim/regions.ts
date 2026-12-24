import { gatesFrom } from './hidden';
import { START_STATION, SYSTEMS, findStation } from './systems';
import type { SystemDef } from './types';

/*
 * How far out and how rough each system is. Mission pay and exploration
 * values scale with these, so the frontier is worth the trip.
 */

/** Fewest gate jumps between two systems, or Infinity if there is no route. */
export function jumpsBetween(from: string, to: string): number {
  if (from === to) return 0;
  const seen = new Set([from]);
  let edge = [from], n = 0;
  while (edge.length) {
    n++;
    const next: string[] = [];
    for (const id of edge) {
      for (const g of gatesFrom(id)) {
        if (g.to === to) return n;
        if (!seen.has(g.to) && SYSTEMS[g.to]) { seen.add(g.to); next.push(g.to); }
      }
    }
    edge = next;
  }
  return Infinity;
}

/** Pirates per zone, summed, as 0 (patrolled) to 1 (lawless). */
export function danger(sys: SystemDef): number {
  return Math.min(1, sys.pirates.reduce((a, z) => a + z.count, 0) / 9);
}

/** Jumps from the starting system, capped so a long chain cannot run away. */
export function remoteness(sys: SystemDef): number {
  const home = findStation(START_STATION)!.system.id;
  const j = jumpsBetween(home, sys.id);
  return Number.isFinite(j) ? Math.min(5, j) : 5;
}
