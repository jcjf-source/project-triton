import { quality } from './render/quality';
import * as THREE from 'three';
import { ringSag } from './comfort';
import { resolveLook, type SystemLook } from '../sim/look';
import { hash, makeRng } from '../sim/rng';
import type { GateDef, LaneDef, StationDef, SystemDef, Vec3 } from '../sim/types';
import { fitUV, hullMaterial, rockMaterial } from './render/materials';
import { buildPlanet, pumpBakes, type PlanetParts } from './render/planet';
import { SYSTEMS } from '../sim/systems';
import { bakeSky, buildStars, prewarmSky, pumpSkies, releaseSky, type Sky } from './render/sky';
import { buildStar, type StarParts } from './render/star';
import { dispose, glow } from './ships';
import { buildHazard } from './hazards';
import { buildLandmark, LANDMARK_RADIUS } from './landmarks';
import { buildStyledStation } from './stations';

export const v3 = (p: Vec3) => new THREE.Vector3(...p);

export interface Solid { pos: THREE.Vector3; r: number }
export interface Lane {
  def: LaneDef;
  from: THREE.Vector3;
  to: THREE.Vector3;
  dir: THREE.Vector3;
  length: number;
}

const NOISE = /* glsl */ `
  float h(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
    return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*n3(p); p=p*2.03+7.1; a*=.5; } return s; }`;

/** Smooth value noise, 0..1. */
function noise3(seed: number) {
  const at = (x: number, y: number, z: number) => {
    let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(seed, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number, z: number) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    const u = s(x - i), v = s(y - j), w = s(z - k);
    return mix(
      mix(mix(at(i, j, k), at(i + 1, j, k), u), mix(at(i, j + 1, k), at(i + 1, j + 1, k), u), v),
      mix(mix(at(i, j, k + 1), at(i + 1, j, k + 1), u), mix(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), u), v),
      w,
    );
  };
}

/** A black texture with rows of lit windows, for the emissive map of station hulls. */
function windowTexture(seed: number): THREE.CanvasTexture {
  const rnd = makeRng(seed);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 512, 256);
  for (let y = 6; y < 256; y += 12) {
    // Whole decks go dark or light together, which reads as people living there.
    const deck = rnd();
    if (deck < 0.25) continue;
    for (let x = 3; x < 512; x += 8) {
      if (rnd() > 0.28 * deck) continue;
      const warm = rnd() < 0.82;
      g.fillStyle = warm ? '#ffc27a' : '#9fd8ff';
      g.globalAlpha = 0.35 + rnd() * 0.65;
      g.fillRect(x, y, 5, 4);
    }
  }
  // A few long strip lights.
  g.globalAlpha = 0.8;
  g.fillStyle = '#d8f0ff';
  for (let i = 0; i < 4; i++) g.fillRect(0, Math.floor(rnd() * 256), 512, 1);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  // Hull UVs repeat every ~24 m (see fitUV); windows should be a few metres apart.
  t.repeat.set(0.25, 0.5);
  return t;
}

function buildStation(def: StationDef): THREE.Group {
  if (def.style && def.style !== 'ring') return buildStyledStation(def, def.style, windowTexture);
  const g = new THREE.Group();
  const seed = hash(def.id);
  const rnd = makeRng(seed);
  g.position.copy(v3(def.pos));
  const lit = hullMaterial({ color: '#b8c0c8', seed: 1 + (seed & 1), emissive: '#ffffff', emissiveMap: windowTexture(seed), emissiveIntensity: 1.6 });
  const plain = hullMaterial({ color: '#8a939c', seed: 3, bare: true });
  const solar = new THREE.MeshPhysicalMaterial({ color: '#13213d', metalness: 0.5, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = g) => {
    const o = new THREE.Mesh(fitUV(geo), m);
    o.castShadow = o.receiveShadow = true;
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  const spin = new THREE.Group();
  g.add(spin);
  const spinners: [THREE.Object3D, number][] = [[spin, 0.05]];
  const styles = ['ring', 'spindle', 'refinery', 'habitat'] as const;
  // Stations with no style get one of four generic shapes; an explicit 'ring' stays a ring.
  const style = def.style === 'ring' ? 'ring' : styles[Math.abs(seed >> 3) % styles.length];
  const lights: [number, number, number, string][] = [];

  if (style === 'ring') {
    add(new THREE.CylinderGeometry(45, 45, 260, 40), lit);
    add(new THREE.CylinderGeometry(70, 30, 50, 40), plain, 0, 150);
    add(new THREE.CylinderGeometry(22, 60, 70, 40), plain, 0, -160);
    const R = 160 + rnd() * 50;
    const arms = 3 + Math.floor(rnd() * 3);
    add(new THREE.TorusGeometry(R, 17, 16, 128), lit, 0, 0, 0, spin).rotation.x = Math.PI / 2;
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * Math.PI * 2;
      add(new THREE.BoxGeometry(R, 9, 13), plain, Math.cos(a) * R * 0.5, 0, Math.sin(a) * R * 0.5, spin).rotation.y = -a;
    }
    for (let i = 0; i < 7; i++) {
      const a = rnd() * Math.PI * 2;
      const y = -100 + rnd() * 200;
      const size = new THREE.BoxGeometry(30 + rnd() * 45, 14 + rnd() * 26, 24 + rnd() * 24);
      add(size, rnd() < 0.5 ? lit : plain, Math.cos(a) * 58, y, Math.sin(a) * 58).rotation.y = -a;
    }
  } else if (style === 'spindle') {
    // A long spine with stacked modules, two counter-rotating rings and solar wings.
    add(new THREE.CylinderGeometry(16, 16, 520, 16), plain);
    for (let y = -200; y <= 200; y += 50) {
      const r = 34 + rnd() * 22;
      add(new THREE.CylinderGeometry(r, r, 34, 24), rnd() < 0.6 ? lit : plain, 0, y);
    }
    const spin2 = new THREE.Group();
    g.add(spin2);
    spinners.push([spin2, -0.08]);
    for (const [grp, y, R] of [[spin, 120, 130], [spin2, -120, 110]] as [THREE.Group, number, number][]) {
      add(new THREE.TorusGeometry(R, 12, 12, 96), lit, 0, y, 0, grp).rotation.x = Math.PI / 2;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + y;
        add(new THREE.BoxGeometry(R, 6, 8), plain, Math.cos(a) * R * 0.5, y, Math.sin(a) * R * 0.5, grp).rotation.y = -a;
      }
    }
    for (const side of [-1, 1]) {
      add(new THREE.BoxGeometry(260, 3, 10), plain, side * 150, 30, 0);
      for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(56, 1.5, 90), solar, side * (60 + i * 62), 30, 0);
    }
    lights.push([0, 270, 0, '#ff5a4a'], [0, -270, 0, '#ff5a4a']);
  } else if (style === 'refinery') {
    // Industrial: tanks, a lattice of girders, hot work lights and a flare stack.
    add(new THREE.CylinderGeometry(60, 60, 140, 32), lit);
    add(new THREE.BoxGeometry(300, 18, 18), plain);
    add(new THREE.BoxGeometry(18, 18, 300), plain);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rnd() * 0.3;
      const d = 110 + rnd() * 50;
      const r = 26 + rnd() * 18;
      add(new THREE.SphereGeometry(r, 24, 16), plain, Math.cos(a) * d, -10 + rnd() * 40, Math.sin(a) * d);
      add(new THREE.CylinderGeometry(3, 3, d, 6), plain, Math.cos(a) * d * 0.5, 0, Math.sin(a) * d * 0.5).rotation.set(Math.PI / 2, 0, -a + Math.PI / 2);
    }
    for (let i = 0; i < 10; i++) {
      const x = -140 + rnd() * 280, z = -140 + rnd() * 280;
      add(new THREE.BoxGeometry(4, 60 + rnd() * 80, 4), plain, x, -60, z);
      lights.push([x, -10 + rnd() * 30, z, '#ffb060']);
    }
    add(new THREE.CylinderGeometry(6, 10, 160, 10), plain, 0, 150);
    const flare = glow('#ff8a3a', 90, 2.2);
    flare.position.y = 240;
    g.add(flare);
    spinners.push([flare, 0]);
    g.userData.flare = flare;
    add(new THREE.TorusGeometry(150, 8, 8, 64), lit, 0, -20, 0, spin).rotation.x = Math.PI / 2;
    spinners[0][1] = 0.02;
  } else {
    // Habitat: a big lit sphere with window bands, docking arms and a ring of pods.
    add(new THREE.SphereGeometry(110, 48, 32), lit);
    add(new THREE.CylinderGeometry(20, 20, 320, 20), plain);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      add(new THREE.BoxGeometry(120, 14, 14), plain, Math.cos(a) * 150, 0, Math.sin(a) * 150).rotation.y = -a;
      add(new THREE.CylinderGeometry(18, 18, 40, 16), lit, Math.cos(a) * 215, 0, Math.sin(a) * 215).rotation.set(Math.PI / 2, 0, -a);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      add(new THREE.SphereGeometry(14, 12, 8), lit, Math.cos(a) * 175, 60, Math.sin(a) * 175, spin);
    }
    add(new THREE.TorusGeometry(175, 3, 6, 64), plain, 0, 60, 0, spin).rotation.x = Math.PI / 2;
  }
  for (const [x, y, z, c] of lights) {
    const s = glow(c, 26, 2);
    s.position.set(x, y, z);
    g.add(s);
  }
  add(new THREE.CylinderGeometry(1.5, 1.5, 130, 5), plain, 0, 235);
  const blink = ([[300, '#ff5a4a'], [-200, '#ff5a4a'], [178, '#ffd9a0']] as [number, string][]).map(([y, c]) => {
    const s = glow(c, 60, 2);
    s.position.y = y;
    g.add(s);
    return s;
  });
  g.userData.update = (t: number) => {
    for (const [o, rate] of spinners) o.rotation.y = t * rate;
    const flare = g.userData.flare as THREE.Sprite | undefined;
    if (flare) flare.scale.setScalar(80 + Math.sin(t * 7) * 6 + Math.sin(t * 13) * 4);
    blink.forEach((s, i) => (s.material.opacity = i === 2 ? 0.5 : Math.sin(t * 2.4 + i * 2) > 0.6 ? 1 : 0.06));
  };
  return g;
}

/** `seep` is shared by every gate in the system: 0 healthy, 1 very wrong. */
function buildGate(def: GateDef, inward: THREE.Vector3, seep: { value: number }): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(v3(def.pos));
  g.lookAt(inward);
  const steel = hullMaterial({ color: '#6a747e', seed: 3, bare: true, flatShading: true });
  const hot = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#7fc8ff', emissiveIntensity: 4 });
  g.add(new THREE.Mesh(fitUV(new THREE.TorusGeometry(230, 24, 8, 48)), steel), new THREE.Mesh(new THREE.TorusGeometry(204, 4, 8, 64), hot));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const b = new THREE.Mesh(fitUV(new THREE.BoxGeometry(90, 34, 110)), steel);
    b.position.set(Math.cos(a) * 262, Math.sin(a) * 262, 0);
    b.rotation.z = a;
    g.add(b);
  }
  const swirl = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, seep },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 p;
      void main(){
        p = position.xy/205.;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec2 p; uniform float t, seep; ${NOISE}
      void main(){
        #include <logdepthbuf_fragment>
        float sick = smoothstep(.1,.8,seep);
        // As it sickens the swirl slows, hitches, and starts to turn back on itself.
        float spin = t*.25*(1.-sick*1.4) + sick*.35*sin(t*3.1)*step(.6, fract(t*.37));
        float r = length(p), a = atan(p.y,p.x) + spin + 2.5/(r+.25);
        float f = fbm(vec3(cos(a)*2.,sin(a)*2.,r*3.-t*.5*(1.-sick*.7)));
        float m = smoothstep(.35,.8,f)*(1.-smoothstep(.75,1.,r))*smoothstep(.05,.5,r);
        vec3 col = mix(vec3(.08,.25,.5),vec3(.5,.85,1.),f);
        col = mix(col, mix(vec3(.25,.04,.05),vec3(.9,.55,.45),f), sick);
        // Dark shapes pressed against the far side of the membrane.
        float press = smoothstep(.62,.7, fbm(vec3(p*3.,t*.08))) * smoothstep(.3,.9,seep);
        gl_FragColor = vec4(col*m*1.5*(1.-press*.9),1.);
      }`,
  });
  g.add(new THREE.Mesh(new THREE.CircleGeometry(205, 48), swirl));
  g.traverse((o) => { if ((o as THREE.Mesh).material === steel) o.castShadow = o.receiveShadow = true; });
  const calm = new THREE.Color('#7fc8ff'), sore = new THREE.Color('#ff6a52');
  g.userData.update = (t: number) => {
    swirl.uniforms.t.value = t;
    const s = seep.value;
    hot.emissive.copy(calm).lerp(sore, THREE.MathUtils.smoothstep(s, 0.15, 0.8));
    // The inner ring sags now and then, deeper the worse it gets. A slow smooth dip, never a flash.
    const sag = ringSag(t);
    hot.emissiveIntensity = 4 * (1 - sag * Math.min(1, s * 1.1) * 0.8);
  };
  return g;
}

const DUST = 500;
const DUST_BOX = 500;

export class World {
  readonly def: SystemDef;
  scene = new THREE.Scene();
  solids: Solid[] = [];
  rocks: Solid[] = [];
  lanes: Lane[] = [];
  readonly look: SystemLook;
  private animated: THREE.Object3D[] = [];
  /** How wrong this system's gates look. Set every frame from the pilot's seepage. */
  readonly gateSeep = { value: 0 };
  private stars: THREE.Points;
  private dust: THREE.Points;
  private dustSeed = Float32Array.from({ length: DUST * 3 }, () => Math.random() * DUST_BOX);
  private sky: Sky;
  private suns: StarParts[] = [];
  private planets: PlanetParts[] = [];
  private light: THREE.DirectionalLight;
  private sunDir: THREE.Vector3;
  private shadowSweep = 0;
  private renderer: THREE.WebGLRenderer;
  private lastT = 0;
  private shadowBasis = new THREE.Matrix4();
  private shadowInv = new THREE.Matrix4();
  private snap = new THREE.Vector3();
  private zero = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);
  private lastCam = new THREE.Vector3();
  private camSpeed = 0;

  constructor(renderer: THREE.WebGLRenderer, def: SystemDef) {
    this.def = def;
    this.renderer = renderer;
    const { scene } = this;
    const look = (this.look = resolveLook(def));
    const sunPos = v3(def.sun.pos);
    // One direction for the whole system, so planets, rings and haze all agree on where the light comes from.
    this.sunDir = sunPos.clone().normalize();

    this.sky = bakeSky(renderer, look, this.sunDir, hash(def.id));
    scene.background = this.sky.target.texture;
    scene.environment = this.sky.env.texture;
    scene.environmentIntensity = 3;

    // The sun's light follows the camera so a small, sharp shadow map covers whatever is nearby.
    const light = (this.light = new THREE.DirectionalLight(def.sun.color, 4.2));
    light.castShadow = true;
    light.shadow.mapSize.setScalar(quality().shadowMap);
    const sc = light.shadow.camera;
    sc.left = sc.bottom = -800;
    sc.right = sc.top = 800;
    sc.near = 10;
    sc.far = 9000;
    light.shadow.bias = -0.0004;
    light.shadow.normalBias = 0.6;
    light.shadow.radius = 3;
    // A soft fill from the far side, tinted by the sky, so shadowed hulls keep their shape.
    const fillColor = new THREE.Color(look.nebula.colors[0]).lerp(new THREE.Color(def.ambient), 0.5);
    fillColor.multiplyScalar(1 / Math.max(fillColor.r, fillColor.g, fillColor.b, 0.05));
    const skyFill = new THREE.DirectionalLight(fillColor, 0.45);
    skyFill.position.copy(this.sunDir).negate().add(new THREE.Vector3(0, 0.6, 0)).normalize();
    scene.add(light, light.target, skyFill, new THREE.AmbientLight(def.ambient, 0.5));

    const sun = buildStar(sunPos, def.sun.radius, def.sun.color, look.corona);
    this.suns.push(sun);
    scene.add(sun.group);
    this.solids.push({ pos: sunPos, r: def.sun.radius });
    if (def.companion) {
      const c = def.companion;
      const second = buildStar(v3(c.pos), c.radius, c.color, look.corona * 0.8);
      this.suns.push(second);
      scene.add(second.group);
      const fill = new THREE.DirectionalLight(c.color, 1.6);
      fill.position.copy(v3(c.pos)).normalize();
      scene.add(fill);
      this.solids.push({ pos: v3(c.pos), r: c.radius });
    }
    scene.userData.look = look;
    scene.userData.sun = { pos: sunPos, radius: def.sun.radius, color: new THREE.Color(def.sun.color) };

    this.stars = buildStars(hash(def.id), look, this.sky.bandNormal);
    // Get the skies behind this system's gates ready while the player flies around.
    for (const gate of def.gates) {
      const next = SYSTEMS[gate.to];
      if (next) prewarmSky(resolveLook(next), v3(next.sun.pos).normalize(), hash(next.id));
    }
    scene.add(this.stars);

    for (const p of def.planets) {
      // Bake the planets that look biggest from the first station first.
      const near = def.stations[0] ? v3(def.stations[0].pos) : new THREE.Vector3();
      const parts = buildPlanet(renderer, p, this.sunDir, quality().planets, p.radius / Math.max(1, v3(p.pos).distanceTo(near) - p.radius));
      parts.group.traverse((o) => (o.userData.noShadow = true));
      this.planets.push(parts);
      scene.add(parts.group);
      this.solids.push({ pos: v3(p.pos), r: p.radius });
    }
    for (const s of def.stations) {
      this.animate(buildStation(s));
      this.solids.push({ pos: v3(s.pos), r: 95 });
    }
    for (const h of def.hazards ?? []) this.animate(buildHazard(h));
    for (const l of def.landmarks ?? []) {
      this.animate(buildLandmark(l));
      this.solids.push({ pos: v3(l.pos), r: LANDMARK_RADIUS[l.kind] });
    }
    for (const g of def.gates) this.animate(buildGate(g, v3(def.stations[0].pos), this.gateSeep));
    for (const l of def.lanes) this.buildLane(l);
    for (const f of def.fields) this.buildField(v3(f.pos), f.radius, f.count, hash(f.name), (f as { color?: string }).color ?? '#75695c');

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST * 3), 3));
    this.dust = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: look.dust, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    this.dust.frustumCulled = false;
    scene.add(this.dust);
  }

  private animate(o: THREE.Object3D) {
    this.scene.add(o);
    this.animated.push(o);
  }

  private buildLane(def: LaneDef) {
    const from = v3(def.from);
    const to = v3(def.to);
    const dir = to.clone().sub(from);
    const length = dir.length();
    dir.normalize();
    const material = hullMaterial({ color: '#6a747e', seed: 3, bare: true, emissive: '#3fa8ff', emissiveIntensity: 0.35 });
    const rings = new THREE.InstancedMesh(fitUV(new THREE.TorusGeometry(60, 4.5, 12, 48), 12), material, def.rings);
    rings.castShadow = rings.receiveShadow = true;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    const one = new THREE.Vector3(1, 1, 1);
    // Instances are relative to the mesh, which keeps the numbers small on the GPU.
    rings.position.copy(from);
    for (let i = 0; i < def.rings; i++) {
      const at = dir.clone().multiplyScalar((length * i) / (def.rings - 1));
      rings.setMatrixAt(i, new THREE.Matrix4().compose(at, q, one));
      for (const [x, c] of [[-60, '#5effa0'], [60, '#ff6a5a']] as [number, string][]) {
        const s = glow(c, 38, 1.8);
        s.position.copy(from).add(at).add(new THREE.Vector3(x, 0, 0).applyQuaternion(q));
        this.scene.add(s);
      }
    }
    rings.computeBoundingSphere();
    this.scene.add(rings);
    this.lanes.push({ def, from, to, dir, length });
  }

  private buildField(center: THREE.Vector3, radius: number, count: number, seed: number, color: string) {
    const rnd = makeRng(seed);
    const kinds = 6;
    const mat = rockMaterial('#ffffff');
    const base = new THREE.Color(color);
    const tint = new THREE.Color();
    const stations = this.def.stations.map((s) => v3(s.pos));
    const blocked = (p: THREE.Vector3, size: number) =>
      stations.some((s) => s.distanceTo(p) < 550 + size) ||
      this.lanes.some((l) => {
        const t = THREE.MathUtils.clamp(p.clone().sub(l.from).dot(l.dir), 0, l.length);
        return l.from.clone().addScaledVector(l.dir, t).distanceTo(p) < 180 + size;
      });
    for (let k = 0; k < kinds; k++) {
      const geo = new THREE.IcosahedronGeometry(1, 3);
      const p = geo.attributes.position;
      const n = noise3(seed + k);
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize();
        const big = n(v.x * 1.7 + 5, v.y * 1.7 + 5, v.z * 1.7 + 5);
        const small = n(v.x * 5 + 9, v.y * 5 + 9, v.z * 5 + 9);
        // Half the kinds are blocky and faceted (folded noise), half rounded.
        const facet = k % 2 ? Math.abs(n(v.x * 2.6 + 1, v.y * 2.6 + 1, v.z * 2.6 + 1) - 0.5) * -0.5 : 0;
        const r = 0.62 + big * 0.75 + (small - 0.5) * 0.12 + facet;
        p.setXYZ(i, v.x * r, v.y * r * (0.7 + 0.1 * k), v.z * r);
      }
      geo.computeVertexNormals();
      const per = Math.floor(count / kinds);
      const mesh = new THREE.InstancedMesh(geo, mat, per);
      mesh.castShadow = mesh.receiveShadow = true;
      const m = new THREE.Matrix4();
      mesh.position.copy(center);
      let used = 0;
      for (let i = 0; i < per; i++) {
        const a = rnd() * Math.PI * 2;
        const d = Math.sqrt(rnd()) * radius;
        const size = 18 + Math.pow(rnd(), 3) * 190;
        const at = new THREE.Vector3(Math.cos(a) * d, (rnd() - 0.5) * radius * 0.35, Math.sin(a) * d);
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6));
        const abs = at.clone().add(center);
        const stretch = new THREE.Vector3(0.75 + rnd() * 0.5, 0.75 + rnd() * 0.5, 0.75 + rnd() * 0.5);
        const reach = Math.max(stretch.x, stretch.y, stretch.z);
        if (blocked(abs, size * reach)) continue;
        // Each rock a slightly different shade, some darker and some more weathered.
        tint.copy(base).multiplyScalar(0.7 + rnd() * 0.5).offsetHSL((rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.1, 0);
        mesh.setColorAt(used, tint);
        mesh.setMatrixAt(used++, m.compose(at, q, stretch.multiplyScalar(size)));
        this.rocks.push({ pos: abs, r: size * 0.92 * reach });
      }
      mesh.count = used;
      mesh.computeBoundingSphere();
      this.scene.add(mesh);
    }
  }

  update(t: number, cam: THREE.Vector3) {
    // Camera speed, smoothed, for the post stack's speed blur.
    const dt = t - this.lastT;
    if (dt > 0 && dt < 0.5) {
      const v = cam.distanceTo(this.lastCam) / dt;
      this.camSpeed += (Math.min(v, 6000) - this.camSpeed) * Math.min(1, dt * 4);
    }
    this.lastT = t;
    this.lastCam.copy(cam);
    this.scene.userData.camSpeed = this.camSpeed;
    if (!pumpBakes(this.renderer)) pumpSkies(this.renderer);
    for (const o of this.animated) o.userData.update?.(t);
    for (const s of this.suns) s.update(t, cam);
    for (const p of this.planets) p.update(t);
    // Snap the shadow camera to whole shadow-map texels, so shadows don't crawl as the camera moves.
    const sc = this.light.shadow.camera;
    const texel = (sc.right - sc.left) / this.light.shadow.mapSize.x;
    this.shadowBasis.lookAt(this.zero, this.sunDir, this.up);
    const local = this.snap.copy(cam).applyMatrix4(this.shadowInv.copy(this.shadowBasis).transpose());
    local.set(Math.round(local.x / texel) * texel, Math.round(local.y / texel) * texel, local.z).applyMatrix4(this.shadowBasis);
    this.light.target.position.copy(local);
    this.light.position.copy(local).addScaledVector(this.sunDir, 4000);
    // Ships come and go, so now and then make sure every lit mesh casts and takes shadows.
    if (--this.shadowSweep <= 0) {
      this.shadowSweep = 30;
      this.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || o.userData.noShadow || o.userData.shadowSet) return;
        o.userData.shadowSet = true;
        if (m.material instanceof THREE.MeshStandardMaterial && !m.material.transparent) m.castShadow = m.receiveShadow = true;
      });
    }
    this.stars.position.copy(cam);
    this.dust.position.copy(cam);
    // Dust wraps around the camera, so there is always some nearby to show speed.
    const p = this.dust.geometry.attributes.position as THREE.BufferAttribute;
    const c = [cam.x, cam.y, cam.z];
    for (let i = 0; i < p.array.length; i++) {
      const d = this.dustSeed[i] - c[i % 3];
      p.array[i] = d - Math.floor(d / DUST_BOX) * DUST_BOX - DUST_BOX / 2;
    }
    p.needsUpdate = true;
  }

  dispose() {
    // Planets and sky go first: their baked textures are cached, so the scene sweep must not free them.
    for (const p of this.planets) p.dispose();
    this.scene.background = null;
    this.scene.environment = null;
    releaseSky(this.sky);
    dispose(this.scene);
  }
}
