import { career, rankOf, repLabel, repPay, repWith, standing, type Mission } from '../sim/career';
import { FACTIONS } from '../sim/factions';
import { dataPrice, explored, scannerOf, sellData } from '../sim/exploration';
import { abandon, accept, boardAt, jumpsBetween, suitsShip, cannotAccept, canSupply, deliverSupply, jobDestination, MAX_ACTIVE } from '../sim/missions';
import { chartedSystems } from '../sim/discovery';
import { findStation, SYSTEMS } from '../sim/systems';
import { bestKnownSale, buy, buyPrice, ECONOMIES, economyOf, GOOD_IDS, GOODS, marketEvents, paidFor, quoteTrade, saleMargin, sell, sellAll, sellPrice, tradeTip, trend } from '../sim/trade';
import { hullOf } from '../sim/hulls';
import type { GoodId } from '../sim/types';
import { cargoUsed, holdSize, type Pilot } from '../sim/pilot';
import type { StationDef } from '../sim/types';
import { icon, insignia, type Icon } from './icons';
import { h } from './elements';
import { inventory } from './inventory';
import { fieldBook } from './survey-ui';
import type { PanelCue } from './panel-sound';

/** Wraps a change so the panel saves, clicks and redraws. */
export type Confirm = (title: string, detail: string, action: string, onYes: () => void) => void;
export type Act = (fn: () => unknown, cue?: PanelCue) => () => void;

const cr = (n: number) => `${n.toLocaleString('en')} cr`;
const arrow = (t: number) => (t ? h('span', { className: t > 0 ? 'trend up' : 'trend down', title: t > 0 ? 'Up since your last visit' : 'Down since your last visit' }, t > 0 ? ' \u25B2' : ' \u25BC') : null);
const JOB_ICON: Record<Mission['kind'], Icon> = {
  courier: 'cruise', supply: 'trade', bounty: 'target', escort: 'ship', survey: 'scan', recover: 'cross',
};

function ago(s: number): string {
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
}

/** A selected commodity has one order ticket. Totals include the price movement
 * of every crate, even when the hold or available cash limits the order. */
export function marketTab(st: StationDef, p: Pilot, act: Act, confirm: Confirm, order: { good: GoodId; qty: number }): Node[] {
  const t = p.playSeconds;
  const events = marketEvents(t).filter(e => e.station === st.id);
  const room = holdSize(p) - cargoUsed(p);
  const proceeds = GOOD_IDS.reduce((sum, g) => sum + (p.cargo[g] ? quoteTrade(p, st, g, Infinity, 'sell').total : 0), 0);
  const ticket = h('div', { className: 'ticket' });
  const list = h('div', { className: 'prices' });
  const render = () => {
    const good = order.good, name = GOODS[good].name;
    const have = p.cargo[good] ?? 0, paid = paidFor(p, good);
    const best = bestKnownSale(p, good, st.id);
    const maxBuy = quoteTrade(p, st, good, Infinity, 'buy').units;
    const limit = Math.max(maxBuy, have, 1);
    const quantity = h('output', { ariaLabel: 'Order quantity' });
    const profit = h('output', { className: 'margin', ariaLabel: 'Sale margin' });
    const slider = h('input', { type: 'range', min: '1', max: String(limit), step: '1', disabled: limit === 1, ariaLabel: 'Crates' });
    const minus = h('button', { ariaLabel: 'One less', onclick: () => set(order.qty - 1) }, icon('minus'));
    const plus = h('button', { ariaLabel: 'One more', onclick: () => set(order.qty + 1) }, icon('plus'));
    const max = h('button', { onclick: () => set(limit) }, 'Max');
    const purchase = h('button', { className: 'buy', onclick: act(() => {
      const n = buy(p, st, good, order.qty);
      return `Bought ${n} ${name.toLowerCase()}`;
    }) });
    const sale = h('button', { className: 'sell', onclick: act(() => {
      const n = sell(p, st, good, order.qty);
      return `Sold ${n} ${name.toLowerCase()}`;
    }) });
    const set = (n: number) => {
      order.qty = Math.min(limit, Math.max(1, n));
      quantity.value = slider.value = String(order.qty);
      minus.disabled = order.qty === 1;
      plus.disabled = max.disabled = order.qty === limit;
      const cost = quoteTrade(p, st, good, order.qty, 'buy');
      const value = quoteTrade(p, st, good, order.qty, 'sell');
      purchase.disabled = !cost.units;
      sale.disabled = !value.units;
      purchase.textContent = cost.units ? `Buy ${cost.units} · ${cr(cost.total)}` : room ? 'Low funds' : 'Hold full';
      sale.textContent = value.units ? `Sell ${value.units} · ${cr(value.total)}` : 'None to sell';
      if (cost.units) purchase.append(h('small', {}, 'Balance ' + cr(p.credits - cost.total)));
      if (value.units) {
        sale.append(h('small', {}, 'Balance ' + cr(p.credits + value.total)));
        const margin = saleMargin(p, good, value);
        profit.className = 'margin ' + (margin < 0 ? 'loss' : 'gain');
        profit.textContent = !margin ? 'Break even' : cr(Math.abs(margin)) + (margin > 0 ? ' gain' : ' loss');
      }
    };
    slider.oninput = () => set(slider.valueAsNumber);
    set(order.qty);
    ticket.replaceChildren(
      h('div', { className: 'ticket-name' }, inventory(good),
        h('div', {}, h('strong', {}, name), h('span', {}, have ? `${have} aboard · avg ${paid} cr` : 'None aboard')),
        have ? h('div', {}, h('span', {}, 'On sale'), profit) : null),
      h('div', { className: 'quantity' }, minus, quantity, plus, slider, max),
      h('div', { className: 'order' }, purchase, sale),
      h('p', { className: 'note' }, best ? `Best sale seen · ${cr(best.price)} at ${findStation(best.station)?.station.name ?? best.station}, ${ago(best.age)}.` : 'Visit other stations to compare prices.'),
    );
    list.replaceChildren(h('div', { className: 'price' }, ...['Commodity', 'Buy', 'Sell', 'Hold'].map(x => h('span', {}, x))),
      ...GOOD_IDS.map(g => {
        const price = buyPrice(st, g, t, p);
        const sale = sellPrice(st, g, t, p);
        const basis = paidFor(p, g);
        const ev = events.find(e => e.good === g);
        return h('button', { className: 'price ' + (ev?.kind ?? ''), ariaPressed: String(g === good), onclick: () => {
          if (order.good !== g) {
            order.good = g;
            order.qty = 1;
            render();
          }
          ticket.scrollIntoView({ block: 'nearest' });
        } },
        h('strong', {}, inventory(g), GOODS[g].name), h('span', {}, String(price), arrow(trend(p, st, g))),
        h('span', { className: basis === null ? '' : sale >= basis ? 'gain' : 'loss' }, String(sale)),
        h('span', {}, String(p.cargo[g] ?? '–')));
      }));
  };
  render();
  return [
    h('div', { className: 'market-intro' },
      h('p', { className: 'note' }, `${ECONOMIES[economyOf(st)].name} market · ${room} free slots. Prices move with each crate.`),
      proceeds ? h('button', { className: 'sellall', onclick: () => confirm('Sell the whole hold?',
        'This includes any supplies for jobs or the story. Sealed cargo stays aboard.', 'Sell for ' + cr(proceeds), act(() => { sellAll(p, st); return 'Sold whole hold'; })) }, 'Sell hold · ' + cr(proceeds)) : null),
    ...events.map(e => h('p', { className: e.kind === 'shortage' ? 'news up' : 'news down' }, e.text)),
    h('div', { className: 'market' }, ticket, list),
  ];
}

/** News for the bar: the market events everyone is talking about. */
export function newsItems(p: Pilot, st: StationDef): Node[] {
  const ev = marketEvents(p.playSeconds);
  const tip = tradeTip(p, st);
  const out: Node[] = [];
  if (tip) {
    const where = tip.jumps ? `${tip.jumps} jump${tip.jumps > 1 ? 's' : ''} out` : 'in this system';
    out.push(h('blockquote', {}, h('cite', {}, 'Freight broker'),
      h('p', {}, `${GOODS[tip.good].name} is ${tip.buy} a unit here. ${tip.to.name}, ${where}, pays ${tip.sell}. Go before everyone else hears.`)));
  }
  if (ev.length) out.push(h('div', { className: 'newsfeed' }, h('cite', {}, 'Freight wire'), ...ev.map((e) => h('p', {}, e.text))));
  return out;
}

function missionRow(m: Mission, here: string, action: Node | null, extra?: string, fit?: string, system = m.system): HTMLElement {
  const j = jumpsBetween(here, system);
  const where = SYSTEMS[system]?.name ?? system;
  const whereLabel = where + (j ? ' · ' + j + (j === 1 ? ' jump' : ' jumps') : ' · Local');
  const type = m.passengers ? 'Passengers' : m.contraband ? 'Smuggling' : '';
  return h('div', { className: m.priority ? 'job priority' : 'job' },
    h('div', { className: 'job-info' },
      h('strong', {}, icon(JOB_ICON[m.kind]), m.title),
      h('div', { className: 'meta' },
        h('span', {}, icon('nav'), whereLabel),
        h('span', {}, icon('timer'), m.duration ? Math.round(m.duration / 60) + ' min' : 'Untimed'),
        h('span', { className: 'risk risk-' + m.risk }, 'Risk ' + '★'.repeat(m.risk)),
        type && h('span', {}, type),
        fit ? h('span', { className: 'fit' }, 'Suits your ' + fit) : null),
      h('p', {}, m.brief),
      extra ? h('p', { className: 'note' }, extra) : null),
    h('div', { className: 'pay' }, h('span', {}, cr(m.reward)), action));
}

/** Mission board, and the jobs you already have. */
export function missionsTab(st: StationDef, p: Pilot, act: Act, confirm: Confirm,
  filter: { order: string; local: boolean }, click: () => void): Node[] {
  const c = career(p);
  const board = boardAt(p, st);
  const here = findStation(st.id)!.system.id;
  const mine = c.missions.map((m) => {
    const left = m.deadline !== undefined ? `${Math.max(0, Math.ceil((m.deadline - p.playSeconds) / 60))} min left.` : '';
    const tracked = c.tracked === m.id;
    const target = jobDestination(p, m, m.from === st.id);
    const actions = h('div', { className: 'job-actions' },
      h('button', { className: tracked ? 'tracked' : '', ariaPressed: String(tracked), onclick: act(() => {
        if (tracked) delete c.tracked;
        else c.tracked = m.id;
        return tracked ? 'Stopped tracking' : 'Job on flight display';
      }) }, tracked ? 'Untrack' : 'Track'),
      h('button', { onclick: () => confirm('Abandon job?', m.title + ' will count as a failed job.', 'Abandon', act(() => { abandon(p, m); return 'Job abandoned'; })) }, 'Abandon'));
    let extra = left;
    if (m.kind === 'supply') {
      const good = m.good!, have = p.cargo[good] ?? 0;
      extra = `${have} of ${m.units} aboard. ${left}`;
      if (canSupply(p, m, st)) {
        actions.prepend(h('button', { className: 'main', onclick: act(() => {
          deliverSupply(p, m, st); return 'Supplies delivered';
        }) }, 'Deliver'));
      } else if (have < m.units!) {
        const { units, total } = quoteTrade(p, st, good, m.units! - have, 'buy');
        if (units) actions.prepend(h('button', { onclick: act(() => {
          buy(p, st, good, units); return `Loaded ${units} ${GOODS[good].name}`;
        }) }, `Buy ${units} · ${cr(total)}`));
      }
    }
    if (target) extra += ` ${tracked ? 'Tracking' : 'Next'} · ${target.name}`;
    return missionRow(m, here, actions, extra, undefined, target?.system);
  });
  const fid = st.faction ?? SYSTEMS[here].faction, faction = FACTIONS[fid];
  const rep = repWith(p, fid);
  const pay = Math.round((repPay(rep) - 1) * 100);
  const known = Object.entries(c.rep ?? {}).filter(([id, v]) => v !== 0 && id !== fid && FACTIONS[id]);
  const jobs = h('div', { className: 'board' });
  const title = h('h3', { ariaLive: 'polite' });
  const order = h('select', { ariaLabel: 'Sort jobs' }, ...[
    ['posted', 'As posted'], ['reward', 'Highest pay'], ['jumps', 'Fewest jumps'],
    ['risk', 'Lowest risk'], ['fit', 'Ship fit'],
  ].map(([value, label]) => h('option', { value, selected: filter.order === value }, label)));
  const local = h('input', { type: 'checkbox', checked: filter.local });
  const render = () => {
    const shown = board.filter(m => !filter.local || m.system === here);
    if (filter.order === 'reward') shown.sort((a,b) => b.reward - a.reward);
    if (filter.order === 'jumps') shown.sort((a,b) => jumpsBetween(here, a.system) - jumpsBetween(here, b.system));
    if (filter.order === 'risk') shown.sort((a,b) => a.risk - b.risk);
    if (filter.order === 'fit') shown.sort((a,b) => Number(suitsShip(p,b)) - Number(suitsShip(p,a)));
    title.textContent = 'Board · ' + shown.length;
    const rows = shown.map(m => {
      const why = cannotAccept(p, m);
      return missionRow(m, here, h('button', { className: why ? '' : 'main', disabled: !!why, title: why ?? '', onclick: act(() => { accept(p, m); return 'Job accepted'; }, 'contract') }, 'Accept'), why ?? undefined, suitsShip(p, m) ? hullOf(p.ship).name : undefined);
    });
    if (!rows.length) rows.push(h('div', { className: 'note' }, board.length
      ? 'No local jobs. Clear Local to see work in other systems.'
      : 'Nothing posted. New work comes in every fifteen minutes or so.'));
    jobs.replaceChildren(...rows);
  };
  local.onchange = order.onchange = () => {
    click();
    filter.local = local.checked;
    filter.order = order.value;
    render();
  };
  render();
  return [
    h('details', { className: 'standing' }, h('summary', {},
      insignia(faction), h('span', {}, h('strong', {}, faction?.name ?? 'Unclaimed'),
        h('span', { className: 'rep ' + (rep < 0 ? 'down' : rep > 0 ? 'up' : '') },
          repLabel(rep) + ' (' + rep + ')' + (pay ? ' · ' + (pay > 0 ? '+' : '') + pay + '% pay' : '')),
        h('span', {}, ' · ' + c.done + ' done · ' + c.failed + ' failed')), icon('plus')),
      h('p', {}, faction?.blurb ?? ''),
      h('p', { className: 'note' }, 'Your standing is ' + rankOf(p) + ' (' + standing(p) + '). Complete more jobs to unlock higher pay and risk.'),
      ...known.map(([id, v]) => h('div', {}, insignia(FACTIONS[id]), FACTIONS[id].name, h('span', {}, repLabel(v) + ' (' + v + ')')))),
    ...(mine.length ? [h('h3', {}, 'Your jobs · ' + mine.length + '/' + MAX_ACTIVE), ...mine] : []),
    h('div', { className: 'board-tools' }, title, h('label', {}, local, 'Local'), order),
    jobs,
  ];
}

/** Cartographer: sell survey data, and see how much of each system you have charted. */
export function cartographyTab(st: StationDef, p: Pilot, act: Act): Node[] {
  const c = career(p);
  const here = findStation(st.id)!.system.id;
  const total = c.data.reduce((a, d) => a + dataPrice(d, here), 0);
  const scanner = scannerOf(p);
  return [
    h('div', { className: 'scanner' }, inventory('scanner'), h('div', {}, h('strong', {}, scanner.name),
      h('p', { className: 'note' }, Math.round(scanner.range / 1000) + ' km pulse · ' + scanner.time.toFixed(1) + ' s per scan'))),
    c.data.length ? h('div', { className: 'survey-sale' },
      h('details', {},
        h('summary', {}, c.data.length + (c.data.length === 1 ? ' survey' : ' surveys') + ' on file'),
        h('table', {},
          h('thead', {}, h('tr', {}, ...['Finding', 'From', 'Pays'].map(x => h('th', {}, x)))),
          h('tbody', {}, ...c.data.map(d => h('tr', {}, h('td', {}, d.name),
            h('td', {}, SYSTEMS[d.system]?.name ?? d.system), h('td', {}, String(dataPrice(d, here)))))))),
      h('button', { className: 'main', onclick: act(() => sellData(p, here)) }, 'Sell all · ' + cr(total))) : h('p', { className: 'note' }, 'No unsold survey data.'),
    h('p', { className: 'note' }, 'Data from other systems pays 25% more. You keep the log after a sale.'),
    fieldBook(p, here),
    h('h3', {}, 'Chart coverage'),
    h('p', { className: 'note' }, 'For a complete chart, scan all signals, survey planets from low orbit and scan landmarks within 1.5 km.'),
    ...chartedSystems(p).map(sys => {
      const share = explored(p, sys.id);
      return h('div', { className: 'item' },
        h('div', {}, h('strong', {}, sys.name)),
        h('div', { className: 'progress' }, h('progress', { value: share, max: 1, ariaLabel: sys.name }), h('span', { className: 'note' }, `${Math.round(share * 100)}%`)));
    }),
    h('p', { className: 'note' }, `Earned so far: trading ${cr(c.earned.trade)}, jobs ${cr(c.earned.missions)}, exploration ${cr(c.earned.exploration)}.`),
  ];
}
