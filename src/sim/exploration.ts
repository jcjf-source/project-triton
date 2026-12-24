import { career, changeRep, type DataItem } from './career';
import { cargoUsed, holdSize, type Pilot } from './pilot';
import { hullOf } from './hulls';
import { danger, remoteness } from './regions';
import { hash, makeRng } from './rng';
import { FIELD_NOTES } from './field-notes';
import { SYSTEMS } from './systems';
import { addBasis } from './trade';
import type { GoodId, SystemDef, Vec3 } from './types';

/*
 * Exploration. Every system hides a handful of sites, placed from the system's
 * id so they are the same for everyone and new systems get them for free.
 * A scanner pulse picks up signals nearby; flying close and scanning one turns
 * it into survey data, sometimes salvage, which sells at any station.
 * Planets can be surveyed once each, too.
 */

export type SiteKind = 'derelict' | 'anomaly' | 'cache' | 'beacon' | 'wake';

export interface Site {
  id: string;
  system: string;
  kind: SiteKind;
  name: string;
  pos: Vec3;
  /** Credits the data is worth at a station in this system. */
  value: number;
  /** What the scan turns up, shown when it finishes. */
  text: string;
  salvage?: { good: GoodId; units: number };
  credits?: number;
}

export interface Survey { id: string; system: string; name: string; pos: Vec3; radius: number; value: number }

/** How far a scanner pulse reaches, before the hull's scanner is counted. */
export const PULSE_RANGE = 14000;
/** How close you must be to scan a site. */
export const SCAN_RANGE = 600;
export const SCAN_TIME = 4;

/** Scanner suites by hull. Explorers see further and read faster; fighters and haulers make do. */
const SCANNERS: Record<string, { range: number; time: number; name: string }> = {
  wren: { range: 1, time: 1, name: 'Civilian scanner' },
  kestrel: { range: 0.75, time: 1.25, name: 'Combat sensor' },
  drayhorse: { range: 0.85, time: 1.1, name: 'Cargo sensor' },
  lantern: { range: 1.7, time: 0.5, name: 'Deep-survey array' },
  bastion: { range: 0.9, time: 1.2, name: 'Fire-control radar' },
};

/** The pilot's scanner: pulse range in metres and seconds per close scan. */
export function scannerOf(p: Pilot): { range: number; time: number; name: string } {
  const s = SCANNERS[hullOf(p.ship).id] ?? SCANNERS.wren;
  return { range: Math.round(PULSE_RANGE * s.range), time: SCAN_TIME * s.time, name: s.name };
}
/** Data sold outside the system it came from is worth this much more. */
export const FAR_BONUS = 1.25;

const KIND_INFO: Record<SiteKind, { label: string; value: [number, number]; lines: string[] }> = {
  derelict: {
    label: 'Derelict', value: [180, 420],
    lines: [
      'A freighter, cold for years. The hold door was cut open from the inside.',
      'Lifeboat cradles empty, all of them. The log ends with a course for the gate.',
      'Hull scored like it scraped through something narrow. There is nothing narrow out here.',
      'Old company courier. Its transponder still answers, a little late, as if it has to think.',
    ],
  },
  anomaly: {
    label: 'Anomaly', value: [380, 760],
    lines: [
      'A knot of bent light about the size of a house. Instruments agree on everything except the time.',
      'Background radiation in a perfect ring, like the ripple from a stone nobody threw.',
      'Gravity here pulls very slightly toward the nearest gate.',
      'A patch of space a few degrees colder than space should be.',
    ],
  },
  cache: {
    label: 'Cache', value: [90, 200],
    lines: [
      'A smuggler\'s cache, tethered to nothing. Someone meant to come back for it.',
      'Crates wrapped in sensor foil. The labels have been carefully scraped off.',
    ],
  },
  beacon: {
    label: 'Survey beacon', value: [140, 300],
    lines: [
      'Gate-company survey buoy, decommissioned. Its last report is a list of ship names with no dates.',
      'Pre-gate navigation marker. It still broadcasts the old sublight approach, eleven years at a time.',
      'Surveyor\'s buoy. The survey is finished. The surveyor never came to collect it.',
    ],
  },
  wake: {
    label: 'Ion wake', value: [220, 480],
    lines: [
      'The trail of a big ship\'s engines, fresh. No ship registered here in a month.',
      'A long ionised trail that starts at nothing and ends at nothing.',
    ],
  },
};
const KINDS = Object.keys(KIND_INFO) as SiteKind[];
const SALVAGE: GoodId[] = ['alloy', 'machinery', 'electronics', 'fuel', 'luxuries', 'medicine'];
const GREEK = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta', 'Iota', 'Kappa'];

type V = Vec3;
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
const dist = (a: V, b: V) => len(sub(a, b));

/** Distance from p to the segment a-b. */
function segDist(p: V, a: V, b: V): number {
  const ab = sub(b, a), ap = sub(p, a);
  const t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (len(ab) ** 2 || 1)));
  return dist(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]);
}

/** True if a point is a sensible place to put something: not in a planet, sun, station or lane. */
export function clearSpot(sys: SystemDef, p: V, margin = 1200): boolean {
  if (dist(p, sys.sun.pos) < sys.sun.radius * 2 + margin) return false;
  if (sys.planets.some((pl) => dist(p, pl.pos) < pl.radius + 1500 + margin)) return false;
  if (sys.stations.some((s) => dist(p, s.pos) < 1500 + margin)) return false;
  if (sys.gates.some((g) => dist(p, g.pos) < 1200 + margin)) return false;
  if ((sys.landmarks ?? []).some((l) => dist(p, l.pos) < 2000 + margin)) return false;
  return !sys.lanes.some((l) => segDist(p, l.from, l.to) < 400 + margin / 2);
}

/** A box around everything in the system, padded, so sites stay out where people fly. */
function bounds(sys: SystemDef): { min: V; max: V } {
  const pts: V[] = [...sys.stations.map((s) => s.pos), ...sys.gates.map((g) => g.pos), ...sys.lanes.flatMap((l) => [l.from, l.to])];
  const min: V = [Infinity, Infinity, Infinity], max: V = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p[i]); max[i] = Math.max(max[i], p[i]); }
  const pad = [9000, 2500, 9000];
  for (let i = 0; i < 3; i++) { min[i] -= pad[i]; max[i] += pad[i]; }
  return { min, max };
}

/** A clear random point in the system, from the given random stream. */
export function randomSpot(sys: SystemDef, rnd: () => number): V {
  const { min, max } = bounds(sys);
  let p: V = [0, 0, 0];
  for (let tries = 0; tries < 60; tries++) {
    p = [0, 1, 2].map((i) => Math.round(min[i] + rnd() * (max[i] - min[i]))) as V;
    if (clearSpot(sys, p)) return p;
  }
  return p;
}

const cache = new Map<string, Site[]>();

/** The hidden sites of a system. Always the same for the same system. */
export function sitesIn(sys: SystemDef): Site[] {
  const hit = cache.get(sys.id);
  if (hit) return hit;
  const rnd = makeRng(hash(`sites:${sys.id}`));
  const sites: Site[] = [];
  const far = remoteness(sys), rough = danger(sys);
  // The far end of the map hides more, and it is worth more back home.
  const count = 4 + Math.floor(rnd() * 3) + (far >= 3 ? 1 : 0);
  const worth = (1 + far * 0.15 + rough * 0.4) * (sys.hidden ? 1.5 : 1);
  // Lawless systems leave wrecks and stashes; quiet, empty ones collect stranger things.
  const strange = ['unclaimed', 'glasswing-institute', 'sol-directorate'].includes(sys.faction ?? '') ? 2 : 0;
  const weights: Record<SiteKind, number> = { derelict: 1 + rough * 2, anomaly: 1 + strange, cache: 1 + rough * 2, beacon: 1, wake: 1 + strange / 2 };
  const total = KINDS.reduce((a, k) => a + weights[k], 0);
  const pickKind = (r: number): SiteKind => {
    let acc = 0;
    for (const k of KINDS) if ((acc += weights[k] / total) > r) return k;
    return KINDS[KINDS.length - 1];
  };
  for (let i = 0; i < count; i++) {
    let kind = pickKind(rnd());
    let pos: V;
    // Asteroid fields are where things get lost.
    const field = sys.fields[i];
    if (field) {
      kind = rnd() < 0.5 ? 'cache' : 'derelict';
      const a = rnd() * Math.PI * 2, d = field.radius * (0.3 + rnd() * 0.5);
      pos = [Math.round(field.pos[0] + Math.cos(a) * d), Math.round(field.pos[1] + (rnd() - 0.5) * 400), Math.round(field.pos[2] + Math.sin(a) * d)];
    } else pos = randomSpot(sys, rnd);
    const info = KIND_INFO[kind];
    const value = Math.round((info.value[0] + rnd() * (info.value[1] - info.value[0])) * worth);
    // Always advance the original stream. Skipping this draw for custom
    // reports would move the next site and reroll the cargo in old saves.
    const fallback = info.lines[Math.floor(rnd() * info.lines.length)];
    const entry = FIELD_NOTES[sys.id]?.entries[i];
    const site: Site = {
      id: `${sys.id}/site-${i}`, system: sys.id, kind, pos, value,
      name: `${info.label} ${sys.name} ${GREEK[i % GREEK.length]}`,
      text: entry?.[0] === kind ? entry[1] : fallback,
    };
    if (kind === 'derelict' || kind === 'cache') site.salvage = { good: SALVAGE[Math.floor(rnd() * SALVAGE.length)], units: 2 + Math.floor(rnd() * 5) };
    if (kind === 'cache') site.credits = Math.round((100 + Math.floor(rnd() * 250)) * worth);
    sites.push(site);
  }
  cache.set(sys.id, sites);
  return sites;
}

/** Field notes belong to the pilot, even when the underlying survey data
 * has been sold or lost. Never expose the text of a signal still in space. */
export function surveyLog(p: Pilot, system: string) {
  const notes = FIELD_NOTES[system];
  const all = sitesIn(SYSTEMS[system]);
  const found = career(p).found;
  const sites = all.filter(s => found.includes(s.id));
  return {
    title: sites.length ? notes?.title : undefined,
    art: notes?.art, sites, count: all.length,
    ending: sites.length === all.length ? notes?.ending : undefined,
  };
}

/** Each planet can be surveyed once. Bigger worlds are worth more. */
export function surveysIn(sys: SystemDef): Survey[] {
  return sys.planets.map((pl, i) => ({
    id: `${sys.id}/planet-${i}`, system: sys.id, name: pl.name, pos: pl.pos, radius: pl.radius,
    value: Math.round((120 + pl.radius * 0.05) * (1 + remoteness(sys) * 0.15)),
  }));
}

/** Landmarks can be surveyed close up, once each. */
export function landmarkSurveys(sys: SystemDef): Survey[] {
  return (sys.landmarks ?? []).map((l) => ({
    id: `${sys.id}/landmark-${l.id}`, system: sys.id, name: l.name, pos: l.pos, radius: 0,
    value: Math.round(260 * (1 + remoteness(sys) * 0.15)),
  }));
}

/** How close you need to be to survey a planet. */
export const surveyRange = (s: Survey) => (s.radius ? s.radius + 3500 : 1500);

/** Pulse the scanner. Returns the sites newly picked up. */
export function pulse(p: Pilot, system: string, at: V): Site[] {
  const c = career(p);
  const range = scannerOf(p).range;
  const fresh = sitesIn(SYSTEMS[system]).filter((s) => !c.found.includes(s.id) && !c.revealed.includes(s.id) && dist(s.pos, at) < range);
  c.revealed.push(...fresh.map((s) => s.id));
  return fresh;
}

/** Signals you have picked up in a system and not scanned yet. */
export function knownSignals(p: Pilot, system: string): Site[] {
  const c = career(p);
  return sitesIn(SYSTEMS[system]).filter((s) => c.revealed.includes(s.id) && !c.found.includes(s.id));
}

export interface ScanResult { lines: string[]; data: DataItem }

/** Finish scanning a site: log the data, and take any salvage you have room for. */
export function scanSite(p: Pilot, site: Site): ScanResult {
  const c = career(p);
  c.revealed = c.revealed.filter((id) => id !== site.id);
  c.found.push(site.id);
  const data: DataItem = { id: site.id, name: site.name, system: site.system, value: site.value };
  c.data.push(data);
  const lines = [site.text];
  if (site.salvage) {
    const n = Math.min(site.salvage.units, holdSize(p) - cargoUsed(p));
    if (n > 0) {
      addBasis(p, site.salvage.good, n, 0);
      p.cargo[site.salvage.good] = (p.cargo[site.salvage.good] ?? 0) + n;
      lines.push(`Salvaged ${n} ${site.salvage.good}.`);
    } else lines.push('Salvage left behind: no room in the hold.');
  }
  if (site.credits) {
    p.credits += site.credits;
    c.earned.exploration += site.credits;
    lines.push(`Found ${site.credits} cr in untraceable chits.`);
  }
  return { lines, data };
}

export function surveyPlanet(p: Pilot, s: Survey): DataItem {
  const c = career(p);
  c.found.push(s.id);
  const data: DataItem = { id: s.id, name: `${s.radius ? 'Planetary survey' : 'Landmark survey'}: ${s.name}`, system: s.system, value: s.value };
  c.data.push(data);
  return data;
}

export function dataPrice(item: DataItem, system: string): number {
  return Math.round(item.value * (item.system === system ? 1 : FAR_BONUS));
}

/** Sell every unsold finding at a station in `system`. Returns credits earned. */
export function sellData(p: Pilot, system: string): number {
  const c = career(p);
  const total = c.data.reduce((a, d) => a + dataPrice(d, system), 0);
  p.credits += total;
  c.earned.exploration += total;
  c.data = [];
  // Cartographers remember who brings them good charts.
  changeRep(p, SYSTEMS[system]?.faction, Math.floor(total / 500));
  return total;
}

/**
 * Once every site and planet in a system is scanned, the cartographers pay a
 * bonus for the complete chart: a third of what the pieces were worth.
 * Returns the bonus data the first time only.
 */
export function completeChart(p: Pilot, system: string): DataItem | null {
  const c = career(p);
  const id = `${system}/complete`;
  if (c.found.includes(id) || explored(p, system) < 1) return null;
  const sys = SYSTEMS[system];
  const worth = [...sitesIn(sys), ...surveysIn(sys), ...landmarkSurveys(sys)].reduce((a, s) => a + s.value, 0);
  const data: DataItem = { id, name: `Complete chart: ${sys.name}`, system, value: Math.round(worth / 3) };
  c.found.push(id);
  c.data.push(data);
  return data;
}

/** Share of a system's sites and planets you have scanned, 0 to 1. */
export function explored(p: Pilot, system: string): number {
  const sys = SYSTEMS[system];
  const all = [...sitesIn(sys), ...surveysIn(sys), ...landmarkSurveys(sys)].map((s) => s.id);
  if (!all.length) return 1;
  const c = career(p);
  return all.filter((id) => c.found.includes(id)).length / all.length;
}
