import { currentObjective, objectiveText, type Line } from '../sim/campaign';
import { dps, hullOf, HULLS, SHIP_IDS, swapCost } from '../sim/hulls';
import { cargoUsed, GUN_DAMAGE, HOLD_SIZE, holdSize, HULL_MAX, SHIELD_MAX, type Pilot, missilesOf } from '../sim/pilot';
import type { Rumor } from '../sim/rumors';
import { buy, buyShip, GOODS, quoteTrade, repair, repairCost, REPAINT_COST, repaint, shipRefusal, upgrade, UPGRADES, buyMissiles, MISSILE_PRICE } from '../sim/trade';
import { findStation } from '../sim/systems';
import { icon, insignia, type Icon } from './icons';
import { FACTIONS } from '../sim/factions';
import { barView, dialogue } from './contacts';
import { inventory } from './inventory';
import type { PanelCue } from './panel-sound';
import { hangar } from './hangar';
import { cartographyTab, marketTab, missionsTab, newsItems, type Confirm } from './career-ui';
import { h, tool, PAINTS } from './elements';
import type { GoodId, Loadout, StationDef, Tier } from '../sim/types';

interface StationHooks {
  changed: () => void;
  launch: () => void;
  click: (cue?: PanelCue) => void;
  menu: () => void;
  chart: () => HTMLElement;
  confirm: Confirm;
  touch: () => boolean;
  calm: () => boolean;
  saved: () => boolean;
}

/** What the story wants to show while docked. */
export interface StationStory {
  /** Conversations that just happened here, newest last. */
  scenes: { title: string; lines: Line[] }[];
  choices: { id: string; label: string }[];
  choose: (id: string) => void;
  mission: string;
  notices: string[];
  deliver: () => void;
  journal: string[];
  /** Every conversation so far, oldest first. */
  history: { title: string; lines: Line[] }[];
  /** Kinds of gate anomaly you've seen, described. */
  shown: string[];
  /** Offered once the story is over: start it again, remembering. */
  again?: () => void;
}

function hullCard(p: Pilot, id: keyof typeof HULLS, onBuy: () => void, onInspect: () => void, inspecting: boolean): HTMLElement {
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

const services = {
  bar: ['Bar', 'bar'], trade: ['Market', 'trade'], jobs: ['Jobs', 'jobs'], carto: ['Survey', 'scan'],
  ship: ['Yard', 'shipyard'], dealer: ['Ships', 'ship'], journal: ['Journal', 'log'], map: ['Chart', 'map'],
} satisfies Record<string, [string, Icon]>;
type Service = keyof typeof services;

/** The station keeps its shell mounted while prices, conversations and work change. */
export function stationPanel(st: StationDef, p: Pilot, rumors: Rumor[], hooks: StationHooks, story: StationStory): HTMLElement {
  let tab: Service = 'bar';
  let inspect: keyof typeof HULLS = p.ship ?? 'wren';
  const here = findStation(st.id)!.system;
  const current = currentObjective(p);
  const order = { good: (current?.kind === 'deliver' ? current.good : 'rations') as GoodId, qty: 1 };
  const board = { order: 'posted', local: false };
  const body = h('div', { className: 'body', tabIndex: 0 });
  const status = h('div', { className: 'status' });
  const receipt = h('small', { className: 'receipt', role: 'status' });
  const setReceipt = (text = '') => {
    receipt.classList.toggle('warning', !hooks.saved());
    receipt.textContent = !hooks.saved() ? 'Session only · storage unavailable' : text || 'Saved on this device';
  };
  const tabs = (Object.keys(services) as Service[]).map(id => {
    const [name, symbol] = services[id];
    const button = h('button', { onclick: () => {
      tab = id;
      hooks.click();
      render(true);
    } }, icon(symbol), name);
    button.dataset.tab = id;
    return button;
  });
  const act = (fn: () => unknown, cue?: PanelCue) => () => {
    const credits = p.credits;
    const message = fn();
    const diff = p.credits - credits;
    const cost = diff ? (diff > 0 ? '+' : '−') + Math.abs(diff).toLocaleString('en') + ' cr' : '';
    hooks.click(cue ?? (diff < 0 ? 'buy' : diff > 0 ? 'sell' : 'select'));
    hooks.changed();
    setReceipt([typeof message === 'string' ? message : '', cost].filter(Boolean).join(' · '));
    render();
  };

  const brief = () => {
    const o = currentObjective(p);
    if (!o) return null;
    let action: HTMLElement | null = null;
    let cargo: HTMLElement | null = null;
    let hint = '';
    if (o.kind === 'deliver') {
      const needed = o.qty - (p.cargo[o.good] ?? 0);
      const loaded = Math.min(o.qty, o.qty - needed);
      const progress = h('span', { ariaHidden: 'true' });
      progress.style.setProperty('--filled', `${100 * loaded / o.qty}%`);
      progress.style.setProperty('--units', String(o.qty));
      cargo = h('span', { className: 'manifest' + (needed <= 0 ? ' ready' : '') }, progress, `${loaded}/${o.qty} aboard`);
      if (needed > 0) {
        const { units, total } = quoteTrade(p, st, o.good, needed, 'buy');
        if (units) action = h('button', { className: 'supply', onclick: act(() => {
          buy(p, st, o.good, units);
          return 'Bought ' + units + ' ' + GOODS[o.good].name.toLowerCase();
        }) }, icon('plus'), `Buy ${units} ${GOODS[o.good].name.toLowerCase()} · ${total.toLocaleString('en')} cr`);
        if (units < needed) hint = holdSize(p) - cargoUsed(p) < needed ? 'Make space in the hold at the market.' : 'Earn more credits to cover the rest.';
      } else if (o.station === st.id) {
        action = h('button', { className: 'supply', onclick: story.deliver }, 'Hand over cargo');
      } else {
        hint = 'Cargo ready. Launch and ' + (hooks.touch() ? 'tap Auto' : 'press G') + ' to follow the story marker.';
      }
    }
    return h('article', { className: 'brief' },
      h('div', {}, h('div', { className: 'task' }, h('h3', {}, icon('nav'), 'Current objective'), cargo),
        h('p', {}, objectiveText(p, here.id, false)), hint ? h('p', { className: 'note' }, hint) : null), action);
  };

  const render = (reset = false) => {
    const scroll = reset ? 0 : body.scrollTop;
    body.dataset.service = tab;
    tabs.forEach(b => b.ariaPressed = String(b.dataset.tab === tab));
    status.replaceChildren(
      h('strong', {}, p.credits.toLocaleString('en') + ' cr'),
      h('span', { className: 'ship-name' }, icon('ship'), hullOf(p.ship).name),
      h('span', {}, 'Hold ', h('b', {}, `${cargoUsed(p)}/${holdSize(p)}`)),
      h('span', {}, 'Hull ', h('b', { className: p.hull < 40 ? 'damage' : '' }, Math.round(p.hull) + '%')));
    if (tab === 'bar') {
      const card = brief();
      body.replaceChildren(
        ...story.notices.map(text => h('p', { className: 'dock-note' }, text)),
        ...(card ? [card] : []),
        ...story.scenes.map(sc => h('div', { className: 'story' }, h('h3', {}, sc.title), ...dialogue(sc.lines))),
        barView(st),
        h('p', { className: 'blurb' }, st.blurb),
        ...dialogue(rumors),
        ...newsItems(p, st));
    } else if (tab === 'journal') {
      body.replaceChildren(h('div', { className: 'journal' },
        h('h3', {}, story.mission || 'Story complete'),
        ...(story.again ? [h('button', { className: 'main again', onclick: story.again }, 'Go through again')] : []),
        h('p', {}, objectiveText(p, here.id) || 'There is nothing left to learn. Keep flying, if you can stand to.'),
        h('h3', {}, 'What you know'),
        story.journal.length ? h('ol', {}, ...story.journal.map((j) => h('li', {}, j))) : h('p', { className: 'note' }, 'Nothing yet. The gates are just gates.'),
        ...(story.shown.length ? [h('h3', {}, 'What the gates have shown you'), h('ul', {}, ...story.shown.map((x) => h('li', {}, x)))] : []),
        ...(story.history.length ? [h('h3', {}, 'The story so far'), ...story.history.map((sc) => h('details', {},
          h('summary', {}, sc.title),
          ...dialogue(sc.lines)))] : [])));
    } else if (tab === 'map') {
      body.replaceChildren(hooks.chart());
    } else if (tab === 'trade') {
      body.replaceChildren(...marketTab(st, p, act, hooks.confirm, order));
    } else if (tab === 'jobs') {
      body.replaceChildren(...missionsTab(st, p, act, hooks.confirm, board, hooks.click));
    } else if (tab === 'carto') {
      body.replaceChildren(...cartographyTab(st, p, act));
    } else if (tab === 'ship') {
      const cost = repairCost(p), hull = hullOf(p.ship);
      const value = (slot: keyof Loadout, tier: Tier) => {
        if (slot === 'gun') return Math.round(dps(hull, GUN_DAMAGE[tier])) + ' DPS';
        if (slot === 'shield') return Math.round(SHIELD_MAX[tier] * hull.shield) + ' shield';
        return Math.round(HOLD_SIZE[tier] * hull.hold) + ' units';
      };
      body.replaceChildren(
        h('div', { className: 'item' }, inventory('hull'), h('div', {}, h('strong', {}, 'Hull'), h('span', {}, `${Math.round(p.hull)} of ${HULL_MAX}`)),
          h('button', { disabled: !cost || !p.credits, onclick: act(() => repair(p)) }, cost ? `Repair · ${Math.min(p.credits, cost)} cr` : 'No damage')),
        (() => {
          const cap = hullOf(p.ship).missiles, have = missilesOf(p), need = cap - have;
          return h('div', { className: 'item' }, inventory('missiles'), h('div', {}, h('strong', {}, 'Missiles'), h('span', {}, `${have} of ${cap} in the rack, ${MISSILE_PRICE} cr each`)),
            h('button', { disabled: !need || p.credits < MISSILE_PRICE, onclick: act(() => buyMissiles(p)) }, need ? `Restock · ${(Math.min(need, Math.floor(p.credits / MISSILE_PRICE)) * MISSILE_PRICE).toLocaleString('en')} cr` : 'Rack full'));
        })(),
        ...(Object.keys(UPGRADES) as (keyof Loadout)[]).map((slot) => {
          const u = UPGRADES[slot], now = p.loadout[slot], next = (now + 1) as Tier;
          return h('div', { className: 'item' }, inventory(slot), h('div', {}, h('strong', {}, u.name),
            slot !== 'hold' && h('span', {}, u.tiers[now]),
            h('small', { className: 'part-stats' }, value(slot, now), now < 3 && h('b', {}, ' → ' + value(slot, next)))),
            now === 3 ? h('span', { className: 'note' }, 'Best available')
              : h('button', { disabled: p.credits < u.cost[next], onclick: act(() => upgrade(p, slot)) },
                slot === 'hold' ? 'Expand hold' : u.tiers[next], h('small', {}, u.cost[next].toLocaleString('en') + ' cr')));
        }));
    } else if (tab === 'dealer') {
      const view = h('div', { className: 'hangar' });
      const shown = HULLS[inspect];
      const swatches = h('div', { className: 'swatches' }, ...PAINTS.map(([label, color]) => {
        const b = h('button', {
          type: 'button', title: `${label}, ${REPAINT_COST} cr`, ariaLabel: `Repaint ${label}`, className: p.paint === color ? 'on' : '',
          disabled: p.paint === color || p.credits < REPAINT_COST,
          onclick: act(() => { repaint(p, color); inspect = p.ship ?? 'wren'; }),
        });
        b.style.background = color;
        return b;
      }));
      body.replaceChildren(
        view,
        h('p', { className: 'hangar-caption' }, h('strong', {}, shown.name), ` ${shown.role}`),
        h('div', { className: 'repaint' }, h('span', { className: 'note' }, `Repaint your ${hullOf(p.ship).name}, ${REPAINT_COST} cr`), swatches),
        h('p', { className: 'blurb' }, 'Your guns, shield and hold upgrades move to the new hull. The dealer takes your old one in part exchange. Select a name to inspect a ship.'),
        ...SHIP_IDS.map((id) => hullCard(p, id, () => hooks.confirm('Trade for the ' + HULLS[id].name + '?', 'Your ' + hullOf(p.ship).name + ' goes to the dealer. Your upgrades transfer to the new hull.', 'Trade ships', act(() => { if (buyShip(p, id)) inspect = id; })), () => { inspect = id; hooks.click(); render(true); }, id === inspect)));
      hangar.mount(view, shown.model, p.paint, hooks.calm());
    }
    body.scrollTop = scroll;
  };
  render();
  setReceipt();
  return h('section', { className: 'station', ariaLabel: st.name },
    h('header', {},
      insignia(FACTIONS[st.faction ?? here.faction]),
      h('div', { className: 'port' }, h('small', {}, icon('dock'), here.name, ' / Docked'), h('h2', {}, st.name)),
      status, tool('settings', 'Station menu', hooks.menu)),
    h('nav', { ariaLabel: 'Station services' }, ...tabs),
    body,
    story.choices.length ? h('div', { className: 'choicebar' }, h('span', {}, 'Your choice'),
      ...story.choices.map(c => h('button', { onclick: () => story.choose(c.id) }, c.label))) : null,
    h('footer', {}, h('div', {}, h('strong', {}, p.callsign), receipt)),
    h('button', { className: 'main launch', onclick: hooks.launch }, 'Launch', icon('arrow')));
}
