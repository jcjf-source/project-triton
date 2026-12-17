import { quality } from './quality';
import * as THREE from 'three';
import { makeRng } from '../../sim/rng';
import type { SystemLook } from '../../sim/look';
import { kelvinToRgb, SIMPLEX } from './glsl';

const STYLES = { wisps: 0, clouds: 1, veil: 2, sparse: 3 } as const;

/*
 * The sky is baked once per system into an HDR cubemap: layered nebula glow with dark
 * dust lanes, a galactic band, and thousands of faint stars. The same cubemap, run
 * through PMREM, is the image-based light that every PBR surface reflects.
 */
export interface Sky { target: THREE.WebGLCubeRenderTarget; env: THREE.WebGLRenderTarget; bandNormal: THREE.Vector3; key: string; users: number; used: number }

// Skies of recently visited systems are kept, so a round trip through a gate does not bake again.
const skyCache = new Map<string, Sky>();
const KEEP_SKIES = 1;
let skyClock = 0;

export function bakeSky(renderer: THREE.WebGLRenderer, look: SystemLook, sunDir: THREE.Vector3, seed: number): Sky {
  const key = JSON.stringify([look.nebula, look.stars.brightness, sunDir.toArray(), seed]);
  let sky = skyCache.get(key);
  if (!sky) {
    sky = { ...bakeSkyNow(renderer, look, sunDir, seed), key, users: 0, used: 0 };
    skyCache.set(key, sky);
  }
  sky.users++;
  sky.used = ++skyClock;
  evictSkies();
  return sky;
}

export function releaseSky(sky: Sky): void {
  sky.users--;
  sky.used = ++skyClock;
}

function evictSkies(): void {
  const idle = [...skyCache.values()].filter((s) => s.users <= 0).sort((a, b) => a.used - b.used);
  while (idle.length > KEEP_SKIES) {
    const s = idle.shift()!;
    s.target.dispose();
    s.env.dispose();
    skyCache.delete(s.key);
  }
}

function skyMaterial(look: SystemLook, sunDir: THREE.Vector3, seed: number) {
  const rnd = makeRng(seed);
  const bandNormal = new THREE.Vector3(rnd() - 0.5, 2 + rnd(), rnd() - 0.5).normalize();
  const n = look.nebula;
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      a: { value: new THREE.Color(n.colors[0]) },
      b: { value: new THREE.Color(n.colors[1]) },
      core: { value: new THREE.Color(n.colors[2]) },
      density: { value: n.density },
      style: { value: STYLES[n.style] },
      dust: { value: n.dust },
      band: { value: n.band },
      bandN: { value: bandNormal },
      sunD: { value: sunDir },
      seed: { value: (Math.abs(seed) % 97) + 0.37 },
      starGain: { value: look.stars.brightness },
    },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      varying vec3 d;
      uniform vec3 a, b, core, bandN, sunD;
      uniform float density, dust, band, seed, starGain;
      uniform int style;
      ${SIMPLEX}

      float cloudAt(vec3 q, float bandW){
        vec3 r = q + vec3(fbm(q*.9, 4), fbm(q*.9 + 5.2, 4), fbm(q*.9 + 9.7, 4))*1.2;
        // Large soft bodies of gas, with finer structure only inside them.
        float body = smoothstep(-.4, .6, fbm(r*.7, 5));
        float f;
        if (style == 0) f = body*(.3 + 1.1*pow(ridged(r*1.1, 6), 3.));                                     // wisps
        else if (style == 1) f = body*(.45 + .55*smoothstep(-.3, .6, fbm(r*2.2, 6)));                     // clouds
        else if (style == 2) { vec3 s = r - bandN*dot(r, bandN)*.75; f = body*(.3 + .8*smoothstep(-.25, .75, fbm(s*1.1, 6))*(.6 + .4*ridged(s*.6, 4))); } // veil
        else f = body*body*.5;                                                                             // sparse
        return f*(.3 + bandW*.9);
      }


      void main(){
        vec3 p = normalize(d);
        float e = dot(p, bandN);
        float bandW = exp(-e*e*10.);
        vec3 q = p*1.7 + seed;

        // Several shells give the clouds depth: near ones are offset, far ones fainter.
        vec3 glow = vec3(0.);
        for (int i = 0; i < 4; i++) {
          float s = float(i);
          vec3 qi = q*(1. + s*.18) + s*3.1;
          float f = cloudAt(qi, bandW);
          float k = smoothstep(-.3, .5, fbm(qi*.9 + 9., 4));
          vec3 col = mix(a, b, k);
          col = mix(col, core, smoothstep(.55, 1.1, f)*.7);
          glow += col*f*(1. - s*.18);
        }
        glow *= density*.55;

        // Dark dust: lanes along the band, patches elsewhere.
        float lane = smoothstep(.0, .5, fbm(q*2.3 + 4., 6))*(.4 + bandW);
        float absorb = exp(-lane*dust*3.);

        vec3 sky = glow*absorb;
        // The unresolved glow of billions of stars along the band.
        sky += vec3(.9, .85, .8)*bandW*band*(.012 + .02*(fbm(q*4., 5)*.5 + .5))*absorb;
        // A hint of the sun scattering through local dust.
        sky += core*pow(max(dot(p, sunD), 0.), 6.)*.04*density;
        gl_FragColor = vec4(sky, absorb);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 64, 48), mat);
  const scene = new THREE.Scene();
  scene.add(sky);
  return { mat, scene, bandNormal, dispose: () => { sky.geometry.dispose(); mat.dispose(); } };
}

/*
 * The nebula is smooth, so it is baked small: that is the expensive part. It can be baked ahead
 * of time, one cube face per frame, for the systems behind this system's gates, so arriving
 * through a gate only pays for the cheap star pass and the reflection blur.
 */
const NEB_SIZE = 384;
const nebulae = new Map<string, { cube: THREE.WebGLCubeRenderTarget; used: number }>();
const KEEP_NEBULAE = 6;
interface NebulaJob { key: string; look: SystemLook; sunDir: THREE.Vector3; seed: number; face: number; cube?: THREE.WebGLCubeRenderTarget; sky?: ReturnType<typeof skyMaterial>; cam?: THREE.CubeCamera }
const nebulaJobs: NebulaJob[] = [];

const nebulaKey = (look: SystemLook, sunDir: THREE.Vector3, seed: number) => JSON.stringify([look.nebula, sunDir.toArray(), seed]);

function faceCamera(renderer: THREE.WebGLRenderer, target: THREE.WebGLCubeRenderTarget) {
  const cam = new THREE.CubeCamera(0.1, 100, target);
  cam.coordinateSystem = renderer.coordinateSystem;
  cam.updateCoordinateSystem();
  cam.updateMatrixWorld();
  return cam;
}

function renderFace(renderer: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.CubeCamera, target: THREE.WebGLCubeRenderTarget, face: number) {
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(target, face);
  renderer.render(scene, cam.children[face] as THREE.Camera);
  renderer.setRenderTarget(prev);
}

function storeNebula(key: string, cube: THREE.WebGLCubeRenderTarget) {
  nebulae.set(key, { cube, used: performance.now() });
  const old = [...nebulae.entries()].sort((a, b) => a[1].used - b[1].used);
  while (old.length > KEEP_NEBULAE) {
    const [k, e] = old.shift()!;
    e.cube.dispose();
    nebulae.delete(k);
  }
}

/** Queue a system's nebula to bake in the background. */
export function prewarmSky(look: SystemLook, sunDir: THREE.Vector3, seed: number): void {
  const key = nebulaKey(look, sunDir, seed);
  if (nebulae.has(key) || nebulaJobs.some((j) => j.key === key)) return;
  nebulaJobs.push({ key, look, sunDir: sunDir.clone(), seed, face: 0 });
}

/** Bakes one face of a queued nebula. Call once per frame when nothing else is baking. */
export function pumpSkies(renderer: THREE.WebGLRenderer): void {
  const j = nebulaJobs[0];
  if (!j) return;
  j.cube ??= new THREE.WebGLCubeRenderTarget(NEB_SIZE, { type: THREE.HalfFloatType });
  j.sky ??= skyMaterial(j.look, j.sunDir, j.seed);
  j.cam ??= faceCamera(renderer, j.cube);
  renderFace(renderer, j.sky.scene, j.cam, j.cube, j.face++);
  if (j.face < 6) return;
  nebulaJobs.shift();
  j.sky.dispose();
  storeNebula(j.key, j.cube);
}

/** A small shader for the full-size pass: the nebula from the small cubemap plus sharp stars. */
function starPass(look: SystemLook, bandNormal: THREE.Vector3, seed: number, neb: THREE.Texture) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      neb: { value: neb }, bandN: { value: bandNormal }, band: { value: look.nebula.band },
      seed: { value: (Math.abs(seed) % 97) + 0.37 }, starGain: { value: look.stars.brightness },
    },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      varying vec3 d;
      uniform samplerCube neb; uniform vec3 bandN; uniform float band, seed, starGain;
      vec3 hash33(vec3 p){ p = fract(p*vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx)*p.zyx); }
      vec3 stars(vec3 p, float scale, float thresh){
        vec3 q = p*scale; vec3 i = floor(q);
        vec3 h = hash33(i + seed);
        if (h.x < thresh) return vec3(0.);
        vec3 c = i + .2 + .6*hash33(i + 7.1);
        float dd = length(q - c);
        float m = pow((h.x - thresh)/(1. - thresh), 6.);
        vec3 tint = h.y < .3 ? vec3(1., .75, .55) : h.y < .7 ? vec3(1., .96, .9) : vec3(.7, .82, 1.);
        return tint*m*exp(-dd*dd*30.)*4.;
      }
      void main(){
        vec3 p = normalize(d);
        float e = dot(p, bandN), bandW = exp(-e*e*10.);
        vec4 n = textureCube(neb, p);
        vec3 st = stars(p, 380., .985 - bandW*band*.01) + stars(p, 900., .992 - bandW*band*.012);
        gl_FragColor = vec4(n.rgb + st*starGain*mix(1., n.a, .8), 1.);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), mat);
  const scene = new THREE.Scene();
  scene.add(mesh);
  return { scene, dispose: () => { mesh.geometry.dispose(); mat.dispose(); } };
}

function bakeSkyNow(renderer: THREE.WebGLRenderer, look: SystemLook, sunDir: THREE.Vector3, seed: number) {
  const sky = skyMaterial(look, sunDir, seed);
  const key = nebulaKey(look, sunDir, seed);
  let neb = nebulae.get(key);
  if (!neb) {
    // Not prewarmed (the first system, or a jump nobody expected): bake it now, and drop any half-done job for it.
    const i = nebulaJobs.findIndex((j) => j.key === key);
    if (i >= 0) { const [j] = nebulaJobs.splice(i, 1); j.cube?.dispose(); j.sky?.dispose(); }
    const cube = new THREE.WebGLCubeRenderTarget(NEB_SIZE, { type: THREE.HalfFloatType });
    const cam = faceCamera(renderer, cube);
    for (let f = 0; f < 6; f++) renderFace(renderer, sky.scene, cam, cube, f);
    storeNebula(key, cube);
    neb = nebulae.get(key)!;
  }
  neb.used = performance.now();
  const target = new THREE.WebGLCubeRenderTarget(quality().skySize, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const stars = starPass(look, sky.bandNormal, seed, neb.cube.texture);
  new THREE.CubeCamera(0.1, 100, target).update(renderer, stars.scene);
  stars.dispose();
  // Reflections are blurry anyway: build them from the small nebula map, which is far cheaper.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromCubemap(neb.cube.texture);
  pmrem.dispose();
  sky.dispose();
  return { target, env, bandNormal: sky.bandNormal };
}

/** The bright stars, drawn as points so they stay sharp. Denser along the galactic band. */
export function buildStars(seed: number, look: SystemLook, bandNormal: THREE.Vector3): THREE.Points {
  const rnd = makeRng(seed);
  const pos: number[] = [];
  const col: number[] = [];
  const size: number[] = [];
  const v = new THREE.Vector3();
  let made = 0;
  while (made < look.stars.count) {
    const z = rnd() * 2 - 1;
    const t = rnd() * Math.PI * 2;
    const r = Math.sqrt(1 - z * z);
    v.set(r * Math.cos(t), z, r * Math.sin(t));
    const e = v.dot(bandNormal);
    // Reject some stars away from the band.
    if (rnd() > 0.35 + 0.65 * Math.exp(-e * e * 8) * look.nebula.band + (1 - look.nebula.band) * 0.5) continue;
    made++;
    pos.push(v.x * 1000, v.y * 1000, v.z * 1000);
    const temp = 2800 + Math.pow(rnd(), 1.6) * 12000;
    const [cr, cg, cb] = kelvinToRgb(temp);
    const b = (0.12 + Math.pow(rnd(), 12) * 4) * look.stars.brightness;
    col.push(cr * b, cg * b, cb * b);
    size.push(1.2 + Math.min(3, b * 1.2));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('size', new THREE.Float32BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    // Additive but not "transparent", so the points draw first and everything else covers them.
    blending: THREE.AdditiveBlending,
    uniforms: { ratio: { value: Math.min(devicePixelRatio, 1.5) } },
    vertexShader: `attribute vec3 color; attribute float size; uniform float ratio; varying vec3 vC;
      void main(){ vC = color; gl_PointSize = size*ratio*1.6; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `varying vec3 vC;
      void main(){ vec2 q = gl_PointCoord*2. - 1.; float r = dot(q, q); if (r > 1.) discard;
        gl_FragColor = vec4(vC*exp(-r*4.)*1.4, 1.); }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.renderOrder = -10;
  pts.frustumCulled = false;
  return pts;
}
