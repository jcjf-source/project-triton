import * as THREE from 'three';
import type { HullModel } from '../sim/hulls';
import { fitUV, hullMaterial } from './render/materials';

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

/** Painted panel plating on a ship scale: one texture tile every few metres. */
const plate = (color: THREE.ColorRepresentation, seed: number, bare = false) => hullMaterial({ color, seed, bare, flatShading: true });
const metal = (color: THREE.ColorRepresentation) => plate(color, 7, true);

/** Exhaust plume: a hot core fading to the engine colour, flickering, stretched by throttle. */
function plumeMaterial(color: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, level: { value: 0.5 }, time: { value: 0 } },
    vertexShader: /* glsl */ `
      varying float vT;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vT = clamp(position.z, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      uniform float level, time;
      varying float vT;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
        float fall = pow(1.0 - vT, 2.2);
        float flick = 0.85 + 0.15 * sin(time * 61.0 + vT * 24.0) * sin(time * 37.0 - vT * 11.0);
        // Shock diamonds when the burner is lit.
        float diamonds = 1.0 + smoothstep(1.0, 1.6, level) * 0.6 * pow(abs(sin(vT * 22.0 - time * 3.0)), 6.0) * (1.0 - vT);
        vec3 c = mix(vec3(1.0, 0.97, 0.9) * 2.4, color * 1.6, smoothstep(0.0, 0.45, vT));
        float a = edge * fall * flick * diamonds * (0.25 + level * 0.75);
        gl_FragColor = vec4(c * a, 1.0);
      }`,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/** Unit cone: base at the origin, apex at z = 1. */
function plumeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(1, 1, 14, 6, true);
  geo.translate(0, 0.5, 0);
  geo.rotateX(Math.PI / 2);
  return geo;
}

/** Ships are built from primitives, nose toward -Z. */
export function buildShip(kind: HullKind, paint: string): THREE.Group {
  const g = new THREE.Group();
  const hull = plate(kind === 'raider' ? '#4a3a36' : '#8a939c', kind === 'raider' ? 4 : 5);
  const trim = plate(paint, 6);
  const dark = metal('#2a3038');
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#0b1822', roughness: 0.05, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.05,
    emissive: '#2a6c8c', emissiveIntensity: 0.18,
  });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, p: Triple, r: Triple = [0, 0, 0], s: Triple = [1, 1, 1]) => {
    const m = new THREE.Mesh(mat === glass ? geo : fitUV(geo, 8), mat);
    m.position.set(...p);
    m.rotation.set(...r);
    m.scale.set(...s);
    g.add(m);
  };
  const engines: THREE.Sprite[] = [];
  const plumes: THREE.Mesh[] = [];
  let plumeMat: THREE.ShaderMaterial | null = null;
  const plumeGeo = plumeGeometry();
  const engine = (x: number, y: number, z: number, size: number, color: string) => {
    add(new THREE.CylinderGeometry(size * 0.5, size * 0.62, size * 1.6, 10), dark, [x, y, z], [Math.PI / 2, 0, 0]);
    // Glowing nozzle throat, so the engine reads as hot even from the side.
    const throat = new THREE.Mesh(new THREE.CircleGeometry(size * 0.48, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(3) }));
    throat.position.set(x, y, z + size * 0.81);
    g.add(throat);
    const e = glow(color, size * 2.1, 1.5);
    e.position.set(x, y, z + size * 1.1);
    g.add(e);
    engines.push(e);
    plumeMat ??= plumeMaterial(color);
    const p = new THREE.Mesh(plumeGeo, plumeMat);
    p.position.set(x, y, z + size * 0.8);
    p.userData.size = size;
    p.frustumCulled = false;
    g.add(p);
    plumes.push(p);
  };
  // Navigation lights: red to port, green to starboard, a white strobe at the tail.
  const nav: { s: THREE.Sprite; phase: number; strobe: boolean }[] = [];
  const lights = (port: Triple, star: Triple, tail: Triple, size = 1) => {
    for (const [p, c, strobe] of [[port, '#ff3030', false], [star, '#30ff60', false], [tail, '#ffffff', true]] as const) {
      const l = glow(c, size * (strobe ? 3 : 2.2), 3);
      l.position.set(...p);
      g.add(l);
      nav.push({ s: l, phase: strobe ? 0.3 : 0, strobe });
    }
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
    const solar = new THREE.MeshPhysicalMaterial({ color: '#1c3354', roughness: 0.2, metalness: 0.8, clearcoat: 1, iridescence: 0.6, emissive: '#0a1830', flatShading: true });
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(4.6, 0.12, 1.8), solar, [s * 3.2, 0, -1.4]);
    engine(0, 0, 6.4, 1.6, '#7affd6');
  } else if (kind === 'gunship') {
    // Bastion: a broad armoured wedge with two wing turrets, a dorsal turret and twin reactor engines.
    add(new THREE.CylinderGeometry(0.6, 3.2, 10, 4), hull, [0, 0, -2.5], [nose, Math.PI / 4, 0], [1.4, 1, 0.55]);
    add(new THREE.BoxGeometry(4.4, 2.4, 6), hull, [0, 0.3, 3.2]);
    add(new THREE.BoxGeometry(2.2, 0.7, 2.6), glass, [0, 1.6, -0.6], [-0.2, 0, 0]);
    add(new THREE.BoxGeometry(3.6, 0.5, 5), trim, [0, 1.6, 3.4]);
    // Dorsal turret.
    add(new THREE.CylinderGeometry(1, 1.2, 0.8, 10), dark, [0, 1.9, -3.4]);
    add(new THREE.CylinderGeometry(0.16, 0.2, 2.8, 6), dark, [0, 1.95, -4.8], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(4, 0.5, 4.6), hull, [s * 3.6, -0.2, 1], [0, 0, s * -0.08]);
      add(new THREE.BoxGeometry(1.4, 1.6, 5.2), trim, [s * 5.4, -0.2, 1.4]);
      add(new THREE.CylinderGeometry(0.75, 0.9, 0.7, 10), dark, [s * 3.8, -0.2, -2.4]);
      add(new THREE.CylinderGeometry(0.15, 0.18, 2.4, 6), dark, [s * 3.8, -0.2, -3.6], [Math.PI / 2, 0, 0]);
      add(new THREE.BoxGeometry(0.3, 2.2, 2.4), hull, [s * 2, 1.6, 5.4], [0.3, 0, s * -0.25]);
      engine(s * 1.25, 0.2, 6.6, 1.35, '#ff7a5a');
    }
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
  const L: Record<HullKind, [Triple, Triple, Triple, number]> = {
    scout: [[-5.6, -0.3, 3], [5.6, -0.3, 3], [0, 1.6, 5.4], 1],
    fighter: [[-6.4, -0.15, -0.6], [6.4, -0.15, -0.6], [0, 2.5, 4.4], 1],
    freighter: [[-4.4, 0, -3.4], [4.4, 0, -3.4], [0, 2.4, 10.5], 1.5],
    explorer: [[-5.5, 0, -1.4], [5.5, 0, -1.4], [0, 3.8, 5.2], 1.1],
    gunship: [[-6.2, -0.2, 1], [6.2, -0.2, 1], [0, 2.9, 5.8], 1.2],
    raider: [[-3.2, -0.5, -4.8], [3.2, -0.5, -4.8], [0, 1.4, 3.6], 1],
    hauler: [[-5, 0, -3], [5, 0, -3], [0, 2.6, 12], 1.4],
  };
  lights(...L[kind]);
  g.userData.engines = engines;
  g.userData.plumes = plumes;
  g.userData.plumeMat = plumeMat;
  g.userData.nav = nav;
  g.userData.navSeed = Math.random() * 10;
  return g;
}

/** `level` is speed over normal top speed: 0 idle, 1 full throttle, past 1 on the burner. */
export function setEngines(ship: THREE.Object3D, level: number, time = performance.now() / 1000): void {
  for (const e of (ship.userData.engines ?? []) as THREE.Sprite[]) {
    const base = (e.userData.base ??= e.scale.x) as number;
    e.scale.setScalar(base * (0.35 + level * 0.9) * (0.94 + Math.random() * 0.12));
  }
  const mat = ship.userData.plumeMat as THREE.ShaderMaterial | null;
  if (mat) {
    mat.uniforms.level.value += (level - mat.uniforms.level.value) * 0.15;
    mat.uniforms.time.value = time;
  }
  const lvl = mat?.uniforms.level.value ?? level;
  for (const p of (ship.userData.plumes ?? []) as THREE.Mesh[]) {
    const size = p.userData.size as number;
    p.scale.set(size * 0.5, size * 0.5, size * (1.2 + lvl * 3.2 + Math.max(0, lvl - 1) * 5));
  }
  const t = time + (ship.userData.navSeed ?? 0);
  for (const n of (ship.userData.nav ?? []) as { s: THREE.Sprite; strobe: boolean }[]) {
    // Steady wingtips with a slow pulse; the tail strobe double-flashes every 1.6 s.
    const k = t % 1.6;
    n.s.visible = n.strobe ? k < 0.06 || (k > 0.18 && k < 0.24) : true;
    if (!n.strobe) n.s.material.opacity = 0.75 + 0.25 * Math.sin(t * 2);
  }
}

/** Frees everything under an object except the shared glow texture. */
export function dispose(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    // Sprites all share one geometry inside three.js, so leave that alone.
    if (m.geometry && !(o instanceof THREE.Sprite) && !m.geometry.userData.shared) m.geometry.dispose();
    if (o instanceof THREE.InstancedMesh) o.dispose();
    for (const mat of m.material ? [m.material].flat() : []) {
      // Procedural material textures are shared by every hull and station, so they stay.
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture && v !== glowTex && !v.userData.shared) v.dispose();
      mat.dispose();
    }
  });
  root.removeFromParent();
}
