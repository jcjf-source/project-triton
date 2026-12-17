import * as THREE from 'three';
import { makeRng } from '../../sim/rng';
import type { SystemLook } from '../../sim/look';
import { kelvinToRgb } from './glsl';
import { quality, supportsHDR } from './quality';

const STYLES = { wisps: 0, clouds: 1, veil: 2, sparse: 3 } as const;

export interface Sky {
  target: THREE.WebGLCubeRenderTarget;
  env: THREE.WebGLRenderTarget | null;
  bandNormal: THREE.Vector3;
  key: string;
  users: number;
  used: number;
}

// A single tileable noise volume. A trilinear fetch gives three independent fields.
// All sky coordinates are directions in space, so there are no seams at cube edges.
let volume: THREE.Data3DTexture | undefined;
export function noiseVolume() {
  if (volume) return volume;
  const rnd = makeRng(7071);
  const data = Uint8Array.from({ length: 64 ** 3 * 4 }, () => rnd() * 256);
  volume = new THREE.Data3DTexture(data, 64, 64, 64);
  volume.minFilter = volume.magFilter = THREE.LinearFilter;
  volume.wrapS = volume.wrapT = volume.wrapR = THREE.RepeatWrapping;
  volume.needsUpdate = true;
  return volume;
}

const vertexShader = 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }';

// Bake once. Backlit dust, folded sheets of ionised gas, stellar nurseries and the
// unresolved star field cost just one ordinary skybox lookup during flight.
function skyMaterial(look: SystemLook, sunDir: THREE.Vector3, seed: number) {
  const rnd = makeRng(seed);
  const n = look.nebula;
  const bandNormal = new THREE.Vector3(rnd() - 0.5, 1, rnd() - 0.5).normalize();
  return {
    bandNormal,
    mat: new THREE.ShaderMaterial({
      side: THREE.BackSide, depthTest: false, depthWrite: false,
      uniforms: {
        a: { value: new THREE.Color(n.colors[0]) }, b: { value: new THREE.Color(n.colors[1]) },
        core: { value: new THREE.Color(n.colors[2]) }, density: { value: n.density },
        style: { value: STYLES[n.style] }, dust: { value: n.dust }, band: { value: n.band },
        bandN: { value: bandNormal }, sunD: { value: sunDir }, seed: { value: rnd() * 40 },
        starGain: { value: look.stars.brightness }, noiseTex: { value: noiseVolume() },
      },
      vertexShader,
      fragmentShader: /* glsl */ `
        varying vec3 d;
        uniform highp sampler3D noiseTex;
        uniform vec3 a, b, core, bandN, sunD;
        uniform float density, dust, band, seed, starGain;
        uniform int style;

        vec3 field(vec3 p){ return texture(noiseTex, p/64.).rgb - .5; }
        vec3 bend(vec3 p){
          vec3 i = floor(p), u = fract(p);
          return field(i + u*u*(3. - 2.*u) + .5);
        }
        const mat3 turn = mat3(.00, .80, .60, -.80, .36, -.48, -.60, -.48, .64);
        // Change basis between octaves, to avoid aligned creases in the dust.
        vec3 turbulence(vec3 q){
          vec3 v = vec3(0.);
          float amp = 1.;
          for(int i = 0; i < 6; i++){
            v += field(q)*amp;
            q = turn*q*2.07 + 4.3;
            amp *= .61;
          }
          return v;
        }

        float peak(float x){ return exp(-x*x); }

        // Two neighbouring galaxies have fixed bearings across the region.
        // Project each direction onto an inclined disk. Warped logarithmic
        // arms carry cold-blue star formation through the golden central bulge.
        vec3 spiral(vec3 dir, vec3 axis, float roll, float lean, float size){
          float front = dot(dir,axis);
          if (front < .94) return vec3(0.);
          vec3 x = normalize(cross(vec3(0.,1.,0.), axis));
          vec2 v = vec2(dot(dir,x),dot(dir,cross(axis,x))) / (size*front);
          vec2 uv = mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*v;
          uv.y /= lean;
          float r = length(uv);
          if (r > 1.45) return vec3(0.);
          vec3 grains = turbulence(vec3(uv * 8.,roll+7.));
          float winding = atan(uv.y,uv.x) - 3.8*log(r+.19) + grains.x*.64;
          float lanes = .5 + .5*cos(winding*2.);
          float dust = smoothstep(.33,1.,lanes - .29*grains.z);
          float mist = exp(-r*2.65)*(1.-smoothstep(.79,1.45,r));
          float froth = max(0., .9 + grains.z*1.4 + grains.y*.55);
          vec3 disk = mix(vec3(.86,.61,.46),vec3(.42,.62,1.),smoothstep(.04,.6,r));
          disk *= mist*(.075 + .33*dust*froth);
          disk += vec3(1.,.5,.68)*max(0.,grains.y-.29)*mist*dust*.53;
          float bulb = length(uv*vec2(1.,sqrt(lean)));
          return disk + vec3(1.,.74,.45)*(.62*peak(bulb*18.) + .21*peak(bulb*5.));
        }
        void main(){
          vec3 p = normalize(d);
          vec3 q = p*3. + seed;
          vec3 wind = bend(q*.65) + bend(q*1.35)*.43;
          float latitude = dot(p, bandN);
          float arch = latitude + wind.x*.35;
          float broad = peak(arch*2.2);
          float belt = peak(arch*6.);
          vec3 flow = turbulence(q*1.5 + wind*1.1);
          vec3 r = q*3.1 + wind*2.8 + flow*1.75;
          vec3 gas = turbulence(r);
          vec3 fine = turbulence(r*3. + gas*1.6);

          // A soft luminous background seen through a narrower, turbulent ridge.
          float ridge = arch + flow.y*.46 + gas.y*.14 + fine.y*.045;
          float mass = clamp(.52 + wind.y + flow.x*.76 + gas.x*.5 + fine.x*.25, 0., 1.);
          float w = style == 1 ? 3. : style == 2 ? 7. : 4.5;
          float fold = peak(ridge*w);
          float knot = peak((ridge + gas.z*.13)*12.)*mass;
          float quiet = style == 3 ? .12 : 1.;
          float envelope = (.09 + .48*broad + fold*.95)*mass;
          float tint = smoothstep(-.36, .42, wind.z + flow.z*.46 + ridge*.7 - .06);
          vec3 pigment = mix(a, b, tint);
          vec3 gasLight = pigment*(.052 + .48*envelope*envelope + .12*fold);
          gasLight += mix(pigment, core, .34)*knot*(.11 + .45*mass);
          gasLight += core*pow(knot, 4.)*.55;
          float lace = peak((ridge + gas.z*.24 + fine.z*.1)*38.);
          gasLight += mix(core, pigment, .5)*lace*mass*(style == 0 ? .22 : .1);
          // Cold molecular clouds occlude the emission. Their thin sunlit edges
          // pick up a different colour from the material behind them.
          float depth = gas.z*.73 + flow.x*.52 + fine.z*.27 + .17*belt;
          float absorb = exp(-dust*smoothstep(-.05, .48, depth)*4.1);
          vec3 rim = mix(b, core, .35)*peak((depth - .05)*14.)*envelope*fold*.22;
          vec3 sky = (gasLight*absorb + rim)*density*quiet;
          float bandLight = belt*(.015 + .12*knot) + broad*.006;
          sky += vec3(.65,.76,1.)*bandLight*band*absorb;
          sky += vec3(.006, .012, .028)*(.35 + density*.65);
          sky += core*pow(max(dot(p, sunD), 0.), 10.)*.02*density;
          if (style != 3 || band > .5) {
            vec3 islands = spiral(p,normalize(vec3(-.92,.23,-.37)),.44,.51,.157)
                         + spiral(p,normalize(vec3(.93,.2,.28)),-.7,.34,.194);
            sky += islands*mix(.46,1.,absorb)*starGain;
          }

          // Granular starlight. The actual bright stars are drawn separately at
          // screen resolution so small render targets don't turn them into dots.
          vec3 flecks = field(p*890. + seed) + .5;
          float hot = pow(flecks.x, 10.) + pow(flecks.y, 16.);
          sky += vec3(.7,.83,1.)*hot*starGain*(.055 + .63*band*belt)*(.16 + .84*absorb);
          gl_FragColor = vec4(sky, 1.);
        }`,
    }),
  };
}

const skies = new Map<string, Sky>();
let clock = 0;
const keyOf = (look: SystemLook, sun: THREE.Vector3, seed: number) =>
  JSON.stringify([look.nebula, look.stars.brightness, sun.toArray(), seed]);

interface Job { key: string; look: SystemLook; sun: THREE.Vector3; seed: number; face: number; work?: ReturnType<typeof startBake> }
const jobs: Job[] = [];

function startBake(renderer: THREE.WebGLRenderer, j: Job) {
  const { mat, bandNormal } = skyMaterial(j.look, j.sun, j.seed);
  const scene = new THREE.Scene();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
  scene.add(mesh);
  // sRGB8 gives dark nebulae good precision in half the space of RGBA16F.
  const target = new THREE.WebGLCubeRenderTarget(quality().skySize, {
    depthBuffer: false, colorSpace: THREE.SRGBColorSpace,
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
  });
  const cam = new THREE.CubeCamera(.1, 10, target);
  cam.coordinateSystem = renderer.coordinateSystem;
  cam.updateCoordinateSystem();
  cam.updateMatrixWorld();
  const clean = () => { mesh.geometry.dispose(); mat.dispose(); };
  return {
    target, bandNormal, clean,
    face(i: number) {
      const prev = renderer.getRenderTarget();
      // Allocate the full mip chain up front, build it only on the last face.
      target.texture.generateMipmaps = i === 0 || i === 5;
      renderer.setRenderTarget(target, i);
      renderer.render(scene, cam.children[i] as THREE.Camera);
      renderer.setRenderTarget(prev);
    },
  };
}

function advance(renderer: THREE.WebGLRenderer, j: Job): boolean {
  const work = j.work ??= startBake(renderer, j);
  work.face(j.face++);
  if (j.face < 6) return false;
  work.clean();
  skies.set(j.key, { target: work.target, bandNormal: work.bandNormal, env: null, key: j.key, users: 0, used: ++clock });
  const idle = [...skies.values()].filter(s => s.users === 0).sort((a,b) => a.used - b.used);
  while (idle.length > (quality().tier === 'high' ? 3 : 1)) {
    const s = idle.shift()!;
    s.env?.dispose();
    s.target.dispose();
    skies.delete(s.key);
  }
  return true;
}

/** Reflections need diffuse light, not a second full-resolution sky. */
function reflection(renderer: THREE.WebGLRenderer, texture: THREE.CubeTexture) {
  const small = new THREE.WebGLCubeRenderTarget(128, { depthBuffer: false, colorSpace: THREE.SRGBColorSpace });
  const scene = new THREE.Scene();
  scene.background = texture;
  new THREE.CubeCamera(.1, 10, small).update(renderer, scene);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromCubemap(small.texture);
  pmrem.dispose();
  small.dispose();
  return env;
}

export function bakeSky(renderer: THREE.WebGLRenderer, look: SystemLook, sun: THREE.Vector3, seed: number): Sky {
  const key = keyOf(look, sun, seed);
  // Finish a partial bake if the pilot gets to a gate early. Other queued
  // destinations belong to the old system and are no longer worth baking.
  const j = jobs.find(x => x.key === key) ?? { key, sun, seed, look, face: 0 };
  for (const other of jobs) if (other !== j && other.work) {
    other.work.clean();
    other.work.target.dispose();
  }
  jobs.length = 0;
  if (!skies.has(key)) while (!advance(renderer, j)) { /* finish the remaining faces */ }
  const sky = skies.get(key)!;
  sky.users++;
  sky.used = ++clock;
  if (supportsHDR(renderer)) sky.env ??= reflection(renderer, sky.target.texture);
  return sky;
}

export function releaseSky(sky: Sky): void {
  sky.users--;
  sky.used = ++clock;
}

export function forgetSkies(): void {
  for (const job of jobs) {
    job.work?.clean();
    job.work?.target.dispose();
  }
  jobs.length = 0;
  for (const sky of skies.values()) {
    sky.env?.dispose();
    sky.target.dispose();
  }
  skies.clear();
}

export function prewarmSky(look: SystemLook, sun: THREE.Vector3, seed: number): void {
  if (quality().tier !== 'high' || jobs.length >= 3) return;
  const key = keyOf(look, sun, seed);
  if (!skies.has(key) && !jobs.some(j => j.key === key)) jobs.push({ key, look, sun, seed, face: 0 });
}

export function pumpSkies(renderer: THREE.WebGLRenderer): void {
  if (jobs.length && advance(renderer, jobs[0])) jobs.shift();
}

/** A direction per screen pixel avoids projecting cube corners at w=0
 * when the camera faces a 45-degree bearing, e.g. Glasswing's Verge Lane. */
export function skyBackdrop(texture: THREE.CubeTexture) {
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2,2), new THREE.ShaderMaterial({
    uniforms: { skyMap: { value: texture } },
    depthTest: false, depthWrite: false,
    vertexShader: `
      varying vec3 direction;
      void main(){
        vec2 scale = vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
        direction = vec3(position.xy/scale,-1.) * mat3(viewMatrix);
        gl_Position = vec4(position.xy,1.,1.);
      }`,
    fragmentShader: `
      uniform samplerCube skyMap;
      varying vec3 direction;
      void main(){ gl_FragColor = textureCube(skyMap, direction); }`,
  }));
  sky.frustumCulled = false;
  sky.userData.noShadow = true;
  sky.renderOrder = -100;
  return sky;
}

/** Bright stars and open clusters, sized according to their apparent brightness. */
export function buildStars(seed: number, look: SystemLook, bandNormal: THREE.Vector3): THREE.Points {
  const rnd = makeRng(seed);
  const pos: number[] = [], col: number[] = [], size: number[] = [];
  const v = new THREE.Vector3();
  const cluster = new THREE.Vector3();
  const count = look.stars.count;
  for (let i = 0; i < count * 2; i++) {
    const z = rnd() * 2 - 1, t = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    v.set(r * Math.cos(t), z, r * Math.sin(t));
    const grouped = i >= count * 1.5;
    if (grouped) {
      if (i % 32 === 0 || !cluster.lengthSq()) cluster.copy(v).addScaledVector(bandNormal, -v.dot(bandNormal)*.65).normalize();
      v.multiplyScalar(.008 + .08*rnd()**2).add(cluster).normalize();
    }
    pos.push(v.x * 1000, v.y * 1000, v.z * 1000);
    const [cr, cg, cb] = kelvinToRgb(2900 + Math.pow(rnd(), 1.3) * 13000);
    const power = (.125 + rnd() ** 9 * 2.58) * look.stars.brightness * (grouped ? .65 : 1);
    col.push(cr * power, cg * power, cb * power);
    size.push(1.8 + Math.sqrt(power)*1.55 + (power > 2.48 ? 10 : 0));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('size', new THREE.Float32BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { ratio: { value: 1 } },
    vertexShader: `attribute vec3 color; attribute float size; uniform float ratio; varying vec3 vC; varying float spark;
      void main(){ vC = color; spark = step(10., size); gl_PointSize = size*ratio;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `varying vec3 vC; varying float spark;
      void main(){ vec2 q = gl_PointCoord*2. - 1.; float r = dot(q, q); if (r > 1.) discard;
        float light = exp(-r*6.);
        if (spark > .5) light = exp(-r*74.) + .085*exp(-r*5.) + .35*exp(-min(abs(q.x), abs(q.y))*34.)*(1.-r);
        gl_FragColor = vec4(vC*light, 1.); }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.onBeforeRender = (renderer) => {
    mat.uniforms.ratio.value = THREE.MathUtils.clamp((renderer.getRenderTarget()?.height ?? innerHeight) / 900, .75, 1.65);
  };
  pts.renderOrder = -10;
  pts.frustumCulled = false;
  return pts;
}
