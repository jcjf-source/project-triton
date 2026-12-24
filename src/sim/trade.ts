import { career } from './career';
import { jumpsBetween } from './regions';
import { hash, makeRng } from './rng';
import { hullOf, HULLS, swapCost, type ShipId } from './hulls';
import { cargoUsed, holdSize, HULL_MAX, missilesOf, type Pilot } from './pilot';
import { openSystems } from './hidden';
import { SYSTEMS } from './systems';
import type { Economy, GoodId, Loadout, StationDef, Tier } from './types';

/**
 * Goods. `depth` is how many units it takes to move a station's price as far
 * as it will go: deep markets (cheap bulk goods) shrug off a full hold, thin
 * ones (luxuries) sag after a dozen crates.
 */
export const GOODS: Record<GoodId, { name: string; base: number; depth: number }> = {
  rations: { name: 'Rations', base: 22, depth: 160 },
  water: { name: 'Water Ice', base: 14, depth: 200 },
  ore: { name: 'Raw Ore', base: 30, depth: 160 },
  alloy: { name: 'Hull Alloy', base: 48, depth: 120 },
  coolant: { name: 'Coolant', base: 70, depth: 100 },
  fuel: { name: 'Fuel Cells', base: 56, depth: 110 },
  machinery: { name: 'Machinery', base: 95, depth: 80 },
  electronics: { name: 'Electronics', base: 140, depth: 60 },
  medicine: { name: 'Medicine', base: 115, depth: 70 },
  luxuries: { name: 'Luxury Goods', base: 190, depth: 45 },
};
export const GOOD_IDS = Object.keys(GOODS) as GoodId[];

/** Price multipliers by economy. Below 1: made here. Above 1: wanted here. */
export const ECONOMIES: Record<Economy, { name: string; mult: Record<GoodId, number> }> = {
  agri: { name: 'Agricultural', mult: { rations: 0.65, water: 0.8, ore: 1.1, alloy: 1.15, coolant: 1.05, fuel: 1.15, machinery: 1.25, electronics: 1.15, medicine: 1.1, luxuries: 1.0 } },
  industrial: { name: 'Industrial', mult: { rations: 1.25, water: 1.2, ore: 1.3, alloy: 1.15, coolant: 1.0, fuel: 1.1, machinery: 0.7, electronics: 0.8, medicine: 1.15, luxuries: 1.1 } },
  refinery: { name: 'Refinery', mult: { rations: 1.3, water: 1.15, ore: 1.35, alloy: 0.65, coolant: 1.2, fuel: 0.75, machinery: 1.1, electronics: 1.1, medicine: 1.25, luxuries: 1.1 } },
  mining: { name: 'Mining', mult: { rations: 1.35, water: 0.75, ore: 0.6, alloy: 1.05, coolant: 1.1, fuel: 1.2, machinery: 1.35, electronics: 1.15, medicine: 1.3, luxuries: 1.2 } },
  research: { name: 'Research', mult: { rations: 1.3, water: 1.2, ore: 1.1, alloy: 1.2, coolant: 0.7, fuel: 1.15, machinery: 1.15, electronics: 0.75, medicine: 1.0, luxuries: 1.05 } },
  medical: { name: 'Medical', mult: { rations: 1.2, water: 1.1, ore: 1.1, alloy: 1.15, coolant: 1.3, fuel: 1.2, machinery: 1.15, electronics: 1.25, medicine: 0.6, luxuries: 1.0 } },
  frontier: { name: 'Frontier', mult: { rations: 1.45, water: 0.8, ore: 0.85, alloy: 1.35, coolant: 1.3, fuel: 1.4, machinery: 1.4, electronics: 1.35, medicine: 1.45, luxuries: 1.3 } },
  military: { name: 'Military', mult: { rations: 1.25, water: 1.1, ore: 1.0, alloy: 1.35, coolant: 1.25, fuel: 1.4, machinery: 0.85, electronics: 1.3, medicine: 1.4, luxuries: 1.05 } },
  capital: { name: 'Capital', mult: { rations: 1.2, water: 1.2, ore: 1.25, alloy: 1.2, coolant: 1.1, fuel: 1.2, machinery: 1.1, electronics: 0.85, medicine: 0.9, luxuries: 1.45 } },
  tourism: { name: 'Tourism', mult: { rations: 1.2, water: 1.25, ore: 1.15, alloy: 1.1, coolant: 1.1, fuel: 1.25, machinery: 1.1, electronics: 1.15, medicine: 1.2, luxuries: 0.7 } },
};
const ECONOMY_IDS = Object.keys(ECONOMIES) as Economy[];

/** The first stations predate the economy field. */
/** Economies for the stations in systems.ts and starmap/, chosen to match what each one is. */
const KNOWN: Record<string, Economy> = {
  'low-harbor': 'agri',
  'cutters-yard': 'refinery',
  'farrow-relay': 'research',
  'saint-brannoc': 'medical',
  haymarket: 'agri',
  tidewater: 'agri',
  'corvane-deep': 'mining',
  grindstone: 'refinery',
  'rook-hollow': 'frontier',
  'saltmarsh-still': 'medical',
  'concord-spire': 'capital',
  'vellum-gardens': 'tourism',
  'fort-aurelian': 'military',
  'anvil-yards': 'industrial',
  'triton-station': 'industrial',
  'meridian-ring': 'capital',
  'tharsis-dock': 'refinery',
  'halvorsen-memorial': 'research',
  'lumen-station': 'research',
  'parallax-observatory': 'research',
  'the-lantern': 'frontier',
};

/** True if the station's economy was chosen on purpose rather than guessed from its id. */
export function economyChosen(st: StationDef): boolean {
  return !!(st.economy ?? KNOWN[st.id]);
}

export function economyOf(st: StationDef): Economy {
  return st.economy ?? KNOWN[st.id] ?? ECONOMY_IDS[Math.abs(hash(st.id)) % ECONOMY_IDS.length];
}

/** The station's standing price multiplier for a good, before drift, events and player trading. */
export function baseMult(st: StationDef, good: GoodId): number {
  const own = st.prices[good];
  if (own !== undefined) return own;
  // A little per-station flavour so two refineries are not identical.
  const jitter = makeRng(hash(`${st.id}~${good}`))() * 0.1 - 0.05;
  return ECONOMIES[economyOf(st)].mult[good] + jitter;
}

// ---------------------------------------------------------------- market events

const EVENT_PERIOD = 1200;
export interface MarketEvent { station: string; good: GoodId; kind: 'shortage' | 'glut'; mult: number; text: string }

function allStations(): StationDef[] {
  return openSystems().flatMap((s) => s.stations);
}

/** Two or three shortages and gluts somewhere on the map, changing every twenty minutes of play. */
export function marketEvents(playSeconds: number): MarketEvent[] {
  const rnd = makeRng(hash(`events:${Math.floor(playSeconds / EVENT_PERIOD)}`));
  const stations = allStations();
  const out: MarketEvent[] = [];
  const count = 2 + Math.floor(rnd() * 2);
  for (let i = 0; i < count && stations.length; i++) {
    const st = stations[Math.floor(rnd() * stations.length)];
    const good = GOOD_IDS[Math.floor(rnd() * GOOD_IDS.length)];
    if (out.some((e) => e.station === st.id && e.good === good)) continue;
    const short = rnd() < 0.6;
    const g = GOODS[good].name.toLowerCase();
    out.push({
      station: st.id, good, kind: short ? 'shortage' : 'glut', mult: short ? 1.45 : 0.65,
      text: short ? `Shortage at ${st.name}: ${g} fetching well above the usual.` : `Glut at ${st.name}: ${g} going cheap.`,
    });
  }
  return out;
}

function eventMult(st: StationDef, good: GoodId, playSeconds: number): number {
  return marketEvents(playSeconds).find((e) => e.station === st.id && e.good === good)?.mult ?? 1;
}

// ---------------------------------------------------------------- supply and demand

const MARKET_PERIOD = 600;
const SPREAD = 0.95;
/** How far a station's price can be pushed by your own trading, either way. */
const PRESSURE_SWING = 0.35;
/** Seconds of play for pressure to fall to about a third. */
const RECOVERY = 900;

/** How much you have pushed this station's price for a good: +1 bought out, -1 flooded. Fades with time. */
export function pressure(p: Pilot | null, st: StationDef, good: GoodId, playSeconds: number): number {
  const m = p?.career?.market[st.id];
  const v = m?.p[good] ?? 0;
  return v ? v * Math.exp(-Math.max(0, playSeconds - m!.t) / RECOVERY) : 0;
}

function setPressure(p: Pilot, st: StationDef, good: GoodId, v: number): void {
  const c = career(p);
  const now = p.playSeconds;
  const m = (c.market[st.id] ??= { t: now, p: {} });
  // Bring every good up to date before moving the clock.
  for (const g of Object.keys(m.p) as GoodId[]) m.p[g] = pressure(p, st, g, now);
  m.t = now;
  if (Math.abs(v) < 1e-4) delete m.p[good];
  else m.p[good] = v;
}

/**
 * Buy price. Drifts a few percent every ten minutes of play, shifts with market
 * events, and climbs while you buy a station out. Pass the pilot to include
 * their own effect on the market.
 */
function basePrice(st: StationDef, good: GoodId, playSeconds: number): number {
  const drift = makeRng(hash(`${st.id}:${good}:${Math.floor(playSeconds / MARKET_PERIOD)}`))();
  return GOODS[good].base * baseMult(st, good) * (0.94 + drift * 0.12) * eventMult(st, good, playSeconds);
}

function atPressure(base: number, v: number, buying: boolean): number {
  const unit = base * (1 + PRESSURE_SWING * v);
  return buying ? Math.max(1, Math.ceil(unit)) : Math.floor(unit * SPREAD);
}

export function buyPrice(st: StationDef, good: GoodId, playSeconds: number, p: Pilot | null = null): number {
  return atPressure(basePrice(st, good, playSeconds), pressure(p, st, good, playSeconds), true);
}

/** Always below what the station would charge before you bought, so buying and selling straight back never pays. */
export function sellPrice(st: StationDef, good: GoodId, playSeconds: number, p: Pilot | null = null): number {
  return atPressure(basePrice(st, good, playSeconds), pressure(p, st, good, playSeconds), false);
}

/** The market moves with each crate. The preview and settlement use the same
 * simulation, with a single write to market memory when the trade is made. */
export function quoteTrade(p: Pilot, st: StationDef, good: GoodId, qty: number, side: 'buy' | 'sell') {
  const buying = side === 'buy';
  const capacity = buying ? holdSize(p) - cargoUsed(p) : p.cargo[good] ?? 0;
  const limit = Math.min(Math.floor(qty), capacity);
  let next = pressure(p, st, good, p.playSeconds);
  const base = basePrice(st, good, p.playSeconds);
  const delta = (buying ? 1 : -1) / GOODS[good].depth;
  let units = 0, total = 0;
  while (units < limit) {
    const price = atPressure(base, next, buying);
    if (buying && total + price > p.credits) break;
    total += price;
    next = Math.max(-1, Math.min(1, next + delta));
    if (Math.abs(next) < 1e-4) next = 0;
    units++;
  }
  return { units, total, next };
}

/** Buys up to qty, limited by money and space. Returns how many were bought. */
export function buy(p: Pilot, st: StationDef, good: GoodId, qty: number): number {
  const { units, total, next } = quoteTrade(p, st, good, qty, 'buy');
  if (units) {
    p.credits -= total;
    career(p).earned.trade -= total;
    setPressure(p, st, good, next);
    addBasis(p, good, units, total);
    p.cargo[good] = (p.cargo[good] ?? 0) + units;
  }
  return units;
}

/** Fold `n` units that cost `spent` in total into the average paid for a good. Call before adding them to the hold. */
export function addBasis(p: Pilot, good: GoodId, n: number, spent: number): void {
  const have = p.cargo[good] ?? 0;
  const b = (career(p).basis ??= {});
  const old = have ? b[good] ?? 0 : 0;
  b[good] = (old * have + spent) / (have + n);
}

/** Average price paid for a good in the hold, or null if there is none aboard. */
export function paidFor(p: Pilot, good: GoodId): number | null {
  return p.cargo[good] ? Math.round(career(p).basis?.[good] ?? 0) : null;
}

/** Round once per sale. The rounded per-unit average can be several credits
 * off on a full hold, especially after a series of small purchases. */
export function saleMargin(p: Pilot, good: GoodId, quote: Pick<ReturnType<typeof quoteTrade>, 'units' | 'total'>) {
  return quote.total - Math.round((career(p).basis?.[good] ?? 0) * quote.units);
}

/** Sells up to `qty`. Each unit nudges the price down. Returns how many were sold. */
export function sell(p: Pilot, st: StationDef, good: GoodId, qty: number): number {
  const { units, total, next } = quoteTrade(p, st, good, qty, 'sell');
  if (units) {
    p.credits += total;
    career(p).earned.trade += total;
    setPressure(p, st, good, next);
    p.cargo[good] = p.cargo[good]! - units;
    if (!p.cargo[good]) delete p.cargo[good];
  }
  return units;
}

/** Remember what this station was paying, so the market can show the best known place to sell. */
export function notePrices(p: Pilot, st: StationDef): void {
  const buyAt: Partial<Record<GoodId, number>> = {}, sellAt: Partial<Record<GoodId, number>> = {};
  for (const g of GOOD_IDS) {
    buyAt[g] = buyPrice(st, g, p.playSeconds, p);
    sellAt[g] = sellPrice(st, g, p.playSeconds, p);
  }
  const old = career(p).seen[st.id];
  // Keep the buy prices from the visit before, so the market can show which way things moved.
  career(p).seen[st.id] = { t: p.playSeconds, buy: buyAt, sell: sellAt, prev: old?.buy };
}

/** Which way a good's buy price has moved here since your previous visit: 1 up, -1 down, 0 flat or unknown. */
export function trend(p: Pilot, st: StationDef, good: GoodId): -1 | 0 | 1 {
  const was = career(p).seen[st.id]?.prev?.[good];
  if (!was) return 0;
  const now = buyPrice(st, good, p.playSeconds, p);
  return now > was * 1.03 ? 1 : now < was * 0.97 ? -1 : 0;
}

/** Sells everything in the hold you own (not mission freight). Returns credits made. */
export function sellAll(p: Pilot, st: StationDef): number {
  const before = p.credits;
  for (const g of Object.keys(p.cargo) as GoodId[]) sell(p, st, g, p.cargo[g] ?? 0);
  return p.credits - before;
}

/** The best price you have seen elsewhere for a good, or null if you have not been anywhere that buys it. */
export function bestKnownSale(p: Pilot, good: GoodId, except: string): { station: string; price: number; age: number } | null {
  let best: { station: string; price: number; age: number } | null = null;
  for (const [id, s] of Object.entries(career(p).seen)) {
    const price = s.sell[good];
    if (id === except || price === undefined) continue;
    if (!best || price > best.price) best = { station: id, price, age: p.playSeconds - s.t };
  }
  return best;
}

/** The broker's tip: the best run from this station to somewhere within two jumps, at today's prices. */
export function tradeTip(p: Pilot, st: StationDef): { good: GoodId; to: StationDef; buy: number; sell: number; jumps: number } | null {
  const here = Object.values(SYSTEMS).find((s) => s.stations.includes(st));
  if (!here) return null;
  let best: { good: GoodId; to: StationDef; buy: number; sell: number; jumps: number; score: number } | null = null;
  for (const sys of openSystems(here.id)) {
    const jumps = jumpsBetween(here.id, sys.id);
    if (jumps > 2) continue;
    for (const to of sys.stations) {
      if (to === st) continue;
      for (const g of GOOD_IDS) {
        const b = buyPrice(st, g, p.playSeconds, p), s2 = sellPrice(to, g, p.playSeconds, p);
        // Margin per trip, for a modest hold, per jump flown.
        const score = ((s2 - b) * Math.min(20, GOODS[g].depth / 3)) / (1 + jumps);
        if (s2 > b && (!best || score > best.score)) best = { good: g, to, buy: b, sell: s2, jumps, score };
      }
    }
  }
  return best;
}

// ---------------------------------------------------------------- shipyard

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

export const REPAINT_COST = 150;

/** New paint for the current hull. Returns false if it is the same colour or unaffordable. */
export function repaint(p: Pilot, color: string): boolean {
  if (p.paint === color || p.credits < REPAINT_COST) return false;
  p.credits -= REPAINT_COST;
  p.paint = color;
  return true;
}

export const MISSILE_PRICE = 120;

/** Fills the missile rack as far as the pilot can pay. Returns how many were bought. */
export function buyMissiles(p: Pilot): number {
  const room = hullOf(p.ship).missiles - missilesOf(p);
  const n = Math.max(0, Math.min(room, Math.floor(p.credits / MISSILE_PRICE)));
  p.credits -= n * MISSILE_PRICE;
  p.missiles = missilesOf(p) + n;
  return n;
}
