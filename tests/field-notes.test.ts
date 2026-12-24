import { describe, expect, it } from 'vitest';
import { career } from '../src/sim/career';
import { FIELD_NOTES } from '../src/sim/field-notes';
import { pulse, scanSite, sellData, sitesIn, surveyLog } from '../src/sim/exploration';
import { newPilot } from '../src/sim/pilot';
import { SYSTEMS } from '../src/sim/systems';

describe('survey log', () => {
  it('gives each hidden site its own report matched to the kind of signal', () => {
    const reports = new Set<string>(), covers = new Set<number>();
    for (const system of Object.values(SYSTEMS)) {
      const { entries, art } = FIELD_NOTES[system.id];
      expect(art).toBeGreaterThanOrEqual(0);
      expect(art).toBeLessThan(13);
      expect(covers.has(art)).toBe(false);
      covers.add(art);
      const sites = sitesIn(system);
      expect(sites.map(s => [s.kind, s.text])).toEqual(entries);
      for (const site of sites) {
        expect(reports.has(site.text)).toBe(false);
        reports.add(site.text);
      }
    }
  });

  it.each(Object.keys(SYSTEMS))('keeps %s clues after a sale and reveals the ending only when all sites have been scanned', system => {
    const p = newPilot('Kite', '#fff', 22);
    const sites = sitesIn(SYSTEMS[system]);
    const last = sites.at(-1)!;
    pulse(p, system, last.pos);
    expect(surveyLog(p, system).sites).toEqual([]);
    expect(surveyLog(p, system).title).toBeUndefined();
    scanSite(p, last);
    expect(surveyLog(p, system).sites).toEqual([last]);
    expect(surveyLog(p, system).title).toBe(FIELD_NOTES[system].title);
    expect(sellData(p, system)).toBeGreaterThan(0);
    expect(career(p).data).toEqual([]);
    expect(surveyLog(p, system).sites).toEqual([last]);
    // Older pilots only have IDs. Scan order and unrelated finds do not matter.
    career(p).found.push('old/unrecognised');
    for (const s of sites.slice(0, -1).reverse()) {
      expect(surveyLog(p, system).ending).toBeUndefined();
      career(p).found.push(s.id);
    }
    expect(surveyLog(p, system)).toMatchObject({ sites, ending: FIELD_NOTES[system].ending });
  });
});
