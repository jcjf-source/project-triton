import { gatesFrom } from './hidden';
import type { Pilot } from './pilot';
import { findStation, SYSTEMS } from './systems';
import type { GateDef } from './types';

/** Fewest-jumps path between two systems, both ends included. Null if there is none. */
export function jumpRoute(from: string, to: string): string[] | null {
  if (!SYSTEMS[from] || !SYSTEMS[to]) return null;
  const prev = new Map<string, string>([[from, '']]);
  const queue = [from];
  while (queue.length) {
    const at = queue.shift()!;
    if (at === to) break;
    for (const g of gatesFrom(at)) {
      if (prev.has(g.to)) continue;
      prev.set(g.to, at);
      queue.push(g.to);
    }
  }
  if (!prev.has(to)) return null;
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
