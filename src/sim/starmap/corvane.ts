import { LOOKS } from '../look';
import { PLANET_STYLES } from '../planets';
import type { SystemDef } from '../types';

/* A red dwarf and two fat asteroid belts. Mining country. */
export const corvane: SystemDef = {
  id: 'corvane',
  name: 'Corvane',
  faction: 'corvane-guild',
  blurb: 'A red dwarf, a scorched world and more rock than anyone can cut. The Guild owns all of it.',
  chart: [50, 48],
  sun: { pos: [50000, 20000, 70000], radius: 9000, color: '#ff7a4a' },
  nebula: ['#5a1a10', '#7a3f1d'],
  ambient: '#5a3a30',
  look: LOOKS.ember,
  stations: [
    {
      id: 'corvane-deep',
      name: 'Corvane Deep',
      bar: 'The Assay Office',
      blurb: 'Guild hall, ore exchange and infirmary in one hollowed-out rock. Red light comes in through every port.',
      pos: [0, 0, 0],
      prices: { rations: 1.25, coolant: 1.4, medicine: 1.2, ore: 0.6, water: 0.75, alloy: 0.85, machinery: 0.8, electronics: 1.15 },
      economy: 'industrial',
      style: 'rock',
      rumors: [
        { who: 'Guild clerk', text: 'Guild drills and machinery are cheap here because we build them for every pit in the lanes. Alloy comes from Grindstone. Coolant is dear because the sun never lets up.' },
        { who: 'Old cutter', text: 'Found a rock in the Grind last year that was warm inside. Not hot. Warm, like a hand.' },
        { who: 'Medic', text: 'Dust lung, burns, crush injuries. Bring medicine and you can name your price.' },
      ],
    },
    {
      id: 'grindstone',
      name: 'Grindstone',
      bar: 'Last Shift',
      blurb: 'A smelter wedged into the thickest part of the Grind. The rocks around it glow at night.',
      pos: [-9500, 300, -9000],
      prices: { rations: 1.45, alloy: 0.55, coolant: 1.3, medicine: 1.2 },
      economy: 'refinery',
      style: 'yard',
      rumors: [
        { who: 'Smelter', text: 'Brackwater runners come through the far gate for cheap plate. They pay in cash and they do not haggle. Worrying, that.' },
        { who: 'Shift boss', text: 'Do not fly the Grind in cruise. Rocks do not move for anyone.' },
      ],
    },
  ],
  lanes: [
    { id: 'corvane-halden-lane', name: 'Halden Haul', from: [1800, 0, 1500], to: [18000, 600, 16000], rings: 11 },
    { id: 'ash-lane', name: 'Ash Lane', from: [-2000, 100, 600], to: [-24000, 1500, 9000], rings: 12 },
    { id: 'grind-spur', name: 'Grind Spur', from: [-1500, 100, -1500], to: [-8200, 300, -7800], rings: 6 },
  ],
  gates: [
    { id: 'corvane-halden', name: 'Halden Gate', pos: [19700, 650, 17550], to: 'halden', toGate: 'halden-corvane' },
    { id: 'corvane-brackwater', name: 'Brackwater Gate', pos: [-26150, 1650, 9800], to: 'brackwater', toGate: 'brackwater-corvane' },
  ],
  planets: [
    { name: 'Corvane I', pos: [9000, -3000, -20000], radius: 3800, seed: 41, ...PLANET_STYLES.inferno },
    { name: 'Slag', pos: [-22000, 4000, -8000], radius: 1200, seed: 42, ...PLANET_STYLES.rust },
  ],
  fields: [
    { name: 'The Grind', pos: [-9000, 0, -14000], radius: 5000, count: 600 },
    { name: 'Shale Belt', pos: [12000, 800, 8000], radius: 4000, count: 400 },
  ],
  pirates: [
    { pos: [-14000, 600, -13000], count: 2 },
    { pos: [-15000, 900, 5500], count: 2 },
  ],
  traffic: 0.6,
  hazards: [{ id: 'corvane-flare-belt', name: 'Flare Belt', kind: 'radiation', pos: [15500, 4000, 17500], radius: 3500 }],
  landmarks: [{ id: 'corvane-rig-seven', name: 'Rig Seven', kind: 'rig', pos: [6000, -2000, -9000], blurb: 'A Guild drilling rig, shut down mid-shift after the accident. The drill head is still inside the rock.' }],
};
