/*
 * The things a story step puts in space for you: the ship you escort or tail,
 * the pieces you collect, and the circle you hold. The rules for all of them
 * live in sim/campaign.ts; this only draws them where the story says they are.
 */
import * as THREE from 'three';
import { collectPoints, currentObjective, objectiveSpot, PICKUP, storyActor, storyOf } from '../sim/campaign';
import type { Pilot } from '../sim/pilot';
import { Npc } from './combat';
import type { FlightStats } from './flight';
import { dispose, glow } from './ships';

const ESCORT_PAINT = '#c9a45a';
const TAIL_PAINT = '#3b3f46';
const ACTOR_FLIGHT: FlightStats = { speed: 120, boost: 120, cruise: 120, turn: 1, accel: 1 };

/** A ship the story flies. It goes where the campaign says and can't be shot down. */
export class StoryActor extends Npc {
  constructor(label: string, escort: boolean) {
    super(label, 'civil', ACTOR_FLIGHT, escort ? 'freighter' : 'scout', escort ? ESCORT_PAINT : TAIL_PAINT);
    this.radius = escort ? 20 : 10;
    if (escort) this.mesh.scale.setScalar(1.6);
  }

  /** Moves by the story, not by flying. */
  think(): void {}

  /** Shots pass harmlessly; whether it survives is up to the story. */
  hit(): void {}

  place(pos: readonly number[], dir: readonly number[], dt: number): void {
    const to = new THREE.Vector3(pos[0], pos[1], pos[2]);
    this.body.vel.copy(to).sub(this.body.pos).divideScalar(Math.max(dt, 1e-3));
    if (this.body.vel.lengthSq() > 1e8) this.body.vel.set(0, 0, 0);
    this.body.pos.copy(to);
    this.body.face(new THREE.Vector3(dir[0], dir[1], dir[2]));
  }
}

export class StoryProps {
  private key = '';
  private scene: THREE.Scene | null = null;
  private actor: StoryActor | null = null;
  private pieces = new Map<number, THREE.Object3D>();
  private ring: THREE.LineLoop | null = null;
  private spin = 0;

  /** Puts out whatever the current step needs here, and takes away what it doesn't. */
  sync(p: Pilot, system: string, scene: THREE.Scene, addNpc: (n: Npc) => void): void {
    const s = storyOf(p), o = currentObjective(p);
    const key = `${s.mission}:${s.step}:${s.tries ?? 0}:${system}`;
    if (key === this.key && scene === this.scene && (!this.actor || !this.actor.gone)) return;
    this.clear();
    this.key = key;
    this.scene = scene;
    if (!o || !('system' in o) || o.system !== system) return;
    const a = storyActor(p);
    if (a) {
      this.actor = new StoryActor(a.label, a.kind === 'escort');
      this.actor.place(a.pos, a.dir, 1);
      addNpc(this.actor);
    }
    for (const c of collectPoints(p)) {
      const g = new THREE.Group();
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(7), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd27a').multiplyScalar(3) }));
      g.add(core, glow('#ffb347', PICKUP * 0.9, 1.4));
      g.position.set(c.pos[0], c.pos[1], c.pos[2]);
      scene.add(g);
      this.pieces.set(c.i, g);
    }
    const spot = objectiveSpot(p);
    if (spot?.area) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < 96; i++) pts.push(new THREE.Vector3(Math.cos((i / 96) * Math.PI * 2) * spot.area, 0, Math.sin((i / 96) * Math.PI * 2) * spot.area));
      this.ring = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: '#7fd4ff', transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      this.ring.position.set(spot.pos[0], spot.pos[1], spot.pos[2]);
      scene.add(this.ring);
    }
  }

  /** Moves the actor and drops pieces you've picked up. */
  update(p: Pilot, dt: number): void {
    this.spin += dt;
    const a = this.actor && storyActor(p);
    if (this.actor && a) this.actor.place(a.pos, a.dir, dt);
    if (this.pieces.size) {
      const left = new Set(collectPoints(p).map((c) => c.i));
      for (const [i, g] of this.pieces) {
        if (left.has(i)) continue;
        g.removeFromParent();
        dispose(g);
        this.pieces.delete(i);
      }
      for (const g of this.pieces.values()) g.children[0].rotation.set(this.spin * 0.7, this.spin, 0);
    }
    if (this.ring) (this.ring.material as THREE.LineBasicMaterial).opacity = 0.42 + Math.sin(this.spin * 2) * 0.12;
  }

  /** The nearest piece still out there, to point the nav at. */
  nearestPiece(at: THREE.Vector3): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    for (const g of this.pieces.values()) if (!best || g.position.distanceToSquared(at) < best.distanceToSquared(at)) best = g.position;
    return best;
  }

  clear(): void {
    this.actor?.remove();
    this.actor = null;
    for (const g of this.pieces.values()) {
      g.removeFromParent();
      dispose(g);
    }
    this.pieces.clear();
    if (this.ring) {
      this.ring.removeFromParent();
      this.ring.geometry.dispose();
      (this.ring.material as THREE.Material).dispose();
      this.ring = null;
    }
    this.key = '';
  }
}
