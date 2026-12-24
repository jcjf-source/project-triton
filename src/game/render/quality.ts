/**
 * Graphics quality tiers. Picked once at start-up:
 *   1. `?quality=low|medium|high` in the URL (also saved for next time),
 *   2. a tier saved earlier in localStorage,
 *   3. otherwise a guess from the GPU: software renderers get low, laptop/mobile GPUs medium.
 * `?quality=auto` clears a saved choice.
 */
export type Tier = 'low' | 'medium' | 'high';

export interface Quality {
  tier: Tier;
  /** Cap on devicePixelRatio for the main canvas. */
  pixelRatio: number;
  /** MSAA samples on the HDR target. */
  msaa: number;
  /** Sun shadow map edge, texels. */
  shadowMap: number;
  /** Ray-march steps through an atmosphere, and towards the sun from each step. */
  atmoSteps: number;
  atmoLight: number;
  /** 1: big planets get 2048 maps and dense spheres. 0: 1024 maps, lighter spheres. */
  planets: number;
  /** Edge of the star cubemap. */
  skySize: number;
  /** Lowest dynamic render scale. */
  minScale: number;
}

export const TIERS: Record<Tier, Quality> = {
  high: { tier: 'high', pixelRatio: 1.5, msaa: 4, shadowMap: 2048, atmoSteps: 16, atmoLight: 6, planets: 1, skySize: 1024, minScale: 0.6 },
  medium: { tier: 'medium', pixelRatio: 1.25, msaa: 2, shadowMap: 1024, atmoSteps: 10, atmoLight: 4, planets: 0, skySize: 768, minScale: 0.6 },
  low: { tier: 'low', pixelRatio: 1, msaa: 0, shadowMap: 512, atmoSteps: 6, atmoLight: 3, planets: 0, skySize: 512, minScale: 0.5 },
};

const KEY = 'triton.quality';
const isTier = (s: string | null | undefined): s is Tier => s === 'low' || s === 'medium' || s === 'high';

/** Guess a tier from the GPU's name. Pure, for tests. */
export function guessTier(gpu: string, mobile = false): Tier {
  const g = gpu.toLowerCase();
  if (/swiftshader|llvmpipe|softpipe|software|microsoft basic/.test(g)) return 'low';
  // Phones: tiled GPUs pay a full-screen resolve for MSAA and are fill-rate bound, so they get low,
  // which keeps every effect but drops MSAA (edge smoothing takes over) and renders at 1x.
  if (mobile || /mali|adreno|powervr/.test(g)) return 'low';
  if (/apple gpu|intel/.test(g)) return 'medium';
  return 'high';
}

/** Resolve the tier from the URL, then storage, then the GPU. Pure apart from what it's handed. */
export function pickTier(search: string, store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null, gpu: () => string, mobile = false): Tier {
  const asked = new URLSearchParams(search).get('quality');
  if (isTier(asked)) {
    try { store?.setItem(KEY, asked); } catch { /* storage blocked */ }
    return asked;
  }
  try {
    if (asked === 'auto') store?.removeItem(KEY);
    else {
      const saved = store?.getItem(KEY);
      if (isTier(saved)) return saved;
    }
  } catch { /* storage blocked */ }
  return guessTier(gpu(), mobile);
}

function gpuName(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'software';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return '';
  }
}

type ActiveQuality = Quality & { choice: Tier | 'auto' };
let current: ActiveQuality | null = null;

/** The quality settings for this run. */
export function quality(): ActiveQuality {
  if (!current) {
    let store: Storage | null = null;
    try { store = localStorage; } catch { /* private mode */ }
    const mobile = typeof navigator !== 'undefined' && (/Android|iPhone|iPad|Mobile/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)));
    // The GPU is only queried when neither a URL nor a saved tier wins.
    let automatic = false;
    const tier = typeof location === 'undefined' ? 'high' : pickTier(location.search, store, () => {
      automatic = true;
      return gpuName();
    }, mobile);
    current = { ...TIERS[tier], choice: automatic ? 'auto' : tier };
  }
  return current;
}

/** WebGL 2 guarantees sampling half floats but rendering into them is optional. */
export function supportsHDR(renderer: import('three').WebGLRenderer): boolean {
  return renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
}
