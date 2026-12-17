import { describe, expect, it } from 'vitest';
import { career, type Mission } from '../src/sim/career';
import { abandon, complete, expire, jobDestination } from '../src/sim/missions';
import { newPilot } from '../src/sim/pilot';
import { SYSTEMS } from '../src/sim/systems';

const [harbor, yard] = SYSTEMS.halden.stations;
const makePilot = () => newPilot('Rune', '#e0762f', 25);
const job: Mission = {
  id: 'run', title: 'Test run', brief: '', reward: 500, risk: 1, kind: 'courier',
  system: 'halden', from: harbor.id, to: yard.id,
};

describe('tracked contract waypoints', () => {
  it('points at the passenger destination or escort departure, and the gate once escorting', () => {
    const p = makePilot(), gate = SYSTEMS.halden.gates[0];
    expect(jobDestination(p,job)?.pos).toEqual(yard.pos);
    const escort: Mission = { ...job, kind: 'escort', to: gate.id };
    expect(jobDestination(p,escort)?.pos).toEqual(harbor.pos);
    expect(jobDestination(p,escort,true)?.pos).toEqual(gate.pos);
  });
  it('replaces a remote wreck with the return station after pickup', () => {
    const p = makePilot();
    const m: Mission = { ...job, kind: 'recover', system: 'verge', pos: [45,100,-500] };
    expect(jobDestination(p,m)).toMatchObject({ system: 'verge', pos: m.pos });
    m.got = true;
    expect(jobDestination(p,m)).toMatchObject({ system: 'halden', pos: yard.pos });
  });
  it('switches from a suitable market to the supply handoff when loaded', () => {
    const p = makePilot();
    const m: Mission = { ...job, kind: 'supply', good: 'rations', units: 3 };
    p.cargo.rations = 2;
    expect(jobDestination(p,m)?.pos).toEqual(harbor.pos);
    p.cargo.rations = 3;
    expect(jobDestination(p,m)?.pos).toEqual(yard.pos);
  });
  it('unpins completed, expired or abandoned jobs and leaves unrelated tracking alone', () => {
    for (const end of [complete, expire, abandon]) {
      const p = makePilot(), c = career(p);
      c.tracked = job.id;
      c.missions.push({ ...job, deadline:-1 });
      complete(p, { ...job, id:'elsewhere' });
      expect(c.tracked).toBe(job.id);
      end(p,job);
      expect(c.tracked).toBeUndefined();
    }
  });
});
