import { LOOKS } from './look';
import { PLANET_STYLES } from './planets';
import { aurelian } from './starmap/aurelian';
import { brackwater } from './starmap/brackwater';
import { corvane } from './starmap/corvane';
import { glasswing } from './starmap/glasswing';
import { hearth } from './starmap/hearth';
import { hush } from './starmap/hush';
import { isolde } from './starmap/isolde';
import { lammas } from './starmap/lammas';
import { sol } from './starmap/sol';
import { undertow } from './starmap/undertow';
import { windfall } from './starmap/windfall';
import type { StationDef, SystemDef } from './types';

/*
 * Star systems are plain data. Units are roughly metres, compressed the way
 * Freelancer did it: a system is ~40 km across, not 40 AU.
 */
export const SYSTEMS: Record<string, SystemDef> = {
  halden: {
    id: 'halden',
    name: 'Halden',
    faction: 'halden-compact',
    blurb: 'A warm, busy freight hub. Rations from the harbour, plate from the Yard, and gates to three neighbours.',
    chart: [42, 34],
    sun: { pos: [-60000, 14000, -90000], radius: 7000, color: '#ffd9a0' },
    nebula: ['#123a52', '#7a3f1d'],
    ambient: '#42566b',
    look: { ...LOOKS.sol, nebula: { colors: ['#177791', '#854383', '#ffc9a3'], density: 1.22, style: 'wisps', dust: .78, band: .95 } },
    stations: [
      {
        id: 'low-harbor',
        name: 'Low Harbor',
        bar: 'The Long Way Home',
        blurb: 'Freight docks, warm light, and coffee that has been on since the last shift change.',
        pos: [0, 0, 0],
        prices: { rations: 0.7, alloy: 1.25, coolant: 1.1, medicine: 1.0 },
        economy: 'agri',
      },
      {
        id: 'cutters-yard',
        name: "Cutter's Yard",
        bar: 'The Offcut',
        blurb: 'A refinery bolted to the rocks it is eating. Everything hums.',
        pos: [-13000, 600, -13000],
        prices: { rations: 1.3, alloy: 0.65, coolant: 1.2, medicine: 1.25 },
        economy: 'refinery',
        style: 'rock',
      },
      {
        id: 'tam-outpost',
        name: 'Tam Outpost',
        bar: 'The Short Straw',
        blurb: 'A mining camp dug into Tam\'s little moon. Ore goes out, rations come in, and nobody stays longer than their contract.',
        pos: [-27000, 2300, -21500],
        prices: { ore: 0.55, water: 0.8, rations: 1.4 },
        economy: 'mining',
        style: 'rock',
        rumors: [
          { who: 'Shift lead', text: 'Cutter\'s Yard buys every tonne of ore we dig. Haul it the short way, along the Tam Spur, and mind the field.' },
          { who: 'Contract miner', text: 'Fourth contract. Every time I go home through the gate, my sister says I look younger. She means it as a compliment.' },
        ],
      },
    ],
    lanes: [
      { id: 'halden-main', name: 'Halden Main Lane', from: [1400, 200, -1800], to: [1400, 600, -26500], rings: 12 },
      { id: 'yard-spur', name: 'Yard Spur', from: [-1600, 100, -1400], to: [-11600, 500, -11700], rings: 8 },
      { id: 'harvest-run', name: 'Harvest Run', from: [1900, 0, 900], to: [24000, 800, 7000], rings: 11 },
      { id: 'corvane-haul', name: 'Corvane Haul', from: [-1700, -100, 1500], to: [-20000, -1200, 14000], rings: 11 },
      { id: 'tam-spur', name: 'Tam Spur', from: [-14700, 700, -14200], to: [-25300, 2200, -20600], rings: 8 },
    ],
    gates: [
      { id: 'halden-verge', name: 'Verge Gate', pos: [1400, 600, -28800], to: 'verge', toGate: 'verge-halden' },
      { id: 'halden-hearth', name: 'Hearth Gate', pos: [26200, 880, 7600], to: 'hearth', toGate: 'hearth-halden' },
      { id: 'halden-corvane', name: 'Corvane Gate', pos: [-21900, -1300, 15300], to: 'corvane', toGate: 'corvane-halden' },
    ],
    planets: [
      { name: 'Halden Prime', pos: [12500, -5500, -17000], radius: 5200, seed: 11, ...PLANET_STYLES.garden, low: '#0d3865', high: '#859579',
        air: '#70c5ff', clouds: 0.57, ice: 0.53, tilt: 0.44,
        rings: { inner: 1.24, outer: 1.91, color: '#dccdbd', opacity: .8 } },
      { name: 'Tam', pos: [-28900, 2400, -22900], radius: 1500, seed: 5, ...PLANET_STYLES.moon },
    ],
    fields: [{ name: "Cutter's Field", pos: [-14500, 200, -15500], radius: 3800, count: 420 }],
    pirates: [
      { pos: [2600, 500, -15000], count: 2 },
      { pos: [-15500, 300, -17200], count: 2 },
    ],
    traffic: 0.7,
    landmarks: [{ id: 'halden-old-lane', name: 'The Old Lane', kind: 'ring', pos: [8000, -1500, 9000], blurb: 'The first lane ring in Halden, left behind when the lanes were rerouted. It still hums when a ship passes through it.' }],
  },
  verge: {
    id: 'verge',
    name: 'Verge',
    faction: 'verge-free',
    blurb: 'The edge of the old map. A relay, a hospital that stopped moving, and roads out to places nobody charts.',
    chart: [60, 22],
    sun: { pos: [80000, -9000, -70000], radius: 4200, color: '#b9ccff' },
    nebula: ['#2a1d4d', '#0f4a4a'],
    ambient: '#4a4866',
    look: LOOKS.storm,
    stations: [
      {
        id: 'farrow-relay',
        name: 'Farrow Relay',
        bar: 'Dead Reckoning',
        blurb: 'The last light on the map. People here look at the door before they look at you.',
        pos: [0, 0, 0],
        prices: { rations: 1.45, alloy: 1.35, coolant: 0.8, medicine: 1.1 },
        economy: 'research',
        style: 'observatory',
      },
      {
        id: 'saint-brannoc',
        name: 'Saint Brannoc',
        bar: 'The Quiet Ward',
        blurb: 'A hospital ship that stopped moving years ago and never said why.',
        pos: [15500, -900, -9500],
        prices: { rations: 1.2, alloy: 1.15, coolant: 1.35, medicine: 0.6, electronics: 1.05 },
        economy: 'medical',
        style: 'ship',
      },
    ],
    lanes: [
      { id: 'verge-main', name: 'Verge Main Lane', from: [-1500, 0, -1700], to: [-6500, 900, -21500], rings: 10 },
      { id: 'ward-spur', name: 'Ward Spur', from: [1900, -100, -1200], to: [14000, -800, -8600], rings: 7 },
      { id: 'brackwater-road', name: 'Brackwater Road', from: [-1900, 100, 1300], to: [-22000, 1500, 9000], rings: 11 },
      { id: 'glasswing-lane', name: 'Glasswing Lane', from: [1700, -200, 1600], to: [16000, -1500, 20000], rings: 11 },
    ],
    gates: [
      { id: 'verge-halden', name: 'Halden Gate', pos: [-7050, 1000, -23700], to: 'halden', toGate: 'halden-verge' },
      { id: 'verge-brackwater', name: 'Brackwater Gate', pos: [-24150, 1650, 9820], to: 'brackwater', toGate: 'brackwater-verge' },
      { id: 'verge-glasswing', name: 'Glasswing Gate', pos: [17400, -1650, 21800], to: 'glasswing', toGate: 'glasswing-verge' },
    ],
    planets: [
      { name: 'Verge', pos: [6000, -11000, -24000], radius: 7000, seed: 23, kind: 'gas', low: '#241d38', high: '#6f7fa6', air: '#8e86e0', bands: 0.7, storm: 0.5, tilt: 0.2 },
    ],
    fields: [{ name: 'The Litter', pos: [3800, 900, -12500], radius: 3200, count: 320 }],
    pirates: [
      { pos: [-4200, 600, -11500], count: 3 },
      { pos: [3800, 900, -12500], count: 1 },
      // Free Captains waiting on the road home to Brackwater.
      { pos: [-12379, 800, 4029], count: 2 },
    ],
    traffic: 0.4,
    landmarks: [{ id: 'verge-beacon-field', name: 'Beacon Field', kind: 'buoys', pos: [-12000, 3000, -6000], blurb: 'Buoys set out by the first surveyors. Their callsigns belong to ships that never came back to collect them.' }],
  },
  hearth,
  corvane,
  brackwater,
  isolde,
  aurelian,
  sol,
  glasswing,
  hush,
  // Off the chart. See hidden.ts.
  lammas,
  undertow,
  windfall,
};

export const START_STATION = 'low-harbor';

export function findStation(id: string): { system: SystemDef; station: StationDef } | null {
  for (const system of Object.values(SYSTEMS)) {
    const station = system.stations.find((s) => s.id === id);
    if (station) return { system, station };
  }
  return null;
}
