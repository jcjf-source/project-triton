import * as THREE from 'three';
import type { HullModel } from '../sim/hulls';

let glowTex: THREE.Texture | null = null;

/** Soft round glow, shared by every light, engine and explosion. */
export function glowTexture(): THREE.Texture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.2, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return (glowTex = new THREE.CanvasTexture(c));
}

export function glow(color: THREE.ColorRepresentation, size: number, power = 1): THREE.Sprite {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color: new THREE.Color(color).multiplyScalar(power),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  s.scale.setScalar(size);
  return s;
}

export type HullKind = HullModel | 'raider' | 'hauler';
type Triple = [number, number, number];

const metal = (color: THREE.ColorRepresentation, roughness = 0.5, metalness = 0.65) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true });

/** Ships are built from primitives, nose toward -Z. */
export function buildShip(kind: HullKind, paint: string): THREE.Group {
  const g = new THREE.Group();
  const hull = metal(kind === 'raider' ? '#4a3a36' : '#7d8791');
  const trim = metal(paint, 0.4, 0.35);
  const dark = metal('#1b2026', 0.7);
  const glass = new THREE.MeshStandardMaterial({ color: '#0d1c28', roughness: 0.08, metalness: 0.9, emissive: '#17384a', emissiveIntensity: 0.5 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, p: Triple, r: Triple = [0, 0, 0], s: Triple = [1, 1, 1]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...p);
    m.rotation.set(...r);
    m.scale.set(...s);
    g.add(m);
  };
  const engines: THREE.Sprite[] = [];
  const engine = (x: number, y: number, z: number, size: number, color: string) => {
    add(new THREE.CylinderGeometry(size * 0.5, size * 0.62, size * 1.6, 10), dark, [x, y, z], [Math.PI / 2, 0, 0]);
    const e = glow(color, size * 2.1, 1.5);
    e.position.set(x, y, z + size * 1.1);
    g.add(e);
    engines.push(e);
  };
  const nose = -Math.PI / 2;

  if (kind === 'scout') {
    add(new THREE.ConeGeometry(1.5, 7, 6), hull, [0, 0, -3.2], [nose, 0, 0], [1, 1, 0.7]);
    add(new THREE.CylinderGeometry(1.5, 1.25, 5, 6), hull, [0, 0, 2.8], [nose, 0, 0], [1, 1, 0.8]);
    add(new THREE.SphereGeometry(0.95, 12, 8), glass, [0, 0.75, -1.6], [0, 0, 0], [0.8, 0.7, 1.9]);
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(5, 0.22, 2.6), hull, [s * 3.3, -0.1, 2.2], [0, s * -0.35, s * -0.12]);
      add(new THREE.BoxGeometry(1.5, 0.3, 2.7), trim, [s * 4.6, -0.26, 2.7], [0, s * -0.35, s * -0.12]);
      add(new THREE.BoxGeometry(0.18, 1.9, 1.7), trim, [s * 1.4, 1.2, 4.3], [0.35, 0, s * -0.4]);
      add(new THREE.CylinderGeometry(0.13, 0.16, 3.4, 6), dark, [s * 2.7, -0.4, -0.4], [Math.PI / 2, 0, 0]);
      engine(s * 1.35, -0.1, 5.2, 0.95, '#7fd0ff');
    }
  } else if (kind === 'raider') {
    add(new THREE.OctahedronGeometry(2, 0), hull, [0, 0, 0], [0, 0, 0], [1, 0.6, 2.6]);
    add(new THREE.SphereGeometry(0.8, 8, 6), glass, [0, 0.7, -1.8], [0, 0, 0], [0.8, 0.6, 1.6]);
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.4, 1, 7.5), trim, [s * 3, -0.5, -1.2], [0, s * 0.12, 0]);
      add(new THREE.BoxGeometry(3, 0.3, 1.6), hull, [s * 1.8, -0.2, 1.2], [0, 0, s * -0.2]);
    }
    engine(0, 0, 4.4, 1.5, '#ff8a4a');
  } else if (kind === 'fighter') {
    // Kestrel: a dart with forward-swept wings and four guns.
    add(new THREE.ConeGeometry(1.2, 8.5, 5), hull, [0, 0, -4.2], [nose, 0, 0], [1, 1, 0.65]);
    add(new THREE.CylinderGeometry(1.3, 1.6, 4.5, 6), hull, [0, 0, 2], [nose, 0, 0], [1, 1, 0.7]);
    add(new THREE.SphereGeometry(0.8, 12, 8), glass, [0, 0.62, -2.3], [0, 0, 0], [0.75, 0.6, 2.1]);
    add(new THREE.BoxGeometry(0.16, 2.2, 2.4), trim, [0, 1.3, 3.4], [-0.45, 0, 0]);
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(5.6, 0.18, 2.1), hull, [s * 3.4, -0.25, 0.6], [0, s * 0.42, s * 0.06]);
      add(new THREE.BoxGeometry(1.2, 0.26, 2.3), trim, [s * 5.6, -0.2, -0.4], [0, s * 0.42, s * 0.06]);
      add(new THREE.CylinderGeometry(0.12, 0.15, 3.6, 6), dark, [s * 3.1, -0.3, -1.6], [Math.PI / 2, 0, 0]);
      add(new THREE.CylinderGeometry(0.1, 0.13, 3, 6), dark, [s * 1.3, -0.7, -4.2], [Math.PI / 2, 0, 0]);
      add(new THREE.BoxGeometry(0.9, 0.9, 3.6), hull, [s * 1.7, -0.3, 2.6]);
      engine(s * 1.7, -0.3, 4.6, 0.85, '#b28cff');
    }
  } else if (kind === 'freighter') {
    // Drayhorse: cockpit up front, a spine of cargo pods, a block of engines.
    add(new THREE.BoxGeometry(4.2, 3, 4.6), hull, [0, 1, -8.5]);
    add(new THREE.BoxGeometry(3.4, 1, 0.5), glass, [0, 1.8, -10.9], [-0.3, 0, 0]);
    add(new THREE.BoxGeometry(1.6, 1.6, 18), dark, [0, 0, 0.5]);
    for (let i = 0; i < 3; i++) {
      for (const s of [-1, 1]) add(new THREE.CylinderGeometry(1.7, 1.7, 4.4, 10), i === 1 ? trim : hull, [s * 2.1, 0, -3.4 + i * 4.8], [Math.PI / 2, 0, 0]);
    }
    add(new THREE.BoxGeometry(6, 3.4, 3), hull, [0, 0, 9.6]);
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.4, 0.4, 2.4), dark, [s * 3.4, 1.9, -6.8]);
      add(new THREE.BoxGeometry(0.3, 2.4, 1.4), trim, [s * 3.1, 1.6, 9.2]);
      engine(s * 1.7, 0.8, 11.8, 1.3, '#ffbe6a');
      engine(s * 1.7, -0.8, 11.8, 1.3, '#ffbe6a');
    }
  } else if (kind === 'explorer') {
    // Lantern: a long boom between a sensor head and a ring-shrouded drive.
    add(new THREE.CylinderGeometry(0.9, 1.6, 6.5, 8), hull, [0, 0, -4], [nose, 0, 0]);
    add(new THREE.SphereGeometry(1.5, 14, 10), glass, [0, 0.3, -7.2], [0, 0, 0], [1, 0.8, 1.2]);
    add(new THREE.CylinderGeometry(0.55, 0.55, 7, 8), dark, [0, 0, 2.5], [Math.PI / 2, 0, 0]);
    add(new THREE.TorusGeometry(3.2, 0.42, 8, 24), trim, [0, 0, 5.2]);
    add(new THREE.CylinderGeometry(0.14, 0.18, 3, 6), dark, [0, -1.1, -6], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
      add(new THREE.BoxGeometry(0.3, 3, 1.4), hull, [Math.cos(a) * 1.7, Math.sin(a) * 1.7, 5.2], [0, 0, a - Math.PI / 2]);
    }
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(4.6, 0.12, 1.8), metal('#2d4a66', 0.25, 0.9), [s * 3.2, 0, -1.4]);
    engine(0, 0, 6.4, 1.6, '#7affd6');
  } else {
    add(new THREE.BoxGeometry(3.4, 3, 5), hull, [0, 0.4, -9]);
    add(new THREE.BoxGeometry(2.6, 0.9, 0.4), glass, [0, 1, -11.6]);
    add(new THREE.BoxGeometry(1.2, 1.2, 20), dark, [0, 0, 2]);
    for (let i = 0; i < 3; i++) {
      for (const s of [-1, 1]) add(new THREE.BoxGeometry(3.4, 3.6, 4.6), i === 1 ? trim : hull, [s * 2.5, 0, -3 + i * 5.2]);
    }
    engine(-2, 0, 13, 1.7, '#ffd08a');
    engine(2, 0, 13, 1.7, '#ffd08a');
  }
  g.userData.engines = engines;
  return g;
}

export function setEngines(ship: THREE.Object3D, level: number): void {
  for (const e of (ship.userData.engines ?? []) as THREE.Sprite[]) {
    const base = (e.userData.base ??= e.scale.x) as number;
    e.scale.setScalar(base * (0.35 + level * 0.9) * (0.94 + Math.random() * 0.12));
  }
}

/** Frees everything under an object except the shared glow texture. */
export function dispose(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    // Sprites all share one geometry inside three.js, so leave that alone.
    if (m.geometry && !(o instanceof THREE.Sprite)) m.geometry.dispose();
    if (o instanceof THREE.InstancedMesh) o.dispose();
    for (const mat of m.material ? [m.material].flat() : []) {
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture && v !== glowTex) v.dispose();
      mat.dispose();
    }
  });
  root.removeFromParent();
}
