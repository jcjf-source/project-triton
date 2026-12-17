import { reservedCargo, type CareerState } from './career';
import { hullOf, START_SHIP, type ShipId } from './hulls';
import { step } from './rng';
import { START_STATION } from './systems';
import type { StoryState } from './campaign';
import type { GoodId, JumpRecord, Loadout, Tier } from './types';

export interface Pilot {
  version: 1;
  callsign: string;
  paint: string;
  /** Saves from before the shipyard have no ship. Read it with hullOf(p.ship). */
  ship?: ShipId;
  /** Missiles in the rack. Missing from older saves, which start with a full rack. */
  missiles?: number;
  credits: number;
  hull: number;
  loadout: Loadout;
  cargo: Partial<Record<GoodId, number>>;
  lastStation: string;
  playSeconds: number;
  kills: number;
  jumps: JumpRecord[];
  /** Hidden state. See seepage.ts. */
  rng: number;
  seep: Record<string, number>;
  firstWrong: number;
  lastWrong: number;
  armed: string[];
  /** Jump numbers whose copies you have destroyed. Missing in older saves. See seepage.ts. */
  closed?: number[];
  /** Missions, market memory and exploration. Created on first use; see career.ts. */
  career?: CareerState;
  /** Story campaign progress. Missing in saves from before the campaign; see campaign.ts. */
  story?: StoryState;
}

export const HULL_MAX = 100;
export const SHIELD_MAX: Record<Tier, number> = { 1: 60, 2: 100, 3: 150 };
export const GUN_DAMAGE: Record<Tier, number> = { 1: 10, 2: 14, 3: 20 };
export const HOLD_SIZE: Record<Tier, number> = { 1: 20, 2: 35, 3: 60 };

/** Draw from the pilot's own random stream, so it continues correctly across saves. */
export function roll(p: Pilot): number {
  const r = step(p.rng);
  p.rng = r.state;
  return r.value;
}

export function newPilot(callsign: string, paint: string, seed: number): Pilot {
  const p: Pilot = {
    version: 1,
    callsign: callsign.trim().slice(0, 16) || 'Wayward',
    paint,
    ship: START_SHIP,
    credits: 800,
    hull: HULL_MAX,
    loadout: { gun: 1, shield: 1, hold: 1 },
    cargo: {},
    lastStation: START_STATION,
    playSeconds: 0,
    kills: 0,
    jumps: [],
    rng: seed | 0,
    seep: {},
    firstWrong: 0,
    lastWrong: 0,
    armed: [],
  };
  p.firstWrong = 5 + Math.floor(roll(p) * 6);
  return p;
}

export function recordJump(p: Pilot, from: string, to: string): JumpRecord {
  const rec: JumpRecord = {
    n: p.jumps.length + 1,
    from,
    to,
    at: Math.round(p.playSeconds),
    callsign: p.callsign,
    paint: p.paint,
    ship: p.ship ?? START_SHIP,
    loadout: { ...p.loadout },
    hull: Math.round(p.hull),
    cargo: { ...p.cargo },
  };
  p.jumps.push(rec);
  return rec;
}

/** Hold capacity: the hold upgrade scaled by the hull. */
export function holdSize(p: Pilot): number {
  return Math.round(HOLD_SIZE[p.loadout.hold] * hullOf(p.ship).hold);
}

export function shieldMax(p: Pilot): number {
  return Math.round(SHIELD_MAX[p.loadout.shield] * hullOf(p.ship).shield);
}

/** Hold space in use, including sealed mission freight. */
export function missilesOf(p: Pilot): number {
  return Math.min(p.missiles ?? hullOf(p.ship).missiles, hullOf(p.ship).missiles);
}

export function cargoUsed(p: Pilot): number {
  return Object.values(p.cargo).reduce((a, b) => a + (b ?? 0), 0) + reservedCargo(p);
}
