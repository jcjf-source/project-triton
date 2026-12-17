import * as THREE from 'three';

const N = 48;
const STEP = 0.025;

/**
 * A glowing ribbon left by an engine at speed. It is rebuilt on the CPU every frame so it always
 * faces the camera, and it fades along its length and with how hard the engine was pushing.
 */
export class Trail {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private pts: THREE.Vector3[] = [];
  private power: number[] = [];
  private clock = 0;
  private width: number;
  private color: THREE.Color;

  constructor(color: THREE.ColorRepresentation, width: number) {
    this.width = width;
    this.color = new THREE.Color(color).multiplyScalar(0.9);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
    const index: number[] = [];
    for (let i = 0; i < N - 1; i++) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geo.setIndex(index);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    this.mesh.frustumCulled = false;
  }

  /** `head` is where the trail leaves the ship; `power` 0..1 is how bright the new section is. */
  update(dt: number, head: THREE.Vector3, cam: THREE.Vector3, power: number): void {
    this.clock += dt;
    if (!this.pts.length || this.clock >= STEP) {
      this.clock = 0;
      this.pts.unshift(head.clone());
      this.power.unshift(power);
      if (this.pts.length > N) {
        this.pts.pop();
        this.power.pop();
      }
    } else {
      this.pts[0].copy(head);
      this.power[0] = power;
    }
    const pos = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.mesh.geometry.attributes.color as THREE.BufferAttribute;
    const along = new THREE.Vector3(), view = new THREE.Vector3(), side = new THREE.Vector3();
    const n = this.pts.length;
    let lit = false;
    for (let i = 0; i < N; i++) {
      const p = this.pts[Math.min(i, n - 1)];
      const q = this.pts[Math.min(i + 1, n - 1)];
      along.subVectors(p, q);
      if (along.lengthSq() < 1e-6 && i > 0) along.subVectors(this.pts[Math.min(i - 1, n - 1)], p);
      view.subVectors(cam, p);
      side.crossVectors(along, view).normalize();
      const t = i / (N - 1);
      const k = i < n ? this.power[i] * Math.pow(1 - t, 1.6) : 0;
      if (k > 0.01) lit = true;
      const w = this.width * (0.4 + 0.6 * (1 - t));
      pos.setXYZ(i * 2, p.x + side.x * w, p.y + side.y * w, p.z + side.z * w);
      pos.setXYZ(i * 2 + 1, p.x - side.x * w, p.y - side.y * w, p.z - side.z * w);
      col.setXYZ(i * 2, this.color.r * k, this.color.g * k, this.color.b * k);
      col.setXYZ(i * 2 + 1, this.color.r * k, this.color.g * k, this.color.b * k);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.mesh.visible = lit;
  }

  /** Teleports (lanes, gates) would draw a streak across the sky, so start over. */
  reset(): void {
    this.pts.length = 0;
    this.power.length = 0;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.removeFromParent();
  }
}
