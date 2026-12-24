import { describe, expect, it } from 'vitest';
import { FACTIONS } from '../src/sim/factions';
import { gatesFrom } from '../src/sim/hidden';
import { newPilot, recordJump } from '../src/sim/pilot';
import { jumpRoute, routeGate, visitedSystems } from '../src/sim/route';
import { segmentDistance, trafficCount, trafficRoutes } from '../src/sim/traffic';
import { hazardAt } from '../src/sim/hazards';
import { rumorsAt } from '../src/sim/rumors';
import { SYSTEMS } from '../src/sim/systems';
import type { Vec3 } from '../src/sim/types';

const systems = Object.values(SYSTEMS);
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('star map', () => {
  it('has at least ten populated systems, filed under their own ids', () => {
    expect(systems.length).toBeGreaterThanOrEqual(10);
    for (const [key, sys] of Object.entries(SYSTEMS)) {
      expect(sys.id).toBe(key);
      expect(sys.stations.length).toBeGreaterThan(0);
    }
  });

  it('puts Neptune and Triton in Sol', () => {
    const names = SYSTEMS.sol.planets.map((p) => p.name);
    expect(names).toContain('Neptune');
    expect(names).toContain('Triton');
    expect(SYSTEMS.sol.stations.map((s) => s.id)).toContain('triton-station');
  });

  it('uses each id once across the whole map', () => {
    for (const ids of [systems.flatMap((s) => s.stations.map((o) => o.id)), systems.flatMap((s) => s.gates.map((o) => o.id)), systems.flatMap((s) => s.lanes.map((o) => o.id))]) {
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('can reach every system from the start', () => {
    const seen = new Set(['halden']);
    const queue = ['halden'];
    while (queue.length) for (const g of gatesFrom(queue.shift()!)) if (!seen.has(g.to)) seen.add(g.to), queue.push(g.to);
    expect([...seen].sort()).toEqual(Object.keys(SYSTEMS).sort());
  });

  it('gives every system and station a known faction', () => {
    for (const sys of systems) {
      expect(FACTIONS[sys.faction], sys.id).toBeDefined();
      expect(sys.blurb.length).toBeGreaterThan(10);
      for (const st of sys.stations) if (st.faction) expect(FACTIONS[st.faction], st.id).toBeDefined();
    }
  });

  it('gives every station something to talk about', () => {
    for (const st of systems.flatMap((s) => s.stations)) expect(rumorsAt(st.id).length, st.id).toBeGreaterThan(1);
  });

  it('looks different from system to system', () => {
    const skies = systems.map((s) => s.nebula.join());
    expect(new Set(skies).size).toBe(skies.length);
    const looks = systems.filter((s) => s.look).map((s) => s.look);
    expect(new Set(looks).size).toBe(looks.length);
  });
});

describe('system layout', () => {
  it('ends a lane near every gate and every station', () => {
    for (const sys of systems) {
      const ends = sys.lanes.flatMap((l) => [l.from, l.to]);
      for (const p of [...sys.gates, ...sys.stations]) {
        expect(Math.min(...ends.map((e) => dist(e, p.pos))), `${sys.id}/${p.id}`).toBeLessThan(3000);
      }
    }
  });

  it('keeps gates well apart', () => {
    for (const sys of systems) {
      for (const a of sys.gates) for (const b of sys.gates) if (a !== b) expect(dist(a.pos, b.pos)).toBeGreaterThan(8000);
    }
  });

  it('keeps lanes, stations and gates out of rings and suns', () => {
    for (const sys of systems) {
      const points = [...sys.stations.map((s) => s.pos), ...sys.gates.map((g) => g.pos)];
      for (const l of sys.lanes) {
        for (let t = 0; t <= 1; t += 0.02) points.push(l.from.map((v, i) => v + (l.to[i] - v) * t) as Vec3);
      }
      const stars = [sys.sun, ...(sys.companion ? [sys.companion] : [])];
      for (const q of points) {
        for (const s of stars) expect(dist(q, s.pos)).toBeGreaterThan(s.radius * 4);
        for (const pl of sys.planets) {
          if (pl.rings) expect(dist(q, pl.pos), `${sys.id}/${pl.name}`).toBeGreaterThan(pl.radius * pl.rings.outer + 800);
        }
      }
    }
  });

  it('keeps pirates off the docking ring', () => {
    for (const sys of systems) {
      for (const z of sys.pirates) for (const st of sys.stations) expect(dist(z.pos, st.pos), sys.id).toBeGreaterThan(3500);
    }
  });
});

describe('star chart and routes', () => {
  it('places every system on the chart, clear of the others', () => {
    for (const a of systems) {
      expect(a.chart[0]).toBeGreaterThanOrEqual(4);
      expect(a.chart[0]).toBeLessThanOrEqual(86);
      expect(a.chart[1]).toBeGreaterThanOrEqual(3);
      expect(a.chart[1]).toBeLessThanOrEqual(53);
      for (const b of systems) if (a !== b) expect(Math.hypot(a.chart[0] - b.chart[0], a.chart[1] - b.chart[1]), `${a.id}/${b.id}`).toBeGreaterThan(9);
    }
  });

  it('finds the fewest jumps, and the gate to take first', () => {
    expect(jumpRoute('halden', 'halden')).toEqual(['halden']);
    expect(jumpRoute('halden', 'isolde')).toEqual(['halden', 'hearth', 'isolde']);
    expect(jumpRoute('halden', 'sol')).toHaveLength(5);
    expect(jumpRoute('halden', 'nowhere')).toBeNull();
    expect(routeGate('halden', 'isolde')?.to).toBe('hearth');
    expect(routeGate('sol', 'sol')).toBeNull();
    for (const a of systems) for (const b of systems) {
      const path = jumpRoute(a.id, b.id)!;
      for (let i = 1; i < path.length; i++) expect(gatesFrom(path[i - 1]).some((g) => g.to === path[i])).toBe(true);
    }
  });

  it('remembers where the pilot has been', () => {
    const p = newPilot('T', '#fff', 1);
    expect([...visitedSystems(p)]).toEqual(['halden']);
    recordJump(p, 'halden', 'verge');
    expect([...visitedSystems(p)].sort()).toEqual(['halden', 'verge']);
  });
});

describe('station looks', () => {
  it('uses many station shapes, not one model everywhere', () => {
    const styles = new Set(systems.flatMap((s) => s.stations.map((st) => st.style ?? 'ring')));
    expect(styles.size).toBeGreaterThanOrEqual(8);
  });
});

describe('landmarks', () => {
  it('gives every system something to fly out and look at, in open space', () => {
    for (const sys of systems) {
      expect(sys.landmarks?.length, sys.id).toBeGreaterThan(0);
      for (const l of sys.landmarks ?? []) {
        expect(l.blurb.length).toBeGreaterThan(20);
        for (const pl of sys.planets) expect(dist(l.pos, pl.pos), `${l.id}/${pl.name}`).toBeGreaterThan(pl.radius * (pl.rings?.outer ?? 1) + 2000);
        for (const st of sys.stations) expect(dist(l.pos, st.pos), `${l.id}/${st.id}`).toBeGreaterThan(3000);
        for (const g of sys.gates) expect(dist(l.pos, g.pos), `${l.id}/${g.id}`).toBeGreaterThan(3000);
        for (const f of sys.fields) expect(dist(l.pos, f.pos), `${l.id}/${f.name}`).toBeGreaterThan(f.radius + 1500);
        for (const ln of sys.lanes) {
          for (let t = 0; t <= 1; t += 0.02) expect(dist(l.pos, ln.from.map((v, i) => v + (ln.to[i] - v) * t) as Vec3), `${l.id}/${ln.id}`).toBeGreaterThan(1500);
        }
      }
    }
    const ids = systems.flatMap((s) => (s.landmarks ?? []).map((l) => l.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('station traffic', () => {
  it('finds clear runs for traffic in every busy system', () => {
    for (const sys of systems) {
      const routes = trafficRoutes(sys);
      if (trafficCount(sys) > 0) expect(routes.length, sys.id).toBeGreaterThanOrEqual(2);
      for (const r of routes) for (const pl of sys.planets) expect(segmentDistance(pl.pos, r.from, r.to), `${sys.id}: ${r.label} / ${pl.name}`).toBeGreaterThan(pl.radius);
    }
  });

  it('leaves Hush empty', () => {
    expect(trafficCount(SYSTEMS.hush)).toBe(0);
  });
});

describe('hazards', () => {
  it('keeps hazards off stations, gates and lanes', () => {
    for (const sys of systems) {
      for (const hz of sys.hazards ?? []) {
        for (const p of [...sys.stations, ...sys.gates]) expect(dist(hz.pos, p.pos), `${hz.id}/${p.id}`).toBeGreaterThan(hz.radius + 1500);
        for (const l of sys.landmarks ?? []) expect(dist(hz.pos, l.pos), `${hz.id}/${l.id}`).toBeGreaterThan(hz.radius + 1000);
        for (const ln of sys.lanes) expect(segmentDistance(hz.pos, ln.from, ln.to), `${hz.id}/${ln.id}`).toBeGreaterThan(hz.radius + 800);
        for (const r of trafficRoutes(sys)) expect(segmentDistance(hz.pos, r.from, r.to), `${hz.id}: ${r.label}`).toBeGreaterThan(hz.radius);
      }
    }
  });

  it('knows when you are inside one', () => {
    const hz = SYSTEMS.corvane.hazards![0];
    expect(hazardAt(SYSTEMS.corvane, hz.pos)?.id).toBe(hz.id);
    expect(hazardAt(SYSTEMS.corvane, [0, 0, 0])).toBeNull();
  });
});

describe('dead systems', () => {
  it('routes ordinary traffic round dead systems when there is a fair way round', () => {
    expect(jumpRoute('halden', 'sol')).not.toContain('hush');
    expect(jumpRoute('corvane', 'sol')).not.toContain('hush');
    // Through Hush really is much shorter from Glasswing, so it stays.
    expect(jumpRoute('glasswing', 'sol')).toEqual(['glasswing', 'hush', 'sol']);
  });

  it('runs no scheduled traffic to a dead system', () => {
    for (const sys of systems) for (const r of trafficRoutes(sys)) {
      for (const g of sys.gates) if (SYSTEMS[g.to].traffic === 0) expect(r.label.includes(g.name), `${sys.id}: ${r.label}`).toBe(false);
    }
  });
});
