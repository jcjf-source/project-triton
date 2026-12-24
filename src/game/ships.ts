import * as THREE from 'three';
import type { HullModel } from '../sim/hulls';
import { joinPlates, plateShape } from './render/assembly';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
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

/** `dark` blends normally, for smoke that should darken what's behind it instead of glowing. */
export function glow(color: THREE.ColorRepresentation, size: number, power = 1, dark = false): THREE.Sprite {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color: new THREE.Color(color).multiplyScalar(power),
      blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending,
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
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying float vT;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vT = clamp(position.z, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 color;
      uniform float level, time;
      varying float vT;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        #include <logdepthbuf_fragment>
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
        float fall = pow(1.0 - vT, 2.2);
        float flick = 0.96 + 0.04 * sin(time * 9.0 + vT * 24.0) * sin(time * 7.0 - vT * 11.0);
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

/** HDR accent for each hull's lit strips: above 1 so the bloom pass catches them. */
const ACCENT: Record<HullKind, THREE.Color> = {
  scout: new THREE.Color(1.6, 3.4, 4.8),
  raider: new THREE.Color(4.8, 1.3, .35),
  fighter: new THREE.Color(2.6, 1.5, 4.8),
  freighter: new THREE.Color(4.6, 2.9, 1),
  explorer: new THREE.Color(1.2, 4.6, 3.3),
  gunship: new THREE.Color(4.8, 1.4, .8),
  hauler: new THREE.Color(4.6, 3.3, 1.5),
};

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
    // Ribbed nozzle, cooling collar and an annular light around the core.
    for (const offset of [.28, .47, .68]) {
      add(new THREE.TorusGeometry(size * (.62 - offset*.11), size * .047, 4, 16), hull, [x,y,z + offset*size]);
    }
    // One throat material per ship, brightened with throttle in setEngines.
    const hot = ((g.userData.hot as THREE.MeshBasicMaterial | undefined) ??= new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(4) }));
    hot.userData.base ??= new THREE.Color(color);
    add(new THREE.TorusGeometry(size*.477, size*.043, 6, 20), hot, [x,y,z+size*.84]);
    const throat = new THREE.Mesh(new THREE.CircleGeometry(size * 0.35, 20), hot);
    throat.position.set(x, y, z + size * 0.81);
    g.add(throat);
    const e = glow(color, size * 2.6, 1.45);
    e.position.set(x, y, z + size * 1.1);
    g.add(e);
    engines.push(e);
    plumeMat ??= plumeMaterial(color);
    const p = new THREE.Mesh(plumeGeo, plumeMat);
    p.position.set(x, y, z + size * 0.8);
    p.userData.size = size;

    g.add(p);
    plumes.push(p);
  };
  // Navigation lights: red to port, green to starboard, a white strobe at the tail.
  const nav: { s: THREE.Sprite; phase: number; strobe: boolean }[] = [];
  const lights = (port: Triple, star: Triple, tail: Triple, size = 1) => {
    for (const [p, c, strobe] of [[port, '#ff3030', false], [star, '#30ff60', false], [tail, '#ffffff', true]] as const) {
      const l = glow(c, size * (strobe ? 1.4 : 1.15), 3.4);
      l.position.set(...p);
      g.add(l);
      nav.push({ s: l, phase: strobe ? 0.3 : 0, strobe });
    }
  };
  const nose = -Math.PI / 2;
  // Emissive service strips, in an HDR accent colour per hull so bloom picks them up.
  const lamp = new THREE.MeshBasicMaterial({ color: ACCENT[kind].clone() });
  const strip = (size: Triple, p: Triple, r: Triple = [0, 0, 0]) => add(new THREE.BoxGeometry(...size), lamp, p, r);
  /** A row of `n` dark radiator slats or greebles, `step` apart. */
  const slats = (n: number, size: Triple, p: Triple, step: Triple) => {
    for (let i = 0; i < n; i++) add(new THREE.BoxGeometry(...size), dark, [p[0] + step[0] * i, p[1] + step[1] * i, p[2] + step[2] * i]);
  };

  if (kind === 'scout') {
    // Wren: a progressively wider lifting body, split radiators and two exposed
    // turbine pods. The painted shoulder and wingtip plates follow the cut lines.
    const bone = plate('#dddcd1', 5);
    const sheet = (pts: [number, number][], width: number, m: THREE.Material, y: number) =>
      add(plateShape(pts, width), m, [0, y, 0]);
    sheet([[-.28,-7.7],[.28,-7.7],[1.68,-2.3],[2.1,2.8],[.86,5.45],[-.86,5.45],[-2.1,2.8],[-1.68,-2.3]], .81, dark, -.1);
    sheet([[-.24,-7.8],[.24,-7.8],[1.4,-2.25],[1.5,1.3],[.69,5.2],[-.69,5.2],[-1.5,1.3],[-1.4,-2.25]], .56, bone, .34);
    sheet([[-.26,-7.8],[.26,-7.8],[.41,-6.47],[-.41,-6.47]], .16, trim, .58);
    sheet([[-.52,-3.6],[.52,-3.6],[1.12,.4],[.58,4.91],[-.58,4.91],[-1.12,.4]], .68, hull, .67);
    // Canopy with a brace and a faired spine behind it.
    add(new THREE.SphereGeometry(1, 20, 12), glass, [0,.84,-2.42], [-.18,0,0], [.81,.77,2.43]);
    add(new THREE.TorusGeometry(.8,.055,6,24), dark, [0,.85,-2.08], [-.41,0,0], [1,.97,1]);
    sheet([[-.67,-.87],[.67,-.87],[.41,3.84],[-.41,3.84]], .41, bone, 1.02);
    for (let i = 0; i < 7; i++) {
      add(new THREE.BoxGeometry(.64,.09,.105), dark, [0,1.23,1.3 + .27*i], [-.18,0,0]);
    }
    const sides = [-1, 1];
    for (const s of sides) {
      const wing = (pts: [number, number][], thickness: number, m: THREE.Material, y: number) =>
        add(plateShape(pts.map(([x,z]) => [x*s,z]), thickness), m, [0,y,0], [0,0,-s*.085]);
      wing([[1.05,-3.5],[2.12,-2.74],[6.44,3.04],[6.25,4.48],[3.95,3.72],[2,4.26],[1.15,3.6]], .27, dark, .12);
      wing([[1.35,-2.7],[2,-2.55],[5.99,2.82],[5.91,4.14],[3.95,3.52],[2,4],[1.35,3]], .19, bone, .35);
      wing([[3.5,-.41],[4.27,.61],[4.27,3.53],[3.5,3.53]], .14, trim, .44);
      wing([[4.54,.97],[4.71,1.19],[4.71,3.66],[4.54,3.62]], .12, dark, .44);
      wing([[5.47,2.19],[6.42,3.25],[6.23,4.46],[5.47,4.08]], .27, trim, .34);
      // Forward cannons, with recoil sleeves.
      add(new THREE.CylinderGeometry(.125,.155,3.9,10), dark, [s*2.7,-.22,-1.14], [Math.PI/2,0,0]);
      add(new THREE.CylinderGeometry(.25,.19,1.83,10), hull, [s*2.7,-.22,-.6], [Math.PI/2,0,0]);
      for (let i=0; i<3; i++) add(new THREE.CylinderGeometry(.17,.17,.13,10), trim, [s*2.7,-.22,-2.9+i*.21], [Math.PI/2,0,0]);
      // Drive cowlings, inset radiator slats and an illuminated service strip.
      const x = s*1.83;
      add(new THREE.CylinderGeometry(.94,.73,5.4,10), hull, [x,0,1.85], [Math.PI/2,0,0]);
      add(new THREE.CylinderGeometry(.94,.99,2,10), bone, [x,0,3.38], [Math.PI/2,0,0]);
      add(new THREE.CylinderGeometry(.91,.78,1.7,10), trim, [x,0,.05], [Math.PI/2,0,0]);
      add(new THREE.CylinderGeometry(.69,.63,.16,10), dark, [x,0,-.89], [Math.PI/2,0,0]);
      slats(6, [.63,.10,.1], [x,.85,1], [0,0,.22]);
      strip([.44,.08,.1], [x,.93,4.17]);
      // Canted fins sweep back over the nozzles.
      add(plateShape([[-.86,2.1],[1.25,4.44],[1.19,5.51],[-.82,4.74]], .13), trim, [x,1,0], [0,0,Math.PI/2-s*.48]);
      add(plateShape([[.54,3.64],[.83,4.01],[.82,5.3],[.54,5.2]], .18), dark, [x,1,0], [0,0,Math.PI/2-s*.48]);
      add(new THREE.CylinderGeometry(.76,.94,1.23,12), dark, [x,0,4.87], [Math.PI/2,0,0]);
      engine(x,0,5.06,1.15,'#4dc6ff');
    }
    strip([.84,.16,.19], [0,.24,5.45]);
  } else if (kind === 'raider') {
    // Jackal: a stretched, blade-nosed hull with forward-swept mandible blades
    // drooping either side of the cockpit, and one big drive in a dark shroud.
    const sheet = (pts: [number, number][], t: number, m: THREE.Material, y: number) => add(plateShape(pts, t), m, [0, y, 0]);
    sheet([[-.3,-5.6],[.3,-5.6],[1.5,-1.6],[2,1.6],[1.3,3.9],[-1.3,3.9],[-2,1.6],[-1.5,-1.6]], .9, dark, -.15);
    sheet([[-.22,-5.4],[.22,-5.4],[1.25,-1.5],[1.7,1.5],[1.1,3.7],[-1.1,3.7],[-1.7,1.5],[-1.25,-1.5]], .6, hull, .3);
    sheet([[-.2,-5.5],[.2,-5.5],[.42,-4.2],[-.42,-4.2]], .2, trim, .62);
    add(new THREE.BoxGeometry(.8, .5, 5), dark, [0, -.62, -.6]);
    // Canopy, then a raised spine with radiator slats on both shoulders.
    add(new THREE.SphereGeometry(.8, 12, 8), glass, [0, .72, -1.9], [-.08, 0, 0], [.7, .5, 1.6]);
    add(new RoundedBoxGeometry(.9, .5, 4.4, 2, .12), hull, [0, .72, 1.4]);
    add(new THREE.BoxGeometry(.46, .14, 3.4), trim, [0, 1.0, 1.5]);
    strip([.1, .06, 3.2], [0, 1.08, 1.5]);
    add(new THREE.CylinderGeometry(1.15, 1, 1.4, 10), dark, [0, 0, 3.75], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) {
      slats(5, [.62, .08, .12], [s * .95, .64, 1], [0, 0, .32]);
      const blade = (pts: [number, number][], t: number, m: THREE.Material, y: number) =>
        add(plateShape(pts.map(([x, z]) => [x * s, z]), t), m, [0, y, 0], [0, 0, -s * .18]);
      blade([[1.1,-1.2],[2.9,-5],[3.4,-5.2],[3.25,-3.9],[2.3,1.6],[1.5,2.8]], .26, dark, -.35);
      blade([[1.4,-1],[2.95,-4.4],[3.1,-3.9],[2.15,1.2],[1.55,2.1]], .16, trim, -.18);
      blade([[1.32,-1.45],[2.95,-4.85],[3.08,-4.7],[1.48,-1.25]], .05, lamp, -.1);
      // Cheek intakes and swept tail planes.
      add(new THREE.BoxGeometry(.7, .6, 1.7), hull, [s * 1.5, -.1, -.6]);
      add(new THREE.BoxGeometry(.5, .4, .1), dark, [s * 1.5, -.1, -1.46]);
      add(new THREE.BoxGeometry(3, .3, 1.6), hull, [s * 1.8, -.2, 1.2], [0, 0, s * -.2]);
      add(new THREE.BoxGeometry(1.8, .08, 1), dark, [s * 1.95, -.04, 1.15], [0, 0, s * -.2]);
      strip([2.2, .06, .08], [s * 1.9, -.12, 2.02], [0, 0, s * -.2]);
    }
    engine(0, 0, 4.4, 1.5, '#ff8a4a');
  } else if (kind === 'fighter') {
    // Kestrel: a dart with forward-swept wings and four guns.
    add(new THREE.ConeGeometry(1.2, 8.5, 8), hull, [0, 0, -4.2], [nose, 0, 0], [1, 1, 0.65]);
    add(new THREE.CylinderGeometry(1.3, 1.6, 4.5, 8), hull, [0, 0, 2], [nose, 0, 0], [1, 1, 0.7]);
    add(new THREE.SphereGeometry(0.8, 12, 8), glass, [0, 0.62, -2.3], [0, 0, 0], [0.75, 0.6, 2.1]);
    // Dorsal spine with radiator slats, and a fin with a lit trailing edge.
    add(new THREE.BoxGeometry(.7, .4, 3.8), dark, [0, .95, 1.7]);
    slats(6, [.9, .07, .12], [0, 1.16, .4], [0, 0, .44]);
    add(new THREE.BoxGeometry(0.16, 2.2, 2.4), trim, [0, 1.3, 3.4], [-0.45, 0, 0]);
    strip([.2, 1.7, .06], [0, 1.82, 4.47], [-.45, 0, 0]);
    for (const s of [-1, 1]) {
      const r: Triple = [0, s * 0.42, s * 0.06];
      add(new RoundedBoxGeometry(5.6, 0.18, 2.1, 2, .06), hull, [s * 3.4, -0.25, 0.6], r);
      add(new THREE.BoxGeometry(4.2, .05, 1.1), dark, [s * 3.2, -.15, .7], r);
      add(new THREE.BoxGeometry(1.2, 0.26, 2.3), trim, [s * 5.6, -0.2, -0.4], r);
      strip([4.4, .05, .08], [s * 3.0, -.16, -.31], r);
      add(new THREE.CylinderGeometry(0.12, 0.15, 3.6, 8), dark, [s * 3.1, -0.3, -1.6], [Math.PI / 2, 0, 0]);
      add(new THREE.CylinderGeometry(0.1, 0.13, 3, 8), dark, [s * 1.3, -0.7, -4.2], [Math.PI / 2, 0, 0]);
      // Cheek intakes feeding the nacelles.
      add(new THREE.BoxGeometry(.5, .6, 1.8), hull, [s * 1.12, -.2, -.7]);
      add(new THREE.BoxGeometry(.36, .44, .1), dark, [s * 1.12, -.2, -1.62]);
      add(new RoundedBoxGeometry(0.9, 0.9, 3.6, 2, .12), hull, [s * 1.7, -0.3, 2.6]);
      add(new THREE.BoxGeometry(.7, .7, .1), dark, [s * 1.7, -.3, .78]);
      slats(5, [.6, .06, .12], [s * 1.7, .17, 1.4], [0, 0, .32]);
      engine(s * 1.7, -0.3, 4.6, 0.85, '#b28cff');
    }
  } else if (kind === 'freighter') {
    // Drayhorse: cockpit up front, a spine of cargo pods, a block of engines.
    add(new RoundedBoxGeometry(4.2, 3, 4.6, 2, .25), hull, [0, 1, -8.5]);
    add(new THREE.BoxGeometry(3.4, 1, 0.5), glass, [0, 1.8, -10.9], [-0.3, 0, 0]);
    add(new THREE.BoxGeometry(3.2, .1, 2.6), dark, [0, 2.52, -8]);
    add(new THREE.BoxGeometry(1.6, 1.6, 18), dark, [0, 0, 0.5]);
    for (let i = 0; i < 9; i++) add(new THREE.BoxGeometry(1.4, .16, .28), hull, [0, .86, -6.4 + i * 1.65]);
    for (let i = 0; i < 3; i++) {
      for (const s of [-1, 1]) {
        const z = -3.4 + i * 4.8;
        add(new THREE.CylinderGeometry(1.7, 1.7, 4.4, 12), i === 1 ? trim : hull, [s * 2.1, 0, z], [Math.PI / 2, 0, 0]);
        for (const b of [-1.6, 1.6]) add(new THREE.CylinderGeometry(1.78, 1.78, .3, 12, 1, true), dark, [s * 2.1, 0, z + b], [Math.PI / 2, 0, 0]);
      }
    }
    add(new RoundedBoxGeometry(6, 3.4, 3, 2, .25), hull, [0, 0, 9.6]);
    slats(7, [.42, .1, 2.2], [-1.8, 1.72, 9.6], [.6, 0, 0]);
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(.1, 1.5, 3), dark, [s * 2.1, .7, -8.2]);
      strip([.06, .1, 3.4], [s * 2.13, 1.9, -8.5]);
      add(new THREE.BoxGeometry(.1, 1.8, 2.2), dark, [s * 3.02, -.4, 9.6]);
      strip([.06, .1, 2.4], [s * 3.03, .9, 9.6]);
      add(new THREE.BoxGeometry(0.4, 0.4, 2.4), dark, [s * 3.4, 1.9, -6.8]);
      add(new THREE.BoxGeometry(0.3, 2.4, 1.4), trim, [s * 3.1, 1.6, 9.2]);
      engine(s * 1.7, 0.8, 11.8, 1.3, '#ffbe6a');
      engine(s * 1.7, -0.8, 11.8, 1.3, '#ffbe6a');
    }
  } else if (kind === 'explorer') {
    // Lantern: a long boom between a sensor head and a ring-shrouded drive.
    add(new THREE.CylinderGeometry(0.9, 1.6, 6.5, 8), hull, [0, 0, -4], [nose, 0, 0]);
    add(new THREE.CylinderGeometry(1.66, 1.66, .3, 8), dark, [0, 0, -.9], [nose, 0, 0]);
    add(new THREE.SphereGeometry(1.5, 14, 10), glass, [0, 0.3, -7.2], [0, 0, 0], [1, 0.8, 1.2]);
    strip([.1, .06, 3.2], [0, 1.33, -3.6], [-.107, 0, 0]);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(.1, .6, 2.6), dark, [s * 1.27, 0, -3.6], [0, s * .107, 0]);
    add(new THREE.CylinderGeometry(0.55, 0.55, 7, 8), dark, [0, 0, 2.5], [Math.PI / 2, 0, 0]);
    // Radiator saddle on the boom, and lit service strips down its flanks.
    add(new RoundedBoxGeometry(1.6, .3, 3.2, 2, .08), hull, [0, .58, 1.6]);
    slats(7, [1.3, .08, .12], [0, .76, .4], [0, 0, .4]);
    for (const s of [-1, 1]) strip([.08, .08, 4.6], [s * .56, 0, 2.6]);
    add(new THREE.TorusGeometry(3.2, 0.42, 8, 24), trim, [0, 0, 5.2]);
    add(new THREE.CylinderGeometry(0.14, 0.18, 3, 8), dark, [0, -1.1, -6], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
      add(new THREE.BoxGeometry(0.3, 3, 1.4), hull, [Math.cos(a) * 1.7, Math.sin(a) * 1.7, 5.2], [0, 0, a - Math.PI / 2]);
    }
    const solar = new THREE.MeshPhysicalMaterial({ color: '#1c3354', roughness: 0.2, metalness: 0.8, clearcoat: 1, iridescence: 0.6, emissive: '#0a1830', flatShading: true });
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(4.6, 0.12, 1.8), solar, [s * 3.2, 0, -1.4]);
      for (const x of [1.0, 2.5, 4.0, 5.45]) add(new THREE.BoxGeometry(.07, .16, 1.86), dark, [s * x, 0, -1.4]);
    }
    engine(0, 0, 6.4, 1.6, '#7affd6');
  } else if (kind === 'gunship') {
    // Bastion: a broad armoured wedge with two wing turrets, a dorsal turret and twin reactor engines.
    add(new THREE.CylinderGeometry(0.6, 3.2, 10, 4), hull, [0, 0, -2.5], [nose, Math.PI / 4, 0], [1.4, 1, 0.55]);
    add(new RoundedBoxGeometry(4.4, 2.4, 6, 2, .25), hull, [0, 0.3, 3.2]);
    add(new THREE.BoxGeometry(2.2, 0.7, 2.6), glass, [0, 1.6, -0.6], [-0.2, 0, 0]);
    add(new THREE.BoxGeometry(3.6, 0.5, 5), trim, [0, 1.6, 3.4]);
    slats(6, [2.6, .08, .14], [0, 1.88, 1.6], [0, 0, .58]);
    // Dorsal turret.
    add(new THREE.CylinderGeometry(1, 1.2, 0.8, 10), dark, [0, 1.9, -3.4]);
    add(new THREE.CylinderGeometry(0.16, 0.2, 2.8, 8), dark, [0, 1.95, -4.8], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) {
      strip([.08, .08, 4.4], [s * 1.82, 1.66, 3.4]);
      add(new THREE.BoxGeometry(.08, 1.4, 4.4), dark, [s * 2.21, .1, 3.3]);
      add(new RoundedBoxGeometry(4, 0.5, 4.6, 2, .12), hull, [s * 3.6, -0.2, 1], [0, 0, s * -0.08]);
      add(new THREE.BoxGeometry(2.8, .06, 3), dark, [s * 3.5, .07, 1.2], [0, 0, s * -0.08]);
      strip([3.4, .08, .08], [s * 3.6, -.04, -1.33], [0, 0, s * -0.08]);
      add(new RoundedBoxGeometry(1.4, 1.6, 5.2, 2, .15), trim, [s * 5.4, -0.2, 1.4]);
      slats(5, [1, .07, .14], [s * 5.4, .62, .2], [0, 0, .5]);
      add(new THREE.CylinderGeometry(0.75, 0.9, 0.7, 10), dark, [s * 3.8, -0.2, -2.4]);
      add(new THREE.CylinderGeometry(0.15, 0.18, 2.4, 8), dark, [s * 3.8, -0.2, -3.6], [Math.PI / 2, 0, 0]);
      add(new THREE.BoxGeometry(0.3, 2.2, 2.4), hull, [s * 2, 1.6, 5.4], [0.3, 0, s * -0.25]);
      engine(s * 1.25, 0.2, 6.6, 1.35, '#ff7a5a');
    }
  } else {
    // Hauler: a cab, a bare spine of framed containers and an engine yoke.
    add(new RoundedBoxGeometry(3.4, 3, 5, 2, .25), hull, [0, 0.4, -9]);
    add(new THREE.BoxGeometry(2.6, 0.9, 0.4), glass, [0, 1, -11.6]);
    add(new THREE.BoxGeometry(2.4, .08, 2.8), dark, [0, 1.92, -8.4]);
    add(new THREE.BoxGeometry(1.2, 1.2, 20), dark, [0, 0, 2]);
    for (let i = 0; i < 3; i++) {
      for (const s of [-1, 1]) {
        const z = -3 + i * 5.2;
        add(new THREE.BoxGeometry(3.4, 3.6, 4.6), i === 1 ? trim : hull, [s * 2.5, 0, z]);
        for (const e of [-2.2, 2.2]) add(new THREE.BoxGeometry(3.52, 3.72, .24), dark, [s * 2.5, 0, z + e]);
        for (const r of [-.8, .8]) add(new THREE.BoxGeometry(.08, 3.3, .14), dark, [s * 4.22, 0, z + r]);
      }
    }
    add(new RoundedBoxGeometry(6, 1.6, 1.8, 2, .2), hull, [0, 0, 10.8]);
    slats(7, [.45, .08, 1.2], [-1.8, .84, 10.8], [.6, 0, 0]);
    strip([1.6, .08, .08], [0, .4, 11.72]);
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(.08, 1.2, 2.6), dark, [s * 1.72, .1, -8.8]);
      strip([.06, .1, 3.6], [s * 1.73, 1.5, -9]);
    }
    engine(-2, 0, 13, 1.7, '#ffd08a');
    engine(2, 0, 13, 1.7, '#ffd08a');
  }
  const L: Record<HullKind, [Triple, Triple, Triple, number]> = {
    scout: [[-6.38, -.24, 3.52], [6.38, -.24, 3.52], [0, 1.27, 3.45], 1],
    fighter: [[-6.4, -0.15, -0.6], [6.4, -0.15, -0.6], [0, 2.5, 4.4], 1],
    freighter: [[-4.4, 0, -3.4], [4.4, 0, -3.4], [0, 2.4, 10.5], 1.5],
    explorer: [[-5.5, 0, -1.4], [5.5, 0, -1.4], [0, 3.8, 5.2], 1.1],
    gunship: [[-6.2, -0.2, 1], [6.2, -0.2, 1], [0, 2.9, 5.8], 1.2],
    raider: [[-3.2, -0.5, -4.8], [3.2, -0.5, -4.8], [0, 1.4, 3.6], 1],
    hauler: [[-5, 0, -3], [5, 0, -3], [0, 2.6, 12], 1.4],
  };
  joinPlates(g);
  g.userData.paint = trim.color;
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
    e.scale.setScalar(base * (0.48 + level * .76) * (1 + .035*Math.sin(time*11)));
  }
  const mat = ship.userData.plumeMat as THREE.ShaderMaterial | null;
  if (mat) {
    mat.uniforms.level.value += (level - mat.uniforms.level.value) * 0.15;
    mat.uniforms.time.value = time;
  }
  const lvl = mat?.uniforms.level.value ?? level;
  const hot = ship.userData.hot as THREE.MeshBasicMaterial | undefined;
  if (hot) hot.color.copy(hot.userData.base).multiplyScalar(1.6 + Math.min(lvl, 1.6) * 3);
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
