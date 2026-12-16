import { describe, expect, it } from 'vitest';
import {
  CAMPAIGN, currentObjective, fill, journal, objectiveText, resolveSpot, resolveStation, resolveSystem,
  storyChoose, storyDone, storyEvent, storyOf, type Note,
} from '../src/sim/campaign';
import { newPilot, recordJump, type Pilot } from '../src/sim/pilot';
import { loadPilot, savePilot } from '../src/sim/save';
import { SYSTEMS } from '../src/sim/systems';

const objectives = CAMPAIGN.flatMap((m) => m.objectives.map((o) => ({ m, o })));

describe('campaign data', () => {
  it('has unique mission ids', () => {
    expect(new Set(CAMPAIGN.map((m) => m.id)).size).toBe(CAMPAIGN.length);
  });

  it('sends you only to places that exist (or have a stand-in)', () => {
    for (const { m, o } of objectives) {
      if ('station' in o) expect(resolveStation(o.station), `${m.id} station ${o.station}`).not.toBeNull();
      if (o.kind === 'jump') expect(resolveSystem(o.to), `${m.id} jump ${o.to}`).not.toBeNull();
      if (o.kind === 'reach' || o.kind === 'destroy') expect(resolveSpot(o.system, o.spot), `${m.id} spot`).not.toBeNull();
    }
  });

  it('never puts an objective inside a planet', () => {
    for (const { o } of objectives) {
      if (o.kind !== 'reach' && o.kind !== 'destroy') continue;
      const at = resolveSpot(o.system, o.spot)!;
      for (const pl of resolveSystem(o.system)!.planets) {
        expect(Math.hypot(...at.map((v, i) => v - pl.pos[i]))).toBeGreaterThan(pl.radius + 800);
      }
    }
  });

  it('only asks you to jump somewhere a gate leads', () => {
    const reachable = new Set(Object.values(SYSTEMS).flatMap((s) => s.gates.map((g) => g.to)));
    for (const { o } of objectives) if (o.kind === 'jump') expect(reachable.has(resolveSystem(o.to)!.id)).toBe(true);
  });

  it('ends on a choice, and every mission between the first and last teaches you something', () => {
    expect(CAMPAIGN.at(-1)!.objectives.at(-1)!.kind).toBe('choose');
    for (const m of CAMPAIGN.slice(1, -1)) expect(m.secret, m.id).toBeTruthy();
  });

  it('escalates act by act', () => {
    const acts = CAMPAIGN.map((m) => m.act);
    expect([...acts].sort((a, b) => a - b)).toEqual(acts);
  });
});

/** Plays the campaign by doing exactly what each objective asks. */
function playThrough(p: Pilot, ending: string): Note[] {
  const all: Note[] = [];
  let here = 'halden';
  for (let guard = 0; guard < 200 && !storyDone(p); guard++) {
    const o = currentObjective(p)!;
    if (o.kind === 'dock') all.push(...storyEvent(p, { type: 'dock', station: resolveStation(o.station)!.station.id }));
    if (o.kind === 'deliver') {
      p.cargo[o.good] = o.qty;
      all.push(...storyEvent(p, { type: 'dock', station: resolveStation(o.station)!.station.id }));
    }
    if (o.kind === 'jump' || o.kind === 'wrong') {
      const to = o.kind === 'jump' ? resolveSystem(o.to)!.id : here === 'halden' ? 'verge' : 'halden';
      recordJump(p, here, to);
      here = to;
      all.push(...storyEvent(p, { type: 'jump', to, wrong: o.kind === 'wrong' ? 'twin' : null }));
    }
    if (o.kind === 'reach') all.push(...storyEvent(p, { type: 'reach', system: resolveSystem(o.system)!.id, pos: resolveSpot(o.system, o.spot)! }));
    if (o.kind === 'destroy') for (let i = 0; i < o.count; i++) all.push(...storyEvent(p, { type: 'kill', name: fill(p, o.name) }));
    if (o.kind === 'choose') all.push(...storyChoose(p, resolveStation(o.station)!.station.id, ending));
  }
  return all;
}

describe('playing the campaign', () => {
  for (const ending of ['close', 'open', 'stay']) {
    it(`can be finished, ending "${ending}"`, () => {
      const p = newPilot('Kestrel', '#fff', 3);
      const before = p.credits;
      const notes = playThrough(p, ending);
      expect(storyDone(p)).toBe(true);
      expect(storyOf(p).flags).toEqual([`ending-${ending}`]);
      expect(p.credits).toBe(before + CAMPAIGN.reduce((a, m) => a + m.reward, 0));
      expect(journal(p)).toHaveLength(CAMPAIGN.filter((m) => m.secret).length + 1);
      // Templates are filled in, and the pilot is addressed by name.
      const text = notes.flatMap((n) => (n.kind === 'lines' ? n.lines.map((l) => l.text) : [])).join('\n');
      expect(text).not.toMatch(/\{\w+\}/);
      expect(text).toContain('Kestrel');
      expect(currentObjective(p)).toBeNull();
      expect(objectiveText(p)).toBe('');
    });
  }

  it('changes how loud the gates are depending on the ending', () => {
    const open = newPilot('A', '#fff', 1);
    playThrough(open, 'open');
    expect(Object.values(open.seep).every((v) => v === 1)).toBe(true);
    const close = newPilot('B', '#fff', 1);
    playThrough(close, 'close');
    expect(Object.values(close.seep).every((v) => v === 0)).toBe(true);
  });
});

describe('objectives', () => {
  it('starts with the broker at Low Harbor', () => {
    const p = newPilot('T', '#fff', 1);
    const notes = storyEvent(p, { type: 'dock', station: 'low-harbor' });
    expect(notes[0]).toMatchObject({ kind: 'lines', title: 'Rations for the Yard' });
    expect(currentObjective(p)?.kind).toBe('deliver');
  });

  it('only takes deliveries you can cover, and takes them out of the hold', () => {
    const p = newPilot('T', '#fff', 1);
    storyEvent(p, { type: 'dock', station: 'low-harbor' });
    p.cargo.rations = 6;
    expect(storyEvent(p, { type: 'dock', station: 'cutters-yard' })).toEqual([]);
    p.cargo.rations = 14;
    storyEvent(p, { type: 'dock', station: 'cutters-yard' });
    expect(p.cargo.rations).toBe(4);
    expect(storyOf(p).mission).toBe(1);
  });

  it('ignores the wrong station', () => {
    const p = newPilot('T', '#fff', 1);
    expect(storyEvent(p, { type: 'dock', station: 'farrow-relay' })).toEqual([]);
    expect(storyOf(p).mission).toBe(0);
  });

  it('does not leave you waiting forever for the gates to misbehave', () => {
    const p = newPilot('T', '#fff', 1);
    const s = storyOf(p);
    s.mission = CAMPAIGN.findIndex((m) => m.objectives[0].kind === 'wrong');
    s.stepJumps = 0;
    const o = currentObjective(p)!;
    if (o.kind !== 'wrong') throw new Error('expected a wrong objective');
    for (let i = 1; i < o.patience; i++) {
      recordJump(p, 'halden', 'verge');
      storyEvent(p, { type: 'jump', to: 'verge', wrong: null });
      expect(s.step).toBe(0);
    }
    recordJump(p, 'halden', 'verge');
    storyEvent(p, { type: 'jump', to: 'verge', wrong: null });
    expect(s.step).toBe(1);
  });

  it('counts kills for a fight', () => {
    const p = newPilot('T', '#fff', 1);
    const s = storyOf(p);
    s.mission = CAMPAIGN.findIndex((m) => m.id === 'company-business');
    s.step = 1;
    storyEvent(p, { type: 'kill', name: 'Some Pirate' });
    storyEvent(p, { type: 'kill', name: 'Concourse Auditor' });
    expect(objectiveText(p)).toContain('(1/3)');
    storyEvent(p, { type: 'kill', name: 'Concourse Auditor' });
    storyEvent(p, { type: 'kill', name: 'Concourse Auditor' });
    expect(s.step).toBe(2);
  });
});

describe('story saves', () => {
  const store = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  };

  it('picks up old saves that predate the campaign', () => {
    const s = store();
    const p = newPilot('T', '#fff', 1);
    delete p.story;
    savePilot(s, p);
    const back = loadPilot(s)!;
    expect(storyOf(back).mission).toBe(0);
  });

  it('round-trips progress', () => {
    const s = store();
    const p = newPilot('T', '#fff', 1);
    storyEvent(p, { type: 'dock', station: 'low-harbor' });
    savePilot(s, p);
    expect(storyOf(loadPilot(s)!).step).toBe(1);
  });
});
