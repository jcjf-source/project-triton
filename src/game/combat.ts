import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FlightBody, IDLE, lead, type FlightStats } from './flight';
import type { EngineVoice } from '../sim/hulls';
import { buildShip, dispose, glow, setEngines, type HullKind } from './ships';
import { quality } from './render/quality';

export const SHOT_SPEED = 900;
const SHOT_LIFE = 1.3;
const MAX_SHOTS = 240;

export type Team = 'player' | 'pirate' | 'civil' | 'unknown';

const VOICE_OF: Record<HullKind, EngineVoice> = {
  scout: 'turbine', fighter: 'howler', freighter: 'diesel', explorer: 'ion', gunship: 'reactor', raider: 'snarl', hauler: 'diesel',
};

/** Anything that flies, shoots or gets shot at, including the player. */
export class Ship {
  name: string;
  team: Team;
  body: FlightBody;
  mesh: THREE.Group;
  hull = 100;
  hullMax = 100;
  shield = 0;
  shieldMax = 0;
  /** Seconds until the shield starts to recover. */
  shieldWait = 0;
  damage = 10;
  radius = 9;
  /** Damage that gets past the shield is divided by this. */
  armor = 1;
  /** Pitch of this ship's gun sound. */
  gunPitch = 1;
  voice: EngineVoice;

  constructor(name: string, team: Team, stats: FlightStats, kind: HullKind, paint: string) {
    this.name = name;
    this.team = team;
    this.body = new FlightBody(stats);
    this.mesh = buildShip(kind, paint);
    this.voice = VOICE_OF[kind];
  }

  hit(damage: number): void {
    this.shieldWait = 4;
    const soaked = Math.min(this.shield, damage);
    this.shield -= soaked;
    this.hull -= (damage - soaked) / this.armor;
  }

  regen(dt: number): void {
    this.shieldWait -= dt;
    if (this.shieldWait <= 0) this.shield = Math.min(this.shieldMax, this.shield + this.shieldMax * 0.12 * dt);
  }

  private shieldFx: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> | null = null;

  /** Light up the shield bubble where a shot struck it. */
  flashShield(at: THREE.Vector3): void {
    if (!this.shieldFx) {
      this.shieldFx = new THREE.Mesh(shieldGeometry(), shieldMaterial());
      this.shieldFx.frustumCulled = false;
      this.mesh.add(this.shieldFx);
    }
    this.mesh.updateMatrixWorld();
    const u = this.shieldFx.material.uniforms;
    u.hit.value.copy(this.mesh.worldToLocal(at.clone())).normalize();
    u.age.value = 0;
    u.strength.value = this.shieldMax ? 0.4 + 0.6 * (this.shield / this.shieldMax) : 0.5;
    this.shieldFx.scale.setScalar((this.radius * 1.15) / this.mesh.scale.x);
  }

  syncMesh(dt = 1 / 60): void {
    if (this.shieldFx) {
      const u = this.shieldFx.material.uniforms;
      u.age.value += dt;
      this.shieldFx.visible = u.age.value < 0.7;
    }
    this.mesh.position.copy(this.body.pos);
    this.mesh.quaternion.copy(this.body.quat);
    setEngines(this.mesh, Math.min(1.4, this.body.vel.length() / this.body.stats.speed));
  }
}

/** How a bolt looks: length and width in metres, HDR colour, and the muzzle flash. */
export interface BoltStyle { len: number; width: number; color: string; glow: number; flash: number }
export const BOLTS: Record<'tack' | 'longnail' | 'sawtooth' | 'pirate', BoltStyle> = {
  tack: { len: 9, width: 0.3, color: '#7fe0ff', glow: 3, flash: 5 },
  longnail: { len: 18, width: 0.2, color: '#e4f4ff', glow: 4.5, flash: 6 },
  sawtooth: { len: 7, width: 0.75, color: '#ffb050', glow: 3.5, flash: 10 },
  pirate: { len: 10, width: 0.36, color: '#ff6a2a', glow: 3, flash: 5 },
};

/** Two crossed quads spanning the old unit box (width on x/y, length on z, uv.y = 1 at the head),
 * plus a wider cap facing along the axis so a bolt seen end-on is still a soft dot. */
function boltGeometry(): THREE.BufferGeometry {
  const a = new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2);
  const b = a.clone().rotateZ(Math.PI / 2);
  const cap = new THREE.PlaneGeometry(1.6, 1.6);
  const parts = [a, b, cap];
  parts.forEach((g, i) => g.setAttribute('cap', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(i === 2 ? 1 : 0), 1)));
  const geo = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return geo;
}

function boltMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute float cap;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vCap;
      varying float vFade;
      void main() {
        vUv = uv;
        vCap = cap;
        vColor = vec3(1.);
        mat4 model = modelMatrix;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #endif
        #ifdef USE_INSTANCING
          model = modelMatrix * instanceMatrix;
        #endif
        mat4 mv = viewMatrix * model;
        vec4 mvPosition = mv * vec4(position, 1.);
        vec3 view = normalize(-mvPosition.xyz);
        vec3 axis = normalize((mv * vec4(0., 0., 1., 0.)).xyz);
        vec3 n = normalize(mat3(mv) * normal);
        float end = abs(dot(axis, view));
        // Ribbons fade as they turn edge-on, the cap only shows near end-on, so neither shows a hard line.
        vFade = cap > .5 ? smoothstep(.75, .98, end) : smoothstep(.05, .6, abs(dot(n, view)));
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vCap;
      varying float vFade;
      void main() {
        #include <logdepthbuf_fragment>
        float x;
        float ends;
        if (vCap > .5) {
          x = length(vUv * 2. - 1.);
          ends = 1.;
        } else {
          // Taper toward the tail, with a short soft fade at the head.
          x = (vUv.x * 2. - 1.) / (.55 + .45 * vUv.y);
          ends = smoothstep(0., .5, vUv.y) * smoothstep(1., .88, vUv.y);
        }
        float xx = x * x;
        vec3 c = vColor * exp(-xx * 4.) * .6 + vec3(1.) * exp(-xx * 40.) * max(vColor.g, .5);
        gl_FragColor = vec4(c * ends * vFade, 1.);
      }`,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
}

interface Shot { pos: THREE.Vector3; vel: THREE.Vector3; life: number; damage: number; from: Ship; style: BoltStyle; color: THREE.Color }

export class Shots {
  mesh: THREE.InstancedMesh;
  private live: Shot[] = [];
  private static Z = new THREE.Vector3(0, 0, 1);

  constructor() {
    this.mesh = new THREE.InstancedMesh(boltGeometry(), boltMaterial(), MAX_SHOTS);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    // Creating instanceColor up front makes the shader compile with USE_INSTANCING_COLOR.
    this.mesh.setColorAt(0, new THREE.Color());
  }

  private colors = new Map<BoltStyle, THREE.Color>();

  fire(from: Ship, muzzle: THREE.Vector3, dir: THREE.Vector3, style: BoltStyle = from.team === 'player' ? BOLTS.tack : BOLTS.pirate): void {
    if (this.live.length >= MAX_SHOTS) this.live.shift();
    let color = this.colors.get(style);
    if (!color) this.colors.set(style, (color = new THREE.Color(style.color).multiplyScalar(style.glow)));
    // Shots inherit the shooter's velocity, which is what lead() assumes.
    this.live.push({ pos: muzzle.clone(), vel: dir.clone().multiplyScalar(SHOT_SPEED).add(from.body.vel), life: SHOT_LIFE, damage: from.damage, from, style, color });
  }

  clear(): void {
    this.live.length = 0;
    this.mesh.count = 0;
  }

  update(dt: number, ships: Ship[], onHit: (ship: Ship, shot: { pos: THREE.Vector3; damage: number; from: Ship }) => void): void {
    const seg = new THREE.Vector3(), rel = new THREE.Vector3();
    this.live = this.live.filter((s) => {
      if ((s.life -= dt) <= 0) return false;
      seg.copy(s.vel).multiplyScalar(dt);
      for (const ship of ships) {
        if (ship === s.from || ship.team === s.from.team || ship.hull <= 0) continue;
        // Closest approach along this frame's path, so fast shots cannot skip through.
        rel.copy(ship.body.pos).sub(s.pos);
        const t = THREE.MathUtils.clamp(rel.dot(seg) / seg.lengthSq(), 0, 1);
        if (rel.addScaledVector(seg, -t).length() < ship.radius) {
          s.pos.addScaledVector(seg, t);
          onHit(ship, s);
          return false;
        }
      }
      s.pos.add(seg);
      return true;
    });
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), size = new THREE.Vector3();
    this.live.forEach((s, i) => {
      q.setFromUnitVectors(Shots.Z, rel.copy(s.vel).normalize());
      // Bolts stretch out of the muzzle over their first few metres instead of popping in full length.
      const grow = Math.min(1, (SHOT_LIFE - s.life) * 12 + 0.25);
      size.set(s.style.width, s.style.width, s.style.len * grow);
      this.mesh.setMatrixAt(i, m.compose(s.pos, q, size));
      this.mesh.setColorAt(i, s.color);
    });
    this.mesh.count = this.live.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

let shieldGeo: THREE.SphereGeometry | null = null;
const shieldGeometry = () => {
  if (!shieldGeo) {
    shieldGeo = new THREE.SphereGeometry(1, 32, 20);
    shieldGeo.userData.shared = true;
  }
  return shieldGeo;
};

/** A fresnel bubble with a bright, rippling spot where it was hit. */
function shieldMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { hit: { value: new THREE.Vector3(0, 0, -1) }, age: { value: 9 }, strength: { value: 1 }, color: { value: new THREE.Color('#6fc8ff') } },
    vertexShader: /* glsl */ `
      varying vec3 vP;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vP = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 hit, color;
      uniform float age, strength;
      varying vec3 vP;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float fade = exp(-age * 6.0);
        float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 3.0);
        float d = acos(clamp(dot(vP, hit), -1.0, 1.0));
        float spot = exp(-d * d * 18.0);
        float ripple = 0.5 + 0.5 * sin(d * 30.0 - age * 40.0);
        float hex = step(0.92, max(abs(sin(vP.x * 40.0)), max(abs(sin(vP.y * 40.0)), abs(sin(vP.z * 40.0)))));
        float a = (rim * 0.35 + spot * (1.2 + ripple * 0.8) + hex * spot * 0.8) * fade * strength;
        gl_FragColor = vec4(color * a * 2.5, 1.0);
      }`,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
}

let ringTex: THREE.CanvasTexture | null = null;
function ringTexture(): THREE.CanvasTexture {
  if (ringTex) return ringTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 60, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.75, 'rgba(255,255,255,0.15)');
  grad.addColorStop(0.92, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  ringTex = new THREE.CanvasTexture(c);
  ringTex.userData.shared = true;
  return ringTex;
}

let debrisGeo: THREE.BufferGeometry | null = null;
const HEAT_START = 3;
const HEAT_TIME = 1.2;
interface Heat { mat: THREE.MeshStandardMaterial; age: number; left: number }

/** Short-lived glowing puffs for hits and explosions. */
export class Sparks {
  group = new THREE.Group();
  private live: { s: THREE.Sprite; vel: THREE.Vector3; life: number; max: number; size: number; grow?: number }[] = [];
  private debris: { m: THREE.Mesh; vel: THREE.Vector3; spin: THREE.Vector3; ember: THREE.Sprite; life: number; heat: Heat }[] = [];
  private heats: Heat[] = [];
  /** Flash lights, made once: adding a light later would recompile every lit material. */
  private lights: THREE.PointLight[];

  constructor() {
    this.lights = Array.from({ length: quality().tier === 'low' ? 1 : 2 }, () => {
      const l = new THREE.PointLight('#ffb070', 0, 400, 2);
      this.group.add(l);
      return l;
    });
  }

  burst(pos: THREE.Vector3, color: string, count: number, size: number, speed: number, life: number, dark = false): void {
    for (let i = 0; i < count; i++) {
      const s = glow(color, size, dark ? 1 : 2, dark);
      s.position.copy(pos);
      this.group.add(s);
      const max = life * (0.5 + Math.random() * 0.5);
      this.live.push({ s, vel: new THREE.Vector3().randomDirection().multiplyScalar(speed * Math.random()), life: max, max, size: size * (0.5 + Math.random()) });
    }
  }

  /** `scale` is about the ship's size: 1 for a fighter, 2 or more for a freighter. */
  explode(pos: THREE.Vector3, scale = 1): void {
    this.burst(pos, '#ffffff', 1, 160 * scale, 0, 0.18);
    this.burst(pos, '#fff2d0', 3, 90 * scale, 5, 0.5);
    this.burst(pos, '#ff8a3a', 22, 34 * scale, 70 * scale, 1.5);
    this.burst(pos, '#2e221c', 12, 60 * scale, 28 * scale, 2.4, true);
    this.burst(pos, '#ffd9a0', 14, 5, 160 * scale, 0.9);
    // Shockwave ring.
    const ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTexture(), color: new THREE.Color('#ffd2a0').multiplyScalar(2.5), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    ring.position.copy(pos);
    this.group.add(ring);
    this.live.push({ s: ring, vel: new THREE.Vector3(), life: 0.9, max: 0.9, size: 1, grow: 260 * scale });
    // Tumbling hull fragments with hot edges.
    if (!debrisGeo) {
      debrisGeo = new THREE.BoxGeometry(1, 0.4, 1.6);
      debrisGeo.userData.shared = true;
    }
    // Light the surroundings with the dimmest pooled light. Decay 2: about 1.6 lux on a hull 50 m away.
    const light = this.lights.reduce((a, b) => (b.intensity < a.intensity ? b : a));
    light.position.copy(pos);
    light.distance = 400 * scale;
    light.intensity = 4000 * scale;
    // Fragments start glowing hot and cool over about a second; one material per blast, shared by its pieces.
    const pieces = 8 + Math.round(6 * scale);
    const heat: Heat = {
      mat: new THREE.MeshStandardMaterial({ color: '#4a4c50', roughness: 0.6, metalness: 0.7, flatShading: true, emissive: '#ff6a20', emissiveIntensity: HEAT_START }),
      age: 0,
      left: pieces,
    };
    this.heats.push(heat);
    for (let i = 0; i < pieces; i++) {
      const m = new THREE.Mesh(debrisGeo, heat.mat);
      m.position.copy(pos);
      m.scale.setScalar((0.6 + Math.random() * 1.8) * scale);
      const ember = glow('#ff9a40', 4 * scale, 2);
      m.add(ember);
      this.group.add(m);
      const vel = new THREE.Vector3().randomDirection().multiplyScalar((20 + Math.random() * 70) * scale);
      this.debris.push({ m, vel, spin: new THREE.Vector3().randomDirection().multiplyScalar(1 + Math.random() * 5), ember, life: 2.5 + Math.random() * 2.5, heat });
    }
  }

  /** Missile exhaust smoke: small, pale and slow to fade. */
  trail(pos: THREE.Vector3): void {
    const s = glow('#8a8682', 3, 0.55, true);
    s.position.copy(pos);
    this.group.add(s);
    this.live.push({ s, vel: new THREE.Vector3().randomDirection().multiplyScalar(3), life: 1.1, max: 1.1, size: 3 });
  }

  /** A soft cloud of cold gas, rolling away from `pos` along `vel`. */
  steam(pos: THREE.Vector3, vel: THREE.Vector3, size: number): void {
    const s = glow('#8fa3b5', size, .34);
    s.position.copy(pos);
    this.group.add(s);
    this.live.push({ s, vel: vel.clone(), life: 1.3, max: 1.3, size });
  }

  /** A puff of smoke or a spark from a damaged hull. */
  smoke(pos: THREE.Vector3, vel: THREE.Vector3, size: number): void {
    const spark = Math.random() < 0.25;
    const s = glow(spark ? '#ffb060' : '#2c2826', spark ? size * 0.5 : size, spark ? 2 : 0.7, !spark);
    s.position.copy(pos).add(new THREE.Vector3().randomDirection().multiplyScalar(size * 0.3));
    this.group.add(s);
    const life = spark ? 0.4 : 1.6;
    this.live.push({ s, vel: vel.clone().multiplyScalar(0.3).add(new THREE.Vector3().randomDirection().multiplyScalar(spark ? 30 : 4)), life, max: life, size });
  }

  update(dt: number): void {
    for (const l of this.lights) {
      if (l.intensity > 0) l.intensity = l.intensity < 1 ? 0 : l.intensity * Math.exp(-dt * 7);
    }
    for (const h of this.heats) {
      h.age += dt;
      const t = Math.min(1, h.age / HEAT_TIME);
      h.mat.emissiveIntensity = HEAT_START * (1 - t) * (1 - t);
    }
    this.live = this.live.filter((p) => {
      p.life -= dt;
      if (p.life <= 0) {
        p.s.removeFromParent();
        p.s.material.dispose();
        return false;
      }
      const k = p.life / p.max;
      p.s.position.addScaledVector(p.vel, dt);
      p.s.material.opacity = k * k;
      p.s.scale.setScalar(p.grow ? p.grow * Math.sqrt(1 - k) + 1 : p.size * (1.6 - k * 0.8));
      return true;
    });
    this.debris = this.debris.filter((d) => {
      d.life -= dt;
      if (d.life <= 0) {
        d.m.removeFromParent();
        d.ember.material.dispose();
        if (--d.heat.left === 0) {
          d.heat.mat.dispose();
          this.heats.splice(this.heats.indexOf(d.heat), 1);
        }
        return false;
      }
      d.m.position.addScaledVector(d.vel, dt);
      d.m.rotation.x += d.spin.x * dt;
      d.m.rotation.y += d.spin.y * dt;
      d.m.rotation.z += d.spin.z * dt;
      d.ember.material.opacity = Math.max(0, Math.min(1, (d.life - 1) / 2));
      if (d.life < 0.6) d.m.scale.multiplyScalar(1 - dt * 3);
      return true;
    });
  }
}

const PIRATE: FlightStats = { speed: 78, boost: 150, cruise: 300, turn: 1.05, accel: 1.8 };
const PIRATE_FAST: FlightStats = { speed: 104, boost: 215, cruise: 320, turn: 1.45, accel: 2.6 };
const HAULER: FlightStats = { speed: 60, boost: 60, cruise: 60, turn: 0.3, accel: 0.6 };
const PIRATE_NAMES = ['Cinder', 'Moth', 'Rook', 'Tally', 'Grist', 'Haw', 'Sable', 'Nettle', 'Vandal', 'Pike'];
const HAULER_NAMES = ['Patient Margaret', 'Second Mortgage', 'Ox of Heaven', 'Slow Thunder', 'Plain Dealing', 'Auntie Vee'];

export const MISSILE_SPEED = 560;
export const MISSILE_DAMAGE = 45;
const MISSILE_TURN = 2.4;
const MISSILE_LIFE = 8;

interface Missile {
  pos: THREE.Vector3; vel: THREE.Vector3; target: Ship | null; from: Ship; life: number; puff: number;
  mesh: THREE.Group; decoy: THREE.Vector3 | null;
}

/** Homing missiles: they accelerate, lead their target with a limited turn rate, and leave smoke. */
export class Missiles {
  group = new THREE.Group();
  live: Missile[] = [];
  private static geo: THREE.CylinderGeometry | null = null;
  private static mat: THREE.MeshStandardMaterial | null = null;

  launch(from: Ship, at: THREE.Vector3, dir: THREE.Vector3, target: Ship | null): void {
    if (!Missiles.geo) {
      Missiles.geo = new THREE.CylinderGeometry(0.22, 0.22, 2.4, 8);
      Missiles.geo.rotateX(Math.PI / 2);
      Missiles.geo.userData.shared = true;
    }
    Missiles.mat ??= new THREE.MeshStandardMaterial({ color: '#c9ced4', roughness: 0.4, metalness: 0.7 });
    const mesh = new THREE.Group();
    mesh.add(new THREE.Mesh(Missiles.geo, Missiles.mat));
    const flame = glow(from.team === 'player' ? '#ffe0a0' : '#ff8060', 5, 3);
    flame.position.z = 1.6;
    mesh.add(flame);
    mesh.position.copy(at);
    this.group.add(mesh);
    this.live.push({ pos: at.clone(), vel: dir.clone().multiplyScalar(120).add(from.body.vel), target, from, life: MISSILE_LIFE, puff: 0, mesh, decoy: null });
  }

  /** Missiles chasing this ship. */
  incoming(ship: Ship): Missile[] {
    return this.live.filter((m) => m.target === ship && !m.decoy);
  }

  /** Flares: each missile chasing `ship` within range may swing onto the decoy instead. */
  flare(ship: Ship, decoy: THREE.Vector3, chance = 0.7): number {
    let fooled = 0;
    for (const m of this.incoming(ship)) {
      if (m.pos.distanceTo(ship.body.pos) < 1100 && Math.random() < chance) {
        m.decoy = decoy.clone();
        fooled++;
      }
    }
    return fooled;
  }

  clear(): void {
    for (const m of this.live) m.mesh.removeFromParent();
    this.live.length = 0;
  }

  update(dt: number, ships: Ship[], sparks: Sparks, onHit: (ship: Ship | null, m: { pos: THREE.Vector3; from: Ship }) => void): void {
    const want = new THREE.Vector3(), fwd = new THREE.Vector3();
    this.live = this.live.filter((m) => {
      m.life -= dt;
      const t = m.target && m.target.hull > 0 && !(m.target as Npc).gone ? m.target : null;
      const speed = Math.min(MISSILE_SPEED, m.vel.length() + 420 * dt);
      fwd.copy(m.vel).normalize();
      if (m.decoy) want.copy(m.decoy).sub(m.pos).normalize();
      else if (t) want.copy(lead(m.pos, new THREE.Vector3(), t.body.pos, t.body.vel, speed)).sub(m.pos).normalize();
      else want.copy(fwd);
      // Turn toward the aim point no faster than the airframe allows.
      const ang = fwd.angleTo(want);
      if (ang > 1e-4) fwd.lerp(want, Math.min(1, (MISSILE_TURN * dt) / ang)).normalize();
      m.vel.copy(fwd).multiplyScalar(speed);
      m.pos.addScaledVector(m.vel, dt);
      m.mesh.position.copy(m.pos);
      m.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), fwd);
      if ((m.puff -= dt) <= 0) {
        m.puff = 0.025;
        sparks.trail(m.pos.clone().addScaledVector(fwd, -1.8));
      }
      const fuse = m.decoy && m.pos.distanceTo(m.decoy) < 20;
      const hit = ships.find((s) => s !== m.from && s.team !== m.from.team && s.hull > 0 && s.body.pos.distanceTo(m.pos) < s.radius + 5);
      if (hit || fuse || m.life <= 0) {
        m.mesh.removeFromParent();
        (m.mesh.children[1] as THREE.Sprite).material.dispose();
        onHit(hit ?? null, m);
        return false;
      }
      return true;
    });
  }
}

export interface AiWorld {
  player: Ship;
  /** False while the player is in a lane, docked or otherwise out of reach. */
  playerReachable: boolean;
  fire: (from: Ship, muzzle: THREE.Vector3, dir: THREE.Vector3) => void;
  /** Launch a missile at the player. Optional: worlds without missiles leave it out. */
  launch?: (from: Ship, at: THREE.Vector3, dir: THREE.Vector3) => void;
}

export abstract class Npc extends Ship {
  gone = false;
  abstract think(dt: number, w: AiWorld): void;
  remove(): void {
    this.gone = true;
    dispose(this.mesh);
  }
}

export class Pirate extends Npc {
  private home: THREE.Vector3;
  private cool = 1 + Math.random();
  private breakT = 0;
  private breakTo = new THREE.Vector3();
  private phase = Math.random() * 6;
  aware = false;
  bounty = 90 + Math.floor(Math.random() * 60);

  constructor(home: THREE.Vector3, at: THREE.Vector3, look?: { name: string; kind: HullKind; paint: string }) {
    // About one pirate in three flies a stolen interceptor: quicker and harder to pin down, but fragile.
    const fast = !look && Math.random() < 0.3;
    super(look?.name ?? PIRATE_NAMES[Math.floor(Math.random() * PIRATE_NAMES.length)], 'pirate', fast ? PIRATE_FAST : PIRATE,
      look?.kind ?? (fast ? 'fighter' : 'raider'), look?.paint ?? (fast ? '#5a1d14' : '#a8371f'));
    this.home = home.clone();
    this.body.pos.copy(at);
    this.hull = this.hullMax = fast ? 38 : 55;
    this.shield = this.shieldMax = fast ? 20 : 25;
    this.damage = fast ? 4.5 : 6;
    this.radius = fast ? 8 : 9;
    if (fast) {
      this.gunPitch = 1.3;
      this.bounty += 40;
    }
  }

  /** Raiders sometimes carry a missile or two. */
  missiles = Math.random() < 0.35 ? 1 + Math.floor(Math.random() * 2) : 0;
  private missileCool = 6 + Math.random() * 6;

  think(dt: number, { player, playerReachable, fire, launch }: AiWorld): void {
    const b = this.body;
    const dist = b.pos.distanceTo(player.body.pos);
    this.aware = playerReachable && dist < (this.aware ? 4200 : 2400);
    this.cool -= dt;
    this.breakT -= dt;
    if (!this.aware) {
      this.phase += dt * 0.12;
      const beat = new THREE.Vector3(Math.cos(this.phase) * 500, Math.sin(this.phase * 2) * 90, Math.sin(this.phase) * 500).add(this.home);
      const s = b.steer(beat);
      b.throttle = 0.6;
      b.step(dt, { ...IDLE, yaw: s.yaw, pitch: s.pitch });
      return;
    }
    if (this.breakT <= 0 && dist < 170) {
      this.breakT = 1.6 + Math.random() * 1.4;
      this.breakTo.randomDirection().multiplyScalar(500).add(b.pos).addScaledVector(b.forward(), 500);
    }
    const breaking = this.breakT > 0;
    const aim = breaking ? this.breakTo : lead(b.pos, b.vel, player.body.pos, player.body.vel, SHOT_SPEED);
    const s = b.steer(aim);
    b.throttle = 1;
    b.step(dt, { ...IDLE, yaw: s.yaw, pitch: s.pitch, boost: breaking || dist > 1100 });
    this.missileCool -= dt;
    if (launch && this.missiles > 0 && this.missileCool <= 0 && !breaking && s.off < 0.35 && dist > 500 && dist < 1600) {
      this.missiles--;
      this.missileCool = 12 + Math.random() * 8;
      launch(this, b.pos.clone().addScaledVector(b.forward(), 6), b.forward());
    }
    if (!breaking && this.cool <= 0 && s.off < 0.14 && dist < 950) {
      this.cool = 0.32 + (Math.random() < 0.15 ? 1.1 : 0);
      const dir = aim.clone().sub(b.pos).normalize().add(new THREE.Vector3().randomDirection().multiplyScalar(0.018)).normalize();
      fire(this, b.pos.clone().addScaledVector(dir, 8), dir);
    }
  }
}

/** Slow traffic between two points. Just there to make the place feel lived in. */
export class Hauler extends Npc {
  private ends: [THREE.Vector3, THREE.Vector3];

  /** `paint` and `scale` let station traffic look like its owners; lane haulers keep the defaults. */
  constructor(a: THREE.Vector3, b: THREE.Vector3, start: number, paint = '#3f6f8f', scale = 2.2) {
    super(HAULER_NAMES[Math.floor(Math.random() * HAULER_NAMES.length)], 'civil', HAULER, 'hauler', paint);
    this.ends = [a, b];
    this.body.pos.lerpVectors(a, b, start);
    this.body.face(b.clone().sub(a));
    this.body.throttle = 1;
    this.radius = 16 * scale / 2.2;
    this.mesh.scale.setScalar(scale);
  }

  think(dt: number): void {
    const s = this.body.steer(this.ends[1]);
    this.body.step(dt, { ...IDLE, yaw: s.yaw, pitch: s.pitch });
    if (this.body.pos.distanceTo(this.ends[1]) < 300) this.ends.reverse();
  }
}

/** Keeps station behind the player. Gone if you turn and close on it, or after a while. */
export class Follower extends Npc {
  static readonly TRAIL = 1400;
  static readonly SHY = 800;
  private life = 45;

  constructor(name: string, at: THREE.Vector3) {
    super(name, 'unknown', PIRATE, 'scout', '#000');
    this.body.pos.copy(at);
    this.mesh.visible = false;
  }

  think(dt: number, { player }: AiWorld): void {
    const want = player.body.forward().multiplyScalar(-Follower.TRAIL).add(player.body.pos);
    this.body.vel.copy(want.sub(this.body.pos)).multiplyScalar(0.5);
    this.body.pos.addScaledVector(this.body.vel, dt);
    this.life -= dt;
    if (this.life < 0 || this.body.pos.distanceTo(player.body.pos) < Follower.SHY) this.remove();
  }
}

/** Flies one straight line, then is not there any more. */
export class Passerby extends Npc {
  private to: THREE.Vector3;

  constructor(paint: string, from: THREE.Vector3, to: THREE.Vector3) {
    super('', 'unknown', { ...PIRATE, speed: 170 }, 'scout', paint);
    this.to = to;
    this.body.pos.copy(from);
    this.body.face(to.clone().sub(from));
    this.body.throttle = 1;
    this.body.vel.copy(this.body.forward()).multiplyScalar(170);
  }

  think(dt: number): void {
    this.body.step(dt, IDLE);
    const left = this.to.clone().sub(this.body.pos);
    if (left.dot(this.body.forward()) < 0) this.remove();
  }
}

/** Holds perfectly still and watches. Goes when you get close, or when you look away long enough. */
export class Witness extends Npc {
  private life: number;

  constructor(name: string, at: THREE.Vector3, life: number) {
    super(name, 'unknown', { ...PIRATE, speed: 0 }, 'scout', '#000');
    this.body.pos.copy(at);
    this.mesh.visible = false;
    this.life = life;
  }

  think(dt: number, { player }: AiWorld): void {
    this.body.vel.set(0, 0, 0);
    this.life -= dt;
    if (this.life < 0 || this.body.pos.distanceTo(player.body.pos) < 700) this.remove();
  }
}
