import * as THREE from 'three';
import { HAZARD_INFO } from '../sim/hazards';
import { hash, makeRng } from '../sim/rng';
import type { HazardDef } from '../sim/types';
import { glow } from './ships';

/** A loose cloud of coloured glow, so a hazard can be seen and steered around. */
export function buildHazard(def: HazardDef): THREE.Group {
  const g = new THREE.Group();
  g.position.set(...def.pos);
  const rnd = makeRng(hash(def.id));
  const color = HAZARD_INFO[def.kind].color;
  const puffs: THREE.Sprite[] = [];
  for (let i = 0; i < 18; i++) {
    const s = glow(color, def.radius * (0.35 + rnd() * 0.5), 0.12 + rnd() * 0.1);
    const d = Math.cbrt(rnd()) * def.radius * 0.8;
    s.position.set(...(new THREE.Vector3().randomDirection().multiplyScalar(d).toArray() as [number, number, number]));
    g.add(s);
    puffs.push(s);
  }
  const base = puffs.map((p) => p.material.opacity);
  g.userData.update = (t: number) => {
    puffs.forEach((p, i) => {
      const flick = def.kind === 'ion' ? (Math.sin(t * 9 + i * 3) > 0.92 ? 2.2 : 1) : 1;
      p.material.opacity = base[i] * (0.75 + 0.25 * Math.sin(t * 0.4 + i)) * flick;
    });
  };
  return g;
}
