import { icon, type Icon } from './icons';
import { stickVector, type Input } from './input';

interface TouchState {
  destination: string;
  range: string;
  throttle: number;
  auto: boolean;
  cruise: boolean;
  drift: boolean;
  cockpit: boolean;
  use: string;
  scan: string;
  pulseCooldown: number;
  missiles: number;
  flares: number;
  locked: boolean;
  incoming: boolean;
}

function div(className: string, ...nodes: Node[]) {
  const el = document.createElement('div');
  el.className = className;
  el.append(...nodes);
  return el;
}

function label(el: HTMLElement, value: string) {
  if (el.textContent !== value) el.textContent = value;
}

/** Capturing on the control, not the whole page, leaves menu scrolling native.
 * A lost capture and a cancelled system gesture must end the same way as a lift. */
function drag(el: HTMLElement, start: (e: PointerEvent) => void, move: (e: PointerEvent) => void, end: () => void) {
  let pointer: number | null = null;
  const finish = () => {
    if (pointer === null) return;
    const id = pointer;
    pointer = null;
    if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
    el.classList.remove('pressed');
    end();
  };
  el.addEventListener('pointerdown', e => {
    if (pointer !== null || e.button !== 0) return;
    e.preventDefault();
    pointer = e.pointerId;
    el.setPointerCapture(pointer);
    el.classList.add('pressed');
    start(e);
    move(e);
  });
  el.addEventListener('pointermove', e => { if (pointer === e.pointerId) move(e); });
  for (const event of ['pointerup','pointercancel','lostpointercapture'] as const) {
    el.addEventListener(event, e => { if (pointer === e.pointerId) finish(); });
  }
  return finish;
}

/** One flight deck for portrait and landscape. Discrete actions use the same
 * bindings as the keyboard. Throttle latches, steering springs back to neutral. */
export class TouchDeck {
  readonly el = div('deck');
  private actions = new Map<string, HTMLButtonElement>();
  private resets: (() => void)[] = [];
  private stick = div('stick', div('knob'));
  private throttle = div('throttle', div('rail', div('lever')));
  private tray = div('auxiliary');
  private destination = div('destination');
  private range = div('distance');
  private use = div('use-label');
  private scan = div('scan-label');
  private lastThrottle = -1;

  constructor(root: HTMLElement, private input: Input) {
    const key = (code: string, name: Icon, title: string, hold = false) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.key = code;
      button.ariaLabel = button.title = title;
      button.append(icon(name), div('cap', document.createTextNode(title)));
      this.actions.set(code, button);
      if (hold) {
        let id: number;
        this.resets.push(drag(button, e => {
          id = e.pointerId;
          input.hold(id, code);
        }, () => {}, () => input.lift(id)));
      } else button.onclick = () => {
        if (!input.active) return;
        if (code === 'More') this.toggleTray();
        else {
          if (this.tray.contains(button)) this.toggleTray(false);
          this.input.onKey(code);
        }
      };
      return button;
    };
    const nav = key('KeyL', 'nav', 'Nav');
    nav.replaceChildren(icon('nav'), div('nav-text', this.range, this.destination));
    const use = key('KeyF', 'dock', 'Use');
    use.replaceChildren(icon('arrow'), this.use);
    const scan = key('KeyV', 'scan', 'Scan nearby');
    scan.replaceChildren(icon('scan'), this.scan);
    const more = key('More', 'more', 'More');
    more.ariaExpanded = 'false';
    this.tray.hidden = true;
    this.tray.append(key('KeyC', 'cruise', 'Cruise'), key('KeyZ', 'steer', 'Drift'), key('KeyB', 'view', 'View'),
      key('KeyA', 'back', 'Strafe L', true), key('KeyD', 'arrow', 'Strafe R', true),
      key('KeyQ', 'roll', 'Roll L', true), key('KeyE', 'roll', 'Roll R', true));
    this.el.append(
      div('routing', nav, key('KeyG', 'auto', 'Auto')),
      div('touch-tools', key('KeyJ', 'map', 'Chart'), key('KeyP', 'pause', 'Pause')),
      div('shortcuts', key('Pulse', 'scan', 'Scan'), key('KeyT', 'target', 'Target'), more),
      div('contexts', use, scan),
      div('helm', this.stick, this.throttle),
      div('weapons', key('Fire', 'fire', 'Fire', true), key('ShiftLeft', 'boost', 'Boost', true),
        key('KeyR', 'missile', 'Missile'), key('KeyX', 'flares', 'Flare')),
      this.tray);
    this.actions.get('Pulse')!.onclick = () => { if (input.active) input.onKey('KeyV'); };
    this.el.oncontextmenu = e => e.preventDefault();
    root.append(this.el);
    this.initAnalog();
    input.onClear = () => {
      this.resets.forEach(reset => reset());
      this.toggleTray(false);
    };
  }

  private initAnalog() {
    const knob = this.stick.firstElementChild as HTMLElement;
    const input = this.input;
    const rail = this.throttle.firstElementChild!;
    // Geometry is read once per gesture, before this gesture writes any style, and
    // again only if the viewport changes mid-drag. Moves never read layout.
    let x = 0, y = 0, radius = 0, h = 1, base = 0;
    let steering = false, throttling = false;
    const measureStick = () => {
      const rect = this.stick.getBoundingClientRect();
      x = rect.x + rect.width / 2;
      y = rect.y + rect.height / 2;
      radius = rect.width * .34;
    };
    const measureRail = () => {
      const r = rail.getBoundingClientRect();
      h = Math.max(r.height, 1);
      base = r.bottom;
    };
    addEventListener('resize', () => {
      if (steering) measureStick();
      if (throttling) measureRail();
    });
    this.stick.ariaLabel = 'Steer';
    this.resets.push(drag(this.stick, () => {
      steering = true;
      measureStick();
    }, e => {
      const v = stickVector(e.clientX - x, e.clientY - y, radius);
      input.stickX = v.x;
      input.stickY = v.y;
      knob.style.transform = `translate(${v.x * radius}px, ${-v.y * radius}px)`;
    }, () => {
      steering = false;
      knob.style.transform = '';
      input.stickX = input.stickY = 0;
    }));
    this.throttle.ariaLabel = 'Throttle';
    this.resets.push(drag(this.throttle, () => {
      throttling = true;
      measureRail();
    }, e => {
      input.throttle = Math.max(0, Math.min(1, (base - e.clientY) / h));
    }, () => { throttling = false; }));
  }

  private toggleTray(open = this.tray.hidden) {
    this.tray.hidden = !open;
    this.actions.get('More')!.ariaExpanded = String(open);
  }

  update(s: TouchState) {
    const get = (k: string) => this.actions.get(k)!;
    label(this.destination, s.destination);
    label(this.range, 'Nav · ' + s.range);
    if (get('KeyF').hidden === !!s.use) get('KeyF').hidden = !s.use;
    if (get('KeyV').hidden === !!s.scan) get('KeyV').hidden = !s.scan;
    label(this.use, s.use.replace(/^F\s+/, ''));
    if (get('KeyF').ariaLabel !== this.use.textContent) get('KeyF').ariaLabel = this.use.textContent;
    label(this.scan, s.scan.replace(/^V\s+/, '').replace('(V to cancel)', '· Cancel'));
    const pulse = get('Pulse'), wait = s.scan ? 0 : s.pulseCooldown;
    const caption = wait ? wait + ' s' : 'Scan';
    if (pulse.disabled !== !!wait) pulse.disabled = !!wait;
    label(pulse.lastElementChild as HTMLElement, caption);
    this.helm(s.throttle, s.drift, s.cockpit);
    get('KeyG').classList.toggle('on', s.auto);
    const auto = s.auto ? 'Disengage autopilot' : 'Engage autopilot';
    if (get('KeyG').ariaLabel !== auto) {
      get('KeyG').ariaLabel = auto;
      get('KeyG').ariaPressed = String(s.auto);
      label(get('KeyG').lastElementChild as HTMLElement, s.auto ? 'Stop' : 'Auto');
    }
    get('KeyC').classList.toggle('on', s.cruise);
    get('KeyR').classList.toggle('locked', s.locked);
    get('KeyX').classList.toggle('urgent', s.incoming);
    label(get('KeyR').lastElementChild as HTMLElement, '×' + s.missiles);
    label(get('KeyX').lastElementChild as HTMLElement, '×' + s.flares);
  }

  helm(throttle: number, drift: boolean, cockpit: boolean) {
    const pct = Math.round(throttle * 100);
    if (pct !== this.lastThrottle) {
      this.lastThrottle = pct;
      // A 0..1 factor for transforms in touch.css: no layout or repaint while dragging.
      this.throttle.style.setProperty('--throttle', String(pct / 100));
      this.throttle.dataset.value = String(pct);
    }
    this.actions.get('KeyZ')!.classList.toggle('on', drift);
    this.actions.get('KeyB')!.classList.toggle('on', cockpit);
  }
}
