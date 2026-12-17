import { HULLS } from '../sim/hulls';
import { SYSTEMS } from '../sim/systems';
import { h } from './elements';
import { icon } from './icons';
import { MEDALS, TRIALS, trialTime, type TrialCourse, type TrialRun, type TrialRecords } from './trials';

function delta(seconds: number) {
  return (seconds < 0 ? '−' : '+') + Math.abs(seconds).toFixed(2) + ' s';
}

function award(course: TrialCourse, time: number) {
  return MEDALS[course.medals.findIndex(t => time <= t)];
}

function controls(touch: boolean) {
  return touch ? 'Steer with the stick. Hold Boost on the straights.' : 'Steer with the mouse or arrows. Hold Shift to boost. R restarts.';
}

/** A side or overhead profile, whichever better shows the turns. */
function diagram(course: TrialCourse) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 120 56');
  svg.setAttribute('aria-hidden', 'true');
  const profile = (axis: 0 | 1) => {
    let x = 0, y = 0;
    const points = course.legs.map(leg => {
      x += leg[2];
      y -= leg[2] * Math.sin(leg[axis] * Math.PI / 180);
      return { x, y };
    });
    const lo = Math.min(...points.map(p => p.y));
    const span = Math.max(...points.map(p => p.y)) - lo;
    return { points, lo, span };
  };
  const top = profile(0), side = profile(1);
  const { points, lo, span } = side.span > top.span ? side : top;
  const path = document.createElementNS(ns, 'path');
  const start = points[0].x, length = points.at(-1)!.x - start;
  svg.append(path);
  path.setAttribute('d', points.map((p, i) => {
    const x = 7 + (p.x - start) / length * 106, y = 10 + (p.y - lo) / span * 36;
    const gate = document.createElementNS(ns, 'circle');
    gate.setAttribute('cx', String(x));
    gate.setAttribute('cy', String(y));
    gate.setAttribute('r', i === 0 || i === points.length - 1 ? '4' : '2.5');
    svg.append(gate);
    return (i === 0 ? 'M' : 'L') + x + ' ' + y;
  }).join(' '));
  return svg;
}

export function trialPicker(records: TrialRecords, touch: boolean, start: (c: TrialCourse) => void) {
  return [
    h('p', {}, 'Fly through the amber rings in order. Time starts at the first ring. ' + controls(touch)),
    h('div', { className: 'trial-list' }, ...TRIALS.map((c, i) => {
      const best = records.best(c)?.at(-1);
      const name = HULLS[c.ship].name;
      const card = h('button', { onclick: () => start(c) },
        h('span', { className: 'trial-map' }, diagram(c)),
        h('span', { className: 'trial-name' },
          h('small', {}, '0' + (i + 1) + '   /   ' + name + ' · ' + c.legs.length + ' rings'),
          h('strong', {}, c.name), h('span', {}, c.description)),
        best ? h('span', { className: 'trial-best' }, h('small', {}, award(c, best) ?? 'Best'), trialTime(best))
          : h('span', { className: 'trial-go' }, 'Fly', icon('arrow')));
      card.style.setProperty('--accent', ['#86ddff', '#7df7d3', '#ff9869', '#c2cbff', '#f5a7ff'][i]);
      return card;
    })),
    h('p', { className: 'note' }, 'Practice in any ship. Your best times stay on this device, separate from your pilot.'),
  ];
}

export function trialPanel(run: TrialRun, previous: number[] | undefined, tools: HTMLElement, touch: boolean,
  resume: () => void, retry: () => void, select: () => void, exit: () => void) {
  const { course, splits, finished } = run;
  const time = finished ? splits.at(-1)! : run.elapsed;
  const best = previous?.at(-1);
  const medal = finished && award(course, time);
  const record = finished && (!best || time < best);
  const status = finished ? (record ? 'New personal best' : 'Course complete') : 'Paused';
  return h('section', { className: 'pause trial-panel' },
    h('header', {}, h('h2', {}, status), tools),
    h('div', { className: 'trial-result' },
      h('div', {}, h('small', {}, SYSTEMS[course.system].name + '  /  ' + HULLS[course.ship].name),
        h('strong', {}, course.name)),
      h('div', {}, h('small', {}, medal ? medal + ' medal' : splits.length + ' / ' + course.legs.length + ' rings'),
        h('strong', {}, trialTime(time)))),
    h('div', { className: 'trial-medals' }, ...course.medals.map((target, i) =>
      h('div', { className: MEDALS[i] === medal ? 'won' : '' }, icon('medal'), MEDALS[i], h('b', {}, trialTime(target))))),
    best ? h('p', { className: 'note' },
      (record ? 'Previous best ' : 'Personal best ') + trialTime(best) + (finished ? '   ·   ' + delta(time - best) : '')) : null,
    h('div', { className: 'trial-actions' },
      !finished && h('button', { className: 'main', onclick: resume }, icon('arrow'), 'Resume'),
      h('button', { className: finished ? 'main' : '', onclick: retry }, icon('reset'), 'Retry'),
      h('button', { onclick: select }, icon('timer'), 'Courses'),
      h('button', { onclick: exit }, 'Title')),
    !finished && h('p', { className: 'note' }, controls(touch)));
}

export class TrialReadout {
  private clock = h('strong');
  private status = h('small');
  private split = h('span', { className: 'trial-split' });
  private progress = h('div', { className: 'trial-progress' });
  private speed = h('strong');
  private mode = h('small');
  private power = h('i');
  readonly el = h('div', { className: 'trial-hud' },
    h('div', { className: 'trial-clock' }, icon('timer'), h('div', {}, this.status, this.clock), this.split, this.progress),
    h('div', { className: 'trial-engine' }, h('div', {}, this.speed, ' m/s'), this.mode, h('div', {}, this.power)),
    h('div', { className: 'trial-keys' }, 'Shift  Boost     R  Retry     Esc  Pause'));
  private last = -1;

  update(run: TrialRun, best: number[] | undefined, speed: number, power: number, boost: boolean, charging: boolean) {
    const n = run.splits.length, total = run.route.rings.length;
    if (this.last !== n) {
      this.last = n;
      this.status.textContent = n ? 'Ring ' + n + ' / ' + total : 'Start at ring 1';
      this.progress.replaceChildren(...run.route.rings.map((_, i) => h('i', { className: i < n ? 'lit' : '' })));
      const diff = best && n > 1 ? run.splits[n - 1] - best[n - 1] : null;
      this.split.textContent = diff !== null ? delta(diff) : best ? 'Best ' + trialTime(best.at(-1)!) : run.course.name;
      this.split.classList.toggle('faster', diff !== null && diff < 0);
    }
    this.clock.textContent = trialTime(run.elapsed);
    const velocity = String(Math.round(speed));
    if (this.speed.textContent !== velocity) this.speed.textContent = velocity;
    const state = charging ? 'Recharge' : boost ? 'Boost' : 'Power';
    if (this.mode.textContent !== state) this.mode.textContent = state;
    this.power.style.transform = 'scaleX(' + power.toFixed(2) + ')';
  }
}
