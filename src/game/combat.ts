import * as THREE from 'three';
import { FlightBody, IDLE, lead, type FlightStats } from './flight';
import type { EngineVoice } from '../sim/hulls';
import { buildShip, dispose, glow, setEngines, type HullKind } from './ships';

export const SHOT_SPEED = 900;
const SHOT_LIFE = 1.3;
const MAX_SHOTS = 240;

export type Team = 'player' | 'pirate' | 'civil' | 'unknown';

const VOICE_OF: Record<HullKind, EngineVoice> = {
  scout: 'turbine', fighter: 'howler', freighter: 'diesel', explorer: 'ion', raider: 'snarl', hauler: 'diesel',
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

  syncMesh(): void {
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

interface Shot { pos: THREE.Vector3; vel: THREE.Vector3; life: number; damage: number; from: Ship; style: BoltStyle; color: THREE.Color }

export class Shots {
  mesh: THREE.InstancedMesh;
  private live: Shot[] = [];
  private static Z = new THREE.Vector3(0, 0, 1);

  constructor() {
    this.mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
      MAX_SHOTS,
    );
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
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

/** Short-lived glowing puffs for hits and explosions. */
export class Sparks {
  group = new THREE.Group();
  private live: { s: THREE.Sprite; vel: THREE.Vector3; life: number; max: number; size: number }[] = [];

  burst(pos: THREE.Vector3, color: string, count: number, size: number, speed: number, life: number): void {
    for (let i = 0; i < count; i++) {
      const s = glow(color, size, 2);
      s.position.copy(pos);
      this.group.add(s);
      const max = life * (0.5 + Math.random() * 0.5);
      this.live.push({ s, vel: new THREE.Vector3().randomDirection().multiplyScalar(speed * Math.random()), life: max, max, size: size * (0.5 + Math.random()) });
    }
  }

  explode(pos: THREE.Vector3): void {
    this.burst(pos, '#fff2d0', 3, 90, 5, 0.5);
    this.burst(pos, '#ff8a3a', 22, 34, 70, 1.5);
    this.burst(pos, '#7a2f16', 12, 60, 28, 2.4);
  }

  update(dt: number): void {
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
      p.s.scale.setScalar(p.size * (1.6 - k * 0.8));
      return true;
    });
  }
}

const PIRATE: FlightStats = { speed: 78, boost: 150, cruise: 300, turn: 1.05, accel: 1.8 };
const PIRATE_FAST: FlightStats = { speed: 104, boost: 215, cruise: 320, turn: 1.45, accel: 2.6 };
const HAULER: FlightStats = { speed: 60, boost: 60, cruise: 60, turn: 0.3, accel: 0.6 };
const PIRATE_NAMES = ['Cinder', 'Moth', 'Rook', 'Tally', 'Grist', 'Haw', 'Sable', 'Nettle', 'Vandal', 'Pike'];
const HAULER_NAMES = ['Patient Margaret', 'Second Mortgage', 'Ox of Heaven', 'Slow Thunder', 'Plain Dealing', 'Auntie Vee'];

export interface AiWorld {
  player: Ship;
  /** False while the player is in a lane, docked or otherwise out of reach. */
  playerReachable: boolean;
  fire: (from: Ship, muzzle: THREE.Vector3, dir: THREE.Vector3) => void;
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

  think(dt: number, { player, playerReachable, fire }: AiWorld): void {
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

  constructor(a: THREE.Vector3, b: THREE.Vector3, start: number) {
    super(HAULER_NAMES[Math.floor(Math.random() * HAULER_NAMES.length)], 'civil', HAULER, 'hauler', '#3f6f8f');
    this.ends = [a, b];
    this.body.pos.lerpVectors(a, b, start);
    this.body.face(b.clone().sub(a));
    this.body.throttle = 1;
    this.radius = 16;
    this.mesh.scale.setScalar(2.2);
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
