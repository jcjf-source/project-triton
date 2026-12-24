import { LOOKS } from '../look';
import { PLANET_STYLES } from '../planets';
import type { SystemDef } from '../types';

/* An orange sun over an ocean world. The breadbasket of the lanes. */
export const hearth: SystemDef = {
  id: 'hearth',
  name: 'Hearth',
  faction: 'hearth-coop',
  blurb: 'Gold light on a blue ocean world. Farms, fisheries, and freight going everywhere.',
  chart: [28, 44],
  sun: { pos: [70000, 25000, -60000], radius: 8000, color: '#ffc070' },
  nebula: ['#5a3a10', '#3a1d4d'],
  ambient: '#5a5040',
  look: LOOKS.gilded,
  stations: [
    {
      id: 'haymarket',
      name: 'Haymarket',
      bar: 'The Threshing Floor',
      blurb: 'Grain silos the size of towers, a market that never closes, and the best bread in forty systems.',
      pos: [0, 0, 0],
      prices: { rations: 0.55, alloy: 1.35, coolant: 1.2, medicine: 1.1 },
      economy: 'agri',
      rumors: [
        { who: 'Grain factor', text: 'Rations from here feed the Corvane pits, Isolde and half the navy. Cheapest food in the lanes, and still a profit at the far end.' },
        { who: 'Farmer', text: 'Combines need alloy. Bring plate from Corvane and we will trade you a hold of grain for it, near enough.' },
        { who: 'Grandmother', text: 'My son flies the Isolde run. Every time he comes home he calls me by my sister\'s name. Then he laughs and says he knows.' },
      ],
    },
    {
      id: 'tidewater',
      name: 'Tidewater Platform',
      bar: 'The Slack Tide',
      blurb: 'A floating harbour in high orbit over Hearth\'s seas, lifting fish and seawater by the megaton.',
      pos: [-9000, -2500, -14000],
      prices: { rations: 0.8, alloy: 1.3, coolant: 0.75, medicine: 1.15, water: 0.5, fuel: 0.7, machinery: 1.35 },
      economy: 'agri',
      style: 'platform',
      rumors: [
        { who: 'Lift operator', text: 'Seawater goes up, coolant and fuel cells come out. It is not glamorous, but every ship in the lanes needs it.' },
        { who: 'Fisher', text: 'Pirates hide in the Chaff and pick off grain barges. Cooperative pays a bounty, if you can prove it.' },
      ],
    },
  ],
  lanes: [
    { id: 'harvest-road', name: 'Harvest Road', from: [1800, 0, -1200], to: [22000, 700, -14000], rings: 11 },
    { id: 'hearth-isolde-lane', name: 'Isolde Lane', from: [-1200, 100, 1800], to: [-8000, 1200, 24000], rings: 11 },
    { id: 'tide-spur', name: 'Tide Spur', from: [-1500, -100, -1300], to: [-7700, -2200, -12100], rings: 7 },
  ],
  gates: [
    { id: 'hearth-halden', name: 'Halden Gate', pos: [24000, 800, -15200], to: 'halden', toGate: 'halden-hearth' },
    { id: 'hearth-isolde', name: 'Isolde Gate', pos: [-8700, 1300, 26200], to: 'isolde', toGate: 'isolde-hearth' },
  ],
  planets: [
    { name: 'Hearth', pos: [-16000, -7000, -24000], radius: 7500, seed: 61, ...PLANET_STYLES.ocean },
    { name: 'Kindle', pos: [-26000, -2000, -6000], radius: 1300, seed: 62, ...PLANET_STYLES.dune },
  ],
  fields: [{ name: 'The Chaff', pos: [-2072, 1005, 14889], radius: 2500, count: 180 }],
  pirates: [{ pos: [-2836, 1005, 14654], count: 2 }],
  traffic: 0.8,
  landmarks: [{ id: 'hearth-sunfarm', name: 'The Sunfarm', kind: 'array', pos: [12000, 4000, -4000], blurb: 'A square kilometre of mirrors bending extra daylight onto Hearth\'s northern fields.' }],
};
