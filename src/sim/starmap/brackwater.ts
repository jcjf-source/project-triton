import { LOOKS } from '../look';
import { PLANET_STYLES } from '../planets';
import type { SystemDef } from '../types';

/* Green murk, wrecks and no law. Where pirates come home to. */
export const brackwater: SystemDef = {
  id: 'brackwater',
  name: 'Brackwater',
  faction: 'free-captains',
  blurb: 'A sick green haze over a swamp world and a field of wrecks. Pirates drink here; so does everyone else, quietly.',
  chart: [68, 40],
  sun: { pos: [-90000, -20000, 30000], radius: 5000, color: '#d8ff9a' },
  nebula: ['#1d3a10', '#3a0f2a'],
  ambient: '#3a5236',
  look: LOOKS.blight,
  stations: [
    {
      id: 'rook-hollow',
      name: 'Rook Hollow',
      bar: 'No Questions',
      blurb: 'A freighter hull nobody bothered to tow away, then a few more welded on. Prices are fair if you are armed.',
      pos: [0, 0, 0],
      prices: { rations: 1.3, alloy: 1.1, coolant: 0.7, medicine: 1.5 },
      economy: 'frontier',
      style: 'hulk',
      rumors: [
        { who: 'Captain with one eye', text: 'Shoot first in the Wrecks. Anything there that is not shooting at you is a corpse or a lie.' },
        { who: 'Fence', text: 'Coolant falls off Directorate convoys all the time. Gravity is terrible out here.' },
        { who: 'Barge pilot', text: 'There is a ferry that goes out full and comes back empty, and never past a gate you could name. The bits it leaves behind are out there if you scan for them. Did not hear it from me.' },
        { who: 'Deckhand', text: 'We had a crew come back through the Verge gate who swore they had not left yet. Captain spaced their logbook.' },
      ],
    },
    {
      id: 'saltmarsh-still',
      name: 'Saltmarsh Still',
      bar: 'The Still',
      blurb: 'A cooker tucked low under Bracken\'s haze, brewing stims that pass for medicine and sometimes are.',
      pos: [-12000, -1500, -12000],
      prices: { rations: 1.4, alloy: 1.25, coolant: 1.2, medicine: 0.95 },
      economy: 'medical',
      style: 'hulk',
      rumors: [
        { who: 'Cook', text: 'Half of it is real medicine. Saint Brannoc never asks which half.' },
        { who: 'Lookout', text: 'Directorate cutters patrol the Corvane gate some weeks. Some weeks they are buying.' },
      ],
    },
  ],
  lanes: [
    { id: 'brackwater-corvane-lane', name: 'Corvane Run', from: [1800, 0, 1200], to: [20000, 1000, 14000], rings: 11 },
    { id: 'black-drift', name: 'Black Drift', from: [-1800, 0, 1200], to: [-21000, -800, 12000], rings: 11 },
    { id: 'still-spur', name: 'Still Spur', from: [-1400, -100, -1400], to: [-10600, -1300, -10600], rings: 7 },
  ],
  gates: [
    { id: 'brackwater-corvane', name: 'Corvane Gate', pos: [21900, 1100, 15300], to: 'corvane', toGate: 'corvane-brackwater' },
    { id: 'brackwater-verge', name: 'Verge Gate', pos: [-23000, -900, 13100], to: 'verge', toGate: 'verge-brackwater' },
  ],
  planets: [
    { name: 'Bracken', pos: [-8000, -6000, -26000], radius: 6000, seed: 52, ...PLANET_STYLES.ocean, low: '#1f3a1a', high: '#5a6a2a', air: '#9aff7a' },
    { name: 'Tallow', pos: [24000, 8000, -14000], radius: 5500, seed: 53, ...PLANET_STYLES.emeraldGiant },
  ],
  fields: [{ name: 'The Wrecks', pos: [9000, -500, -9000], radius: 3500, count: 380 }],
  pirates: [
    { pos: [9000, -500, -9000], count: 3 },
    { pos: [11000, 600, 7500], count: 3 },
    { pos: [-11000, -500, 6500], count: 3 },
  ],
  traffic: 0.55,
  hazards: [{ id: 'brackwater-miasma', name: 'The Miasma', kind: 'toxic', pos: [7500, -2500, 10500], radius: 3500 }],
  landmarks: [{ id: 'brackwater-leviathan', name: 'The Leviathan', kind: 'wreck', pos: [-4000, 2500, -10000], blurb: 'A Directorate cruiser broken in two. The Free Captains say they did it. The Directorate says it was never here.' }],
};
