import { questDone } from './campaign';
import { career } from './career';
import { landmarkSurveys, scannerOf, sitesIn } from './exploration';
import { HIDDEN_GATES, type HiddenGate } from './hidden';
import type { Pilot } from './pilot';
import { SYSTEMS } from './systems';
import type { GateDef, SystemDef, Vec3 } from './types';

/*
 * Finding hidden systems. Each unlisted gate goes through three states:
 *
 *   unknown   nothing says it is there
 *   marked    a clue led to it, or a scanner pulse passed over it
 *   awake     scanned up close; from then on it works like any gate
 *
 * The state is kept in the career's `revealed` and `found` lists, next to the
 * signals, so saves and backups needed no new fields.
 */

/** The id a gate goes by in the pilot's `revealed` and `found` lists. */
export const gateKey = (g: HiddenGate) => `${g.host}/gate-${g.id}`;

const surveyed = (p: Pilot, system: string) => {
  const found = career(p).found;
  return sitesIn(SYSTEMS[system]).every((s) => found.includes(s.id));
};

/** What gives each gate away: recovering its host's whole survey story, or one thing particular to it. */
const CLUES: Record<string, (p: Pilot) => boolean> = {
  'halden-lammas': (p) => surveyed(p, 'halden') || landmarkSurveys(SYSTEMS.halden).some((s) => career(p).found.includes(s.id)),
  'brackwater-undertow': (p) => surveyed(p, 'brackwater') || questDone(p, 'two-sorrels'),
  'glasswing-windfall': (p) => surveyed(p, 'glasswing') || questDone(p, 'okon-scale'),
};

export const gateAwake = (p: Pilot, g: HiddenGate): boolean => career(p).found.includes(gateKey(g));
export const gateMarked = (p: Pilot, g: HiddenGate): boolean => !gateAwake(p, g) && career(p).revealed.includes(gateKey(g));

/** Unlisted gates in a system that are marked and still asleep. */
export const markedGates = (p: Pilot, system: string): HiddenGate[] => HIDDEN_GATES.filter((g) => g.host === system && gateMarked(p, g));

/** Marks any gate whose clue has just come together. Returns the new ones. */
export function followClues(p: Pilot): HiddenGate[] {
  const c = career(p);
  const fresh = HIDDEN_GATES.filter((g) => !gateAwake(p, g) && !gateMarked(p, g) && CLUES[g.id](p));
  c.revealed.push(...fresh.map(gateKey));
  return fresh;
}

/** A scanner pulse finds a sleeping gate the way it finds any signal, clue or no clue. */
export function pulseGates(p: Pilot, system: string, at: Vec3): HiddenGate[] {
  const range = scannerOf(p).range;
  const fresh = HIDDEN_GATES.filter((g) => g.host === system && !gateAwake(p, g) && !gateMarked(p, g)
    && Math.hypot(...g.pos.map((v, i) => v - at[i])) < range);
  career(p).revealed.push(...fresh.map(gateKey));
  return fresh;
}

/** Finishes the close scan that wakes a gate. The recording is worth something; where it leads is not in it. */
export function wakeGate(p: Pilot, g: HiddenGate): void {
  if (gateAwake(p, g)) return;
  const c = career(p);
  c.revealed = c.revealed.filter((id) => id !== gateKey(g));
  c.found.push(gateKey(g));
  c.data.push({ id: gateKey(g), name: 'Unlisted carrier recording', system: g.host, value: g.value });
}

/** The gates a pilot can use in a system: the charted ones and any they have woken. */
export function usableGates(p: Pilot, system: string): GateDef[] {
  return [...SYSTEMS[system].gates, ...HIDDEN_GATES.filter((g) => g.host === system && gateAwake(p, g))];
}

/** The systems on this pilot's chart. Hidden ones join once their gate is awake. */
export function chartedSystems(p: Pilot): SystemDef[] {
  return Object.values(SYSTEMS).filter((s) => !s.hidden || HIDDEN_GATES.some((g) => g.to === s.id && gateAwake(p, g)));
}
