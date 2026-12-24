import { FACTIONS } from '../sim/factions';
import { gatesFrom } from '../sim/hidden';
import { danger } from '../sim/regions';
import { makeRng } from '../sim/rng';
import { jumpRoute } from '../sim/route';
import { SYSTEMS } from '../sim/systems';
import type { SystemDef } from '../sim/types';
import { ECONOMIES, economyOf } from '../sim/trade';
import { h } from './elements';
import { insignia } from './icons';

const SVG = 'http://www.w3.org/2000/svg';
const W = 82, H = 56;

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, ...kids: (SVGElement | string)[]): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  el.append(...kids);
  return el;
}

const dangerLabel = (d: number) => (d === 0 ? 'Patrolled' : d < 0.35 ? 'Mostly safe' : d < 0.7 ? 'Rough' : 'Lawless');
const trafficLabel = (t: number) => (t === 0 ? 'no traffic' : t < 0.45 ? 'quiet' : t < 0.8 ? 'busy' : 'crowded');

export interface ChartOptions {
  /** Every system on this pilot's chart. */
  systems: SystemDef[];
  /** Leads to follow up, by the system they point into. */
  leads?: Record<string, string>;
  /** The system the pilot is in. */
  here: string;
  /** Systems the pilot has been to. The rest are drawn hollow. */
  visited: Set<string>;
  /** Where a plotted route ends, if one is plotted. */
  plotted: string | null;
  /** A system to flag with the story marker. */
  marked?: string | null;
  /** Plot a route to a system, or clear it with null. */
  onPlot: (to: string | null) => void;
  /** Titles of your active jobs, by the system where each one needs you next. */
  jobs?: Record<string, string[]>;
  /** Share of each system you have charted, 0 to 1. */
  charted?: Record<string, number>;
  /** Your reputation label with each system's faction, by system id. */
  standing?: Record<string, string>;
  /** A note on customs, by system id. */
  customs?: Record<string, string>;
  click?: () => void;
}

/** The star chart: every system, every gate link, and the route you have plotted. */
export function starChart(o: ChartOptions): HTMLElement {
  let selected = o.plotted ?? o.here;
  let plotted = o.plotted;
  const map = svg('svg', { viewBox: `4 0 ${W} ${H}`, class: 'chart-map', role: 'group', 'aria-label': 'Star chart' });
  const side = h('div', { className: 'chart-side' });
  const rng = makeRng(89);
  const stars = svg('g', { 'aria-hidden': 'true' }, ...Array.from({length: 260}, () =>
    svg('circle', { cx: rng() * W + 4, cy: rng() * H, r: .035 + rng() * .11, fill: '#bedcff', opacity: .18 + rng() * .52 })));
  const picker = h('select', { ariaLabel: 'Select system', onchange: () => {
    selected = picker.value;
    o.click?.();
    render();
  } }, ...o.systems.map(sys => h('option', { value: sys.id },
    (sys.id === o.marked ? '◆ ' : '') + sys.name + (sys.id === o.here ? ' · Here' : ''))));

  const render = () => {
    const route = plotted ? jumpRoute(o.here, plotted) ?? [] : [];
    const onRoute = (a: string, b: string) => route.some((id, i) => i > 0 && ((route[i - 1] === a && id === b) || (route[i - 1] === b && id === a)));
    const links: SVGElement[] = [];
    const seen = new Set<string>();
    for (const sys of o.systems) {
      for (const g of gatesFrom(sys.id)) {
        if (!o.systems.includes(SYSTEMS[g.to])) continue;
        const key = [sys.id, g.to].sort().join();
        if (seen.has(key)) continue;
        seen.add(key);
        const [x1, y1] = sys.chart, [x2, y2] = SYSTEMS[g.to].chart;
        links.push(svg('line', { x1, y1, x2, y2, class: `link${onRoute(sys.id, g.to) ? ' route' : ''}${sys.hidden || SYSTEMS[g.to].hidden ? ' unlisted' : ''}` }));
      }
    }
    const nodes = o.systems.map((sys) => {
      const [x, y] = sys.chart;
      const color = FACTIONS[sys.faction]?.color ?? '#8fa8b6';
      const known = o.visited.has(sys.id);
      const g = svg('g', { 'data-system': sys.id, 'aria-pressed': String(sys.id === selected), class: `node${sys.id === selected ? ' on' : ''}`, tabindex: 0, role: 'button', 'aria-label': sys.name },
        svg('circle', { cx: x, cy: y, r: 5.6, class: 'hit' }),
        svg('circle', { cx: x, cy: y, r: 3.1, fill: color, opacity: sys.id === selected ? .36 : .1 }),
        svg('circle', { cx: x, cy: y, r: 2.1, fill: color, opacity: .18 }),
        svg('circle', { cx: x, cy: y, r: 1.42, fill: known ? color : '#04101c', stroke: color, 'stroke-width': 0.46 }),
        ...(sys.id === selected ? [svg('circle', { cx: x, cy: y, r: 3.4, class: 'active-node' })] : []),
        ...(sys.id === o.here ? [svg('circle', { cx: x, cy: y, r: 2.7, class: 'here' })] : []),
        ...(sys.id === o.marked ? [svg('text', { x: x + 2.6, y: y - 1.9, class: 'mark' }, '\u25C6')] : []),
        ...(o.leads?.[sys.id] ? [svg('text', { x: x + 2.6, y: y + 3, class: 'lead' }, '?')] : []),
        ...(o.jobs?.[sys.id]?.length ? [svg('circle', { cx: x - 2.3, cy: y - 2.1, r: 0.75, class: 'job-dot' })] : []),
        svg('text', { x, y: y + 6.2, class: 'name' }, sys.name));
      const pick = () => { selected = sys.id; o.click?.(); render(); };
      g.addEventListener('click', pick);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        pick();
        map.querySelector<SVGGElement>('.on')?.focus();
      } });
      return g;
    });
    map.replaceChildren(stars, ...links, ...nodes);
    picker.value = selected;

    const sys = SYSTEMS[selected];
    const faction = FACTIONS[sys.faction];
    const jumps = (jumpRoute(o.here, sys.id)?.length ?? 1) - 1;
    const plot = (to: string | null) => () => { plotted = to; o.onPlot(to); o.click?.(); render(); };
    const parts: (Node | null)[] = [
      h('div', { className: 'destination-picker' }, picker,
        sys.id === o.here ? null : plotted === sys.id ? h('button', { onclick: plot(null) }, 'Clear route')
          : h('button', { className: 'main', onclick: plot(sys.id) }, 'Plot route')),
      h('p', { className: 'faction' }, insignia(faction), faction?.name ?? 'Unclaimed'),
      h('p', { className: 'note' }, `${dangerLabel(danger(sys))} \u00B7 ${trafficLabel(sys.traffic ?? 0.5)}`),
      h('p', { className: 'note' }, sys.id === o.here ? 'You are here.' : `${jumps} jump${jumps === 1 ? '' : 's'} away${o.visited.has(sys.id) ? '' : ', never visited'}.`),
      route.length > 1 && plotted === sys.id ? h('p', { className: 'note' }, `Route: ${route.map((id) => SYSTEMS[id].name).join(' \u203A ')}`) : null,
      plotted && plotted !== sys.id ? h('button', { className: 'route-link', onclick: () => { selected = plotted!; render(); } }, 'Route to ' + SYSTEMS[plotted].name) : null,
      h('p', {}, sys.blurb),
      o.leads?.[sys.id] ? h('p', { className: 'note lead' }, 'Lead: ' + o.leads[sys.id]) : null,
      ...(sys.hazards ?? []).map((hz) => h('p', { className: 'note hazard' }, `Hazard: ${hz.name} (${hz.kind})`)),
      h('ul', {}, ...sys.stations.map((st) => h('li', {}, h('strong', {}, st.name), ` ${ECONOMIES[economyOf(st)].name}`))),
      o.standing?.[sys.id] || o.customs?.[sys.id] ? h('p', { className: 'note' }, [o.standing?.[sys.id] && `Standing: ${o.standing[sys.id]}.`, o.customs?.[sys.id]].filter(Boolean).join(' ')) : null,
      o.charted ? h('p', { className: 'note' }, `Charted ${Math.round((o.charted[sys.id] ?? 0) * 100)}%.`) : null,
      o.jobs?.[sys.id]?.length ? h('div', { className: 'chart-jobs' }, h('strong', {}, 'Your jobs here'), h('ul', {}, ...o.jobs[sys.id].map((t) => h('li', {}, t)))) : null,
    ];
    side.replaceChildren(...parts.filter((n): n is Node => !!n));
  };
  render();
  return h('div', { className: 'chart' },
    h('div', { className: 'atlas' }, map,
      h('p', { className: 'chart-key' }, h('span', {}, '◌ Here'), h('span', {}, '● Visited'), h('span', {}, '◆ Story'), h('span', {}, '• Job'))), side);
}
