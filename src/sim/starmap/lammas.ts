import { LOOKS } from '../look';
import { PLANET_STYLES } from '../planets';
import type { SystemDef } from '../types';

/*
 * Hidden. Settled the slow way, before there were gates. They were given one,
 * tried it once and turned it off. Nobody here has ever been copied.
 */
export const lammas: SystemDef = {
  id: 'lammas',
  name: 'Lammas',
  hidden: true,
  faction: 'lammas-meeting',
  blurb: 'A harvest world under a big slow sun. The people came by sublight ship, and shut the gate the day it opened.',
  chart: [36, 23],
  sun: { pos: [-72000, 16000, -60000], radius: 9500, color: '#ffc777' },
  nebula: ['#6a3a18', '#24505a'],
  ambient: '#6a5a48',
  look: {
    ...LOOKS.gilded,
    nebula: { colors: ['#6a3a18', '#24606a', '#ffe9c0'], density: 0.85, style: 'veil', dust: 0.35, band: 1 },
    stars: { count: 6500, brightness: 1.2 },
    haze: { color: '#c8a468', density: 0.009, glow: 1.0 },
    corona: 5.5,
  },
  stations: [
    {
      id: 'firstfoot',
      name: 'Firstfoot',
      bar: 'The Long Crossing',
      blurb: 'The ship they came in, parked for good. The engines are a school now. Everyone aboard can tell you which cabin their family crossed in.',
      pos: [0, 0, 0],
      prices: { rations: 0.55, water: 0.7, luxuries: 0.6, electronics: 1.6, medicine: 1.45, fuel: 1.35 },
      economy: 'agri',
      style: 'ship',
      rumors: [
        { who: 'Meeting elder', text: 'The gate company gave us a gate for nothing. We sent a goat through and a goat came back. The dog would not go near it. We shut it that same afternoon.' },
        { who: 'Teacher', text: 'Ninety-one years, Earth to here. Six generations in the same corridor. When we arrived we voted to keep the corridor.' },
        { who: 'Gate warden', text: 'My grandmother had this job, and her father. You are the first thing we have had to write in the book.' },
      ],
    },
    {
      id: 'gleaners-rest',
      name: "Gleaners' Rest",
      bar: 'The Spare Room',
      blurb: 'Grain lifts, a cider press and a workshop that mends anything twice before it admits defeat.',
      pos: [14500, -900, -10500],
      prices: { alloy: 1.5, machinery: 1.55, rations: 0.65, luxuries: 0.45 },
      economy: 'agri',
      style: 'platform',
      rumors: [
        { who: 'Cider maker', text: 'You would be amazed what people will pay for a drink from somewhere nobody has heard of. Take a crate. Tell them it is from Hearth.' },
        { who: 'Mechanic', text: 'We have not had a new machine in sixty years. If you are carrying one, name your price and then sit down.' },
      ],
    },
  ],
  lanes: [
    { id: 'lammas-old-road', name: 'The Warden\'s Walk', from: [-1500, 100, -1400], to: [-18300, 1100, -17400], rings: 10 },
    { id: 'cider-run', name: 'Cider Run', from: [1700, -100, -1200], to: [13000, -800, -9400], rings: 7 },
  ],
  gates: [{ id: 'lammas-halden', name: 'Halden Gate', pos: [-20000, 1200, -19000], to: 'halden', toGate: 'halden-lammas' }],
  planets: [
    { name: 'Lammas', pos: [9000, -8000, -29000], radius: 6200, seed: 131, ...PLANET_STYLES.garden, low: '#1c5a80', high: '#a8a452', air: '#a8dcf0', clouds: 0.4, tilt: 0.35,
      rings: { inner: 1.35, outer: 1.8, color: '#e8d0a0', opacity: 0.6 } },
    { name: 'Sheaf', pos: [24000, 4000, 5000], radius: 1400, seed: 132, ...PLANET_STYLES.moon },
  ],
  fields: [{ name: 'The Stubble', pos: [-10000, 500, 11000], radius: 2800, count: 200, color: '#a08a5c' }],
  pirates: [],
  traffic: 0.3,
  landmarks: [{ id: 'lammas-sail', name: 'The Folded Sail', kind: 'array', pos: [8000, 3500, 9500], blurb: 'The light sail that slowed Firstfoot down over its last eleven years. It was folded once, by hand. People get married on it.' }],
};
