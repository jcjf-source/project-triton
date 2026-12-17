import { quality as gfx } from './quality';
import * as THREE from 'three';
import type { PlanetKind } from '../../sim/planets';
import type { PlanetDef } from '../../sim/types';
import { RAY_SPHERE, SIMPLEX } from './glsl';

/*
 * Planets are baked once on the GPU into equirectangular maps (albedo + roughness,
 * object-space normal + emission), then drawn with a normal MeshStandardMaterial, so
 * they get the same PBR lighting and reflections as everything else. On top of that:
 * a ray-marched atmosphere, a cloud shell, rings that shadow the planet and are
 * shadowed by it, and city lights that only show on the night side.
 */

const KINDS: PlanetKind[] = ['rocky', 'terran', 'ocean', 'desert', 'ice', 'lava', 'gas', 'barren'];

const BAKE_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

const BAKE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform int kind, mode;
uniform vec3 low, high;
uniform float seed, ice, bands, storm, streaks, lights, cloudCover, texel;
${SIMPLEX}
const float PI = 3.14159265;

vec3 dirOf(vec2 uv){
  float phi = uv.x*2.*PI, th = (1. - uv.y)*PI;
  return vec3(-cos(phi)*sin(th), cos(th), sin(phi)*sin(th));
}

float crater(vec3 p){
  // Bowl-shaped craters with raised rims, from a 3D cell pattern.
  vec3 i = floor(p), f = fract(p);
  float h = 0.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 c = vec3(x, y, z);
    vec3 o = hash33(i + c);
    float r = .25 + .3*o.x;
    float d = length(c + o*.8 - f)/r;
    if (d < 1.4) h += (d < 1. ? (d*d - 1.)*.8 : 0.) + .25*exp(-pow((d - 1.)*5., 2.));
  }
  return h;
}

// Everything about the surface at one point on the unit sphere.
struct Surf { vec3 albedo; float rough; float h; float glow; };

Surf surface(vec3 d){
  vec3 p = d*1.6 + seed*1.37;
  float lat = abs(d.y);
  Surf s; s.rough = .9; s.glow = 0.; s.h = 0.;

  if (kind == 6) { // gas giant
    vec3 q = p*vec3(1., 1., 1.);
    float warp = fbm(q*vec3(2., 9., 2.), 5);
    vec3 eddy = vec3(fbm(q*3. + 2., 4), 0., fbm(q*3. + 7., 4));
    float y = d.y + warp*.035*(1.2 - bands*.5) + fbm(q*vec3(.6, 3., .6) + eddy*.6, 5)*.05;
    float b = sin(y*(14. + bands*22.)) *.5 + sin(y*(37. + bands*31.) + 1.3)*.3 + sin(y*7.)*.4;
    float t = clamp(.5 + .5*b*bands + .25*fbm(q*vec3(4., 20., 4.), 5), 0., 1.);
    // Turbulent edges between bands.
    float edge = fbm(q*vec3(6., 2., 6.) + vec3(warp*3.), 6);
    t = clamp(t + edge*.18*bands, 0., 1.);
    vec3 c = mix(low, high, t);
    c *= .9 + .2*fbm(q*vec3(10., 40., 10.), 4);
    // The great storm, in a band south of the equator.
    if (storm > 0.) {
      vec3 sc = normalize(vec3(.6, -.36, .7));
      vec3 e1 = normalize(cross(vec3(0., 1., 0.), sc)), e2 = cross(sc, e1);
      vec2 l = vec2(dot(d - sc, e1)/(.17*storm), dot(d - sc, e2)/(.09*storm));
      float r = length(l);
      float a = atan(l.y, l.x) + 3.*exp(-r*1.5);
      float swirl = fbm(vec3(cos(a)*r*3., sin(a)*r*3., seed), 5);
      float m = smoothstep(1.15, .6, r);
      // A dark oval with a swirling core and a bright collar of high cloud.
      vec3 stormC = mix(low*.5, mix(low, high, .5)*1.05, .25 + .5*swirl);
      c = mix(c, stormC, m*.92);
      c = mix(c, high*1.25, smoothstep(.22, 0., abs(r - 1.05))*.6*storm);
    }
    s.albedo = c; s.rough = 1.; return s;
  }

  if (kind == 7) { // barren, cratered
    float c = crater(p*3.) * .5 + crater(p*7.) * .3 + crater(p*17.) * .15;
    float n = fbm(p*3., 7);
    s.h = c*.6 + n*.35;
    float maria = smoothstep(.1, -.2, fbm(p*.9 + 3., 4));
    s.albedo = mix(high, low, clamp(maria*.8 + (.5 - .5*n)*.4, 0., 1.));
    s.albedo *= .85 + .3*fbm(p*25., 3);
    s.rough = .95; return s;
  }

  if (kind == 4) { // ice
    float n = fbm(p*2., 7);
    float cracks = pow(ridged(p*3.5, 5), 3.);
    s.h = n*.4 + cracks*.5 + .25*crater(p*5.);
    vec3 c = mix(low, high, smoothstep(-.4, .5, n + .3));
    c = mix(c, low*.7, cracks*.6);
    // A big bright polar cap of nitrogen frost, faintly pink, over the southern hemisphere.
    float cap = smoothstep(.05, .45, -d.y + n*.25)*ice;
    c = mix(c, mix(high, vec3(1., .9, .88), .35)*1.08, cap);
    // Dark streaks blown downwind from geysers across the cap, Triton-style.
    float st = fbm(vec3(p.x*1.2, p.y*10., p.z*1.2) + fbm(p*3., 3)*1.5, 5);
    float plume = smoothstep(.3, .65, st)*smoothstep(.75, .3, hash13(floor(p*6.)));
    c = mix(c, low*.4, plume*streaks*.85*(.25 + .75*cap));
    s.albedo = c; s.rough = .45 + .3*n; return s;
  }

  if (kind == 5) { // lava
    float n = fbm(p*2.5, 7);
    float cr = ridged(p*4. + fbm(p*2., 3), 6);
    s.h = n*.5 + .5*(1. - cr);
    float hot = smoothstep(.72, .95, cr) * (.6 + .4*smoothstep(-.2, .3, n));
    s.albedo = mix(low, high, smoothstep(-.3, .5, n)) * (1. - hot*.8);
    s.glow = hot;
    s.rough = .8; return s;
  }

  // Rocky, terran, ocean and desert worlds share continents and mountains.
  float sea = kind == 2 ? .22 : kind == 1 ? .02 : -9.;
  float cont = fbm(p*.8 + vec3(fbm(p*.6, 3))*.45, 9);
  float mount = ridged(p*2.6 + cont, 7);
  float hgt = cont + mount*.25*smoothstep(sea, sea + .25, cont);

  if (kind == 3) { // desert: dunes and canyons
    float dunes = sin(dot(p, vec3(9., 2., 5.)) + fbm(p*4., 3)*4.)*.5 + .5;
    float canyon = smoothstep(.04, 0., abs(fbm(p*1.7 + 9., 5)));
    s.h = hgt*.6 + dunes*.08 - canyon*.4;
    s.albedo = mix(low, high, smoothstep(-.3, .5, cont + dunes*.15)) * (1. - canyon*.4);
    s.albedo = mix(s.albedo, vec3(.95, .93, .9), smoothstep(.8, .95, lat + cont*.1)*ice);
    s.rough = .95; return s;
  }

  if (cont < sea) {
    float depth = clamp((sea - cont)*3., 0., 1.);
    s.albedo = mix(low*1.5 + vec3(0., .04, .05), low*.6, depth);
    s.rough = .18; s.h = 0.;
  } else {
    float alt = hgt - sea;
    s.h = alt;
    vec3 green = high, dry = mix(high, vec3(.55, .45, .3), .6), rock = vec3(.32, .3, .28);
    float aridity = smoothstep(.45, .1, lat) * smoothstep(0., .35, fbm(p*1.1 + 5., 4)) * .8;
    vec3 c = kind == 0 ? mix(low, high, smoothstep(-.4, .6, hgt)) : mix(green, dry, aridity);
    c = mix(c, rock, smoothstep(.3, .6, alt*1.4)*.8);
    c *= .85 + .3*fbm(p*20., 3);
    s.albedo = c; s.rough = .85;
    // City lights: clustered, mostly on low ground near the coast.
    if (lights > 0. && kind != 0) {
      float near = smoothstep(.25, 0., alt);
      float town = smoothstep(.55, .9, fbm(p*14., 5)*.5 + .5) * near;
      town *= smoothstep(.4, .7, fbm(p*3. + 2., 4)*.5 + .5 + near*.2);
      // Lit streets surrounded by much fainter suburbs.
      float lamps = hash13(floor(d*480.));
      s.glow = town*(.035 + 1.45*pow(lamps, 5.))*smoothstep(.85, .6, lat);
    }
  }
  // Polar caps.
  float cap = smoothstep(.82, .92, lat + fbm(p*3., 4)*.08 - ice*.15);
  if (ice > 0.) { s.albedo = mix(s.albedo, vec3(.92, .95, .98), cap); s.rough = mix(s.rough, .5, cap); s.glow *= 1. - cap; }
  return s;
}

float cloud(vec3 d){
  vec3 p = d*1.6 + seed*2.1;
  if (kind == 6) p *= vec3(1., 6., 1.);
  // Strong domain warping gives swirls and fronts instead of round blobs.
  vec3 w = vec3(fbm(p*1.5, 4), fbm(p*1.5 + 4.3, 4), fbm(p*1.5 + 8.1, 4));
  float c = fbm(p*2. + w*1.6, 8)*.5 + .5;
  // Cloud belts: wet at the equator and mid-latitudes, dry around 25 degrees.
  float lat = abs(d.y);
  c *= .8 + .2*cos(lat*11.);
  c = smoothstep(.76 - cloudCover*.72, .76 - cloudCover*.72 + .32, c);
  float detail = fbm(p*10. + w*3., 5)*.5 + .5;
  return clamp(c*(.5 + .7*detail), 0., .95);
}

uniform sampler2D hmap;
float heightAt(ivec2 p, ivec2 size){
  p.x = (p.x + size.x) % size.x;
  p.y = clamp(p.y, 0, size.y - 1);
  vec2 e = texelFetch(hmap, p, 0).rg;
  return ((e.r*255. + e.g)/255. - .4)/.3;
}

void main(){
  vec3 d = dirOf(vUv);
  if (mode == 2) { gl_FragColor = vec4(1., 1., 1., cloud(d)); return; }
  if (mode == 3) {
    // Normal from the slope of the baked height field: no more surface() calls.
    ivec2 size = textureSize(hmap, 0);
    ivec2 p = ivec2(gl_FragCoord.xy);
    float hE = heightAt(p + ivec2(1, 0), size), hW = heightAt(p - ivec2(1, 0), size);
    float hN = heightAt(p + ivec2(0, 1), size), hS = heightAt(p - ivec2(0, 1), size);
    float phi = vUv.x*2.*PI, th = (1. - vUv.y)*PI;
    vec3 east = vec3(sin(phi), 0., cos(phi));
    vec3 north = vec3(cos(phi)*cos(th), sin(th), -sin(phi)*cos(th));
    float dLon = 2.*PI/float(size.x), dLat = PI/float(size.y);
    float gE = (hE - hW)/(2.*dLon*max(sin(th), .05)), gN = (hN - hS)/(2.*dLat);
    float k = kind == 7 ? .012 : kind == 4 ? .008 : kind == 3 ? .01 : .015;
    vec3 n = normalize(d - (east*gE + north*gN)*k);
    gl_FragColor = vec4(n*.5 + .5, texelFetch(hmap, p, 0).b);
    return;
  }
  Surf s = surface(d);
  if (mode == 0) { gl_FragColor = vec4(s.albedo, s.rough); return; }
  // mode 1: height, split over two 8-bit channels, and glow.
  float hn = clamp(s.h*.3 + .4, 0., 1.)*255.;
  gl_FragColor = vec4(floor(hn)/255., fract(hn), s.glow, 1.);
}`;

let bakeScene: THREE.Scene | null = null;
let bakeMat: THREE.ShaderMaterial | null = null;
const bakeCam = new THREE.Camera();

function bakeUniforms(def: PlanetDef, mode: number, w: number, hmap: THREE.Texture | null) {
  if (!bakeMat) {
    bakeMat = new THREE.ShaderMaterial({
      vertexShader: BAKE_VERT,
      fragmentShader: BAKE_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        kind: { value: 0 }, mode: { value: 0 }, low: { value: new THREE.Color() }, high: { value: new THREE.Color() },
        seed: { value: 0 }, ice: { value: 0 }, bands: { value: 0 }, storm: { value: 0 }, streaks: { value: 0 },
        lights: { value: 0 }, cloudCover: { value: 0 }, texel: { value: 0 }, hmap: { value: null },
      },
    });
    bakeScene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bakeMat);
    quad.frustumCulled = false;
    bakeScene.add(quad);
  }
  const u = bakeMat.uniforms;
  u.kind.value = KINDS.indexOf(def.kind ?? 'rocky');
  u.mode.value = mode;
  u.low.value.set(def.low);
  u.high.value.set(def.high);
  u.seed.value = (def.seed % 97) + 0.5;
  u.ice.value = def.ice ?? (def.kind === 'terran' || def.kind === 'ocean' ? 0.6 : 0);
  u.bands.value = def.bands ?? 0.7;
  u.storm.value = def.storm ?? 0;
  u.streaks.value = def.streaks ?? 0;
  u.lights.value = def.lights ? 1 : 0;
  u.cloudCover.value = def.clouds ?? 0;
  u.texel.value = (Math.PI * 2) / w;
  u.hmap.value = hmap;
}

/** Modes: 0 albedo + roughness, 1 height + glow (raw), 2 clouds, 3 normal + glow from a height map. */
function bakeTarget(w: number, mode: number): THREE.WebGLRenderTarget {
  const raw = mode === 1;
  return new THREE.WebGLRenderTarget(w, w / 2, {
    generateMipmaps: !raw,
    depthBuffer: false,
    minFilter: raw ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter,
    magFilter: raw ? THREE.NearestFilter : THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    colorSpace: mode === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace,
    anisotropy: 8,
  });
}

/** Renders rows y0..y1 of a bake. Mipmaps are only rebuilt when `last` is set. */
function bakeRows(renderer: THREE.WebGLRenderer, def: PlanetDef, mode: number, target: THREE.WebGLRenderTarget, hmap: THREE.Texture | null, y0: number, y1: number, last: boolean) {
  bakeUniforms(def, mode, target.width, hmap);
  const prev = renderer.getRenderTarget();
  const mips = mode !== 1;
  // The first render allocates the mip chain; after that, skip rebuilding it until the end.
  if (mips && target.texture.userData.started) target.texture.generateMipmaps = last;
  target.texture.userData.started = true;
  target.scissorTest = true;
  target.scissor.set(0, y0, target.width, y1 - y0);
  renderer.setRenderTarget(target);
  renderer.render(bakeScene!, bakeCam);
  target.scissorTest = false;
  renderer.setRenderTarget(prev);
  if (mips) target.texture.generateMipmaps = true;
  bakeMat!.uniforms.hmap.value = null;
}

interface MapSet { surf: THREE.WebGLRenderTarget; norm: THREE.WebGLRenderTarget; cloud: THREE.WebGLRenderTarget | null }

/** A whole set at once. Used for the small preview a planet shows while its full maps bake. */
function bakeNow(renderer: THREE.WebGLRenderer, def: PlanetDef, w: number): MapSet {
  const h = w / 2;
  const height = bakeTarget(w, 1);
  bakeRows(renderer, def, 1, height, null, 0, h, true);
  const set: MapSet = { surf: bakeTarget(w, 0), norm: bakeTarget(w, 3), cloud: (def.clouds ?? 0) > 0 ? bakeTarget(w, 2) : null };
  bakeRows(renderer, def, 0, set.surf, null, 0, h, true);
  bakeRows(renderer, def, 3, set.norm, height.texture, 0, h, true);
  if (set.cloud) bakeRows(renderer, def, 2, set.cloud, null, 0, h, true);
  height.dispose();
  return set;
}

function disposeSet(m: Partial<MapSet>) {
  m.surf?.dispose();
  m.norm?.dispose();
  m.cloud?.dispose();
}

/*
 * Full-size maps are baked a few rows per frame after arrival, so entering a system
 * does not stall; planets show a small preview until theirs are done. Finished maps
 * are kept for recently seen planets, so flying back and forth does not bake again.
 */
interface Baked extends MapSet { users: number; used: number }
const bakedCache = new Map<string, Baked>();
const KEEP_UNUSED = 3;
let useClock = 0;

interface Job {
  def: PlanetDef;
  key: string;
  size: number;
  priority: number;
  stage: number;
  row: number;
  height: THREE.WebGLRenderTarget | null;
  set: Partial<MapSet>;
  cancelled: boolean;
  done: (b: Baked) => void;
}
const jobs: Job[] = [];

/** GPU-only map contents vanish on a WebGL reset. Discard partially baked
 * rows too, otherwise the next frame would carry on over blank textures. */
export function forgetPlanetMaps() {
  for (const job of jobs) {
    job.height?.dispose();
    disposeSet(job.set);
  }
  jobs.length = 0;
  for (const maps of bakedCache.values()) disposeSet(maps);
  bakedCache.clear();
}

function keyOf(def: PlanetDef, size: number) {
  const { name: _n, pos: _p, ...look } = def;
  return JSON.stringify(look) + size;
}

function take(b: Baked): Baked {
  b.users++;
  b.used = ++useClock;
  evictBaked();
  return b;
}

/**
 * Spends about `budget` pixels of planet baking. Call once per frame. Returns true while work remains.
 */
export function pumpBakes(renderer: THREE.WebGLRenderer, budget = 100_000): boolean {
  while (budget > 0 && jobs.length) {
    const j = jobs[0];
    if (j.cancelled) {
      j.height?.dispose();
      disposeSet(j.set);
      jobs.shift();
      continue;
    }
    const w = j.size, h = w / 2;
    // Stages: 0 height, 1 albedo, 2 normal, 3 clouds.
    if (j.stage === 3 && (j.def.clouds ?? 0) <= 0) j.stage = 4;
    if (j.stage === 4) {
      j.height?.dispose();
      const b: Baked = { surf: j.set.surf!, norm: j.set.norm!, cloud: j.set.cloud ?? null, users: 0, used: 0 };
      const existing = bakedCache.get(j.key);
      if (existing) disposeSet(b);
      else bakedCache.set(j.key, b);
      jobs.shift();
      j.done(take(existing ?? b));
      continue;
    }
    const mode = [1, 0, 3, 2][j.stage];
    let target: THREE.WebGLRenderTarget;
    if (j.stage === 0) target = j.height ??= bakeTarget(w, 1);
    else if (j.stage === 1) target = j.set.surf ??= bakeTarget(w, 0);
    else if (j.stage === 2) target = j.set.norm ??= bakeTarget(w, 3);
    else target = j.set.cloud ??= bakeTarget(w, 2);
    const rows = Math.max(8, Math.min(h - j.row, Math.floor(budget / w)));
    const y1 = Math.min(h, j.row + rows);
    bakeRows(renderer, j.def, mode, target, j.stage === 2 ? j.height!.texture : null, j.row, y1, y1 >= h);
    budget -= (y1 - j.row) * w;
    j.row = y1;
    if (j.row >= h) { j.stage++; j.row = 0; }
  }
  return jobs.length > 0;
}

function releaseBaked(b: Baked) {
  b.users--;
  b.used = ++useClock;
}

// Eviction waits until the next planet is built, so a system's own planets survive leaving and coming straight back.
function evictBaked() {
  const idle = [...bakedCache.entries()].filter(([, e]) => e.users <= 0).sort((x, y) => x[1].used - y[1].used);
  while (idle.length > KEEP_UNUSED) {
    const [key, e] = idle.shift()!;
    disposeSet(e);
    bakedCache.delete(key);
  }
}

/** One-dimensional ring density, shared by the ring and the shadow it throws on the planet. */
const RING_BAND = /* glsl */ `
uniform float ringIn, ringOut, ringOpacity, ringSeed;
float _h1(float x){ return fract(sin(x*127.1 + ringSeed)*43758.5453); }
float _n1(float x){ float i = floor(x), f = fract(x); f = f*f*(3. - 2.*f); return mix(_h1(i), _h1(i + 1.), f); }
// Average sub-pixel ridges into their local mean at grazing angles.
float ringGrain(float x, float frequency, float footprint) {
  return mix(_n1(x*frequency), .5, smoothstep(.32,1.3,footprint*frequency));
}
float ringDensity(float r){
  float t = (r - ringIn)/(ringOut - ringIn);
  float w = fwidth(t);
  if (t < 0. || t > 1.) return 0.;
  float d = .35 + .35*_n1(t*12.) + .2*ringGrain(t,55.,w) + .15*ringGrain(t,230.,w) + .1*ringGrain(t,900.,w);
  d *= smoothstep(0., .03, t) * smoothstep(1., .93, t);
  d *= .15 + .85*smoothstep(.006, .02, abs(t - .64));   // the big gap
  d *= .5 + .5*smoothstep(.0, .25, t);                   // faint inner ring
  return clamp(d*ringOpacity*1.25, 0., 1.);
}`;

export interface PlanetParts {
  group: THREE.Group;
  update(t: number): void;
  dispose(): void;
}

/** Linear-space air colour, scaled so its brightest channel is 1. */
function airBeta(hex: string): THREE.Vector3 {
  const c = new THREE.Color(hex);
  const m = Math.max(c.r, c.g, c.b, 1e-4);
  // Squaring pushes the colour toward its dominant channel, which reads better as sky.
  return new THREE.Vector3((c.r / m) ** 2, (c.g / m) ** 2, (c.b / m) ** 2);
}

/** `priority` orders the background bakes: bigger on screen first. */
export function buildPlanet(renderer: THREE.WebGLRenderer, def: PlanetDef, sunDir: THREE.Vector3, quality = 1, priority = 0): PlanetParts {
  const group = new THREE.Group();
  group.position.set(...def.pos);
  const tilt = new THREE.Group();
  tilt.rotation.z = def.tilt ?? 0.2 * Math.sin(def.seed);
  group.add(tilt);
  const R = def.radius;
  const size = quality >= 1 && R > 4000 ? 2048 : 1024;

  // Full maps from the cache if we have them; otherwise a small preview now and the full bake queued.
  const key = keyOf(def, size);
  const cached = bakedCache.get(key);
  let baked: Baked | null = cached ? take(cached) : null;
  let preview: MapSet | null = baked ? null : bakeNow(renderer, def, priority > .27 ? 512 : 256);
  const first = baked ?? preview!;
  const surfRT = first.surf, normRT = first.norm;
  const glow = new THREE.Color(def.lights ?? '#000000');

  const ringWorldNormal = new THREE.Vector3(0, 1, 0);
  const ringU = {
    ringIn: { value: def.rings?.inner ?? 0 },
    ringOut: { value: def.rings?.outer ?? 0 },
    ringOpacity: { value: def.rings?.opacity ?? 0.7 },
    ringSeed: { value: def.seed * 1.3 },
  };
  const ground = new THREE.MeshStandardMaterial({
    map: surfRT.texture,
    normalMap: normRT.texture,
    normalMapType: THREE.ObjectSpaceNormalMap,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0.15,
  });
  ground.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, ringU, {
      sunDir: { value: sunDir },
      glowC: { value: glow },
      ringNormal: { value: ringWorldNormal },
      center: { value: group.position },
      radius: { value: R },
      hasRing: { value: def.rings ? 1 : 0 },
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec3 sunDir;\nvarying float vSun;\nvarying vec3 vWorldP;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvSun = dot(normalize(mat3(modelMatrix)*objectNormal), sunDir);')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldP = (modelMatrix*vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform vec3 sunDir, glowC, ringNormal, center; uniform float radius, hasRing;\nvarying float vSun;\nvarying vec3 vWorldP;\n${RING_BAND}`,
      )
      // Roughness lives in the albedo map's alpha channel.
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * texture2D(map, vMapUv).a;')
      // Lights and lava glow come from the normal map's alpha, and only show away from the sun.
      .replace(
        '#include <emissivemap_fragment>',
        `float glowMask = texture2D(normalMap, vNormalMapUv).a;
         totalEmissiveRadiance += glowC * glowMask * smoothstep(.15, -.2, vSun) * 2.5;`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
         if (hasRing > .5) {
           float dn = dot(sunDir, ringNormal);
           float tr = -dot(vWorldP - center, ringNormal) / (abs(dn) < 1e-4 ? 1e-4 : dn);
           if (tr > 0.) {
             float rr = length(vWorldP + sunDir*tr - center)/radius;
             float shade = 1. - ringDensity(rr)*.85;
             reflectedLight.directDiffuse *= shade; reflectedLight.directSpecular *= shade;
           }
         }`,
      );
  };
  const segs = quality >= 1 ? 160 : 96;
  const body = new THREE.Mesh(new THREE.SphereGeometry(R, segs, segs / 2), ground);
  tilt.add(body);

  let clouds: THREE.Mesh | null = null;
  const cloudRT = first.cloud;
  if (cloudRT) {
    const cm = new THREE.MeshStandardMaterial({
      map: cloudRT.texture,
      transparent: true,
      depthWrite: false,
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0.1,
      color: def.kind === 'gas' ? new THREE.Color(def.high).lerp(new THREE.Color('#ffffff'), 0.6) : '#ffffff',
    });
    clouds = new THREE.Mesh(new THREE.SphereGeometry(R * 1.008, segs, segs / 2), cm);
    tilt.add(clouds);
  }

  let air: THREE.Mesh | null = null;
  if (def.air) {
    const thick = def.kind === 'gas' ? 0.05 : 0.04;
    const outer = 1 + thick;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        center: { value: group.position },
        radius: { value: R },
        outer: { value: outer },
        betaR: { value: airBeta(def.air).multiplyScalar(def.kind === 'ice' ? 2.5 : 7) },
        betaM: { value: def.kind === 'desert' ? 3 : def.kind === 'gas' ? 1.5 : 1.2 },
        Hr: { value: thick * 0.22 },
        Hm: { value: thick * 0.08 },
        sunDir: { value: sunDir },
        sunI: { value: 14 },
      },
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vW;
        void main(){
          vec4 w = modelMatrix*vec4(position, 1.);
          vW = w.xyz;
          gl_Position = projectionMatrix*viewMatrix*w;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec3 vW;
        uniform vec3 center, betaR, sunDir;
        uniform float radius, outer, betaM, Hr, Hm, sunI;
        ${RAY_SPHERE}
        void main(){
          #include <logdepthbuf_fragment>
          vec3 ro = (cameraPosition - center)/radius;
          vec3 rd = normalize(vW - cameraPosition);
          vec2 ta = raySphere(ro, rd, outer);
          if (ta.y < 0.) discard;
          vec2 tp = raySphere(ro, rd, 1.);
          float t0 = max(ta.x, 0.), t1 = ta.y;
          if (tp.x > 0.) t1 = min(t1, tp.x);
          const int N = ${gfx().atmoSteps}, L = ${gfx().atmoLight};
          float ds = (t1 - t0)/float(N);
          vec3 sumR = vec3(0.), sumM = vec3(0.);
          float odR = 0., odM = 0.;
          for (int i = 0; i < N; i++) {
            vec3 p = ro + rd*(t0 + ds*(float(i) + .5));
            float h = length(p) - 1.;
            float dR = exp(-h/Hr)*ds, dM = exp(-h/Hm)*ds;
            odR += dR; odM += dM;
            if (raySphere(p, sunDir, 1.).x > 0.) continue;
            float dl = raySphere(p, sunDir, outer).y/float(L);
            float lR = 0., lM = 0.;
            for (int j = 0; j < L; j++) {
              float h2 = length(p + sunDir*dl*(float(j) + .5)) - 1.;
              lR += exp(-h2/Hr)*dl; lM += exp(-h2/Hm)*dl;
            }
            vec3 att = exp(-(betaR*(odR + lR) + betaM*1.1*(odM + lM)));
            sumR += dR*att; sumM += dM*att;
          }
          float mu = dot(rd, sunDir);
          float pR = .0596831*(1. + mu*mu);
          float g = .76, gg = g*g;
          float pM = .1193662*((1. - gg)*(1. + mu*mu))/((2. + gg)*pow(1. + gg - 2.*g*mu, 1.5));
          vec3 col = sunI*(sumR*betaR*pR + sumM*betaM*pM);
          vec3 tr = exp(-(betaR*odR + betaM*1.1*odM));
          gl_FragColor = vec4(col, 1. - dot(tr, vec3(1./3.)));
        }`,
    });
    air = new THREE.Mesh(new THREE.SphereGeometry(R * outer, 96, 64), mat);
    // From outside, draw the near face so the haze covers the planet. From inside, the far face.
    air.onBeforeRender = (_r, _s, cam) => {
      mat.side = cam.position.distanceTo(group.position) < R * outer * 1.002 ? THREE.BackSide : THREE.FrontSide;
    };
    air.renderOrder = 1;
    group.add(air);
  }

  let ring: THREE.Mesh | null = null;
  if (def.rings) {
    const rc = new THREE.Color(def.rings.color);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        ...ringU,
        color: { value: rc },
        center: { value: group.position },
        radius: { value: R },
        sunDir: { value: sunDir },
        ringNormal: { value: ringWorldNormal },
      },
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vW;
        void main(){
          vec4 w = modelMatrix*vec4(position, 1.);
          vW = w.xyz;
          gl_Position = projectionMatrix*viewMatrix*w;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec3 vW;
        uniform vec3 color, center, sunDir, ringNormal;
        uniform float radius;
        ${RING_BAND}
        ${RAY_SPHERE}
        void main(){
          #include <logdepthbuf_fragment>
          vec3 p = (vW - center)/radius;
          float r = length(p);
          float w = fwidth(r);
          float d = ringDensity(r);
          if (d < .003) discard;
          float lit = raySphere(p, sunDir, 1.).x > 0. ? .04 : 1.;
          vec3 v = normalize(cameraPosition - vW);
          float sunSide = sign(dot(sunDir, ringNormal)), viewSide = sign(dot(v, ringNormal));
          // Lit face is opaque-ish dust; seen from the dark side, light comes through thin parts.
          float face = sunSide == viewSide ? 1. : (1. - d)*1.4;
          float fwd = pow(max(dot(-v, sunDir), 0.), 8.)*2.;
          float tone = .6 + .28*_n1(r*48.) + .32*ringGrain(r,300.,w) + .18*ringGrain(r,900.,w);
          vec3 c = color*tone*(lit*abs(dot(sunDir, ringNormal))*1.6*face + lit*fwd*(1. - d) + .02);
          gl_FragColor = vec4(c, d);
        }`,
    });
    ring = new THREE.Mesh(new THREE.RingGeometry(R * def.rings.inner, R * def.rings.outer, 256, 1), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 2;
    tilt.add(ring);
  }

  // The ring plane's normal in world space, for shadows.
  tilt.updateMatrixWorld();
  ringWorldNormal.set(0, 1, 0).applyQuaternion(tilt.quaternion).normalize();

  let job: Job | null = null;
  if (preview) {
    job = {
      def, key, size, priority, stage: 0, row: 0, height: null, set: {}, cancelled: false,
      done: (b) => {
        baked = b;
        job = null;
        ground.map = b.surf.texture;
        ground.normalMap = b.norm.texture;
        if (clouds && b.cloud) (clouds.material as THREE.MeshStandardMaterial).map = b.cloud.texture;
        disposeSet(preview!);
        preview = null;
      },
    };
    jobs.push(job);
    jobs.sort((a, b) => b.priority - a.priority);
  }

  const spin = 0.004 / Math.max(0.3, R / 4000);
  return {
    group,
    update(t: number) {
      body.rotation.y = t * spin;
      if (clouds) clouds.rotation.y = t * spin * 1.25 + 0.3;
    },
    // Frees the meshes but hands the baked maps back to the cache. Call before disposing the scene.
    dispose() {
      group.removeFromParent();
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      });
      if (job) job.cancelled = true;
      if (preview) disposeSet(preview);
      if (baked) releaseBaked(baked);
    },
  };
}
