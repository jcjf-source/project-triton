import { gatesFrom } from './hidden';
import type { Pilot } from './pilot';
import { findStation, SYSTEMS } from './systems';
import type { GateDef } from './types';

/** Extra cost of flying through a dead system (traffic 0) rather than ending there: routes go round it when they can. */
const DEAD_PASS = 0.5;

/**
 * Cheapest path between two systems, both ends included, or null if there is none.
 * Each jump costs 1, plus DEAD_PASS for passing through a system with no traffic,
 * so ordinary routes avoid places like Hush unless going through is clearly shorter.
 * Ties keep gate order, so results are stable.
 */
export function jumpRoute(from: string, to: string): string[] | null {
  if (!SYSTEMS[from] || !SYSTEMS[to]) return null;
  const cost = new Map<string, number>([[from, 0]]);
  const prev = new Map<string, string>();
  const done = new Set<string>();
  while (true) {
    let at: string | null = null;
    for (const [id, c] of cost) if (!done.has(id) && (at === null || c < cost.get(at)!)) at = id;
    if (at === null || at === to) break;
    done.add(at);
    const through = at !== from && SYSTEMS[at]?.traffic === 0 ? DEAD_PASS : 0;
    for (const g of gatesFrom(at)) {
      const c = cost.get(at)! + 1 + through;
      if (done.has(g.to) || c >= (cost.get(g.to) ?? Infinity)) continue;
      cost.set(g.to, c);
      prev.set(g.to, at);
    }
  }
  if (!cost.has(to)) return null;
  const path = [to];
  while (path[0] !== from) path.unshift(prev.get(path[0])!);
  return path;
}

/** The gate to take out of `from` to head for `to`, or null if you are there already. */
export function routeGate(from: string, to: string): GateDef | null {
  const path = jumpRoute(from, to);
  if (!path || path.length < 2) return null;
  return gatesFrom(from).find((g) => g.to === path[1]) ?? null;
}

/** Systems the pilot has been to: anywhere a jump started or ended, and where they are docked. */
export function visitedSystems(p: Pilot): Set<string> {
  const seen = new Set(p.jumps.flatMap((j) => [j.from, j.to]));
  const here = findStation(p.lastStation);
  if (here) seen.add(here.system.id);
  return seen;
}
