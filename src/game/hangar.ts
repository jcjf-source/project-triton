import * as THREE from 'three';
import { quality, supportsHDR } from './render/quality';
import { reduceFlicker } from './comfort';
import { h } from './elements';
import { icon } from './icons';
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
  private queued = false;
  private visible = false;
  private spinning = !reduceFlicker;
  private resize?: ResizeObserver;
  private watch?: IntersectionObserver;
  private last = 0;
  private studioMap?: THREE.WebGLRenderTarget;

  private setup(): THREE.WebGLRenderer {
    const r = new THREE.WebGLRenderer({ antialias: true });
    this.scene.background = new THREE.Color('#0c1a29');
    r.setPixelRatio(Math.min(devicePixelRatio, quality().pixelRatio));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.15;
    // A soft studio: a warm key, a cool fill and a bright strip for reflections.
    if (supportsHDR(r)) {
      const studio = new THREE.Scene();
      studio.background = new THREE.Color('#141c26');
      const strip = new THREE.Mesh(new THREE.BoxGeometry(12, 0.6, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.6, 5) }));
      strip.position.set(0, 6, 2);
      studio.add(strip);
      const lightStudio = () => {
        const pm = new THREE.PMREMGenerator(r);
        this.studioMap = pm.fromScene(studio, 0.04);
        this.scene.environment = this.studioMap.texture;
        this.scene.environmentIntensity = 0.6;
        pm.dispose();
      };
      lightStudio();
      r.domElement.addEventListener('webglcontextlost', () => {
        this.studioMap?.dispose();
        dispose(this.scene);
      });
      r.domElement.addEventListener('webglcontextrestored', lightStudio);
    } else {
      this.scene.add(new THREE.HemisphereLight('#bddffb','#7a7198',1));
    }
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
    r.domElement.addEventListener('webglcontextrestored', () => this.requestDraw());
    return (this.renderer = r);
  }

  /** Puts the turntable into `parent` showing `model` in `paint`. */
  mount(parent: HTMLElement, model: HullModel, paint: string, calm: boolean): void {
    const r = this.renderer ?? this.setup();
    this.visible = false;
    this.watch?.disconnect();
    this.resize?.disconnect();
    if (calm) this.spinning = false;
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
    const canvas = r.domElement;
    canvas.className = 'hangar-view';
    canvas.tabIndex = 0;
    canvas.ariaLabel = 'Ship preview. Drag or use left and right arrows to rotate.';
    const toggle = h('button', { className: 'spin' });
    const setSpin = (on: boolean) => {
      this.spinning = on;
      toggle.ariaLabel = toggle.title = on ? 'Pause rotation' : 'Rotate ship';
      toggle.replaceChildren(icon(on ? 'pause' : 'roll'));
      this.requestDraw();
    };
    toggle.onclick = () => setSpin(!this.spinning);
    setSpin(this.spinning);
    let drag: { pointer: number; x: number; angle: number } | null = null;
    canvas.onpointerdown = e => {
      if (drag || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      drag = { pointer: e.pointerId, x: e.clientX, angle: this.angle };
    };
    canvas.onpointermove = e => {
      if (e.pointerId !== drag?.pointer) return;
      const dx = e.clientX - drag.x;
      if (this.spinning && Math.abs(dx) < 5) return;
      if (this.spinning) setSpin(false);
      this.angle = drag.angle + dx * Math.PI * 2 / canvas.clientWidth;
      this.requestDraw();
    };
    canvas.onlostpointercapture = e => { if (e.pointerId === drag?.pointer) drag = null; };
    canvas.onkeydown = e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      this.angle += e.key === 'ArrowRight' ? .18 : -.18;
      setSpin(false);
    };
    parent.append(canvas, h('small', {}, 'Drag to rotate'), toggle);
    const fit = () => {
      if (!parent.isConnected) {
        this.resize?.disconnect();
        this.watch?.disconnect();
        this.visible = false;
        return;
      }
      const w = parent.clientWidth;
      if (!w) return;
      const h = Math.max(150, Math.min(365, Math.round(w * .46)));
      r.setSize(w, h, true);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.requestDraw();
    };
    this.resize = new ResizeObserver(fit);
    this.resize.observe(parent);
    this.watch = new IntersectionObserver(entries => {
      this.visible = entries.at(-1)!.isIntersecting;
      if (this.visible) this.requestDraw();
    });
    this.watch.observe(canvas);
    fit();
  }

  private requestDraw() {
    if (!this.visible || this.queued) return;
    this.queued = true;
    requestAnimationFrame(t => this.tick(t));
  }

  private tick(t: number): void {
    const r = this.renderer!;
    this.queued = false;
    if (!this.visible || !r.domElement.isConnected || !this.ship || r.getContext().isContextLost()) return;
    if (this.spinning && t - this.last < 32) return this.requestDraw();
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    if (this.spinning) {
      this.angle += dt * 0.35;
      this.ship.position.y = Math.sin(t / 1400) * 0.25;
    }
    this.ship.rotation.y = this.angle;
    setEngines(this.ship, this.spinning ? 0.55 + 0.1 * Math.sin(t / 700) : .55, this.spinning ? t / 1000 : 0);
    r.render(this.scene, this.camera);
    if (this.spinning) this.requestDraw();
  }
}

export const hangar = new Hangar();
