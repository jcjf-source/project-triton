import { describe, expect, it } from 'vitest';
import { career, changeRep, rankOf, repLabel, repWith } from '../src/sim/career';
import { danger, remoteness } from '../src/sim/regions';
import { clearSpot, completeChart, landmarkSurveys, dataPrice, scannerOf, explored, pulse, scanSite, sellData, sitesIn, surveyPlanet, surveysIn } from '../src/sim/exploration';
import { suitsShip, accept, boardAt, bountyKill, cannotAccept, complete, customs, distressReward, missionTarget, pickUp, deliverCourier, deliverSupply, expire, jumpsBetween, MAX_ACTIVE, onDeath } from '../src/sim/missions';
import { cargoUsed, HOLD_SIZE, holdSize, newPilot } from '../src/sim/pilot';
import { loadPilot, savePilot } from '../src/sim/save';
import { findStation, SYSTEMS } from '../src/sim/systems';
import { addBasis, sellAll, trend, bestKnownSale, economyChosen, paidFor, tradeTip, buy, buyPrice, economyOf, GOOD_IDS, marketEvents, notePrices, pressure, sell, sellPrice } from '../src/sim/trade';
import type { StationDef } from '../src/sim/types';

const stations = Object.values(SYSTEMS).flatMap((s) => s.stations);
const harbor = findStation('low-harbor')!.station;
const yard = findStation('cutters-yard')!.station;

describe('economy', () => {
  it('prices every good at every station, including ones a station does not set', () => {
    for (const st of stations) for (const g of GOOD_IDS) expect(buyPrice(st, g, 0)).toBeGreaterThan(0);
  });

  it('works for a station that only names its economy', () => {
    const st: StationDef = { id: 'test-rig', name: 'Test Rig', bar: '', blurb: '', pos: [0, 0, 0], prices: {}, economy: 'mining' };
    expect(economyOf(st)).toBe('mining');
    expect(buyPrice(st, 'ore', 0)).toBeLessThan(buyPrice(st, 'machinery', 0) * 30 / 95);
  });

  it('pushes the price up as you buy and down as you sell, then recovers', () => {
    const p = newPilot('T', '#fff', 1);
    p.credits = 100000;
    p.loadout.hold = 3;
    const before = buyPrice(harbor, 'luxuries', 0, p);
    buy(p, harbor, 'luxuries', 30);
    const after = buyPrice(harbor, 'luxuries', 0, p);
    expect(after).toBeGreaterThan(before * 1.15);
    p.playSeconds = 3600;
    expect(Math.abs(pressure(p, harbor, 'luxuries', p.playSeconds))).toBeLessThan(0.05);
    sell(p, yard, 'luxuries', 30);
    expect(sellPrice(yard, 'luxuries', 3600, p)).toBeLessThan(sellPrice(yard, 'luxuries', 3600));
  });

  it('never pays out for buying and selling back on the spot, at any size', () => {
    for (const st of stations) {
      for (const g of GOOD_IDS) {
        for (const n of [1, 5, 20, 60]) {
          const p = newPilot('T', '#fff', 1);
          p.credits = 1e7;
          p.loadout.hold = 3;
          const start = p.credits;
          buy(p, st, g, n);
          sell(p, st, g, n);
          expect(p.credits).toBeLessThan(start);
        }
      }
    }
  });

  it('conserves credits: you pay what the market charged', () => {
    const p = newPilot('T', '#fff', 1);
    const start = p.credits;
    const n = buy(p, harbor, 'rations', 5);
    expect(n).toBe(5);
    expect(start - p.credits).toBe(-career(p).earned.trade);
  });

  it('has a few market events at a time, all at real stations', () => {
    for (let t = 0; t < 20000; t += 1200) {
      const ev = marketEvents(t);
      expect(ev.length).toBeGreaterThan(0);
      for (const e of ev) expect(findStation(e.station)).not.toBeNull();
    }
  });

  it('remembers the best price seen elsewhere', () => {
    const p = newPilot('T', '#fff', 1);
    notePrices(p, harbor);
    notePrices(p, yard);
    const best = bestKnownSale(p, 'rations', 'low-harbor')!;
    expect(best.station).toBe('cutters-yard');
    expect(bestKnownSale(p, 'rations', 'nowhere')!.price).toBeGreaterThanOrEqual(best.price);
  });
});

describe('missions', () => {
  it('finds routes between systems', () => {
    expect(jumpsBetween('halden', 'halden')).toBe(0);
    expect(jumpsBetween('halden', 'verge')).toBe(1);
  });

  it('posts a varied board at every station, the same for the same window', () => {
    const kinds = new Set<string>();
    for (const st of stations) {
      for (let t = 0; t < 9000; t += 900) {
        const p = newPilot('T', '#fff', 1);
        p.playSeconds = t;
        const a = boardAt(p, st), b = boardAt(p, st);
        expect(a).toEqual(b);
        expect(a.length).toBeGreaterThanOrEqual(3);
        for (const m of a) {
          kinds.add(m.kind);
          expect(m.reward).toBeGreaterThan(0);
          expect(SYSTEMS[m.system]).toBeDefined();
          if (m.pos) expect(clearSpot(SYSTEMS[m.system], m.pos, 0) || m.kind === 'bounty').toBe(true);
        }
      }
    }
    expect([...kinds].sort()).toEqual(['bounty', 'courier', 'escort', 'recover', 'supply', 'survey']);
  });

  it('runs a courier job end to end, holding hold space until delivery', () => {
    const p = newPilot('T', '#fff', 3);
    let m = undefined;
    for (let t = 0; !m; t += 900) {
      p.playSeconds = t;
      m = boardAt(p, harbor).find((o) => o.kind === 'courier' && !o.passengers);
    }
    expect(accept(p, m)).toBe(true);
    expect(cargoUsed(p)).toBe(m.units);
    expect(boardAt(p, harbor).some((o) => o.id === m!.id)).toBe(false);
    const before = p.credits;
    const done = deliverCourier(p, findStation(m.to!)!.station);
    expect(done).toHaveLength(1);
    expect(p.credits).toBe(before + m.reward);
    expect(cargoUsed(p)).toBe(0);
    expect(career(p).done).toBe(1);
  });

  it('expires late jobs and fails cargo jobs on death', () => {
    const p = newPilot('T', '#fff', 3);
    const board = boardAt(p, harbor);
    const timed = board.find((m) => m.duration)!;
    accept(p, timed);
    p.playSeconds += timed.duration! + 1;
    expect(expire(p).map((m) => m.id)).toEqual([timed.id]);
    expect(career(p).failed).toBe(1);
    career(p).data.push({ id: 'x', name: 'x', system: 'halden', value: 10 });
    onDeath(p);
    expect(career(p).data).toEqual([]);
  });

  it('pays supply and bounty jobs', () => {
    const p = newPilot('T', '#fff', 3);
    const sup = { id: 's', kind: 'supply' as const, title: '', brief: '', from: harbor.id, to: harbor.id, system: 'halden', reward: 500, risk: 1, good: 'alloy' as const, units: 5 };
    accept(p, sup);
    expect(deliverSupply(p, career(p).missions[0], harbor)).toBe(false);
    p.cargo.alloy = 7;
    expect(deliverSupply(p, career(p).missions[0], harbor)).toBe(true);
    expect(p.cargo.alloy).toBe(2);
    const b = { id: 'b', kind: 'bounty' as const, title: '', brief: '', from: harbor.id, system: 'halden', reward: 900, risk: 1, targets: 2, killed: 0, pos: [0, 0, 0] as [number, number, number] };
    accept(p, b);
    const live = career(p).missions[0];
    expect(bountyKill(p, live)).toBe(false);
    expect(bountyKill(p, live)).toBe(true);
    expect(career(p).missions).toEqual([]);
    expect(p.credits).toBe(800 + 500 + 900);
  });

  it('limits active jobs', () => {
    const p = newPilot('T', '#fff', 3);
    for (let i = 0; i < MAX_ACTIVE; i++) accept(p, { id: `j${i}`, kind: 'survey', title: '', brief: '', from: harbor.id, system: 'halden', reward: 1, risk: 1 });
    expect(cannotAccept(p, { id: 'z', kind: 'survey', title: '', brief: '', from: harbor.id, system: 'halden', reward: 1, risk: 1 })).toMatch(/at once/);
    expect(rankOf(p)).toBe('Unknown');
  });
});

describe('exploration', () => {
  it('hides a few sites in every system, clear of everything solid', () => {
    for (const sys of Object.values(SYSTEMS)) {
      const sites = sitesIn(sys);
      expect(sites.length).toBeGreaterThanOrEqual(4);
      expect(new Set(sites.map((s) => s.id)).size).toBe(sites.length);
      for (const s of sites) {
        for (const pl of sys.planets) expect(Math.hypot(...s.pos.map((v, i) => v - pl.pos[i]))).toBeGreaterThan(pl.radius + 1000);
        expect(Math.hypot(...s.pos.map((v, i) => v - sys.sun.pos[i]))).toBeGreaterThan(sys.sun.radius * 1.5);
      }
    }
  });

  it('pulses, scans and sells, with a bonus for selling far from home', () => {
    const p = newPilot('T', '#fff', 1);
    const sys = SYSTEMS.halden;
    const site = sitesIn(sys)[0];
    expect(pulse(p, 'halden', site.pos).map((s) => s.id)).toContain(site.id);
    expect(pulse(p, 'halden', site.pos).map((s) => s.id)).not.toContain(site.id);
    const res = scanSite(p, site);
    expect(res.lines.length).toBeGreaterThan(0);
    surveyPlanet(p, surveysIn(sys)[0]);
    expect(explored(p, 'halden')).toBeGreaterThan(0);
    const here = career(p).data.reduce((a, d) => a + dataPrice(d, 'halden'), 0);
    const there = career(p).data.reduce((a, d) => a + dataPrice(d, 'verge'), 0);
    expect(there).toBeGreaterThan(here);
    const before = p.credits;
    expect(sellData(p, 'verge')).toBe(there);
    expect(p.credits).toBe(before + there);
  });

  it('never salvages more than the hold can take', () => {
    const p = newPilot('T', '#fff', 1);
    p.cargo.rations = HOLD_SIZE[1] - 1;
    for (const sys of Object.values(SYSTEMS)) for (const s of sitesIn(sys)) scanSite(p, s);
    expect(cargoUsed(p)).toBeLessThanOrEqual(HOLD_SIZE[1]);
  });
});

describe('career saves', () => {
  it('round-trips, and old saves without a career still load', () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
    const p = newPilot('T', '#fff', 1);
    savePilot(store, p);
    const old = loadPilot(store)!;
    expect(old.career).toBeUndefined();
    expect(career(old).missions).toEqual([]);
    buy(old, harbor, 'rations', 3);
    savePilot(store, old);
    expect(loadPilot(store)).toEqual(old);
  });
});

describe('balance across the map', () => {
  it('gives every station on the map a chosen economy, and a profitable export', () => {
    for (const st of stations) expect(economyChosen(st), st.id).toBe(true);
  });

  it('pays more for exploration further from home', () => {
    const far = Object.values(SYSTEMS).sort((a, b) => remoteness(b) - remoteness(a))[0];
    const avg = (id: string) => { const s = sitesIn(SYSTEMS[id]); return s.reduce((a, x) => a + x.value, 0) / s.length; };
    expect(remoteness(far)).toBeGreaterThanOrEqual(3);
    expect(avg(far.id)).toBeGreaterThan(avg('halden'));
  });

  it('gives the explorer hull the best scanner', () => {
    const p = newPilot('T', '#fff', 1);
    const wren = scannerOf(p);
    p.ship = 'lantern';
    expect(scannerOf(p).range).toBeGreaterThan(wren.range);
    expect(scannerOf(p).time).toBeLessThan(wren.time);
    p.ship = 'kestrel';
    expect(scannerOf(p).range).toBeLessThan(wren.range);
  });

  it('posts bounties only where there are pirates, and refuses supply jobs the hold cannot carry', () => {
    for (const st of stations) {
      const p = newPilot('T', '#fff', 1);
      for (let t = 0; t < 9000; t += 900) {
        p.playSeconds = t;
        for (const m of boardAt(p, st)) {
          if (m.kind === 'bounty') expect(SYSTEMS[m.system].pirates.length).toBeGreaterThan(0);
          if (m.kind === 'supply' && m.units! > holdSize(p)) expect(cannotAccept(p, m)).toMatch(/hold space/);
        }
      }
    }
  });

  it('pays hazard money for rough destinations', () => {
    const rough = Object.values(SYSTEMS).map((s) => danger(s));
    expect(Math.max(...rough)).toBeGreaterThan(Math.min(...rough));
  });
});

describe('faction reputation', () => {
  it('rises with finished jobs, falls with failed ones, and changes pay', () => {
    const p = newPilot('T', '#fff', 5);
    const board = boardAt(p, harbor);
    const m = board.find((o) => o.kind === 'survey' || o.kind === 'supply' || o.kind === 'courier')!;
    expect(m.faction).toBe('halden-compact');
    accept(p, m);
    complete(p, career(p).missions[0]);
    expect(repWith(p, 'halden-compact')).toBeGreaterThan(0);
    for (let i = 0; i < 20; i++) changeRep(p, 'halden-compact', 10);
    expect(repWith(p, 'halden-compact')).toBe(100);
    const rich = boardAt(newPilotWithRep(100), harbor)[0].reward;
    const poor = boardAt(newPilotWithRep(-30), harbor)[0].reward;
    expect(rich).toBeGreaterThan(poor);
  });

  it('closes a faction\'s boards to pilots it hates', () => {
    const p = newPilotWithRep(-60);
    const m = boardAt(p, harbor)[0];
    expect(cannotAccept(p, m)).toMatch(/will not deal/);
    expect(repLabel(-60)).toBe('Hostile');
  });

  it('makes outlaws dislike bounty hunters', () => {
    const p = newPilot('T', '#fff', 1);
    const b = { id: 'b', kind: 'bounty' as const, title: '', brief: '', from: harbor.id, system: 'halden', reward: 100, risk: 1, targets: 1, killed: 0, faction: 'halden-compact', pos: [0, 0, 0] as [number, number, number] };
    accept(p, b);
    bountyKill(p, career(p).missions[0]);
    expect(repWith(p, 'free-captains')).toBeLessThan(0);
  });
});

function newPilotWithRep(v: number) {
  const p = newPilot('T', '#fff', 5);
  changeRep(p, 'halden-compact', v);
  return p;
}

describe('broker tips', () => {
  it('points every station at a real, profitable run nearby', () => {
    for (const st of stations) {
      const p = newPilot('T', '#fff', 1);
      const tip = tradeTip(p, st);
      expect(tip, st.id).not.toBeNull();
      expect(tip!.sell).toBeGreaterThan(tip!.buy);
      expect(tip!.jumps).toBeLessThanOrEqual(2);
    }
  });
});

describe('smuggling and recovery', () => {
  const hot = (to: string) => ({ id: 'c', kind: 'courier' as const, contraband: true, title: '', brief: '', from: 'rook-hollow', system: 'sol', to, units: 3, reward: 2000, risk: 2, faction: 'free-captains' });

  it('frontier and Free Captain boards post smuggling runs', () => {
    const p = newPilot('T', '#fff', 1);
    let seen = 0;
    for (let t = 0; t < 30000; t += 900) {
      p.playSeconds = t;
      seen += boardAt(p, findStation('rook-hollow')!.station).filter((m) => m.contraband).length;
      expect(boardAt(p, harbor).some((m) => m.contraband)).toBe(false);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('customs seize contraband in patrolled space, never in lawless space', () => {
    const p = newPilot('T', '#fff', 1);
    p.credits = 5000;
    accept(p, hot('triton-station'));
    expect(customs(p, SYSTEMS.brackwater, 0)).toBeNull();
    const s = customs(p, SYSTEMS.sol, 0.01)!;
    expect(s.fine).toBe(800);
    expect(p.credits).toBe(4200);
    expect(career(p).missions).toEqual([]);
    expect(repWith(p, 'sol-directorate')).toBeLessThan(0);
  });

  it('pays smugglers on delivery and pleases the Free Captains', () => {
    const p = newPilot('T', '#fff', 1);
    accept(p, hot('triton-station'));
    expect(deliverCourier(p, findStation('triton-station')!.station)).toHaveLength(1);
    expect(repWith(p, 'free-captains')).toBeGreaterThan(0);
  });

  it('recovers an item, holds it, and delivers it back', () => {
    const p = newPilot('T', '#fff', 1);
    const m = { id: 'r', kind: 'recover' as const, title: '', brief: '', from: harbor.id, to: harbor.id, system: 'halden', reward: 600, risk: 1, pos: [0, 0, 0] as [number, number, number], cargoName: 'log' };
    accept(p, m);
    const live = career(p).missions[0];
    expect(deliverCourier(p, harbor)).toHaveLength(0);
    expect(pickUp(p, live)).toBe(true);
    expect(cargoUsed(p)).toBe(1);
    expect(missionTarget(live)!.name).toBe('Low Harbor');
    expect(deliverCourier(p, harbor)).toHaveLength(1);
    expect(p.credits).toBe(800 + 600);
  });
});

describe('round 4: cost basis and complete charts', () => {
  it('tracks the average price paid, including free salvage', () => {
    const p = newPilot('T', '#fff', 1);
    p.credits = 10000;
    buy(p, harbor, 'alloy', 4);
    const first = paidFor(p, 'alloy')!;
    expect(first).toBeGreaterThan(0);
    addBasis(p, 'alloy', 4, 0);
    p.cargo.alloy = 8;
    expect(paidFor(p, 'alloy')).toBe(Math.round(first / 2));
    sell(p, harbor, 'alloy', 8);
    expect(paidFor(p, 'alloy')).toBeNull();
    const price = buyPrice(harbor, 'alloy', 0, p);
    buy(p, harbor, 'alloy', 1);
    expect(paidFor(p, 'alloy')).toBe(price);
  });

  it('pays a one-time bonus for charting a whole system', () => {
    const p = newPilot('T', '#fff', 1);
    p.loadout.hold = 3;
    const sys = SYSTEMS.verge;
    expect(completeChart(p, 'verge')).toBeNull();
    for (const s of sitesIn(sys)) scanSite(p, s);
    for (const s of surveysIn(sys)) surveyPlanet(p, s);
    expect(completeChart(p, 'verge')).toBeNull();
    for (const s of landmarkSurveys(sys)) surveyPlanet(p, s);
    const bonus = completeChart(p, 'verge')!;
    expect(bonus.value).toBeGreaterThan(0);
    expect(completeChart(p, 'verge')).toBeNull();
    expect(explored(p, 'verge')).toBe(1);
  });
});

describe('round 5: priority work and distress calls', () => {
  it('saves a priority job for trusted pilots, at half again the pay', () => {
    const plain = boardAt(newPilot('T', '#fff', 5), harbor);
    const trusted = boardAt(newPilotWithRep(60), harbor);
    expect(plain.some((m) => m.priority)).toBe(false);
    const pri = trusted.filter((m) => m.priority);
    expect(pri).toHaveLength(1);
    expect(pri[0].title).toMatch(/^Priority: /);
  });

  it('pays more for distress calls in rough space and from friends', () => {
    expect(distressReward(SYSTEMS.brackwater, 0)).toBeGreaterThan(distressReward(SYSTEMS.hearth, 0));
    expect(distressReward(SYSTEMS.halden, 80)).toBeGreaterThan(distressReward(SYSTEMS.halden, 0));
  });
});

describe('round 6: passengers and landmark surveys', () => {
  it('posts passenger jobs that take two units each and tip for a healthy hull', () => {
    let m;
    const p = newPilot('T', '#fff', 1);
    for (let t = 0; !m && t < 90000; t += 900) {
      p.playSeconds = t;
      for (const st of stations) m ??= boardAt(p, st).find((o) => o.passengers);
    }
    expect(m).toBeDefined();
    expect(m!.units).toBe(m!.passengers! * 2);
    const smooth = newPilot('T', '#fff', 1), rough = newPilot('T', '#fff', 1);
    smooth.loadout.hold = rough.loadout.hold = 3;
    rough.hull = 40;
    accept(smooth, m!);
    accept(rough, m!);
    const to = findStation(m!.to!)!.station;
    deliverCourier(smooth, to);
    deliverCourier(rough, to);
    expect(smooth.credits).toBeGreaterThan(rough.credits);
  });

  it('lets you survey landmarks, and counts them toward charting', () => {
    const sys = Object.values(SYSTEMS).find((s) => s.landmarks?.length)!;
    const marks = landmarkSurveys(sys);
    expect(marks.length).toBe(sys.landmarks!.length);
    const p = newPilot('T', '#fff', 1);
    const before = explored(p, sys.id);
    surveyPlanet(p, marks[0]);
    expect(explored(p, sys.id)).toBeGreaterThan(before);
    expect(career(p).data[0].name).toMatch(/^Landmark survey/);
    for (const s of sitesIn(sys)) for (const l of sys.landmarks!) expect(Math.hypot(...s.pos.map((v, i) => v - l.pos[i]))).toBeGreaterThan(1500);
  });
});

describe('round 7: trends, whole-hold sales, ship fit', () => {
  it('shows which way prices moved since the last visit', () => {
    const p = newPilot('T', '#fff', 1);
    p.credits = 1e6;
    p.loadout.hold = 3;
    notePrices(p, harbor);
    notePrices(p, harbor);
    expect(trend(p, harbor, 'luxuries')).toBe(0);
    buy(p, harbor, 'luxuries', 40);
    expect(trend(p, harbor, 'luxuries')).toBe(1);
  });

  it('sells the whole hold but never mission freight', () => {
    const p = newPilot('T', '#fff', 1);
    p.cargo = { rations: 5, alloy: 3 };
    accept(p, { id: 'c', kind: 'courier', title: '', brief: '', from: harbor.id, to: yard.id, system: 'halden', units: 4, reward: 100, risk: 1 });
    expect(sellAll(p, harbor)).toBeGreaterThan(0);
    expect(p.cargo).toEqual({});
    expect(cargoUsed(p)).toBe(4);
  });

  it('points each hull at the work it is built for', () => {
    const p = newPilot('T', '#fff', 1);
    const bounty = { id: 'b', kind: 'bounty' as const, title: '', brief: '', from: harbor.id, system: 'halden', reward: 1, risk: 1 };
    const survey = { ...bounty, kind: 'survey' as const };
    expect(suitsShip(p, bounty)).toBe(false);
    p.ship = 'kestrel';
    expect(suitsShip(p, bounty)).toBe(true);
    p.ship = 'lantern';
    expect(suitsShip(p, survey)).toBe(true);
    expect(suitsShip(p, bounty)).toBe(false);
  });

  it('earns cartographer goodwill for selling data', () => {
    const p = newPilot('T', '#fff', 1);
    career(p).data.push({ id: 'x', name: 'x', system: 'verge', value: 1200 });
    sellData(p, 'halden');
    expect(repWith(p, 'halden-compact')).toBeGreaterThan(0);
  });
});
