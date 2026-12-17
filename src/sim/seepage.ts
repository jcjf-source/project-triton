/*
 * ############################  SPOILERS  ############################
 * This file decides when things go wrong, and which things.
 * If you want the game to surprise you, stop reading here.
 * ####################################################################
 */
import { cargoUsed, holdSize, roll, type Pilot } from './pilot';
import { hash, makeRng } from './rng';
import type { GoodId, JumpRecord } from './types';

export type Wrong = 'phantom' | 'twin' | 'long-transit' | 'dock' | 'bar' | 'counter' | 'return' | 'hail' | 'skew' | 'manifest' | 'crowd';

/** How far gone things are: 0 nothing yet, 1 uneasy, 2 wrong, 3 much worse. */
export type Dread = 0 | 1 | 2 | 3;

const CALM_JUMPS = 2;
/**
 * Seepage per jump: a little to every system you have been to, more to both ends of the jump.
 * Tuned on the real map so dread 2 lands around jump 15 to 20 and dread 3 around 40 to 50,
 * whether the player runs one trade loop or roams. See the pacing test.
 */
const SEEP_BASE = 0.004;
const SEEP_SPREAD = 0.008;
const SEEP_NETWORK = 0.006;
/** Destination seepage at which each kind of wrong joins the pool. */
const HAIL_AT = 0.15;
const MANIFEST_AT = 0.2;
const RETURN_AT = 0.3;
const CROWD_AT = 0.5;
const DREAD_AT = [0.2, 0.45];

/** Call after recordJump. Widens the wound a little, then decides what (if anything) comes of it. */
export function afterJump(p: Pilot, rec: JumpRecord): Wrong | null {
  // The whole network sickens a little with every jump, wherever you have been...
  for (const id of Object.keys(p.seep)) p.seep[id] = Math.min(1, p.seep[id] + SEEP_NETWORK);
  // ...and the two ends of this one most of all.
  for (const id of [rec.from, rec.to]) {
    p.seep[id] = Math.min(1, (p.seep[id] ?? 0) + SEEP_BASE + roll(p) * SEEP_SPREAD);
  }
  const luck = roll(p);
  const pick = roll(p);
  if (rec.n < p.firstWrong) return null;

  const first = p.lastWrong === 0;
  const since = rec.n - p.lastWrong;
  if (!first && since <= CALM_JUMPS) return null;
  const s = seepOf(p, rec.to);
  if (!first && luck > 0.2 + s * 0.7) return null;

  const pool: Wrong[] = ['phantom', 'twin', 'long-transit', 'dock', 'bar', 'counter'];
  if (!first && s > HAIL_AT) pool.push('hail', 'skew');
  if (!first && s > MANIFEST_AT) pool.push('manifest');
  if (!first && s > RETURN_AT) pool.push('return', 'return');
  if (!first && s > CROWD_AT) pool.push('crowd', 'crowd');
  const wrong = first ? (['twin', 'dock', 'counter'] as Wrong[])[Math.floor(pick * 3)] : pool[Math.floor(pick * pool.length)];
  p.lastWrong = rec.n;
  // These wait for the next time you dock.
  if ((wrong === 'dock' || wrong === 'bar') && !p.armed.includes(wrong)) p.armed.push(wrong);
  return wrong;
}

export function seepOf(p: Pilot, system: string): number {
  return p.seep[system] ?? 0;
}

/** The worst any system has got. Only closing copies or the campaign ending pushes it back. */
export function dread(p: Pilot): Dread {
  if (p.lastWrong === 0) return 0;
  const worst = Math.max(0, ...Object.values(p.seep));
  return worst < DREAD_AT[0] ? 1 : worst < DREAD_AT[1] ? 2 : 3;
}

function oneOf<T>(p: Pilot, lines: T[]): T {
  return lines[Math.floor(roll(p) * lines.length)];
}

function cargoText(rec: JumpRecord): string {
  const parts = Object.entries(rec.cargo).filter(([, n]) => n).map(([g, n]) => `${n} ${g}`);
  return parts.length ? `carrying ${parts.join(', ')}` : 'hold empty';
}

export function takeArmed(p: Pilot, what: Wrong): boolean {
  const i = p.armed.indexOf(what);
  if (i < 0) return false;
  p.armed.splice(i, 1);
  return true;
}

/** An earlier you, preferring one that differs from how you look today. */
export function pastSelf(p: Pilot): JumpRecord {
  const now = JSON.stringify([p.paint, p.loadout]);
  // Closed copies are gone. Unless every one is, then something else answers to their numbers.
  const open = p.jumps.filter((j) => !p.closed?.includes(j.n));
  const jumps = open.length ? open : p.jumps;
  const different = jumps.filter((j) => JSON.stringify([j.paint, j.loadout]) !== now);
  const pool = different.length ? different : jumps;
  return pool[Math.floor(roll(p) * pool.length)];
}

export function wrongClearance(p: Pilot, station: string): string {
  const lines = [
    `${station}: ${p.callsign}, we have you in bay four already. Do you need a second bay?`,
    `${station}: Cleared to dock, ${p.callsign}. Same as ten minutes ago.`,
    `${station}: ${p.callsign}, cleared. Please ask your passenger to stop transmitting.`,
  ];
  if (dread(p) >= 2) {
    lines.push(
      `${station}: ${p.callsign}, which one of you is docking? We only have the one bay assigned.`,
      `${station}: Cleared, ${p.callsign}. Your transponder is answering twice. Please hold while we work out which is you.`,
    );
  }
  if (dread(p) >= 3) {
    lines.push(`${station}: ${p.callsign}, you undocked an hour ago and you have not come back. Identify yourself.`);
  }
  return oneOf(p, lines);
}

export function wrongRumor(p: Pilot): { who: string; text: string } {
  const lines = [
    { who: 'Bartender', text: 'You left this last time. No, you were sitting right there. You said you would be back for it.' },
    { who: 'Dockhand', text: `Funny. Somebody's been calling the open channel all shift, real faint, just counting. Got as far as ${p.jumps.length}.` },
    { who: 'Old hauler', text: 'You sleep all right, after a gate? I used to. I used to think it was quick.' },
  ];
  if (dread(p) >= 2 && p.jumps.length) {
    lines.push(
      { who: 'Bartender', text: `There was a pilot in here asking for you. Same jacket. Same face. Said to tell you jump ${pastSelf(p).n} went fine, and not to worry.` },
      { who: 'Gate tech', text: 'We clean the inner ring every shift. Nobody asks what we clean off it.' },
    );
  }
  if (dread(p) >= 3) {
    lines.push({ who: 'Nobody', text: 'The stool beside you is warm. There is a drink in front of it, your usual, and it is half gone.' });
  }
  return oneOf(p, lines);
}

/** An old jump calling in as if it were still happening. Needs at least one jump on record. */
export function hailLine(p: Pilot): string {
  const was = pastSelf(p);
  if (dread(p) >= 3) {
    return `${was.callsign}: Jump ${was.n}. Jump ${was.n}. I can see your lights. Why did you go on without me?`;
  }
  return `${was.callsign}, calling any station. Jump ${was.n} complete, hull ${was.hull}, ${cargoText(was)}. Is anyone receiving?`;
}

/** The arrival beacon's clock check. The gap grows with the seepage, from seconds to days. */
export function skewLine(p: Pilot, system: string): string {
  const s = seepOf(p, system);
  const seconds = (0.3 + roll(p) * 0.6) * Math.pow(10, s * 8);
  const gap =
    seconds < 90 ? `${seconds.toFixed(1)} s` :
    seconds < 5400 ? `${Math.round(seconds / 60)} min` :
    seconds < 172800 ? `${Math.round(seconds / 3600)} h` :
    seconds < 3.2e7 ? `${Math.round(seconds / 86400)} days` :
    `${(seconds / 3.156e7).toFixed(1)} years`;
  return `Beacon sync: ship clock behind local time by ${gap}. Correcting.`;
}

/**
 * The hold comes out of the gate with one crate more than went in: freight an earlier jump was carrying.
 * Adds the crate if there is room. Returns the cargo scan line either way.
 */
export function strayCargo(p: Pilot): string {
  const laden = p.jumps.filter((j) => Object.values(j.cargo).some((n) => n));
  if (!laden.length) return 'Cargo scan: hold mass reads 2.1 tonnes over manifest. Nothing in there you did not load. Rescanning.';
  const was = oneOf(p, laden);
  const goods = (Object.keys(was.cargo) as GoodId[]).filter((g) => was.cargo[g]);
  const good = oneOf(p, goods);
  if (holdSize(p) - cargoUsed(p) < 1) {
    return `Cargo scan: one crate of ${good} more than the hold can carry. The seal on it is yours, jump ${was.n}.`;
  }
  p.cargo[good] = (p.cargo[good] ?? 0) + 1;
  return `Cargo scan: 1 ${good} not on manifest. Sealed by ${was.callsign}, jump ${was.n}. It is still cold from the gap.`;
}

/** How many earlier selves wait outside the gate for a `crowd` event. Grows with the jump count. */
export function crowdSize(p: Pilot): number {
  return Math.min(14, 4 + Math.floor(p.jumps.length / 12) + Math.floor(roll(p) * 3));
}

export function crowdLine(p: Pilot, n: number): string {
  return `Scanner: ${n} contacts holding still around the gate. Every transponder reads ${p.callsign}.`;
}

/** Seconds until the next echo in flight, or null if things are not that bad yet. */
export function echoGap(p: Pilot, random: () => number = Math.random): number | null {
  const d = dread(p);
  if (d < 2) return null;
  return (d === 3 ? 150 : 260) + random() * 180;
}

/**
 * Something you heard earlier, played back. Late on it is not quite what you heard: it counts a
 * jump you have not made yet, or it is about you but not addressed to you.
 */
export function echoLine(p: Pilot, heard: string, random: () => number = Math.random): string {
  if (dread(p) < 3 || random() < 0.5) return heard;
  const ahead = heard.replace(/\b(Jump|jump) (\d+)/, (_, w: string, n: string) => `${w} ${Number(n) + 1}`);
  if (ahead !== heard) return ahead;
  return heard.split(p.callsign).join(`the other ${p.callsign}`);
}

/** What a returning copy says as it comes out of the gate at you. */
export function returnLine(p: Pilot, was: JumpRecord): string {
  const lines = [
    `${was.callsign}: That is my ship.`,
    `${was.callsign}: You went on without me. Jump ${was.n}. I counted.`,
    `${was.callsign}: Give it back.`,
  ];
  if (dread(p) >= 3) lines.push(`${was.callsign}: There is no room in there. There is no room in there. There is no room in there.`);
  return oneOf(p, lines);
}

/**
 * You destroyed the copy from jump `n` in `system`. Its record is closed, the wound there narrows a
 * little, and whatever it was carrying is still sealed in the wreck: as much as fits goes in your hold.
 */
export function closeCopy(p: Pilot, n: number, system: string): { line: string; salvage: string | null } {
  const was = p.jumps.find((j) => j.n === n);
  p.closed = [...new Set([...(p.closed ?? []), n])];
  p.seep[system] = Math.max(0, seepOf(p, system) - 0.04);
  const open = p.jumps.length - p.closed.length;
  const line = dread(p) >= 3 ? `Gate log: jump ${n} closed. ${open} still open.` : `Gate log: jump ${n} closed.`;
  if (!was) return { line, salvage: null };
  const got: string[] = [];
  for (const g of Object.keys(was.cargo) as GoodId[]) {
    const take = Math.min(was.cargo[g] ?? 0, holdSize(p) - cargoUsed(p));
    if (take <= 0) continue;
    p.cargo[g] = (p.cargo[g] ?? 0) + take;
    got.push(`${take} ${g}`);
  }
  return { line, salvage: got.length ? `Salvage: ${got.join(', ')}, seals dated jump ${n}.` : null };
}

function agoText(seconds: number): string {
  const m = Math.max(1, Math.round(seconds / 60));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/**
 * The station's docking log, shown with the bar talk. From dread 2 it sometimes lists you docking
 * here at times you were somewhere else entirely, timed to your own jumps. At dread 3 the last
 * entry has not happened yet.
 */
export function dockLog(p: Pilot, random: () => number = Math.random): { who: string; text: string } | null {
  const d = dread(p);
  if (d < 2 || p.jumps.length < 3 || random() > (d === 3 ? 0.6 : 0.35)) return null;
  const now = p.playSeconds;
  const times = p.jumps
    .map((j) => now - j.at)
    .filter((ago) => ago > 120)
    .sort((a, b) => b - a);
  const picks = [...new Set(times.filter(() => random() < 0.5).slice(-4))];
  if (!picks.length) picks.push(times[times.length - 1] ?? 600);
  const bay = () => 1 + Math.floor(random() * 12);
  const lines = picks.map((ago) => `${p.callsign}, bay ${bay()}, ${agoText(ago)} ago.`);
  if (d === 3) lines.push(`${p.callsign}, bay ${bay()}, in ${2 + Math.floor(random() * 9)} min.`);
  return { who: 'Dock log', text: lines.join(' ') };
}

/**
 * The prompt you read at the gate's mouth. From dread 2 it sometimes knows something you do not.
 * Stable for a given gate until your next jump, so it does not flicker while you sit there deciding.
 */
export function gatePrompt(p: Pilot, gateId: string, destination: string): string {
  const plain = `F  Jump to ${destination}`;
  const d = dread(p);
  if (d < 2) return plain;
  const r = makeRng(hash(gateId) ^ Math.imul(p.jumps.length, 0x9e3779b1));
  if (r() > (d === 3 ? 0.5 : 0.25)) return plain;
  const open = p.jumps.length - (p.closed?.length ?? 0);
  const odd = [
    `F  Jump to ${destination}  (1 waiting)`,
    `F  Jump to ${destination}  (occupancy: ${open})`,
    `F  Jump to ${destination}  (pattern on file)`,
  ];
  if (d === 3) odd.push('F  Go back in', `F  Jump to ${destination}  (you are already there)`);
  return odd[Math.floor(r() * odd.length)];
}
