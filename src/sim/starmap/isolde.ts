import { LOOKS } from '../look';
import { PLANET_STYLES } from '../planets';
import type { SystemDef } from '../types';

/* Two suns, a ringed giant and a lot of money. Home of the gate franchise. */
export const isolde: SystemDef = {
  id: 'isolde',
  name: 'Isolde',
  faction: 'isolde-combine',
  blurb: 'A blue star and its orange companion over a ringed violet giant. The gate franchise is headquartered here.',
  chart: [16, 32],
  sun: { pos: [-70000, 30000, -80000], radius: 6500, color: '#cfe0ff' },
  companion: { pos: [-40000, 10000, -110000], radius: 3000, color: '#ffb060' },
  nebula: ['#0f4a3a', '#5a6a1c'],
  ambient: '#4a5070',
  look: LOOKS.emerald,
  stations: [
    {
      id: 'concord-spire',
      name: 'Concord Spire',
      bar: 'The Mezzanine',
      blurb: 'Glass, marble and quiet carpets. The Combine\'s tower, where gate tolls turn into money.',
      pos: [0, 0, 0],
      prices: { rations: 1.35, alloy: 1.2, coolant: 1.15, medicine: 0.75, luxuries: 0.95 },
      economy: 'capital',
      style: 'spire',
      rumors: [
        { who: 'Actuary', text: 'Gate insurance is the most profitable policy we write. Ships never go missing in a gate. Officially.' },
        { who: 'Junior partner', text: 'There is a floor in the Spire with no button in the lift. It is the gate records department.' },
        { who: 'Concierge', text: 'Our clinic exports medicine to the frontier at a very generous margin. For us.' },
      ],
    },
    {
      id: 'vellum-gardens',
      name: 'Vellum Gardens',
      bar: 'The Orangery',
      blurb: 'Orbital estates over a garden world, growing food for people who never ask what it costs.',
      pos: [-17000, 2000, -8500],
      prices: { rations: 0.7, alloy: 1.3, coolant: 1.35, medicine: 1.15 },
      economy: 'agri',
      rumors: [
        { who: 'Gardener', text: 'Two suns means two shadows. You stop noticing. Then one day you see three.' },
        { who: 'Heiress', text: 'Father bought the Triton salvage rights before I was born. He says it is the best investment he never made.' },
      ],
    },
    {
      id: 'ringside',
      name: 'Ringside',
      bar: 'The Promenade',
      blurb: 'A resort parked just outside Isolde\'s rings, so the guests can watch them turn. Rooms by the night, views by the minute.',
      pos: [5000, 2000, -6000],
      prices: { luxuries: 0.6, rations: 1.3, medicine: 1.2 },
      economy: 'tourism',
      rumors: [
        { who: 'Croupier', text: 'Luxuries are cheap here because the guests leave half of them behind. Take a hold to Corvane and the miners will weep.' },
        { who: 'Retired captain', text: 'I took the gates for forty years and never lost a ship. I lost a week, once. Nobody believes me about the week.' },
      ],
    },
  ],
  lanes: [
    { id: 'isolde-hearth-lane', name: 'Hearth Lane', from: [-1500, 0, 1700], to: [-16000, -1000, 20000], rings: 11 },
    { id: 'isolde-aurelian-lane', name: 'Aurelian Lane', from: [1700, 0, 1400], to: [24000, 1500, 14000], rings: 12 },
    { id: 'vellum-spur', name: 'Vellum Spur', from: [-1800, 100, -600], to: [-15000, 1800, -7600], rings: 8 },
    { id: 'ringside-spur', name: 'Ringside Spur', from: [1200, 200, -1400], to: [4000, 1700, -4500], rings: 5 },
  ],
  gates: [
    { id: 'isolde-hearth', name: 'Hearth Gate', pos: [-17400, -1100, 21800], to: 'hearth', toGate: 'hearth-isolde' },
    { id: 'isolde-aurelian', name: 'Aurelian Gate', pos: [26000, 1600, 15100], to: 'aurelian', toGate: 'aurelian-isolde' },
  ],
  planets: [
    { name: 'Isolde', pos: [18000, -6000, -30000], radius: 10000, seed: 81, ...PLANET_STYLES.amethystGiant, tilt: 0.3 },
    { name: 'Vellum', pos: [-22000, 3000, -12000], radius: 3000, seed: 82, ...PLANET_STYLES.garden },
  ],
  fields: [],
  pirates: [{ pos: [12000, 800, 7500], count: 2 }],
  traffic: 0.9,
  landmarks: [
    { id: 'isolde-concord-mirror', name: 'Concord Mirror', kind: 'array', pos: [-4000, 7000, 14000], blurb: 'The Combine\'s orbital mirror, aimed so the Spire is never in shadow. It cost more than most systems.' },
    { id: 'isolde-toll-arch', name: 'The Toll Arch', kind: 'ring', pos: [-11000, -2500, 13500], blurb: 'A gilded Combine toll ring beside the Hearth Lane. It bills every passing hull by the gram, and has never once refunded a gram.' },
  ],
};
