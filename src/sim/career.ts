import type { Pilot } from './pilot';
import type { GoodId, Vec3 } from './types';

export type MissionKind = 'courier' | 'supply' | 'bounty' | 'escort' | 'survey' | 'recover';

/** A job from a station's board. Fields beyond the first block depend on the kind. */
export interface Mission {
  id: string;
  kind: MissionKind;
  title: string;
  brief: string;
  /** Station that posted it. */
  from: string;
  /** System where the work happens. */
  system: string;
  reward: number;
  /** 1 to 3. Higher pays more and needs more standing. */
  risk: number;
  /** Seconds allowed once accepted. Unset means no time limit. */
  duration?: number;
  /** Play-seconds deadline, set on accepting. */
  deadline?: number;

  /** courier, supply and escort: where to go. */
  to?: string;
  /** courier: sealed cargo carried for the client, taking up hold space. supply: goods you must bring. */
  good?: GoodId;
  units?: number;
  cargoName?: string;
  /** bounty and survey: where. */
  pos?: Vec3;
  placeName?: string;
  /** courier: illegal cargo. Customs in lawful systems may find it. */
  contraband?: boolean;
  /** courier: carrying people rather than freight. They tip for a smooth trip. */
  passengers?: number;
  /** recover: true once the item has been picked up and is in the hold. */
  got?: boolean;
  /** Posted only for pilots the faction trusts, at better pay. */
  priority?: boolean;
  /** Faction that posted it. Older saves may lack it. */
  faction?: string;
  /** bounty: how many and who. */
  targets?: number;
  killed?: number;
  leader?: string;
}

/** A finding you have scanned but not yet sold. */
export interface DataItem { id: string; name: string; system: string; value: number }

/** Everything about missions, markets and exploration that lives in the save. */
export interface CareerState {
  v: 1;
  /** Your own effect on each station's prices. See trade.ts. */
  market: Record<string, { t: number; p: Partial<Record<GoodId, number>> }>;
  /** Prices last seen at each station you have docked at. */
  seen: Record<string, { t: number; buy: Partial<Record<GoodId, number>>; sell: Partial<Record<GoodId, number>>; prev?: Partial<Record<GoodId, number>> }>;
  missions: Mission[];
  /** The active contract pinned to the flight instruments, if any. */
  tracked?: string;
  /** Board ids already taken, finished or failed, so they do not come back. */
  taken: string[];
  done: number;
  failed: number;
  /** Signals picked up by a scanner pulse, and everything already scanned. */
  revealed: string[];
  found: string[];
  data: DataItem[];
  earned: { trade: number; missions: number; exploration: number };
  /** Average price paid for each good now in the hold. Missing in older saves. */
  basis?: Partial<Record<GoodId, number>>;
  /** Reputation with each faction, -100 to 100. Missing in older saves. */
  rep?: Record<string, number>;
}

/** The pilot's career record, created on first use so older saves keep working. */
export function career(p: Pilot): CareerState {
  return (p.career ??= {
    v: 1, market: {}, seen: {}, missions: [], taken: [], done: 0, failed: 0,
    revealed: [], found: [], data: [], earned: { trade: 0, missions: 0, exploration: 0 },
  });
}

/** Hold space taken by sealed courier freight. */
export function reservedCargo(p: Pilot): number {
  return (p.career?.missions ?? []).reduce((a, m) => a + (m.kind === 'courier' ? m.units ?? 0 : m.kind === 'recover' && m.got ? 1 : 0), 0);
}

export const RANKS = ['Unknown', 'Freelancer', 'Contractor', 'Trusted', 'Veteran', 'Legend'];

/** Standing grows with finished jobs and shrinks with failed ones. */
export function standing(p: Pilot): number {
  const c = career(p);
  return Math.max(0, c.done - c.failed * 2);
}

export function rankOf(p: Pilot): string {
  return RANKS[Math.min(RANKS.length - 1, Math.floor(Math.sqrt(standing(p) / 1.5)))];
}

// ---------------------------------------------------------------- faction reputation

export const REP_MIN = -100, REP_MAX = 100;
/** Below this a faction's boards will not deal with you. */
export const REP_HOSTILE = -40;

export function repWith(p: Pilot, faction: string | undefined): number {
  return faction ? career(p).rep?.[faction] ?? 0 : 0;
}

export function changeRep(p: Pilot, faction: string | undefined, by: number): void {
  if (!faction) return;
  const c = career(p);
  const r = (c.rep ??= {});
  r[faction] = Math.max(REP_MIN, Math.min(REP_MAX, Math.round((r[faction] ?? 0) + by)));
}

export function repLabel(v: number): string {
  if (v <= REP_HOSTILE) return 'Hostile';
  if (v < -10) return 'Wary';
  if (v < 10) return 'Neutral';
  if (v < 40) return 'Friendly';
  if (v < 75) return 'Trusted';
  return 'Allied';
}

/** Pay multiplier from reputation: up to a quarter more from friends, less from people who distrust you. */
export function repPay(v: number): number {
  return 1 + v / 400;
}
