/*
 * ############################  SPOILERS  ############################
 * Gates that are not on any chart, and where they are. If you want to
 * find them yourself, stop reading here.
 * ####################################################################
 *
 * A hidden system is a normal entry in SYSTEMS with `hidden: true` and one
 * ordinary gate leading out. The gate leading in is listed here instead of in
 * its host's `gates`, so nothing that reads the host system (boards, traffic,
 * signal positions) knows about it. Finding it is in discovery.ts.
 */
import { SYSTEMS } from './systems';
import type { GateDef, SystemDef } from './types';

export interface HiddenGate extends GateDef {
  /** The charted system it sleeps in. */
  host: string;
  /** What the pilot learns when a clue leads here. */
  lead: string;
  /** What happens when the gate is scanned and wakes. */
  wake: string;
  /** Credits the carrier recording is worth to a cartographer in the host system. */
  value: number;
}

export const HIDDEN_GATES: HiddenGate[] = [
  {
    id: 'halden-lammas', host: 'halden', name: 'Lammas Gate', pos: [14000, -4200, 34000], to: 'lammas', toGate: 'lammas-halden', value: 900,
    lead: 'The Old Lane was not left pointing at nothing. Run its line on past Halden\'s last beacon and something out there is still drawing standby power.',
    wake: 'The ring was never broken. Somebody on the far side switched it off, politely, and hung a sign on it: "Closed. Please try the next one."',
  },
  {
    id: 'brackwater-undertow', host: 'brackwater', name: 'Undertow Gate', pos: [2000, 6500, 35000], to: 'undertow', toGate: 'undertow-brackwater', value: 1600,
    lead: 'The quiet ferry never took its patients to a clinic in Brackwater. Its course runs straight out of the haze, high over the lanes, and stops at an unlisted carrier.',
    wake: 'A gate painted black, with its beacon wired to a hand switch. The last ship\'s call sign has been logged as "one of us".',
  },
  {
    id: 'glasswing-windfall', host: 'glasswing', name: 'Windfall Gate', pos: [4000, 9500, -40000], to: 'windfall', toGate: 'windfall-glasswing', value: 1600,
    lead: 'The orchard\'s ice was ringing in answer to something. Follow the second note behind Parallax and there is a gate the Institute left off its own charts.',
    wake: 'The ring is furred with ice from rim to rim. As it wakes, the ice cracks along lines as neat as grafting cuts.',
  },
];

export const hiddenGate = (id: string): HiddenGate | undefined => HIDDEN_GATES.find((g) => g.id === id);

/**
 * Every gate out of a system, unlisted ones included. Use it for finding routes. Hidden systems
 * are dead ends, so a route only ever passes an unlisted gate when it was asked to go to one.
 */
export function gatesFrom(id: string): GateDef[] {
  return [...(SYSTEMS[id]?.gates ?? []), ...HIDDEN_GATES.filter((g) => g.host === id)];
}

/** The systems someone in `here` would openly talk about: everything on the chart, and where they are. */
export function openSystems(here?: string): SystemDef[] {
  return Object.values(SYSTEMS).filter((s) => !s.hidden || s.id === here);
}
