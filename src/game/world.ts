import * as THREE from 'three';
import { hash, makeRng } from '../sim/rng';
import type { GateDef, LaneDef, PlanetDef, StationDef, SystemDef, Vec3 } from '../sim/types';
import { dispose, glow } from './ships';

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

/** The nebula is drawn once into a cubemap, then reused as background and as reflections. */
function bakeSky(renderer: THREE.WebGLRenderer, def: SystemDef) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      a: { value: new THREE.Color(def.nebula[0]) },
      b: { value: new THREE.Color(def.nebula[1]) },
      sunC: { value: new THREE.Color(def.sun.color) },
      sunD: { value: v3(def.sun.pos).normalize() },
      seed: { value: Math.abs(hash(def.id) % 97) },
    },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 a,b,sunC,sunD; uniform float seed; ${NOISE}
      void main(){
        vec3 p = normalize(d); vec3 q = p*2.1+seed;
        float w = fbm(q + 1.6*fbm(q*1.4));
        float e = p.y*1.1 + .35*sin(p.x*2.+seed);
        float band = exp(-e*e*3.5);
        float m = smoothstep(.42,.85,w) * (.25+band);
        float k = smoothstep(.35,.7,fbm(q*1.7+9.));
        vec3 c = mix(a,b,k)*m*1.9 + a*.05;
        c *= 1. - .75*smoothstep(.5,.75,fbm(q*3.1+4.))*band;
        c += sunC * pow(max(dot(p,sunD),0.),24.)*.18;
        gl_FragColor = vec4(c,1.);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat);
  const scene = new THREE.Scene();
  scene.add(sky);
  const target = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType });
  new THREE.CubeCamera(0.1, 100, target).update(renderer, scene);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromCubemap(target.texture);
  pmrem.dispose();
  dispose(sky);
  return { target, env };
}

function buildStars(seed: number): THREE.Points {
  const rnd = makeRng(seed);
  const pos: number[] = [];
  const col: number[] = [];
  for (let i = 0; i < 4200; i++) {
    const z = rnd() * 2 - 1;
    const t = rnd() * Math.PI * 2;
    const r = Math.sqrt(1 - z * z);
    pos.push(r * Math.cos(t) * 1000, z * 1000, r * Math.sin(t) * 1000);
    const b = 0.15 + Math.pow(rnd(), 9) * 2.4;
    const warm = rnd();
    col.push(b * (0.8 + warm * 0.3), b * 0.92, b * (1.15 - warm * 0.35));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const pts = new THREE.Points(
    geo,
    new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, depthTest: false, depthWrite: false }),
  );
  pts.renderOrder = -10;
  pts.frustumCulled = false;
  return pts;
}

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

function planetTexture(def: PlanetDef): THREE.DataTexture {
  const W = 512, H = 256;
  const n = noise3(def.seed);
  const data = new Uint8Array(W * H * 4);
  const lo = new THREE.Color(def.low).convertLinearToSRGB();
  const hi = new THREE.Color(def.high).convertLinearToSRGB();
  for (let y = 0; y < H; y++) {
    const lat = (y / H - 0.5) * Math.PI;
    for (let x = 0; x < W; x++) {
      const lon = (x / W) * Math.PI * 2;
      let px = Math.cos(lat) * Math.cos(lon) * 2 + 9;
      let py = Math.sin(lat) * 2 + 9;
      let pz = Math.cos(lat) * Math.sin(lon) * 2 + 9;
      let a = 0.5, s = 0;
      for (let o = 0; o < 6; o++) {
        s += a * n(px, py, pz);
        px *= 2.1; py *= 2.1; pz *= 2.1; a *= 0.5;
      }
      const t = Math.min(1, Math.max(0, (s - 0.36) * 3.4));
      const ice = Math.max(0, Math.abs(lat) - 1.2 + (s - 0.5)) * 4;
      const ch = (p: number, q: number) => Math.min(255, (p + (q - p) * t + ice) * 255);
      data.set([ch(lo.r, hi.r), ch(lo.g, hi.g), ch(lo.b, hi.b), 255], (y * W + x) * 4);
    }
  }
  const map = new THREE.DataTexture(data, W, H);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.wrapS = THREE.RepeatWrapping;
  map.needsUpdate = true;
  return map;
}

function buildPlanet(def: PlanetDef, sun: THREE.Vector3): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(v3(def.pos));
  const ground = new THREE.MeshStandardMaterial({ map: planetTexture(def), roughness: 0.95, metalness: 0, envMapIntensity: 0.3 });
  g.add(new THREE.Mesh(new THREE.SphereGeometry(def.radius, 96, 64), ground));
  const air = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { c: { value: new THREE.Color(def.air) }, sun: { value: sun.clone().sub(g.position).normalize() } },
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 n, v;
      void main(){
        vec4 w = modelMatrix*vec4(position,1.);
        n = normalize(position); v = normalize(cameraPosition-w.xyz);
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 n, v; uniform vec3 c, sun;
      void main(){
        #include <logdepthbuf_fragment>
        float f = pow(clamp(-dot(normalize(n),normalize(v))*2.4,0.,1.),2.2);
        gl_FragColor = vec4(c*f*(.04+max(0.,dot(normalize(n),sun)+.2)),1.);
      }`,
  });
  g.add(new THREE.Mesh(new THREE.SphereGeometry(def.radius * 1.07, 96, 64), air));
  return g;
}

/** A dark panel texture with scattered lit windows. */
function windowTexture(seed: number): THREE.CanvasTexture {
  const rnd = makeRng(seed);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 256, 128);
  for (let y = 6; y < 128; y += 12) {
    for (let x = 3; x < 256; x += 8) {
      if (rnd() > 0.33) continue;
      g.fillStyle = rnd() < 0.8 ? '#ffca85' : '#9fd8ff';
      g.globalAlpha = 0.3 + rnd() * 0.7;
      g.fillRect(x, y, 4, 4);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function buildStation(def: StationDef): THREE.Group {
  const g = new THREE.Group();
  const seed = hash(def.id);
  const rnd = makeRng(seed);
  g.position.copy(v3(def.pos));
  const lit = new THREE.MeshStandardMaterial({ color: '#69737c', metalness: 0.6, roughness: 0.55, emissive: '#ffffff', emissiveMap: windowTexture(seed), emissiveIntensity: 1.5 });
  const plain = new THREE.MeshStandardMaterial({ color: '#3e464e', metalness: 0.7, roughness: 0.5, flatShading: true });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = g) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  add(new THREE.CylinderGeometry(45, 45, 260, 20), lit);
  add(new THREE.CylinderGeometry(70, 30, 50, 20), plain, 0, 150);
  add(new THREE.CylinderGeometry(22, 60, 70, 20), plain, 0, -160);
  const spin = new THREE.Group();
  g.add(spin);
  const R = 160 + rnd() * 50;
  const arms = 3 + Math.floor(rnd() * 3);
  add(new THREE.TorusGeometry(R, 17, 10, 64), lit, 0, 0, 0, spin).rotation.x = Math.PI / 2;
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
  add(new THREE.CylinderGeometry(1.5, 1.5, 130, 5), plain, 0, 235);
  const blink = ([[300, '#ff5a4a'], [-200, '#ff5a4a'], [178, '#ffd9a0']] as [number, string][]).map(([y, c]) => {
    const s = glow(c, 60, 2);
    s.position.y = y;
    g.add(s);
    return s;
  });
  g.userData.update = (t: number) => {
    spin.rotation.y = t * 0.05;
    blink.forEach((s, i) => (s.material.opacity = i === 2 ? 0.5 : Math.sin(t * 2.4 + i * 2) > 0.6 ? 1 : 0.06));
  };
  return g;
}

function buildGate(def: GateDef, inward: THREE.Vector3): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(v3(def.pos));
  g.lookAt(inward);
  const steel = new THREE.MeshStandardMaterial({ color: '#59636d', metalness: 0.8, roughness: 0.4, flatShading: true });
  const hot = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#7fc8ff', emissiveIntensity: 2.4 });
  g.add(new THREE.Mesh(new THREE.TorusGeometry(230, 24, 8, 48), steel), new THREE.Mesh(new THREE.TorusGeometry(204, 4, 8, 64), hot));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.BoxGeometry(90, 34, 110), steel);
    b.position.set(Math.cos(a) * 262, Math.sin(a) * 262, 0);
    b.rotation.z = a;
    g.add(b);
  }
  const swirl = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 } },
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
      varying vec2 p; uniform float t; ${NOISE}
      void main(){
        #include <logdepthbuf_fragment>
        float r = length(p), a = atan(p.y,p.x) + t*.25 + 2.5/(r+.25);
        float f = fbm(vec3(cos(a)*2.,sin(a)*2.,r*3.-t*.5));
        float m = smoothstep(.35,.8,f)*(1.-smoothstep(.75,1.,r))*smoothstep(.05,.5,r);
        gl_FragColor = vec4(mix(vec3(.08,.25,.5),vec3(.5,.85,1.),f)*m*1.5,1.);
      }`,
  });
  g.add(new THREE.Mesh(new THREE.CircleGeometry(205, 48), swirl));
  g.userData.update = (t: number) => (swirl.uniforms.t.value = t);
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
  private animated: THREE.Object3D[] = [];
  private stars: THREE.Points;
  private dust: THREE.Points;
  private dustSeed = Float32Array.from({ length: DUST * 3 }, () => Math.random() * DUST_BOX);
  private sky: ReturnType<typeof bakeSky>;

  constructor(renderer: THREE.WebGLRenderer, def: SystemDef) {
    this.def = def;
    const { scene } = this;
    this.sky = bakeSky(renderer, def);
    scene.background = this.sky.target.texture;
    scene.environment = this.sky.env.texture;
    scene.environmentIntensity = 2.5;

    const sunPos = v3(def.sun.pos);
    const light = new THREE.DirectionalLight(def.sun.color, 3.2);
    light.position.copy(sunPos).normalize();
    scene.add(light, new THREE.AmbientLight(def.ambient, 0.9));
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(def.sun.radius, 48, 32),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(def.sun.color).multiplyScalar(4) }),
    );
    const halo = glow(def.sun.color, def.sun.radius * 7, 0.45);
    sun.position.copy(sunPos);
    halo.position.copy(sunPos);
    scene.add(sun, halo);
    this.solids.push({ pos: sunPos, r: def.sun.radius });

    this.stars = buildStars(hash(def.id));
    scene.add(this.stars);

    for (const p of def.planets) {
      scene.add(buildPlanet(p, sunPos));
      this.solids.push({ pos: v3(p.pos), r: p.radius });
    }
    for (const s of def.stations) {
      this.animate(buildStation(s));
      this.solids.push({ pos: v3(s.pos), r: 95 });
    }
    for (const g of def.gates) this.animate(buildGate(g, v3(def.stations[0].pos)));
    for (const l of def.lanes) this.buildLane(l);
    for (const f of def.fields) this.buildField(v3(f.pos), f.radius, f.count, hash(f.name));

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST * 3), 3));
    this.dust = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: '#9fb4c4', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.55, depthWrite: false }),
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
    const material = new THREE.MeshStandardMaterial({ color: '#59636d', metalness: 0.7, roughness: 0.4, emissive: '#3fa8ff', emissiveIntensity: 0.55 });
    const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(60, 4.5, 8, 28), material, def.rings);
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

  private buildField(center: THREE.Vector3, radius: number, count: number, seed: number) {
    const rnd = makeRng(seed);
    const kinds = 3;
    const mat = new THREE.MeshStandardMaterial({ color: '#75695c', roughness: 0.95, metalness: 0.1, flatShading: true });
    const stations = this.def.stations.map((s) => v3(s.pos));
    const blocked = (p: THREE.Vector3, size: number) =>
      stations.some((s) => s.distanceTo(p) < 550 + size) ||
      this.lanes.some((l) => {
        const t = THREE.MathUtils.clamp(p.clone().sub(l.from).dot(l.dir), 0, l.length);
        return l.from.clone().addScaledVector(l.dir, t).distanceTo(p) < 180 + size;
      });
    for (let k = 0; k < kinds; k++) {
      const geo = new THREE.IcosahedronGeometry(1, 2);
      const p = geo.attributes.position;
      const n = noise3(seed + k);
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize();
        const r = 0.62 + n(v.x * 1.7 + 5, v.y * 1.7 + 5, v.z * 1.7 + 5) * 0.75;
        p.setXYZ(i, v.x * r, v.y * r * 0.8, v.z * r);
      }
      geo.computeVertexNormals();
      const per = Math.floor(count / kinds);
      const mesh = new THREE.InstancedMesh(geo, mat, per);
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
        if (blocked(abs, size)) continue;
        mesh.setMatrixAt(used++, m.compose(at, q, new THREE.Vector3().setScalar(size)));
        this.rocks.push({ pos: abs, r: size * 0.92 });
      }
      mesh.count = used;
      mesh.computeBoundingSphere();
      this.scene.add(mesh);
    }
  }

  update(t: number, cam: THREE.Vector3) {
    for (const o of this.animated) o.userData.update?.(t);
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
    dispose(this.scene);
    this.sky.target.dispose();
    this.sky.env.dispose();
  }
}
