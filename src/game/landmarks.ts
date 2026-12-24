import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash, makeRng } from '../sim/rng';
import type { LandmarkDef, LandmarkKind } from '../sim/types';
import { plateShape } from './render/assembly';
import { fitUV, hullMaterial, rockMaterial } from './render/materials';
import { glow } from './ships';

/** Rough size of the solid part, for collisions. */
export const LANDMARK_RADIUS: Record<LandmarkKind, number> = { wreck: 260, buoys: 40, array: 120, rig: 160, ring: 60, orchard: 130 };

type Parts = { g: THREE.Group; rnd: () => number; tick: ((t: number) => void)[] };

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Mesh {
  const o = new THREE.Mesh(fitUV(geo), m);
  o.castShadow = o.receiveShadow = true;
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

function light(p: Parts, color: string, size: number, x: number, y: number, z: number, power = 2): THREE.Sprite {
  const s = glow(color, size, power);
  s.position.set(x, y, z);
  p.g.add(s);
  return s;
}

/** A capital ship broken in two, drifting apart, with a few lights still on. */
function wreck(p: Parts) {
  const hull = hullMaterial({ color: '#59606a', seed: 4, bare: true, flatShading: true });
  const burnt = hullMaterial({ color: '#2a2624', seed: 5, bare: true, flatShading: true });
  for (const [s, len] of [[1, 520], [-1, 380]] as const) {
    const half = new THREE.Group();
    half.position.set(0, s * 20, s * (len / 2 + 50));
    half.rotation.set(s * 0.12, s * 0.2, s * 0.25);
    p.g.add(half);
    mesh(new THREE.BoxGeometry(110, 80, len), hull, half);
    mesh(new THREE.BoxGeometry(160, 26, len * 0.6), hull, half, 0, -30, 0);
    mesh(new THREE.BoxGeometry(50, 60, 90), hull, half, 0, 70, s * len * 0.2);
    // The torn end: a scorched, ragged face.
    const torn = new THREE.IcosahedronGeometry(70, 1);
    const pos = torn.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) * (0.8 + p.rnd() * 0.5), pos.getY(i) * (0.7 + p.rnd() * 0.5), pos.getZ(i) * 0.4);
    torn.computeVertexNormals();
    mesh(torn, burnt, half, 0, 0, -s * len / 2);
    if (s === 1) for (const x of [-35, 35]) mesh(new THREE.CylinderGeometry(26, 34, 80, 14), burnt, half, x, 0, len / 2 + 30).rotation.x = Math.PI / 2;
    const lamp = light(p, s === 1 ? '#ffb070' : '#ff5a4a', 50, s * 60, s * 20, s * (len / 2 + 50) + s * 60, 1.8);
    p.tick.push((t) => (lamp.material.opacity = Math.sin(t * 7 + s) > 0.3 || Math.sin(t * 1.3) > 0.8 ? 1 : 0.1));
  }
  for (let i = 0; i < 40; i++) {
    const d = new THREE.TetrahedronGeometry(6 + p.rnd() * 18);
    const o = mesh(d, burnt, p.g, (p.rnd() - 0.5) * 300, (p.rnd() - 0.5) * 200, (p.rnd() - 0.5) * 240);
    o.rotation.set(p.rnd() * 6, p.rnd() * 6, p.rnd() * 6);
  }
}

/** A ring of navigation buoys, each with a blinking light. */
function buoys(p: Parts) {
  const body = hullMaterial({ color: '#c8ccd0', seed: 2 });
  const n = 12, R = 650;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * R, z = Math.sin(a) * R;
    mesh(new THREE.CylinderGeometry(6, 14, 50, 10), body, p.g, x, 0, z);
    mesh(new THREE.CylinderGeometry(1, 1, 40, 4), body, p.g, x, 42, z);
    const s = light(p, i % 3 ? '#9fd8ff' : '#ffd9a0', 70, x, 64, z, 2.4);
    p.tick.push((t) => (s.material.opacity = Math.sin(t * 2.1 - i * 0.55) > 0.7 ? 1 : 0.08));
  }
}

/** A flat grid of mirror panels on a frame. Panels are instanced. */
function array(p: Parts) {
  const frame = hullMaterial({ color: '#8a939c', seed: 3, bare: true });
  const mirror = new THREE.MeshPhysicalMaterial({ color: '#d8e4f0', metalness: 0.9, roughness: 0.18, clearcoat: 1, emissive: '#18222c' });
  const N = 9, step = 90;
  const panels = new THREE.InstancedMesh(new THREE.BoxGeometry(82, 3, 82), mirror, N * N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, 0, 0.1));
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    m.compose(new THREE.Vector3((i - (N - 1) / 2) * step, 0, (j - (N - 1) / 2) * step), q, new THREE.Vector3(1, 1, 1));
    panels.setMatrixAt(i * N + j, m);
  }
  panels.receiveShadow = true;
  p.g.add(panels);
  const span = N * step;
  const beams: THREE.BufferGeometry[] = [];
  for (let i = 0; i <= N; i += 3) {
    const o = (i - N / 2) * step;
    beams.push(new THREE.BoxGeometry(span, 8, 8).translate(0, -14, o).toNonIndexed(), new THREE.BoxGeometry(8, 8, span).translate(o, -14, 0).toNonIndexed());
  }
  mesh(mergeGeometries(beams), frame, p.g);
  mesh(new THREE.CylinderGeometry(30, 30, 80, 16), frame, p.g, 0, -60, 0);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) light(p, '#ff5a4a', 50, (x * span) / 2, 0, (z * span) / 2, 1.6);
}

/** A lattice derrick clamped to a rock, drill still in it. */
function rig(p: Parts) {
  const steel = hullMaterial({ color: '#8a7a5a', seed: 6, bare: true });
  const rockGeo = new THREE.IcosahedronGeometry(150, 2);
  const pos = rockGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const k = 0.75 + p.rnd() * 0.4;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k * 0.8, pos.getZ(i) * k);
  }
  rockGeo.computeVertexNormals();
  mesh(rockGeo, rockMaterial('#5a4e44'), p.g, 0, -150, 0);
  const lattice: THREE.BufferGeometry[] = [];
  for (let y = 0; y < 420; y += 60) {
    const w = 70 - y * 0.12;
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) lattice.push(new THREE.BoxGeometry(5, 62, 5).translate(x * w, y + 30, z * w).toNonIndexed());
    lattice.push(new THREE.BoxGeometry(w * 2, 4, 4).translate(0, y, -w).toNonIndexed(), new THREE.BoxGeometry(w * 2, 4, 4).translate(0, y, w).toNonIndexed());
    lattice.push(new THREE.BoxGeometry(4, 4, w * 2).translate(-w, y, 0).toNonIndexed(), new THREE.BoxGeometry(4, 4, w * 2).translate(w, y, 0).toNonIndexed());
  }
  mesh(mergeGeometries(lattice), steel, p.g);
  mesh(new THREE.CylinderGeometry(10, 10, 460, 10), steel, p.g, 0, 140, 0);
  mesh(new THREE.BoxGeometry(80, 40, 60), steel, p.g, 0, 440, 0);
  const arm = new THREE.Group();
  arm.position.y = 380;
  p.g.add(arm);
  mesh(new THREE.BoxGeometry(260, 8, 8), steel, arm, 130, 0, 0);
  p.tick.push((t) => (arm.rotation.y = Math.sin(t * 0.05) * 0.4));
  light(p, '#ffd9a0', 70, 0, 470, 0, 1.6);
  const warn = light(p, '#ff5a4a', 60, 0, 0, 80, 2);
  p.tick.push((t) => (warn.material.opacity = Math.sin(t * 3) > 0 ? 1 : 0.05));
}

/** Three quarters of a lane or gate ring, dead and drifting. */
function ring(p: Parts) {
  const steel = hullMaterial({ color: '#59636d', seed: 4, bare: true, flatShading: true });
  const dead = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#3fa8ff', emissiveIntensity: 0.6 });
  const g = new THREE.Group();
  g.rotation.set(0.4, 0.7, 0.2);
  p.g.add(g);
  mesh(new THREE.TorusGeometry(300, 26, 10, 64, Math.PI * 1.5), steel, g);
  mesh(new THREE.TorusGeometry(274, 4, 6, 64, Math.PI * 1.5), dead, g);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 1.5 + 0.2;
    mesh(new THREE.BoxGeometry(90, 34, 110), steel, g, Math.cos(a) * 330, Math.sin(a) * 330, 0).rotation.z = a;
  }
  const spark = light(p, '#9fd8ff', 90, 0, 0, 0, 1.5);
  spark.position.set(300, 0, 0).applyEuler(g.rotation);
  p.tick.push((t) => (spark.material.opacity = Math.random() < 0.04 || Math.sin(t * 0.7) > 0.97 ? 1 : 0));
}

/** Trees of clear ice in rows, with little ships budding from the twigs. */
function orchard(p: Parts) {
  const ice = new THREE.MeshPhysicalMaterial({
    color: '#f2fffc', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, iridescence: 0.7, iridescenceIOR: 1.4,
    emissive: '#5a9aa0', emissiveIntensity: 0.22, flatShading: true,
  });
  const bud = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.08, clearcoat: 1, emissive: '#b8fff0', emissiveIntensity: 0.6, flatShading: true });
  // A raft of old ice holds the roots.
  const raft = new THREE.IcosahedronGeometry(130, 3);
  const pos = raft.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), k = 0.9 + 0.12 * Math.sin(x * 0.07 + y * 0.09) * Math.cos(z * 0.08);
    pos.setXYZ(i, x * k * 3, y * k * (y > 0 ? 0.16 : 0.65), z * k * 2);
  }
  raft.computeVertexNormals();
  mesh(raft, ice, p.g);

  const limbs: THREE.BufferGeometry[] = [], ships: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  const ship = (at: THREE.Vector3, size: number) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((p.rnd() - 0.5) * 0.6, p.rnd() * 6.28, (p.rnd() - 0.5) * 0.6));
    m.compose(at, q, one.clone().multiplyScalar(size));
    for (const part of [
      new THREE.ConeGeometry(0.34, 2.8, 6).rotateX(-Math.PI / 2),
      plateShape([[0, -0.5], [1.25, 1.1], [0.35, 0.85], [-0.35, 0.85], [-1.25, 1.1]], 0.07, 0.01),
      new THREE.BoxGeometry(0.06, 0.55, 0.6).translate(0, 0.4, 0.95),
      new THREE.CylinderGeometry(0.03, 0.05, 1.1, 4).translate(0, 0.7, 0),
      new THREE.CylinderGeometry(0.2, 0.26, 0.7, 6).rotateX(Math.PI / 2).translate(0.5, 0, 1),
      new THREE.CylinderGeometry(0.2, 0.26, 0.7, 6).rotateX(Math.PI / 2).translate(-0.5, 0, 1),
    ]) ships.push((part.index ? part.toNonIndexed() : part).applyMatrix4(m));
  };
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, length: number, girth: number, depth: number) => {
    const to = from.clone().addScaledVector(dir, length);
    m.compose(from.clone().add(to).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(up, dir), one);
    limbs.push(new THREE.CylinderGeometry(girth * 0.62, girth, length, 6).toNonIndexed().applyMatrix4(m));
    if (!depth) {
      if (p.rnd() < 0.2) {
        const size = 10 + p.rnd() * 10;
        const at = to.clone().add(new THREE.Vector3(0, -size * 1.2, 0));
        ship(at, size);
        // The ripe ones have their running lights on.
        if (size > 16.5) for (const s of [-1, 1]) light(p, s < 0 ? '#ff7a6a' : '#7affc0', 14, at.x + s * size, at.y, at.z, 1.6);
      }
      return;
    }
    const n = 3, spin = p.rnd() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = spin + (i / n) * Math.PI * 2, lean = 0.5 + p.rnd() * 0.45;
      const side = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      grow(to, dir.clone().multiplyScalar(1 - lean * 0.45).addScaledVector(side, lean).normalize(), length * (0.62 + p.rnd() * 0.18), girth * 0.58, depth - 1);
    }
  };
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) {
    const at = new THREE.Vector3((i - 1.5) * 165 + (row % 2) * 50 - 25, 6, (row - 1) * 150);
    grow(at, new THREE.Vector3((p.rnd() - 0.5) * 0.2, 1, (p.rnd() - 0.5) * 0.2).normalize(), 75 + p.rnd() * 30, 10, 3);
  }
  mesh(mergeGeometries(limbs), ice, p.g);
  mesh(mergeGeometries(ships), bud, p.g);
  for (const g of [...limbs, ...ships]) g.dispose();
  const heart = light(p, '#8affe0', 900, 0, 150, 0, 0.35);
  p.tick.push((t) => (heart.material.opacity = 0.6 + 0.4 * Math.sin(t * 0.6)));
}

const BUILD: Record<LandmarkKind, (p: Parts) => void> = { wreck, buoys, array, rig, ring, orchard };

export function buildLandmark(def: LandmarkDef): THREE.Group {
  const p: Parts = { g: new THREE.Group(), rnd: makeRng(hash(def.id)), tick: [] };
  BUILD[def.kind](p);
  p.g.position.set(...def.pos);
  p.g.rotation.y = p.rnd() * Math.PI * 2;
  p.g.userData.update = (t: number) => { for (const f of p.tick) f(t); };
  return p.g;
}
