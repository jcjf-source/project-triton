import * as THREE from 'three';

const N = 40;
const STEP = .024;

/** Nozzle positions are sampled in world space, so wakes keep the bank and
 * curvature of the turn. All nozzles on a ship share a single draw call. */
export class Trail {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private nozzles: THREE.Vector3[];
  private tracks: THREE.Vector3[][];
  private power = new Float32Array(N);
  private clock = 0;
  private size = 0;
  private along = new THREE.Vector3();
  private side = new THREE.Vector3();
  private view = new THREE.Vector3();
  private head = new THREE.Vector3();
  private width: number;

  constructor(private ship: THREE.Group, radius: number, separate: boolean) {
    const engines: THREE.Sprite[] = ship.userData.engines ?? [];
    this.nozzles = engines.map(e => e.position);
    if (!this.nozzles.length) this.nozzles.push(new THREE.Vector3(0, 0, radius * .6));
    if (!separate) {
      this.nozzles = [this.nozzles.reduce((a, e) => a.add(e), new THREE.Vector3()).divideScalar(this.nozzles.length)];
    }
    this.width = separate ? (ship.userData.plumes?.[0]?.userData.size ?? radius * .16) * .62 : radius * .16;
    this.tracks = this.nozzles.map(() => Array.from({ length: N }, () => new THREE.Vector3()));
    const geo = new THREE.BufferGeometry();
    const count = this.nozzles.length * N * 2;
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2).setUsage(THREE.DynamicDrawUsage));
    const index: number[] = [];
    for (let j = 0; j < this.nozzles.length; j++) {
      for (let i = 0; i < N - 1; i++) {
        const a = 2 * (i + j * N);
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    geo.setIndex(index);
    const color = engines[0]?.material.color.clone() ?? new THREE.Color('#8dd8ff');
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { color: { value: color } },
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec2 ribbon;
        void main(){
          ribbon = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        uniform vec3 color;
        varying vec2 ribbon;
        void main(){
          #include <logdepthbuf_fragment>
          float x = ribbon.x * ribbon.x;
          float core = exp(-x * 42.);
          float edge = exp(-x * 4.) * .28;
          vec3 c = color * (edge + core*.56) + vec3(.1,.21,.32) * core;
          gl_FragColor = vec4(c * ribbon.y, 1.);
        }`,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      side: THREE.DoubleSide, forceSinglePass: true,
    }));
    this.mesh.frustumCulled = false;
  }

  update(dt: number, camera: THREE.Vector3, power: number) {
    this.ship.updateWorldMatrix(true, false);
    this.clock += dt;
    if (this.size && this.head.copy(this.nozzles[0]).applyMatrix4(this.ship.matrixWorld).distanceToSquared(this.tracks[0][0]) > 400 ** 2) {
      this.size = 0;
    }
    const sample = !this.size || this.clock >= STEP;
    if (sample) {
      this.clock %= STEP;
      this.size = Math.min(N, this.size + 1);
      this.power.copyWithin(1, 0, this.size - 1);
    }
    this.power[0] = power;
    const { position, uv } = this.mesh.geometry.attributes;
    let lit = false;
    for (let j = 0; j < this.tracks.length; j++) {
      const points = this.tracks[j];
      if (sample) points.unshift(points.pop()!);
      points[0].copy(this.nozzles[j]).applyMatrix4(this.ship.matrixWorld);
      for (let i = 0; i < N; i++) {
        const p = points[Math.min(i, this.size - 1)];
        this.along.subVectors(points[Math.max(0, i - 1)], points[Math.min(i + 1, this.size - 1)]);
        this.view.subVectors(camera, p);
        const t = i / (N - 1);
        const k = i < this.size ? this.power[i] * (1 - t) ** 2 : 0;
        if (k > .01) lit = true;
        const w = this.width * (.35 + .65 * (1 - t));
        const side = this.side.crossVectors(this.along, this.view).setLength(w);
        const a = (j * N + i) * 2;
        position.setXYZ(a, p.x + side.x, p.y + side.y, p.z + side.z);
        position.setXYZ(a + 1, p.x - side.x, p.y - side.y, p.z - side.z);
        uv.setXY(a, -1, k);
        uv.setXY(a + 1, 1, k);
      }
    }
    position.needsUpdate = uv.needsUpdate = true;
    this.mesh.visible = lit && this.size > 1;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.removeFromParent();
  }
}

/** Each mote is fixed in a repeating cube in space. Project a short exposure
 * along the ship's actual velocity, so even sideways drift has parallax. */
export function driftParticles(dust: THREE.ColorRepresentation) {
  const p: number[] = [], tail: number[] = [], tint: number[] = [];
  for (let i = 0; i < 880; i++) {
    const x = Math.random(), y = Math.random(), z = Math.random(), k = Math.random();
    p.push(x,y,z,x,y,z);
    tail.push(0,1);
    tint.push(k,k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('tail', new THREE.Float32BufferAttribute(tail, 1));
  g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { velocity: { value: new THREE.Vector3() }, dust: { value: new THREE.Color(dust) } },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform vec3 dust, velocity;
      attribute float tint, tail;
      varying vec3 light;
      void main(){
        float speed = length(velocity);
        float fast = smoothstep(200.,2200.,speed);
        vec3 v = (fract(position - cameraPosition / 530.) - .5) * 530.;
        vec3 along = velocity * (.009 + .018 * fast) * (.6 + tint*.5);
        float fade = smoothstep(14.,48.,length(v)) * (1.-smoothstep(180.,265.,length(v)));
        vec3 hot = mix(vec3(.25,.55,1.),vec3(.95,.91,1.),tint);
        light = mix(dust,hot,fast) * (.18 + fast*.75) * (.45+tint) * fade * (1.-.96*tail);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(v - tail*along, 1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 light;
      void main(){
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4(light,1.);
      }`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  });
  const mesh = new THREE.LineSegments(g, m);
  mesh.frustumCulled = false;
  return mesh;
}
