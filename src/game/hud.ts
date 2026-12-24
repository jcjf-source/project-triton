import { quality } from './render/quality';
import { MarkerLayout } from './marker-layout';
import type { laneProgress } from './navigation';
import { Instruments } from './instruments';
import * as THREE from 'three';

const MISSION = '#ffe066', SIGNAL = '#7dffcf';
const INK = '#cfe3ee', DIM = 'rgba(160,190,208,.6)', ICE = '#7fd0ff', AMBER = '#ffc072', RED = '#ff6f55';
const COLOURS = { nav: AMBER, hostile: RED, civil: ICE, unknown: INK, mission: MISSION, signal: SIGNAL };
const PRIORITY = { hostile: 5, mission: 4, unknown: 3, signal: 2, civil: 1, nav: 0 };
const FONT = 'Bahnschrift, "DIN Alternate", "Roboto Condensed", "Arial Narrow", sans-serif-condensed, sans-serif';
/** The touch deck's controls. Markers and tags stay off them; the compact radar sits beside them. */
const DECK = '.deck .routing, .deck .touch-tools, .deck .shortcuts, .deck .helm, .deck .weapons, .touch .gauges';
const COMPACT_RADAR = 42;

interface Rect { left: number; top: number; right: number; bottom: number }
const overlaps = (a: Rect, b: Rect, pad = 0) =>
  a.left - pad < b.right && b.left - pad < a.right && a.top - pad < b.bottom && b.top - pad < a.bottom;
/** The radar disc plus its range caption underneath. */
const radarBox = (x: number, y: number, r: number): Rect => ({ left: x - r - 2, top: y - r - 2, right: x + r + 2, bottom: y + r + 20 });

export interface Marker { name: string; pos: THREE.Vector3; kind: 'nav' | 'hostile' | 'civil' | 'unknown' | 'mission' | 'signal'; selected: boolean }

export interface HudState {
  system: string;
  nav: string;
  range: string;
  touch: boolean;
  cockpit: boolean;
  calm: boolean;
  callsign: string;
  jumps: number;
  credits: number;
  speed: number;
  lane: ReturnType<typeof laneProgress> | null;
  charging: number;
  mode: string;
  throttle: number;
  hull: number;
  shield: number;
  energy: number;
  markers: Marker[];
  target: { name: string; hull: number; shield: number } | null;
  leadPoint: THREE.Vector3 | null;
  mouseFlight: boolean;
  aiming: boolean;
  /** Active jobs and other reminders, listed under the system name. */
  objectives?: string[];
  /** Missile rack, lock progress 0..1 on the target, flares left, and whether a missile is chasing you. */
  missiles?: { count: number; lock: number; flares: number; incoming: boolean };
}

export const distanceText = (d: number) => (d >= 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d)} m`);

export class Hud {
  private instruments: Instruments;
  private canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private comms = document.createElement('div');
  private promptEl = document.createElement('div');
  private objectiveEl = document.createElement('div');
  private bannerEl = document.createElement('div');
  private layout = new MarkerLayout();
  private projected = new THREE.Vector3();
  private attitudeAngles = new THREE.Euler();
  private w = 0;
  private h = 0;
  /** Touch deck rectangles in canvas pixels, measured on resize, not every frame. */
  private deckRects: Rect[] | null = null;
  private deckMeasuredAt = -Infinity;
  private compactRadar: { x: number; y: number } | null = null;
  private wasCompact: boolean | null = null;

  constructor(root: HTMLElement) {
    this.canvas.className = 'hud';
    this.comms.className = 'comms';
    this.promptEl.className = 'prompt';
    this.objectiveEl.className = 'objective';
    this.bannerEl.className = 'banner';
    root.append(this.canvas, this.promptEl, this.bannerEl);
    this.instruments = new Instruments(root, this.objectiveEl);
    root.append(this.comms);
    this.resize();
  }

  resize(): void {
    // The 2D overlay is redrawn every frame: keep it near the 3D view's resolution, not the screen's.
    const r = Math.min(devicePixelRatio, quality().pixelRatio + 0.25);
    this.deckRects = null;
    if (this.w === innerWidth && this.h === innerHeight && this.canvas.width === Math.floor(this.w * r)) return;
    this.w = innerWidth;
    this.h = innerHeight;
    this.canvas.width = this.w * r;
    this.canvas.height = this.h * r;
    this.g.setTransform(r, 0, 0, r, 0, 0);
  }

  /** Read where the touch controls are. Runs after resize or a compact switch,
   * retries every half second while the deck isn't laid out yet, and refreshes
   * every few seconds to follow settings such as the swapped helm. */
  private measureDeck(now: number): Rect[] {
    const stale = this.deckRects === null || now - this.deckMeasuredAt > (this.deckRects.length ? 2500 : 500);
    if (!stale) return this.deckRects!;
    this.deckMeasuredAt = now;
    const origin = this.canvas.getBoundingClientRect();
    const rects: Rect[] = [];
    let weapons: Rect | null = null;
    for (const el of document.querySelectorAll<HTMLElement>(DECK)) {
      const b = el.getBoundingClientRect();
      if (b.width < 1 || b.height < 1) continue;
      const rect = { left: b.left - origin.left, top: b.top - origin.top, right: b.right - origin.left, bottom: b.bottom - origin.top };
      rects.push(rect);
      if (el.classList.contains('weapons')) weapons = rect;
    }
    this.deckRects = rects;
    this.compactRadar = this.placeRadar(rects, weapons);
    return rects;
  }

  /** A free spot for the small touch radar: above the weapons cluster, else
   * beside it towards the middle, else the bottom corner. Never on a control. */
  private placeRadar(rects: Rect[], weapons: Rect | null) {
    const { w, h } = this, r = COMPACT_RADAR;
    const candidates: [number, number][] = [];
    if (weapons) {
      const mid = (weapons.left + weapons.right) / 2;
      candidates.push([Math.min(w - r - 8, Math.max(r + 8, mid)), weapons.top - 10 - r - 20]);
      const inner = mid > w / 2 ? weapons.left - 12 - r : weapons.right + 12 + r;
      candidates.push([inner, weapons.bottom - r - 20]);
    }
    candidates.push([w - r - 16, h - r - 30], [r + 16, h - r - 30]);
    for (const [x, y] of candidates) {
      const box = radarBox(x, y, r);
      if (box.left < 6 || box.top < 6 || box.right > w - 6 || box.bottom > h - 4) continue;
      if (!rects.some(c => overlaps(box, c, 6))) return { x, y };
    }
    return null;
  }

  /** Recent plain comms lines with when they were said, for the gates to play back. */
  readonly heard: { text: string; at: number }[] = [];

  /** Full text survives the compact phone HUD. Sequence numbers also let the
   * station collect only messages generated by the current docking. */
  readonly recent: { who: string; text: string; id: number }[] = [];
  sequence = 0;

  private remember(who: string, text: string) {
    this.recent.push({ who, text, id: ++this.sequence });
    if (this.recent.length > 36) this.recent.shift();
  }

  /** Someone talking to you over the radio: their name, then what they said. Stays up longer when it's long. */
  transmission(who: string, text: string, eerie = false): void {
    this.remember(who, text);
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
    this.remember(tone === 'warn' ? 'Warning' : 'Comms', text);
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

  clearComms(): void {
    this.comms.replaceChildren();
  }

  reset(): void {
    this.clearComms();
    this.recent.length = 0;
    this.bannerEl.classList.remove('show');
    this.clear();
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

  /** A small heading-up radar. Objects above or below the plane have stems.
   * The chosen destination stays on the rim until it comes within range. */
  private radar(s: HudState, camera: THREE.Camera, from: THREE.Vector3, x: number, y: number, r: number) {
    const g = this.g;
    g.save();
    g.translate(x, y);
    g.shadowBlur = 0;
    g.strokeStyle = '#8dd4ff55';
    g.fillStyle = '#05111eb8';
    g.beginPath();
    g.arc(0,0,r,0,Math.PI*2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(0,0,r/2,0,Math.PI*2);
    g.moveTo(-r,0); g.lineTo(r,0);
    g.moveTo(0,r); g.lineTo(0,-r);
    g.moveTo(-.6*r,-.8*r); g.lineTo(0,0); g.lineTo(.6*r,-.8*r);
    g.stroke();
    g.fillStyle = INK;
    g.beginPath(); g.moveTo(0,-5); g.lineTo(4,4); g.lineTo(0,2); g.lineTo(-4,4); g.fill();
    const q = camera.quaternion.clone().invert();
    const p = this.projected;
    for (const m of s.markers) {
      p.subVectors(m.pos, from).applyQuaternion(q);
      if (!m.selected && (m.kind === 'nav' || p.lengthSq() > 5000**2)) continue;
      const v = (r-5) / Math.max(5000,p.length());
      const dx = p.x*v, dy = p.z*v, up = p.y*v*.65;
      g.fillStyle = g.strokeStyle = COLOURS[m.kind];
      g.globalAlpha = m.selected || m.kind === 'hostile' ? 1 : .72;
      g.beginPath(); g.moveTo(dx,dy); g.lineTo(dx,dy-up); g.stroke();
      g.beginPath(); g.arc(dx,dy-up,m.selected ? 3.5 : 2.25,0,Math.PI*2); g.fill();
    }
    g.restore();
    this.text('5 km', x, y + r + 15, 12, ICE, 'center');
  }

  /** A flight director fixed to the system's equator. Roll rotates the pitch
   * ladder and the heading tape follows yaw around world +Y. */
  private attitude(cam: THREE.PerspectiveCamera, compact: boolean) {
    const { g, w, h } = this;
    const angles = this.attitudeAngles.setFromQuaternion(cam.quaternion, 'YXZ');
    const pitch = THREE.MathUtils.radToDeg(angles.x);
    const heading = (360 - THREE.MathUtils.radToDeg(angles.y)) % 360;
    const k = Math.min(w,h);
    g.save();
    g.translate(w*.5,h*.5);
    g.rotate(angles.z);
    g.strokeStyle = '#9ff2e0';
    g.lineWidth = 1.1;
    const focal = .5 * h / Math.tan(THREE.MathUtils.degToRad(cam.fov*.5));
    for (let angle = -90; angle <= 90; angle += 10) {
      if (Math.abs(pitch-angle) > 21) continue;
      const y = focal * Math.tan(THREE.MathUtils.degToRad(pitch - angle));
      if (Math.abs(y) > k*.195) continue;
      g.globalAlpha = .68 - Math.abs(y)/k * 2.8;
      for (const side of [-1, 1]) {
        const x0 = side*k*.082, x1 = side*k*(angle ? .125 : .158);
        g.setLineDash(angle < 0 ? [3,4] : []);
        g.beginPath();
        g.moveTo(x0,y); g.lineTo(x1,y); g.lineTo(x1,y+Math.sign(angle)*5);
        g.stroke();
        if (!compact || side > 0) this.text(String(angle), x1+side*14,y+4,compact ? 11 : 12,'#acffef','center');
      }
    }
    g.restore();
    if (compact) return;
    g.save();
    g.translate(w*.5,Math.max(96,h*.13));
    const direction = (degrees: number) => String((Math.round(degrees)+360)%360).padStart(3,'0');
    for (let i = Math.floor(heading/5) - 6; i <= Math.floor(heading/5) + 6; i++) {
      const x = (i*5 - heading)*5;
      if (Math.abs(x) < 24 || Math.abs(x) > 145) continue;
      g.globalAlpha = .94 - Math.abs(x)/185;
      g.fillStyle = '#a2e4ff';
      g.fillRect(x,0,1,i%3 ? 4 : 9);
      if (!(i%3)) this.text(direction(i*5),x,-6,11,'#d3f1ff','center');
    }
    g.globalAlpha = 1;
    g.fillStyle = '#0d2234af';
    g.fillRect(-21,-16,42,24);
    this.text(direction(heading) + '°',0,1,14,'#9ee5ff','center',600);
    g.restore();
  }

  /** Back the label with dark glass so it stays legible against a star. */
  private contact(name: string, range: string, x: number, y: number, r: number, color: string, compact: boolean, primary: boolean, key?: string) {
    const g = this.g;
    const size = compact || !primary ? 12 : 14;
    g.font = `${primary ? 600 : 400} ${size}px ${FONT}`;
    const width = Math.ceil(Math.max(g.measureText(name).width, range ? 54 : 0)) + 14;
    const height = size + (range ? 23 : 10);
    const tag = this.layout.place(x, y, r, width, height, this.w, this.h, key);
    if (!tag) return;
    const left = Math.round(tag.x - tag.halfW), top = Math.round(tag.y - tag.halfH);
    const side = Math.sign(tag.x - x), vertical = Math.sign(tag.y - y);
    const edge = side > 0 ? left : left + width;
    g.beginPath();
    g.moveTo(x + (r + 2) * side * .73, y + (r + 2) * vertical * .73);
    g.lineTo(edge - side * 5, tag.y);
    g.lineTo(edge, tag.y);
    g.strokeStyle = color;
    g.lineWidth = 1;
    g.stroke();
    g.fillStyle = primary ? '#04101edf' : '#04101eb5';
    g.fillRect(left, top, width, height);
    g.fillStyle = color;
    g.fillRect(side > 0 ? left : edge - 2, top, 2, height);
    g.textAlign = 'left';
    g.fillText(name, left + 7, top + size + 3);
    if (range) this.text(range, left + 7, top + height - 5, 12, INK);
  }

  private hitAt = -1;
  private scanAt = -1;
  hit() { this.hitAt = performance.now(); }
  pulse() { this.scanAt = performance.now(); }

  draw(s: HudState | Pick<HudState, 'touch' | 'cockpit' | 'calm' | 'markers' | 'leadPoint' | 'aiming' | 'mouseFlight'>,
       camera: THREE.PerspectiveCamera, from: THREE.Vector3, mx: number, my: number): void {
    if ('system' in s) this.instruments.update(s);
    const { g, w, h } = this, midX = w/2, midY = h/2;
    const compact = s.touch || w < 800 || h < 530;
    g.clearRect(0, 0, w, h);
    g.shadowColor = '#020914';
    g.shadowBlur = compact ? 0 : 3;
    if (s.cockpit) this.attitude(camera, compact);
    const now = performance.now();
    if (this.scanAt > 0 && now - this.scanAt < 1080 && !s.calm) {
      const k = (now - this.scanAt) / 1080;
      g.beginPath();
      g.arc(midX, midY, Math.hypot(midX,midY)*k, 0, Math.PI*2);
      g.strokeStyle = 'rgba(101,244,210,' + (1-k)*.7 + ')';
      g.lineWidth = 2;
      g.stroke();
    }
    const project = (p: THREE.Vector3) => {
      const v = this.projected.copy(p).applyMatrix4(camera.matrixWorldInverse);
      const behind = v.z >= 0;
      if (Math.abs(v.z) < .001) v.z = behind ? .001 : -.001;
      v.applyMatrix4(camera.projectionMatrix);
      v.set((v.x + 1) * midX, (1 - v.y) * midY, behind ? 1 : 0);
      return v;
    };
    const cx = (mx + 1)*midX, cy = (1 - my)*midY;
    const layout = this.layout;
    layout.reset();
    layout.reserve(midX, midY, 30);
    layout.reserve(cx, cy, 19);
    if (compact !== this.wasCompact) {
      this.wasCompact = compact;
      this.deckRects = null;
    }
    const deck = s.touch || compact ? this.measureDeck(now) : [];
    for (const r of deck) layout.reserveRect(r.left - 4, r.top - 4, r.right + 4, r.bottom + 4);
    if (s.touch && !deck.length) {
      // The deck isn't laid out yet: keep rough bands clear until it is.
      const upright = h >= w;
      layout.reserve(midX, 0, midX, upright ? 138 : 54);
      layout.reserve(midX, h, midX, upright ? Math.min(230, h * .29) : 64);
    }
    const radarAt = 'system' in s
      ? compact ? this.compactRadar && { ...this.compactRadar, r: COMPACT_RADAR } : { x: w - 96, y: h - 98, r: 66 }
      : null;
    if (radarAt) {
      const b = radarBox(radarAt.x, radarAt.y, radarAt.r);
      layout.reserveRect(b.left, b.top, b.right, b.bottom);
    }
    if (s.leadPoint) {
      const lead = project(s.leadPoint);
      if (!lead.z) layout.reserve(lead.x, lead.y, 10);
    }
    // Draw the selected course and combat target first. A cluster of distant
    // landmarks should read as one contact. Never hide an approaching threat.
    s.markers.sort((a,b) => Number(b.selected) - Number(a.selected) || PRIORITY[b.kind] - PRIORITY[a.kind]);
    for (const m of s.markers) {
      const p = project(m.pos);
      const c = COLOURS[m.kind];
      const nav = m.kind === 'nav' || m.kind === 'mission' || m.kind === 'signal';
      const margin = compact ? 18 : 24;
      const inside = !p.z && p.x > margin && p.x < w - margin && p.y > margin && p.y < h - margin;
      if (inside) {
        const dist = m.pos.distanceTo(from);
        const centred = Math.hypot(cx - p.x, cy - p.y) < 23;
        const size = nav ? m.selected ? 10 : 5 : THREE.MathUtils.clamp(7800 / dist, centred ? 19 : 8, compact ? 24 : 42);
        // Hysteresis: a marker drawn last frame stays until it's clearly covered.
        const clearance = layout.wasShown(m.name) ? Math.max(1, size - 3) : size + 5;
        if (!m.selected && m.kind !== 'hostile' && layout.blocked(p.x, p.y, clearance)) continue;
        layout.shown(m.name);
        layout.reserve(p.x, p.y, size + 2);
        g.globalAlpha = m.selected ? 1 : m.kind === 'nav' ? .54 : .85;
        g.strokeStyle = c;
        g.lineWidth = m.selected ? 1.8 : 1.25;
        if (nav) {
          if (centred) {
            // A tiny pip when the course is already under the gunsight.
            g.fillStyle = c;
            g.fillRect(p.x - 2, p.y - 2, 4, 4);
          } else {
            g.beginPath();
            g.moveTo(p.x, p.y - size); g.lineTo(p.x + size, p.y); g.lineTo(p.x, p.y + size); g.lineTo(p.x - size, p.y);
            g.closePath();
            if (m.selected) {
              g.lineWidth = 4;
              g.strokeStyle = '#0a1125bf';
              g.stroke();
              g.lineWidth = 1.8;
              g.strokeStyle = c;
            }
            g.stroke();
          }
        } else this.corners(p.x, p.y, size);
        if (m.name && (m.selected || (!compact && m.kind !== 'nav' && (dist < 2800 || m.kind !== 'civil')))) {
          const r = centred ? Math.max(size, 20) : size;
          const name = m.name.replace(/^[◆▸✦] +/, '');
          this.contact(name, compact && nav ? '' : distanceText(dist), p.x, p.y, r, c, compact, m.selected, m.name);
        }
        g.globalAlpha = 1;
      } else if (m.selected || m.kind === 'hostile' || m.kind === 'mission') {
        let dx = p.x-midX, dy = p.y-midY;
        if (p.z) { dx = -dx; dy = -dy; }
        const a = Math.atan2(dy, dx), R = Math.min(w,h) * (compact ? .245 : .285);
        const ax = midX + Math.cos(a)*R, ay = midY + Math.sin(a)*R;
        if (!m.selected && m.kind !== 'hostile' && layout.blocked(ax, ay, layout.wasShown(m.name) ? 6 : 11)) continue;
        layout.shown(m.name);
        layout.reserve(ax, ay, 10);
        g.save();
        g.translate(ax, ay);
        g.rotate(a);
        g.globalAlpha = m.selected ? 1 : .75;
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(9, 0); g.lineTo(-6, -6); g.lineTo(-3,0); g.lineTo(-6, 6);
        g.closePath();
        g.strokeStyle = '#0a1125bf';
        g.lineWidth = 2;
        g.stroke();
        g.fill(); g.restore();
        if (m.name && m.selected && !compact) this.contact(m.name, '', ax, ay, 9, c, false, true, m.name);
      }
    }
    if (s.leadPoint) {
      const p = project(s.leadPoint);
      if (!p.z) {
        g.strokeStyle = RED;
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(p.x, p.y, 7, 0, 7);
        g.moveTo(p.x + 1.5, p.y);
        g.arc(p.x, p.y, 1.5, 0, 7);
        g.stroke();
      }
    }
    if (!s.touch && s.mouseFlight && Math.hypot(cx-midX,cy-midY) > 46) {
      g.strokeStyle = '#a0dff75c'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(midX,midY); g.lineTo(cx,cy); g.stroke();
      g.fillStyle = ICE; g.fillRect(midX-1,midY-1,3,3);
    }
    g.strokeStyle = s.aiming ? RED : s.mouseFlight ? ICE : DIM;
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(cx, cy, 9, 0, Math.PI * 2);
    for (const [x,y] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      g.moveTo(cx+x*6,cy+y*6); g.lineTo(cx+x*15,cy+y*15);
    }
    g.stroke();
    if (this.hitAt > 0 && now-this.hitAt < 180) {
      g.strokeStyle = INK;
      g.beginPath();
      for (const x of [-1,1]) for (const y of [-1,1]) {
        g.moveTo(cx+x*9,cy+y*9);
        g.lineTo(cx+x*14,cy+y*14);
      }
      g.stroke();
    }
    if (radarAt && 'system' in s) this.radar(s, camera, from, radarAt.x, radarAt.y, radarAt.r);
    g.shadowBlur = 0;
  }
}
