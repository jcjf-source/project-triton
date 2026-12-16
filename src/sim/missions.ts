import { career, standing, type Mission } from './career';
import { randomSpot } from './exploration';
import { cargoUsed, HOLD_SIZE, type Pilot } from './pilot';
import { hash, makeRng } from './rng';
import { findStation, SYSTEMS } from './systems';
import { baseMult, GOOD_IDS, GOODS } from './trade';
import type { StationDef, Vec3 } from './types';

/*
 * Mission boards. Each station posts a handful of jobs that change every
 * fifteen minutes of play. Boards are built from the station's id and the time
 * window, so they work for any system added to systems.ts.
 */

const BOARD_PERIOD = 900;
export const MAX_ACTIVE = 4;
/** Within this distance of a survey mark, a scan completes the job. */
export const MARK_RANGE = 600;

const CLIENTS = ['Halden Freight Union', 'Verge Medical Trust', 'Brannoc Hospice', 'Cutter Cooperative', 'Farrow Relay Office', 'Gate Authority', 'a private client', 'Long Way Home Shipping'];
const SEALED = ['Sealed freight', 'Diplomatic pouches', 'Sample cases', 'Relay components', 'Personal effects', 'Unmarked crates'];
const OUTLAWS = ['Red Ossory', 'Ma Kettle', 'The Tallyman', 'Sorrel Vane', 'Blackwater Jim', 'Hesper Grail', 'Coldhand', 'Little Absalom'];
const MARKS = ['K-7', 'Lantern', 'Old Nine', 'Sedge', 'Calder', 'Whist', 'Mile Zero', 'Fallow'];

type V = Vec3;
const dist = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Fewest gate jumps between two systems, or Infinity if there is no route. */
export function jumpsBetween(from: string, to: string): number {
  if (from === to) return 0;
  const seen = new Set([from]);
  let edge = [from], n = 0;
  while (edge.length) {
    n++;
    const next: string[] = [];
    for (const id of edge) {
      for (const g of SYSTEMS[id]?.gates ?? []) {
        if (g.to === to) return n;
        if (!seen.has(g.to) && SYSTEMS[g.to]) { seen.add(g.to); next.push(g.to); }
      }
    }
    edge = next;
  }
  return Infinity;
}

const pick = <T>(rnd: () => number, list: T[]): T => list[Math.floor(rnd() * list.length)];
const round10 = (n: number) => Math.round(n / 10) * 10;

/** The jobs on a station's board right now, minus any you have already taken. */
export function boardAt(p: Pilot, st: StationDef): Mission[] {
  const here = findStation(st.id)!.system;
  const window = Math.floor(p.playSeconds / BOARD_PERIOD);
  const rnd = makeRng(hash(`board:${st.id}:${window}`));
  const maxRisk = Math.min(3, 1 + Math.floor(standing(p) / 4));
  const others = Object.values(SYSTEMS).flatMap((sys) => sys.stations.map((s) => ({ s, sys, jumps: jumpsBetween(here.id, sys.id) })))
    .filter((o) => o.s.id !== st.id && o.jumps <= 3);
  const near = Object.values(SYSTEMS).filter((sys) => jumpsBetween(here.id, sys.id) <= 1);
  const out: Mission[] = [];
  const count = 4 + Math.floor(rnd() * 3);

  for (let i = 0; i < count; i++) {
    const id = `${st.id}:${window}:${i}`;
    const risk = 1 + Math.floor(rnd() * maxRisk);
    const roll = rnd();
    let m: Mission | null = null;

    if (roll < 0.28 && others.length) {
      const o = pick(rnd, others);
      const units = 2 + Math.floor(rnd() * 8);
      const span = dist(st.pos, o.s.pos) / 1000;
      const cargo = pick(rnd, SEALED);
      m = {
        id, kind: 'courier', from: st.id, system: o.sys.id, to: o.s.id, units, cargoName: cargo, risk,
        title: `Courier: ${o.s.name}`,
        brief: `${cargo}, ${units} units, for ${pick(rnd, CLIENTS)}. Deliver to ${o.s.name} in ${o.sys.name}. No questions, no peeking.`,
        reward: round10((140 + o.jumps * 320 + span * 9 + units * 14) * (0.8 + risk * 0.2)),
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
    } else if (roll < 0.72) {
      const sys = pick(rnd, near);
      const zone = sys.pirates.length ? pick(rnd, sys.pirates).pos : randomSpot(sys, rnd);
      const pos: V = [zone[0] + Math.round((rnd() - 0.5) * 3000), zone[1] + Math.round((rnd() - 0.5) * 600), zone[2] + Math.round((rnd() - 0.5) * 3000)];
      const leader = pick(rnd, OUTLAWS);
      const targets = risk + Math.floor(rnd() * 2);
      m = {
        id, kind: 'bounty', from: st.id, system: sys.id, pos, leader, targets, killed: 0, risk,
        placeName: `${leader}'s hideout`,
        title: `Bounty: ${leader}`,
        brief: `${leader} and ${targets > 1 ? `${targets - 1} wingm${targets > 2 ? 'en' : 'an'}` : 'nobody else'} have been hitting traffic in ${sys.name}. Last seen at the marked position. Paid on confirmation of every kill.`,
        reward: round10((260 + targets * 210) * (0.7 + risk * 0.35) + (sys.id === here.id ? 0 : 200)),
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
        brief: `A freighter leaves with you when you launch from ${st.name} and needs to reach ${d.name} in one piece. Expect company on the way. Stay close.`,
        reward: round10((380 + span * 22) * (0.7 + risk * 0.35)),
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
        reward: round10(260 + (sys.id === here.id ? 0 : 260) + rnd() * 200),
        duration: 1800,
      };
    }
    if (m && !career(p).taken.includes(id)) out.push(m);
  }
  return out;
}

/** Why a job cannot be taken right now, or null if it can. */
export function cannotAccept(p: Pilot, m: Mission): string | null {
  const c = career(p);
  if (c.missions.length >= MAX_ACTIVE) return `You can carry ${MAX_ACTIVE} jobs at once.`;
  if (m.kind === 'courier' && HOLD_SIZE[p.loadout.hold] - cargoUsed(p) < (m.units ?? 0)) return 'Not enough room in the hold.';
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
  c.missions = c.missions.filter((o) => o.id !== m.id);
  c.done++;
  p.credits += m.reward;
  c.earned.missions += m.reward;
  return m.reward;
}

export function fail(p: Pilot, m: Mission): void {
  const c = career(p);
  c.missions = c.missions.filter((o) => o.id !== m.id);
  c.failed++;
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

/** Called on docking: hands over courier freight bound for this station. Returns the finished jobs. */
export function deliverCourier(p: Pilot, st: StationDef): Mission[] {
  const due = career(p).missions.filter((m) => m.kind === 'courier' && m.to === st.id);
  for (const m of due) complete(p, m);
  return due;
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
  const lost = career(p).missions.filter((m) => m.kind === 'courier' || m.kind === 'escort');
  for (const m of lost) fail(p, m);
  career(p).data = [];
  return lost;
}

/** Where a mission wants you to go next, if it is somewhere in particular. */
export function missionTarget(m: Mission): { system: string; name: string; pos: V } | null {
  if (m.pos) return { system: m.system, name: m.placeName ?? m.title, pos: m.pos };
  if (m.kind === 'escort') return null;
  const at = m.to ? findStation(m.to) : null;
  return at ? { system: at.system.id, name: at.station.name, pos: at.station.pos } : null;
}
