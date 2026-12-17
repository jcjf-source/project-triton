import * as THREE from 'three';
import { downloadFile, h, tool } from './elements';
import { icon } from './icons';

interface Framing {
  system: string;
  subject: string;
  center: THREE.Vector3;
  orientation: THREE.Quaternion;
  distance: number;
  ship: boolean;
  redraw: () => void;
  showShip: (visible: boolean) => void;
  capture: (done: (image: Blob | null) => void) => void;
  close: () => void;
}

/** A paused orbital camera. Gestures are owned by a modal surface so no
 * pointer, wheel or keyboard input can escape into the flight controls. */
export class Photo {
  private yaw = -.7;
  private pitch = .32;
  private zoom = 1;
  private visible = true;

  constructor(private frame: Framing) {
    const touches = new Map<number, THREE.Vector2>();
    const canvas = h('div', { className: 'pan', tabIndex: 0, ariaLabel: 'Orbit camera with drag or arrow keys' });
    const hint = h('span', { className: 'hint' }, 'Drag to orbit · Pinch or scroll to zoom');
    const zoom = (by: number) => {
      this.zoom = THREE.MathUtils.clamp(this.zoom * by, .18, 1.7);
      frame.redraw();
    };
    const orbit = (x: number, y: number) => {
      this.yaw -= x;
      this.pitch = THREE.MathUtils.clamp(this.pitch + y, -1.48, 1.48);
      frame.redraw();
    };
    const setShip = () => {
      this.visible = !this.visible;
      frame.showShip(this.visible);
      show.ariaPressed = String(!this.visible);
      show.title = show.ariaLabel = this.visible ? 'Hide ship' : 'Show ship';
      frame.redraw();
    };
    const show = tool('ship', 'Hide ship', setShip);
    const save = h('button', { className: 'main', ariaLabel: 'Save PNG', onclick: () => {
      save.disabled = true;
      frame.capture(blob => {
        save.disabled = false;
        if (!blob) {
          hint.textContent = 'Image unavailable. Try a device screenshot.';
          return;
        }
        downloadFile(blob, 'Triton-' + frame.system + '-' + Date.now() + '.png');
        hint.textContent = 'PNG ready · Drag to reframe';
      });
    } }, icon('camera'), 'Save');
    const hide = () => {
      dialog.classList.toggle('clean');
      canvas.focus();
    };
    const reset = () => {
      this.yaw = -.7;
      this.pitch = .32;
      this.zoom = 1;
      if (frame.ship && !this.visible) setShip();
      frame.redraw();
    };
    const dialog = h('dialog', { className: 'photo', ariaLabel: 'Photo mode' },
      canvas,
      h('header', {}, h('span', {}, h('small', {}, frame.system), h('strong', {}, frame.subject)),
        tool('close', 'Exit photo mode', () => dialog.close())),
      h('footer', {}, hint, h('div', { className: 'photo-tools' },
        tool('minus', 'Zoom out', () => zoom(.85)), tool('plus', 'Zoom in', () => zoom(1/.85)),
        tool('reset', 'Reset camera', reset), frame.ship ? show : null,
        tool('eye', 'Hide controls. Tap to show again.', hide), save)));

    const separation = () => {
      const [a, b] = touches.values();
      return Math.max(12, a.distanceTo(b));
    };
    let tap = false;
    canvas.onpointerdown = e => {
      canvas.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, new THREE.Vector2(e.clientX,e.clientY));
      tap = touches.size === 1;
    };
    canvas.onpointermove = e => {
      const at = touches.get(e.pointerId);
      if (!at) return;
      const dx = e.clientX - at.x, dy = e.clientY - at.y;
      if (dx || dy) tap = false;
      const before = touches.size === 2 ? separation() : 0;
      at.set(e.clientX,e.clientY);
      if (touches.size === 1) orbit(dx * Math.PI * 2 / innerWidth, dy * Math.PI / innerHeight);
      if (before) zoom(separation() / before);
    };
    canvas.onlostpointercapture = e => { touches.delete(e.pointerId); };
    canvas.onpointercancel = e => { touches.delete(e.pointerId); };
    canvas.onpointerup = e => {
      touches.delete(e.pointerId);
      if (tap && dialog.classList.contains('clean')) hide();
    };
    canvas.onwheel = e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0015)); };
    dialog.onkeydown = e => {
      if (e.code === 'ArrowLeft') orbit(-.08,0);
      else if (e.code === 'ArrowRight') orbit(.08,0);
      else if (e.code === 'ArrowUp') orbit(0,.07);
      else if (e.code === 'ArrowDown') orbit(0,-.07);
      else if (e.key === '+' || e.key === '=') zoom(1.1);
      else if (e.key === '-') zoom(1/1.1);
      else if (e.code === 'KeyH') hide();
      else if (e.code === 'Digit0') reset();
      else return;
      e.preventDefault();
    };
    dialog.onclose = () => {
      dialog.remove();
      frame.close();
    };
    document.body.append(dialog);
    dialog.showModal();
    canvas.focus();
  }

  compose(camera: THREE.PerspectiveCamera) {
    const { orientation, center, distance } = this.frame;
    const reach = distance * Math.max(1, .94 / camera.aspect) / this.zoom;
    camera.position.setFromSphericalCoords(reach, Math.PI/2-this.pitch, this.yaw)
      .applyQuaternion(orientation).add(center);
    camera.up.set(0,1,0).applyQuaternion(orientation);
    camera.lookAt(center);
    camera.fov = 48;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
