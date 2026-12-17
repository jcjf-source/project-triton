import { quality } from './render/quality';
import * as THREE from 'three';
import { FACTIONS } from '../sim/factions';
import { hullOf, shotDamage, type HullDef } from '../sim/hulls';
import { GUN_DAMAGE, HULL_MAX, newPilot, recordJump, SHIELD_MAX, shieldMax, type Pilot, missilesOf } from '../sim/pilot';
import {
  ACTS, arrivalWhisper, choiceHere, shown, storyBeat, storyAgain, storyDone, currentMission, currentObjective, fill, journal, objectiveGate, objectiveSpot, objectiveStation, objectiveSystem,
  objectiveText, storyChoose, storyEvent, storyOf, storySoFar, storyTalk, waveSize, type Line, type Note,
} from '../sim/campaign';
import { routeGate, visitedSystems } from '../sim/route';
import { HAZARD_HULL_FLOOR, HAZARD_INFO, HAZARD_RATES, hazardAt } from '../sim/hazards';
import { trafficCount, trafficRoutes } from '../sim/traffic';
import { rumorsAt, type Rumor } from '../sim/rumors';
import { loadPilot, savePilot } from '../sim/save';
import { afterJump, closeCopy, crowdLine, crowdSize, dockLog, dread, gatePrompt, echoGap, echoLine, hailLine, returnLine, pastSelf, seepOf, skewLine, strayCargo, takeArmed, wrongClearance, wrongRumor, type Wrong } from '../sim/seepage';
import { findStation, START_STATION, SYSTEMS } from '../sim/systems';
import { notePrices } from '../sim/trade';
import type { GateDef, StationDef } from '../sim/types';
import { Sound, type GunKind } from './audio';
import { CareerControl } from './career';
import { BOLTS, MISSILE_DAMAGE, Missiles, Follower, Hauler, Passerby, Pirate, Ship, Shots, SHOT_SPEED, Sparks, Witness, type Npc } from './combat';
import { CRUISE_CHARGE, IDLE, lead, type Controls } from './flight';
import { Hud, type Marker } from './hud';
import { Trail } from './trails';
import { Input } from './input';
import { tunnelGlimpse } from './comfort';
import { Post, Tunnel } from './post';
import { dispose } from './ships';
import { starChart, type ChartOptions } from './starchart-ui';
import { SystemCard } from './system-card';
import { Ui } from './ui';
import { v3, World, type Lane } from './world';

type Mode = 'title' | 'docked' | 'flying' | 'lane' | 'transit' | 'dead';
interface Nav { name: string; pos: THREE.Vector3 }
interface Use { label: string; go: () => void }

const LANE_SPEED = 2600;
/** Cockpit frame: dark struts and a dash, drawn over the view. Pointer events pass through. */
const CANOPY_SVG = `<svg viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">
  <defs><linearGradient id="strut" x1="0" x2="1"><stop offset="0" stop-color="#05080b"/><stop offset="1" stop-color="#151c23"/></linearGradient></defs>
  <path d="M0 0 H1600 V36 Q800 -20 0 36 Z" fill="url(#strut)"/>
  <path d="M0 0 L90 0 L220 900 L0 900 Z" fill="url(#strut)" opacity="0.96"/>
  <path d="M1600 0 L1510 0 L1380 900 L1600 900 Z" fill="url(#strut)" opacity="0.96"/>
  <path d="M0 760 Q800 690 1600 760 V900 H0 Z" fill="#0a0f14"/>
  <path d="M260 800 Q800 735 1340 800" stroke="#ffc072" stroke-opacity="0.35" stroke-width="2" fill="none"/>
  <circle cx="520" cy="836" r="5" fill="#30ff60" opacity="0.6"/><circle cx="1080" cy="836" r="5" fill="#ff8a40" opacity="0.6"/>
</svg>`;

/** Flares per sortie; the station restocks them free when you dock. */
const FLARES = 6;
const LOCK_TIME = 1.1;
const LOCK_RANGE = 2200;
const LOCK_CONE = 0.42;
const GUN_SOUND: Record<number, GunKind> = { 1: 'tack', 2: 'longnail', 3: 'sawtooth' };
const GIMBAL = 0.55;
const RESPAWN = 100;

export class Game {
  private renderer: THREE.WebGLRenderer;
  private camera = new THREE.PerspectiveCamera(62, 1, 0.5, 400000);
  private camQuat = new THREE.Quaternion();
  private post: Post;
  private tunnel = new Tunnel();
  private input: Input;
  private hud: Hud;
  private cockpit = false;
  private canopy = document.createElement('div');
  private trails = new Map<Ship, Trail>();
  private ui: Ui;
  private card: SystemCard;
  private sound = new Sound();
  private canvas: HTMLCanvasElement;

  private mode: Mode = 'title';
  private paused = false;
  private time = 0;
  private last = 0;

  private pilot!: Pilot;
  private world!: World;
  private player!: Ship;
  private npcs: Npc[] = [];
  private zones: { pos: THREE.Vector3; count: number; wait: number }[] = [];
  private shots = new Shots();
  private sparks = new Sparks();

  private navs: Nav[] = [];
  private baseNavs: Nav[] = [];
  /** Gate entries on the nav list, so the one on a plotted route can be flagged. */
  private gateNavs = new Map<Nav, GateDef>();
  /** The hazard the player was last inside, to announce entering and leaving. */
  private inHazard: string | null = null;
  /** Landmarks whose line has already been shown this session. */
  private sighted = new Set<string>();
  /** Where the plotted route ends. Not saved. */
  private plotted: string | null = null;
  private career: CareerControl;
  private nav = 0;
  private target: Npc | null = null;
  private use: Use | null = null;
  private autopilot = false;
  private mouseFlight = true;
  private energy = 1;
  private missiles = new Missiles();
  private lockT = 0;
  private lockOn: Npc | null = null;
  private lockPip = 0;
  private missileCool = 0;
  private flares = FLARES;
  private warnT = 0;
  private cool = 0;
  private gun = 0;
  private hullDef!: HullDef;
  private wasBoosting = false;
  private wasCruising = false;
  private klaxon = 0;
  private kick = 0;
  private builtPaint = '';
  private orbit = new THREE.Vector3();
  private flash = 0;
  private hurt = 0;
  private deadT = 0;
  private laneRide: { lane: Lane; s: number; sign: number; speed: number; ambush: number } | null = null;
  private transit: { gate: GateDef; t: number; length: number; wrong: Wrong | null; knocks: number; seep: number } | null = null;
  private counterSlip = 0;
  /** Returned copies still flying, and which jump each one is. */
  private copies = new Map<Npc, number>();
  /** Seconds until the gates play something back, once dread is high enough. */
  private echoT = 0;
  /** Story: the objective's nav entry, which fight has been spawned, and what to say after a jump. */
  private storyNav: Nav | null = null;
  private storyKey = '';
  private storyAfterJump: Note[] = [];
  /** Story radio lines waiting their turn, so a conversation plays out instead of arriving all at once. */
  private radio: Line[] = [];
  private radioWait = 0;
  /** The last story lines played, for the pause screen. */
  private radioLog: Line[] = [];
  /** A brief shiver on the lens when the open channel speaks. */
  private storyFx = 0;
  /** When we last came out of a gate, so an act card waits for the system card to clear. */
  private arrivedAt = -99;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, quality().pixelRatio));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.post = new Post(this.renderer, this.camera);
    this.input = new Input(canvas);
    this.input.onKey = (k) => this.key(k);
    this.hud = new Hud(uiRoot);
    this.canopy.className = 'canopy';
    this.canopy.hidden = true;
    this.canopy.innerHTML = CANOPY_SVG;
    uiRoot.prepend(this.canopy);
    this.ui = new Ui(uiRoot);
    this.card = new SystemCard(uiRoot);
    this.career = new CareerControl({ hud: this.hud, sound: this.sound, pilot: () => this.pilot, addNpc: (n) => this.addNpc(n) });
    addEventListener('resize', () => this.resize());
    addEventListener('blur', () => { if (this.mode === 'flying' || this.mode === 'lane') this.pause(); });
    this.resize();
  }

  start(): void {
    this.toTitle();
    this.renderer.setAnimationLoop((ms) => {
      const dt = Math.min(0.05, (ms - this.last) / 1000);
      this.last = ms;
      if (dt > 0) this.frame(dt);
    });
  }

  private resize(): void {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
    this.post.resize(innerWidth, innerHeight);
    this.hud.resize();
    this.tunnel.mat.uniforms.aspect.value = this.camera.aspect;
  }

  private setMode(m: Mode): void {
    this.mode = m;
    if (m !== 'flying' && m !== 'lane') this.canopy.hidden = true;
    this.canvas.classList.toggle('flying', !['title', 'docked'].includes(m));
  }

  // ---------------------------------------------------------------- title, saving, pausing

  private toTitle(): void {
    this.paused = false;
    const saved = loadPilot(localStorage);
    this.pilot = saved ?? newPilot('', '#e0762f', 1);
    const at = findStation(this.pilot.lastStation)!;
    this.enterSystem(at.system.id);
    this.orbit.copy(v3(at.station.pos));
    this.player.mesh.visible = false;
    this.setMode('title');
    this.hud.clear();
    const begin = (p: Pilot) => {
      this.sound.start();
      this.pilot = p;
      const home = findStation(p.lastStation)!;
      this.enterSystem(home.system.id);
      this.dock(home.station, true);
    };
    this.ui.title(saved, () => begin(saved!), (name, paint) => begin(newPilot(name, paint, crypto.getRandomValues(new Int32Array(1))[0])));
  }

  private save(): void {
    savePilot(localStorage, this.pilot);
  }

  private pause(): void {
    if (this.paused) return;
    this.paused = true;
    this.input.release();
    this.canvas.classList.remove('flying');
    this.sound.ambience(0, 0, 0);
    this.sound.gate(0, 0);
    this.ui.pause(() => this.resume(), () => this.toTitle(), { objective: objectiveText(this.pilot, this.world.def.id), heard: this.radioLog.slice().reverse() });
  }

  private resume(): void {
    this.paused = false;
    this.ui.close();
    this.setMode(this.mode);
  }

  private key(k: string): void {
    if (k === 'KeyM') this.hud.say(this.sound.toggleMute() ? 'Sound off' : 'Sound on');
    if (this.paused) {
      if (k === 'KeyP' || k === 'Escape' || k === 'KeyH' || k === 'KeyJ') this.resume();
      return;
    }
    if (this.mode !== 'flying' && this.mode !== 'lane') return;
    if (k === 'KeyP' || k === 'Escape' || k === 'KeyH') return this.pause();
    if (k === 'KeyJ') return this.openChart();
    if (k === 'KeyN') {
      this.nav = (this.nav + 1) % this.navs.length;
      this.sound.click();
    }
    if (k === 'KeyT') this.nextTarget();
    if (k === 'KeyB') {
      this.cockpit = !this.cockpit;
      this.sound.interior(this.cockpit);
      this.hud.say(this.cockpit ? 'Cockpit view' : 'Chase view');
    }
    if (this.mode === 'flying' && (k === 'MouseRight' || k === 'KeyR')) this.fireMissile();
    if (this.mode === 'flying' && k === 'KeyX') this.dropFlares();
    if (this.mode === 'lane') {
      if (k === 'KeyF') this.leaveLane();
      return;
    }
    const b = this.player.body;
    if (k === 'KeyF') this.use?.go();
    if (this.career.key(k, b.pos)) return;
    if (k === 'KeyC') {
      b.toggleCruise();
      this.autopilot = false;
      if (b.cruise === 'charging') this.sound.surge();
    }
    if (k === 'KeyZ') {
      b.drift = !b.drift;
      if (b.drift) b.dropCruise();
    }
    if (k === 'KeyG') {
      this.autopilot = !this.autopilot;
      b.drift = false;
      this.hud.say(this.autopilot ? `Autopilot to ${this.navs[this.nav].name}` : 'Autopilot off');
    }
    if (k === 'Space') {
      this.mouseFlight = !this.mouseFlight;
      this.hud.say(this.mouseFlight ? 'Mouse steering on' : 'Mouse steering off');
    }
  }

  // ---------------------------------------------------------------- systems, docking, gates

  private enterSystem(id: string): void {
    this.world?.dispose();
    this.npcs = [];
    for (const t of this.trails.values()) t.dispose();
    this.trails.clear();
    this.copies.clear();
    this.target = null;
    this.shots.clear();
    this.missiles.clear();
    const def = SYSTEMS[id];
    this.world = new World(this.renderer, def);

    this.makePlayer();
    const s = this.player;
    s.hull = this.pilot.hull;
    s.shield = s.shieldMax;
    // World.dispose empties the old scene, so shared effects must be re-created with the new one.
    this.shots = new Shots();
    this.sparks = new Sparks();
    this.missiles = new Missiles();
    this.world.scene.add(s.mesh, this.shots.mesh, this.sparks.group, this.missiles.group);

    this.zones = def.pirates.map((z) => ({ pos: v3(z.pos), count: z.count, wait: 0 }));
    for (const z of this.zones) this.fillZone(z);
    for (const l of this.world.lanes) {
      const side = new THREE.Vector3(0, -220, 0);
      this.addNpc(new Hauler(l.from.clone().add(side), l.to.clone().add(side), Math.random() * 0.3));
    }
    // Station traffic: owner-coloured ships on straight runs between stations and gates, offset so they do not ram the docks.
    const routes = trafficRoutes(def), paint = FACTIONS[def.faction]?.color ?? '#3f6f8f';
    for (let i = 0; i < trafficCount(def) && routes.length; i++) {
      const r = routes[i % routes.length], lift = new THREE.Vector3(0, 160 + (i % 3) * 90, 0);
      const a = v3(r.from).add(lift), b = v3(r.to).add(lift), pad = b.clone().sub(a).setLength(500);
      this.addNpc(new Hauler(a.add(pad), b.sub(pad), Math.random(), paint, 1.3));
    }
    this.gateNavs = new Map(def.gates.map((g) => [{ name: g.name, pos: v3(g.pos) }, g]));
    this.baseNavs = [
      ...def.stations.map((o) => ({ name: o.name, pos: v3(o.pos) })),
      ...this.gateNavs.keys(),
      ...(def.landmarks ?? []).map((l) => ({ name: l.name, pos: v3(l.pos) })),
      ...this.world.lanes.flatMap((l) => [
        { name: `${l.def.name}, near end`, pos: l.from },
        { name: `${l.def.name}, far end`, pos: l.to },
      ]),
    ];
    this.career.enterSystem(this.world);
    this.navs = [...this.baseNavs, ...this.career.navs()];
    this.nav = 0;
    this.storyNav = null;
    this.storyKey = '';
    this.syncStory();
    this.markRoute();
  }

  /** Flags the gate that leads along the plotted route, and drops the route once you get there. */
  private markRoute(): Nav | null {
    const here = this.world.def.id;
    if (this.plotted === here) {
      this.hud.say(`Route complete: ${SYSTEMS[here].name}.`, 'good');
      this.plotted = null;
    }
    const next = this.plotted ? routeGate(here, this.plotted) : null;
    let flagged: Nav | null = null;
    for (const [nav, g] of this.gateNavs) {
      nav.name = g === next ? `\u25B8 ${g.name}, route to ${SYSTEMS[this.plotted!].name}` : g.name;
      if (g === next) flagged = nav;
    }
    return flagged;
  }

  /** Radiation, ion storms and corrosive clouds: see HAZARD_RATES. */
  private applyHazard(dt: number): void {
    const s = this.player, b = s.body;
    const hz = hazardAt(this.world.def, [b.pos.x, b.pos.y, b.pos.z]);
    if ((hz?.id ?? null) !== this.inHazard) {
      if (hz) {
        this.hud.say(`${hz.name}: ${HAZARD_INFO[hz.kind].enter}.`, 'warn');
        this.sound.warning();
      } else this.hud.say('Clear of the hazard.', 'good');
      this.inHazard = hz?.id ?? null;
    }
    if (!hz) return;
    const r = HAZARD_RATES[hz.kind];
    s.shield = Math.max(0, s.shield - s.shieldMax * r.shield * dt);
    if (!r.regen) s.shieldWait = Math.max(s.shieldWait, 1);
    if (s.shield <= 0) s.hull = Math.max(Math.min(s.hull, s.hullMax * HAZARD_HULL_FLOOR), s.hull - r.hull * dt);
    this.energy = Math.max(0, this.energy - r.energy * dt);
    if (!r.cruise && b.cruise !== 'off') b.dropCruise();
  }

  /** The first time you come within 2 km of a landmark, the comms log says what it is. */
  private sightLandmarks(): void {
    const at = this.player.body.pos;
    for (const l of this.world.def.landmarks ?? []) {
      if (this.sighted.has(l.id) || at.distanceTo(v3(l.pos)) > 2000) continue;
      this.sighted.add(l.id);
      this.hud.say(`${l.name}. ${l.blurb}`);
    }
  }

  /** How many times the pilot has arrived in a system by gate. */
  private visits(id: string): number {
    return this.pilot.jumps.filter((j) => j.to === id).length;
  }

  private chartOptions(): ChartOptions {
    const p = this.pilot;
    return {
      here: this.world.def.id,
      visited: visitedSystems(p),
      plotted: this.plotted,
      marked: objectiveSpot(p)?.system ?? findStation(objectiveStation(p) ?? '')?.system.id ?? null,
      ...this.career.chartInfo(),
      click: () => this.sound.click(),
      onPlot: (to) => {
        this.plotted = to;
        const nav = this.markRoute();
        if (nav && this.mode !== 'docked') this.nav = this.navs.indexOf(nav);
      },
    };
  }

  private openChart(): void {
    if (this.paused) return;
    this.paused = true;
    this.input.release();
    this.canvas.classList.remove('flying');
    this.sound.ambience(0, 0, 0);
    this.ui.starchart(starChart(this.chartOptions()), () => this.resume());
  }

  /** Mission targets and scanner signals come and go; keep the selected destination if it is still there. */
  private refreshNavs(): void {
    const was = this.navs[this.nav];
    this.navs = [...this.baseNavs, ...this.career.navs(), ...(this.storyNav ? [this.storyNav] : [])];
    const i = was ? this.navs.findIndex((n) => n.pos === was.pos || n.name === was.name) : -1;
    if (i >= 0) this.nav = i;
    else {
      this.nav = Math.min(this.nav, this.navs.length - 1);
      this.autopilot = false;
    }
  }

  /** Builds the player's ship from the hull they own. Call again after the shipyard swaps it. */
  private makePlayer(): void {
    const p = this.pilot, h = (this.hullDef = hullOf(p.ship));
    const old = this.player;
    if (old) dispose(old.mesh);
    const s = (this.player = new Ship(p.callsign, 'player', { ...h.flight }, h.model, p.paint));
    this.builtPaint = p.paint;
    s.radius = h.radius;
    s.armor = h.armor;
    if (old) {
      s.body.pos.copy(old.body.pos);
      s.body.quat.copy(old.body.quat);
      s.mesh.visible = old.mesh.visible;
      this.world.scene.add(s.mesh);
    }
    this.gun = 0;
    this.fitShip();
    this.sound.setEngine(h.engine);
  }

  private fitShip(): void {
    this.player.damage = shotDamage(this.hullDef, GUN_DAMAGE[this.pilot.loadout.gun]);
    this.player.shieldMax = shieldMax(this.pilot);
  }

  private addNpc(n: Npc): void {
    this.npcs.push(n);
    this.world.scene.add(n.mesh);
  }

  private fillZone(z: { pos: THREE.Vector3; count: number }): void {
    for (let i = 0; i < z.count; i++) {
      this.addNpc(new Pirate(z.pos, z.pos.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(500))));
    }
  }

  private dock(st: StationDef, quiet = false): void {
    const p = this.pilot;
    if (!quiet) {
      const line = takeArmed(p, 'dock') ? wrongClearance(p, st.name) : `${st.name}: ${p.callsign}, cleared for bay ${1 + Math.floor(Math.random() * 12)}.`;
      this.hud.say(line);
      this.sound.comm();
    }
    const rumors = [...rumorsAt(st.id)];
    if (!quiet && takeArmed(p, 'bar')) rumors.unshift(wrongRumor(p));
    const log = quiet ? null : dockLog(p);
    if (log) rumors.push(log);
    p.lastStation = st.id;
    p.hull = this.player.hull;
    if (!quiet) this.career.docked(st);
    notePrices(p, st);
    const story = [...storyEvent(p, { type: 'dock', station: st.id }), ...(quiet ? [] : storyBeat(p, 'dock', st.id))];
    rumors.unshift(...storyTalk(p, st.id));
    this.save();
    if (!quiet) this.sound.clamp();
    this.setMode('docked');
    this.autopilot = false;
    this.orbit.copy(v3(st.pos));
    this.player.mesh.visible = false;
    this.hud.clear();
    this.openStation(st, rumors, this.tellDocked(story));
  }

  private openStation(st: StationDef, rumors: Rumor[], scenes: { title: string; lines: { who: string; text: string }[] }[]): void {
    const p = this.pilot, m = currentMission(p);
    // A choice waiting here shows what leads up to it, then its buttons.
    const choice = choiceHere(p, st.id);
    const choices = choice?.options ?? [];
    if (choice?.lines.length) scenes = [...scenes, { title: choice.title, lines: choice.lines }];
    this.ui.station(st, p, rumors, { changed: () => this.save(), click: () => this.sound.click(), launch: () => this.launch(st), chart: () => starChart(this.chartOptions()) }, {
      scenes,
      choices,
      choose: (id) => {
        const notes = storyChoose(p, st.id, id);
        this.save();
        this.sound.comm();
        this.openStation(st, rumors, [...scenes, ...this.tellDocked(notes)]);
      },
      mission: m ? `Act ${m.act}, ${ACTS[m.act]}: ${m.title}` : '',
      objective: objectiveText(p, this.world.def.id),
      journal: journal(p),
      history: storySoFar(p),
      shown: shown(p),
      again: storyDone(p) ? () => {
        storyAgain(p);
        this.save();
        this.sound.knock();
        this.openStation(st, rumors, this.tellDocked(storyEvent(p, { type: 'dock', station: st.id })));
      } : undefined,
    });
  }

  private launch(st: StationDef): void {
    this.save();
    this.ui.close();
    if (this.hullDef.id !== hullOf(this.pilot.ship).id || this.builtPaint !== this.pilot.paint) this.makePlayer();
    const s = this.player, b = s.body;
    s.hull = this.pilot.hull;
    this.fitShip();
    s.shield = s.shieldMax;
    this.energy = 1;
    this.flares = FLARES;
    // Leave facing the way most traffic goes: the lane mouth nearest this station.
    const here = v3(st.pos);
    const mouth = this.world.lanes.flatMap((l) => [l.from, l.to]).sort((a, c) => a.distanceTo(here) - c.distanceTo(here))[0];
    const dir = mouth.clone().sub(here).setY(0).normalize();
    b.pos.copy(here).addScaledVector(dir, 330);
    b.face(dir);
    b.vel.copy(dir).multiplyScalar(40);
    b.throttle = 0.6;
    b.drift = false;
    b.dropCruise();
    s.mesh.visible = true;
    this.camQuat.copy(b.quat);
    this.nav = this.navs.findIndex((n) => n.pos === mouth);
    this.syncStory();
    if (this.storyNav) this.nav = this.navs.indexOf(this.storyNav);
    this.setMode('flying');
    this.sound.release();
    this.sound.clamp(true);
    this.hud.say(`${st.name}: Clear skies, ${this.pilot.callsign}.`);
    const beat = storyBeat(this.pilot, 'launch', this.world.def.id);
    if (beat.length) this.tell(beat);
    this.career.launched(st);
  }

  private enterGate(gate: GateDef): void {
    const p = this.pilot;
    p.hull = this.player.hull;
    this.career.leaving();
    const rec = recordJump(p, this.world.def.id, gate.to);
    const wrong = afterJump(p, rec);
    this.storyAfterJump = storyEvent(p, { type: 'jump', to: gate.to, wrong });
    this.save();
    this.setMode('transit');
    this.autopilot = false;
    this.hud.clear();
    this.sound.surge();
    this.flash = 1;
    const seep = Math.max(seepOf(p, rec.from), seepOf(p, rec.to));
    this.transit = { gate, t: 0, length: wrong === 'long-transit' ? 17 : 4.5, wrong, knocks: 0, seep };
    // Building the next system takes a moment, so do it behind the flash.
    this.enterSystem(gate.to);
  }

  private arrive(): void {
    const { gate, wrong } = this.transit!;
    this.transit = null;
    const def = this.world.def.gates.find((g) => g.id === gate.toGate)!;
    const at = v3(def.pos);
    const inward = v3(this.world.def.stations[0].pos).sub(at).normalize();
    const b = this.player.body;
    b.pos.copy(at).addScaledVector(inward, 420);
    b.face(inward);
    b.vel.copy(inward).multiplyScalar(180);
    b.throttle = 1;
    b.dropCruise();
    this.camQuat.copy(b.quat);
    this.flash = 1;
    this.sound.release();
    this.setMode('flying');
    this.hud.say(`${this.world.def.name} system, ${FACTIONS[this.world.def.faction]?.name ?? 'unclaimed'} space. Jump ${this.pilot.jumps.length} logged.`);
    this.career.arrived();
    const mouth = this.world.lanes.flatMap((l) => [l.from, l.to]).sort((m, n) => m.distanceTo(at) - n.distanceTo(at))[0];
    this.nav = this.navs.findIndex((n) => n.pos === mouth);
    const next = this.plotted ? routeGate(this.world.def.id, this.plotted) : null;
    if (next) this.hud.say(`Route to ${SYSTEMS[this.plotted!].name}: take the ${next.name}.`);
    this.card.show(this.world.def, this.visits(this.world.def.id) <= 1 ? 'First visit.' : '');
    const whisper = arrivalWhisper(this.pilot);
    if (whisper) this.hud.say(whisper, 'warn');
    this.arrivedAt = this.time;
    this.tell([...this.storyAfterJump, ...storyBeat(this.pilot, 'jump', this.world.def.id)]);
    this.storyAfterJump = [];

    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(b.quat);
    // Spawn it where it wants to be, behind you. At the gate it would start inside its own vanishing range.
    if (wrong === 'phantom') this.addNpc(new Follower(this.pilot.callsign, b.pos.clone().addScaledVector(inward, -Follower.TRAIL)));
    if (wrong === 'hail') {
      this.hud.say(hailLine(this.pilot), 'warn');
      this.sound.comm();
      this.sound.ghostVoice(0.8);
    }
    if (wrong === 'crowd') {
      // Spread across the view ahead, far enough that you see the markers before you reach any of them.
      const n = crowdSize(this.pilot);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(b.quat);
      for (let i = 0; i < n; i++) {
        const spread = (i / Math.max(1, n - 1) - 0.5) * 2;
        const where = b.pos.clone().addScaledVector(inward, 1600 + Math.random() * 1800)
          .addScaledVector(right, spread * 1500 + (Math.random() - 0.5) * 300)
          .addScaledVector(up, (Math.random() - 0.5) * 900);
        this.addNpc(new Witness(this.pilot.callsign, where, 9 + Math.random() * 5));
      }
      this.hud.say(crowdLine(this.pilot, n), 'warn');
      this.sound.ghostVoice(0.5);
    }
    if (wrong === 'skew') this.hud.say(skewLine(this.pilot, this.world.def.id));
    if (wrong === 'counter') this.counterSlip = 9;
    if (wrong === 'twin') {
      // Late on it is not one earlier you but a queue of them, all heading back to the gate.
      const count = dread(this.pilot) >= 3 ? 4 : 1;
      for (let i = 0; i < count; i++) {
        const from = at.clone().addScaledVector(inward, 1900 + i * 260).addScaledVector(right, 55 + i * 8);
        this.addNpc(new Passerby(pastSelf(this.pilot).paint, from, at.clone().addScaledVector(right, 40 + i * 8)));
      }
    }
    if (wrong === 'manifest') {
      this.hud.say(strayCargo(this.pilot), 'warn');
      this.save();
    }
    if (wrong === 'return') {
      // Late on they come through in pairs.
      const pair = dread(this.pilot) >= 3 && this.pilot.jumps.length > 2;
      const seen = new Set<number>();
      for (let i = 0; i < (pair ? 2 : 1); i++) {
        const was = pastSelf(this.pilot);
        if (seen.has(was.n)) continue;
        seen.add(was.n);
        const n = new Pirate(at, at.clone().addScaledVector(inward, 2300).addScaledVector(right, i * 300), { name: was.callsign, kind: hullOf(was.ship).model, paint: was.paint });
        n.shield = n.shieldMax = Math.round(SHIELD_MAX[was.loadout.shield] * hullOf(was.ship).shield);
        n.damage = GUN_DAMAGE[was.loadout.gun] * 0.6;
        n.bounty = 0;
        this.copies.set(n, was.n);
        this.addNpc(n);
        if (i === 0) {
          this.hud.say(returnLine(this.pilot, was), 'warn');
          this.sound.ghostVoice(0.7);
        }
      }
    }
  }

  /**
   * Between gates, late on: a comms line you heard a while ago comes round again, or a contact with
   * your callsign blinks onto the scanner far behind you and is gone.
   */
  private echo(dt: number): void {
    if (this.echoT <= 0) {
      const gap = echoGap(this.pilot);
      if (gap === null) return;
      this.echoT = gap;
    }
    if ((this.echoT -= dt) > 0) return;
    const now = performance.now();
    const old = this.hud.heard.filter((h) => now - h.at > 60_000);
    if (old.length && Math.random() < 0.65) {
      const pick = old[Math.floor(Math.random() * old.length)];
      this.hud.say(echoLine(this.pilot, pick.text), 'echo');
      this.sound.ghostVoice(0.25);
    } else {
      const b = this.player.body;
      const behind = b.pos.clone().addScaledVector(b.forward(), -(3200 + Math.random() * 800))
        .add(new THREE.Vector3().randomDirection().multiplyScalar(400));
      this.addNpc(new Witness(this.pilot.callsign, behind, 3 + Math.random() * 2));
    }
  }

  // ---------------------------------------------------------------- story

  /** Shows story notes in flight. Conversations scroll through the comms log. */
  private tell(notes: Note[]): void {
    for (const n of notes) {
      // Comms wait behind any conversation still playing, so the order reads right.
      if (n.kind === 'comm') {
        if (this.radio.length || notes.some((x) => x.kind === 'lines')) this.radio.push({ who: '', text: n.text });
        else this.hud.say(n.text);
      }
      if (n.kind === 'reward') this.hud.say(`${n.title} complete. ${n.credits} cr.`, 'good');
      if (n.kind === 'secret') this.hud.say(`Journal: ${n.text}`, 'good');
      if (n.kind === 'lines') this.radio.push(...n.lines);
      if (n.kind === 'act') {
        const wait = Math.max(0, 7 - (this.time - this.arrivedAt));
        setTimeout(() => {
          this.hud.banner(n.act > 5 ? 'Epilogue' : `Act ${n.act}`, n.name);
          this.sting('knock');
        }, wait * 1000);
      }
    }
    if (notes.length) {
      this.sound.comm();
      this.save();
    }
    this.syncStory();
  }

  /** Docked, conversations go on the station screen and the rest goes to comms. */
  private tellDocked(notes: Note[]): { title: string; lines: Line[] }[] {
    const scenes = [];
    for (const n of notes) {
      if (n.kind === 'lines') scenes.push({ title: n.title, lines: n.lines });
      else this.tell([n]);
    }
    // One sting for the scene, a beat after the screen opens.
    const fx = scenes.flatMap((s) => s.lines).find((l) => l.fx)?.fx;
    if (fx) setTimeout(() => this.sting(fx), 1400);
    return scenes;
  }

  private sting(fx: 'ghost' | 'knock'): void {
    if (fx === 'ghost') this.sound.ghostVoice(0.8);
    else this.sound.knock();
    this.storyFx = 1;
  }

  /** Plays queued story lines one at a time, each up long enough to read. */
  private playRadio(dt: number): void {
    this.radioWait -= dt;
    if (this.radioWait > 0 || !this.radio.length) return;
    const l = this.radio.shift()!;
    if (!l.who) {
      this.hud.say(l.text);
      this.radioWait = 1;
      return;
    }
    this.hud.transmission(l.who, l.text, !!l.fx);
    this.radioLog.push(l);
    if (this.radioLog.length > 12) this.radioLog.shift();
    if (l.fx) this.sting(l.fx);
    else this.sound.comm();
    this.radioWait = 1.6 + l.text.length * 0.035;
  }

  /** Puts the objective on the nav list, and spawns whatever it wants you to fight. */
  private syncStory(): void {
    const p = this.pilot, def = this.world.def;
    const wasSelected = this.storyNav !== null && this.navs[this.nav] === this.storyNav;
    if (this.storyNav) this.navs = this.navs.filter((n) => n !== this.storyNav);
    this.storyNav = null;
    const spot = objectiveSpot(p);
    const st = def.stations.find((s) => s.id === objectiveStation(p));
    const gate = objectiveGate(p, def.id);
    if (spot && spot.system === def.id) this.storyNav = { name: `\u25C6 ${spot.label}`, pos: v3(spot.pos) };
    else if (st) this.storyNav = { name: `\u25C6 ${st.name}`, pos: v3(st.pos) };
    // Somewhere else: point at the next gate on the way.
    else if (gate) this.storyNav = { name: `\u25C6 ${gate.name}, toward ${SYSTEMS[objectiveSystem(p)!]?.name}`, pos: v3(gate.pos) };
    if (this.storyNav) this.navs.push(this.storyNav);
    if (wasSelected || this.nav >= this.navs.length) this.nav = this.storyNav ? this.navs.length - 1 : 0;

    const o = currentObjective(p), s = storyOf(p);
    if (o?.kind !== 'destroy' || !spot || spot.system !== def.id) return;
    // A fight in waves spawns the next wave once the last one is down.
    const size = waveSize(o), wave = Math.floor(s.kills / size), key = `${s.mission}:${s.step}:${wave}`;
    if (this.storyKey === key) return;
    this.storyKey = key;
    const at = v3(spot.pos);
    for (let i = s.kills; i < Math.min(o.count, (wave + 1) * size); i++) {
      const home = at.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(250));
      const was = o.mirror && p.jumps.length ? pastSelf(p) : null;
      // A mirror flies the ship, paint and guns you had on some earlier jump.
      const n = new Pirate(home, home.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(400)), {
        name: fill(p, o.name),
        kind: o.mirror ? hullOf(was?.ship ?? p.ship).model : 'raider',
        paint: o.mirror ? (was?.paint ?? p.paint) : '#3f6fd0',
      });
      if (was) {
        n.shield = n.shieldMax = Math.round(SHIELD_MAX[was.loadout.shield] * hullOf(was.ship).shield);
        n.damage = GUN_DAMAGE[was.loadout.gun] * 0.6;
        // Shooting it closes that jump, as with any returned copy.
        this.copies.set(n, was.n);
      }
      n.bounty = o.mirror ? 0 : 250;
      this.addNpc(n);
    }
  }

  // ---------------------------------------------------------------- lanes

  private enterLane(lane: Lane, s: number): void {
    const b = this.player.body;
    const part = s / lane.length;
    const sign = part < 0.15 ? 1 : part > 0.85 ? -1 : b.forward().dot(lane.dir) >= 0 ? 1 : -1;
    const ambush = this.pilot.jumps.length > 0 && Math.random() < 0.22 ? lane.length * (0.35 + Math.random() * 0.3) : -1;
    this.laneRide = { lane, s: THREE.MathUtils.clamp(s, 0, lane.length), sign, speed: b.vel.length(), ambush };
    this.autopilot = false;
    b.drift = false;
    b.dropCruise();
    this.setMode('lane');
    this.sound.surge();
  }

  private leaveLane(): void {
    const b = this.player.body;
    b.vel.copy(b.forward()).multiplyScalar(140);
    b.throttle = 1;
    this.laneRide = null;
    this.setMode('flying');
    this.sound.release();
  }

  private rideLane(dt: number): void {
    const r = this.laneRide!, b = this.player.body;
    const left = r.sign > 0 ? r.lane.length - r.s : r.s;
    r.speed = Math.min(r.speed + 1500 * dt, LANE_SPEED, 160 + left * 1.4);
    const before = r.s;
    r.s += r.sign * r.speed * dt;
    const dir = r.lane.dir.clone().multiplyScalar(r.sign);
    const want = r.lane.from.clone().addScaledVector(r.lane.dir, r.s);
    // Ease onto the centre line instead of snapping to it.
    const off = b.pos.clone().sub(r.lane.from);
    off.addScaledVector(r.lane.dir, -off.dot(r.lane.dir)).multiplyScalar(Math.exp(-3 * dt));
    b.pos.copy(want).add(off);
    b.vel.copy(dir).multiplyScalar(r.speed);
    const face = b.quat.clone();
    b.face(dir);
    b.quat.copy(face.slerp(b.quat, 1 - Math.exp(-4 * dt)));
    if (r.ambush > 0 && (before - r.ambush) * (r.s - r.ambush) <= 0) {
      const ahead = b.pos.clone().addScaledVector(dir, 900);
      for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) {
        this.addNpc(new Pirate(ahead, ahead.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(260))));
      }
      b.face(dir);
      this.leaveLane();
      this.hud.say('Lane disrupted. Hostiles ahead.', 'warn');
      this.sound.alarm();
    } else if (left < 25) {
      b.face(dir);
      this.leaveLane();
    }
  }

  // ---------------------------------------------------------------- flight

  private controls(dt: number): Controls {
    const { input } = this, b = this.player.body;
    const thrust = input.axis('KeyS', 'KeyW'), strafe = input.axis('KeyA', 'KeyD');
    if (thrust || strafe) this.autopilot = false;
    if (thrust < 0 && b.cruise !== 'off') b.dropCruise();
    b.throttle = THREE.MathUtils.clamp(b.throttle + thrust * dt * 0.9, 0, 1);
    const boost = (input.down('ShiftLeft') || input.down('ShiftRight')) && this.energy > 0.02 && b.cruise === 'off' && !b.drift;

    if (this.autopilot) {
      const to = this.navs[this.nav].pos, d = b.pos.distanceTo(to), s = b.steer(to);
      if (d > 2600 && b.cruise === 'off' && s.off < 0.3) b.toggleCruise();
      if (d < 1500 && b.cruise !== 'off') b.dropCruise();
      b.throttle = d < 420 ? 0 : 1;
      if (d < 420) {
        this.autopilot = false;
        this.hud.say(`Arrived at ${this.navs[this.nav].name}`);
      }
      return { ...IDLE, yaw: s.yaw, pitch: s.pitch, boost };
    }
    const curve = (v: number) => {
      const a = Math.max(0, Math.abs(v) - 0.05) / 0.75;
      return Math.sign(v) * Math.min(1, Math.pow(a, 1.25));
    };
    return {
      yaw: this.mouseFlight ? -curve(input.x * Math.min(1.5, this.camera.aspect)) : 0,
      pitch: this.mouseFlight ? curve(input.y) : 0,
      roll: input.axis('KeyE', 'KeyQ'),
      strafe,
      boost,
    };
  }

  private collide(): void {
    const b = this.player.body;
    for (const list of [this.world.solids, this.world.rocks]) {
      for (const o of list) {
        const gap = o.r + 7;
        if (b.pos.distanceToSquared(o.pos) > gap * gap) continue;
        const n = b.pos.clone().sub(o.pos).normalize();
        const into = -b.vel.dot(n);
        b.pos.copy(o.pos).addScaledVector(n, gap);
        if (into <= 0) continue;
        b.vel.addScaledVector(n, into * 1.5);
        b.dropCruise();
        this.autopilot = false;
        if (into > 12) this.sound.bump(into / 120);
        if (into > 45) this.damagePlayer(into * 0.12);
      }
    }
  }

  private damagePlayer(amount: number): void {
    const s = this.player;
    const shielded = s.shield >= amount;
    const hadShield = s.shield > 0;
    s.hit(amount);
    if (hadShield && s.shield <= 0) this.sound.shieldDown();
    this.hurt = Math.min(1, this.hurt + (shielded ? 0.2 : 0.35) + amount * 0.02);
    s.body.dropCruise();
    this.sound.hurt(shielded);
    if (s.hull > 0 || this.mode === 'dead') return;
    this.setMode('dead');
    this.deadT = 3.5;
    this.autopilot = false;
    s.mesh.visible = false;
    this.sparks.explode(s.body.pos, s.radius / 9);
    this.sound.boom();
    this.hud.clear();
  }

  private respawn(): void {
    const p = this.pilot;
    const fee = Math.round(p.credits * 0.1);
    p.credits -= fee;
    p.cargo = {};
    this.career.died();
    p.hull = HULL_MAX;
    const home = findStation(p.lastStation) ?? findStation(START_STATION)!;
    this.enterSystem(home.system.id);
    this.dock(home.station, true);
    this.hud.say(`Rescue tug recovered you. Cargo lost, ${fee} cr salvage fee.`, 'warn');
  }

  private shoot(dt: number): THREE.Vector3 | null {
    const s = this.player, b = s.body;
    this.cool -= dt;
    const ray = new THREE.Vector3(this.input.x, this.input.y, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    let aim = this.camera.position.clone().addScaledVector(ray, 700);
    let leadPoint: THREE.Vector3 | null = null;
    if (this.target?.team === 'pirate') {
      const to = this.target.body;
      if (to.pos.distanceTo(b.pos) < 1400) {
        leadPoint = lead(b.pos, b.vel, to.pos, to.vel, SHOT_SPEED);
        // Aim help: close to the lead marker counts as on it.
        const angle = leadPoint.clone().sub(this.camera.position).angleTo(ray);
        aim = angle < 0.045 ? leadPoint.clone() : this.camera.position.clone().addScaledVector(ray, leadPoint.distanceTo(this.camera.position));
      }
    }
    const h = this.hullDef;
    if (this.input.firing && this.cool <= 0 && b.cruise === 'off' && this.energy <= 0.03) {
      this.cool = 0.35;
      this.sound.dry();
    } else if (this.input.firing && this.cool <= 0 && this.energy > 0.03 && b.cruise === 'off') {
      this.cool = h.fireGap;
      // Energy per second of fire is about the same for every hull; more guns means smaller bites.
      this.energy -= 0.022 * (h.fireGap / 0.16);
      const mount = h.guns[this.gun++ % h.guns.length];
      const muzzle = new THREE.Vector3(...mount).applyQuaternion(b.quat).add(b.pos);
      const dir = aim.sub(muzzle).normalize(), fwd = b.forward();
      const off = dir.angleTo(fwd);
      if (off > GIMBAL) dir.lerpVectors(fwd, dir, GIMBAL / off).normalize();
      const gun = GUN_SOUND[this.pilot.loadout.gun], style = BOLTS[gun];
      this.shots.fire(s, muzzle, dir, style);
      this.sparks.burst(muzzle.addScaledVector(dir, 1.5), style.color, 1, style.flash * (h.guns.length === 1 ? 1.5 : 1), 0, 0.07);
      this.sound.fire(gun, { side: Math.sign(mount[0]), pitch: h.gunPitch, vol: h.guns.length === 1 ? 1.3 : 1 });
      // Heavy guns shove the camera back a little.
      this.kick = Math.min(1, this.kick + (gun === 'sawtooth' ? 0.5 : gun === 'longnail' ? 0.25 : 0.1) * (h.guns.length === 1 ? 1.6 : 1));
    }
    return leadPoint;
  }

  /** Missile seeker: builds a lock on a hostile target held near the nose, and warns of missiles chasing you. */
  private seek(dt: number): void {
    const b = this.player.body, t = this.target;
    this.missileCool -= dt;
    const ok = t && t.team === 'pirate' && !t.gone && missilesOf(this.pilot) > 0 && t.body.pos.distanceTo(b.pos) < LOCK_RANGE &&
      t.body.pos.clone().sub(b.pos).angleTo(b.forward()) < LOCK_CONE;
    if (!ok || this.lockOn !== t) {
      this.lockT = 0;
      this.lockOn = ok ? t : null;
    }
    if (this.lockOn) {
      const was = this.lockT;
      this.lockT += dt;
      if (was < LOCK_TIME && this.lockT >= LOCK_TIME) this.sound.lockSolid();
      else if (this.lockT < LOCK_TIME && (this.lockPip -= dt) <= 0) {
        this.lockPip = 0.28 - 0.2 * (this.lockT / LOCK_TIME);
        this.sound.lockTick();
      }
    }
    if (this.missiles.incoming(this.player).length && (this.warnT -= dt) <= 0) {
      this.warnT = 0.5;
      this.sound.missileWarn();
    }
  }

  private fireMissile(): void {
    const p = this.pilot, b = this.player.body;
    if (this.missileCool > 0) return;
    if (missilesOf(p) <= 0) {
      this.sound.dry();
      this.hud.say('Missile rack empty. Restock at a shipyard.', 'warn');
      return;
    }
    p.missiles = missilesOf(p) - 1;
    this.missileCool = 0.6;
    const locked = this.lockOn && this.lockT >= LOCK_TIME ? this.lockOn : null;
    const at = new THREE.Vector3(0, -1.2, -2).applyQuaternion(b.quat).add(b.pos);
    this.missiles.launch(this.player, at, b.forward(), locked);
    this.sound.missileLaunch();
    if (!locked) this.hud.say('Missile away, no lock.');
    this.lockT = 0;
  }

  private dropFlares(): void {
    if (this.flares <= 0) return void this.sound.dry();
    this.flares--;
    const b = this.player.body;
    this.sound.flare();
    for (let i = 0; i < 4; i++) this.sparks.burst(b.pos.clone().addScaledVector(b.forward(), -10), '#ffe6b0', 1, 10, 60, 1.6);
    const decoy = b.pos.clone().addScaledVector(b.vel, -0.4).add(new THREE.Vector3().randomDirection().multiplyScalar(60));
    const fooled = this.missiles.flare(this.player, decoy);
    if (fooled) this.hud.say(fooled > 1 ? `${fooled} missiles decoyed.` : 'Missile decoyed.', 'good');
  }

  private nextTarget(): void {
    const at = this.player.body.pos;
    const list = this.npcs
      .filter((n) => n.name && n.body.pos.distanceTo(at) < 6000)
      .sort((a, b) => Number(b.team === 'pirate') - Number(a.team === 'pirate') || a.body.pos.distanceTo(at) - b.body.pos.distanceTo(at));
    this.target = list.length ? list[(list.indexOf(this.target!) + 1) % list.length] : null;
    if (this.target) this.sound.lock(this.target.team === 'pirate');
    else this.sound.click();
  }

  private findUse(): Use | null {
    const at = this.player.body.pos, def = this.world.def;
    for (const st of def.stations) if (v3(st.pos).distanceTo(at) < 650) return { label: `F  Dock at ${st.name}`, go: () => this.dock(st) };
    for (const g of def.gates) if (v3(g.pos).distanceTo(at) < 750) return { label: gatePrompt(this.pilot, g.id, SYSTEMS[g.to].name), go: () => this.enterGate(g) };
    for (const l of this.world.lanes) {
      const s = at.clone().sub(l.from).dot(l.dir);
      if (s < -450 || s > l.length + 450) continue;
      const near = l.from.clone().addScaledVector(l.dir, THREE.MathUtils.clamp(s, 0, l.length));
      if (near.distanceTo(at) < 450) return { label: `F  Enter ${l.def.name}`, go: () => this.enterLane(l, s) };
    }
    return null;
  }

  private updateNpcs(dt: number): void {
    const reachable = this.mode === 'flying';
    const at = this.player.body.pos;
    for (const n of this.npcs) {
      n.think(dt, {
        player: this.player,
        playerReachable: reachable,
        fire: (from, muzzle, dir) => {
          this.shots.fire(from, muzzle, dir, BOLTS.pirate);
          this.sparks.burst(muzzle, BOLTS.pirate.color, 1, BOLTS.pirate.flash, 0, 0.07);
          this.sound.fire('pirate', { at: muzzle, vol: 1.3, pitch: from.gunPitch });
        },
        launch: (from, at, dir) => {
          this.missiles.launch(from, at, dir, this.player);
          this.sound.missileLaunch(at);
        },
      });
      if (n.gone) continue;
      n.regen(dt);
      n.syncMesh(dt);
      this.smoke(n, dt);
    }
    this.shots.update(dt, reachable ? [this.player, ...this.npcs] : this.npcs, (ship, shot) => {
      const shielded = ship.shield > 0;
      this.sparks.burst(shot.pos, shielded ? '#8fd8ff' : '#ffb36a', 4, 7, 40, 0.35);
      if (shielded) ship.flashShield(shot.pos);
      if (ship === this.player) return this.damagePlayer(shot.damage);
      ship.hit(shot.damage);
      if (shot.from === this.player) this.sound.impact(shielded, shot.pos);
      if (ship.hull <= 0) this.killed(ship as Npc);
    });
    this.missiles.update(dt, reachable ? [this.player, ...this.npcs] : this.npcs, this.sparks, (ship, m) => {
      this.sparks.explode(m.pos, 0.35);
      this.sound.boom(0.5, m.pos);
      if (!ship) return;
      if (ship.shield > 0) ship.flashShield(m.pos);
      if (ship === this.player) return this.damagePlayer(MISSILE_DAMAGE);
      ship.hit(MISSILE_DAMAGE);
      if (ship.hull <= 0) this.killed(ship as Npc);
    });
    this.npcs = this.npcs.filter((n) => !n.gone);
    if (this.target && this.target.gone) this.target = null;
    if (!this.target && reachable) {
      this.target = this.npcs.find((n) => n instanceof Pirate && n.aware && n.body.pos.distanceTo(at) < 1500) ?? null;
      if (this.target) this.sound.lock(true);
    }

    // Cleared zones fill up again, but never while the player is watching.
    for (const z of this.zones) {
      const alive = this.npcs.some((n) => n.team === 'pirate' && n.body.pos.distanceTo(z.pos) < 5000);
      z.wait = alive ? RESPAWN : z.wait - dt;
      if (z.wait <= 0 && z.pos.distanceTo(at) > 6000) this.fillZone(z);
    }
  }

  /** Damaged hulls trail smoke and sparks, thicker the worse they are. */
  private smoke(s: Ship, dt: number): void {
    const hurt = 1 - s.hull / s.hullMax;
    if (hurt < 0.45 || !s.mesh.visible || Math.random() > (hurt - 0.4) * dt * 30) return;
    const back = s.body.forward().multiplyScalar(-s.radius * 0.5).add(s.body.pos);
    this.sparks.smoke(back, s.body.vel, s.radius * 0.9);
  }

  private killed(n: Npc): void {
    this.sparks.explode(n.body.pos, n.radius / 9);
    this.sound.boom(1, n.body.pos);
    if (n instanceof Pirate) {
      this.pilot.kills++;
      this.pilot.credits += n.bounty;
      if (n.bounty) this.hud.say(`${n.name} destroyed. Bounty: ${n.bounty} cr.`, 'good');
      this.tell(storyEvent(this.pilot, { type: 'kill', name: n.name }));
    }
    const copy = this.copies.get(n);
    if (copy !== undefined) {
      this.copies.delete(n);
      const r = closeCopy(this.pilot, copy, this.world.def.id);
      this.hud.say(r.line, 'warn');
      if (r.salvage) this.hud.say(r.salvage, 'good');
      this.save();
    }
    this.career.killed(n);
    n.remove();
  }

  // ---------------------------------------------------------------- frame

  private frame(dt: number): void {
    if (this.paused) return this.post.draw(this.mode === 'transit' ? this.tunnel.scene : this.world.scene);
    this.time += dt;
    const lens = this.post.lens.uniforms, seep = seepOf(this.pilot, this.world.def.id);
    this.flash = Math.max(0, this.flash - dt * 1.6);
    this.hurt = Math.max(0, this.hurt - dt * 1.8);
    lens.t.value = this.time % 100;
    lens.flash.value = this.flash;
    lens.hurt.value = this.hurt;
    this.storyFx = Math.max(0, this.storyFx - dt * 0.7);
    lens.wrong.value = Math.max(seep * 0.6, this.storyFx * 0.8);
    if (this.mode !== 'title') this.playRadio(dt);
    this.world.gateSeep.value = seep;

    if (this.mode === 'transit') return this.frameTransit(dt);
    if (this.mode === 'title' || this.mode === 'docked') this.frameOrbit();
    else this.frameFlight(dt);

    this.sparks.update(dt);
    this.world.update(this.time, this.camera.position);
    this.post.draw(this.world.scene);
  }

  private frameOrbit(): void {
    const a = this.time * 0.03 + 0.6;
    // Look to one side of the station so it is not hidden behind the menu.
    const side = this.mode === 'title' ? -1 : 1;
    this.camera.position.set(Math.sin(a) * 780, 170, Math.cos(a) * 780).add(this.orbit);
    const right = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.orbit.clone().addScaledVector(right, side * 240));
    this.camera.fov = 62;
    this.camera.updateProjectionMatrix();
    this.sound.ambience(0.12, 0, seepOf(this.pilot, this.world.def.id) * 0.6);
    this.sound.gate(0, 0);
  }

  private frameTransit(dt: number): void {
    const x = this.transit!, u = this.tunnel.mat.uniforms;
    x.t += dt;
    const calm = x.wrong === 'long-transit' ? THREE.MathUtils.smoothstep(x.t, 3.5, 6) * (1 - THREE.MathUtils.smoothstep(x.t, x.length - 1, x.length)) : 0;
    u.calm.value = calm;
    u.t.value += dt;
    u.seep.value = x.seep;
    // Someone is in the tunnel ahead of you: always when a copy is about to get out, sometimes once it is bad.
    const copy = x.wrong === 'twin' || x.wrong === 'return' || x.wrong === 'phantom' || x.wrong === 'long-transit';
    // Fades in and out over a second or so rather than popping.
    const glimpse = copy ? THREE.MathUtils.smoothstep(x.t, 1.2, 2.2) : x.seep > 0.35 ? tunnelGlimpse(u.t.value) : 0;
    u.ghost.value = glimpse * (1 - THREE.MathUtils.smoothstep(x.t, x.length - 0.6, x.length));
    this.sound.ambience(0.5 * (1 - calm), 0.8 * (1 - calm), 0);
    // Inside, you hear the gate itself; louder in the long quiet transits.
    this.sound.gate(0.5 + calm * 0.5, x.seep);
    for (const at of [9, 9.5, 10, 13.2]) {
      if (x.knocks < at && x.t >= at && calm > 0) {
        x.knocks = at;
        this.sound.knock();
      }
    }
    this.pilot.playSeconds += dt;
    this.post.draw(this.tunnel.scene);
    if (x.t >= x.length) this.arrive();
  }

  private frameFlight(dt: number): void {
    const s = this.player, b = s.body;
    this.pilot.playSeconds += dt;
    let boost = false;
    let leadPoint: THREE.Vector3 | null = null;

    if (this.mode === 'lane') this.rideLane(dt);
    else if (this.mode === 'flying') {
      const c = this.controls(dt);
      boost = c.boost;
      b.step(dt, c);
      this.energy = THREE.MathUtils.clamp(this.energy + dt * (boost ? -this.hullDef.boostDrain : this.hullDef.recharge), 0, 1);
      this.collide();
    } else if ((this.deadT -= dt) <= 0) return this.respawn();

    const hadShield = s.shield > 0;
    s.regen(dt);
    if (!hadShield && s.shield > 0 && this.mode !== 'dead') this.sound.shieldUp();
    s.syncMesh(dt);
    if (this.mode !== 'dead') this.smoke(s, dt);
    // Bank into turns. Looks only, the flight model does not know about it.
    s.mesh.rotateZ(THREE.MathUtils.clamp(b.ang.y * 0.38, -0.7, 0.7));
    this.updateCamera(dt);
    if (this.mode === 'flying') {
      leadPoint = this.shoot(dt);
      this.seek(dt);
    }
    this.updateNpcs(dt);
    this.updateTrails(dt);
    this.career.update(dt, s, this.npcs, this.mode === 'flying');
    if (this.career.navsChanged()) this.refreshNavs();

    const speed = b.vel.length();
    const fast = THREE.MathUtils.clamp(speed / LANE_SPEED, 0, 1);
    const alive = this.mode !== 'dead';
    this.engineSound(boost, speed, alive);
    this.sound.ambience(null, Math.min(1, fast * 1.4), seepOf(this.pilot, this.world.def.id));
    const nearGate = Math.min(Infinity, ...this.world.def.gates.map((g) => v3(g.pos).distanceTo(b.pos)));
    this.sound.gate(THREE.MathUtils.clamp(1 - nearGate / 3500, 0, 1), seepOf(this.pilot, this.world.def.id));
    // updateNpcs may have just killed the player.
    if (!alive) return;

    this.use = this.mode === 'flying' ? this.findUse() : null;
    this.sightLandmarks();
    if (this.mode === 'flying') this.applyHazard(dt);
    this.hud.objective(objectiveText(this.pilot, this.world.def.id));
    // Landmarks have something to say once, when you come close.
    for (const lm of this.world.def.landmarks ?? []) {
      if (this.mode !== 'flying' || b.pos.distanceTo(v3(lm.pos)) > 1800) continue;
      const beat = storyBeat(this.pilot, 'landmark', lm.id);
      if (beat.length) this.tell(beat);
    }
    const spot = this.mode === 'flying' ? objectiveSpot(this.pilot) : null;
    if (spot?.radius && spot.system === this.world.def.id && b.pos.distanceTo(v3(spot.pos)) < spot.radius) {
      this.tell(storyEvent(this.pilot, { type: 'reach', system: spot.system, pos: [b.pos.x, b.pos.y, b.pos.z] }));
    }
    const scanPrompt = this.mode === 'flying' ? this.career.prompt(b.pos) : '';
    this.hud.prompt(this.mode === 'lane' ? 'F  Leave the lane' : [this.use?.label, scanPrompt].filter(Boolean).join('     '));
    this.counterSlip = Math.max(0, this.counterSlip - dt);
    if (this.mode === 'flying') this.echo(dt);
    // Klaxon while the hull is critical, faster as it gets worse.
    if (s.hull / HULL_MAX < 0.3 && (this.klaxon -= dt) <= 0) {
      this.klaxon = 0.9 + (s.hull / HULL_MAX) * 4;
      this.sound.warning();
    }
    const slip = this.counterSlip > 0 && this.counterSlip < 6 ? Math.floor((6 - this.counterSlip) * 3) : 0;

    const markers: Marker[] = this.navs.map((n, i) => ({ name: n.name, pos: n.pos, kind: 'nav' as const, selected: i === this.nav }));
    // Mission and signal markers replace the plain nav marker at the same spot.
    for (const m of this.career.markers()) {
      const i = markers.findIndex((o) => o.pos.equals(m.pos));
      if (i >= 0) markers[i] = { ...m, name: markers[i].name, selected: markers[i].selected };
      else markers.push(m);
    }
    for (const n of this.npcs) {
      if (!n.name || n.body.pos.distanceTo(b.pos) > 5000) continue;
      markers.push({ name: n.name, pos: n.body.pos, kind: n.team === 'pirate' ? 'hostile' : n.team === 'civil' ? 'civil' : 'unknown', selected: n === this.target });
    }
    const t = this.target;
    this.hud.draw({
      system: this.world.def.name,
      callsign: this.pilot.callsign,
      jumps: this.pilot.jumps.length + slip,
      credits: this.pilot.credits,
      speed,
      mode: this.mode === 'lane' ? 'Lane' : b.cruise === 'on' ? 'Cruise' : b.cruise === 'charging' ? 'Cruise charging' : b.drift ? 'Drift' : this.autopilot ? 'Autopilot' : boost ? 'Afterburner' : '',
      throttle: b.throttle,
      hull: s.hull / HULL_MAX,
      shield: s.shield / s.shieldMax,
      energy: this.energy,
      markers,
      target: t ? { hull: t.hull / t.hullMax, shield: t.shieldMax ? t.shield / t.shieldMax : 0 } : null,
      leadPoint,
      mouseFlight: this.mouseFlight && !this.autopilot,
      aiming: !!leadPoint,
      missiles: { count: missilesOf(this.pilot), lock: this.lockOn ? Math.min(1, this.lockT / LOCK_TIME) : 0, flares: this.flares, incoming: this.missiles.incoming(s).length > 0 },
      objectives: this.career.objectives(),
    }, this.camera, b.pos, this.input.x, this.input.y);
  }

  /** Feeds the engine synth, places the ears, and gives nearby ships their engine voices. */
  private engineSound(boost: boolean, speed: number, alive: boolean): void {
    const b = this.player.body, cam = this.camera;
    const lane = this.mode === 'lane';
    if (boost && !this.wasBoosting) this.sound.ignite();
    if (b.cruise === 'on' && !this.wasCruising) this.sound.engage();
    this.wasBoosting = boost;
    this.wasCruising = b.cruise === 'on';
    const turn = Math.min(1, (Math.abs(b.ang.x) + Math.abs(b.ang.y)) / b.stats.turn * 0.6 + Math.abs(this.input.axis('KeyA', 'KeyD')) * 0.7);
    this.sound.flight({
      throttle: lane ? 1 : b.throttle,
      speed: speed / b.stats.speed,
      boost: boost || lane,
      cruise: lane ? 'on' : b.cruise,
      charge: b.cruise === 'charging' ? b.cruiseT / CRUISE_CHARGE : 0,
      turn: this.mode === 'flying' ? turn : 0,
      drift: b.drift,
      alive,
    });
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    this.sound.listen(cam.position, fwd, up);
    const near = this.npcs
      .filter((n) => n.mesh.visible && n.body.pos.distanceToSquared(b.pos) < 2500 * 2500)
      .sort((m, n) => m.body.pos.distanceToSquared(b.pos) - n.body.pos.distanceToSquared(b.pos))
      .map((n) => ({ id: n, voice: n.voice, pos: n.body.pos, vel: n.body.vel, throttle: n.body.throttle, boost: n.body.vel.length() > n.body.stats.speed * 1.2 }));
    this.sound.traffic(near, cam.position, b.vel);
  }

  /** Ribbons behind every ship close enough to see them, brighter on the burner. */
  private updateTrails(dt: number): void {
    const cam = this.camera.position, seen = new Set<Ship>();
    const ships: Ship[] = this.mode === 'dead' ? [...this.npcs] : [this.player, ...this.npcs];
    for (const s of ships) {
      if (!s.mesh.visible && s !== this.player) continue;
      if (s.body.pos.distanceToSquared(cam) > 4000 * 4000) continue;
      seen.add(s);
      let t = this.trails.get(s);
      if (!t) {
        const engines = (s.mesh.userData.engines ?? []) as THREE.Sprite[];
        const color = engines[0]?.material.color.clone().multiplyScalar(0.5) ?? new THREE.Color('#9fd0ff');
        t = new Trail(color, s.radius * 0.16 * (engines.length > 1 ? 1.4 : 1));
        t.mesh.userData.stern = engines.length
          ? engines.reduce((a, e) => a.add(e.position), new THREE.Vector3()).multiplyScalar(1 / engines.length)
          : new THREE.Vector3(0, 0, s.radius * 0.6);
        this.trails.set(s, t);
        this.world.scene.add(t.mesh);
      }
      const k = s.body.vel.length() / s.body.stats.speed;
      // Faint at cruising speed, bright on the burner; nothing when idling or in your own cockpit.
      const power = s === this.player && this.cockpit ? 0 : THREE.MathUtils.clamp((k - 0.55) * 0.55, 0, 0.8);
      const head = s.mesh.localToWorld((t.mesh.userData.stern as THREE.Vector3).clone());
      if (head.distanceTo(t.mesh.userData.last ?? head) > 400) t.reset();
      t.mesh.userData.last = head.clone();
      t.update(dt, head, cam, power);
    }
    for (const [s, t] of this.trails) {
      if (seen.has(s)) continue;
      t.dispose();
      this.trails.delete(s);
    }
  }

  private updateCamera(dt: number): void {
    const b = this.player.body, cam = this.camera;
    const inside = this.cockpit && this.mode !== 'dead';
    this.canopy.hidden = !inside;
    this.player.mesh.traverse((o) => o.layers.set(inside ? 1 : 0));
    if (inside) {
      // Eyes in the pilot's seat: the view follows the ship tightly, with a little head sway under g.
      this.camQuat.slerp(b.quat, 1 - Math.exp(-16 * dt));
      const sway = new THREE.Vector3(-b.ang.y * 0.12, -b.ang.x * 0.08, 0);
      cam.position.set(...this.hullDef.cockpit).add(sway).applyQuaternion(this.camQuat).add(b.pos);
      cam.quaternion.copy(this.camQuat);
      if (this.hurt > 0.05) cam.position.add(new THREE.Vector3().randomDirection().multiplyScalar(this.hurt * 0.12));
      this.kick = Math.max(0, this.kick - dt * 6);
      if (this.kick > 0) cam.position.add(new THREE.Vector3(0, 0, this.kick * 0.15).applyQuaternion(this.camQuat));
      const rush = THREE.MathUtils.clamp(b.vel.length() / 420, 0, 1);
      const fov = 72 + rush * 6 + (this.mode === 'lane' ? 14 : 0);
      cam.fov += (fov - cam.fov) * (1 - Math.exp(-3 * dt));
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      return;
    }
    const rush = THREE.MathUtils.clamp(b.vel.length() / 420, 0, 1), lane = this.mode === 'lane' ? 1 : 0;
    this.camQuat.slerp(b.quat, 1 - Math.exp(-5.5 * dt));
    const back = this.hullDef.camera;
    cam.position.set(0, back * 0.24, back + rush * 5).applyQuaternion(this.camQuat).add(b.pos);
    cam.quaternion.copy(this.camQuat);
    if (this.hurt > 0.05) cam.position.add(new THREE.Vector3().randomDirection().multiplyScalar(this.hurt * 0.35));
    this.kick = Math.max(0, this.kick - dt * 6);
    if (this.kick > 0) cam.position.add(new THREE.Vector3(0, 0, this.kick * 0.6).applyQuaternion(this.camQuat));
    const fov = 62 + rush * 8 + lane * 16;
    cam.fov += (fov - cam.fov) * (1 - Math.exp(-3 * dt));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
}
