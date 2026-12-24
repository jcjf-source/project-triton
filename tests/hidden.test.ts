import { describe, expect, it } from 'vitest';
import { readBackup } from '../src/sim/backup';
import { CAMPAIGN, cheapestNear, storyOf } from '../src/sim/campaign';
import { career } from '../src/sim/career';
import { chartedSystems, followClues, gateAwake, gateKey, markedGates, pulseGates, usableGates, wakeGate } from '../src/sim/discovery';
import { landmarkSurveys, PULSE_RANGE, sellData, sitesIn, surveyPlanet } from '../src/sim/exploration';
import { gatesFrom, hiddenGate, HIDDEN_GATES } from '../src/sim/hidden';
import { boardAt } from '../src/sim/missions';
import { newPilot, recordJump } from '../src/sim/pilot';
import { jumpRoute } from '../src/sim/route';
import { SYSTEMS } from '../src/sim/systems';
import { GOOD_IDS, marketEvents, tradeTip } from '../src/sim/trade';
import { segmentDistance } from '../src/sim/traffic';
import type { Vec3 } from '../src/sim/types';

const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const open = Object.values(SYSTEMS).filter((s) => !s.hidden);
const hidden = Object.values(SYSTEMS).filter((s) => s.hidden);
const pilot = () => newPilot('Kite', '#fff', 7);

describe('hidden systems', () => {
  it('each have exactly one way in, and are dead ends', () => {
    expect(hidden.length).toBeGreaterThanOrEqual(3);
    for (const s of hidden) {
      expect(HIDDEN_GATES.filter((g) => g.to === s.id)).toHaveLength(1);
      expect(s.gates).toHaveLength(1);
      expect(gatesFrom(s.id)).toHaveLength(1);
    }
    for (const g of HIDDEN_GATES) expect(SYSTEMS[g.host].hidden).toBeFalsy();
  });

  it('never appear in what an ordinary system lists', () => {
    for (const s of open) for (const g of s.gates) expect(SYSTEMS[g.to].hidden).toBeFalsy();
  });

  it('sit in open space, too far out to pick up from the lanes', () => {
    for (const g of HIDDEN_GATES) {
      const s = SYSTEMS[g.host];
      for (const l of s.lanes) expect(segmentDistance(g.pos, l.from, l.to), g.id).toBeGreaterThan(PULSE_RANGE);
      for (const o of [...s.stations, ...s.gates]) expect(dist(g.pos, o.pos), g.id).toBeGreaterThan(PULSE_RANGE);
      for (const p of s.planets) expect(dist(g.pos, p.pos), g.id).toBeGreaterThan(p.radius * (p.rings?.outer ?? 1) + 3000);
      for (const f of s.fields) expect(dist(g.pos, f.pos), g.id).toBeGreaterThan(f.radius + 2000);
      for (const h of s.hazards ?? []) expect(dist(g.pos, h.pos), g.id).toBeGreaterThan(h.radius + 2000);
      expect(dist(g.pos, s.sun.pos)).toBeGreaterThan(s.sun.radius * 4);
      // Not so far that flying there is a chore: under two minutes at an ordinary cruise.
      expect(Math.min(...s.stations.map((o) => dist(g.pos, o.pos))), g.id).toBeLessThan(420 * 120);
    }
  });

  it('are never given away by job boards, brokers, the freight wire or the story', () => {
    const p = pilot();
    career(p).done = 60;
    const stations = new Set(hidden.flatMap((s) => s.stations.map((st) => st.id)));
    for (let t = 0; t < 40; t++) {
      p.playSeconds = t * 900;
      for (const e of marketEvents(p.playSeconds)) expect(stations.has(e.station)).toBe(false);
      for (const s of open) for (const st of s.stations) {
        for (const m of boardAt(p, st)) expect([!!SYSTEMS[m.system].hidden, stations.has(m.to ?? '')], m.title).toEqual([false, false]);
        const tip = tradeTip(p, st);
        if (tip) expect(stations.has(tip.to.id)).toBe(false);
      }
    }
    for (const s of open) for (const g of GOOD_IDS) expect(stations.has(cheapestNear(g, s.id)?.station.id ?? '')).toBe(false);
    for (const a of open) for (const b of open) for (const id of jumpRoute(a.id, b.id)!) expect(SYSTEMS[id].hidden).toBeFalsy();
  });

  it('post work of their own', () => {
    const p = pilot();
    for (const s of hidden) for (const st of s.stations) expect(boardAt(p, st).length, st.id).toBeGreaterThan(0);
  });
});

describe('finding a hidden system', () => {
  it('starts with none of them on the chart, and no way through', () => {
    const p = pilot();
    expect(chartedSystems(p).map((s) => s.id)).toEqual(open.map((s) => s.id));
    for (const g of HIDDEN_GATES) {
      expect(usableGates(p, g.host)).toEqual(SYSTEMS[g.host].gates);
      expect(markedGates(p, g.host)).toEqual([]);
    }
    expect(followClues(p)).toEqual([]);
  });

  it('marks the gate once the host system\'s survey story is complete, and says so once', () => {
    for (const g of HIDDEN_GATES) {
      const p = pilot(), sites = sitesIn(SYSTEMS[g.host]);
      career(p).found.push(...sites.slice(1).map((s) => s.id));
      expect(followClues(p)).toEqual([]);
      career(p).found.push(sites[0].id);
      expect(followClues(p)).toEqual([g]);
      expect(followClues(p)).toEqual([]);
      expect(markedGates(p, g.host)).toEqual([g]);
    }
  });

  it('has a shortcut for each: a landmark, or a chapter of the story', () => {
    const p = pilot();
    surveyPlanet(p, landmarkSurveys(SYSTEMS.halden)[0]);
    expect(followClues(p).map((g) => g.id)).toEqual(['halden-lammas']);
    storyOf(p).mission = CAMPAIGN.findIndex((m) => m.id === 'two-sorrels') + 1;
    expect(followClues(p).map((g) => g.id)).toEqual(['brackwater-undertow']);
    // Being past Okon's side story is not enough. You have to have taken it on.
    storyOf(p).mission = CAMPAIGN.length;
    expect(followClues(p)).toEqual([]);
    storyOf(p).flags.push('side-okon');
    expect(followClues(p).map((g) => g.id)).toEqual(['glasswing-windfall']);
  });

  it('can be stumbled on with the scanner alone', () => {
    const p = pilot(), g = hiddenGate('brackwater-undertow')!;
    expect(pulseGates(p, 'brackwater', [0, 0, 0])).toEqual([]);
    expect(pulseGates(p, 'halden', g.pos)).toEqual([]);
    expect(pulseGates(p, 'brackwater', [g.pos[0] + 5000, g.pos[1], g.pos[2]])).toEqual([g]);
    expect(pulseGates(p, 'brackwater', g.pos)).toEqual([]);
  });

  it('wakes the gate for good, adds the system to the chart, and pays once', () => {
    const p = pilot(), g = hiddenGate('halden-lammas')!;
    pulseGates(p, 'halden', g.pos);
    wakeGate(p, g);
    wakeGate(p, g);
    expect(gateAwake(p, g)).toBe(true);
    expect(markedGates(p, 'halden')).toEqual([]);
    expect(usableGates(p, 'halden').map((x) => x.id)).toContain(g.id);
    expect(chartedSystems(p).map((s) => s.id)).toContain('lammas');
    expect(career(p).data.filter((d) => d.id === gateKey(g))).toHaveLength(1);
    expect(sellData(p, 'halden')).toBe(g.value);
    expect(gateAwake(p, g)).toBe(true);
    expect(jumpRoute('verge', 'lammas')).toEqual(['verge', 'halden', 'lammas']);
  });

  it('survives a backup, jumps and all', () => {
    const p = pilot(), g = hiddenGate('halden-lammas')!;
    wakeGate(p, g);
    recordJump(p, 'halden', 'lammas');
    p.lastStation = 'firstfoot';
    const back = readBackup(JSON.stringify(p));
    expect(back && gateAwake(back, g)).toBe(true);
  });
});
