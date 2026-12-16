import { dps, hullOf, HULLS, SHIP_IDS, swapCost } from '../sim/hulls';
import { cargoUsed, GUN_DAMAGE, HOLD_SIZE, holdSize, HULL_MAX, SHIELD_MAX, type Pilot } from '../sim/pilot';
import type { Rumor } from '../sim/rumors';
import { buy, buyPrice, buyShip, GOOD_IDS, GOODS, repair, repairCost, sell, sellPrice, shipRefusal, upgrade, UPGRADES } from '../sim/trade';
import type { Loadout, StationDef, Tier } from '../sim/types';

type Child = Node | string | null | false;

/** Tiny element helper. Strings always become text nodes, never HTML. */
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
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
  ['T', 'Next target'], ['Space', 'Mouse steering on / off'], ['M', 'Mute'], ['P or Esc', 'Pause'],
];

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
      form,
    ));
  }

  pause(onResume: () => void, onTitle: () => void): void {
    this.show(h('section', { className: 'pause' },
      h('h2', {}, 'Paused'),
      h('dl', {}, ...CONTROLS.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
      h('div', { className: 'row' },
        h('button', { className: 'main', onclick: onResume }, 'Resume'),
        h('button', { onclick: onTitle }, 'Quit to title')),
      h('p', { className: 'note' }, 'The game saves when you dock and when you jump. Quitting in flight returns you to your last station.'),
    ));
  }

  private hullCard(p: Pilot, id: keyof typeof HULLS, onBuy: () => void): HTMLElement {
    const hd = HULLS[id], mine = (p.ship ?? 'wren') === id;
    const cost = swapCost(p.ship ?? 'wren', id), why = shipRefusal(p, id);
    const stat = (label: string, value: string) => h('div', {}, h('dt', {}, label), h('dd', {}, value));
    return h('div', { className: `hull${mine ? ' mine' : ''}` },
      h('div', { className: 'hull-head' },
        h('div', {}, h('strong', {}, hd.name), h('span', {}, ` ${hd.role}`)),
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

  station(st: StationDef, p: Pilot, rumors: Rumor[], hooks: { changed: () => void; launch: () => void; click: () => void }): void {
    let tab: 'bar' | 'trade' | 'ship' | 'dealer' = 'bar';
    const body = h('div', { className: 'body' });
    const status = h('p', { className: 'status' });
    const names = { bar: st.bar, trade: 'Market', ship: 'Shipyard', dealer: 'Ship dealer' };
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
        body.replaceChildren(
          h('p', { className: 'blurb' }, st.blurb),
          ...rumors.map((r) => h('blockquote', {}, h('cite', {}, r.who), h('p', {}, r.text))));
      } else if (tab === 'trade') {
        body.replaceChildren(h('table', {},
          h('thead', {}, h('tr', {}, ...['Goods', 'Buy', 'Sell', 'Aboard', ''].map((t) => h('th', {}, t)))),
          h('tbody', {}, ...GOOD_IDS.map((g) => {
            const have = p.cargo[g] ?? 0;
            const price = buyPrice(st, g, p.playSeconds);
            const canBuy = p.credits >= price && cargoUsed(p) < holdSize(p);
            return h('tr', {},
              h('td', {}, GOODS[g].name), h('td', {}, String(price)), h('td', {}, String(sellPrice(st, g, p.playSeconds))), h('td', {}, String(have)),
              h('td', { className: 'row' },
                h('button', { disabled: !canBuy, onclick: act(() => buy(p, st, g, 1)) }, 'Buy 1'),
                h('button', { disabled: !canBuy, onclick: act(() => buy(p, st, g, 999)) }, 'Fill'),
                h('button', { disabled: !have, onclick: act(() => sell(p, st, g, 999)) }, 'Sell all')));
          }))));
      } else if (tab === 'ship') {
        const cost = repairCost(p);
        body.replaceChildren(
          h('div', { className: 'item' }, h('div', {}, h('strong', {}, 'Hull'), h('span', {}, `${Math.round(p.hull)} of ${HULL_MAX}`)),
            h('button', { disabled: !cost || !p.credits, onclick: act(() => repair(p)) }, cost ? `Repair, ${cost} cr` : 'No damage')),
          ...(Object.keys(UPGRADES) as (keyof Loadout)[]).map((slot) => {
            const u = UPGRADES[slot], now = p.loadout[slot], next = (now + 1) as Tier;
            return h('div', { className: 'item' }, h('div', {}, h('strong', {}, u.name), h('span', {}, u.tiers[now])),
              now === 3 ? h('span', { className: 'note' }, 'Best available')
                : h('button', { disabled: p.credits < u.cost[next], onclick: act(() => upgrade(p, slot)) }, `${u.tiers[next]}, ${u.cost[next].toLocaleString('en')} cr`));
          }));
      } else if (tab === 'dealer') {
        body.replaceChildren(
          h('p', { className: 'blurb' }, 'Your guns, shield and hold upgrades move to the new hull. The dealer takes your old one in part exchange.'),
          ...SHIP_IDS.map((id) => this.hullCard(p, id, act(() => buyShip(p, id)))));
      }
    };
    render();
    this.show(h('section', { className: 'station' },
      h('header', {}, h('h2', {}, st.name), status),
      h('nav', {}, ...tabs), body,
      h('button', { className: 'main launch', onclick: hooks.launch }, 'Launch')));
  }
}
