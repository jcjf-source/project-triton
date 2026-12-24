import { LOOKS } from '../look';
import { PLANET_STYLES } from '../planets';
import type { SystemDef } from '../types';

/*
 * Hidden. Glasswing's ice rings when a ship jumps. Here the ice has been
 * listening longer, and has started to answer.
 */
export const windfall: SystemDef = {
  id: 'windfall',
  name: 'Windfall',
  hidden: true,
  faction: 'unclaimed',
  blurb: 'Ice that has been listening to the gates for a long time. It grows what it hears, in rows.',
  chart: [79, 25],
  sun: { pos: [60000, 34000, -80000], radius: 1500, color: '#dcfff0' },
  nebula: ['#0c4a40', '#3a2a62'],
  ambient: '#4c6a6c',
  look: {
    ...LOOKS.frost,
    nebula: { colors: ['#0f5a4a', '#46308a', '#d8ffe8'], density: 1.15, style: 'veil', dust: 0.2, band: 0.5 },
    haze: { color: '#90d8d0', density: 0.007, glow: 0.8 },
    grade: { tint: '#f0fffa', saturation: 1.05, contrast: 1.06, shadows: '#02080c' },
    dust: '#d8fff0',
  },
  stations: [
    {
      id: 'the-graft',
      name: 'The Graft',
      bar: 'The Cold Frame',
      blurb: 'An Institute field station that stopped sending reports. The staff prune, label and count. They wear soft shoes.',
      pos: [0, 0, 0],
      prices: { coolant: 0.45, water: 0.4, machinery: 0.7, rations: 1.6, medicine: 1.4, luxuries: 1.5 },
      economy: 'research',
      faction: 'glasswing-institute',
      style: 'observatory',
      rumors: [
        { who: 'Botanist', text: 'We do not plant them. A ship jumps somewhere, and one starts here. A shuttle takes a week. That freighter took most of a year.' },
        { who: 'Night warden', text: 'Please do not sit in them. I know they look empty. I know the seat fits.' },
        { who: 'Grad student', text: 'Row nine is all one pilot. Same ship, a bit more dented each time. I am not supposed to say whose. You have a kind face, though. I see it a lot.' },
      ],
    },
  ],
  lanes: [{ id: 'windfall-ride', name: 'The Long Ride', from: [-1300, 100, 1600], to: [-14600, 1400, 18200], rings: 10 }],
  gates: [{ id: 'windfall-glasswing', name: 'Glasswing Gate', pos: [-16000, 1500, 20000], to: 'glasswing', toGate: 'glasswing-windfall' }],
  planets: [
    { name: 'Rind', pos: [13000, -7000, -25000], radius: 5600, seed: 151, ...PLANET_STYLES.glacier, low: '#2e6a70', high: '#e8fff6', air: '#a0ffe0', tilt: 0.7,
      rings: { inner: 1.4, outer: 2.1, color: '#c8f0e4', opacity: 0.55 } },
    { name: 'Pip', pos: [-20000, 4000, -9000], radius: 1300, seed: 152, ...PLANET_STYLES.europa },
  ],
  fields: [{ name: 'The Rows', pos: [-4500, -600, -11500], radius: 3300, count: 380, color: '#9cc8c4' }],
  pirates: [],
  traffic: 0,
  hazards: [{ id: 'windfall-sap', name: 'The Sap', kind: 'ion', pos: [-19000, -4500, 3000], radius: 3500 }],
  landmarks: [{ id: 'windfall-orchard', name: 'The White Orchard', kind: 'orchard', pos: [8500, 2200, 7500], blurb: 'Trees of clear ice, taller than the station, with small ships growing on them. The ripe ones have running lights.' }],
};
