import { LOOKS } from '../look';
import { PLANET_STYLES } from '../planets';
import type { SystemDef } from '../types';

/*
 * Almost nothing here: a dim star, a dark planet and one station.
 * Sol's old Triton Gate opens into this system. The campaign decides why.
 */
export const hush: SystemDef = {
  id: 'hush',
  name: 'Hush',
  faction: 'unclaimed',
  blurb: 'A dying star and a black sky. Sol\'s oldest gate opens here, and one station keeps a light on.',
  chart: [52, 5],
  sun: { pos: [-30000, -60000, -100000], radius: 3000, color: '#a03a28' },
  nebula: ['#0a0a12', '#14101c'],
  ambient: '#20202a',
  look: LOOKS.void,
  stations: [
    {
      id: 'the-lantern',
      name: 'The Lantern',
      bar: 'The Waiting Room',
      blurb: 'A beacon station, staffed by people who arrived and did not leave. They keep the lamps lit for whoever comes through next.',
      pos: [0, 0, 0],
      prices: { rations: 1.5, alloy: 0.6, coolant: 1.3, medicine: 1.45, machinery: 0.75, electronics: 0.8 },
      economy: 'frontier',
      style: 'beacon',
      rumors: [
        { who: 'Keeper', text: 'Salvage is all we have to sell. There is a great deal of it. Most of it is newer than it should be.' },
        { who: 'Woman in a Directorate flight suit', text: 'What year is it? No, do not tell me. I just like to hear people say it.' },
        { who: 'Keeper', text: 'Sol\'s gate opens one way, mostly. When it opens the other way, we turn the lamps down.' },
      ],
    },
  ],
  lanes: [
    { id: 'hush-glasswing-lane', name: 'Glasswing Lane', from: [1500, 0, 1500], to: [16000, 1000, 18000], rings: 10 },
    { id: 'hush-sol-lane', name: 'The Quiet Lane', from: [-1500, 0, -1500], to: [-14000, 2000, -20000], rings: 10 },
  ],
  gates: [
    { id: 'hush-glasswing', name: 'Glasswing Gate', pos: [17500, 1100, 19700], to: 'glasswing', toGate: 'glasswing-hush' },
    { id: 'hush-sol', name: 'Sol Gate', pos: [-15300, 2200, -21900], to: 'sol', toGate: 'sol-hush' },
  ],
  planets: [{ name: 'The Eye', pos: [10000, -8000, -26000], radius: 8000, seed: 101, ...PLANET_STYLES.ash, air: '#3a1a2a' }],
  fields: [{ name: 'Hull Field', pos: [-6000, -500, 9000], radius: 2500, count: 160 }],
  pirates: [],
  traffic: 0,
  hazards: [{ id: 'hush-stillness', name: 'The Stillness', kind: 'ion', pos: [-14000, -3000, 6000], radius: 4000 }],
  landmarks: [{ id: 'hush-dead-buoys', name: 'Dead Buoys', kind: 'buoys', pos: [8000, 3000, -8000], blurb: 'Navigation buoys with no power source anyone can find. They blink in a pattern that repeats every forty-one beats.' }],
};
