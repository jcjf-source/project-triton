import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Afterburner, FlightBody, IDLE } from '../src/game/flight';
import { TRIALS, TrialRecords, TrialRun, trialTime, type TrialCourse } from '../src/game/trials';
import { HULLS, SHIP_IDS } from '../src/sim/hulls';
import { SYSTEMS } from '../src/sim/systems';

function fly(course: TrialCourse, dt: number, useBoost: boolean) {
  const h = HULLS[course.ship];
  const run = new TrialRun(course);
  const b = new FlightBody(h.flight), burner = new Afterburner();
  b.pos.copy(run.route.launch);
  b.face(run.route.forward);
  b.vel.copy(run.route.forward).multiplyScalar(b.stats.speed);
  b.throttle = 1;
  let energy = 1;
  const from = new Vector3();
  for (let t = 0; t < 60 && !run.finished; t += dt) {
    const steering = b.steer(run.next.pos, 2);
    const boost = burner.request(useBoost && steering.off < .22, energy);
    from.copy(b.pos);
    b.step(dt, { ...IDLE, ...steering, boost });
    energy = Math.max(0, Math.min(1, energy + dt * (boost ? -h.boostDrain : h.recharge)));
    run.step(from, b.pos, dt);
  }
  expect(run.finished).toBe(true);
  return run;
}

describe('flight trials', () => {
  it('gives every hull a course, clear of the planet even at the recovery boundary', () => {
    expect(TRIALS.map(t => t.ship).sort()).toEqual([...SHIP_IDS].sort());
    for (const course of TRIALS) {
      const { route } = new TrialRun(course);
      const planet = SYSTEMS[course.system].planets[0];
      for (const { pos, normal } of route.rings) {
        expect(normal.length()).toBeCloseTo(1);
        expect(pos.distanceTo(new Vector3(...planet.pos))).toBeGreaterThan(planet.radius + 1200);
      }
      expect(course.medals[0]).toBeLessThan(course.medals[1]);
      expect(course.medals[1]).toBeLessThan(course.medals[2]);
    }
  });

  it.each(TRIALS)('$name can earn bronze at full throttle and gold with timed boosts', course => {
    for (const dt of [1/60, 1/20]) {
      expect(fly(course, dt, false).elapsed).toBeLessThan(course.medals[2]);
      expect(fly(course, dt, true).elapsed).toBeLessThan(course.medals[0]);
    }
  });

  it('only counts the next disc, rejects grazing misses, and can recover from behind', () => {
    const run = new TrialRun(TRIALS[0]);
    const [first, second] = run.route.rings;
    const offset = first.normal.clone().multiplyScalar(8);
    const outer = first.pos.clone().add(new Vector3(0, run.course.radius + 1, 0));
    expect(run.step(second.pos.clone().sub(offset), second.pos.clone().add(offset), .05)).toBe(false);
    expect(run.step(outer.clone().sub(offset), outer.clone().add(offset), .05)).toBe(false);
    expect(run.step(first.pos, first.pos.clone().add(offset), .05)).toBe(false);
    expect(run.elapsed).toBe(0);
    expect(run.step(first.pos.clone().add(offset), first.pos, .05)).toBe(true);
    expect(run.next).toBe(second);
    expect(run.splits).toEqual([0]);
    expect(run.step(first.pos.clone().sub(offset), first.pos.clone().add(offset), .05)).toBe(false);
  });

  it('times the intersection within a frame and freezes the clock at the finish', () => {
    const run = new TrialRun({ ...TRIALS[0], legs: [[0, 0, 200], [0, 0, 300]] });
    const { forward, rings: [a, b] } = run.route;
    const start = a.pos.clone().addScaledVector(forward, -2);
    const end = b.pos.clone().addScaledVector(forward, 6);
    run.step(start, a.pos.clone().addScaledVector(forward, 6), .04);
    expect(run.elapsed).toBeCloseTo(.03);
    run.step(b.pos.clone().addScaledVector(forward, -2), end, .04);
    expect(run.elapsed).toBeCloseTo(.04);
    expect(run.step(start, end, 30)).toBe(false);
    expect(run.splits).toEqual([0, .04]);
    run.reset();
    expect(run.elapsed).toBe(0);
    expect(run.next).toBe(a);
    expect(trialTime(59.999)).toBe('1:00.00');
    expect(trialTime(600.0051)).toBe('10:00.01');
  });

  it('retains only the fastest complete splits per course without web storage', () => {
    const records = new TrialRecords(), course = TRIALS[0];
    const slow = fly(course, .04, false), fast = fly(course, .04, true);
    expect(records.finish(new TrialRun(course))).toBe(false);
    expect(records.finish(slow)).toBe(true);
    expect(records.finish(fast)).toBe(true);
    expect(records.finish(slow)).toBe(false);
    expect(records.finish(fast)).toBe(false);
    expect(records.best(TRIALS[1])).toBeUndefined();
    expect(records.best(course)).toEqual(fast.splits);
    fast.reset();
    expect(records.best(course)).toHaveLength(course.legs.length);
  });

  it('does not chatter at the fuel cut-off when boost stays held', () => {
    const burner = new Afterburner();
    expect(burner.request(true, .5)).toBe(true);
    for (const energy of [.018, .021, .028, .1, .2]) expect(burner.request(true, energy)).toBe(false);
    expect(burner.request(true, .27)).toBe(true);
    expect(burner.request(true, .1)).toBe(true);
    expect(burner.request(false, .8)).toBe(false);
  });
});
