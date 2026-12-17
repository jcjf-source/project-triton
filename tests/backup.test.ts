import { expect, it } from 'vitest';
import { readBackup } from '../src/sim/backup';
import { storyOf } from '../src/sim/campaign';
import { career } from '../src/sim/career';
import { accept, boardAt } from '../src/sim/missions';
import { newPilot, recordJump } from '../src/sim/pilot';
import { SYSTEMS } from '../src/sim/systems';
import { buy, notePrices } from '../src/sim/trade';

function pilot() {
  const p = newPilot('Rook', '#c25b72', 25);
  const st = SYSTEMS.halden.stations[0];
  storyOf(p);
  notePrices(p,st);
  buy(p,st,'rations',10);
  recordJump(p,'halden','verge');
  return p;
}

it('restores market, cargo, jump, campaign, ship and tracked contract data', () => {
  const p = pilot();
  const job = boardAt(p, SYSTEMS.halden.stations[0]).find(m => accept(p,m))!;
  career(p).tracked = job.id;
  const restored = readBackup(JSON.stringify(p));
  expect(restored).toEqual(p);
  expect(restored?.career?.missions).not.toBe(p.career?.missions);
});

it('accepts each kind of generated contract', () => {
  const p = pilot(), c = career(p);
  const kinds = new Set();
  for (const sys of Object.values(SYSTEMS)) {
    for (const st of sys.stations) {
      for (const job of boardAt(p,st)) {
        c.missions = [job];
        expect(readBackup(JSON.stringify(p)), job.title).toBeTruthy();
        kinds.add(job.kind);
      }
    }
  }
  expect(kinds.size).toBe(6);
});

it('refuses incompatible backups and broken nested values before importing', () => {
  const p = pilot();
  expect(readBackup('{')).toBeNull();
  for (const changes of [
    {version:2}, {lastStation:'unknown'}, {callsign: 12}, {paint:'file://'}, {cargo:{ore:-5}},
    {jumps:[null]}, {jumps:[{...p.jumps[0],from:'missing'}]}, {story:{...p.story,journal:[42]}},
    {career:{...p.career,market:{here:null}}}, {career:{...p.career,missions:[{}]}},
  ]) expect(readBackup(JSON.stringify({...p,...changes}))).toBeNull();
});
