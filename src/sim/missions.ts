import { career, changeRep, REP_HOSTILE, repPay, repWith, standing, type Mission } from './career';
import { randomSpot } from './exploration';
import { danger, jumpsBetween, remoteness } from './regions';
export { jumpsBetween } from './regions';
import { openSystems } from './hidden';
import { hullOf } from './hulls';
import { cargoUsed, holdSize, type Pilot } from './pilot';
import { hash, makeRng } from './rng';
import { findStation, SYSTEMS } from './systems';
import { baseMult, economyOf, GOOD_IDS, GOODS } from './trade';
import type { StationDef, SystemDef, Vec3 } from './types';
import { FACTIONS } from './factions';

/*
 * Mission boards. Each station posts a handful of jobs that change every
 * fifteen minutes of play. Boards are built from the station's id and the time
 * window, so they work for any system added to systems.ts.
 */

const BOARD_PERIOD = 900;
export const MAX_ACTIVE = 4;
/** Within this distance of a survey mark, a scan completes the job. */
export const MARK_RANGE = 600;

const PRIVATE = ['a private client', 'a shipping broker', 'an insurance assessor', 'a family firm', 'someone who paid in cash'];

/** Who is paying: mostly the local faction or the station itself, sometimes someone who would rather not say. */
function clientFor(rnd: () => number, sys: SystemDef, st: StationDef): string {
  const r = rnd();
  const faction = FACTIONS[st.faction ?? sys.faction];
  if (r < 0.45 && faction) return `the ${faction.name}`;
  if (r < 0.75) return `the ${st.name} office`;
  return pick(rnd, PRIVATE);
}
const SEALED = ['Sealed freight', 'Diplomatic pouches', 'Sample cases', 'Relay components', 'Personal effects', 'Unmarked crates'];
const OUTLAWS = ['Red Ossory', 'Ma Kettle', 'The Tallyman', 'Sorrel Vane', 'Blackwater Jim', 'Hesper Grail', 'Coldhand', 'Little Absalom'];
const PASSENGERS = ['nervous auditor', 'retired gate engineer', 'pilgrim', 'off-shift miner', 'travelling surgeon', 'insurance adjuster'];
/** Passengers tip if the hull is at least this healthy when you dock. */
export const COMFORT_HULL = 75;
const CONTRABAND = ['Unlicensed stims', 'Gate-ring offcuts', 'Directorate case files', 'Unregistered weapons', 'Ward Six samples'];
const WRECKS = ['Margery Dawe', 'Kindly Light', 'Ninth of March', 'Hollis & Daughters', 'Small Mercy', 'Glass Heron'];
const ITEMS = ['flight recorder', 'cargo manifest', 'captain\'s log', 'sealed strongbox'];
const MARKS = ['K-7', 'Lantern', 'Old Nine', 'Sedge', 'Calder', 'Whist', 'Mile Zero', 'Fallow'];

type V = Vec3;
const pick = <T>(rnd: () => number, list: T[]): T => list[Math.floor(rnd() * list.length)];
const dist = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const round10 = (n: number) => Math.round(n / 10) * 10;

/** The jobs on a station's board right now, minus any you have already taken. */
export function boardAt(p: Pilot, st: StationDef): Mission[] {
  const here = findStation(st.id)!.system;
  const window = Math.floor(p.playSeconds / BOARD_PERIOD);
  const rnd = makeRng(hash(`board:${st.id}:${window}`));
  const faction = st.faction ?? here.faction;
  const rep = repWith(p, faction);
  // Standing anywhere opens riskier work; a faction that trusts you opens it sooner.
  const maxRisk = Math.min(3, 1 + Math.floor(standing(p) / 4) + (rep >= 40 ? 1 : 0));
  const others = openSystems(here.id).flatMap((sys) => sys.stations.map((s) => ({ s, sys, jumps: jumpsBetween(here.id, sys.id) })))
    .filter((o) => o.s.id !== st.id && o.jumps <= 3);
  const near = openSystems(here.id).filter((sys) => jumpsBetween(here.id, sys.id) <= 1);
  // Bounties go where the pirates are. A patrolled system posts none of its own.
  const lawless = near.filter((sys) => sys.pirates.length);
  const out: Mission[] = [];
  // Busy hubs post more work than lonely outposts.
  const count = 4 + Math.floor(rnd() * 3) + (here.stations.length >= 3 ? 1 : 0);

  for (let i = 0; i < count; i++) {
    const id = `${st.id}:${window}:${i}`;
    const risk = 1 + Math.floor(rnd() * maxRisk);
    const roll = rnd();
    let m: Mission | null = null;

    // Free Captains and frontier stations deal in things other people will not carry.
    const shady = faction === 'free-captains' || economyOf(st) === 'frontier';
    if (shady && rnd() < 0.35 && others.length) {
      const o = pick(rnd, others);
      const units = 2 + Math.floor(rnd() * 5);
      const cargo = pick(rnd, CONTRABAND);
      const span = dist(st.pos, o.s.pos) / 1000;
      m = {
        id, kind: 'courier', contraband: true, from: st.id, system: o.sys.id, to: o.s.id, units, cargoName: cargo, risk: Math.max(2, risk),
        title: `Smuggle: ${o.s.name}`,
        brief: `${cargo}, ${units} units, to a buyer at ${o.s.name} in ${o.sys.name}. Customs in patrolled space scan arrivals at the gate. Get caught and you lose the cargo, a fine and some friends.`,
        reward: round10((300 + o.jumps * 520 + span * 12 + units * 40) * (0.9 + risk * 0.2)),
        duration: Math.round(420 + o.jumps * 500 + span * 7),
      };
    } else if (roll >= 0.9 && roll < 0.96) {
      // Recovery: fetch something from a wreck and bring it back here.
      const sys = pick(rnd, near);
      const wreck = pick(rnd, WRECKS), item = pick(rnd, ITEMS);
      m = {
        id, kind: 'recover', from: st.id, system: sys.id, to: st.id, pos: randomSpot(sys, rnd), risk,
        placeName: `Wreck of the ${wreck}`, cargoName: item,
        title: `Recover: the ${wreck}`,
        brief: `The ${wreck} went dark in ${sys.name}. Find the wreck, scan it (V) to pull the ${item}, and bring it back to ${st.name}.${risk > 1 ? ' Scavengers have been seen nearby.' : ''}`,
        reward: round10((420 + (sys.id === here.id ? 0 : 280) + risk * 160) * (1 + remoteness(sys) * 0.1) * (1 + danger(sys) * 0.35)),
        duration: 2100,
      };
    } else if (roll >= 0.19 && roll < 0.28 && others.length) {
      // Passengers ride in the hold, two units of space each, and tip for a smooth trip.
      const o = pick(rnd, others);
      const n = 1 + Math.floor(rnd() * 3);
      const who = pick(rnd, PASSENGERS);
      const span = dist(st.pos, o.s.pos) / 1000;
      m = {
        id, kind: 'courier', passengers: n, from: st.id, system: o.sys.id, to: o.s.id, units: n * 2, cargoName: who, risk,
        title: `Passage: ${o.s.name}`,
        brief: `${n > 1 ? `${n} ${who}s` : `A ${who}`} need${n > 1 ? '' : 's'} passage to ${o.s.name} in ${o.sys.name}. Two units of hold space each. Arrive with your hull above ${COMFORT_HULL}% and they add a third on top.`,
        reward: round10((180 + o.jumps * 340 + span * 10 + n * 90) * (0.8 + risk * 0.2)),
        duration: Math.round(300 + o.jumps * 420 + span * 6),
      };
    } else if (roll < 0.28 && others.length) {
      const o = pick(rnd, others);
      const units = 2 + Math.floor(rnd() * 8);
      const span = dist(st.pos, o.s.pos) / 1000;
      const cargo = pick(rnd, SEALED);
      m = {
        id, kind: 'courier', from: st.id, system: o.sys.id, to: o.s.id, units, cargoName: cargo, risk,
        title: `Courier: ${o.s.name}`,
        brief: `${cargo}, ${units} units, for ${clientFor(rnd, here, st)}. Deliver to ${o.s.name} in ${o.sys.name}.${danger(o.sys) > 0.6 ? ' Hazard pay included: it is rough out there.' : ''} No questions, no peeking.`,
        reward: round10((140 + o.jumps * 320 + span * 9 + units * 14) * (0.8 + risk * 0.2) * (1 + danger(o.sys) * 0.35)),
        duration: Math.round(360 + o.jumps * 480 + span * 7),
      };
    } else if (roll < 0.48) {
      // Supply contracts want what this station is short of.
      const wanted = GOOD_IDS.filter((g) => baseMult(st, g) > 1.05);
      const good = pick(rnd, wanted.length ? wanted : GOOD_IDS);
      const units = Math.max(4, Math.round((6 + rnd() * 14) * Math.min(2, 60 / GOODS[good].base)));
      m = {
        id, kind: 'supply', from: st.id, system: here.id, to: st.id, good, units, risk: 1,
        title: `Supply: ${units} ${GOODS[good].name}`,
        brief: `${st.name} is short of ${GOODS[good].name.toLowerCase()}. Bring ${units} units here and the quartermaster pays well over market.`,
        reward: round10(units * GOODS[good].base * 1.7),
      };
    } else if (roll < 0.72 && lawless.length) {
      const sys = pick(rnd, lawless);
      const rough = danger(sys);
      const zone = sys.pirates.length ? pick(rnd, sys.pirates).pos : randomSpot(sys, rnd);
      const pos: V = [zone[0] + Math.round((rnd() - 0.5) * 3000), zone[1] + Math.round((rnd() - 0.5) * 600), zone[2] + Math.round((rnd() - 0.5) * 3000)];
      const leader = pick(rnd, OUTLAWS);
      const targets = risk + Math.floor(rnd() * 2) + (rough > 0.6 ? 1 : 0);
      m = {
        id, kind: 'bounty', from: st.id, system: sys.id, pos, leader, targets, killed: 0, risk,
        placeName: `${leader}'s hideout`,
        title: `Bounty: ${leader}`,
        brief: `${leader} and ${targets > 1 ? `${targets - 1} wingm${targets > 2 ? 'en' : 'an'}` : 'nobody else'} have been hitting traffic in ${sys.name}. Last seen at the marked position. Paid on confirmation of every kill.`,
        reward: round10((260 + targets * 210) * (0.7 + risk * 0.35) * (1 + rough * 0.4) + (sys.id === here.id ? 0 : 200)),
        duration: 1500,
      };
    } else if (roll < 0.86) {
      // Escorts stay inside the system: to another station, or out to a gate.
      const dests = [
        ...here.stations.filter((s) => s.id !== st.id).map((s) => ({ id: s.id, name: s.name, pos: s.pos })),
        ...here.gates.map((g) => ({ id: g.id, name: g.name, pos: g.pos })),
      ];
      if (!dests.length) continue;
      const d = pick(rnd, dests);
      const span = dist(st.pos, d.pos) / 1000;
      m = {
        id, kind: 'escort', from: st.id, system: here.id, to: d.id, placeName: d.name, risk,
        leader: pick(rnd, ['Patient Margaret', 'Second Mortgage', 'Ox of Heaven', 'Slow Thunder', 'Plain Dealing', 'Auntie Vee', 'Good Intentions']),
        title: `Escort to ${d.name}`,
        brief: `A freighter for ${clientFor(rnd, here, st)} leaves with you when you launch from ${st.name} and needs to reach ${d.name} in one piece. Expect company on the way. Stay close.`,
        reward: round10((380 + span * 22) * (0.7 + risk * 0.35) * (0.8 + danger(here) * 0.6)),
      };
      m.title = `Escort the ${m.leader}`;
    } else {
      const sys = pick(rnd, near);
      const mark = pick(rnd, MARKS);
      m = {
        id, kind: 'survey', from: st.id, system: sys.id, pos: randomSpot(sys, rnd), risk: 1,
        placeName: `Survey mark ${mark}`,
        title: `Survey: mark ${mark}`,
        brief: `The cartographers want a close scan of survey mark ${mark} in ${sys.name}. Fly to the mark and run your scanner (V) within ${MARK_RANGE} m.`,
        reward: round10((260 + (sys.id === here.id ? 0 : 260) + rnd() * 200) * (1 + remoteness(sys) * 0.12)),
        duration: 1800,
      };
    }
    if (m && !career(p).taken.includes(id)) {
      m.faction = faction;
      m.reward = round10(m.reward * repPay(rep));
      out.push(m);
    }
  }
  // Factions that trust you save their best work for you.
  if (rep >= 40) {
    const best = out.filter((m) => m.kind !== 'supply' && !m.contraband).sort((a, b) => b.reward - a.reward)[0];
    if (best) {
      best.priority = true;
      best.title = `Priority: ${best.title}`;
      best.reward = round10(best.reward * 1.5);
    }
  }
  return out;
}

/** Jobs each hull is built for, so the board can point them out. */
const FITS: Record<string, (m: Mission) => boolean> = {
  kestrel: (m) => m.kind === 'bounty' || m.kind === 'escort',
  bastion: (m) => m.kind === 'bounty' || m.kind === 'escort' || m.kind === 'recover',
  drayhorse: (m) => m.kind === 'supply' || (m.kind === 'courier' && (m.units ?? 0) >= 6),
  lantern: (m) => m.kind === 'survey' || m.kind === 'recover' || (m.kind === 'courier' && jumpsBetween(findStation(m.from)?.system.id ?? '', m.system) >= 2),
};

/** True if the pilot's ship is especially good at this job. */
export function suitsShip(p: Pilot, m: Mission): boolean {
  return FITS[hullOf(p.ship).id]?.(m) ?? false;
}

/** Why a job cannot be taken right now, or null if it can. */
export function cannotAccept(p: Pilot, m: Mission): string | null {
  const c = career(p);
  if (repWith(p, m.faction) <= REP_HOSTILE) return `The ${FACTIONS[m.faction!]?.name ?? 'locals'} will not deal with you.`;
  if (c.missions.length >= MAX_ACTIVE) return `You can carry ${MAX_ACTIVE} jobs at once.`;
  if (m.kind === 'courier' && holdSize(p) - cargoUsed(p) < (m.units ?? 0)) return 'Not enough room in the hold.';
  if (m.kind === 'supply' && (m.units ?? 0) > holdSize(p)) return `Needs ${m.units} units of hold space. This ship has ${holdSize(p)}.`;
  if (m.kind === 'escort' && c.missions.some((o) => o.kind === 'escort')) return 'One escort at a time.';
  return null;
}

export function accept(p: Pilot, m: Mission): boolean {
  if (cannotAccept(p, m)) return false;
  const c = career(p);
  c.taken.push(m.id);
  // Only the last few windows of ids can ever come back, so keep the list short.
  if (c.taken.length > 200) c.taken.splice(0, c.taken.length - 200);
  c.missions.push({ ...m, deadline: m.duration ? p.playSeconds + m.duration : undefined });
  return true;
}

/** Pays out and removes a mission. Returns the reward. */
export function complete(p: Pilot, m: Mission): number {
  const c = career(p);
  if (c.tracked === m.id) delete c.tracked;
  c.missions = c.missions.filter((o) => o.id !== m.id);
  c.done++;
  changeRep(p, m.faction, 3 + m.risk * 2);
  // Hunting outlaws is popular with nearly everyone except the outlaws.
  if (m.kind === 'bounty' && m.faction !== 'free-captains') changeRep(p, 'free-captains', -3);
  p.credits += m.reward;
  c.earned.missions += m.reward;
  return m.reward;
}

export function fail(p: Pilot, m: Mission): void {
  const c = career(p);
  if (c.tracked === m.id) delete c.tracked;
  c.missions = c.missions.filter((o) => o.id !== m.id);
  c.failed++;
  changeRep(p, m.faction, -6);
}

/** Gives a job back. Counts as a failure, but less embarrassing than missing the deadline. */
export function abandon(p: Pilot, m: Mission): void {
  fail(p, m);
}

/** Jobs that ran out of time. Removes them and returns them so the game can say so. */
export function expire(p: Pilot): Mission[] {
  const late = career(p).missions.filter((m) => m.deadline !== undefined && p.playSeconds > m.deadline);
  for (const m of late) fail(p, m);
  return late;
}

/** Called on docking: hands over courier freight and recovered items bound for this station. Returns the finished jobs. */
export function deliverCourier(p: Pilot, st: StationDef): Mission[] {
  const due = career(p).missions.filter((m) => m.to === st.id && (m.kind === 'courier' || (m.kind === 'recover' && m.got)));
  for (const m of due) {
    if (m.passengers && p.hull >= COMFORT_HULL) m.reward = round10(m.reward * 4 / 3);
    complete(p, m);
    if (m.contraband) changeRep(p, 'free-captains', 4);
  }
  return due;
}

/** recover: the item is aboard. Takes one unit of hold space until delivered. */
export function pickUp(p: Pilot, m: Mission): boolean {
  if (m.kind !== 'recover' || m.got) return false;
  if (holdSize(p) - cargoUsed(p) < 1) return false;
  m.got = true;
  return true;
}

/** How hard customs look in each kind of space, per gate arrival. */
export function customsChance(sys: SystemDef): number {
  if (sys.faction === 'sol-directorate') return 0.45;
  if (sys.faction === 'isolde-combine') return 0.3;
  // Nobody checks cargo at a gate that is not supposed to be there.
  if (sys.hidden || sys.faction === 'free-captains' || sys.faction === 'unclaimed') return 0;
  return sys.pirates.length ? 0.08 : 0.2;
}

export interface Seizure { missions: Mission[]; fine: number }

/** Customs scan on arriving through a gate. `r` is a random 0..1. Returns what was seized, or null. */
export function customs(p: Pilot, sys: SystemDef, r: number): Seizure | null {
  const hot = career(p).missions.filter((m) => m.contraband);
  if (!hot.length || r >= customsChance(sys)) return null;
  const fine = Math.min(p.credits, round10(hot.reduce((a, m) => a + m.reward, 0) * 0.4));
  p.credits -= fine;
  for (const m of hot) fail(p, m);
  changeRep(p, sys.faction, -12);
  return { missions: hot, fine };
}

export function canSupply(p: Pilot, m: Mission, st: StationDef): boolean {
  return m.kind === 'supply' && m.to === st.id && (p.cargo[m.good!] ?? 0) >= (m.units ?? 0);
}

/** Hands over the goods for a supply contract from your own hold. */
export function deliverSupply(p: Pilot, m: Mission, st: StationDef): boolean {
  if (!canSupply(p, m, st)) return false;
  const g = m.good!;
  p.cargo[g] = (p.cargo[g] ?? 0) - m.units!;
  if (!p.cargo[g]) delete p.cargo[g];
  complete(p, m);
  return true;
}

/** Records a bounty kill. Returns true when that was the last one. */
export function bountyKill(p: Pilot, m: Mission): boolean {
  m.killed = (m.killed ?? 0) + 1;
  if (m.killed < (m.targets ?? 1)) return false;
  complete(p, m);
  return true;
}

/** Death costs every job that needed you or your hold. */
export function onDeath(p: Pilot): Mission[] {
  const lost = career(p).missions.filter((m) => m.kind === 'courier' || m.kind === 'escort' || (m.kind === 'recover' && m.got));
  for (const m of lost) fail(p, m);
  career(p).data = [];
  return lost;
}

/** Where a mission wants you to go next, if it is somewhere in particular. */
export function missionTarget(m: Mission): { system: string; name: string; pos: V } | null {
  if (m.kind === 'recover' && m.got) {
    const at = findStation(m.to!);
    return at ? { system: at.system.id, name: at.station.name, pos: at.station.pos } : null;
  }
  if (m.pos) return { system: m.system, name: m.placeName ?? m.title, pos: m.pos };
  if (m.kind === 'escort') return null;
  const at = m.to ? findStation(m.to) : null;
  return at ? { system: at.system.id, name: at.station.name, pos: at.station.pos } : null;
}

/** The job board needs a useful local waypoint even when the job spans
 * several systems. Escort routes and market trips have a second leg. */
export function jobDestination(p: Pilot, m: Mission, escorting = false): ReturnType<typeof missionTarget> {
  if (m.kind === 'escort') {
    const at = findStation(m.from);
    if (!at) return null;
    const to = escorting
      ? at.system.stations.find(st => st.id === m.to) ?? at.system.gates.find(g => g.id === m.to)
      : at.station;
    return to ? { system: at.system.id, name: to.name, pos: to.pos } : null;
  }
  if (m.kind === 'supply' && (p.cargo[m.good!] ?? 0) < m.units!) {
    // Use the economies on the chart. Do not reveal live prices at unvisited markets.
    const source = SYSTEMS[m.system].stations.slice().sort((a,b) => baseMult(a, m.good!) - baseMult(b, m.good!))[0];
    if (source) return { system: m.system, name: source.name + ' · Market', pos: source.pos };
  }
  return missionTarget(m);
}

/** Pay for answering a distress call: more in rough space, more from friends. */
export function distressReward(sys: SystemDef, rep: number): number {
  return round10((320 + danger(sys) * 380) * repPay(rep));
}
