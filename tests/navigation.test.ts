import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FlightBody, IDLE } from '../src/game/flight';
import { categories, localRoutes, type Nav } from '../src/game/destinations';
import { clearancePoints, crossedFreeRing, crossedRing, fastestLane, followCourse, laneProgress, LANE_SPEED, plotCourse, remaining } from '../src/game/navigation';
import { HULLS, SHIP_IDS } from '../src/sim/hulls';
import { SYSTEMS } from '../src/sim/systems';
import type { LaneDef } from '../src/sim/types';

const lane = (def: LaneDef) => {
  const from = new Vector3(...def.from), to = new Vector3(...def.to);
  return { def, from, to, dir: to.clone().sub(from).normalize(), length: from.distanceTo(to) };
};
const halden = SYSTEMS.halden;
const [harbor, yard, tam] = halden.stations.map(st => ({pos: new Vector3(...st.pos)}));
const lanes = halden.lanes.map(lane);

describe('local navigation', () => {
  const story = { name: '◆ Cutter’s Yard', pos: yard.pos.clone() };
  const gate = { name: 'Verge Gate', pos: new Vector3(...halden.gates[0].pos) };
  const navs: Nav[] = [
    { ...yard, kind: 'Station', name: 'Cutter’s Yard' }, { ...gate, kind: 'Gate' },
    { ...gate, name: '✦ Delivery', job: 'supply' }, story,
  ];
  it('shows a selected story port and assigned gate once each with the first autopilot lane', () => {
    const routes = localRoutes(navs, 3, story, harbor.pos, lanes, 420, true);
    expect(routes).toHaveLength(2);
    expect(routes[0]).toMatchObject({ name: story.name, selected: true, label: 'Story', via: 'Yard Spur', index: 3 });
    expect(routes[1]).toMatchObject({ selected: false, label: 'Job', index: 2 });
    expect(routes.map(n => categories[n.kind])).toEqual(['Ports', 'Gates']);
  });
  it('preserves manual selection and hides lane advice during a ride', () => {
    const routes = localRoutes(navs, 1, story, harbor.pos, lanes, 420, false);
    expect(routes[0]).toMatchObject({ selected: true, kind: 'Gate', name: gate.name, index: 1 });
    expect(routes.every(n => !n.via)).toBe(true);
  });
});

describe('lane routing', () => {
  it('reports the same ring order in both directions, including a mid-lane pickup', () => {
    for (const l of lanes) {
      const n = l.def.rings;
      for (const sign of [1, -1]) for (let i = 0; i < n; i++) {
        const frac = i / (n - 1);
        const s = l.length * (sign > 0 ? frac : 1 - frac);
        const readout = laneProgress({ lane: l, sign, s });
        expect(readout.ring).toBe(i + 1);
        expect(readout.fraction).toBeCloseTo(frac);
      }
    }
  });
  it('sounds every hoop in free flight, including the mouths, exactly once in either direction', () => {
    for (const system of Object.values(SYSTEMS)) {
      for (const def of system.lanes) {
        const l = lane(def);
        for (let i = 0; i < def.rings; i++) {
          const center = l.from.clone().lerp(l.to, i / (def.rings - 1));
          const a = center.clone().addScaledVector(l.dir, -20);
          const b = center.clone().addScaledVector(l.dir, 20);
          for (const [start, end] of [[a, b], [b, a]]) {
            expect(crossedFreeRing(start, end, [l])).toBe(true);
            expect(crossedFreeRing(start, center, [l])).toBe(true);
            expect(crossedFreeRing(center, center, [l])).toBe(false);
            expect(crossedFreeRing(center, end, [l])).toBe(false);
          }
        }
      }
    }
  });

  it('tests the aperture where the path crosses, including glancing passes', () => {
    const road = lane({ ...lanes[0].def, from: [0, 0, 0], to: [0, 0, 1000], rings: 3 });
    const across = (x: number, y: number) =>
      crossedFreeRing(new Vector3(x, 0, 490), new Vector3(y, 0, 510), [road]);
    expect(across(51, 61)).toBe(true);
    expect(across(65, 53)).toBe(false);
    expect(across(-58, -58)).toBe(false);
    expect(crossedFreeRing(new Vector3(-2, 0, 500), new Vector3(2, 0, 500), [road])).toBe(false);
  });

  it('sounds a ring once on crossing, excluding both mouths and handling exact hits', () => {
    for (const steps of [[0, 1, 99, 100, 100, 101, 199, 201, 301], [300, 299, 201, 200, 200, 199, 101, 99, -1]]) {
      expect(steps.slice(1).map((to, i) => crossedRing(steps[i], to, 300, 4)))
        .toEqual([false, false, true, false, false, false, true, false]);
    }
  });

  it('cues every interior ring on every route at the largest flight step', () => {
    for (const system of Object.values(SYSTEMS)) {
      for (const def of system.lanes) {
        const { length } = lane(def);
        for (const sign of [1, -1]) {
          const step = sign * LANE_SPEED * .05;
          let count = 0;
          for (let s = sign > 0 ? 0 : length; s >= 0 && s <= length; s += step) {
            if (crossedRing(s, s + step, length, def.rings)) count++;
          }
          expect(count, def.id).toBe(def.rings - 2);
        }
      }
    }
  });

  it('enters the Yard Spur in either direction', () => {
    const outbound = fastestLane(harbor.pos, yard, lanes, 420)!;
    expect(outbound.lane.def.id).toBe('yard-spur');
    expect(outbound.sign).toBe(1);
    expect(fastestLane(yard.pos, harbor, lanes, 420)).toMatchObject({ sign: -1, entry: outbound.exit, exit: outbound.entry });
  });
  it('can chain multiple lanes without backtracking at an exit', () => {
    const first = fastestLane(harbor.pos, tam, lanes, 420)!;
    const second = fastestLane(first.exit, tam, lanes, 420)!;
    expect(first.lane.def.id).toBe('yard-spur');
    expect(second.lane.def.id).toBe('tam-spur');
    expect(fastestLane(second.exit, tam, lanes, 420)).toBeNull();
  });
  it('ignores a long detour, an empty network and a destination already in reach', () => {
    expect(fastestLane(harbor.pos, {pos:new Vector3(500,0,900)}, lanes, 420)).toBeNull();
    expect(fastestLane(yard.pos, harbor, [], 420)).toBeNull();
    expect(fastestLane(tam.pos, tam, lanes, 420)).toBeNull();
  });
  it('chooses the right gateway lane at Halden', () => {
    for (const [i, id] of ['halden-main', 'harvest-run', 'corvane-haul'].entries()) {
      const target = {pos:new Vector3(...halden.gates[i].pos)};
      expect(fastestLane(harbor.pos, target, lanes, 420)?.lane.def.id).toBe(id);
    }
  });
});

describe('autopilot', () => {
  it('connects every station to the other ports and outbound gates without cycling', () => {
    for (const system of Object.values(SYSTEMS)) {
      const network = system.lanes.map(lane);
      const solids = [
        ...system.planets.map(p => ({pos:new Vector3(...p.pos),r:p.radius})),
        ...system.stations.map(s => ({pos:new Vector3(...s.pos),r:95})),
      ];
      for (const start of system.stations) {
        for (const stop of [...system.stations, ...system.gates]) {
          if (start === stop) continue;
          const trip = start.name + ' → ' + stop.name;
          const goal = {pos:new Vector3(...stop.pos)};
          const b = new FlightBody(HULLS.wren.flight);
          const seen = new Set<string>();
          b.pos.set(...start.pos);
          const dir = (fastestLane(b.pos,goal,network,b.stats.cruise)?.entry ?? goal.pos).clone().sub(b.pos).normalize();
          b.pos.addScaledVector(dir,330);
          b.face(dir);
          b.vel.copy(dir).multiplyScalar(40);
          let course = plotCourse(b.pos,goal,network,solids,b.stats.cruise);
          let closest = Infinity, arrived = false;
          for (let i=0; i<4000; i++) {
            const action = followCourse(b,course);
            if (action === 'arrived') { arrived = true; break; }
            if (action === 'board') {
              const {lane,sign,exit} = course.passage!;
              expect(seen.has(lane.def.id),trip).toBe(false);
              seen.add(lane.def.id);
              b.pos.copy(exit);
              b.face(lane.dir.clone().multiplyScalar(sign));
              b.vel.copy(b.forward()).multiplyScalar(140);
              course = plotCourse(b.pos,goal,network,solids,b.stats.cruise);
              continue;
            }
            b.step(.05,action);
            for (const solid of solids) closest = Math.min(closest,b.pos.distanceTo(solid.pos)-solid.r);
          }
          expect(arrived,trip).toBe(true);
          expect(closest,trip).toBeGreaterThan(7);
          expect(remaining(b.pos,goal),trip).toBeLessThan(650);
        }
      }
    }
  });
  it('boards within ring capture range and disengages cruise', () => {
    const b = new FlightBody(HULLS.wren.flight), dt = .05;
    const course = plotCourse(b.pos, yard, lanes, [], b.stats.cruise);
    b.face(new Vector3(1,0,0));
    let action;
    for (let i = 0; i < 800; i++) {
      action = followCourse(b, course);
      if (typeof action === 'string') break;
      b.step(dt,action);
    }
    expect(action).toBe('board');
    expect(remaining(b.pos,{pos:course.passage!.entry})).toBeLessThan(170);
    expect(b.cruise).toBe('off');
  });
  it.each(SHIP_IDS)('%s can make a U-turn and avoid a station and planet', id => {
    const b = new FlightBody(HULLS[id].flight), dt = 1 / 30;
    b.face(new Vector3(0,0,1));
    b.vel.set(0,0,35);
    const solids = [{pos:new Vector3(0,0,-5800),r:1700}, {pos:new Vector3(0,0,-1400),r:95}];
    const goal = {pos:new Vector3(0,0,-12000)};
    const course = plotCourse(b.pos, goal, [], solids, b.stats.cruise);
    expect(course.waypoints.length).toBeGreaterThan(0);
    let closest = Infinity;
    for (let i = 0; i < 6000; i++) {
      const action = followCourse(b, course);
      if (typeof action === 'string') break;
      b.step(dt, action);
      for (const o of solids) closest = Math.min(closest, b.pos.distanceTo(o.pos)-o.r);
    }
    expect(closest).toBeGreaterThan(7);
    expect(b.cruise).toBe('off');
    expect(b.throttle).toBe(0);
    for (let i=0;i<180;i++) b.step(dt, IDLE);
    expect(remaining(b.pos, goal)).toBeLessThan(450);
    expect(remaining(b.pos, goal)).toBeGreaterThan(300);
  });
  it.each(SHIP_IDS)('%s stops inside survey range without hitting a planet', id => {
    const b = new FlightBody(HULLS[id].flight);
    const goal = {pos:new Vector3(900,400,-5500),radius:2600};
    const course = plotCourse(b.pos, goal, [], [{pos: goal.pos, r: goal.radius}], b.stats.cruise);
    for (let i = 0; i < 1000; i++) {
      const action = followCourse(b, course);
      if (typeof action === 'string') break;
      b.step(.05, action);
    }
    expect(b.throttle).toBe(0);
    for (let i=0;i<100;i++) b.step(.05, IDLE);
    expect(remaining(b.pos,goal)).toBeGreaterThan(280);
    expect(remaining(b.pos,goal)).toBeLessThan(445);
  });
  it('keeps the original endpoints intact and ignores obstacles off the segment', () => {
    const from = new Vector3(), to = new Vector3(1000,0,0);
    expect(clearancePoints(from,to,[{pos:new Vector3(1200,0,0),r:50}, {pos:new Vector3(500,500,0),r:50}])).toEqual([]);
    expect(from.length()).toBe(0);
    expect(to.length()).toBe(1000);
  });
});
