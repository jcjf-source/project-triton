import type { GoodId, Loadout } from '../sim/types';
import { h } from './elements';

type Part = GoodId | keyof Loadout | 'hull' | 'missiles' | 'scanner';
const parts: Record<Part, number> = {
  rations: 0, water: 1, ore: 2, alloy: 3,
  coolant: 4, fuel: 5, machinery: 6, electronics: 7,
  medicine: 8, luxuries: 9, hull: 10, missiles: 11,
  gun: 12, shield: 13, hold: 14, scanner: 15,
};

/** One shared texture sheet for the market, outfitter and survey desk. */
export function inventory(part: Part) {
  const cell = h('span', { className: 'inventory', ariaHidden: 'true' });
  const index = parts[part];
  const x = (index % 4) * 100 / 3;
  const y = [0, 33, 64.8, 97.25][Math.floor(index / 4)];
  cell.style.backgroundPosition = x + '% ' + y + '%';
  return cell;
}
