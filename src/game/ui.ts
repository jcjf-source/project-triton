import { dps, hullOf, HULLS, SHIP_IDS, swapCost } from '../sim/hulls';
import { cargoUsed, GUN_DAMAGE, HOLD_SIZE, holdSize, HULL_MAX, SHIELD_MAX, type Pilot, missilesOf } from '../sim/pilot';
import { storyPlace, type Line } from '../sim/campaign';
import type { Rumor } from '../sim/rumors';
import { buyShip, repair, repairCost, REPAINT_COST, repaint, shipRefusal, upgrade, UPGRADES, buyMissiles, MISSILE_PRICE } from '../sim/trade';
import { hangar } from './hangar';
import { cartographyTab, marketTab, missionsTab, newsItems } from './career-ui';
import type { Loadout, StationDef, Tier } from '../sim/types';

type Child = Node | string | null | false;

/** Tiny element helper. Strings always become text nodes, never HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids.filter((k): k is Node | string => !!k));
  return el;
}

const PAINTS = [
  ['Harbor orange', '#e0762f'], ['Signal yellow', '#e3bd3a'], ['Verge teal', '#2f9c95'],
  ['Company blue', '#3f6fd0'], ['Old rose', '#c25b72'], ['Bone', '#d9d4c5'],
] as const;

const CONTROLS: [string, string][] = [
  ['Mouse', 'Steer toward the cursor'], ['Left button', 'Fire at the cursor'],
  ['W / S', 'Throttle up / down'], ['A / D', 'Strafe'], ['Q / E', 'Roll'],
  ['Shift', 'Afterburner'], ['C', 'Cruise engines'], ['Z', 'Drift: turn without changing course'],
  ['F', 'Dock, enter a lane, or use a gate'], ['N', 'Next destination'], ['G', 'Autopilot to destination'],
  ['T', 'Next target'], ['Right button or R', 'Missile: hold a target near the nose to lock first'], ['X', 'Flares: decoy missiles chasing you'], ['J', 'Star chart and route plotting'], ['V', 'Scanner: pulse for signals, or scan what is close'], ['B', 'Cockpit or chase view'], ['Space', 'Mouse steering on / off'], ['M', 'Mute'], ['P or Esc', 'Pause'],
];

/** What the story wants to show while docked. */
export interface StationStory {
  /** Conversations that just happened here, newest last. */
  scenes: { title: string; lines: Line[] }[];
  choices: { id: string; label: string }[];
  choose: (id: string) => void;
  mission: string;
  objective: string;
  journal: string[];
  /** Every conversation so far, oldest first. */
  history: { title: string; lines: Line[] }[];
  /** Kinds of gate anomaly you've seen, described. */
  shown: string[];
  /** Offered once the story is over: start it again, remembering. */
  again?: () => void;
}

export class Ui {
  private root: HTMLElement;
  private panel: HTMLElement | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  get open(): boolean {
    return !!this.panel;
  }

  close(): void {
    this.panel?.remove();
    this.panel = null;
  }

  private show(el: HTMLElement): void {
    this.close();
    this.panel = el;
    this.root.append(el);
  }

  title(saved: Pilot | null, onContinue: () => void, onNew: (callsign: string, paint: string) => void): void {
    let paint: string = PAINTS[0][1];
    const name = h('input', { value: '', placeholder: 'Wayward', maxLength: 16, id: 'callsign', autocomplete: 'off', spellcheck: false });
    const swatches = h('div', { className: 'swatches' }, ...PAINTS.map(([label, color], i) => {
      const b = h('button', { type: 'button', title: label, ariaLabel: label, className: i === 0 ? 'on' : '' });
      b.style.background = color;
      b.onclick = () => {
        paint = color;
        swatches.querySelectorAll('button').forEach((o) => o.classList.toggle('on', o === b));
      };
      return b;
    }));
    const form = h('form', {},
      h('label', { htmlFor: 'callsign' }, 'Callsign'), name,
      h('span', { className: 'label' }, 'Paint'), swatches,
      h('button', { className: saved ? '' : 'main' }, 'New pilot'),
      saved ? h('p', { className: 'note' }, `This replaces ${saved.callsign}.`) : null,
    );
    form.onsubmit = (e) => {
      e.preventDefault();
      onNew(name.value, paint);
    };
    this.show(h('section', { className: 'title' },
      h('h1', {}, 'Project Triton'),
      h('p', { className: 'lede' }, 'Haul freight. Dodge pirates. Take the gates.'),
      saved ? h('button', { className: 'main', onclick: onContinue }, `Continue as ${saved.callsign}`) : null,
      saved ? h('p', { className: 'note story-place' }, storyPlace(saved)) : null,
      form,
    ));
  }

  starchart(chart: HTMLElement, onClose: () => void): void {
    this.show(h('section', { className: 'starchart' },
      h('h2', {}, 'Star chart'),
      chart,
      h('div', { className: 'row' }, h('button', { className: 'main', onclick: onClose }, 'Back to flight')),
      h('p', { className: 'note' }, 'Plot a route and the gate to take is marked on your nav list. J or Esc closes the chart.')));
  }

  pause(onResume: () => void, onTitle: () => void, story?: { objective: string; heard: Line[] }): void {
    this.show(h('section', { className: 'pause' },
      h('h2', {}, 'Paused'),
      // The story's current objective and the last things said on the radio, for anyone who missed them.
      story?.objective ? h('p', { className: 'pause-objective' }, story.objective) : null,
      story?.heard.length ? h('details', { className: 'pause-heard' }, h('summary', {}, 'Recent transmissions'),
        ...story.heard.map((l) => h('blockquote', {}, h('cite', {}, l.who), h('p', {}, l.text)))) : null,
      h('dl', {}, ...CONTROLS.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
      h('div', { className: 'row' },
        h('button', { className: 'main', onclick: onResume }, 'Resume'),
        h('button', { onclick: onTitle }, 'Quit to title')),
      h('p', { className: 'note' }, 'The game saves when you dock and when you jump. Quitting in flight returns you to your last station.'),
    ));
  }

  private hullCard(p: Pilot, id: keyof typeof HULLS, onBuy: () => void, onInspect: () => void, inspecting: boolean): HTMLElement {
    const hd = HULLS[id], mine = (p.ship ?? 'wren') === id;
    const cost = swapCost(p.ship ?? 'wren', id), why = shipRefusal(p, id);
    const stat = (label: string, value: string) => h('div', {}, h('dt', {}, label), h('dd', {}, value));
    return h('div', { className: `hull${mine ? ' mine' : ''}${inspecting ? ' inspecting' : ''}` },
      h('div', { className: 'hull-head' },
        h('button', { className: 'hull-name', title: 'Show in the hangar', onclick: onInspect }, h('strong', {}, hd.name), h('span', {}, ` ${hd.role}`)),
        mine ? h('span', { className: 'note' }, 'Your ship')
          : h('button', { disabled: !!why, title: why === 'cargo' ? 'Sell cargo first: it will not fit' : '', onclick: onBuy },
            why === 'cargo' ? 'Hold too small for your cargo' : cost >= 0 ? `Buy, ${cost.toLocaleString('en')} cr` : `Swap, get ${(-cost).toLocaleString('en')} cr`)),
      h('p', { className: 'note' }, hd.blurb),
      h('dl', { className: 'stats' },
        stat('Speed', String(hd.flight.speed)),
        stat('Burner', String(hd.flight.boost)),
        stat('Cruise', String(hd.flight.cruise)),
        stat('Turn', hd.flight.turn.toFixed(1)),
        stat('Armor', `${Math.round(hd.armor * 100)}%`),
        stat('Shield', String(Math.round(SHIELD_MAX[p.loadout.shield] * hd.shield))),
        stat('Hold', String(Math.round(HOLD_SIZE[p.loadout.hold] * hd.hold))),
        stat('Guns', `${hd.guns.length}, ${Math.round(dps(hd, GUN_DAMAGE[p.loadout.gun]))} dps`)));
  }

  station(st: StationDef, p: Pilot, rumors: Rumor[], hooks: { changed: () => void; launch: () => void; click: () => void; chart?: () => HTMLElement }, story?: StationStory): void {
    let tab: 'bar' | 'trade' | 'jobs' | 'carto' | 'ship' | 'dealer' | 'journal' | 'map' = 'bar';
    let inspect: keyof typeof HULLS = p.ship ?? 'wren';
    const body = h('div', { className: 'body' });
    const status = h('p', { className: 'status' });
    const names = { bar: st.bar, trade: 'Market', jobs: 'Jobs', carto: 'Cartographer', ship: 'Shipyard', dealer: 'Ship dealer', journal: 'Journal', map: 'Star chart' };
    const tabs = (Object.keys(names) as (keyof typeof names)[]).map((id) => {
      const b = h('button', { onclick: () => { tab = id; hooks.click(); render(); } }, names[id]);
      b.dataset.tab = id;
      return b;
    });
    const act = (fn: () => unknown) => () => {
      fn();
      hooks.click();
      hooks.changed();
      render();
    };

    const render = () => {
      tabs.forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
      status.textContent = `${p.credits.toLocaleString('en')} cr, ${hullOf(p.ship).name}, hold ${cargoUsed(p)}/${holdSize(p)}, hull ${Math.round(p.hull)}%`;
      if (tab === 'bar') {
        const quote = (r: Rumor) => h('blockquote', {}, h('cite', {}, r.who), h('p', {}, r.text));
        body.replaceChildren(
          h('p', { className: 'blurb' }, st.blurb),
          ...(story?.scenes ?? []).map((sc) => h('div', { className: 'story' }, h('h3', {}, sc.title),
            ...sc.lines.map((l) => {
              const q = quote(l);
              if (l.fx) q.classList.add('eerie');
              return q;
            }))),
          ...rumors.map(quote),
          ...newsItems(p, st));
      } else if (tab === 'journal') {
        body.replaceChildren(h('div', { className: 'journal' },
          h('h3', {}, story?.mission || 'Story complete'),
          ...(story?.again ? [h('button', { className: 'main again', onclick: story.again }, 'Go through again')] : []),
          h('p', {}, story?.objective || 'There is nothing left to learn. Keep flying, if you can stand to.'),
          h('h3', {}, 'What you know'),
          story?.journal.length ? h('ol', {}, ...story.journal.map((j) => h('li', {}, j))) : h('p', { className: 'note' }, 'Nothing yet. The gates are just gates.'),
          ...(story?.shown.length ? [h('h3', {}, 'What the gates have shown you'), h('ul', {}, ...story.shown.map((x) => h('li', {}, x)))] : []),
          ...(story?.history.length ? [h('h3', {}, 'The story so far'), ...story.history.map((sc) => h('details', {},
            h('summary', {}, sc.title),
            ...sc.lines.map((l) => h('blockquote', {}, h('cite', {}, l.who), h('p', {}, l.text)))))] : [])));
      } else if (tab === 'map') {
        body.replaceChildren(hooks.chart?.() ?? h('p', { className: 'note' }, 'No chart available.'));
      } else if (tab === 'trade') {
        body.replaceChildren(...marketTab(st, p, act));
      } else if (tab === 'jobs') {
        body.replaceChildren(...missionsTab(st, p, act));
      } else if (tab === 'carto') {
        body.replaceChildren(...cartographyTab(st, p, act));
      } else if (tab === 'ship') {
        const cost = repairCost(p);
        body.replaceChildren(
          h('div', { className: 'item' }, h('div', {}, h('strong', {}, 'Hull'), h('span', {}, `${Math.round(p.hull)} of ${HULL_MAX}`)),
            h('button', { disabled: !cost || !p.credits, onclick: act(() => repair(p)) }, cost ? `Repair, ${cost} cr` : 'No damage')),
          (() => {
            const cap = hullOf(p.ship).missiles, have = missilesOf(p), need = cap - have;
            return h('div', { className: 'item' }, h('div', {}, h('strong', {}, 'Missiles'), h('span', {}, `${have} of ${cap} in the rack, ${MISSILE_PRICE} cr each`)),
              h('button', { disabled: !need || p.credits < MISSILE_PRICE, onclick: act(() => buyMissiles(p)) }, need ? `Restock, ${(need * MISSILE_PRICE).toLocaleString('en')} cr` : 'Rack full'));
          })(),
          ...(Object.keys(UPGRADES) as (keyof Loadout)[]).map((slot) => {
            const u = UPGRADES[slot], now = p.loadout[slot], next = (now + 1) as Tier;
            return h('div', { className: 'item' }, h('div', {}, h('strong', {}, u.name), h('span', {}, u.tiers[now])),
              now === 3 ? h('span', { className: 'note' }, 'Best available')
                : h('button', { disabled: p.credits < u.cost[next], onclick: act(() => upgrade(p, slot)) }, `${u.tiers[next]}, ${u.cost[next].toLocaleString('en')} cr`));
          }));
      } else if (tab === 'dealer') {
        const view = h('div', { className: 'hangar' });
        const shown = HULLS[inspect];
        const swatches = h('div', { className: 'swatches' }, ...PAINTS.map(([label, color]) => {
          const b = h('button', {
            type: 'button', title: `${label}, ${REPAINT_COST} cr`, ariaLabel: `Repaint ${label}`, className: p.paint === color ? 'on' : '',
            disabled: p.paint !== color && p.credits < REPAINT_COST,
            onclick: act(() => { repaint(p, color); inspect = p.ship ?? 'wren'; }),
          });
          b.style.background = color;
          return b;
        }));
        body.replaceChildren(
          view,
          h('p', { className: 'hangar-caption' }, h('strong', {}, shown.name), ` ${shown.role}`),
          h('div', { className: 'repaint' }, h('span', { className: 'note' }, `Repaint your ${hullOf(p.ship).name}, ${REPAINT_COST} cr`), swatches),
          h('p', { className: 'blurb' }, 'Your guns, shield and hold upgrades move to the new hull. The dealer takes your old one in part exchange. Click a name to see it in the hangar.'),
          ...SHIP_IDS.map((id) => this.hullCard(p, id, act(() => { if (buyShip(p, id)) inspect = id; }), () => { inspect = id; hooks.click(); render(); }, id === inspect)));
        hangar.mount(view, shown.model, p.paint);
      }
    };
    render();
    this.show(h('section', { className: 'station' },
      h('header', {}, h('h2', {}, st.name), status),
      h('nav', {}, ...tabs), body,
      // A pending story choice sits above Launch on every tab, so it can't scroll out of sight.
      story?.choices.length ? h('div', { className: 'choicebar' }, h('span', {}, 'Your choice'),
        ...story.choices.map((c) => h('button', { className: 'main', onclick: () => story.choose(c.id) }, c.label))) : null,
      h('button', { className: 'main launch', onclick: hooks.launch }, 'Launch')));
  }
}
