import { describe, expect, it } from 'vitest';
import { cargoUsed, newPilot, recordJump } from '../src/sim/pilot';
import { loadPilot, savePilot } from '../src/sim/save';
import { afterJump } from '../src/sim/seepage';
import { SYSTEMS } from '../src/sim/systems';
import { buy, buyPrice, GOOD_IDS, repair, sell, sellPrice, upgrade } from '../src/sim/trade';

const harbor = SYSTEMS.halden.stations[0];
const stations = Object.values(SYSTEMS).flatMap((s) => s.stations);

describe('world data', () => {
  it('has gates that lead to each other', () => {
    for (const sys of Object.values(SYSTEMS)) {
      for (const g of sys.gates) {
        const back = SYSTEMS[g.to].gates.find((o) => o.id === g.toGate);
        expect(back?.to).toBe(sys.id);
        expect(back?.toGate).toBe(g.id);
      }
    }
  });

  it('keeps lanes, stations and gates clear of planets', () => {
    for (const sys of Object.values(SYSTEMS)) {
      const points = [...sys.stations.map((s) => s.pos), ...sys.gates.map((g) => g.pos)];
      for (const l of sys.lanes) {
        for (let t = 0; t <= 1; t += 0.02) points.push(l.from.map((v, i) => v + (l.to[i] - v) * t) as [number, number, number]);
      }
      for (const pl of sys.planets) {
        for (const q of points) expect(Math.hypot(...q.map((v, i) => v - pl.pos[i]))).toBeGreaterThan(pl.radius + 800);
      }
    }
  });
});

describe('trade', () => {
  it('never lets you profit without flying anywhere', () => {
    for (const st of stations) for (const g of GOOD_IDS) expect(sellPrice(st, g, 0)).toBeLessThan(buyPrice(st, g, 0));
  });

  it('gives every station something worth exporting', () => {
    for (const st of stations) {
      const best = Math.max(...stations.flatMap((o) => GOOD_IDS.map((g) => sellPrice(o, g, 0) - buyPrice(st, g, 0))));
      expect(best).toBeGreaterThan(5);
    }
  });

  it('respects money and hold space, and conserves credits', () => {
    const p = newPilot('T', '#fff', 1);
    const before = p.credits;
    const n = buy(p, harbor, 'rations', 999);
    expect(n).toBe(20);
    expect(cargoUsed(p)).toBe(20);
    expect(p.credits).toBe(before - n * buyPrice(harbor, 'rations', 0));
    expect(sell(p, harbor, 'rations', 999)).toBe(20);
    expect(p.cargo).toEqual({});
  });

  it('refuses upgrades you cannot afford and repairs you cannot pay for', () => {
    const p = newPilot('T', '#fff', 1);
    expect(upgrade(p, 'gun')).toBe(false);
    p.hull = 10;
    p.credits = 20;
    repair(p);
    expect(p.hull).toBe(20);
    expect(p.credits).toBe(0);
  });
});

describe('jumps', () => {
  it('snapshots the ship, not a live reference to it', () => {
    const p = newPilot('T', '#fff', 1);
    recordJump(p, 'halden', 'verge');
    p.loadout.gun = 3;
    p.cargo.alloy = 4;
    expect(p.jumps[0].loadout.gun).toBe(1);
    expect(p.jumps[0].cargo).toEqual({});
  });

  it('starts calm, always turns eventually, and leaves room to breathe', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const p = newPilot('T', '#fff', seed);
      const hits: number[] = [];
      for (let i = 1; i <= 60; i++) {
        if (afterJump(p, recordJump(p, 'halden', 'verge'))) hits.push(i);
      }
      expect(hits[0]).toBe(p.firstWrong);
      expect(hits[0]).toBeGreaterThanOrEqual(5);
      expect(hits[0]).toBeLessThanOrEqual(10);
      for (let i = 1; i < hits.length; i++) expect(hits[i] - hits[i - 1]).toBeGreaterThan(2);
    }
  });
});

describe('saves', () => {
  const store = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  };
  it('round-trips a pilot', () => {
    const s = store();
    const p = newPilot('T', '#fff', 7);
    recordJump(p, 'halden', 'verge');
    savePilot(s, p);
    expect(loadPilot(s)).toEqual(p);
  });
  it('survives a missing or corrupt save', () => {
    const s = store();
    expect(loadPilot(s)).toBeNull();
    s.setItem('project-triton.pilot', '{oops');
    expect(loadPilot(s)).toBeNull();
  });
});
