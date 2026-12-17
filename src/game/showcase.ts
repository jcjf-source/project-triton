import * as THREE from 'three';
import { reduceFlicker } from './comfort';
import { setEngines } from './ships';
import type { Ship } from './combat';
import type { PlanetDef } from '../sim/types';

/** Fly past Halden Prime. Use the real ship, its paint, the planet and its light
 * in the game scene, composing the shot for the available space around the title. */
export function flyby(camera: THREE.PerspectiveCamera, ship: Ship, planet: PlanetDef, time: number) {
  const t = reduceFlicker ? 0 : time;
  const aspect = camera.aspect;
  const portrait = aspect <= 1;
  const short = portrait && innerHeight <= 760;
  const wave = Math.sin(t * .14);
  camera.fov = portrait ? 68 : 54;
  camera.updateProjectionMatrix();
  const span = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.rotation.set(-.12 + .018*wave, .67 + .035*Math.sin(t*.09), -.12, 'YXZ');
  const far = planet.radius / (span * (portrait ? .36 * aspect : .273));
  const near = ship.radius * 1.64 / (span * Math.min(aspect * (portrait ? (short ? .65 : .75) : .405), .8));
  const place = (x: number, y: number, distance: number) =>
    new THREE.Vector3((x-.5)*span*aspect, (.5-y)*span, -1).multiplyScalar(distance).applyQuaternion(camera.quaternion);
  camera.position.set(...planet.pos).sub(place(portrait ? .68 : .758, portrait ? (short ? .205 : .265) : .344, far));
  camera.updateMatrixWorld();
  const mesh = ship.mesh;
  mesh.visible = true;
  mesh.position.copy(camera.position).add(place(portrait ? .51 : .69, (portrait ? (short ? .31 : .376) : .606) + .012*wave, near));
  // Face inwards, slightly banked to show the wing tops.
  mesh.quaternion.copy(camera.quaternion).multiply(new THREE.Quaternion().setFromEuler(
    new THREE.Euler(.43 + .055*wave, .74 + .10*Math.sin(t*.16), -.04 + .08*wave, 'XYZ')));
  setEngines(mesh, .94, t);
}
