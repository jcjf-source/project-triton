import { career } from '../sim/career';
import { surveyLog } from '../sim/exploration';
import { markedGates } from '../sim/discovery';
import type { Pilot } from '../sim/pilot';
import { SYSTEMS } from '../sim/systems';
import { h } from './elements';
import { icon } from './icons';

/** Read the same log in flight or at a cartographer. Only reveal the
 * current system and places where the pilot has recorded a signal. */
export function fieldBook(p: Pilot, here: string, heading = 'Survey log') {
  const visited = new Set([here]);
  const found = career(p).found;
  let latest: string | undefined;
  for (const id of found) {
    if (typeof id !== 'string') continue;
    const [key, site] = id.split('/');
    if (site?.startsWith('site-') && Object.hasOwn(SYSTEMS, key)) {
      latest = key;
      visited.add(key);
    }
  }
  const system = h('select', { ariaLabel: 'Survey log system' },
    ...Array.from(visited, key => h('option', { value: key }, SYSTEMS[key].name)));
  // At a new port keep the last find in reach after a jump or a data sale.
  if (latest && !surveyLog(p, here).sites.length) system.value = latest;
  const content = h('div', { className: 'reports' });
  const show = () => {
    const log = surveyLog(p, system.value);
    const art = h('div', { className: 'survey-art' });
    if (log.art !== undefined && log.art >= 10) {
      art.classList.add('uncharted');
      art.style.backgroundPosition = '0 ' + (log.art - 10) * 50 + '%';
    } else if (log.art !== undefined) {
      art.style.backgroundPosition = (log.art % 2 * 100) + '% ' + (Math.floor(log.art / 2) * 25) + '%';
    } else art.hidden = true;
    const cover = h('div', { className: 'survey-cover' }, art,
      h('div', {}, h('small', {}, SYSTEMS[system.value].name + '  /  ' + log.sites.length + ' of ' + log.count + ' signals'),
        h('strong', {}, log.title ?? 'Find the first signal')));
    const ending = log.ending
      ? h('div', { className: 'survey-ending' }, h('strong', {}, icon('check'), 'All signals recovered'), h('p', {}, log.ending))
      : h('p', { className: 'note' }, log.sites.length
        ? 'Scan every hidden signal here to reveal the ending.'
        : 'Pulse the scanner in flight. Approach a marked signal within 600 m and scan again.');
    const lead = markedGates(p, system.value).map(g => h('div', { className: 'survey-ending' }, h('strong', {}, icon('scan'), 'A lead'), h('p', {}, g.lead)));
    content.replaceChildren(cover, ...log.sites.map(site => h('article', {},
      h('strong', {}, site.name), h('p', {}, site.text))), ending, ...lead);
  };
  system.onchange = show;
  show();
  return h('div', { className: 'field-book' },
    h('div', { className: 'book-heading' }, icon('log'), h('strong', {}, heading), system),
    content);
}
