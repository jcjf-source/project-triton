import { Group, Quaternion, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { BayState, Berth } from '../src/game/berth';

vi.mock('../src/game/ships', () => ({ glow: () => new Group() }));
const { bayHeading, BAY } = await import('../src/game/berth');
const { DockingScene, sceneLength } = await import('../src/game/docking');

/** Bay space laid straight onto the world, so shots can be read off directly. */
function stub() {
  const states: BayState[] = [];
  const berth = {
    place: (p: Vector3) => p, local: (p: Vector3) => p, facing: new Quaternion(),
    set: (s: BayState) => { states.push(s); }, ripple: () => {}, calm: false,
  } as unknown as Berth;
  return { berth, states };
}
const end = { pos: new Vector3(500, 40, 0), quat: new Quaternion(), speed: 54, view: { pos: new Vector3(500, 45, 22), quat: new Quaternion(), fov: 63 } };
const make = (kind: 'dock' | 'launch', short = false, calm = false) => {
  const { berth, states } = stub();
  return { states, scene: new DockingScene(berth, { kind, short, calm, aspect: 1.78, rest: 4, width: 6, handover: kind === 'launch' ? end : undefined }) };
};

describe('docking scenes', () => {
  it('plays in full once, then short, unless told otherwise', () => {
    expect(sceneLength('auto', false)).toBe('full');
    expect(sceneLength('auto', true)).toBe('short');
    expect(sceneLength('full', true)).toBe('full');
    expect(sceneLength('off', false)).toBeNull();
  });

  it('faces the bay toward the nearest traffic', () => {
    const a = bayHeading([0, 0, 0], [[0, 0, -900], [300, 0, 0]]);
    const out = new Vector3(0, 0, -1).applyAxisAngle(new Vector3(0, 1, 0), a);
    expect(out.x).toBeCloseTo(1);
    expect(bayHeading([0, 0, 0], [[0, 500, 0]])).toBe(0);
  });

  it('gives every cue exactly once, whatever the frame rate', () => {
    for (const kind of ['dock', 'launch'] as const) for (const dt of [.1, 1 / 60, .037]) {
      const { scene } = make(kind), cues: string[] = [];
      for (let i = 0; i < 2000 && !scene.done; i++) cues.push(...scene.step(dt));
      expect(scene.done).toBe(true);
      expect(cues).toEqual(kind === 'dock' ? ['field', 'vent', 'clamp'] : ['doors', 'release', 'vent', 'field']);
    }
  });

  it('keeps the ship inside the walls and never through a shut door', () => {
    for (const kind of ['dock', 'launch'] as const) for (const short of [false, true]) {
      const { scene, states } = make(kind, short);
      while (!scene.done) {
        scene.step(1 / 60);
        scene.dress();
        const p = scene.ship().pos;
        if (p.x > 100) continue; // The handover shot is out in open space.
        if (p.z > -BAY.mouth) {
          expect(Math.abs(p.x)).toBeLessThan(1);
          expect(p.y).toBeGreaterThan(3.9);
          expect(p.y).toBeLessThan(BAY.height - 10);
        }
        if (p.z < -BAY.mouth + 30) expect(states.at(-1)!.door).toBe(1);
      }
    }
  });

  it('hands the helm over exactly where the flight camera already is', () => {
    const { scene } = make('launch');
    while (!scene.done) scene.step(.05);
    expect(scene.ship().pos.distanceTo(end.pos)).toBeLessThan(1e-6);
    expect(scene.view().pos.distanceTo(end.view.pos)).toBeLessThan(1e-6);
    expect(scene.view().quat.angleTo(end.view.quat)).toBeLessThan(1e-6);
    expect(scene.velocity().length()).toBeCloseTo(end.speed);
  });

  it('skips to black at once, and a skipped launch still ends at the handover', () => {
    const { scene } = make('launch');
    scene.step(1);
    scene.skip();
    scene.step(.25);
    expect(scene.done).toBe(true);
    expect(scene.curtain).toBe(1);
    expect(scene.finish().pos.distanceTo(end.pos)).toBeLessThan(1e-6);
  });

  it('holds the camera still inside each shot when motion is reduced', () => {
    const { scene } = make('dock', false, true);
    let last = scene.view().pos, moves = 0;
    while (!scene.done) {
      scene.step(1 / 60);
      const at = scene.view().pos;
      if (at.distanceTo(last) > 1e-6) {
        moves++;
        expect(scene.curtain).toBeGreaterThan(.95);
      }
      last = at;
    }
    expect(moves).toBe(2);
  });
});
