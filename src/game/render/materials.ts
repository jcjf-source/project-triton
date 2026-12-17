import * as THREE from 'three';
import { quality } from './quality';
import { makeRng } from '../../sim/rng';

/*
 * Procedural PBR materials. Textures are generated once in code and shared:
 *
 *   hullMaterial({ color: '#7d8791' })              painted plating with seams, rivets and grime
 *   hullMaterial({ color: '#59636d', bare: true })  bare metal
 *   rockMaterial('#75695c')                         asteroid rock
 *   fitUV(geometry, 24)                             scale a primitive's UVs so one tile is ~24 m
 *
 * Each texture set is: a greyscale detail map (multiplied by the material colour), a normal
 * map, and an ORM map (R occlusion, G roughness, B metalness, the layout three.js reads).
 */

// Eight independent 1024² sets used to cost 128 MiB before the first frame.
// Use finer tiling on small maps and share the underlying alloy across hulls.
const N = quality().tier === 'high' ? 1024 : 512;

interface TexSet { detail: THREE.DataTexture; normal: THREE.DataTexture; orm: THREE.DataTexture }

function tex(data: Uint8Array, srgb: boolean): THREE.DataTexture {
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = quality().tier === 'high' ? 8 : 4;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  // Shared by every material that uses this set; dispose() helpers must leave it alone.
  t.userData.shared = true;
  return t;
}

/** Tileable 2D value noise with `cells` cells across the texture. */
function tileNoise(seed: number, cells: number) {
  const at = (x: number, y: number) => {
    x = ((x % cells) + cells) % cells;
    y = ((y % cells) + cells) % cells;
    let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  return (u: number, v: number) => {
    const x = u * cells, y = v * cells;
    const i = Math.floor(x), j = Math.floor(y);
    let fx = x - i, fy = y - j;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

function fbm2(seed: number, base: number, oct: number) {
  const layers = Array.from({ length: oct }, (_, i) => tileNoise(seed + i * 31, base << i));
  return (u: number, v: number) => {
    let s = 0, a = 0.5, n = 0;
    for (const l of layers) { s += l(u, v) * a; n += a; a *= 0.5; }
    return s / n;
  };
}

/** Box blur that wraps, used for ambient occlusion from the height map. */
function blur(src: Float32Array, r: number): Float32Array {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  const k = 1 / (2 * r + 1);
  for (let y = 0; y < N; y++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += src[y * N + ((i + N) % N)];
    for (let x = 0; x < N; x++) {
      tmp[y * N + x] = s * k;
      s += src[y * N + ((x + r + 1) % N)] - src[y * N + ((x - r + N) % N)];
    }
  }
  for (let x = 0; x < N; x++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += tmp[((i + N) % N) * N + x];
    for (let y = 0; y < N; y++) {
      out[y * N + x] = s * k;
      s += tmp[((y + r + 1) % N) * N + x] - tmp[((y - r + N) % N) * N + x];
    }
  }
  return out;
}

function normalFrom(h: Float32Array, strength: number): Uint8Array {
  const out = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const l = h[y * N + ((x - 1 + N) % N)], r = h[y * N + ((x + 1) % N)];
      const d = h[((y - 1 + N) % N) * N + x], u = h[((y + 1) % N) * N + x];
      const nx = (l - r) * strength, ny = (d - u) * strength;
      const inv = 1 / Math.hypot(nx, ny, 1);
      const o = (y * N + x) * 4;
      out[o] = (nx * inv * 0.5 + 0.5) * 255;
      out[o + 1] = (ny * inv * 0.5 + 0.5) * 255;
      out[o + 2] = (inv * 0.5 + 0.5) * 255;
      out[o + 3] = 255;
    }
  }
  return out;
}

const panelCache = new Map<number, TexSet>();

/** Hull plating: recursive panels with grooved seams, rivets, vents and grime. */
function panels(seed: number): TexSet {
  const hit = panelCache.get(seed);
  if (hit) return hit;
  const rnd = makeRng(seed);
  const h = new Float32Array(N * N);
  const id = new Float32Array(N * N);   // per-panel random value
  const vent = new Uint8Array(N * N);
  const fill = (x0: number, y0: number, w: number, hh: number, f: (x: number, y: number) => void) => {
    for (let y = y0; y < y0 + hh; y++) for (let x = x0; x < x0 + w; x++) f(x & (N - 1), y & (N - 1));
  };
  const panel = (x0: number, y0: number, w: number, hh: number) => {
    const lvl = rnd() * 0.25;
    const pid = rnd();
    const bev = 3;
    fill(x0, y0, w, hh, (x, y) => {
      const ex = Math.min(x - x0, x0 + w - 1 - x), ey = Math.min(y - y0, y0 + hh - 1 - y);
      const e = Math.min(ex, ey);
      h[y * N + x] = e < 1 ? -0.6 : e < bev ? lvl * (e / bev) - 0.2 * (1 - e / bev) : lvl;
      id[y * N + x] = pid;
    });
    // Rivets along the long edges of big panels.
    if (w > 80 && rnd() < 0.6) {
      for (let x = x0 + 10; x < x0 + w - 8; x += 14) {
        for (const y of [y0 + 7, y0 + hh - 8]) {
          for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
            const r = Math.hypot(dx, dy);
            if (r <= 2) h[((y + dy) & (N - 1)) * N + ((x + dx) & (N - 1))] = lvl + 0.25 * (1 - r / 2.2);
          }
        }
      }
    }
    // Vents or a raised hatch on some panels.
    if (w > 60 && hh > 60) {
      const roll = rnd();
      if (roll < 0.2) {
        const vx = x0 + Math.floor(w * 0.2), vw = Math.floor(w * 0.6), vy = y0 + Math.floor(hh * 0.3), vh = Math.floor(hh * 0.4);
        fill(vx, vy, vw, vh, (x, y) => {
          const k = (y - vy) % 8;
          h[y * N + x] = lvl - (k < 4 ? 0.35 : 0.05);
          vent[y * N + x] = 1;
        });
      } else if (roll < 0.4) {
        const m = 10;
        fill(x0 + m, y0 + m, w - 2 * m, hh - 2 * m, (x, y) => {
          const e = Math.min(x - x0 - m, x0 + w - m - 1 - x, y - y0 - m, y0 + hh - m - 1 - y);
          h[y * N + x] = lvl + (e < 2 ? 0.05 * e : 0.12);
        });
      }
    }
  };
  const split = (x: number, y: number, w: number, hh: number, depth: number) => {
    if (depth > 6 || (w < 70 && hh < 70) || (depth > 2 && rnd() < 0.22)) return panel(x, y, w, hh);
    const vertical = w > hh ? rnd() < 0.8 : rnd() < 0.2;
    const len = vertical ? w : hh;
    const at = Math.round((len * (0.3 + rnd() * 0.4)) / 8) * 8;
    if (vertical) { split(x, y, at, hh, depth + 1); split(x + at, y, w - at, hh, depth + 1); }
    else { split(x, y, w, at, depth + 1); split(x, y + at, w, hh - at, depth + 1); }
  };
  split(0, 0, N, N, 0);

  const ao = blur(h, 6);
  const grime = fbm2(seed + 5, 4, 5);
  const fine = fbm2(seed + 9, 64, 3);
  const streak = fbm2(seed + 13, 16, 3);
  const detail = new Uint8Array(N * N * 4), orm = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x, o = i * 4, u = x / N, v = y / N;
      const occ = Math.min(1, Math.max(0.25, 1 + (h[i] - ao[i]) * 1.6));
      const g = grime(u, v), f = fine(u, v);
      // Streaks run "down" the texture, like years of exhaust and coolant.
      const s = streak(u * 0.25, v * 4);
      let tone = 0.9 + id[i] * 0.12 - Math.max(0, g - 0.55) * 0.6 - Math.max(0, s - 0.6) * 0.5 + (f - 0.5) * 0.08;
      if (vent[i]) tone *= 0.45;
      tone *= 0.65 + 0.35 * occ;
      const c = Math.max(0, Math.min(255, tone * 255));
      detail.set([c, c, c, 255], o);
      const rough = 0.32 + id[i] * 0.22 + Math.max(0, g - 0.5) * 0.5 + (f - 0.5) * 0.1 + (h[i] < -0.3 ? 0.25 : 0);
      orm.set([occ * 255, Math.min(1, rough) * 255, 255, 255], o);
    }
  }
  const set = { detail: tex(detail, true), normal: tex(normalFrom(h, 6), false), orm: tex(orm, false) };
  panelCache.set(seed, set);
  return set;
}

let rockSet: TexSet | null = null;

function rock(): TexSet {
  if (rockSet) return rockSet;
  const big = fbm2(71, 8, 6), small = fbm2(91, 64, 3);
  const h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N;
    const b = big(u, v);
    // Sharp ridges from folded noise.
    h[y * N + x] = Math.abs(b - 0.5) * -1.6 + small(u, v) * 0.35;
  }
  // A scatter of small craters.
  const rnd = makeRng(5);
  for (let k = 0; k < 90; k++) {
    const cx = rnd() * N, cy = rnd() * N, r = 6 + Math.pow(rnd(), 3) * 60;
    for (let dy = -r * 1.4; dy <= r * 1.4; dy++) for (let dx = -r * 1.4; dx <= r * 1.4; dx++) {
      const d = Math.hypot(dx, dy) / r;
      if (d > 1.4) continue;
      const i = (((cy + dy) | 0) & (N - 1)) * N + (((cx + dx) | 0) & (N - 1));
      h[i] += d < 1 ? (d * d - 1) * 0.5 : 0.15 * Math.exp(-(((d - 1) * 6) ** 2));
    }
  }
  const ao = blur(h, 8);
  const detail = new Uint8Array(N * N * 4), orm = new Uint8Array(N * N * 4);
  const tint = fbm2(17, 4, 4);
  for (let i = 0; i < N * N; i++) {
    const occ = Math.min(1, Math.max(0.3, 1 + (h[i] - ao[i]) * 1.2));
    const t = (0.7 + tint((i % N) / N, Math.floor(i / N) / N) * 0.5) * (0.6 + 0.4 * occ);
    const c = Math.min(255, t * 255);
    detail.set([c, c, c, 255], i * 4);
    orm.set([occ * 255, 235, 10, 255], i * 4);
  }
  return (rockSet = { detail: tex(detail, true), normal: tex(normalFrom(h, 3), false), orm: tex(orm, false) });
}

export interface HullOptions {
  color: THREE.ColorRepresentation;
  /** Bare metal instead of paint. */
  bare?: boolean;
  /** Pattern variant. */
  seed?: number;
  emissive?: THREE.ColorRepresentation;
  emissiveMap?: THREE.Texture;
  emissiveIntensity?: number;
  flatShading?: boolean;
}

export function hullMaterial(o: HullOptions): THREE.MeshPhysicalMaterial {
  const t = panels(o.bare ? 3 : 1 + ((o.seed ?? 1) % 2));
  return new THREE.MeshPhysicalMaterial({
    color: o.color,
    map: t.detail,
    normalMap: t.normal,
    normalScale: new THREE.Vector2(1, 1),
    aoMap: t.orm,
    aoMapIntensity: 0.8,
    roughnessMap: t.orm,
    metalnessMap: t.orm,
    roughness: o.bare ? 0.8 : 1,
    metalness: o.bare ? 0.7 : 0.2,
    clearcoat: o.bare ? 0 : 0.35,
    clearcoatRoughness: 0.35,
    emissive: o.emissive ?? '#000000',
    emissiveMap: o.emissiveMap ?? null,
    emissiveIntensity: o.emissiveIntensity ?? 1,
    flatShading: o.flatShading ?? false,
  });
}

export function rockMaterial(color: THREE.ColorRepresentation): THREE.MeshStandardMaterial {
  const t = rock();
  return new THREE.MeshStandardMaterial({
    color,
    map: t.detail,
    normalMap: t.normal,
    aoMap: t.orm,
    roughnessMap: t.orm,
    metalnessMap: t.orm,
    roughness: 1,
    metalness: 1,
  });
}

/** Scales the UVs of a three.js primitive so one texture tile covers about `tile` metres. */
export function fitUV<G extends THREE.BufferGeometry>(geo: G, tile = 24): G {
  const p = (geo as unknown as { parameters: Record<string, number> }).parameters ?? {};
  let su = 1, sv = 1;
  switch (geo.type) {
    case 'CylinderGeometry':
      su = (Math.PI * (p.radiusTop + p.radiusBottom)) / tile;
      sv = p.height / tile;
      break;
    case 'TorusGeometry':
      su = (Math.PI * 2 * p.radius) / tile;
      sv = (Math.PI * 2 * p.tube) / tile;
      break;
    case 'BoxGeometry':
      su = sv = Math.max(p.width, p.height, p.depth) / tile;
      break;
    case 'SphereGeometry':
      su = (Math.PI * 2 * p.radius) / tile;
      sv = (Math.PI * p.radius) / tile;
      break;
    default: {
      geo.computeBoundingSphere();
      su = sv = (geo.boundingSphere!.radius * 2) / tile;
    }
  }
  su = Math.max(1, Math.round(su));
  sv = Math.max(1, Math.round(sv));
  const uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return geo;
}
