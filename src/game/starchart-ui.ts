import { FACTIONS } from '../sim/factions';
import { jumpRoute } from '../sim/route';
import { SYSTEMS } from '../sim/systems';
import { ECONOMIES, economyOf } from '../sim/trade';
import { h } from './ui';

const SVG = 'http://www.w3.org/2000/svg';
const W = 90, H = 56;

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, ...kids: (SVGElement | string)[]): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  el.append(...kids);
  return el;
}

export interface ChartOptions {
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
  click?: () => void;
}

/** The star chart: every system, every gate link, and the route you have plotted. */
export function starChart(o: ChartOptions): HTMLElement {
  let selected = o.plotted ?? o.here;
  let plotted = o.plotted;
  const map = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart-map', role: 'img', 'aria-label': 'Star chart' });
  const side = h('div', { className: 'chart-side' });

  const render = () => {
    const route = plotted ? jumpRoute(o.here, plotted) ?? [] : [];
    const onRoute = (a: string, b: string) => route.some((id, i) => i > 0 && ((route[i - 1] === a && id === b) || (route[i - 1] === b && id === a)));
    const links: SVGElement[] = [];
    const seen = new Set<string>();
    for (const sys of Object.values(SYSTEMS)) {
      for (const g of sys.gates) {
        const key = [sys.id, g.to].sort().join();
        if (seen.has(key)) continue;
        seen.add(key);
        const [x1, y1] = sys.chart, [x2, y2] = SYSTEMS[g.to].chart;
        links.push(svg('line', { x1, y1, x2, y2, class: onRoute(sys.id, g.to) ? 'link route' : 'link' }));
      }
    }
    const nodes = Object.values(SYSTEMS).map((sys) => {
      const [x, y] = sys.chart;
      const color = FACTIONS[sys.faction]?.color ?? '#8fa8b6';
      const known = o.visited.has(sys.id);
      const g = svg('g', { class: `node${sys.id === selected ? ' on' : ''}`, tabindex: 0, role: 'button', 'aria-label': sys.name },
        svg('circle', { cx: x, cy: y, r: 4, class: 'hit' }),
        svg('circle', { cx: x, cy: y, r: 1.5, fill: known ? color : 'none', stroke: color, 'stroke-width': 0.45 }),
        ...(sys.id === o.here ? [svg('circle', { cx: x, cy: y, r: 2.7, class: 'here' })] : []),
        ...(sys.id === o.marked ? [svg('text', { x: x + 2.2, y: y - 1.6, class: 'mark' }, '\u25C6')] : []),
        svg('text', { x, y: y + 4.2, class: 'name' }, sys.name));
      const pick = () => { selected = sys.id; o.click?.(); render(); };
      g.addEventListener('click', pick);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') pick(); });
      return g;
    });
    map.replaceChildren(...links, ...nodes);

    const sys = SYSTEMS[selected];
    const faction = FACTIONS[sys.faction];
    const jumps = (jumpRoute(o.here, sys.id)?.length ?? 1) - 1;
    const plot = (to: string | null) => () => { plotted = to; o.onPlot(to); o.click?.(); render(); };
    const parts: (Node | null)[] = [
      h('h3', {}, sys.name),
      h('p', { className: 'faction' }, faction?.name ?? 'Unclaimed'),
      h('p', {}, sys.blurb),
      h('p', { className: 'note' }, sys.id === o.here ? 'You are here.' : `${jumps} jump${jumps === 1 ? '' : 's'} away${o.visited.has(sys.id) ? '' : ', never visited'}.`),
      route.length > 1 && plotted === sys.id ? h('p', { className: 'note' }, `Route: ${route.map((id) => SYSTEMS[id].name).join(' \u203A ')}`) : null,
      h('ul', {}, ...sys.stations.map((st) => h('li', {}, h('strong', {}, st.name), ` ${ECONOMIES[economyOf(st)].name}`))),
      sys.id === o.here ? null
        : plotted === sys.id ? h('button', { onclick: plot(null) }, 'Clear route')
        : h('button', { className: 'main', onclick: plot(sys.id) }, 'Plot route'),
    ];
    side.replaceChildren(...parts.filter((n): n is Node => !!n));
  };
  render();
  return h('div', { className: 'chart' }, map as unknown as HTMLElement, side);
}
