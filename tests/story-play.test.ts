import { afterEach, describe, expect, it } from 'vitest';
import {
  attackersDue, CAMPAIGN, collectPoints, currentObjective, objectiveSpot, pathOf, PICKUP, resolveSpot, stepProgress, storyActor,
  storyEvent, storyGauge, storyOf, type Mission, type Note, type Objective,
} from '../src/sim/campaign';
import { newPilot, type Pilot } from '../src/sim/pilot';
import type { Vec3 } from '../src/sim/types';

/** Plays one made-up chapter, so the objective kinds can be tested before any chapter uses them. */
function trial(...objectives: Objective[]): Pilot {
  const m: Mission = { id: 'trial', act: 6, title: 'Trial', objectives, reward: 0 };
  CAMPAIGN.push(m);
  const p = newPilot('Kestrel', '#fff', 1);
  storyOf(p).mission = CAMPAIGN.length - 1;
  storyOf(p).missionId = 'trial';
  return p;
}

afterEach(() => {
  while (CAMPAIGN.at(-1)?.id === 'trial') CAMPAIGN.pop();
});

const lowHarbor = resolveSpot('halden', { anchor: 'low-harbor', offset: [0, 0, 0] })!;
const off = (v: Vec3, x: number, y = 0, z = 0): Vec3 => [v[0] + x, v[1] + y, v[2] + z];

function tick(p: Pilot, pos: Vec3, seconds: number, hostiles = 0, system = 'halden'): Note[] {
  const out: Note[] = [];
  for (let t = 0; t < seconds; t++) {
    const notes = storyEvent(p, { type: 'tick', system, pos, dt: 1, hostiles });
    out.push(...notes);
    // Stop where a step fails, as a player would before trying again.
    if (notes.some((n) => n.kind === 'comm' && n.text.includes('Try again'))) break;
  }
  return out;
}

const said = (notes: Note[]) => notes.flatMap((n) => (n.kind === 'lines' ? n.lines.map((l) => l.text) : []));
const comms = (notes: Note[]) => notes.flatMap((n) => (n.kind === 'comm' ? [n.text] : []));
const done: Objective = { kind: 'dock', station: 'low-harbor', hint: 'Back to Low Harbor.', say: [] };

describe('hold', () => {
  const hold: Objective = {
    kind: 'hold', system: 'halden', spot: { anchor: 'low-harbor', offset: [2000, 0, 0] }, label: 'Listening point', radius: 300, seconds: 60,
    during: [{ who: 'Ines', text: 'Halfway.' }], hint: 'Hold position.', say: [{ who: 'Ines', text: 'Got it.' }],
    attackers: { name: 'Auditor', count: 4, waves: 2 },
  };

  it('counts only while you are inside the circle, and pauses outside it', () => {
    const p = trial(hold, done);
    tick(p, off(lowHarbor, 2000), 20);
    tick(p, lowHarbor, 30);
    expect(stepProgress(p)).toBeCloseTo(20 / 60);
    expect(storyGauge(p)?.text).toBe('Holding 0:20 / 1:00');
    const notes = tick(p, off(lowHarbor, 2100), 40);
    expect(said(notes)).toEqual(['Halfway.', 'Got it.']);
    expect(currentObjective(p)?.kind).toBe('dock');
  });

  it('sends attackers in waves as the count goes up, and kills of them are counted', () => {
    const p = trial(hold, done);
    expect(attackersDue(p)).toBeNull();
    tick(p, off(lowHarbor, 2000), 10);
    expect(attackersDue(p)).toMatchObject({ name: 'Auditor', size: 2, due: 1 });
    tick(p, off(lowHarbor, 2000), 40);
    expect(attackersDue(p)?.due).toBe(2);
    storyEvent(p, { type: 'kill', name: 'Auditor' });
    expect(storyOf(p).kills).toBe(1);
    expect(currentObjective(p)?.kind).toBe('hold');
  });

  it('marks the circle on the map but never counts as arriving', () => {
    const p = trial(hold, done);
    expect(objectiveSpot(p)).toMatchObject({ label: 'Listening point', radius: 0, area: 300 });
  });
});

describe('escort', () => {
  const escort: Objective = {
    kind: 'escort', system: 'halden', from: { anchor: 'low-harbor', offset: [1000, 0, 0] }, to: { anchor: 'low-harbor', offset: [3000, 0, 0] },
    label: 'Ruth', speed: 100, range: 800, hull: 20, hint: 'Escort Ruth.', say: [{ who: 'Ruth', text: 'Made it.' }],
    fail: [{ who: 'Ruth', text: 'Mayday.' }],
  };

  it('waits for you, flies only while you keep up, and arrives', () => {
    const p = trial(escort, done);
    tick(p, lowHarbor, 0);
    expect(storyActor(p)).toMatchObject({ label: 'Ruth', pos: off(lowHarbor, 1000), moving: false });
    // Too far away to set off.
    tick(p, off(lowHarbor, -2000), 10);
    expect(storyActor(p)?.moving).toBe(false);
    tick(p, off(lowHarbor, 1000), 5);
    expect(storyActor(p)?.pos[0]).toBeCloseTo(lowHarbor[0] + 1500);
    // Fall behind and it waits.
    tick(p, off(lowHarbor, -2000), 5);
    expect(storyActor(p)?.pos[0]).toBeCloseTo(lowHarbor[0] + 1500);
    expect(storyGauge(p, off(lowHarbor, -2000))).toMatchObject({ warn: true });
    const notes = tick(p, off(lowHarbor, 2300), 15);
    expect(said(notes)).toContain('Made it.');
    expect(currentObjective(p)?.kind).toBe('dock');
  });

  it('fails if attackers are left alive too long, and starts again from the beginning', () => {
    const p = trial(escort, done);
    tick(p, off(lowHarbor, 1000), 3);
    const notes = tick(p, off(lowHarbor, 1300), 12, 2);
    expect(said(notes)).toContain('Mayday.');
    expect(comms(notes)[0]).toMatch(/^Ruth was destroyed\. Try again: Escort Ruth\./);
    expect(storyActor(p)).toMatchObject({ pos: off(lowHarbor, 1000), moving: false });
    expect(storyOf(p).tries).toBe(1);
  });
});

describe('tail', () => {
  const tail: Objective = {
    kind: 'tail', system: 'halden', path: [{ anchor: 'low-harbor', offset: [0, 0, 2000] }, { anchor: 'low-harbor', offset: [0, 0, 6000] }],
    label: 'Sorrel', speed: 200, near: 300, far: 1500, grace: 5, hint: 'Follow Sorrel.', say: [{ who: 'You', text: 'There.' }],
  };

  function follow(p: Pilot, gap: number, seconds: number): Note[] {
    const out: Note[] = [];
    for (let t = 0; t < seconds; t++) {
      const a = storyActor(p);
      if (!a) break;
      out.push(...tick(p, off(a.pos, 0, 0, -gap), 1));
    }
    return out;
  }

  it('sets off when you get close, and finishes if you keep your distance', () => {
    const p = trial(tail, done);
    expect(pathOf(currentObjective(p)!)).toHaveLength(2);
    const notes = follow(p, 800, 25);
    expect(said(notes)).toContain('There.');
  });

  it('spots you if you crowd it, and loses you if you hang back', () => {
    const near = trial(tail, done);
    expect(comms(follow(near, 100, 10))[0]).toMatch(/^They spotted you\./);
    CAMPAIGN.pop();
    const far = trial(tail, done);
    follow(far, 800, 2);
    expect(comms(follow(far, 2500, 10))[0]).toMatch(/^You lost them\./);
  });

  it('forgives a moment out of the band', () => {
    const p = trial(tail, done);
    follow(p, 800, 2);
    follow(p, 2000, 3);
    expect(said(follow(p, 800, 20))).toContain('There.');
  });
});

describe('defend', () => {
  const defend: Objective = {
    kind: 'defend', system: 'halden', spot: { anchor: 'low-harbor', offset: [0, 0, 0] }, label: 'Low Harbor', name: 'Raider', count: 4, waves: 2,
    hull: 30, hint: 'Defend Low Harbor.', fail: [{ who: 'Marta', text: "We're hit." }],
  };

  it('is won by killing every attacker', () => {
    const p = trial(defend, done);
    for (let i = 0; i < 4; i++) storyEvent(p, { type: 'kill', name: 'Raider' });
    expect(currentObjective(p)?.kind).toBe('dock');
  });

  it('is lost if they live long enough to break what you are guarding', () => {
    const p = trial(defend, done);
    storyEvent(p, { type: 'kill', name: 'Raider' });
    tick(p, lowHarbor, 10, 2);
    expect(storyGauge(p)?.text).toBe('Low Harbor 33%');
    const notes = tick(p, lowHarbor, 10, 2);
    expect(said(notes)).toEqual(["We're hit."]);
    expect(storyOf(p).kills).toBe(0);
  });
});

describe('collect', () => {
  const collect: Objective = {
    kind: 'collect', system: 'halden', spot: { anchor: 'low-harbor', offset: [0, 3000, 0] }, label: 'Debris', item: 'Ring pieces', count: 5, spread: 900,
    between: [{ who: 'Dace', text: 'Another.' }], hint: 'Pick up the ring pieces.', say: [{ who: 'Dace', text: 'That is all of them.' }],
  };

  it('picks pieces up as you fly through them, and ends with the last', () => {
    const p = trial(collect, done);
    const pts = collectPoints(p);
    expect(pts).toHaveLength(5);
    // Spread out, none on top of another.
    for (const a of pts) for (const b of pts) if (a !== b) expect(Math.hypot(...a.pos.map((v, i) => v - b.pos[i]))).toBeGreaterThan(PICKUP * 2);
    const first = tick(p, pts[0].pos, 1);
    expect(said(first)).toEqual(['Another.']);
    expect(comms(first)).toEqual(['Ring pieces 1/5']);
    expect(collectPoints(p)).toHaveLength(4);
    let notes: Note[] = [];
    for (const c of collectPoints(p)) notes = tick(p, off(c.pos, 30), 1);
    expect(said(notes)).toEqual(['That is all of them.']);
  });
});

describe('time limits', () => {
  it('fails a delivery that takes too long, and the cargo spoils', () => {
    const p = trial({
      kind: 'deliver', station: 'cutters-yard', good: 'rations', qty: 10, limit: 120, hint: 'Rush rations to the Yard.', say: [],
      fail: [{ who: 'Dace', text: 'Too late.' }],
    }, done);
    p.cargo.rations = 12;
    expect(storyGauge(p)?.text).toBe('2:00 left');
    // The clock runs everywhere, even in another system.
    const notes = tick(p, [0, 0, 0], 120, 0, 'verge');
    expect(said(notes)).toEqual(['Too late.']);
    expect(p.cargo.rations).toBe(2);
    expect(storyGauge(p)?.text).toBe('2:00 left');
  });

  it('is beaten by finishing in time', () => {
    const p = trial({ kind: 'deliver', station: 'cutters-yard', good: 'rations', qty: 10, limit: 120, hint: 'Rush rations.', say: [] }, done);
    p.cargo.rations = 10;
    tick(p, [0, 0, 0], 100);
    storyEvent(p, { type: 'dock', station: 'cutters-yard' });
    expect(currentObjective(p)?.kind).toBe('dock');
    expect(storyOf(p).prog).toBeUndefined();
  });
});
