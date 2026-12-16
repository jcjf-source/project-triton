import { hash, makeRng } from './rng';
import { HULLS, swapCost, type ShipId } from './hulls';
import { cargoUsed, holdSize, HULL_MAX, type Pilot } from './pilot';
import type { GoodId, Loadout, StationDef, Tier } from './types';

export const GOODS: Record<GoodId, { name: string; base: number }> = {
  rations: { name: 'Rations', base: 22 },
  alloy: { name: 'Hull Alloy', base: 48 },
  coolant: { name: 'Coolant', base: 70 },
  medicine: { name: 'Medicine', base: 115 },
};
export const GOOD_IDS = Object.keys(GOODS) as GoodId[];

const SPREAD = 0.95;
const MARKET_PERIOD = 600;

/** Buy price. Drifts a few percent every ten minutes of play, the same for everyone in that window. */
export function buyPrice(st: StationDef, good: GoodId, playSeconds: number): number {
  const drift = makeRng(hash(`${st.id}:${good}:${Math.floor(playSeconds / MARKET_PERIOD)}`))();
  return Math.round(GOODS[good].base * st.prices[good] * (0.94 + drift * 0.12));
}

export function sellPrice(st: StationDef, good: GoodId, playSeconds: number): number {
  return Math.floor(buyPrice(st, good, playSeconds) * SPREAD);
}

/** Buys up to `qty`, limited by money and space. Returns how many were bought. */
export function buy(p: Pilot, st: StationDef, good: GoodId, qty: number): number {
  const price = buyPrice(st, good, p.playSeconds);
  const n = Math.max(0, Math.min(qty, holdSize(p) - cargoUsed(p), Math.floor(p.credits / price)));
  p.credits -= n * price;
  if (n) p.cargo[good] = (p.cargo[good] ?? 0) + n;
  return n;
}

export function sell(p: Pilot, st: StationDef, good: GoodId, qty: number): number {
  const n = Math.max(0, Math.min(qty, p.cargo[good] ?? 0));
  p.credits += n * sellPrice(st, good, p.playSeconds);
  p.cargo[good] = (p.cargo[good] ?? 0) - n;
  if (!p.cargo[good]) delete p.cargo[good];
  return n;
}

export const UPGRADES: Record<keyof Loadout, { name: string; tiers: Record<Tier, string>; cost: Record<Tier, number> }> = {
  gun: { name: 'Guns', tiers: { 1: 'Tack Drivers', 2: 'Longnail Repeaters', 3: 'Sawtooth Cannons' }, cost: { 1: 0, 2: 1800, 3: 5200 } },
  shield: { name: 'Shield', tiers: { 1: 'Civilian Screen', 2: 'Escort Screen', 3: 'Bulwark' }, cost: { 1: 0, 2: 1500, 3: 4600 } },
  hold: { name: 'Hold', tiers: { 1: '20 units', 2: '35 units', 3: '60 units' }, cost: { 1: 0, 2: 1200, 3: 3800 } },
};

export function upgrade(p: Pilot, slot: keyof Loadout): boolean {
  const next = (p.loadout[slot] + 1) as Tier;
  if (next > 3 || p.credits < UPGRADES[slot].cost[next]) return false;
  p.credits -= UPGRADES[slot].cost[next];
  p.loadout[slot] = next;
  return true;
}

export function repairCost(p: Pilot): number {
  return Math.ceil((HULL_MAX - p.hull) * 2);
}

/** Repairs as much as the pilot can afford. */
export function repair(p: Pilot): void {
  const spend = Math.min(repairCost(p), p.credits);
  p.hull = Math.min(HULL_MAX, p.hull + spend / 2);
  p.credits -= spend;
}

export type ShipRefusal = 'owned' | 'credits' | 'cargo';

/** Why the pilot cannot swap to this hull right now, or null if they can. */
export function shipRefusal(p: Pilot, to: ShipId): ShipRefusal | null {
  const from = p.ship ?? 'wren';
  if (from === to) return 'owned';
  if (p.credits < swapCost(from, to)) return 'credits';
  if (cargoUsed(p) > holdSize({ ...p, ship: to })) return 'cargo';
  return null;
}

/** Trades the current hull in for another. Upgrades move across; the new hull comes fully repaired. */
export function buyShip(p: Pilot, to: ShipId): boolean {
  if (!HULLS[to] || shipRefusal(p, to)) return false;
  p.credits -= swapCost(p.ship ?? 'wren', to);
  p.ship = to;
  p.hull = HULL_MAX;
  return true;
}
