import * as THREE from 'three';
import type { HullModel } from '../sim/hulls';
import { buildShip, dispose, setEngines } from './ships';

/**
 * A small turntable that shows a hull in the ship dealer. One renderer is made the first time
 * it is needed and reused; it stops drawing whenever its canvas leaves the page.
 */
class Hangar {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 2, 0.5, 500);
  private ship: THREE.Group | null = null;
  private shown = '';
  private angle = 0.9;
  private running = false;
  private last = 0;

  private setup(): THREE.WebGLRenderer {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.15;
    // A soft studio: a warm key, a cool fill and a bright strip for reflections.
    const studio = new THREE.Scene();
    studio.background = new THREE.Color('#141c26');
    const strip = new THREE.Mesh(new THREE.BoxGeometry(12, 0.6, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.6, 5) }));
    strip.position.set(0, 6, 2);
    studio.add(strip);
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(studio, 0.04).texture;
    this.scene.environmentIntensity = 0.6;
    pm.dispose();
    const key = new THREE.DirectionalLight('#ffe6c8', 3.2);
    key.position.set(20, 25, 15);
    const fill = new THREE.DirectionalLight('#5a7cff', 0.9);
    fill.position.set(-25, 5, -10);
    const rim = new THREE.DirectionalLight('#ffffff', 1.6);
    rim.position.set(0, 10, -30);
    this.scene.add(key, fill, rim);
    // A faint deck grid under the ship.
    const grid = new THREE.GridHelper(80, 32, '#3b5068', '#1f2b38');
    grid.position.y = -4;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.5;
    this.scene.add(grid);
    return (this.renderer = r);
  }

  /** Puts the turntable into `parent` showing `model` in `paint`. */
  mount(parent: HTMLElement, model: HullModel, paint: string): void {
    const r = this.renderer ?? this.setup();
    const key = `${model}:${paint}`;
    if (key !== this.shown) {
      if (this.ship) dispose(this.ship);
      this.ship = buildShip(model, paint);
      this.scene.add(this.ship);
      this.shown = key;
      const box = new THREE.Box3().setFromObject(this.ship);
      const size = box.getSize(new THREE.Vector3()).length();
      this.camera.position.set(0, size * 0.26, size * 0.82);
      this.camera.lookAt(0, -size * 0.04, 0);
    }
    parent.append(r.domElement);
    r.domElement.className = 'hangar-view';
    const fit = () => {
      const w = parent.clientWidth || 520, h = Math.round(w * 0.42);
      r.setSize(w, h, true);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    };
    fit();
    if (!this.running) {
      this.running = true;
      this.last = performance.now();
      requestAnimationFrame((t) => this.tick(t));
    }
  }

  private tick(t: number): void {
    const r = this.renderer!;
    if (!r.domElement.isConnected || !this.ship) {
      this.running = false;
      return;
    }
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    this.angle += dt * 0.35;
    this.ship.rotation.y = this.angle;
    this.ship.position.y = Math.sin(t / 1400) * 0.25;
    setEngines(this.ship, 0.55 + 0.1 * Math.sin(t / 700), t / 1000);
    r.render(this.scene, this.camera);
    requestAnimationFrame((n) => this.tick(n));
  }
}

export const hangar = new Hangar();
