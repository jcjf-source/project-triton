import type { PlanetDef } from './types';

/*
 * Planet looks. Spread one into a PlanetDef and add a name, position, radius and seed:
 *
 *   { name: 'Neptune', pos: [...], radius: 9000, seed: 8, ...PLANET_STYLES.neptune }
 *
 * `low` and `high` are the two main surface colours, `air` the colour of the sky seen
 * from orbit. Leave `air` as '' for a world with no atmosphere.
 */

export type PlanetKind = 'rocky' | 'terran' | 'ocean' | 'desert' | 'ice' | 'lava' | 'gas' | 'barren';

export interface RingDef {
  /** Inner and outer edge, in planet radii. */
  inner: number;
  outer: number;
  color: string;
  /** 0..1. How solid the rings look. */
  opacity?: number;
}

type Style = Required<Pick<PlanetDef, 'low' | 'high' | 'air'>> & Partial<PlanetDef>;

export const PLANET_STYLES = {
  // The solar system, roughly as people picture it.
  mercury: { kind: 'barren', low: '#4a4440', high: '#9a928a', air: '' },
  venus: { kind: 'gas', low: '#b08a50', high: '#f0dca8', air: '#f0c880', bands: 0.25, storm: 0 },
  earth: { kind: 'terran', low: '#0c2a5a', high: '#5a7a3a', air: '#7fb4ff', clouds: 0.55, lights: '#ffc070', ice: 0.8 },
  moon: { kind: 'barren', low: '#5a5856', high: '#a8a6a0', air: '' },
  mars: { kind: 'desert', low: '#6a2a14', high: '#c8703a', air: '#d0a080', clouds: 0.05, ice: 0.6 },
  jupiter: { kind: 'gas', low: '#8a5a3a', high: '#ead6b8', air: '#d8c0a0', bands: 1, storm: 0.9 },
  saturn: { kind: 'gas', low: '#a88a5a', high: '#f0e0b8', air: '#e8d8b0', bands: 0.6, storm: 0, rings: { inner: 1.25, outer: 2.3, color: '#d8c8a0', opacity: 0.85 }, tilt: 0.45 },
  uranus: { kind: 'gas', low: '#5ab0c0', high: '#a8e8f0', air: '#a0f0ff', bands: 0.15, storm: 0, rings: { inner: 1.6, outer: 2.0, color: '#6a8088', opacity: 0.3 }, tilt: 1.5 },
  neptune: { kind: 'gas', low: '#0c2a8a', high: '#4a80e8', air: '#3a70ff', bands: 0.5, storm: 0.8, clouds: 0.25, rings: { inner: 1.6, outer: 2.5, color: '#404858', opacity: 0.18 }, tilt: 0.5 },
  /** Nitrogen ice, pink-tan plains, dark geyser streaks, a thin haze. */
  triton: { kind: 'ice', low: '#8a6a60', high: '#e8d8d0', air: '#9ab0d8', streaks: 0.8, ice: 0.6 },
  pluto: { kind: 'ice', low: '#6a3a24', high: '#e8dcc8', air: '#a0b8e0', streaks: 0.2 },
  europa: { kind: 'ice', low: '#8a5a40', high: '#e8e4dc', air: '', streaks: 0.9 },
  titan: { kind: 'gas', low: '#a0701a', high: '#d8a040', air: '#e0a040', bands: 0.1, storm: 0 },
  io: { kind: 'lava', low: '#8a7a20', high: '#e8d860', air: '', lights: '#ff6020' },

  // Further out.
  ocean: { kind: 'ocean', low: '#062a4a', high: '#2a6a5a', air: '#80c8ff', clouds: 0.6, ice: 0.4 },
  garden: { kind: 'terran', low: '#0a3048', high: '#3a6a2a', air: '#8ad0ff', clouds: 0.45, lights: '#ffd090' },
  dune: { kind: 'desert', low: '#7a4a24', high: '#e0b878', air: '#e8c890', clouds: 0.05 },
  inferno: { kind: 'lava', low: '#1a1210', high: '#4a3a30', air: '#ff7040', lights: '#ff5a10' },
  glacier: { kind: 'ice', low: '#5a7a8a', high: '#f0f8ff', air: '#a8d8ff', clouds: 0.2 },
  rust: { kind: 'rocky', low: '#3a2420', high: '#8a5a3a', air: '#b08a70' },
  slate: { kind: 'rocky', low: '#2a2e34', high: '#7a7e84', air: '#8090a8' },
  ash: { kind: 'barren', low: '#1a1816', high: '#5a5650', air: '' },
  emeraldGiant: { kind: 'gas', low: '#0a4a3a', high: '#8ae0a0', air: '#80ffc0', bands: 0.8, storm: 0.5 },
  amethystGiant: { kind: 'gas', low: '#3a1a5a', high: '#c8a0f0', air: '#c080ff', bands: 0.9, storm: 0.6, rings: { inner: 1.4, outer: 2.6, color: '#a090c0', opacity: 0.6 } },
  emberGiant: { kind: 'gas', low: '#5a1a0a', high: '#f09050', air: '#ff9060', bands: 1, storm: 0.7 },
} satisfies Record<string, Style>;
