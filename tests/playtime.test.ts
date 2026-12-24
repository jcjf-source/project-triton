/*
 * A rough model of how long the campaign takes a first-time player, so new
 * chapters can be checked against the target. It counts flying (cruise, lanes,
 * gates), docking, reading, shopping for cargo, fights and the timed steps.
 * Real players take longer: they trade, explore and get lost.
 *
 * Run it on its own to see the numbers: npx vitest run tests/playtime.test.ts --silent=false
 */
import { describe, expect, it } from 'vitest';
import { ACTS, CAMPAIGN, pathLength, pathOf, resolveSpot, resolveStation, route, type Objective } from '../src/sim/campaign';
import { SYSTEMS } from '../src/sim/systems';
import type { Vec3 } from '../src/sim/types';

const CRUISE = 420, LANE = 2000, CHARGE = 3, GATE = 20, DOCK = 40, SHOP = 240, PER_ENEMY = 45, PER_LINE = 7, PER_CHOICE = 60;
/** A `wrong` step waits for a few random jumps. */
const WRONG = 5 * 220;
/** Seconds to fly between two pieces of a collect step. */
const PER_PIECE = 20;

type At = { sys: string; pos: Vec3 };
const d = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Fastest way across one system: straight there, or by lane. */
function leg(sys: string, a: Vec3, b: Vec3): number {
  let best = d(a, b) / CRUISE + CHARGE + 10;
  for (const l of SYSTEMS[sys].lanes) for (const [x, y] of [[l.from, l.to], [l.to, l.from]] as [Vec3, Vec3][]) {
    best = Math.min(best, d(a, x) / CRUISE + d(x, y) / LANE + d(y, b) / CRUISE + 2 * CHARGE + 15);
  }
  return best;
}

function travel(from: At, to: At): number {
  let t = 0, at = from;
  for (const g of route(from.sys, to.sys)) {
    t += leg(at.sys, at.pos, g.pos) + GATE;
    at = { sys: g.to, pos: SYSTEMS[g.to].gates.find((x) => x.id === g.toGate)!.pos };
  }
  return t + leg(to.sys, at.pos, to.pos);
}

function whereIs(o: Objective, here: At): At {
  if ('station' in o) {
    const r = resolveStation(o.station)!;
    return { sys: r.system.id, pos: r.station.pos };
  }
  if (o.kind === 'jump') return { sys: o.to, pos: SYSTEMS[o.to].gates.find((g) => g.to === here.sys)?.pos ?? SYSTEMS[o.to].stations[0].pos };
  if (o.kind === 'escort' || o.kind === 'tail') return { sys: o.system, pos: pathOf(o)[0] };
  if ('spot' in o) return { sys: o.system, pos: resolveSpot(o.system, o.spot)! };
  return here;
}

export interface Estimate { total: number; byAct: Record<number, number>; byMission: { id: string; act: number; seconds: number }[] }

/** Seconds for one playthrough ending on `ending`, taking the first option of every other choice. */
export function estimate(ending = 'close', flags = ['sided-brandt', 'escort-charge', ...SIDES]): Estimate {
  const chosen = new Set([...flags, `ending-${ending}`]);
  let here: At = { sys: 'halden', pos: SYSTEMS.halden.stations[0].pos };
  const out: Estimate = { total: 0, byAct: {}, byMission: [] };
  for (const m of CAMPAIGN) {
    if (m.requires && !chosen.has(m.requires)) continue;
    let t = 0;
    for (const o of m.objectives) {
      const to = whereIs(o, here);
      t += o.kind === 'wrong' ? WRONG : travel(here, to);
      if (o.kind === 'deliver') t += SHOP;
      if (o.kind === 'dock' || o.kind === 'deliver' || o.kind === 'choose') t += DOCK;
      if (o.kind === 'choose') t += PER_CHOICE;
      if (o.kind === 'destroy' || o.kind === 'defend') t += o.count * PER_ENEMY;
      if ((o.kind === 'hold' || o.kind === 'escort') && o.attackers) t += o.attackers.count * PER_ENEMY * 0.5;
      if (o.kind === 'hold') t += o.seconds;
      if (o.kind === 'escort' || o.kind === 'tail') t += pathLength(pathOf(o)) / o.speed;
      if (o.kind === 'collect') t += o.count * PER_PIECE + o.spread / CRUISE;
      const lines = (o.say?.length ?? 0) + (o.kind === 'choose' ? o.options.length * 2 : 0);
      t += lines * PER_LINE;
      here = o.kind === 'escort' || o.kind === 'tail' ? { sys: o.system, pos: pathOf(o).at(-1)! } : to;
    }
    out.total += t;
    out.byAct[m.act] = (out.byAct[m.act] ?? 0) + t;
    out.byMission.push({ id: m.id, act: m.act, seconds: t });
  }
  return out;
}

/** Flags for taking every optional side story. */
const SIDES = ['side-okon', 'side-marta', 'side-trade'];

const hours = (s: number) => (s / 3600).toFixed(2);

describe('playtime', () => {
  it('reports how long each act takes', () => {
    const e = estimate();
    const report = Object.entries(e.byAct).map(([act, s]) => `${Number(act) > 5 ? 'Epilogue' : `Act ${act}`} (${ACTS[Number(act)]}): ${hours(s)} h`);
    const main = estimate('close', ['sided-brandt', 'escort-charge']);
    console.info([...report, `Total: ${hours(e.total)} h with side stories, ${hours(main.total)} h without`].join('\n'));
    expect(e.byMission.every((m) => m.seconds > 0)).toBe(true);
  });

  it('fills each rebuilt act with varied play, not just hauling', () => {
    for (const act of [1, 2, 3, 4, 5]) {
      const kinds = new Set(CAMPAIGN.filter((m) => m.act === act).flatMap((m) => m.objectives.map((o) => (o.limit ? 'timed' : o.kind))));
      expect(kinds.size, `act ${act}: ${[...kinds].join(', ')}`).toBeGreaterThanOrEqual(8);
    }
  });

  it('is long enough for every ending', () => {
    // Raised as each act of the long campaign lands; the target is about 12 hours.
    for (const ending of ['close', 'open', 'stay']) expect(estimate(ending, ['sided-brandt', 'escort-charge']).total / 3600, ending).toBeGreaterThan(6.5);
  });
});
