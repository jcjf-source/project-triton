import * as THREE from 'three';

const MISSION = '#ffe066', SIGNAL = '#7dffcf';
const INK = '#cfe3ee', DIM = 'rgba(160,190,208,.6)', ICE = '#7fd0ff', AMBER = '#ffc072', RED = '#ff6f55';
const FONT = 'Bahnschrift, "DIN Alternate", "Roboto Condensed", "Arial Narrow", sans-serif';

export interface Marker { name: string; pos: THREE.Vector3; kind: 'nav' | 'hostile' | 'civil' | 'unknown' | 'mission' | 'signal'; selected: boolean }

export interface HudState {
  system: string;
  callsign: string;
  jumps: number;
  credits: number;
  speed: number;
  mode: string;
  throttle: number;
  hull: number;
  shield: number;
  energy: number;
  markers: Marker[];
  target: { hull: number; shield: number } | null;
  leadPoint: THREE.Vector3 | null;
  mouseFlight: boolean;
  aiming: boolean;
  /** Active jobs and other reminders, listed under the system name. */
  objectives?: string[];
  /** Missile rack, lock progress 0..1 on the target, flares left, and whether a missile is chasing you. */
  missiles?: { count: number; lock: number; flares: number; incoming: boolean };
}

export const distanceText = (d: number) => (d >= 1000 ? `${(d / 1000).toFixed(1)}k` : `${Math.round(d)}`);

export class Hud {
  private canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private comms = document.createElement('div');
  private promptEl = document.createElement('div');
  private objectiveEl = document.createElement('div');
  private bannerEl = document.createElement('div');
  private w = 0;
  private h = 0;

  constructor(root: HTMLElement) {
    this.canvas.className = 'hud';
    this.comms.className = 'comms';
    this.promptEl.className = 'prompt';
    this.objectiveEl.className = 'objective';
    this.bannerEl.className = 'banner';
    root.append(this.canvas, this.comms, this.promptEl, this.objectiveEl, this.bannerEl);
    this.resize();
  }

  resize(): void {
    const r = Math.min(devicePixelRatio, 2);
    this.w = innerWidth;
    this.h = innerHeight;
    this.canvas.width = this.w * r;
    this.canvas.height = this.h * r;
    this.g.setTransform(r, 0, 0, r, 0, 0);
  }

  /** Recent plain comms lines with when they were said, for the gates to play back. */
  readonly heard: { text: string; at: number }[] = [];

  /** Someone talking to you over the radio: their name, then what they said. Stays up longer when it's long. */
  transmission(who: string, text: string, eerie = false): void {
    const line = document.createElement('p'), cite = document.createElement('cite');
    line.className = eerie ? 'radio eerie' : 'radio';
    cite.textContent = who;
    line.append(cite, ` ${text}`);
    this.comms.append(line);
    while (this.comms.children.length > 6) this.comms.firstChild!.remove();
    const hold = Math.max(9000, 4000 + text.length * 70);
    setTimeout(() => line.classList.add('old'), hold);
    setTimeout(() => line.remove(), hold + 2000);
  }

  say(text: string, tone: '' | 'warn' | 'good' | 'echo' = ''): void {
    if (!tone) {
      this.heard.push({ text, at: performance.now() });
      if (this.heard.length > 40) this.heard.shift();
    }
    const line = document.createElement('p');
    line.textContent = text;
    if (tone) line.className = tone;
    this.comms.append(line);
    while (this.comms.children.length > 6) this.comms.firstChild!.remove();
    setTimeout(() => line.classList.add('old'), 9000);
    setTimeout(() => line.remove(), 11000);
  }

  prompt(text: string): void {
    if (this.promptEl.textContent !== text) this.promptEl.textContent = text;
  }

  /** The current story objective, shown under the system name. Empty hides it. */
  objective(text: string): void {
    if (this.objectiveEl.textContent !== text) this.objectiveEl.textContent = text;
  }

  /** A title card across the middle of the screen that fades by itself, for a new act. */
  banner(kicker: string, title: string): void {
    const k = document.createElement('small'), t = document.createElement('strong');
    k.textContent = kicker;
    t.textContent = title;
    this.bannerEl.replaceChildren(k, t);
    this.bannerEl.classList.remove('show');
    void this.bannerEl.offsetWidth;
    this.bannerEl.classList.add('show');
  }

  clear(): void {
    this.g.clearRect(0, 0, this.w, this.h);
    this.prompt('');
    this.objective('');
  }

  private text(s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', weight = 400): void {
    this.g.font = `${weight} ${size}px ${FONT}`;
    this.g.textAlign = align;
    this.g.fillStyle = color;
    this.g.fillText(s, x, y);
  }

  private bar(x: number, y: number, w: number, v: number, color: string, label: string): void {
    const g = this.g;
    g.fillStyle = 'rgba(120,160,185,.16)';
    g.fillRect(x, y, w, 5);
    g.fillStyle = color;
    g.fillRect(x, y, w * THREE.MathUtils.clamp(v, 0, 1), 5);
    this.text(label, x - 8, y + 6, 12, DIM, 'right');
  }

  private corners(x: number, y: number, r: number): void {
    const g = this.g, k = r * 0.45;
    g.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      g.moveTo(x + sx * r, y + sy * (r - k));
      g.lineTo(x + sx * r, y + sy * r);
      g.lineTo(x + sx * (r - k), y + sy * r);
    }
    g.stroke();
  }

  draw(s: HudState, camera: THREE.PerspectiveCamera, from: THREE.Vector3, mx: number, my: number): void {
    const { g, w, h } = this;
    g.clearRect(0, 0, w, h);
    g.shadowColor = 'rgba(0,0,0,.8)';
    g.shadowBlur = 4;

    const project = (p: THREE.Vector3) => {
      const v = p.clone().applyMatrix4(camera.matrixWorldInverse);
      const behind = v.z > 0;
      v.applyMatrix4(camera.projectionMatrix);
      return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, behind };
    };
    const color = { nav: AMBER, hostile: RED, civil: ICE, unknown: INK, mission: MISSION, signal: SIGNAL };

    for (const m of s.markers) {
      const dist = m.pos.distanceTo(from);
      const p = project(m.pos);
      const c = color[m.kind];
      const inside = !p.behind && p.x > 24 && p.x < w - 24 && p.y > 24 && p.y < h - 24;
      g.strokeStyle = c;
      g.lineWidth = 1.5;
      if (inside) {
        g.globalAlpha = m.selected ? 1 : 0.55;
        if (m.kind === 'nav' || m.kind === 'mission' || m.kind === 'signal') {
          g.beginPath();
          g.moveTo(p.x, p.y - 7); g.lineTo(p.x + 7, p.y); g.lineTo(p.x, p.y + 7); g.lineTo(p.x - 7, p.y);
          g.closePath();
          g.stroke();
        } else this.corners(p.x, p.y, THREE.MathUtils.clamp(9000 / dist, 9, 44));
        if (m.selected || m.kind !== 'nav') {
          this.text(m.name, p.x, p.y - THREE.MathUtils.clamp(9000 / dist, 9, 44) - 8, 13, c, 'center', m.selected ? 600 : 400);
          this.text(distanceText(dist), p.x, p.y + THREE.MathUtils.clamp(9000 / dist, 9, 44) + 16, 12, c, 'center');
        }
        g.globalAlpha = 1;
      } else if (m.selected || m.kind === 'hostile' || m.kind === 'mission') {
        // Off screen: an arrow on a ring around the centre.
        let dx = p.x - w / 2, dy = p.y - h / 2;
        if (p.behind) { dx = -dx; dy = -dy; }
        const a = Math.atan2(dy, dx), R = Math.min(w, h) * 0.27;
        const ax = w / 2 + Math.cos(a) * R, ay = h / 2 + Math.sin(a) * R;
        g.save();
        g.translate(ax, ay);
        g.rotate(a);
        g.globalAlpha = m.selected ? 1 : 0.6;
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(10, 0); g.lineTo(-5, -6); g.lineTo(-5, 6);
        g.fill();
        g.restore();
        if (m.selected) this.text(`${m.name}  ${distanceText(dist)}`, ax, ay + 22, 12, c, 'center');
      }
    }

    if (s.leadPoint) {
      const p = project(s.leadPoint);
      if (!p.behind) {
        g.strokeStyle = RED;
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(p.x, p.y, 7, 0, 7);
        g.moveTo(p.x + 1.5, p.y);
        g.arc(p.x, p.y, 1.5, 0, 7);
        g.stroke();
      }
    }

    // Cursor
    const cx = ((mx + 1) / 2) * w, cy = ((1 - my) / 2) * h;
    g.strokeStyle = s.aiming ? RED : s.mouseFlight ? ICE : DIM;
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(cx, cy, 11, 0, 7);
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(cx + x * 7, cy + y * 7); g.lineTo(cx + x * 16, cy + y * 16); }
    g.stroke();

    // Ship status, bottom centre
    const bx = w / 2 - 90, by = h - 92;
    this.text(String(Math.round(s.speed)), w / 2, by - 16, 34, INK, 'center', 600);
    this.text(s.mode, w / 2, by - 50, 13, s.mode === 'Cruise' || s.mode === 'Lane' ? AMBER : DIM, 'center');
    this.bar(bx, by, 180, s.throttle, AMBER, 'Throttle');
    this.bar(bx, by + 17, 180, s.energy, '#b7a2ff', 'Energy');
    this.bar(bx, by + 34, 180, s.shield, ICE, 'Shield');
    this.bar(bx, by + 51, 180, s.hull, s.hull < 0.35 ? RED : '#8fe0a8', 'Hull');
    if (s.missiles) {
      const m = s.missiles, mx = w / 2 - 300;
      this.text(`Missiles ${m.count}`, mx, by + 6, 13, m.count ? INK : DIM);
      this.text(`Flares ${m.flares}`, mx, by + 24, 13, m.flares ? INK : DIM);
      if (m.lock > 0) {
        this.bar(mx, by + 34, 90, m.lock, m.lock >= 1 ? RED : AMBER, '');
        this.text(m.lock >= 1 ? 'LOCK' : 'Locking', mx, by + 62, 12, m.lock >= 1 ? RED : AMBER);
      }
      if (m.incoming && Math.floor(performance.now() / 250) % 2) this.text('MISSILE', w / 2, by - 76, 18, RED, 'center', 600);
    }
    if (s.target) {
      this.text('Target', w / 2 + 170, by + 23, 12, DIM);
      this.bar(w / 2 + 170, by + 34, 120, s.target.shield, ICE, '');
      this.bar(w / 2 + 170, by + 51, 120, s.target.hull, RED, '');
    }

    // Pilot record, top right
    this.text(s.callsign, w - 24, 36, 18, INK, 'right', 600);
    this.text(`${s.credits.toLocaleString('en')} cr`, w - 24, 58, 14, AMBER, 'right');
    this.text(`Jumps: ${s.jumps}`, w - 24, 78, 14, DIM, 'right');
    this.text(s.system, 24, 36, 18, INK, 'left', 600);
    this.text('H for controls  ·  V scanner', 24, 57, 13, DIM);
    // Jobs go under the story objective, however many lines that wraps to.
    const below = this.objectiveEl.textContent ? this.objectiveEl.offsetHeight + 10 : 0;
    (s.objectives ?? []).forEach((line, i) => this.text(line, 24, 86 + below + i * 19, 14, MISSION));
    g.shadowBlur = 0;
  }
}
