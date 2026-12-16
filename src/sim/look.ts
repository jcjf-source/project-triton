/*
 * How a star system looks: sky, haze, light and colour grade. Plain data, no three.js,
 * so systems.ts can set it and tests can check it.
 *
 * Every field is optional on a SystemDef. Anything left out is worked out from the
 * system's existing `nebula`, `sun` and `ambient` colours, so old systems still look right.
 *
 *   look: LOOKS.emerald                      // a ready-made preset
 *   look: { ...LOOKS.ember, exposure: 1.3 }  // a preset with one change
 */

export type NebulaStyle = 'wisps' | 'clouds' | 'veil' | 'sparse';

export interface SystemLook {
  nebula: {
    /** Three colours: main glow, secondary glow, and the hot cores. */
    colors: [string, string, string];
    /** 0 = clear sky, 1 = normal, 2 = thick. */
    density: number;
    style: NebulaStyle;
    /** How much dark dust cuts through the glow, 0..1. */
    dust: number;
    /** Brightness of the galactic band, 0..1. */
    band: number;
  };
  /** Point stars drawn over the sky. */
  stars: { count: number; brightness: number };
  /** Haze that fills the system and glows where it faces the sun. Density is per km. */
  haze: { color: string; density: number; glow: number };
  /** Strength of the light shafts around the sun, 0..2. */
  rays: number;
  /** Lens flare strength, 0..2. */
  flare: number;
  /** Size of the sun's corona, in sun radii. */
  corona: number;
  exposure: number;
  bloom: number;
  grade: {
    /** Multiplied into the final image. White leaves it alone. */
    tint: string;
    saturation: number;
    contrast: number;
    /** Colour pushed into the shadows. Black leaves it alone. */
    shadows: string;
  };
  /** Colour of the specks that stream past at speed. */
  dust: string;
}

export type LookOverrides = {
  [K in keyof SystemLook]?: SystemLook[K] extends Record<string, unknown> ? Partial<SystemLook[K]> : SystemLook[K];
};

/** Ready-made looks. Mix freely: `{ ...LOOKS.veil, grade: LOOKS.ember.grade }`. */
export const LOOKS = {
  /** A yellow sun, a faint Milky Way, little haze. Home. */
  sol: {
    nebula: { colors: ['#1a2238', '#3a2a40', '#9fb6ff'], density: 0.35, style: 'sparse', dust: 0.6, band: 1 },
    stars: { count: 6000, brightness: 1.1 },
    haze: { color: '#8aa0c0', density: 0.004, glow: 0.4 },
    rays: 0.8,
    flare: 1,
    grade: { tint: '#ffffff', saturation: 1.02, contrast: 1.05, shadows: '#05070c' },
  },
  /** Cold, deep blue, a long way from the sun. Neptune and Triton. */
  abyssal: {
    nebula: { colors: ['#0b2a55', '#1a4a7a', '#7fd6ff'], density: 1.0, style: 'veil', dust: 0.45, band: 0.8 },
    haze: { color: '#3f7bd0', density: 0.006, glow: 0.6 },
    rays: 0.5,
    flare: 0.6,
    corona: 3,
    exposure: 1.15,
    grade: { tint: '#dde9ff', saturation: 1.05, contrast: 1.08, shadows: '#020814' },
  },
  /** Green-gold wisps over a working system. */
  emerald: {
    nebula: { colors: ['#0f4a3a', '#5a6a1c', '#b8ffcf'], density: 1.2, style: 'wisps', dust: 0.7, band: 0.4 },
    haze: { color: '#5fbf90', density: 0.018, glow: 1.0 },
    rays: 1.1,
    grade: { tint: '#f0fff4', saturation: 1.1, contrast: 1.04, shadows: '#020c08' },
  },
  /** Red dust under a tired orange sun. */
  ember: {
    nebula: { colors: ['#5a1a10', '#7a3f1d', '#ffb070'], density: 1.1, style: 'clouds', dust: 0.9, band: 0.3 },
    haze: { color: '#c06a3a', density: 0.03, glow: 1.3 },
    rays: 1.5,
    flare: 1.2,
    corona: 5,
    grade: { tint: '#fff0e0', saturation: 1.1, contrast: 1.1, shadows: '#0c0402' },
    dust: '#d8a080',
  },
  /** A hard blue-white star burning through violet veils. */
  azure: {
    nebula: { colors: ['#2a1d6d', '#0f4a7a', '#d0e4ff'], density: 1.3, style: 'veil', dust: 0.4, band: 0.6 },
    haze: { color: '#7a90ff', density: 0.012, glow: 1.2 },
    rays: 1.3,
    flare: 1.5,
    corona: 6,
    exposure: 0.9,
    bloom: 1.3,
    grade: { tint: '#eef2ff', saturation: 1.05, contrast: 1.1, shadows: '#04040e' },
  },
  /** Thick magenta storm clouds. Hard to see far. */
  storm: {
    nebula: { colors: ['#5a1050', '#2a1d6d', '#ff8ae0'], density: 1.9, style: 'clouds', dust: 0.6, band: 0.2 },
    haze: { color: '#a050a0', density: 0.05, glow: 1.6 },
    rays: 1.8,
    exposure: 1.1,
    bloom: 1.25,
    grade: { tint: '#ffeefa', saturation: 1.15, contrast: 1.06, shadows: '#0c020a' },
    dust: '#e0a0d0',
  },
  /** Almost nothing out here. A dim sun and a black sky. */
  void: {
    nebula: { colors: ['#0a0a12', '#14101c', '#5a5a80'], density: 0.12, style: 'sparse', dust: 0.9, band: 0.15 },
    stars: { count: 2000, brightness: 0.7 },
    haze: { color: '#303040', density: 0.002, glow: 0.2 },
    rays: 0.4,
    flare: 0.5,
    exposure: 1.25,
    grade: { tint: '#e8e8f0', saturation: 0.75, contrast: 1.15, shadows: '#000000' },
  },
  /** Gold light through amber clouds. Rich, warm, busy. */
  gilded: {
    nebula: { colors: ['#5a3a10', '#3a1d4d', '#ffe0a0'], density: 1.0, style: 'wisps', dust: 0.5, band: 0.5 },
    haze: { color: '#d0a050', density: 0.015, glow: 1.1 },
    rays: 1.2,
    flare: 1.1,
    grade: { tint: '#fff6e8', saturation: 1.08, contrast: 1.05, shadows: '#0a0602' },
  },
  /** Teal ice and pale light. Clean and cold. */
  frost: {
    nebula: { colors: ['#0f4a4a', '#2a3a5a', '#c0fff8'], density: 0.8, style: 'veil', dust: 0.3, band: 0.8 },
    haze: { color: '#80d0d0', density: 0.01, glow: 0.8 },
    rays: 0.9,
    grade: { tint: '#eefcff', saturation: 0.95, contrast: 1.05, shadows: '#020a0c' },
    dust: '#c0e8f0',
  },
  /** Something is wrong here. Sick green light, dark lanes, a sky that looks bruised. */
  blight: {
    nebula: { colors: ['#1d3a10', '#3a0f2a', '#c8ff60'], density: 1.4, style: 'clouds', dust: 1, band: 0 },
    haze: { color: '#6a8a30', density: 0.035, glow: 1.4 },
    rays: 1.6,
    flare: 0.8,
    exposure: 0.95,
    grade: { tint: '#f4ffe0', saturation: 0.85, contrast: 1.2, shadows: '#060a00' },
    dust: '#a0c080',
  },
} satisfies Record<string, LookOverrides>;

export interface LookSource {
  nebula: [string, string];
  sun: { color: string };
  look?: LookOverrides;
}

/** Fills in every field of a system's look. */
export function resolveLook(def: LookSource): SystemLook {
  const o = def.look ?? {};
  const base: SystemLook = {
    nebula: { colors: [def.nebula[0], def.nebula[1], def.sun.color], density: 1, style: 'wisps', dust: 0.6, band: 0.5 },
    stars: { count: 4200, brightness: 1 },
    haze: { color: def.nebula[0], density: 0.01, glow: 0.8 },
    rays: 1,
    flare: 1,
    corona: 4,
    exposure: 1,
    bloom: 1,
    grade: { tint: '#ffffff', saturation: 1, contrast: 1.04, shadows: '#000000' },
    dust: '#9fb4c4',
  };
  return {
    ...base,
    ...o,
    nebula: { ...base.nebula, ...o.nebula },
    stars: { ...base.stars, ...o.stars },
    haze: { ...base.haze, ...o.haze },
    grade: { ...base.grade, ...o.grade },
  } as SystemLook;
}
