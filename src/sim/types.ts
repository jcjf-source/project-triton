import type { LookOverrides } from './look';
import type { PlanetKind, RingDef } from './planets';

export type Vec3 = [number, number, number];
export type GoodId =
  | 'rations' | 'water' | 'ore' | 'alloy' | 'coolant'
  | 'fuel' | 'machinery' | 'electronics' | 'medicine' | 'luxuries';
/** What a station makes and needs. Drives prices for any good the station does not set itself. See economy.ts. */
export type Economy = 'agri' | 'industrial' | 'refinery' | 'mining' | 'research' | 'medical' | 'frontier' | 'military' | 'tourism' | 'capital';
export type Tier = 1 | 2 | 3;

export interface Rumor { who: string; text: string }

/** What a station looks like. 'ring' (the default) is the classic spinning wheel. */
export type StationStyle = 'ring' | 'spire' | 'rock' | 'hulk' | 'platform' | 'yard' | 'observatory' | 'beacon' | 'fortress' | 'ship';

export interface StationDef {
  id: string;
  name: string;
  bar: string;
  blurb: string;
  pos: Vec3;
  /** Multiplier on a good's base price. Below 1 = produced here. Goods left out are priced from `economy`. */
  prices: Partial<Record<GoodId, number>>;
  /** Optional. Without it, economy.ts picks one from the station id. */
  economy?: Economy;
  /** Shape of the station. Left out, a ring, spindle, refinery or habitat is picked from the id. */
  style?: StationStyle;
  /** Who runs the station, when it differs from the system's faction. */
  faction?: string;
  /** Overheard at the bar. Older stations keep theirs in rumors.ts. */
  rumors?: Rumor[];
}
export interface LaneDef { id: string; name: string; from: Vec3; to: Vec3; rings: number }
export interface GateDef { id: string; name: string; pos: Vec3; to: string; toGate: string }
export interface PlanetDef {
  name: string; pos: Vec3; radius: number;
  low: string; high: string; air: string; seed: number;
  /** How the surface is drawn. Defaults to 'rocky'. See PLANET_STYLES for ready-made looks. */
  kind?: PlanetKind;
  /** Cloud cover, 0..1. */
  clouds?: number;
  /** Colour of city lights on the night side, or of lava glow on a lava world. */
  lights?: string;
  /** Polar ice, 0..1. */
  ice?: number;
  /** Gas giants: how strongly banded (0..1) and how big the great storm is (0 for none). */
  bands?: number;
  storm?: number;
  /** Ice worlds: dark streaks left by geysers, 0..1. */
  streaks?: number;
  rings?: RingDef;
  /** Axial tilt in radians. */
  tilt?: number;
}
/** A big, visible point of interest. Shown on the nav list, with a line of text when you first get close. */
export type LandmarkKind = 'wreck' | 'buoys' | 'array' | 'rig' | 'ring' | 'orchard';
export interface LandmarkDef { id: string; name: string; kind: LandmarkKind; pos: Vec3; blurb: string }
/** A region of space that is bad for ships. radiation: drains shields. ion: kills cruise and drains energy. toxic: stops shields recharging and eats the hull. */
export type HazardKind = 'radiation' | 'ion' | 'toxic';
export interface HazardDef { id: string; name: string; kind: HazardKind; pos: Vec3; radius: number }
export interface FieldDef { name: string; pos: Vec3; radius: number; count: number; color?: string }
export interface PirateZone { pos: Vec3; count: number }

export interface SystemDef {
  id: string;
  name: string;
  /** Not on the chart until the pilot finds its gate. See hidden.ts. */
  hidden?: boolean;
  /** Key into FACTIONS: who holds this system. */
  faction: string;
  /** One or two lines for maps and arrival text. */
  blurb: string;
  /** Where the system sits on the star chart. x 0..90, y 0..56, y down. */
  chart: [number, number];
  sun: { pos: Vec3; radius: number; color: string };
  /** A second star, for binary systems. */
  companion?: { pos: Vec3; radius: number; color: string };
  nebula: [string, string];
  ambient: string;
  /** Sky, haze, light shafts and colour grade. See LOOKS in look.ts. Optional. */
  look?: LookOverrides;
  stations: StationDef[];
  lanes: LaneDef[];
  gates: GateDef[];
  planets: PlanetDef[];
  fields: FieldDef[];
  pirates: PirateZone[];
  /** How busy the space between stations is, 0 (empty) to 1 (crowded). Defaults to 0.5. */
  traffic?: number;
  /** Regions to steer around. Optional. */
  hazards?: HazardDef[];
  /** Sights worth flying out to. Optional. */
  landmarks?: LandmarkDef[];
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
