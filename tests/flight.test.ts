import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FlightBody, IDLE, lead, PLAYER_FLIGHT } from '../src/game/flight';

const run = (b: FlightBody, s: number, c = IDLE) => {
  for (let t = 0; t < s; t += 1 / 60) b.step(1 / 60, c);
};

describe('flight', () => {
  it('faces any direction it is told to', () => {
    for (const d of [[0, 0, -1], [0, 0, 1], [1, 0, 0], [-1, 0.5, 0.2], [0, 1, 0], [0.3, -0.9, 0.1]] as const) {
      const b = new FlightBody(PLAYER_FLIGHT);
      const dir = new Vector3(...d).normalize();
      b.face(dir);
      expect(b.forward().dot(dir)).toBeGreaterThan(0.999);
    }
  });

  it('turns the way the controls say', () => {
    const l = new FlightBody(PLAYER_FLIGHT);
    run(l, 0.5, { ...IDLE, yaw: 1 });
    expect(l.forward().x).toBeLessThan(-0.2);
    const u = new FlightBody(PLAYER_FLIGHT);
    run(u, 0.5, { ...IDLE, pitch: 1 });
    expect(u.forward().y).toBeGreaterThan(0.2);
  });

  it('steers onto a target from anywhere', () => {
    for (const p of [[500, 0, 0], [0, 300, 900], [-200, -800, 100]] as const) {
      const b = new FlightBody(PLAYER_FLIGHT);
      const target = new Vector3(...p).multiplyScalar(100);
      for (let i = 0; i < 360; i++) {
        const s = b.steer(target);
        b.step(1 / 60, { ...IDLE, yaw: s.yaw, pitch: s.pitch });
      }
      expect(b.steer(target).off).toBeLessThan(0.05);
    }
  });

  it('levels its wings', () => {
    const b = new FlightBody(PLAYER_FLIGHT);
    run(b, 0.6, { ...IDLE, roll: 1 });
    const up = () => new Vector3(0, 1, 0).applyQuaternion(b.quat).y;
    expect(up()).toBeLessThan(0.8);
    run(b, 6);
    expect(up()).toBeGreaterThan(0.99);
  });

  it('keeps its momentum while drifting', () => {
    const b = new FlightBody(PLAYER_FLIGHT);
    b.throttle = 1;
    run(b, 3);
    const v = b.vel.clone();
    b.drift = true;
    run(b, 1, { ...IDLE, yaw: 1 });
    expect(b.vel.distanceTo(v)).toBeLessThan(1e-6);
    expect(b.forward().z).toBeGreaterThan(-0.5);
  });

  it('leads a crossing target so the shot lands', () => {
    const to = new Vector3(0, 0, -600);
    const vel = new Vector3(90, 0, 0);
    const aim = lead(new Vector3(), new Vector3(), to, vel, 900);
    const t = aim.length() / 900;
    expect(aim.distanceTo(to.clone().addScaledVector(vel, t))).toBeLessThan(0.01);
  });
});
