import { Quaternion, Vector3 } from 'three';
import { CRUISE_CHARGE } from '../sim/hulls';

export { CRUISE_CHARGE };

export interface Controls {
  /** -1..1. Positive yaw turns left, positive pitch lifts the nose, positive roll banks left. */
  yaw: number;
  pitch: number;
  roll: number;
  strafe: number;
  boost: boolean;
}
export const IDLE: Controls = { yaw: 0, pitch: 0, roll: 0, strafe: 0, boost: false };

export interface FlightStats {
  speed: number; boost: number; cruise: number; turn: number; accel: number;
  /** Roll rate in rad/s (default 2.2) and strafe thrust as a share of top speed (default 0.6). */
  roll?: number; strafe?: number;
}
export const PLAYER_FLIGHT: FlightStats = { speed: 90, boost: 210, cruise: 420, turn: 1.5, accel: 2.2 };

/** Holding boost through an empty cell used to light the burner every other
 * frame. Give it a useful burst of charge before firing again. */
export class Afterburner {
  charging = false;

  request(held: boolean, energy: number): boolean {
    if (!held || energy >= .26) this.charging = false;
    else if (energy <= .02) this.charging = true;
    return held && !this.charging;
  }
}

const UP = new Vector3(0, 1, 0);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const _v = new Vector3();
const _up = new Vector3();
const _q = new Quaternion();

/** Arcade flight: the ship goes where the nose points, unless you cut the drift in. */
export class FlightBody {
  pos = new Vector3();
  vel = new Vector3();
  quat = new Quaternion();
  /** Pitch, yaw, roll rates in ship space. */
  ang = new Vector3();
  throttle = 0;
  drift = false;
  cruise: 'off' | 'charging' | 'on' = 'off';
  cruiseT = 0;
  stats: FlightStats;

  constructor(stats: FlightStats) {
    this.stats = stats;
  }

  forward(out = new Vector3()): Vector3 {
    return out.set(0, 0, -1).applyQuaternion(this.quat);
  }

  /** Point the nose along `dir`, right way up. */
  face(dir: Vector3): void {
    const d = dir.clone().normalize();
    const yaw = Math.atan2(-d.x, -d.z);
    const pitch = Math.asin(clamp(d.y, -1, 1));
    this.quat.setFromAxisAngle(UP, yaw).multiply(_q.setFromAxisAngle(_v.set(1, 0, 0), pitch));
    this.ang.set(0, 0, 0);
  }

  toggleCruise(): void {
    if (this.cruise === 'off') {
      this.cruise = 'charging';
      this.cruiseT = 0;
      this.drift = false;
    } else this.dropCruise();
  }

  dropCruise(): void {
    this.cruise = 'off';
    this.cruiseT = 0;
  }

  step(dt: number, c: Controls): void {
    const turn = this.stats.turn * (this.cruise === 'on' ? 0.45 : 1);
    const ease = 1 - Math.exp(-6 * dt);
    this.ang.x += (clamp(c.pitch, -1, 1) * turn - this.ang.x) * ease;
    this.ang.y += (clamp(c.yaw, -1, 1) * turn - this.ang.y) * ease;

    // Level out gently when the pilot is not rolling, fading to nothing near vertical.
    let roll = c.roll * (this.stats.roll ?? 2.2);
    if (!c.roll) {
      _up.copy(UP).applyQuaternion(_q.copy(this.quat).invert());
      roll = clamp(-Math.atan2(_up.x, _up.y), -1, 1) * Math.hypot(_up.x, _up.y) * 1.2;
    }
    this.ang.z += (roll - this.ang.z) * ease;

    _q.set(this.ang.x * dt * 0.5, this.ang.y * dt * 0.5, this.ang.z * dt * 0.5, 1).normalize();
    this.quat.multiply(_q).normalize();

    if (this.cruise === 'charging' && (this.cruiseT += dt) >= CRUISE_CHARGE) this.cruise = 'on';

    if (!this.drift) {
      const speed = this.cruise === 'on' ? this.stats.cruise : c.boost ? this.stats.boost : this.stats.speed * this.throttle;
      this.forward(_v).multiplyScalar(speed);
      if (c.strafe) _v.add(_up.set(1, 0, 0).applyQuaternion(this.quat).multiplyScalar(c.strafe * this.stats.speed * (this.stats.strafe ?? 0.6)));
      this.vel.lerp(_v, 1 - Math.exp(-this.stats.accel * (this.cruise === 'on' ? 0.5 : 1) * dt));
    }
    this.pos.addScaledVector(this.vel, dt);
  }

  /** Stick input that turns the nose toward a point. `off` is the angle still to go. */
  steer(target: Vector3, gain = 2.5): { yaw: number; pitch: number; off: number } {
    _v.copy(target).sub(this.pos).applyQuaternion(_q.copy(this.quat).invert());
    const flat = Math.hypot(_v.x, _v.z);
    return {
      yaw: clamp(Math.atan2(-_v.x, -_v.z) * gain, -1, 1),
      pitch: clamp(Math.atan2(_v.y, flat) * gain, -1, 1),
      off: Math.atan2(Math.hypot(_v.x, _v.y), -_v.z),
    };
  }
}

/** Where to aim so a shot of `speed` meets a target moving at constant velocity. */
export function lead(from: Vector3, fromVel: Vector3, to: Vector3, toVel: Vector3, speed: number): Vector3 {
  const r = to.clone().sub(from);
  const v = toVel.clone().sub(fromVel);
  const a = v.dot(v) - speed * speed;
  const b = 2 * r.dot(v);
  const c = r.dot(r);
  let t = 0;
  const d = b * b - 4 * a * c;
  if (Math.abs(a) > 1e-6 && d >= 0) {
    const s = Math.sqrt(d);
    const hits = [(-b - s) / (2 * a), (-b + s) / (2 * a)].filter((x) => x > 0);
    if (hits.length) t = Math.min(...hits);
  }
  return to.clone().addScaledVector(v, t);
}
