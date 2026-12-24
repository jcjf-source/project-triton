import { LOOKS } from '../look';
import { PLANET_STYLES } from '../planets';
import type { SystemDef } from '../types';

/* A white dwarf, ice everywhere, and scientists who have started paying attention to the gates. */
export const glasswing: SystemDef = {
  id: 'glasswing',
  name: 'Glasswing',
  faction: 'glasswing-institute',
  blurb: 'A tiny white star over fields of ice. The Institute watches the sky from here, and lately the gates.',
  chart: [72, 12],
  sun: { pos: [40000, 50000, -90000], radius: 1600, color: '#eaf6ff' },
  nebula: ['#0f4a4a', '#2a3a5a'],
  ambient: '#4a6070',
  look: LOOKS.frost,
  stations: [
    {
      id: 'lumen-station',
      name: 'Lumen Station',
      bar: 'Absolute Zero',
      blurb: 'Labs, dorms and a cryogenics plant that sells its spare cold to anyone with a tank.',
      pos: [0, 0, 0],
      prices: { rations: 1.4, alloy: 1.3, coolant: 0.55, medicine: 1.2 },
      economy: 'research',
      rumors: [
        { who: 'Cryo tech', text: 'Coolant is practically free here. Everything else has to be hauled in, and the Institute pays for it.' },
        { who: 'Postdoc', text: 'Ice in the Glass rings when a ship jumps. Every jump, anywhere in the lanes. We are still arguing about the delay.' },
        { who: 'Field tech', text: 'We had another station once. It is still in the budget. Chase every signal out in the ice and you will see which way its supply boat went.' },
        { who: 'Janitor', text: 'Lots of grant money lately. All of it from Isolde. All of it for the gate project.' },
      ],
    },
    {
      id: 'parallax-observatory',
      name: 'Parallax Observatory',
      bar: 'The Dome',
      blurb: 'Mirrors as wide as stations, all pointed at nothing in particular. The staff look tired.',
      pos: [-6000, 3000, -12000],
      prices: { rations: 1.35, alloy: 1.25, coolant: 1.1, medicine: 0.8 },
      economy: 'research',
      style: 'observatory',
      rumors: [
        { who: 'Astronomer', text: 'We counted the gate flashes for a year. There are more arrivals than departures. Not many. Enough.' },
        { who: 'Station doctor', text: 'We stock more medicine than we can use. The staff do not sleep well. Take some, it does more good out there.' },
      ],
    },
    {
      id: 'frostline',
      name: 'Frostline',
      bar: 'Meltwater',
      blurb: 'An ice harvester chewing on Shard. It sells clean water by the tonne, cracks the rest into fuel cells, and fixes anything with a heater in it.',
      pos: [16000, -2000, -5000],
      prices: { water: 0.5, fuel: 0.7, machinery: 1.3, rations: 1.35 },
      economy: 'mining',
      style: 'platform',
      rumors: [
        { who: 'Harvester pilot', text: 'Shard cracks every time the gate cycles. Not a big crack. Just one, every time, like a tally mark.' },
        { who: 'Mechanic', text: 'Water from here is the purest in the lanes. The Isolde resorts pay well for it, and the Institute drinks nothing else.' },
      ],
    },
  ],
  lanes: [
    { id: 'glasswing-verge-lane', name: 'Verge Lane', from: [1600, 0, 1600], to: [18000, -800, 18000], rings: 11 },
    { id: 'hush-lane', name: 'Hush Lane', from: [-1800, 200, 1000], to: [-24000, 3000, 9000], rings: 12 },
    { id: 'parallax-spur', name: 'Parallax Spur', from: [-900, 300, -1700], to: [-5000, 2600, -10300], rings: 6 },
    { id: 'frostline-spur', name: 'Frostline Spur', from: [1700, -100, -900], to: [14300, -1800, -4400], rings: 9 },
  ],
  gates: [
    { id: 'glasswing-verge', name: 'Verge Gate', pos: [19600, -900, 19600], to: 'verge', toGate: 'verge-glasswing' },
    { id: 'glasswing-hush', name: 'Hush Gate', pos: [-26150, 3270, 9800], to: 'hush', toGate: 'hush-glasswing' },
  ],
  planets: [
    { name: 'Rime', pos: [-14000, 4000, -22000], radius: 4200, seed: 91, ...PLANET_STYLES.glacier },
    { name: 'Shard', pos: [20000, -3000, -8000], radius: 1800, seed: 92, ...PLANET_STYLES.europa },
  ],
  fields: [{ name: 'The Glass', pos: [6000, 1000, -14000], radius: 4500, count: 500 }],
  pirates: [{ pos: [9000, -400, 9500], count: 2 }],
  traffic: 0.35,
  hazards: [{ id: 'glasswing-ion-storm', name: 'Ion Storm', kind: 'ion', pos: [-12000, -3000, -8000], radius: 4000 }],
  landmarks: [{ id: 'glasswing-picket', name: 'Institute Picket', kind: 'array', pos: [10000, 5000, 4000], blurb: 'A lattice of Institute dishes listening to the gates. Each one logs a jump a fraction of a second before it happens.' }],
};
