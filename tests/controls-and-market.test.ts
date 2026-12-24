import { describe, expect, it } from 'vitest';
import { steeringCurve, stickVector } from '../src/game/input';
import { readOptions } from '../src/game/preferences';
import { MarkerLayout } from '../src/game/marker-layout';
import { CAMPAIGN, flightObjective, storyEvent, storyOf } from '../src/sim/campaign';
import { newPilot } from '../src/sim/pilot';
import { Checkpoints, loadPilot } from '../src/sim/save';
import { SYSTEMS } from '../src/sim/systems';
import { buy, buyPrice, GOOD_IDS, quoteTrade, saleMargin, sell, sellPrice } from '../src/sim/trade';

const makePilot = () => newPilot('Rook', '#00eaff', 18);
describe('touch controls and preferences', () => {
  it('normalizes to the same disk for a thumb or a stylus, including drags outside the stick', () => {
    expect(stickVector(0,0,0)).toEqual({ x:0, y:-0 });
    expect(stickVector(12,-6,24)).toEqual({ x:.5, y:.25 });
    expect(stickVector(-300,400,32)).toEqual({ x:-.6, y:-.8 });
  });
  it('ignores tremor at the centre and saturates symmetrically', () => {
    expect(Math.abs(steeringCurve(-.04,1))).toBe(0);
    expect(steeringCurve(1,1)).toBe(1);
    expect(steeringCurve(-1,1.8)).toBe(-1);
    expect(steeringCurve(.4,.5)).toBeLessThan(steeringCurve(.4,1));
  });
  it('restores only supported settings and bounds numeric values', () => {
    expect(readOptions('bad data')).toEqual(readOptions(null));
    expect(readOptions('{"swapHelm":"yes"}').swapHelm).toBe(false);
    expect(readOptions('{"swapHelm":true}').swapHelm).toBe(true);
    expect(readOptions('{"volume":-1,"sensitivity":999,"controls":"tap","invert":"no"}')).toMatchObject({
      volume:0, sensitivity:1.8, controls:'auto', invert:false,
    });
    expect(readOptions('{"controls":"touch","assist":false,"calm":true,"muted":true}')).toMatchObject({
      controls:'touch', assist:false, calm:true, muted:true,
    });
  });
});

describe('flight readouts', () => {
  it('points to supplies until loaded, then to the destination', () => {
    const p = makePilot();
    storyOf(p).mission = CAMPAIGN.findIndex((m) => m.id === 'yard-rations');
    storyEvent(p, { type: 'dock', station: 'low-harbor' });
    p.cargo.rations = 4;
    expect(flightObjective(p, 'halden')).toMatch(/4\/10 .*Low Harbor/);
    p.cargo.rations = 14;
    expect(flightObjective(p, 'halden')).toBe("10 rations → Cutter's Yard");
  });

  it('avoids the reticle, nearby labels and screen edges before dropping a label', () => {
    const plan = new MarkerLayout();
    plan.reserve(160, 284, 30);
    expect(plan.blocked(175, 291, 8)).toBe(true);
    expect(plan.place(195, 290, 10, 120, 22, 320, 568)).toBeNull();
    const tag = plan.place(228, 132, 10, 124, 22, 320, 568)!;
    expect(tag.x).toBeLessThan(228);
    expect(plan.blocked(tag.x, tag.y, 1)).toBe(true);
    const other = plan.place(228, 132, 10, 124, 22, 320, 568)!;
    expect(other.y).toBeGreaterThan(tag.y);
    plan.reset();
    expect(plan.blocked(160, 284, 30)).toBe(false);
  });
});

describe('device checkpoints', () => {
  it('keeps an independent checkpoint when browser storage access throws', () => {
    const store = new Checkpoints(() => { throw Error('denied'); });
    expect(store.load()).toBeNull();
    const p = makePilot();
    store.save(p);
    p.credits = 0;
    expect(store.persisted).toBe(false);
    expect(store.load()?.credits).toBe(800);
    store.load()!.credits = 1;
    expect(store.load()?.credits).toBe(800);
  });
  it('retries after running out of storage and prefers the last complete checkpoint', () => {
    let full = true, data = JSON.stringify(makePilot());
    const store = new Checkpoints(() => ({
      getItem: () => data, removeItem: () => {},
      setItem: (_, value) => { if (full) throw Error('quota'); data = value; },
    }));
    const p = makePilot();
    p.credits = 900;
    store.save(p);
    expect(store.persisted).toBe(false);
    expect(store.load()?.credits).toBe(900);
    full = false;
    store.save(p);
    expect(store.persisted).toBe(true);
    expect(JSON.parse(data)).toEqual(p);
  });
  it('rejects a damaged career before the campaign UI tries to open it', () => {
    const p = { ...makePilot(), career: {} };
    expect(loadPilot({ getItem: () => JSON.stringify(p), setItem: () => {}, removeItem: () => {} })).toBeNull();
  });
});

describe('trade quotes', () => {
  const st = SYSTEMS.halden.stations[0];
  it('prices the first delivery and honours cash and space', () => {
    const p = makePilot();
    const quote = quoteTrade(p,st,'rations',10,'buy');
    expect(quote.units).toBe(10);
    expect(quote.total).toBeGreaterThan(10 * buyPrice(st,'rations',p.playSeconds,p));
    expect(p).toEqual(makePilot());
    buy(p,st,'rations',10);
    expect(p.credits).toBe(800 - quote.total);
    expect(quoteTrade(p,st,'rations',Infinity,'buy').units).toBe(10);
    p.credits = 2;
    expect(quoteTrade(p,st,'rations',10,'buy').units).toBe(0);
  });
  it.each(GOOD_IDS)('matches individual buy and sell trades for %s as prices recover', good => {
    const p = makePilot();
    p.ship = 'drayhorse';
    p.loadout.hold = 3;
    p.credits = 999999;
    const first = quoteTrade(p,st,good,Infinity,'buy');
    for (let i=0;i<first.units;i++) buy(p,st,good,1);
    expect(999999 - p.credits).toBe(first.total);
    p.playSeconds = 721;
    const snapshot = JSON.stringify(p);
    const second = quoteTrade(p,st,good,Infinity,'sell');
    expect(saleMargin(p, good, second)).toBe(second.total - first.total);
    expect(JSON.stringify(p)).toBe(snapshot);
    expect(second.total).toBeLessThan(second.units * sellPrice(st,good,p.playSeconds,p));
    const bulk = structuredClone(p);
    const before = p.credits;
    for (let i=0;i<second.units;i++) sell(p,st,good,1);
    sell(bulk,st,good,Infinity);
    expect(p.credits - before).toBe(second.total);
    expect(bulk).toEqual(p);
  });
});
