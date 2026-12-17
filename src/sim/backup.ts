import type { Mission } from './career';
import { findStation, SYSTEMS } from './systems';
import { GOOD_IDS } from './trade';
import type { Pilot } from './pilot';
import type { JumpRecord, Loadout } from './types';
import { decodePilot } from './save';

/** Files cross devices and may have been manually edited. Check the nested
 * records the game reads during flight before offering to replace a save. */
export const BACKUP_LIMIT = 8 * 1024 * 1024;

const text = (v: unknown) => typeof v === 'string';
const count = (v: number) => Number.isSafeInteger(v) && v >= 0;
const finite = (v: number) => Number.isFinite(v) && Math.abs(v) < Number.MAX_SAFE_INTEGER;
const system = (id: string) => text(id) && Object.hasOwn(SYSTEMS, id);
const strings = (v: unknown) => Array.isArray(v) && v.every(text);
const numbers = (v: object) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(finite);
const paint = (v: string) => text(v) && /^#([a-f0-9]{3}|[a-f0-9]{6})$/i.test(v);
const loadout = (v: Loadout) => [v.gun, v.hold, v.shield].every(n => [1, 2, 3].includes(n));
const cargo = (v: Pilot['cargo']) => numbers(v) && Object.entries(v).every(([id, units]) =>
  GOOD_IDS.some(g => id === g) && count(units) && units <= 1000);
const jump = (j: JumpRecord) => count(j.n) && system(j.from) && system(j.to) && finite(j.at)
  && text(j.callsign) && paint(j.paint) && loadout(j.loadout) && finite(j.hull) && cargo(j.cargo);

function mission(m: Mission) {
  if (!text(m.id) || !text(m.title) || !text(m.brief) || !system(m.system) || !findStation(m.from)
    || !count(m.reward) || !count(m.risk) || m.risk > 3 || (m.deadline !== undefined && !finite(m.deadline))) return false;
  const pos = m.pos?.length === 3 && m.pos.every(n => finite(n) && Math.abs(n) <= 1e7);
  const station = m.to && findStation(m.to);
  switch (m.kind) {
    case 'escort': return station || SYSTEMS[m.system].gates.some(g => g.id === m.to);
    case 'recover': return station && pos;
    case 'bounty': return pos && count(m.targets!) && m.targets! <= 32;
    case 'survey': return pos;
    case 'courier':
    case 'supply': return station && count(m.units!) && m.units! <= 1000 &&
      (m.kind !== 'supply' || GOOD_IDS.includes(m.good!));
    default: return false;
  }
}

export function readBackup(data: string): Pilot | null {
  if (data.length > BACKUP_LIMIT) return null;
  const p = decodePilot(data);
  if (!p) return null;
  try {
    if (!p.callsign.trim() || p.callsign.length > 16 || !paint(p.paint) || !cargo(p.cargo) || !numbers(p.seep)
      || ![p.firstWrong, p.lastWrong, p.kills].every(count) || !strings(p.armed) || !p.jumps.every(jump)
      || (p.closed !== undefined && (!Array.isArray(p.closed) || !p.closed.every(count)))
      || p.credits < 0 || !finite(p.credits) || p.hull <= 0 || p.hull > 100 || p.playSeconds < 0
      || (p.missiles !== undefined && !count(p.missiles))) return null;
    const c = p.career;
    if (c && (c.v !== 1 || ![c.done,c.failed].every(count) || ![c.taken,c.found,c.revealed].every(strings)
      || ![c.earned.trade,c.earned.missions,c.earned.exploration].every(finite)
      || c.missions.length > 4 || !c.missions.every(mission)
      || !c.data.every(item => text(item.name) && system(item.system) && count(item.value))
      || (c.rep !== undefined && !numbers(c.rep)) || (c.basis !== undefined && !numbers(c.basis))
      || !Object.values(c.market).every(row => finite(row.t) && numbers(row.p))
      || !Object.values(c.seen).every(row => finite(row.t) && numbers(row.buy) && numbers(row.sell)))) return null;
    const s = p.story;
    if (s && (![s.mission, s.step, s.stepJumps, s.kills].every(count) ||
      ![s.flags,s.journal,s.seen ?? [],s.beats ?? []].every(strings))) return null;
    return p;
  } catch {
    return null;
  }
}
