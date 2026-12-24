import { describe, expect, it } from 'vitest';
import { cargoUsed, newPilot, recordJump } from '../src/sim/pilot';
import { loadPilot, savePilot } from '../src/sim/save';
import { afterJump, closeCopy, crowdLine, crowdSize, dockLog, dread, gatePrompt, echoGap, echoLine, hailLine, pastSelf, returnLine, skewLine, strayCargo, wrongClearance, wrongRumor, type Wrong } from '../src/sim/seepage';
import { makeRng } from '../src/sim/rng';
import { gatesFrom } from '../src/sim/hidden';
import { SYSTEMS } from '../src/sim/systems';
import { buy, buyPrice, GOOD_IDS, repair, sell, sellPrice, upgrade } from '../src/sim/trade';

const harbor = SYSTEMS.halden.stations[0];
const stations = Object.values(SYSTEMS).flatMap((s) => s.stations);

describe('world data', () => {
  it('has gates that lead to each other', () => {
    for (const sys of Object.values(SYSTEMS)) {
      for (const g of gatesFrom(sys.id)) {
        const back = gatesFrom(g.to).find((o) => o.id === g.toGate);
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
    expect(p.credits).toBeLessThan(before);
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

describe('the gates get worse', () => {
  const haul = (seed: number, jumps: number) => {
    const p = newPilot('T', '#fff', seed);
    const seen: { n: number; wrong: Wrong; dread: number }[] = [];
    for (let i = 1; i <= jumps; i++) {
      const w = afterJump(p, recordJump(p, i % 2 ? 'halden' : 'verge', i % 2 ? 'verge' : 'halden'));
      if (w) seen.push({ n: i, wrong: w, dread: dread(p) });
    }
    return { p, seen };
  };

  it('builds steadily on the real map, for traders and roamers alike', () => {
    const median = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1];
    for (const loyal of [0.7, 0]) {
      const d2: number[] = [], d3: number[] = [];
      for (let seed = 1; seed <= 150; seed++) {
        const p = newPilot('T', '#fff', seed);
        const rnd = makeRng(seed);
        let at = 'halden', prev = '', g2 = 999, g3 = 999;
        for (let i = 1; i <= 150; i++) {
          const gates = SYSTEMS[at].gates;
          // A trader mostly turns round and goes back. A roamer picks any gate.
          let next = gates[Math.floor(rnd() * gates.length)].to;
          if (prev && rnd() < loyal) next = prev;
          afterJump(p, recordJump(p, at, next));
          prev = at;
          at = next;
          if (g2 === 999 && dread(p) >= 2) g2 = i;
          if (g3 === 999 && dread(p) >= 3) g3 = i;
        }
        d2.push(g2);
        d3.push(g3);
      }
      expect(median(d2)).toBeGreaterThanOrEqual(12);
      expect(median(d2)).toBeLessThanOrEqual(28);
      expect(median(d3)).toBeGreaterThanOrEqual(32);
      expect(median(d3)).toBeLessThanOrEqual(62);
    }
  });

  it('never eases off', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const p = newPilot('T', '#fff', seed);
      let last = dread(p);
      expect(last).toBe(0);
      for (let i = 1; i <= 80; i++) {
        afterJump(p, recordJump(p, 'halden', 'verge'));
        expect(dread(p)).toBeGreaterThanOrEqual(last);
        last = dread(p);
      }
      expect(last).toBe(3);
    }
  });

  it('holds the stranger things back until the seepage is in', () => {
    let heard = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const { p, seen } = haul(seed, 60);
      for (const s of seen.slice(0, 1)) expect(['twin', 'dock', 'counter']).toContain(s.wrong);
      for (const s of seen) {
        if (['hail', 'skew', 'return', 'manifest'].includes(s.wrong)) expect(s.dread).toBeGreaterThanOrEqual(1);
        if (s.wrong === 'crowd') expect(s.dread).toBeGreaterThanOrEqual(3);
      }
      if (seen.some((s) => s.wrong === 'hail' || s.wrong === 'skew')) heard++;
      expect(Object.values(p.seep).every((v) => v <= 1)).toBe(true);
    }
    // Most pilots should have heard something by sixty jumps, without it being guaranteed.
    expect(heard).toBeGreaterThan(85);
  });

  it('is the same story for the same pilot', () => {
    expect(haul(42, 40).seen).toEqual(haul(42, 40).seen);
  });

  it('talks in the voice of an earlier jump', () => {
    const { p } = haul(3, 12);
    expect(hailLine(p)).toMatch(/^T.*Jump \d+/);
    expect(wrongClearance(p, 'Low Harbor')).toMatch(/^Low Harbor: /);
    expect(wrongRumor(p).text.length).toBeGreaterThan(10);
  });

  it('brings back freight an earlier jump was carrying, if there is room', () => {
    const p = newPilot('T', '#fff', 5);
    expect(strayCargo(p)).toMatch(/over manifest/);
    p.cargo.rations = 3;
    recordJump(p, 'halden', 'verge');
    p.cargo = {};
    expect(strayCargo(p)).toMatch(/1 rations not on manifest.*jump 1/);
    expect(p.cargo.rations).toBe(1);
    p.cargo.rations = 10_000;
    expect(strayCargo(p)).toMatch(/more than the hold can carry/);
    expect(p.cargo.rations).toBe(10_000);
  });

  it('gathers a bigger crowd the longer you keep jumping', () => {
    const p = newPilot('Ash', '#fff', 9);
    const early = crowdSize(p);
    for (let i = 0; i < 120; i++) recordJump(p, 'halden', 'verge');
    const late = crowdSize(p);
    expect(early).toBeGreaterThanOrEqual(4);
    expect(late).toBeGreaterThan(early);
    expect(late).toBeLessThanOrEqual(14);
    expect(crowdLine(p, late)).toContain('reads Ash');
  });

  it('plays things back between gates once it is bad, and bends them once it is worse', () => {
    const p = newPilot('Ash', '#fff', 2);
    expect(echoGap(p)).toBeNull();
    p.lastWrong = 6;
    p.seep.verge = 0.3;
    expect(echoGap(p, () => 0)).toBe(260);
    expect(echoLine(p, 'Verge system. Jump 7 logged.', () => 0)).toBe('Verge system. Jump 7 logged.');
    p.seep.verge = 0.6;
    expect(echoGap(p, () => 0)).toBe(150);
    expect(echoLine(p, 'Verge system. Jump 7 logged.', () => 0.9)).toBe('Verge system. Jump 8 logged.');
    expect(echoLine(p, 'Low Harbor: Clear skies, Ash.', () => 0.9)).toBe('Low Harbor: Clear skies, the other Ash.');
  });

  it('closes a copy you destroy, salvages its cargo, and never sends it again', () => {
    const p = newPilot('Ash', '#fff', 4);
    p.cargo.alloy = 5;
    recordJump(p, 'halden', 'verge');
    p.cargo = {};
    p.paint = '#000';
    recordJump(p, 'verge', 'halden');
    p.seep.halden = 0.5;
    expect(returnLine(p, p.jumps[0])).toMatch(/^Ash: /);
    const r = closeCopy(p, 1, 'halden');
    expect(r.line).toBe('Gate log: jump 1 closed.');
    expect(r.salvage).toBe('Salvage: 5 alloy, seals dated jump 1.');
    expect(p.cargo.alloy).toBe(5);
    expect(p.seep.halden).toBeCloseTo(0.46);
    for (let i = 0; i < 20; i++) expect(pastSelf(p).n).toBe(2);
    closeCopy(p, 2, 'halden');
    // Every copy closed: something still answers.
    expect([1, 2]).toContain(pastSelf(p).n);
  });

  it('keeps a dock log with you in it at times you were elsewhere', () => {
    const p = newPilot('Ash', '#fff', 3);
    for (let i = 0; i < 6; i++) {
      p.playSeconds = i * 900;
      recordJump(p, 'halden', 'verge');
    }
    p.playSeconds = 6000;
    expect(dockLog(p, () => 0)).toBeNull();
    p.lastWrong = 5;
    p.seep.verge = 0.3;
    const mid = dockLog(p, () => 0)!;
    expect(mid.who).toBe('Dock log');
    expect(mid.text).toMatch(/^Ash, bay \d+, .* ago\./);
    expect(mid.text).not.toMatch(/ in \d+ min/);
    p.seep.verge = 0.6;
    expect(dockLog(p, () => 0)!.text).toMatch(/Ash, bay \d+, in \d+ min\.$/);
    expect(dockLog(p, () => 0.99)).toBeNull();
  });

  it('changes the gate prompt late on, but holds it steady between jumps', () => {
    const p = newPilot('Ash', '#fff', 3);
    expect(gatePrompt(p, 'halden-verge', 'Verge')).toBe('F  Jump to Verge');
    p.lastWrong = 5;
    p.seep.verge = 0.6;
    const odd = new Set<string>();
    for (let i = 0; i < 40; i++) {
      recordJump(p, 'halden', 'verge');
      const a = gatePrompt(p, 'halden-verge', 'Verge');
      expect(gatePrompt(p, 'halden-verge', 'Verge')).toBe(a);
      if (a !== 'F  Jump to Verge') odd.add(a);
      expect(a.startsWith('F  ')).toBe(true);
    }
    expect(odd.size).toBeGreaterThan(1);
  });

  it('lets the clock drift from seconds to years', () => {
    const p = newPilot('T', '#fff', 1);
    p.seep.verge = 0.15;
    expect(skewLine(p, 'verge')).toMatch(/ s\. Correcting\.$/);
    p.seep.verge = 1;
    expect(skewLine(p, 'verge')).toMatch(/years\. Correcting\.$/);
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
