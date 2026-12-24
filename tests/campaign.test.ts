import { describe, expect, it } from 'vitest';
import {
  ACTS, BEATS, storyAgain, storyBeat, CAMPAIGN, currentMission, currentObjective, fill, journal, objectiveGate, objectiveText, resolveSpot, resolveStation, resolveSystem,
  route, storyChoose, storyActor, collectPoints, type Objective, type SpaceObjective, type Spot, TALK, storyPlace, choiceHere, shown, SHOWN, waveSize, storySoFar, cheapestNear, VOICE, storyDone, storyEvent, storyOf, storyTalk, type Note,
} from '../src/sim/campaign';
import { newPilot, recordJump, type Pilot } from '../src/sim/pilot';
import { loadPilot, savePilot } from '../src/sim/save';
import { SYSTEMS } from '../src/sim/systems';
import type { Vec3 } from '../src/sim/types';

const objectives = CAMPAIGN.flatMap((m) => m.objectives.map((o) => ({ m, o })));

/** Every point in space an objective uses. */
function spotsOf(o: Objective): Spot[] {
  if (o.kind === 'escort') return [o.from, o.to];
  if (o.kind === 'tail') return o.path;
  return 'spot' in o ? [o.spot] : [];
}

describe('campaign data', () => {
  it('has unique mission ids', () => {
    expect(new Set(CAMPAIGN.map((m) => m.id)).size).toBe(CAMPAIGN.length);
  });

  it('sends you only to places that are on the map', () => {
    for (const { m, o } of objectives) {
      if ('station' in o) expect(resolveStation(o.station), `${m.id} station ${o.station}`).not.toBeNull();
      if (o.kind === 'jump') expect(resolveSystem(o.to), `${m.id} jump ${o.to}`).not.toBeNull();
      for (const sp of spotsOf(o)) expect(resolveSpot((o as SpaceObjective).system, sp), `${m.id} spot ${sp.anchor}`).not.toBeNull();
    }
  });

  it('never puts an objective inside a planet', () => {
    for (const { o } of objectives) {
      for (const sp of spotsOf(o)) {
        const sys = (o as SpaceObjective).system, at = resolveSpot(sys, sp)!;
        for (const pl of resolveSystem(sys)!.planets) {
          expect(Math.hypot(...at.map((v, i) => v - pl.pos[i]))).toBeGreaterThan(pl.radius + 800);
        }
      }
    }
  });

  it('only asks you to jump somewhere a gate leads', () => {
    const reachable = new Set(Object.values(SYSTEMS).flatMap((s) => s.gates.map((g) => g.to)));
    for (const { o } of objectives) if (o.kind === 'jump') expect(reachable.has(resolveSystem(o.to)!.id)).toBe(true);
  });

  it('builds to a choice, with three epilogue chapters per ending, and every chapter but the first and the choice teaches you something', () => {
    const ledger = CAMPAIGN.find((m) => m.id === 'ledger')!;
    const choice = ledger.objectives.at(-1)!;
    if (choice.kind !== 'choose') throw new Error('the ledger should end on a choice');
    const codas = CAMPAIGN.filter((m) => m.requires?.startsWith('ending-'));
    // Three epilogue chapters for each ending.
    for (const c of choice.options) expect(codas.filter((m) => m.requires === c.flag), c.flag).toHaveLength(3);
    expect(codas).toHaveLength(choice.options.length * 3);
    expect(CAMPAIGN.indexOf(ledger)).toBe(CAMPAIGN.length - codas.length - 1);
    for (const m of CAMPAIGN.slice(1)) if (m !== ledger) expect(m.secret, m.id).toBeTruthy();
  });

  it('escalates act by act', () => {
    const acts = CAMPAIGN.map((m) => m.act);
    expect([...acts].sort((a, b) => a - b)).toEqual(acts);
  });
});

/** Skips straight to a chapter. */
function startAt(p: Pilot, id: string): void {
  const s = storyOf(p);
  s.mission = CAMPAIGN.findIndex((m) => m.id === id);
  s.missionId = id;
  s.step = 0;
}

/** Does what a hold, escort, tail or collect asks, a second at a time. */
function finishInSpace(p: Pilot, o: SpaceObjective): Note[] {
  const out: Note[] = [];
  const system = resolveSystem(o.system)!.id;
  for (let t = 0; t < 3600 && currentObjective(p) === o; t++) {
    const actor = storyActor(p);
    const pos: Vec3 = o.kind === 'collect' ? (collectPoints(p)[0]?.pos ?? [0, 0, 0])
      : actor ? (o.kind === 'tail' ? [actor.pos[0], actor.pos[1] + (o.near + o.far) / 2, actor.pos[2]] : actor.pos)
        : resolveSpot(o.system, (o as { spot: Spot }).spot)!;
    out.push(...storyEvent(p, { type: 'tick', system, pos, dt: 1, hostiles: 0 }));
  }
  expect(currentObjective(p), `${o.hint} should finish`).not.toBe(o);
  return out;
}

/** Plays the campaign by doing exactly what each objective asks. */
function playThrough(p: Pilot, ending: string, sideChoice = 'refuse'): Note[] {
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
    if (o.kind === 'destroy' || o.kind === 'defend') for (let i = 0; i < o.count; i++) all.push(...storyEvent(p, { type: 'kill', name: fill(p, o.name) }));
    if (o.kind === 'hold' || o.kind === 'escort' || o.kind === 'tail' || o.kind === 'collect') all.push(...finishInSpace(p, o));
    if (o.kind === 'choose') {
      const pick = o.options.find((c) => c.id === ending || c.id === sideChoice) ?? o.options[0];
      all.push(...storyChoose(p, resolveStation(o.station)!.station.id, pick.id));
    }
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
      expect(storyOf(p).flags).toEqual(['gave-recorder', 'tomas-home', 'side-okon', 'side-marta', 'refused-teller', 'side-trade', 'sided-brandt', 'escort-charge', 'message-ines', 'sorrel-home', 'fight-copy', `ending-${ending}`]);
      const played = CAMPAIGN.filter((m) => !m.requires || storyOf(p).flags.includes(m.requires));
      expect(p.credits).toBe(before + played.reduce((a, m) => a + m.reward, 0));
      expect(journal(p)).toHaveLength(played.filter((m) => m.secret).length + 1);
      // Templates are filled in, and the pilot is addressed by name.
      const text = notes.flatMap((n) => (n.kind === 'lines' ? n.lines.map((l) => l.text) : [])).join('\n');
      expect(text).not.toMatch(/\{\w+\}/);
      expect(text).toContain('Kestrel');
      expect(currentObjective(p)).toBeNull();
      // Every act after the first gets a title card.
      expect(notes.filter((n) => n.kind === 'act').map((n) => n.kind === 'act' && n.name)).toEqual(Object.values(ACTS).slice(1));
      expect(objectiveText(p)).toBe('');
    });
  }

  it('remembers where you took Tomas, and what you did with the recorder', () => {
    const said = (side: string) => storySoFar((() => { const p = newPilot('K', '#fff', 1); playThrough(p, 'close', side); return p; })())
      .flatMap((sc) => sc.lines.map((l) => l.text)).join('\n');
    expect(said('tomas-ward')).toContain('Ward six has a new bed');
    expect(said('tomas-ward')).not.toContain('I always wondered');
    expect(said('refuse')).toContain("I'll know which one comes home");
    expect(said('keep-recorder')).toContain('Says you know how this ends');
    expect(said('refuse')).toContain("She played that recorder");
    // Act III: Brandt's offer, and Sorrel paying back the recorder at the blockade.
    expect(said('refuse')).toContain('Directorate clearance confirmed');
    expect(said('keep-logs')).toContain("You're on a Combine list");
    expect(said('refuse')).toContain('This is me paying it back');
    expect(said('keep-recorder')).not.toContain('This is me paying it back');
    // Act IV: each choice has its own chapters.
    expect(said('keep-logs')).toContain('Patrol two, sweep complete');
    expect(said('refuse')).not.toContain('Patrol two, sweep complete');
    expect(said('defend-memorial')).toContain("They're shooting at the names");
    expect(said('defend-memorial')).not.toContain('Get to the Memorial');
    expect(said('refuse')).toContain('Get to the Memorial');
    // Act V and the epilogue: the message you carry home, and the other Sorrel.
    expect(said('message-dace')).toContain('Never my alloy');
    expect(said('refuse')).not.toContain('Never my alloy');
    expect(said('sorrel-stays')).toContain('She stayed in there');
    expect(said('sorrel-stays')).not.toContain('See you on the lanes');
    expect(said('refuse')).toContain('We flip a coin for the bunk');
    expect(said('hear-copy')).toContain('remember being you on purpose');
    expect(said('refuse')).toContain('In here it\'s a draw');
    // Side stories play only if you take them on.
    expect(said('refuse')).toContain('Three million tonnes');
    expect(said('skip-okon')).not.toContain('Three million tonnes');
    expect(said('skip-okon')).toContain('The gap will still be there');
  });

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
  it('starts with the broker at Low Harbor, and a first jump', () => {
    const p = newPilot('T', '#fff', 1);
    const notes = storyEvent(p, { type: 'dock', station: 'low-harbor' });
    expect(notes[0]).toMatchObject({ kind: 'lines', title: 'First Light' });
    expect(currentObjective(p)?.kind).toBe('reach');
  });

  it('only takes deliveries you can cover, and takes them out of the hold', () => {
    const p = newPilot('T', '#fff', 1);
    startAt(p, 'yard-rations');
    storyEvent(p, { type: 'dock', station: 'low-harbor' });
    p.cargo.rations = 6;
    expect(storyEvent(p, { type: 'dock', station: 'cutters-yard' })).toEqual([]);
    p.cargo.rations = 14;
    storyEvent(p, { type: 'dock', station: 'cutters-yard' });
    expect(p.cargo.rations).toBe(4);
    expect(currentMission(p)?.id).toBe('lane-thieves');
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
    s.step = CAMPAIGN[s.mission].objectives.findIndex((o) => o.kind === 'destroy');
    storyEvent(p, { type: 'kill', name: 'Some Pirate' });
    storyEvent(p, { type: 'kill', name: 'Concourse Auditor' });
    expect(objectiveText(p)).toContain('(1/3)');
    storyEvent(p, { type: 'kill', name: 'Concourse Auditor' });
    storyEvent(p, { type: 'kill', name: 'Concourse Auditor' });
    expect(currentObjective(p)?.kind).toBe('dock');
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

describe('getting there', () => {
  it('finds the shortest gate route, one hop at a time', () => {
    const r = route('halden', 'sol');
    expect(r.length).toBeGreaterThan(1);
    let at = 'halden';
    for (const g of r) {
      expect(SYSTEMS[at].gates).toContain(g);
      at = g.to;
    }
    expect(at).toBe('sol');
    expect(route('sol', 'sol')).toEqual([]);
  });

  it('can reach every story location from the start', () => {
    for (const { o } of objectives) {
      const sys = 'station' in o ? resolveStation(o.station)!.system.id : o.kind === 'jump' ? o.to : o.kind === 'reach' || o.kind === 'destroy' ? o.system : 'halden';
      if (sys !== 'halden') expect(route('halden', sys).length, sys).toBeGreaterThan(0);
    }
  });

  it('tells you which gate to take when the objective is elsewhere', () => {
    const p = newPilot('T', '#fff', 1);
    storyOf(p).mission = CAMPAIGN.findIndex((m) => m.id === 'concord');
    expect(objectiveGate(p, 'isolde')).toBeNull();
    const gate = objectiveGate(p, 'halden')!;
    expect(gate.id).toBe(route('halden', 'isolde')[0].id);
    expect(objectiveText(p, 'halden')).toContain(`take the ${gate.name}`);
    expect(objectiveText(p, 'isolde')).not.toContain('jump');
  });
});

describe('people notice', () => {
  it('changes bar talk as the story moves on', () => {
    const p = newPilot('T', '#fff', 1);
    const ward = CAMPAIGN.findIndex((m) => m.id === 'ward-six');
    storyOf(p).mission = ward;
    expect(storyTalk(p, 'saint-brannoc')).toEqual([]);
    storyOf(p).mission = ward + 1;
    expect(storyTalk(p, 'saint-brannoc').length).toBeGreaterThan(0);
  });

  it('reacts to each ending differently', () => {
    const said = ['close', 'open', 'stay'].map((e) => {
      const p = newPilot('T', '#fff', 1);
      playThrough(p, e);
      return ['farrow-relay', 'saint-brannoc', 'low-harbor', 'halvorsen-memorial', 'the-lantern'].flatMap((st) => storyTalk(p, st).map((l) => l.text)).join('|');
    });
    expect(new Set(said).size).toBe(3);
    for (const s of said) expect(s.length).toBeGreaterThan(0);
  });

  it('only gossips at real stations, about real missions', () => {
    const ids = new Set(CAMPAIGN.map((m) => m.id));
    for (const t of TALK) {
      expect(resolveStation(t.station), t.station).not.toBeNull();
      for (const m of [t.after, t.until]) if (m) expect(ids.has(m), m).toBe(true);
      if (t.ending) expect(['close', 'open', 'stay']).toContain(t.ending);
    }
  });
});

describe('helping you along', () => {
  it('points deliveries at somewhere that sells the goods cheaply', () => {
    const p = newPilot('T', '#fff', 1);
    startAt(p, 'yard-rations');
    storyEvent(p, { type: 'dock', station: 'low-harbor' });
    const buy = cheapestNear('rations', 'halden')!;
    expect(buy.station.prices.rations ?? 0).toBeLessThan(0.86);
    expect(objectiveText(p, 'halden')).toContain(`0/10 aboard. Buy at ${buy.station.name}`);
    p.cargo.rations = 10;
    expect(objectiveText(p, 'halden')).not.toContain('Buy at');
  });

  it('keeps every conversation for the journal, in order, ending with your choice', () => {
    const p = newPilot('T', '#fff', 1);
    expect(storySoFar(p)).toEqual([]);
    playThrough(p, 'open');
    const so = storySoFar(p);
    expect(so.map((s) => s.title)).toEqual(CAMPAIGN.filter((m) => (!m.requires || storyOf(p).flags.includes(m.requires)) && m.objectives.some((o) => o.say?.length)).map((m) => m.title));
    const ledger = so.find((s) => s.title === 'The Ledger')!;
    expect(ledger.lines.at(-1)!.text).toContain('What did you do?');
    expect(so.at(-1)!.title).toBe('Last Out of the Lantern');
  });

  it('makes the open channel sound wrong', () => {
    const p = newPilot('T', '#fff', 1);
    const notes = playThrough(p, 'stay');
    const voice = notes.flatMap((n) => (n.kind === 'lines' ? n.lines : [])).filter((l) => l.who === VOICE);
    expect(voice.length).toBeGreaterThan(3);
    for (const l of voice) expect(l.fx).toBe('ghost');
  });
});

describe('set pieces', () => {
  it('sends the past selves at the Triton Gate in waves, with a line between each', () => {
    const p = newPilot('Kestrel', '#fff', 1);
    const s = storyOf(p);
    s.mission = CAMPAIGN.findIndex((m) => m.id === 'first-gate');
    s.step = 1;
    const o = currentObjective(p)!;
    if (o.kind !== 'destroy') throw new Error('expected a fight');
    const size = waveSize(o);
    expect(size).toBeLessThan(o.count);
    let spoken = 0;
    for (let i = 1; i <= o.count; i++) {
      const notes = storyEvent(p, { type: 'kill', name: 'Kestrel' });
      if (i < o.count && notes.some((n) => n.kind === 'lines')) spoken++;
    }
    expect(spoken).toBe(Math.ceil(o.count / size) - 1);
    expect(s.step).toBe(0);
  });

  it('skips the codas for endings you did not choose', () => {
    const p = newPilot('T', '#fff', 1);
    playThrough(p, 'stay');
    const played = storySoFar(p).map((x) => x.title);
    expect(played).toContain('The Count');
    expect(played).not.toContain('Homecoming');
    expect(played).not.toContain('Eleven Years of Stories');
  });
});

describe('choices along the way', () => {
  it('lets you take the Company money, and people remember', () => {
    const honest = newPilot('A', '#fff', 1), bought = newPilot('B', '#fff', 1);
    const a = playThrough(honest, 'close', 'refuse'), b = playThrough(bought, 'close', 'take');
    expect(bought.credits - honest.credits).toBe(3000);
    expect(storyOf(bought).flags).toContain('took-bribe');
    const text = (notes: Note[]) => notes.flatMap((n) => (n.kind === 'lines' ? n.lines.map((l) => l.text) : [])).join('\n');
    expect(text(b)).toContain("You took Teller's money");
    expect(text(a)).not.toContain("You took Teller's money");
    expect(text(a)).toContain('Teller was clumsy');
    expect(text(b)).not.toContain('Teller was clumsy');
  });

  it('shows what leads up to a choice before the buttons', () => {
    const p = newPilot('T', '#fff', 1);
    storyOf(p).mission = CAMPAIGN.findIndex((m) => m.id === 'ledger');
    const c = choiceHere(p, 'the-lantern')!;
    expect(c.lines.length).toBeGreaterThan(2);
    expect(c.options.map((o) => o.id)).toEqual(['close', 'open', 'stay']);
    expect(choiceHere(p, 'low-harbor')).toBeNull();
  });
});

describe('what the gates have shown you', () => {
  it('writes each kind of anomaly into the journal the first time only', () => {
    const p = newPilot('T', '#fff', 1);
    const first = storyEvent(p, { type: 'jump', to: 'verge', wrong: 'twin' });
    expect(first).toContainEqual({ kind: 'secret', text: SHOWN.twin });
    expect(storyEvent(p, { type: 'jump', to: 'halden', wrong: 'twin' })).toEqual([]);
    storyEvent(p, { type: 'jump', to: 'verge', wrong: 'crowd' });
    expect(shown(p)).toEqual([SHOWN.twin, SHOWN.crowd]);
  });
});

describe('saves across versions', () => {
  it('finds its chapter by name if missions were added before it', () => {
    const p = newPilot('T', '#fff', 1);
    const s = storyOf(p);
    s.mission = CAMPAIGN.findIndex((m) => m.id === 'plaque') - 2;
    s.missionId = 'plaque';
    expect(currentMission(p)!.id).toBe('plaque');
  });

  it('stays finished when chapters are added after the end', () => {
    const p = newPilot('T', '#fff', 1);
    playThrough(p, 'close');
    storyOf(p).mission = 3;
    expect(storyDone(p)).toBe(true);
  });

  it('never points past the last objective of a chapter', () => {
    const p = newPilot('T', '#fff', 1);
    storyOf(p).step = 99;
    expect(currentObjective(p)).not.toBeNull();
  });

  it('says where you are for the title screen', () => {
    const p = newPilot('T', '#fff', 1);
    expect(storyPlace(p)).toBe('Act 1, Freight: First Light');
    playThrough(p, 'stay');
    expect(storyPlace(p)).toContain('story is over');
  });
});

describe('beats between missions', () => {
  it('only names real stations, systems, landmarks and missions', () => {
    const stations = new Set(Object.values(SYSTEMS).flatMap((s) => s.stations.map((x) => x.id)));
    const landmarks = new Set(Object.values(SYSTEMS).flatMap((s) => (s.landmarks ?? []).map((l) => l.id)));
    const missions = new Set(CAMPAIGN.map((m) => m.id));
    expect(new Set(BEATS.map((b) => b.id)).size).toBe(BEATS.length);
    for (const b of BEATS) {
      if (b.on === 'dock') expect(stations.has(b.at!), b.id).toBe(true);
      if (b.on === 'landmark') expect(landmarks.has(b.at!), b.id).toBe(true);
      if ((b.on === 'jump' || b.on === 'launch') && b.at) expect(SYSTEMS[b.at], b.id).toBeTruthy();
      if (b.before) expect(missions.has(b.before), b.id).toBe(true);
    }
  });

  it('gives every landmark on the map something to say', () => {
    for (const sys of Object.values(SYSTEMS)) {
      for (const lm of sys.landmarks ?? []) expect(BEATS.some((b) => b.on === 'landmark' && b.at === lm.id), lm.id).toBe(true);
    }
  });

  it('plays each beat once, and only when it is due', () => {
    const p = newPilot('Kestrel', '#fff', 1);
    expect(storyBeat(p, 'jump', 'verge')).toEqual([]);
    for (let i = 0; i < 3; i++) recordJump(p, 'halden', 'verge');
    const first = storyBeat(p, 'jump', 'verge');
    expect(first[0]).toMatchObject({ kind: 'lines' });
    expect(storyBeat(p, 'jump', 'halden')).toEqual([]);
    // Landmark lines wait until you've started to understand.
    expect(storyBeat(p, 'landmark', 'verge-beacon-field')).toEqual([]);
    storyOf(p).mission = CAMPAIGN.findIndex((m) => m.act === 2);
    const beacon = storyBeat(p, 'landmark', 'verge-beacon-field');
    expect(beacon[0].kind === 'lines' && beacon[0].lines[0].text).toContain('Kestrel');
  });

  it('drops teasers once the story has caught up', () => {
    const p = newPilot('T', '#fff', 1);
    storyOf(p).mission = CAMPAIGN.findIndex((m) => m.id === 'memorial') + 1;
    expect(storyBeat(p, 'dock', 'halvorsen-memorial')).toEqual([]);
  });
});

describe('going through again', () => {
  it('can only start again once the story is over, and remembers', () => {
    const p = newPilot('Kestrel', '#fff', 1);
    expect(storyAgain(p)).toBe(false);
    playThrough(p, 'close');
    const remembered = journal(p).length;
    expect(storyAgain(p)).toBe(true);
    expect(storyDone(p)).toBe(false);
    expect(storyOf(p).flags).toEqual(['again', 'was-ending-close']);
    expect(journal(p)).toHaveLength(remembered);
    expect(storyPlace(p)).toContain('time 2');
    const first = storyEvent(p, { type: 'dock', station: 'low-harbor' });
    expect(first[0].kind === 'lines' && first[0].lines[0].text).toContain("I know you");
  });

  it('can be finished again, with a different ending', () => {
    const p = newPilot('Kestrel', '#fff', 1);
    playThrough(p, 'close');
    storyAgain(p);
    playThrough(p, 'open');
    expect(storyDone(p)).toBe(true);
    const text = storySoFar(p).flatMap((sc) => sc.lines.map((l) => l.text)).join('\n');
    expect(text).toContain('You again.');
    expect(journal(p).filter((j) => j.startsWith('You closed') || j.startsWith('You opened'))).toHaveLength(2);
  });
});

describe('fitting out', () => {
  it('warns about a weak ship before the finale, and not about a strong one', () => {
    const said = (gun: 1 | 2 | 3) => {
      const p = newPilot('T', '#fff', 1);
      p.loadout.gun = gun;
      return playThrough(p, 'close').flatMap((n) => (n.kind === 'lines' ? n.lines.map((l) => l.text) : [])).join('\n');
    };
    expect(said(1)).toContain('Better guns than those');
    expect(said(3)).not.toContain('Better guns than those');
  });
});
