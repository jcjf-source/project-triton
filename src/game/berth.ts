import * as THREE from 'three';
import { hash, makeRng } from '../sim/rng';
import type { StationDef, StationStyle, Vec3 } from '../sim/types';
import { joinPlates } from './render/assembly';
import { quality } from './render/quality';
import { fitUV, hullMaterial } from './render/materials';
import { glow } from './ships';

/*
 * The hangar every station docks ships in. It hangs from a pier below the station's
 * widest parts, whatever shape the station is, with its mouth toward the nearest lane.
 *
 * Bay space: the origin is the middle of the landing pad at floor level, +y is up and
 * -z points out through the mouth. Docking scenes are written in it.
 */

/** Inside of the bay, in metres. The mouth is at -MOUTH and the back wall at +BACK. */
export const BAY = { half: 34, height: 36, mouth: 72, back: 36 };
/** From the station's axis to the pad. */
const REACH = 250;

/** Height of the bay floor below the station's centre. Clear of rings, decks and booms. */
const DROP: Record<StationStyle, number> = {
  ring: 104, spire: 86, rock: 104, hulk: 190, platform: 118, yard: 134, observatory: 112, beacon: 150, fortress: 136, ship: 128,
};
/** Stations without a style may be a refinery, whose warehouse ring sits low. */
const PLAIN_DROP = 104;

/** Which way a station's bay faces: level, toward the nearest of the places ships come from. */
export function bayHeading(from: Vec3, traffic: Vec3[]): number {
  let best = Infinity, heading = 0;
  for (const p of traffic) {
    const x = p[0] - from[0], z = p[2] - from[2], d = Math.hypot(x, p[1] - from[1], z);
    // Straight overhead gives no heading.
    if (d >= best || Math.hypot(x, z) < 1) continue;
    best = d;
    heading = Math.atan2(-x, -z);
  }
  return heading;
}

export interface BayState {
  /** 0 shut, 1 open. */
  door: number;
  /** 0 folded back against the walls, 1 holding the ship. */
  clamps: number;
  /** 0 amber, moving; 1 green, safe. */
  ready: number;
  /** How bright the working lights are. */
  lights: number;
}

export class Berth {
  readonly root = new THREE.Group();
  private bay = new THREE.Group();
  private detail = new THREE.Group();
  private doors: THREE.Group[] = [];
  private arms: THREE.Group[] = [];
  private status = new THREE.MeshBasicMaterial();
  private guides: THREE.Sprite[] = [];
  private field: THREE.ShaderMaterial;
  private lamps: THREE.PointLight[];
  private at = new THREE.Vector3();
  private still = false;

  constructor(def: StationDef, traffic: Vec3[], lamps: THREE.PointLight[]) {
    this.lamps = lamps;
    const { root, bay, detail, doors, arms, status } = this;
    const { half, height, mouth, back } = BAY;
    const rnd = makeRng(hash(def.id) + 77);
    const drop = def.style ? DROP[def.style] : PLAIN_DROP;
    root.position.set(...def.pos);
    root.rotation.y = bayHeading(def.pos, traffic);
    bay.position.set(0, -drop, -REACH);
    root.add(bay);
    bay.add(detail);

    const shell = hullMaterial({ color: '#8b949d', seed: 3, bare: true });
    const wall = hullMaterial({ color: '#66717c', seed: 1 + (hash(def.id) & 1) });
    const dark = hullMaterial({ color: '#46515d', seed: 3, bare: true });
    const trim = hullMaterial({ color: '#c8823a', seed: 2 });
    const white = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.3, 2.5, 2.7) });
    const amber = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, .95, .2) });
    const paint = new THREE.MeshStandardMaterial({ color: '#d9a13c', roughness: .75, metalness: 0 });
    const glass = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, .78, .42) });
    const box = (to: THREE.Object3D, m: THREE.Material, w: number, h: number, l: number, x: number, y: number, z: number) => {
      const o = new THREE.Mesh(fitUV(new THREE.BoxGeometry(w, h, l), 52), m);
      o.position.set(x, y, z);
      o.castShadow = o.receiveShadow = m !== white && m !== amber && m !== glass && m !== status;
      to.add(o);
      return o;
    };

    // Shell.
    const depth = mouth + back, mid = (back - mouth) / 2;
    box(bay, shell, half * 2 + 12, 6, depth, 0, -3, mid);
    box(bay, shell, half * 2 + 12, 6, depth, 0, height + 3, mid);
    for (const s of [-1, 1]) box(bay, wall, 6, height, depth, s * (half + 3), height / 2, mid);
    box(bay, wall, half * 2 + 12, height + 12, 6, 0, height / 2, back + 3);
    // Outside: roof plant, a control cabin and keel tanks.
    box(bay, shell, 44, 9, 46, 0, height + 10, 2);
    box(bay, dark, 26, 7, 20, rnd() < .5 ? -12 : 12, height + 17, 4);
    for (const s of [-1, 1]) {
      const tank = new THREE.Mesh(fitUV(new THREE.CylinderGeometry(7, 7, 74, 18)), wall);
      tank.rotation.x = Math.PI / 2;
      tank.position.set(s * 20, -12, -8);
      tank.castShadow = tank.receiveShadow = true;
      bay.add(tank);
      box(bay, trim, 2, 5, depth - 16, s * (half + 7), height * .72, mid);
    }
    // The pier back to the station, and a column up to it where the bay hangs low.
    const pier = REACH - back;
    box(bay, shell, 20, 18, pier, 0, height * .55, back + pier / 2);
    for (let z = back + 18; z < REACH - 30; z += 34) box(bay, dark, 26, 24, 7, 0, height * .55, z);
    for (const s of [-1, 1]) box(bay, amber, .8, .8, pier - 40, s * 10.2, height * .55 + 5, back + pier / 2);
    box(bay, shell, 26, drop - height * .3, 26, 0, (drop + height * .3) / 2, REACH);

    // The mouth: a heavy collar edged with light.
    for (const s of [-1, 1]) {
      box(bay, dark, 9, height + 20, 12, s * (half + 6), height / 2, -mouth);
      box(bay, amber, 1, height, 1, s * (half + .4), height / 2, -mouth - 6.4);
    }
    box(bay, dark, half * 2 + 20, 9, 12, 0, height + 5.5, -mouth);
    box(bay, dark, half * 2 + 20, 9, 12, 0, -5.5, -mouth);
    box(bay, white, half * 2, 1, 1, 0, height + .4, -mouth - 6.4);
    box(bay, white, half * 2, 1, 1, 0, -.4, -mouth - 6.4);

    // Inside: ribs, ceiling lights, and pipes along the walls.
    for (let z = -mouth + 14; z < back; z += 17) {
      for (const s of [-1, 1]) {
        box(detail, dark, 2.4, height, 3, s * (half - 1.2), height / 2, z);
        box(detail, white, .5, 12, .7, s * (half - 2.6), 17, z);
      }
      box(detail, dark, half * 2, 2.4, 3, 0, height - 1.2, z);
      for (const x of [-15, 15]) box(detail, white, 13, .5, 1.6, x, height - 2.8, z);
    }
    for (const s of [-1, 1]) {
      box(detail, trim, 1.4, 1.4, depth - 6, s * (half - 1.6), 8.5, mid);
      box(detail, wall, 2, 2, depth - 6, s * (half - 1.8), 28, mid);
    }
    // The control room looks over the pad from the back wall.
    box(detail, dark, 38, 11, 7, 0, 25, back - 3.5);
    box(detail, glass, 34, 5, .5, 0, 25.5, back - 7.2);
    for (let x = -13.6; x < 17; x += 6.8) box(detail, dark, .7, 5.4, .8, x, 25.5, back - 7.4);
    box(detail, trim, 38, 1, 7.6, 0, 19.2, back - 3.8);
    // Freight waiting along the walls.
    for (let i = 0; i < 9; i++) {
      const s = i % 2 ? 1 : -1, size = 3.4 + rnd() * 2.4;
      const crate = box(detail, [trim, wall, dark][Math.floor(rnd() * 3)], size, size * .85, size * 1.5,
        s * (half - 6 - rnd() * 3), size * .425, back - 7 - i * 5.4);
      crate.rotation.y = (rnd() - .5) * .3;
    }

    // The pad, with a hazard ring, a centre line out to the mouth, and a lamp ring that shows the clamps' state.
    const disc = (r: number, h: number, y: number, m: THREE.Material) => {
      const o = new THREE.Mesh(fitUV(new THREE.CylinderGeometry(r, r, h, 64)), m);
      o.position.y = y;
      o.receiveShadow = true;
      detail.add(o);
    };
    disc(21, .6, .3, dark);
    const flat = (r0: number, r1: number, m: THREE.Material, a = 0, sweep = Math.PI * 2) => {
      const o = new THREE.Mesh(new THREE.RingGeometry(r0, r1, Math.max(3, Math.round(sweep * 10)), 1, a, sweep), m);
      o.rotation.x = -Math.PI / 2;
      o.position.y = .68;
      detail.add(o);
    };
    for (let i = 0; i < 24; i++) flat(18.4, 20, paint, i * Math.PI / 12, Math.PI / 24);
    flat(16.9, 17.5, status);
    for (let z = -mouth + 6; z < -22; z += 9) box(detail, paint, 1.2, .1, 5, 0, .08, z);
    for (const x of [-24, 24]) for (let z = -mouth + 8; z < 4; z += 8) box(detail, status, .8, .25, 2.4, x, .15, z);
    joinPlates(detail);
    joinPlates(bay);

    // Each clamp runs out from its wall on a rail.
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      detail.add(arm);
      box(arm, trim, 30, 1.5, 2.2, s * 17.5, 0, 0);
      box(arm, dark, 32, .9, 1.2, s * 19, -1.2, 0);
      box(arm, wall, 2.2, 2.6, 4.6, s * 1.4, 0, 0);
      box(arm, dark, .8, 1.5, 6, s * .4, 0, 0);
      box(arm, status, 1.6, .3, 3.6, s * 1.4, 1.45, 0);
      box(arm, status, 9, .3, .35, s * 11, .9, .9);
      joinPlates(arm);
      arms.push(arm);
      const door = new THREE.Group();
      bay.add(door);
      box(door, wall, half + .5, height + 1, 2.4, 0, 0, 0);
      for (const y of [-11, 0, 11]) box(door, dark, half - 3, 2, 3.4, 0, y, 0);
      box(door, trim, 1.6, height, 3, -s * (half / 2 - 1), 0, 0);
      box(door, amber, .5, height - 4, 3.3, -s * (half / 2 - 2.6), 0, 0);
      joinPlates(door);
      doors.push(door);
    }

    // A thin field keeps the air in while the doors stand open.
    this.field = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { t: { value: 0 }, hit: { value: new THREE.Vector3(0, 0, 99) } },
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec2 p;
        void main(){
          p = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        uniform float t; uniform vec3 hit; varying vec2 p;
        void main(){
          #include <logdepthbuf_fragment>
          vec2 e = vec2(${half.toFixed(1)}, ${(height / 2).toFixed(1)}) - abs(p);
          float edge = exp(-min(e.x, e.y) * .5);
          float weave = .5 + .5 * sin(p.y * 2.2 + sin(p.x * .13 + t * .5) * 2.);
          // A ring spreads from where a hull breaks the surface.
          float r = length(p - hit.xy), age = hit.z;
          float ring = exp(-pow((r - 7. - age * 26.) * .28, 2.)) * exp(-age * 1.8) * step(0., age);
          vec3 c = vec3(.16, .5, 1.) * (.035 + .03 * weave + edge * .5) + vec3(.5, .85, 1.) * ring * .5;
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    const film = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, height), this.field);
    film.position.set(0, height / 2, -mouth);
    detail.add(film);

    // Two lines of lights lead in from open space.
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      const l = glow('#7fd4ff', 9, 2.2);
      l.position.set(s * (half + 4 + i * 5), -4 - i * 1.5, -mouth - 16 - i * 24);
      l.userData.step = i;
      detail.add(l);
      this.guides.push(l);
    }
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      // Each one is a small tethered buoy, so the lights have something to sit on.
      box(detail, dark, 1.6, 1.6, 2.6, s * (half + 4 + i * 5), -5.4 - i * 1.5, -mouth - 16 - i * 24);
    }
    joinPlates(detail);

    root.updateMatrixWorld(true);
    this.set({ door: 1, clamps: 0, ready: 0, lights: 0 });
    root.userData.update = (t: number, cam: THREE.Vector3) => this.update(t, cam);
  }

  /** Bay space to world space. */
  place(p: THREE.Vector3): THREE.Vector3 {
    return this.bay.localToWorld(p);
  }

  /** World space to bay space. */
  local(p: THREE.Vector3): THREE.Vector3 {
    return this.bay.worldToLocal(p);
  }

  /** Which way bay space is turned in the world. */
  get facing(): THREE.Quaternion {
    return this.root.quaternion;
  }

  set({ door, clamps, ready, lights }: BayState, reach = 6, height = 6): void {
    const { half, height: tall, mouth } = BAY;
    this.doors.forEach((d, i) => {
      const s = i ? 1 : -1;
      d.position.set(s * (half / 2 + door * (half + 1)), tall / 2, -mouth + 9);
      // Fully open they would stick out past the walls, so put them away.
      d.visible = door < .995;
    });
    this.arms.forEach((a, i) => a.position.set((i ? 1 : -1) * THREE.MathUtils.lerp(half - 5, reach, clamps), height, 0));
    this.status.color.setRGB(2.4, .85, .14).lerp(SAFE, ready);
    // The lamps are shared by every bay in the system. Only the one in use lights up.
    if (lights > 0) this.lamps.forEach((l, i) => {
      l.position.copy(this.place(this.at.set(i ? 12 : -10, tall - 9, i ? -44 : 16)));
      l.intensity = lights * (i ? 70 : 150);
    });
    else for (const l of this.lamps) l.intensity = 0;
  }

  /** Start a ripple where the ship crosses the field, `age` seconds ago. */
  ripple(x: number, y: number, age: number): void {
    this.field.uniforms.hit.value.set(x, y - BAY.height / 2, age >= 0 && age < 4 ? age : -1);
  }

  /** Hold the guide lights steady for players who asked for less movement. */
  set calm(on: boolean) { this.still = on; }

  private update(t: number, cam: THREE.Vector3): void {
    this.detail.visible = this.root.position.distanceToSquared(cam) < 3200 ** 2;
    if (!this.detail.visible) return;
    this.field.uniforms.t.value = this.still ? 0 : t % 1000;
    for (const l of this.guides) {
      // A slow wave running in toward the bay, well under one change a second.
      l.material.opacity = this.still ? .7 : .3 + .7 * Math.max(0, Math.sin(t * 3 + l.userData.step * .9)) ** 2;
    }
  }
}

const SAFE = new THREE.Color(.25, 2.1, .85);

/** Lamps the bays share. Made with the system, because adding a light later recompiles every material. */
export function bayLamps(): THREE.PointLight[] {
  return ['#ffe2bd', '#a9d4ff'].slice(0, quality().tier === 'low' ? 1 : 2).map(c => new THREE.PointLight(c, 0, 130, 1));
}
