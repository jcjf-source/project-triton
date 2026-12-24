import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash, makeRng } from '../sim/rng';
import type { StationDef, StationStyle } from '../sim/types';
import { fitUV, hullMaterial, rockMaterial } from './render/materials';
import { joinPlates } from './render/assembly';
import { glow } from './ships';

/*
 * Station shapes other than the classic spinning ring (which lives in world.ts).
 * Every shape keeps its solid bulk inside ~120 m of the centre, which is what the
 * collision sphere covers, and reaches out with thin parts only.
 */

type Kit = {
  g: THREE.Group;
  rnd: () => number;
  lit: THREE.Material;
  plain: THREE.Material;
  add: (geo: THREE.BufferGeometry, m: THREE.Material, x?: number, y?: number, z?: number, parent?: THREE.Object3D) => THREE.Mesh;
  light: (c: string, size: number, x: number, y: number, z: number, power?: number) => THREE.Sprite;
  blinkers: THREE.Sprite[];
  spin: ((t: number) => void)[];
  def: StationDef;
};

function kit(def: StationDef, windows: (seed: number) => THREE.Texture, tint = '#b8c0c8'): Kit {
  const g = new THREE.Group();
  const seed = hash(def.id);
  const lit = hullMaterial({ color: tint, seed: 1 + (seed & 1), emissive: '#ffffff', emissiveMap: windows(seed), emissiveIntensity: 1.6 });
  const plain = hullMaterial({ color: '#8a939c', seed: 3, bare: true });
  const add: Kit['add'] = (geo, m, x = 0, y = 0, z = 0, parent = g) => {
    const o = new THREE.Mesh(fitUV(geo), m);
    o.castShadow = o.receiveShadow = true;
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  const blinkers: THREE.Sprite[] = [];
  const light: Kit['light'] = (c, size, x, y, z, power = 2) => {
    const s = glow(c, size, power);
    s.position.set(x, y, z);
    g.add(s);
    return s;
  };
  return { def, g, rnd: makeRng(seed), lit, plain, add, light, blinkers, spin: [] };
}

/** A tall tapering tower with lit bands. Corporate, or a memorial. */
function spire(k: Kit) {
  const { add, lit, plain } = k;
  add(new THREE.CylinderGeometry(18, 70, 520, 8), lit, 0, 0, 0);
  add(new THREE.CylinderGeometry(95, 95, 26, 8), plain, 0, -230);
  for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(62 - i * 11, 62 - i * 11, 10, 8), plain, 0, -150 + i * 110);
  add(new THREE.CylinderGeometry(2, 2, 200, 5), plain, 0, 360);
  const collar = new THREE.Group();
  k.g.add(collar);
  add(new THREE.TorusGeometry(140, 9, 10, 64), lit, 0, -120, 0, collar).rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(140, 6, 8), plain, 0, -120, 0, collar).rotation.y = (i * Math.PI) / 4;
  k.spin.push((t) => (collar.rotation.y = t * 0.04));
  k.blinkers.push(k.light('#ff5a4a', 70, 0, 462, 0), k.light('#ffffff', 50, 0, 262, 0, 1.5));
}

/** A hollowed asteroid with modules bolted on and furnace glow from the cracks. */
function rock(k: Kit) {
  const { add, plain, lit, rnd } = k;
  const geo = new THREE.IcosahedronGeometry(1, 3);
  const p = geo.attributes.position, v = new THREE.Vector3();
  const bumps = Array.from({ length: 7 }, () => new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize());
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const r = 1 + bumps.reduce((a, b, j) => a + Math.max(0, v.dot(b)) ** 3 * (j % 2 ? -0.25 : 0.35), 0);
    p.setXYZ(i, v.x * r * 120, v.y * r * 95, v.z * r * 110);
  }
  geo.computeVertexNormals();
  add(geo, rockMaterial('#6a5c50'));
  for (let i = 0; i < 6; i++) {
    const a = rnd() * Math.PI * 2, y = (rnd() - 0.5) * 120;
    add(new THREE.BoxGeometry(50 + rnd() * 50, 22 + rnd() * 20, 30 + rnd() * 30), rnd() < 0.6 ? lit : plain, Math.cos(a) * 118, y, Math.sin(a) * 108).rotation.y = -a;
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    add(new THREE.CylinderGeometry(9, 12, 110, 10), plain, Math.cos(a) * 60, 120, Math.sin(a) * 60);
    k.light('#ff8a3a', 90, Math.cos(a) * 60, 180, Math.sin(a) * 60, 2.5);
  }
  k.light('#ff7020', 260, 0, 0, 0, 0.6);
  k.blinkers.push(k.light('#ff5a4a', 60, 0, 150, 0));
}

/** Old freighter hulls welded together at angles. Pirates and squatters. */
function hulk(k: Kit) {
  const { add, plain, lit, rnd, g } = k;
  const rust = hullMaterial({ color: '#6a5446', seed: 5, bare: true });
  for (let i = 0; i < 4; i++) {
    const hull = new THREE.Group();
    g.add(hull);
    hull.rotation.set((rnd() - 0.5) * 0.5, (i / 4) * Math.PI * 2 + rnd() * 0.6, (rnd() - 0.5) * 0.6);
    const len = 200 + rnd() * 120;
    add(new THREE.BoxGeometry(46, 40, len), i % 2 ? rust : plain, 0, 0, len * 0.35, hull);
    add(new THREE.BoxGeometry(56, 22, 50), lit, 0, 26, len * 0.75, hull);
    add(new THREE.CylinderGeometry(14, 18, 30, 10), rust, 12, 0, len * 0.35 + len / 2 + 10, hull).rotation.x = Math.PI / 2;
  }
  add(new THREE.SphereGeometry(70, 20, 14), lit);
  for (let i = 0; i < 10; i++) {
    const a = rnd() * Math.PI * 2;
    add(new THREE.CylinderGeometry(1.5, 1.5, 160, 4), plain, Math.cos(a) * 60, (rnd() - 0.5) * 100, Math.sin(a) * 60).rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
  }
  k.light('#9aff7a', 120, 0, 90, 0, 1.2);
  k.blinkers.push(k.light('#ff5a4a', 60, 0, 120, 0), k.light('#ffd040', 50, 120, 0, 0));
}

/** A wide flat deck with towers, cranes and a lift shaft. Harbours and foundries. */
function platform(k: Kit) {
  const { add, plain, lit, rnd } = k;
  add(new THREE.CylinderGeometry(240, 200, 26, 12), plain, 0, 0, 0);
  add(new THREE.CylinderGeometry(240, 240, 6, 12), lit, 0, 15, 0);
  add(new THREE.CylinderGeometry(30, 30, 260, 16), lit, 0, -140);
  add(new THREE.CylinderGeometry(70, 20, 50, 16), plain, 0, -290);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rnd() * 0.3, r = 80 + rnd() * 110, hgt = 40 + rnd() * 130;
    add(new THREE.BoxGeometry(30 + rnd() * 30, hgt, 30 + rnd() * 30), rnd() < 0.6 ? lit : plain, Math.cos(a) * r, 13 + hgt / 2, Math.sin(a) * r).rotation.y = -a;
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const crane = new THREE.Group();
    crane.position.set(Math.cos(a) * 200, 13, Math.sin(a) * 200);
    k.g.add(crane);
    add(new THREE.BoxGeometry(6, 120, 6), plain, 0, 60, 0, crane);
    add(new THREE.BoxGeometry(150, 5, 5), plain, 50, 118, 0, crane);
    k.spin.push((t) => (crane.rotation.y = Math.sin(t * 0.08 + i * 2) * 0.8));
    k.light('#ffd9a0', 45, Math.cos(a) * 200, 140, Math.sin(a) * 200, 1.5);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    k.blinkers.push(k.light(i % 2 ? '#5effa0' : '#ff6a5a', 30, Math.cos(a) * 245, 18, Math.sin(a) * 245, 1.6));
  }
}

/** Open drydock frames with half-built hulls in them. Frames are merged into one mesh per material. */
function yard(k: Kit) {
  const { add, plain, lit } = k;
  add(new THREE.BoxGeometry(90, 90, 160), lit);
  const bones = hullMaterial({ color: '#c8ccd0', seed: 2, bare: true });
  const frame: THREE.BufferGeometry[] = [], ribs: THREE.BufferGeometry[] = [];
  const put = (list: THREE.BufferGeometry[], geo: THREE.BufferGeometry, x: number, y: number, z: number) => list.push(fitUV(geo).translate(x, y, z));
  for (const s of [-1, 1]) {
    const X = s * 210;
    for (const [x, y] of [[-70, -60], [70, -60], [-70, 60], [70, 60]]) put(frame, new THREE.BoxGeometry(8, 8, 520), X + x, y, 0);
    for (let z = -240; z <= 240; z += 80) {
      put(frame, new THREE.BoxGeometry(148, 8, 8), X, -60, z);
      put(frame, new THREE.BoxGeometry(148, 8, 8), X, 60, z);
      put(frame, new THREE.BoxGeometry(8, 128, 8), X - 70, 0, z);
      put(frame, new THREE.BoxGeometry(8, 128, 8), X + 70, 0, z);
    }
    for (let z = -180; z <= 140; z += 40) put(ribs, new THREE.TorusGeometry(42, 3, 6, 24, Math.PI), X, -10, z);
    put(ribs, new THREE.BoxGeometry(20, 16, 320), X, -40, -20);
    for (let z = -200; z <= 200; z += 100) k.light('#bfe0ff', 50, X + 74 * s, 64, z, 1.4);
    k.light('#ffb070', 70, X, -20, 60 * s, 2.2);
  }
  put(frame, new THREE.BoxGeometry(340, 14, 14), 0, 0, 0);
  for (const [list, m] of [[frame, plain], [ribs, bones]] as const) {
    const mesh = new THREE.Mesh(mergeGeometries(list.map((g) => g.toNonIndexed())), m);
    mesh.castShadow = mesh.receiveShadow = true;
    k.g.add(mesh);
  }
  k.blinkers.push(k.light('#ff5a4a', 60, 0, 60, 0));
}

/** A hub carrying big mirrored dishes. Relays and observatories. */
function observatory(k: Kit) {
  const { add, plain, lit, g } = k;
  add(new THREE.SphereGeometry(70, 32, 20), lit);
  add(new THREE.CylinderGeometry(12, 12, 360, 10), plain).rotation.z = Math.PI / 2;
  const mirror = new THREE.MeshPhysicalMaterial({ color: '#d8e4f0', metalness: 0.85, roughness: 0.3, clearcoat: 1, side: THREE.DoubleSide, emissive: '#1a2a3a' });
  for (const s of [-1, 1]) {
    const dish = new THREE.Group();
    dish.position.set(s * 200, 0, 0);
    g.add(dish);
    const bowl = add(new THREE.SphereGeometry(130, 40, 12, 0, Math.PI * 2, 0, 0.55), mirror, 0, 0, 0, dish);
    bowl.rotation.x = Math.PI;
    bowl.position.y = 120;
    add(new THREE.CylinderGeometry(2, 2, 110, 4), plain, 0, 55, 0, dish);
    k.light('#bfe8ff', 40, s * 200, 110, 0, 2);
    k.spin.push((t) => (dish.rotation.z = Math.sin(t * 0.03 + s) * 0.5));
  }
  k.blinkers.push(k.light('#ff5a4a', 60, 0, 90, 0));
}

/** A thin mast with a great lamp at the top, and a habitat clinging to its foot. */
function beacon(k: Kit) {
  const { add, plain, lit } = k;
  add(new THREE.CylinderGeometry(8, 14, 520, 10), plain, 0, 120);
  add(new THREE.SphereGeometry(55, 24, 16), lit, 0, -150);
  add(new THREE.CylinderGeometry(70, 70, 40, 16), lit, 0, -110);
  for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(6, 6, 200), plain, 0, 120 + i * 120, 0).rotation.y = (i * Math.PI) / 3;
  add(new THREE.SphereGeometry(26, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a0').multiplyScalar(3) }), 0, 390);
  const lamp = k.light('#ffd9a0', 700, 0, 390, 0, 1.4);
  k.spin.push((t) => (lamp.material.opacity = 0.55 + 0.45 * Math.sin(t * 0.9) ** 2));
}

/** An armoured block bristling with turrets. */
function fortress(k: Kit) {
  const { add, plain, lit } = k;
  const armour = hullMaterial({ color: '#5a6470', seed: 4, bare: true, flatShading: true });
  add(new THREE.CylinderGeometry(110, 130, 120, 8), armour);
  add(new THREE.CylinderGeometry(70, 110, 60, 8), lit, 0, 90);
  add(new THREE.CylinderGeometry(60, 40, 120, 8), armour, 0, -120);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const tur = new THREE.Group();
    tur.position.set(Math.cos(a) * 125, 40, Math.sin(a) * 125);
    k.g.add(tur);
    add(new THREE.SphereGeometry(16, 12, 8), armour, 0, 0, 0, tur);
    add(new THREE.CylinderGeometry(2.5, 2.5, 50, 6), plain, 0, 0, 24, tur).rotation.x = Math.PI / 2;
    k.spin.push((t) => (tur.rotation.y = Math.sin(t * 0.2 + i) * 0.9));
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    add(new THREE.BoxGeometry(14, 14, 240), plain, Math.cos(a) * 60, -60, Math.sin(a) * 60).rotation.y = -a + Math.PI / 2;
  }
  k.blinkers.push(k.light('#ff3a2a', 80, 0, 140, 0), k.light('#ff3a2a', 60, 0, -190, 0));
}

/** A long ship, usually a hospital, engines cold, holding station forever. */
function ship(k: Kit) {
  const { add, plain, lit } = k;
  const white = hullMaterial({ color: '#dfe4e8', seed: 2 });
  add(new THREE.CylinderGeometry(42, 42, 420, 24), white).rotation.x = Math.PI / 2;
  add(new THREE.SphereGeometry(42, 24, 16), white, 0, 0, 210);
  add(new THREE.BoxGeometry(110, 50, 160), lit, 0, 0, 40);
  add(new THREE.BoxGeometry(30, 70, 120), lit, 0, 50, -60);
  for (const x of [-34, 34]) add(new THREE.CylinderGeometry(22, 30, 70, 16), plain, x, 0, -240).rotation.x = Math.PI / 2;
  // A red cross on each flank, the one thing everyone recognises.
  const red = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ff3030', emissiveIntensity: 2.5 });
  if (k.def.economy === 'medical') for (const x of [-56, 56]) {
    add(new THREE.BoxGeometry(1, 40, 12), red, x, 0, 40);
    add(new THREE.BoxGeometry(1, 12, 40), red, x, 0, 40);
  }
  k.blinkers.push(k.light('#ff5a4a', 60, 0, 70, 200), k.light('#ffffff', 50, 0, 90, -60, 1.4));
}

const BUILD: Record<Exclude<StationStyle, 'ring'>, (k: Kit) => void> = { spire, rock, hulk, platform, yard, observatory, beacon, fortress, ship };

export function buildStyledStation(def: StationDef, style: Exclude<StationStyle, 'ring'>, windows: (seed: number) => THREE.Texture): THREE.Group {
  const k = kit(def, windows);
  BUILD[style](k);
  // Rigid parts can be combined in each moving subassembly's own space.
  k.g.traverse(o => { if (o instanceof THREE.Group && o !== k.g) joinPlates(o); });
  joinPlates(k.g);
  k.g.position.set(...def.pos);
  k.g.userData.update = (t: number) => {
    for (const f of k.spin) f(t);
    k.blinkers.forEach((s, i) => (s.material.opacity = Math.sin(t * 2.4 + i * 2) > 0.6 ? 1 : 0.06));
  };
  return k.g;
}
