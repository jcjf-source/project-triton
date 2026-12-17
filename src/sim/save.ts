import { HULLS, START_SHIP } from './hulls';
import type { Pilot } from './pilot';
import { findStation } from './systems';

const KEY = 'project-triton.pilot';
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function savePilot(store: Store, p: Pilot): boolean {
  try {
    store.setItem(KEY, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

/** Returns null for a missing, damaged or incompatible save. */
export function loadPilot(store: Store): Pilot | null {
  try {
    return decodePilot(store.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}

export function decodePilot(data: string): Pilot | null {
  try {
    const p = JSON.parse(data) as Pilot | null;
    if (!p || p.version !== 1 || !Array.isArray(p.jumps) || !findStation(p.lastStation)) return null;
    if (typeof p.callsign !== 'string' || typeof p.paint !== 'string' ||
        ![p.credits, p.hull, p.playSeconds, p.kills, p.rng].every(Number.isFinite) ||
        !p.cargo || !p.seep || !Array.isArray(p.armed) || !p.loadout ||
        ![p.loadout.gun, p.loadout.shield, p.loadout.hold].every(v => [1, 2, 3].includes(v))) return null;
    if (p.career && (!p.career.market || !p.career.seen || !p.career.earned ||
        ![p.career.missions, p.career.taken, p.career.data, p.career.found, p.career.revealed].every(Array.isArray))) return null;
    if (p.story && (!Number.isInteger(p.story.mission) || !Number.isInteger(p.story.step) ||
        !Array.isArray(p.story.flags) || !Array.isArray(p.story.journal))) return null;
    // Saves from before the shipyard, or with a hull that no longer exists, fly the starter ship.
    if (!p.ship || !Object.hasOwn(HULLS, p.ship)) p.ship = START_SHIP;
    return p;
  } catch {
    return null;
  }
}

/** Keep a separate checkpoint in memory if the browser denies access to storage
 * or runs out of quota. Mutating a live pilot must never mutate the checkpoint. */
export class Checkpoints {
  private memory: string | null = null;
  persisted = true;

  constructor(private store: () => Store = () => localStorage) {}

  load(): Pilot | null {
    if (this.memory) return JSON.parse(this.memory);
    try {
      return loadPilot(this.store());
    } catch {
      this.persisted = false;
      return null;
    }
  }

  save(p: Pilot): void {
    try {
      this.persisted = savePilot(this.store(), p);
    } catch {
      this.persisted = false;
    }
    this.memory = this.persisted ? null : JSON.stringify(p);
  }
}
