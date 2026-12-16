/*
 * ############################  SPOILERS  ############################
 * This file decides when things go wrong, and which things.
 * If you want the game to surprise you, stop reading here.
 * ####################################################################
 */
import { roll, type Pilot } from './pilot';
import type { JumpRecord } from './types';

export type Wrong = 'phantom' | 'twin' | 'long-transit' | 'dock' | 'bar' | 'counter' | 'return';

const CALM_JUMPS = 2;

/** Call after recordJump. Widens the wound a little, then decides what (if anything) comes of it. */
export function afterJump(p: Pilot, rec: JumpRecord): Wrong | null {
  for (const id of [rec.from, rec.to]) {
    p.seep[id] = Math.min(1, (p.seep[id] ?? 0) + 0.012 + roll(p) * 0.016);
  }
  const luck = roll(p);
  const pick = roll(p);
  if (rec.n < p.firstWrong) return null;

  const first = p.lastWrong === 0;
  const since = rec.n - p.lastWrong;
  if (!first && since <= CALM_JUMPS) return null;
  const s = seepOf(p, rec.to);
  if (!first && luck > 0.2 + s * 0.7) return null;

  const pool: Wrong[] = ['phantom', 'twin', 'long-transit', 'dock', 'bar', 'counter'];
  if (!first && s > 0.3) pool.push('return', 'return');
  const wrong = first ? (['twin', 'dock', 'counter'] as Wrong[])[Math.floor(pick * 3)] : pool[Math.floor(pick * pool.length)];
  p.lastWrong = rec.n;
  // These wait for the next time you dock.
  if ((wrong === 'dock' || wrong === 'bar') && !p.armed.includes(wrong)) p.armed.push(wrong);
  return wrong;
}

export function seepOf(p: Pilot, system: string): number {
  return p.seep[system] ?? 0;
}

export function takeArmed(p: Pilot, what: Wrong): boolean {
  const i = p.armed.indexOf(what);
  if (i < 0) return false;
  p.armed.splice(i, 1);
  return true;
}

/** An earlier you, preferring one that differs from how you look today. */
export function pastSelf(p: Pilot): JumpRecord {
  const now = JSON.stringify([p.paint, p.loadout]);
  const different = p.jumps.filter((j) => JSON.stringify([j.paint, j.loadout]) !== now);
  const pool = different.length ? different : p.jumps;
  return pool[Math.floor(roll(p) * pool.length)];
}

export function wrongClearance(p: Pilot, station: string): string {
  const lines = [
    `${station}: ${p.callsign}, we have you in bay four already. Do you need a second bay?`,
    `${station}: Cleared to dock, ${p.callsign}. Same as ten minutes ago.`,
    `${station}: ${p.callsign}, cleared. Please ask your passenger to stop transmitting.`,
  ];
  return lines[Math.floor(roll(p) * lines.length)];
}

export function wrongRumor(p: Pilot): { who: string; text: string } {
  const lines = [
    { who: 'Bartender', text: 'You left this last time. No, you were sitting right there. You said you would be back for it.' },
    { who: 'Dockhand', text: `Funny. Somebody's been calling the open channel all shift, real faint, just counting. Got as far as ${p.jumps.length}.` },
    { who: 'Old hauler', text: 'You sleep all right, after a gate? I used to. I used to think it was quick.' },
  ];
  return lines[Math.floor(roll(p) * lines.length)];
}
