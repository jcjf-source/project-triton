import { career, rankOf, repLabel, repPay, repWith, standing, type Mission } from '../sim/career';
import { FACTIONS } from '../sim/factions';
import { dataPrice, explored, scannerOf, sellData } from '../sim/exploration';
import { abandon, accept, boardAt, jumpsBetween, suitsShip, cannotAccept, canSupply, deliverSupply, MAX_ACTIVE } from '../sim/missions';
import { findStation, SYSTEMS } from '../sim/systems';
import { bestKnownSale, buy, buyPrice, ECONOMIES, economyOf, GOOD_IDS, GOODS, marketEvents, paidFor, sell, sellAll, sellPrice, tradeTip, trend } from '../sim/trade';
import { hullOf } from '../sim/hulls';
import type { GoodId } from '../sim/types';
import { cargoUsed, holdSize, type Pilot } from '../sim/pilot';
import type { StationDef } from '../sim/types';
import { h } from './ui';

/** Wraps a change so the panel saves, clicks and redraws. */
export type Act = (fn: () => unknown) => () => void;

const cr = (n: number) => `${n.toLocaleString('en')} cr`;
const arrow = (t: number) => (t ? h('span', { className: t > 0 ? 'trend up' : 'trend down', title: t > 0 ? 'Up since your last visit' : 'Down since your last visit' }, t > 0 ? ' \u25B2' : ' \u25BC') : null);
const KIND_LABEL: Record<Mission['kind'], string> = { courier: 'Courier', supply: 'Supply', bounty: 'Bounty', escort: 'Escort', survey: 'Survey', recover: 'Recovery' };

function ago(s: number): string {
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
}

/** Market tab: prices, what you carry, and the best price you know of elsewhere. */
export function marketTab(st: StationDef, p: Pilot, act: Act): Node[] {
  const t = p.playSeconds;
  const events = marketEvents(t).filter((e) => e.station === st.id);
  const room = holdSize(p) - cargoUsed(p);
  return [
    h('p', { className: 'note' }, `${ECONOMIES[economyOf(st)].name} economy. Prices move as you trade and recover over time. Green and red sell prices compare with what you paid.`),
    ...events.map((e) => h('p', { className: e.kind === 'shortage' ? 'news up' : 'news down' }, e.text)),
    ...(Object.keys(p.cargo).length ? [h('button', { className: 'sellall', onclick: act(() => sellAll(p, st)) }, `Sell whole hold, about ${cr(Object.entries(p.cargo).reduce((a, [g, n]) => a + sellPrice(st, g as GoodId, t, p) * (n ?? 0), 0))}`)] : []),
    h('table', { className: 'market' },
      h('thead', {}, h('tr', {}, ...['Goods', 'Buy', 'Sell', 'Aboard', 'Best known sale', ''].map((x) => h('th', {}, x)))),
      h('tbody', {}, ...GOOD_IDS.map((g) => {
        const have = p.cargo[g] ?? 0;
        const price = buyPrice(st, g, t, p);
        const sale = sellPrice(st, g, t, p);
        const best = bestKnownSale(p, g, st.id);
        const canBuy = p.credits >= price && room > 0;
        const profit = best ? best.price - price : 0;
        const ev = events.find((e) => e.good === g);
        const paid = paidFor(p, g);
        const pnl = paid !== null ? sale - paid : 0;
        return h('tr', { className: ev ? `event ${ev.kind}` : '' },
          h('td', {}, GOODS[g].name),
          h('td', {}, String(price), arrow(trend(p, st, g))),
          h('td', { className: paid === null ? '' : pnl >= 0 ? 'gain' : 'loss', title: paid === null ? '' : `${pnl >= 0 ? '+' : ''}${pnl} a unit on what you paid` }, String(sale)),
          h('td', { className: 'aboard' }, have ? String(have) : '', paid !== null ? h('span', {}, ` @ ${paid}`) : null),
          h('td', { className: 'best', title: best ? `Seen ${ago(best.age)}` : '' },
            best ? `${best.price} at ${findStation(best.station)?.station.name ?? best.station}` : '',
            best && profit > 0 ? h('span', { className: 'gain' }, ` +${profit}`) : null),
          h('td', { className: 'row' },
            h('button', { disabled: !canBuy, onclick: act(() => buy(p, st, g, 1)) }, '+1'),
            h('button', { disabled: !canBuy, onclick: act(() => buy(p, st, g, 10)) }, '+10'),
            h('button', { disabled: !canBuy, onclick: act(() => buy(p, st, g, 999)) }, 'Fill'),
            h('button', { disabled: !have, onclick: act(() => sell(p, st, g, 1)) }, '\u22121'),
            h('button', { disabled: !have, onclick: act(() => sell(p, st, g, 999)) }, 'Sell all')));
      }))),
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

function missionRow(m: Mission, here: string, action: Node | null, extra?: string, fit?: string): HTMLElement {
  const j = jumpsBetween(here, m.system);
  const where = j === 0 ? `${SYSTEMS[m.system]?.name}, this system` : `${SYSTEMS[m.system]?.name}, ${j} jump${j > 1 ? 's' : ''}`;
  const meta = [m.passengers ? 'Passengers' : m.contraband ? 'Smuggling' : KIND_LABEL[m.kind], '★'.repeat(m.risk), m.duration ? `${Math.round(m.duration / 60)} min` : 'no time limit', where].join('  ·  ');
  return h('div', { className: m.priority ? 'job priority' : 'job' },
    h('div', {},
      h('strong', {}, m.title),
      h('span', { className: 'meta' }, meta, fit ? h('span', { className: 'fit' }, `  ·  Suits your ${fit}`) : null),
      h('p', {}, m.brief),
      extra ? h('p', { className: 'note' }, extra) : null),
    h('div', { className: 'pay' }, h('span', {}, cr(m.reward)), action));
}

/** Mission board, and the jobs you already have. */
export function missionsTab(st: StationDef, p: Pilot, act: Act): Node[] {
  const c = career(p);
  const board = boardAt(p, st);
  const here = findStation(st.id)!.system.id;
  const mine = c.missions.map((m) => {
    const left = m.deadline !== undefined ? `${Math.max(0, Math.ceil((m.deadline - p.playSeconds) / 60))} min left.` : '';
    let action: Node = h('button', { onclick: act(() => abandon(p, m)) }, 'Abandon');
    if (m.kind === 'supply' && m.to === st.id) {
      action = h('div', { className: 'row' },
        h('button', { className: 'main', disabled: !canSupply(p, m, st), onclick: act(() => deliverSupply(p, m, st)) }, 'Deliver'),
        action);
    }
    const extra = m.kind === 'supply' ? `${p.cargo[m.good!] ?? 0} of ${m.units} aboard. ${left}` : left;
    return missionRow(m, here, action, extra);
  });
  const sys = findStation(st.id)!.system;
  const fid = st.faction ?? sys.faction;
  const rep = repWith(p, fid);
  const pay = Math.round((repPay(rep) - 1) * 100);
  const known = Object.entries(c.rep ?? {}).filter(([id, v]) => v !== 0 && id !== fid && FACTIONS[id]);
  return [
    h('p', { className: 'note' }, `Standing: ${rankOf(p)} (${standing(p)}). ${c.done} jobs done, ${c.failed} failed. Better standing brings riskier, better paid work.`),
    h('p', { className: `rep ${rep < 0 ? 'down' : rep > 0 ? 'up' : ''}` },
      `${FACTIONS[fid]?.name ?? 'Unclaimed'}: ${repLabel(rep)} (${rep}).`,
      pay ? ` Their jobs pay ${pay > 0 ? `${pay}% more` : `${-pay}% less`}.` : ' Finish their jobs to earn their trust.'),
    ...(known.length ? [h('p', { className: 'note' }, `Elsewhere: ${known.map(([id, v]) => `${FACTIONS[id].name} ${repLabel(v).toLowerCase()} (${v})`).join(', ')}.`)] : []),
    h('h3', {}, `Your jobs (${c.missions.length}/${MAX_ACTIVE})`),
    ...(mine.length ? mine : [h('p', { className: 'note' }, 'None. The board is below.')]),
    h('h3', {}, 'Board'),
    ...(board.length ? board.map((m) => {
      const why = cannotAccept(p, m);
      return missionRow(m, here, h('button', { className: why ? '' : 'main', disabled: !!why, title: why ?? '', onclick: act(() => accept(p, m)) }, 'Accept'), why ?? undefined, suitsShip(p, m) ? hullOf(p.ship).name : undefined);
    }) : [h('p', { className: 'note' }, 'Nothing posted. New work comes in every fifteen minutes or so.')]),
  ];
}

/** Cartographer: sell survey data, and see how much of each system you have charted. */
export function cartographyTab(st: StationDef, p: Pilot, act: Act): Node[] {
  const c = career(p);
  const here = findStation(st.id)!.system.id;
  const total = c.data.reduce((a, d) => a + dataPrice(d, here), 0);
  return [
    h('p', { className: 'blurb' }, 'The cartographer buys anything your scanner logs. Data from other systems fetches a quarter more, and the far end of the map pays best. Press V in flight to pulse for signals, then fly close and press V again to scan. Planets can be surveyed from close orbit, and landmarks from within 1.5 km.'),
    h('p', { className: 'note' }, `Your ${scannerOf(p).name}: ${Math.round(scannerOf(p).range / 1000)} km pulse, ${scannerOf(p).time.toFixed(1)} s per scan.`),
    c.data.length
      ? h('table', {},
        h('thead', {}, h('tr', {}, ...['Finding', 'From', 'Pays'].map((x) => h('th', {}, x)))),
        h('tbody', {}, ...c.data.map((d) => h('tr', {}, h('td', {}, d.name), h('td', {}, SYSTEMS[d.system]?.name ?? d.system), h('td', {}, String(dataPrice(d, here)))))))
      : h('p', { className: 'note' }, 'No unsold data.'),
    h('button', { className: 'main', disabled: !c.data.length, onclick: act(() => sellData(p, here)) }, c.data.length ? `Sell all, ${cr(total)}` : 'Nothing to sell'),
    h('h3', {}, 'Charted'),
    ...Object.values(SYSTEMS).map((sys) => h('div', { className: 'item' },
      h('div', {}, h('strong', {}, sys.name)),
      h('span', { className: 'note' }, `${Math.round(explored(p, sys.id) * 100)}%`))),
    h('p', { className: 'note' }, `Earned so far: trading ${cr(c.earned.trade)}, jobs ${cr(c.earned.missions)}, exploration ${cr(c.earned.exploration)}.`),
  ];
}
