import { LOOKS } from '../look';
import { PLANET_STYLES } from '../planets';
import type { SystemDef } from '../types';

/* A blue giant and the Directorate's fleet yards. The only gate route into Sol. */
export const aurelian: SystemDef = {
  id: 'aurelian',
  name: 'Aurelian',
  faction: 'sol-directorate',
  blurb: 'Fleet yards under a blue giant. The Directorate guards the road to Sol from here.',
  chart: [14, 16],
  sun: { pos: [-50000, -10000, 90000], radius: 14000, color: '#9ab8ff' },
  nebula: ['#2a1d6d', '#0f4a7a'],
  ambient: '#40446a',
  look: LOOKS.azure,
  stations: [
    {
      id: 'fort-aurelian',
      name: 'Fort Aurelian',
      bar: 'The Mess',
      blurb: 'Half barracks, half customs house. Every hull bound for Sol is scanned here twice.',
      pos: [0, 0, 0],
      prices: { rations: 1.9, water: 1.8, alloy: 1.4, coolant: 0.65, medicine: 1.2 },
      economy: 'military',
      style: 'fortress',
      rumors: [
        { who: 'Sergeant', text: 'Keep your guns cold near the yards. Pirates do not come here, and the gunners are bored.' },
        { who: 'Scanner tech', text: 'Twice this month a ship scanned with two pilots. One crew aboard. We log it as sensor ghosting.' },
        { who: 'Quartermaster', text: 'The yards eat alloy faster than Tharsis can pour it. Tharsis pours it cheap and I pay Fort prices. Same goes for food and water: a garrison drinks like a city.' },
      ],
    },
    {
      id: 'anvil-yards',
      name: 'Anvil Yards',
      bar: 'The Slipway',
      blurb: 'Dry docks the size of towns, each holding a warship in pieces.',
      pos: [14000, -1500, -12000],
      prices: { rations: 0.75, alloy: 1.5, coolant: 1.1, medicine: 1.25 },
      economy: 'industrial',
      style: 'yard',
      rumors: [
        { who: 'Yard boss', text: 'Navy over-orders rations every quarter. We sell the surplus. Do not tell anyone, and do not tell me you were told.' },
        { who: 'Welder', text: 'New warships carry a gate log reader on the bridge. Officially for navigation.' },
      ],
    },
  ],
  lanes: [
    { id: 'aurelian-isolde-lane', name: 'Isolde Lane', from: [-1700, 0, 1400], to: [-20000, -800, 13000], rings: 11 },
    { id: 'sol-approach', name: 'Sol Approach', from: [1500, 200, -1700], to: [3000, 2200, -26000], rings: 12 },
    { id: 'anvil-spur', name: 'Anvil Spur', from: [1700, -200, -1000], to: [12300, -1300, -10600], rings: 7 },
  ],
  gates: [
    { id: 'aurelian-isolde', name: 'Isolde Gate', pos: [-22000, -900, 14200], to: 'isolde', toGate: 'isolde-aurelian' },
    { id: 'aurelian-sol', name: 'Sol Gate', pos: [3150, 2400, -28300], to: 'sol', toGate: 'sol-aurelian' },
  ],
  planets: [
    { name: 'Aurelian Prime', pos: [20000, -4000, -24000], radius: 4500, seed: 71, ...PLANET_STYLES.slate },
    { name: 'Bastion', pos: [9000, 6000, -14000], radius: 900, seed: 72, ...PLANET_STYLES.moon },
  ],
  fields: [{ name: 'Picket Debris', pos: [-12000, 1000, -16000], radius: 3000, count: 200 }],
  pirates: [],
  traffic: 0.7,
  hazards: [{ id: 'aurelian-corona-wash', name: 'Corona Wash', kind: 'radiation', pos: [-8500, -2000, 12500], radius: 4000 }],
  landmarks: [{ id: 'aurelian-mothball', name: 'Mothball Line', kind: 'wreck', pos: [-6000, -3000, -9000], blurb: 'Retired warships in parking orbit, rails dark. The yards strip a plate off every hull on the line each month, except the Vigil. Nobody is cleared to board the Vigil.' }],
};
