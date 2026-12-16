import { HULLS, START_SHIP } from './hulls';
import type { Pilot } from './pilot';
import { findStation } from './systems';

const KEY = 'project-triton.pilot';
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function savePilot(store: Store, p: Pilot): void {
  try {
    store.setItem(KEY, JSON.stringify(p));
  } catch (e) {
    console.warn('Could not save', e);
  }
}

/** Returns null for a missing, damaged or incompatible save. */
export function loadPilot(store: Store): Pilot | null {
  try {
    const p = JSON.parse(store.getItem(KEY) ?? 'null') as Pilot | null;
    if (!p || p.version !== 1 || !Array.isArray(p.jumps) || !findStation(p.lastStation)) return null;
    // Saves from before the shipyard, or with a hull that no longer exists, fly the starter ship.
    if (!p.ship || !HULLS[p.ship]) p.ship = START_SHIP;
    return p;
  } catch {
    return null;
  }
}
