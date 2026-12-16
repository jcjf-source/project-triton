export type Vec3 = [number, number, number];
export type GoodId = 'rations' | 'alloy' | 'coolant' | 'medicine';
export type Tier = 1 | 2 | 3;

export interface StationDef {
  id: string;
  name: string;
  bar: string;
  blurb: string;
  pos: Vec3;
  /** Multiplier on each good's base price. Below 1 = produced here. */
  prices: Record<GoodId, number>;
}
export interface LaneDef { id: string; name: string; from: Vec3; to: Vec3; rings: number }
export interface GateDef { id: string; name: string; pos: Vec3; to: string; toGate: string }
export interface PlanetDef {
  name: string; pos: Vec3; radius: number;
  low: string; high: string; air: string; seed: number;
}
export interface FieldDef { name: string; pos: Vec3; radius: number; count: number }
export interface PirateZone { pos: Vec3; count: number }

export interface SystemDef {
  id: string;
  name: string;
  sun: { pos: Vec3; radius: number; color: string };
  nebula: [string, string];
  ambient: string;
  stations: StationDef[];
  lanes: LaneDef[];
  gates: GateDef[];
  planets: PlanetDef[];
  fields: FieldDef[];
  pirates: PirateZone[];
}

export interface Loadout { gun: Tier; shield: Tier; hold: Tier }

/** Everything a gate sees when a ship goes through it. One is kept for every jump, forever. */
export interface JumpRecord {
  n: number;
  from: string;
  to: string;
  at: number;
  callsign: string;
  paint: string;
  /** Missing from jumps made before the shipyard opened. */
  ship?: string;
  loadout: Loadout;
  hull: number;
  cargo: Partial<Record<GoodId, number>>;
}
