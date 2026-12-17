/**
 * The ships a pilot can own. Pure data and rules, no three.js, so the tests can check the balance.
 * Each hull trades something away: nothing is best at everything.
 */

export type ShipId = 'wren' | 'kestrel' | 'drayhorse' | 'lantern' | 'bastion';
export type HullModel = 'scout' | 'fighter' | 'freighter' | 'explorer' | 'gunship';
/** 'snarl' is the pirates' own raider drive, not sold to players. */
export type EngineVoice = 'turbine' | 'howler' | 'diesel' | 'ion' | 'snarl' | 'reactor';

/** All hulls share a spin-up time (seconds) and the same top speed inside a lane. */
export const CRUISE_CHARGE = 2.5;
export const LANE_SPEED = 2600;

export interface HullDef {
  id: ShipId;
  name: string;
  role: string;
  blurb: string;
  price: number;
  model: HullModel;
  /** Flight model numbers, the same shape as FlightStats. */
  flight: { speed: number; boost: number; cruise: number; turn: number; accel: number; roll: number; strafe: number };
  /** Damage taken is divided by this, so 1.5 means 50% more punishment before the hull goes. */
  armor: number;
  /** Multiplies the shield generator's capacity. */
  shield: number;
  /** Multiplies the hold upgrade's capacity. */
  hold: number;
  /** Gun mounts, in ship space (x right, y up, z back). Guns fire from them in turn. */
  guns: [number, number, number][];
  /** Seconds between shots across all mounts. */
  fireGap: number;
  /** Multiplies the damage of each shot. */
  gunDamage: number;
  /** Afterburner drain and energy recharge, per second. */
  boostDrain: number;
  recharge: number;
  /** Collision radius and how far back the chase camera sits. */
  radius: number;
  camera: number;
  engine: EngineVoice;
  /** Pitch of this hull's guns: small mounts sound sharp, big ones low. */
  gunPitch: number;
  /** Missile rack capacity. */
  missiles: number;
  /** Pilot's eye, in ship space, for the cockpit view. */
  cockpit: [number, number, number];
}

export const HULLS: Record<ShipId, HullDef> = {
  wren: {
    id: 'wren',
    name: 'Wren',
    role: 'Light freighter',
    blurb: 'The ship everybody learns on. Forgiving, honest, a little slow to anger.',
    price: 0,
    model: 'scout',
    flight: { speed: 90, boost: 210, cruise: 420, turn: 1.5, accel: 2.2, roll: 2.2, strafe: 0.6 },
    armor: 1,
    shield: 1,
    hold: 1,
    guns: [[-2.7, -0.4, -3], [2.7, -0.4, -3]],
    fireGap: 0.16,
    gunDamage: 1,
    boostDrain: 0.24,
    recharge: 0.17,
    radius: 9,
    camera: 19,
    engine: 'turbine',
    gunPitch: 1,
    missiles: 4,
    cockpit: [0, 1.0, -1.2],
  },
  kestrel: {
    id: 'kestrel',
    name: 'Kestrel',
    role: 'Interceptor',
    blurb: 'Four guns strapped to a reactor. Bounty hunters love it. Accountants do not.',
    price: 6400,
    model: 'fighter',
    flight: { speed: 118, boost: 290, cruise: 440, turn: 2.25, accel: 3.4, roll: 3.4, strafe: 0.85 },
    armor: 0.85,
    shield: 1.2,
    hold: 0.4,
    guns: [[-3.1, -0.3, -2.2], [3.1, -0.3, -2.2], [-1.3, -0.7, -4.6], [1.3, -0.7, -4.6]],
    fireGap: 0.1,
    gunDamage: 0.9,
    boostDrain: 0.2,
    recharge: 0.24,
    radius: 8,
    camera: 17,
    engine: 'howler',
    gunPitch: 1.14,
    missiles: 6,
    cockpit: [0, 0.85, -2.0],
  },
  drayhorse: {
    id: 'drayhorse',
    name: 'Drayhorse',
    role: 'Bulk hauler',
    blurb: 'A cargo spine with a cockpit bolted on. Hits nothing, gets hit by everything, shrugs it off.',
    price: 7800,
    model: 'freighter',
    flight: { speed: 68, boost: 140, cruise: 380, turn: 0.95, accel: 1.3, roll: 1.1, strafe: 0.35 },
    armor: 2.2,
    shield: 1.35,
    hold: 2.5,
    guns: [[-3.4, 1.9, -6.5], [3.4, 1.9, -6.5]],
    fireGap: 0.22,
    gunDamage: 1,
    boostDrain: 0.32,
    recharge: 0.13,
    radius: 15,
    camera: 30,
    engine: 'diesel',
    gunPitch: 0.84,
    missiles: 2,
    cockpit: [0, 2.0, -9.6],
  },
  lantern: {
    id: 'lantern',
    name: 'Lantern',
    role: 'Long-range explorer',
    blurb: 'Built for the dark between lanes. The fastest cruise drive money buys, and a shield to match.',
    price: 9200,
    model: 'explorer',
    flight: { speed: 96, boost: 230, cruise: 620, turn: 1.6, accel: 2.4, roll: 2.4, strafe: 0.7 },
    armor: 1.15,
    shield: 1.6,
    hold: 0.8,
    guns: [[0, -1.1, -6.2]],
    fireGap: 0.14,
    gunDamage: 1.25,
    boostDrain: 0.18,
    recharge: 0.2,
    radius: 10,
    camera: 22,
    engine: 'ion',
    gunPitch: 0.74,
    missiles: 4,
    cockpit: [0, 0.6, -6.6],
  },
  bastion: {
    id: 'bastion',
    name: 'Bastion',
    role: 'Heavy gunship',
    blurb: 'Three turrets, a reactor you can feel through your boots, and armour plate where other ships have windows. For pilots who end fights rather than start them.',
    price: 14500,
    model: 'gunship',
    flight: { speed: 84, boost: 190, cruise: 400, turn: 1.25, accel: 1.9, roll: 1.6, strafe: 0.5 },
    armor: 1.8,
    shield: 1.4,
    hold: 0.6,
    guns: [[-3.8, -0.2, -3.2], [3.8, -0.2, -3.2], [0, 1.9, -4.6]],
    fireGap: 0.15,
    gunDamage: 1.2,
    boostDrain: 0.26,
    recharge: 0.19,
    radius: 11,
    camera: 24,
    engine: 'reactor',
    gunPitch: 0.92,
    missiles: 8,
    cockpit: [0, 1.85, -0.4],
  },
};

export const SHIP_IDS = Object.keys(HULLS) as ShipId[];
export const START_SHIP: ShipId = 'wren';

/** What a shipyard pays for your old hull. */
export const TRADE_IN = 0.6;

export function hullOf(id: string | undefined): HullDef {
  return HULLS[id as ShipId] ?? HULLS[START_SHIP];
}

/** Credits it costs to swap `from` for `to` after the trade-in. Negative means you get money back. */
export function swapCost(from: ShipId, to: ShipId): number {
  return HULLS[to].price - Math.round(HULLS[from].price * TRADE_IN);
}

/** Damage a single shot does from this hull, given the gun upgrade's base damage. */
export function shotDamage(h: HullDef, base: number): number {
  return base * h.gunDamage;
}

/** Sustained damage per second, for the shipyard's comparison table. */
export function dps(h: HullDef, base: number): number {
  return shotDamage(h, base) / h.fireGap;
}
