import { LOOKS } from '../look';
import { PLANET_STYLES } from '../planets';
import type { SystemDef } from '../types';

/*
 * Hidden. Where second arrivals go when someone else is already living their
 * life. Two suns the same, two planets the same: the shared seed is the point.
 */
const twin = { radius: 5200, seed: 141, ...PLANET_STYLES.emberGiant, low: '#40203a', high: '#e08a68', air: '#ff8a70' };

export const undertow: SystemDef = {
  id: 'undertow',
  name: 'Undertow',
  hidden: true,
  faction: 'the-spares',
  blurb: 'Two suns nobody can tell apart, and a harbour for people who came out of a gate and found themselves already home.',
  chart: [78.5, 48.5],
  sun: { pos: [-26000, 20000, -95000], radius: 4200, color: '#ff9a6e' },
  companion: { pos: [14000, 23000, -96000], radius: 4200, color: '#ff9a6e' },
  nebula: ['#5a1428', '#0c4550'],
  ambient: '#54404c',
  look: {
    ...LOOKS.ember,
    nebula: { colors: ['#6a1630', '#0e4c5a', '#ffb08c'], density: 1.25, style: 'veil', dust: 0.75, band: 0.25 },
    haze: { color: '#7a4a58', density: 0.009, glow: 0.9 },
    grade: { tint: '#ffeeee', saturation: 1.08, contrast: 1.1, shadows: '#040a0e' },
    dust: '#e0a898',
  },
  stations: [
    {
      id: 'second-berth',
      name: 'Second Berth',
      bar: 'Same Again',
      blurb: 'Ferries, lifeboats and one stolen ambulance, welded into a town. Every door has a name on it. Most have been painted over once.',
      pos: [0, 0, 0],
      prices: { medicine: 1.6, rations: 1.4, luxuries: 1.45, alloy: 0.7, fuel: 0.75 },
      economy: 'frontier',
      style: 'hulk',
      rumors: [
        { who: 'Bartender', text: 'What will it be? No, the other you has a tab. I will start you a fresh one.' },
        { who: 'Man with a wedding ring', text: 'He got home an hour before I did. I stood in the garden and watched them have dinner. I would have done the same in his place. I was in his place.' },
        { who: 'Ferry hand', text: 'Ward six has a bad lock on Thursdays. I could not tell you why. I could tell you what time.' },
      ],
    },
    {
      id: 'likeness',
      name: 'Likeness',
      bar: 'The Good Side',
      blurb: 'A free clinic and a registry office. They set bones, and they issue you a birthday.',
      pos: [-13500, 1200, -9000],
      prices: { medicine: 1.5, coolant: 1.35, electronics: 0.7 },
      economy: 'medical',
      style: 'yard',
      rumors: [
        { who: 'Registrar', text: 'New name, new birthday, no questions. People mostly pick the day they arrived. A few pick the day they left.' },
        { who: 'Clinic nurse', text: 'Concourse sends someone round every year or so to collect. We introduce them to whoever we have who used to be them.' },
      ],
    },
  ],
  lanes: [
    { id: 'undertow-lane', name: 'The Quiet Crossing', from: [1500, -100, -1500], to: [17400, -700, -16900], rings: 10 },
    { id: 'likeness-spur', name: 'Likeness Spur', from: [-1800, 100, -1200], to: [-12000, 1100, -8000], rings: 6 },
  ],
  gates: [{ id: 'undertow-brackwater', name: 'Brackwater Gate', pos: [19000, -800, -18500], to: 'brackwater', toGate: 'brackwater-undertow' }],
  planets: [
    { name: 'Either', pos: [-14000, -9000, -33000], ...twin },
    { name: 'Or', pos: [7000, -9500, -35000], ...twin },
  ],
  fields: [{ name: 'The Leavings', pos: [6000, -600, 13000], radius: 3000, count: 260 }],
  pirates: [{ pos: [11000, 300, 4000], count: 2 }],
  traffic: 0.35,
  landmarks: [
    { id: 'undertow-roll-call', name: 'Roll Call', kind: 'buoys', pos: [-9000, 3500, 7000], blurb: 'Twelve buoys, each reading out names. Everyone on the list is safe at home somewhere. That is why they are on the list.' },
    { id: 'undertow-first-ferry', name: 'The First Ferry', kind: 'wreck', pos: [-2000, -2000, -16000], blurb: 'The ferry that brought the first spares, cut in two on purpose so nobody could fly it back. Both halves carry the same name.' },
  ],
};
