import { LOOKS } from '../look';
import { PLANET_STYLES } from '../planets';
import type { SystemDef } from '../types';

/*
 * Home. Gates are kept outside Neptune's orbit, so every ship enters Sol at Triton
 * and takes the long Inner Lane sunward. The Directorate says it is about gravity.
 */
export const sol: SystemDef = {
  id: 'sol',
  name: 'Sol',
  faction: 'sol-directorate',
  blurb: 'The home system. The gates are kept out past Triton, every ship clears customs under Neptune, and then it is the long lane in.',
  chart: [30, 8],
  sun: { pos: [-140000, 6000, 160000], radius: 2600, color: '#fff2dc' },
  nebula: ['#0b2a55', '#123c66'],
  ambient: '#2a3448',
  look: LOOKS.abyssal,
  stations: [
    {
      id: 'triton-station',
      name: 'Triton Station',
      bar: 'The Long Dark',
      blurb: 'Directorate customs and a thousand cargo bays, hanging in Neptune\'s blue light. Everyone entering Sol queues here.',
      pos: [0, 0, 0],
      prices: { rations: 1.15, alloy: 1.2, coolant: 0.6, medicine: 1.15, water: 0.55 },
      economy: 'mining',
      style: 'fortress',
      rumors: [
        { who: 'Patrol pilot', text: 'Two raiders sit halfway down the Aurelian Lane, inside Directorate space, and they always know when the patrol changes. Somebody tells them.' },
        { who: 'Customs officer', text: 'Nitrogen ice off Triton makes the best coolant there is. That is the official reason the station is here.' },
        { who: 'Pilot in the queue', text: 'Six hours to clear customs. Twelve if you came through the old gate. Nobody comes through the old gate.' },
        { who: 'Station cleaner', text: 'Every shift we lower the flag on the memorial side. Every shift. Nobody remembers who asked.' },
      ],
    },
    {
      id: 'meridian-ring',
      name: 'Meridian Ring',
      bar: 'Low Earth',
      blurb: 'A city wrapped around the world it left. Old money, new hospitals, and a view people still cry at.',
      pos: [-25000, -1000, 25000],
      prices: { rations: 1.25, alloy: 1.35, coolant: 1.3, medicine: 0.8, luxuries: 0.8 },
      economy: 'medical',
      rumors: [
        { who: 'Doctor', text: 'Earth makes the best medicine in the lanes and charges for it. Out past the gates it is worth three times as much.' },
        { who: 'Archivist', text: 'The Triton files are sealed for a hundred years. That is not unusual. Sealing the names of the crew is.' },
        { who: 'Tourist', text: 'We paid for the Earth view and the whole deck is at the other window, staring at Neptune. Why do the gates have to be all the way out there?' },
      ],
    },
    {
      id: 'tharsis-dock',
      name: 'Tharsis Dock',
      bar: 'The Red Line',
      blurb: 'Mars foundries feeding the Directorate yards. Hot, loud, and proud of it.',
      pos: [-3000, 2000, 23500],
      prices: { rations: 1.35, alloy: 0.6, coolant: 1.25, medicine: 1.2 },
      economy: 'industrial',
      style: 'platform',
      rumors: [
        { who: 'Foundry hand', text: 'We cast the first gate ring here. My grandmother poured it. She said it rang for a week after, with nothing touching it.' },
        { who: 'Union rep', text: 'Alloy from Tharsis goes straight to Triton and out the gates. Haul it, and haul rations back. Mars cannot feed itself.' },
      ],
    },
    {
      id: 'halvorsen-memorial',
      name: 'Halvorsen Memorial',
      bar: 'The Plaque',
      blurb: 'Built over the control bunker of the first gate test. A museum, a monitoring post, and a very quiet bar.',
      pos: [1500, 2600, -9800],
      prices: { rations: 1.4, alloy: 0.75, coolant: 1.1, medicine: 1.15 },
      economy: 'tourism',
      style: 'beacon',
      rumors: [
        { who: 'Curator', text: 'The scrap we sell is from the original rig. Totally inert. Please do not keep it under your pillow.' },
        { who: 'Monitor tech', text: 'The old gate still draws power. A little more every year. Nobody connected it to anything.' },
        { who: 'Visitor', text: 'Forty-one names on the wall. The log says forty went through.' },
      ],
    },
  ],
  lanes: [
    { id: 'inner-lane', name: 'Inner Lane', from: [-1500, 0, 1800], to: [-23000, -900, 22800], rings: 14 },
    { id: 'tharsis-spur', name: 'Tharsis Spur', from: [600, 200, 2000], to: [-2400, 1900, 21800], rings: 9 },
    { id: 'aurelian-lane', name: 'Aurelian Lane', from: [1800, -100, -1200], to: [22000, -1200, -12000], rings: 11 },
    { id: 'memorial-lane', name: 'Memorial Lane', from: [400, 300, -1800], to: [1300, 2300, -8300], rings: 6 },
    { id: 'old-road', name: 'The Old Road', from: [2200, 2700, -11000], to: [4500, 3500, -21000], rings: 6 },
    { id: 'earth-mars-shuttle', name: 'The Shuttle', from: [-23200, -300, 24600], to: [-3800, 1200, 22200], rings: 9 },
  ],
  gates: [
    { id: 'sol-aurelian', name: 'Aurelian Gate', pos: [24000, -1300, -13100], to: 'aurelian', toGate: 'aurelian-sol' },
    { id: 'sol-hush', name: 'Triton Gate', pos: [5000, 3700, -23300], to: 'hush', toGate: 'hush-sol' },
  ],
  planets: [
    { name: 'Neptune', pos: [-18000, -5000, -30000], radius: 9000, seed: 8, ...PLANET_STYLES.neptune },
    { name: 'Triton', pos: [-2500, 1500, -7500], radius: 1600, seed: 31, ...PLANET_STYLES.triton },
    { name: 'Saturn', pos: [38000, 6000, -30000], radius: 7000, seed: 17, ...PLANET_STYLES.saturn },
    { name: 'Jupiter', pos: [40000, -8000, 30000], radius: 8500, seed: 19, ...PLANET_STYLES.jupiter },
    { name: 'Earth', pos: [-30000, -1500, 30000], radius: 3200, seed: 3, ...PLANET_STYLES.earth },
    { name: 'Luna', pos: [-34500, 2000, 25500], radius: 900, seed: 4, ...PLANET_STYLES.moon },
    { name: 'Mars', pos: [-6000, 2500, 26000], radius: 1800, seed: 6, ...PLANET_STYLES.mars },
    { name: 'Venus', pos: [-52000, 1000, 40000], radius: 3000, seed: 2, ...PLANET_STYLES.venus },
    { name: 'Uranus', pos: [62000, -12000, 40000], radius: 5500, seed: 13, ...PLANET_STYLES.uranus },
    { name: 'Proteus', pos: [-30000, 2000, -12000], radius: 600, seed: 33, ...PLANET_STYLES.moon, low: '#3a3836', high: '#6a6662' },
    { name: 'Nereid', pos: [-40000, -9000, -46000], radius: 500, seed: 34, ...PLANET_STYLES.moon },
  ],
  fields: [{ name: 'Kuiper Drift', pos: [16000, 3000, 9000], radius: 3500, count: 260 }],
  pirates: [{ pos: [12000, -600, -6800], count: 2 }],
  traffic: 1,
  hazards: [{ id: 'sol-gate-static', name: 'Gate Static', kind: 'ion', pos: [11000, 4500, -19000], radius: 3000 }],
  landmarks: [
    { id: 'sol-proteus-breakers', name: 'Proteus Breakers', kind: 'wreck', pos: [10000, -2000, 6000], blurb: 'Shipbreakers cutting old hulls into alloy. They will not touch anything that came through the Triton Gate. The yard moved off Proteus when the Directorate cleared Neptune space. The name came with it.' },
    { id: 'sol-triton-taps', name: 'Triton Geyser Taps', kind: 'rig', pos: [-6500, 3500, -4500], blurb: "Coolant rigs straddling Triton's nitrogen geysers, Neptune looming behind them. Every plume leans toward the old gate." },
  ],
};
