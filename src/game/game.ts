import { quality } from './render/quality';
import { distantContact } from './render/assembly';
import * as THREE from 'three';
import { FACTIONS } from '../sim/factions';
import { hullOf, shotDamage, type HullDef } from '../sim/hulls';
import { GUN_DAMAGE, HULL_MAX, newPilot, recordJump, SHIELD_MAX, shieldMax, type Pilot, missilesOf } from '../sim/pilot';
import {
  ACTS, arrivalWhisper, choiceHere, shown, storyBeat, storyAgain, storyDone, currentMission, currentObjective, fill, journal, objectiveGate, objectiveSpot, objectiveStation, objectiveSystem,
  flightObjective, objectiveText, storyChoose, storyEvent, storyOf, storySoFar, storyTalk, waveSize, attackersDue, storyGauge, type Line, type Note,
} from '../sim/campaign';
import { danger } from '../sim/regions';
import { routeGate, visitedSystems } from '../sim/route';
import { HAZARD_HULL_FLOOR, HAZARD_INFO, HAZARD_RATES, hazardAt } from '../sim/hazards';
import { trafficCount, trafficRoutes } from '../sim/traffic';
import { rumorsAt, type Rumor } from '../sim/rumors';
import { Checkpoints } from '../sim/save';
import { afterJump, closeCopy, crowdLine, crowdSize, dockLog, dread, gatePrompt, echoGap, echoLine, hailLine, returnLine, pastSelf, seepOf, skewLine, strayCargo, takeArmed, wrongClearance, wrongRumor, type Wrong } from '../sim/seepage';
import { gateAwake, usableGates } from '../sim/discovery';
import { gatesFrom, HIDDEN_GATES, type HiddenGate } from '../sim/hidden';
import { findStation, START_STATION, SYSTEMS } from '../sim/systems';
import { notePrices } from '../sim/trade';
import type { GateDef, StationDef } from '../sim/types';
import { Sound, type GunKind } from './audio';
import { CareerControl } from './career';
import { h } from './elements';
import { BOLTS, MISSILE_DAMAGE, Missiles, Follower, Hauler, Passerby, Pirate, Ship, Shots, SHOT_SPEED, Sparks, Witness, type Npc } from './combat';
import { DockingScene, SceneFrame, sceneLength, stance, type SceneKind } from './docking';
import { Afterburner, CRUISE_CHARGE, IDLE, lead, type Controls } from './flight';
import { localRoutes, type Nav } from './destinations';
import { crossedFreeRing, crossedRing, fastestLane, followCourse, laneProgress, LANE_SPEED, plotCourse, remaining, type Course } from './navigation';
import { JUMP_SECONDS } from './jump-sound';
import { TouchDeck } from './touch';
import { Hud, distanceText, type Marker } from './hud';
import { Cockpit } from './cockpit';
import { Trail } from './trails';
import { TrialRecords, TrialRun, type TrialCourse } from './trials';
import { TrialReadout } from './trial-ui';
import { TrialRings } from './render/trial-rings';
import { Input, steeringCurve } from './input';
import { reduceFlicker, tunnelGlimpse } from './comfort';
import { Post, Tunnel } from './post';
import { Photo } from './photo';
import { loadOptions, storeOptions } from './preferences';
import { buildShip } from './ships';
import { flyby } from './showcase';
import { dispose } from './ships';
import { starChart, type ChartOptions } from './starchart-ui';
import { SystemCard } from './system-card';
import { Ui } from './ui';
import { StoryProps } from './story-props';
import { v3, World, type Lane } from './world';

type Mode = 'title' | 'docked' | 'flying' | 'lane' | 'transit' | 'dead' | 'cutscene';
interface Use { label: string; go: () => void }

/** Flares per sortie; the station restocks them free when you dock. */
const FLARES = 6;
const LOCK_TIME = 1.1;
const LOCK_RANGE = 2200;
const LOCK_CONE = 0.42;
const GUN_SOUND: Record<number, GunKind> = { 1: 'tack', 2: 'longnail', 3: 'sawtooth' };
const GIMBAL = 0.55;
const RESPAWN = 100;
/** How far from the station a launch scene hands over the helm: past the hangar and its guide lights. */
const LAUNCH_RANGE = 470;

export class Game {
  private renderer: THREE.WebGLRenderer;
  private camera = new THREE.PerspectiveCamera(62, 1, 0.5, 400000);
  private camQuat = new THREE.Quaternion();
  private post: Post;
  private tunnel = new Tunnel();
  private input: Input;
  private hud: Hud;
  private deck: TouchDeck;
  private cockpit = false;
  private canopy: Cockpit | null = null;
  private trails = new Map<Ship, Trail>();
  private ui: Ui;
  private options = loadOptions();
  private card: SystemCard;
  private sound = new Sound();
  private canvas: HTMLCanvasElement;

  private mode: Mode = 'title';
  private paused = false;
  private records = new TrialRecords();
  private trial: { run: TrialRun; best?: number[]; readout: TrialReadout; rings: TrialRings; prior: { cockpit: boolean; mouse: boolean } } | null = null;
  private photo: Photo | null = null;
  private time = 0;
  private last = 0;
  private redraw = true;
  private wideDock = false;
  private combatUntil = 0;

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
  private course: Course | null = null;
  private get autopilot() { return this.course !== null; }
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
  private burner = new Afterburner();
  private readonly flightStart = new THREE.Vector3();
  private klaxon = 0;
  private kick = 0;
  private builtPaint = '';
  private orbit = new THREE.Vector3();
  private flash = 0;
  private hurt = 0;
  private deadT = 0;
  private laneRide: { lane: Lane; s: number; sign: number; speed: number; ambush: number } | null = null;
  private transit: { gate: GateDef; t: number; length: number; wrong: Wrong | null; knocks: number; seep: number } | null = null;
  /** The docking or launch scene on screen, and what happens once it ends. */
  private cutscene: { scene: DockingScene; then: () => void } | null = null;
  private sceneFrame: SceneFrame;
  /** Scenes already played in full this session. */
  private watched = new Set<string>();
  private counterSlip = 0;
  /** Returned copies still flying, and which jump each one is. */
  private copies = new Map<Npc, number>();
  /** Seconds until the gates play something back, once dread is high enough. */
  private echoT = 0;
  /** Story: the objective's nav entry, which fight has been spawned, and what to say after a jump. */
  private storyNav: Nav | null = null;
  private storyLine = '';
  private storyKey = '';
  private storyAfterJump: Note[] = [];
  /** The escort, tail target, pickups or hold circle the current step has put out. */
  private props = new StoryProps();
  /** Ships the story sent at you this step, and how many waves of a hold or escort have come. */
  private storyFoes = new Set<Npc>();
  private foeStep = '';
  private foeWaves = 0;
  /** Story radio lines waiting their turn, so a conversation plays out instead of arriving all at once. */
  private radio: Line[] = [];
  private radioWait = 0;
  /** Fallback checkpoint for browsers with storage disabled. */
  private checkpoints = new Checkpoints();
  private arrivalStart = 0;
  /** A brief shiver on the lens when the open channel speaks. */
  private storyFx = 0;
  /** When we last came out of a gate, so an act card waits for the system card to clear. */
  private arrivedAt = -99;
  private restoring: HTMLDialogElement | null = null;

  constructor(canvas: HTMLCanvasElement, private uiRoot: HTMLElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.post = new Post(this.renderer, this.camera);
    this.input = new Input(canvas);
    this.input.onKey = (k) => this.key(k);
    this.hud = new Hud(uiRoot);
    this.deck = new TouchDeck(uiRoot, this.input);
    const apply = () => {
      const o = this.options;
      const touch = o.controls === 'touch' || (o.controls === 'auto' && (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0));
      uiRoot.classList.toggle('touch', touch);
      uiRoot.classList.toggle('swap-helm', o.swapHelm);
      this.input.touch = touch;
      if (this.world) this.world.scene.userData.calm = this.calm;
      this.sound.mix(o.volume, o.muted, o.music);
    };
    apply();
    this.ui = new Ui(uiRoot, this.options, () => { apply(); storeOptions(this.options); });
    this.card = new SystemCard(uiRoot);
    this.sceneFrame = new SceneFrame(uiRoot, () => this.cutscene?.scene.skip());
    this.career = new CareerControl({
      hud: this.hud, sound: this.sound, pilot: () => this.pilot, addNpc: n => this.addNpc(n),
      gateWoken: g => this.gateWoken(g),
      salvage: () => { this.storyLine = flightObjective(this.pilot, this.world.def.id); },
    });
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.input.release();
        if (this.mode === 'flying' || this.mode === 'lane') this.pause();
        this.sound.suspend();
      } else {
        this.last = performance.now();
        if (!this.paused) this.sound.wake();
      }
    });
    addEventListener('blur', () => { if (this.mode === 'flying' || this.mode === 'lane') this.pause(); });
    canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      if (this.restoring) return;
      this.input.release();
      if (this.mode === 'flying' || this.mode === 'lane') this.pause();
      this.sound.suspend();
      const notice = this.restoring = h('dialog', { className: 'sheet restoring', ariaLabel: 'Restoring graphics' },
        h('div', { className: 'sheet-body' },
          h('h2', {}, 'Restoring graphics…'),
          h('p', {}, 'Flight is suspended while your browser recovers the display.'),
          this.checkpoints.persisted ? h('button', { onclick: () => location.reload() }, 'Restart from last save') : null));
      notice.oncancel = e => e.preventDefault();
      document.body.append(notice);
      notice.showModal();
      this.world.releaseGraphics();
      this.post.releaseGraphics();
      dispose(this.tunnel.scene);
    });
    canvas.addEventListener('webglcontextrestored', () => this.restoreGraphics());
    this.resize();
  }

  private restoreGraphics() {
    if (!this.restoring) return;
    // Three has reinstated the context. Draw fresh procedural maps before
    // exposing the frame, including the destination sky if paused in a jump.
    this.renderer.resetState();
    this.world.restoreGraphics();
    if (this.transit) this.tunnel.mat.uniforms.sky.value = this.world.skyTexture;
    this.restoring.close();
    this.restoring.remove();
    this.restoring = null;
    this.resize();
    this.world.update(this.time, this.camera.position);
    this.last = performance.now();
    if (!this.paused && !document.hidden) this.sound.wake();
  }

  start(): void {
    this.toTitle();
    this.renderer.setAnimationLoop((ms) => {
      if (this.restoring || document.hidden || (this.paused && !this.redraw)) return;
      const elapsed = ms - this.last;
      // Hold covered backdrops, but leave the station radio and pending
      // map bakes running. Always redraw after a resize or mode change.
      const held = !this.redraw && ((this.mode === 'docked' && !this.wideDock) ||
        (this.mode === 'title' && !!this.uiRoot.querySelector('dialog[open]')));
      if (elapsed <= 0 || (!this.redraw && (this.mode === 'title' || this.mode === 'docked') && elapsed < (held ? 80 : 32))) return;
      this.last = ms;
      this.redraw = false;
      this.frame(Math.min(.1, elapsed / 1000), held);
    });
  }

  private get calm() { return reduceFlicker || this.options.calm; }

  private resize(): void {
    this.input.release();
    this.redraw = true;
    if (this.restoring) return;
    const w = Math.max(1,innerWidth), h = Math.max(1,innerHeight);
    this.wideDock = w >= 1060 && h > 510; // station.css
    const pixels = { low: 1_600_000, medium: 2_600_000, high: 6_400_000 }[quality().tier];
    const ratio = Math.min(devicePixelRatio, quality().pixelRatio, Math.sqrt(pixels / (w*h)));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setDrawingBufferSize(w, h, ratio);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.post.resize(innerWidth, innerHeight);
    this.hud.resize();
    this.tunnel.mat.uniforms.aspect.value = this.camera.aspect;
  }

  private setMode(m: Mode): void {
    this.mode = m;
    if (m !== 'cutscene') this.endCutscene();
    if (m !== 'flying') this.combatUntil = 0;
    this.redraw = true;
    this.world.scene.userData.menu = m === 'title' || m === 'docked';
    this.uiRoot.dataset.mode = m;
    this.uiRoot.classList.toggle('paused', this.paused);
    this.input.active = !this.paused && (m === 'flying' || m === 'lane');
    this.input.release();
    this.use = null;
    if (m !== 'flying' && m !== 'lane' && this.canopy) this.canopy.frame.visible = false;
    this.canvas.classList.toggle('flying', !['title', 'docked', 'cutscene'].includes(m));
  }

  // ---------------------------------------------------------------- title, saving, pausing

  private toTitle(): void {
    this.paused = false;
    if (this.trial) {
      this.cockpit = this.trial.prior.cockpit;
      this.mouseFlight = this.trial.prior.mouse;
      this.sound.interior(this.cockpit);
      this.trial.readout.el.remove();
      this.uiRoot.classList.remove('in-trial');
      this.trial = null;
    }
    const saved = this.checkpoints.load();
    this.pilot = saved ?? newPilot('', '#e0762f', 1);
    this.enterSystem('halden', true);
    this.player.mesh.visible = false;
    this.setMode('title');
    this.plotted = null;
    this.radio.length = this.hud.heard.length = 0;
    this.storyFx = this.radioWait = this.counterSlip = 0;
    this.flash = this.hurt = 0;
    this.sighted.clear();
    this.card.hide();
    this.sound.gate(0, 0);
    this.sound.ambience(0, 0);
    this.hud.reset();
    const begin = (p: Pilot) => {
      this.sound.start();
      this.pilot = p;
      const home = findStation(p.lastStation)!;
      this.enterSystem(home.system.id);
      this.dock(home.station, true);
    };
    this.ui.title(saved, () => begin(saved!),
      (name, paint) => begin(newPilot(name, paint, crypto.getRandomValues(new Int32Array(1))[0])),
      begin,
      (paint) => {
        const hull = hullOf(paint ? 'wren' : saved?.ship);
        if (this.hullDef !== hull) {
          dispose(this.player.mesh);
          this.hullDef = hull;
          this.player.mesh = buildShip(hull.model, paint ?? saved!.paint);
          this.player.radius = hull.radius;
          this.world.scene.add(this.player.mesh);
        }
        this.player.mesh.userData.paint.set(paint ?? saved!.paint);
      }, () => this.chooseTrial());
  }

  private save(): void {
    if (!this.trial) this.checkpoints.save(this.pilot);
  }

  private pause(): void {
    if (this.paused) return;
    this.freeze();
    if (this.trial) {
      this.ui.trialPause(this.trial.run, this.trial.best, () => this.resume(), () => this.retryTrial(),
        () => this.chooseTrial(), () => this.toTitle());
      return;
    }
    this.ui.pause(() => this.resume(), () => this.toTitle(), () => this.openPhoto(), {
      pilot: this.pilot, system: this.world.def.id,
      objective: objectiveText(this.pilot, this.world.def.id), heard: this.hud.recent, jobs: this.career.objectives(),
    });
  }

  private resume(): void {
    this.paused = false;
    this.last = performance.now();
    this.sound.wake();
    this.ui.close();
    this.setMode(this.mode);
  }

  // ---------------------------------------------------------------- time trials

  private chooseTrial() {
    this.ui.courses(this.records, course => this.beginTrial(course));
  }

  private beginTrial(course: TrialCourse) {
    this.sound.start();
    const prior = this.trial?.prior ?? { cockpit: this.cockpit, mouse: this.mouseFlight };
    this.trial?.readout.el.remove();
    this.pilot = newPilot('Trial', this.pilot.paint, 1);
    this.pilot.ship = course.ship;
    this.enterSystem(course.system, true);
    const readout = new TrialReadout();
    this.trial = { run: new TrialRun(course), readout, rings: new TrialRings(this.world.scene, course.radius), prior };
    this.uiRoot.append(readout.el);
    this.uiRoot.classList.add('in-trial');
    this.retryTrial();
  }

  private retryTrial() {
    const trial = this.trial!;
    trial.run.reset();
    trial.best = this.records.best(trial.run.course);
    this.ui.close();
    this.paused = false;
    this.setMode('flying');
    this.hud.reset();
    this.mouseFlight = true;
    this.flash = this.hurt = this.kick = 0;
    this.energy = 1;
    this.sound.park(0);
    this.sound.wake();
    this.player.mesh.visible = true;
    this.lineUp();
    this.last = performance.now();
  }

  private lineUp() {
    const run = this.trial!.run, b = this.player.body;
    this.trails.get(this.player)?.dispose();
    this.trails.delete(this.player);
    const last = run.route.rings[run.splits.length - 1];
    b.pos.copy(last?.pos ?? run.route.launch);
    const forward = new THREE.Vector3().subVectors(run.next.pos, b.pos).normalize();
    b.face(forward);
    b.vel.copy(forward).multiplyScalar(b.stats.speed);
    b.throttle = 1;
    b.dropCruise();
    b.drift = false;
    this.camQuat.copy(b.quat);
    this.camera.fov = this.cockpit ? 72 : 62;
    this.player.syncMesh(0);
    this.updateCamera(0);
    this.input.release();
  }

  private flyTrial(dt: number, boost: boolean, present: boolean) {
    const { run, rings, best, readout } = this.trial!;
    const b = this.player.body;
    if (run.step(this.flightStart, b.pos, dt)) {
      this.sound.checkpoint(run.course.system, run.splits.length - 1, run.finished);
      if (run.finished) {
        this.records.finish(run);
        rings.update(run, this.time, this.calm);
        return this.pause();
      }
    }
    // A missed ring can be flown back through. Recover lost pilots before
    // they reach the planet, keeping the clock running and the last split.
    if (b.pos.distanceToSquared(run.next.pos) > 1200 ** 2) {
      this.lineUp();
      this.hud.say('Off course. Returned to the last ring.');
    }
    this.updateTrails(dt);
    if (!present) return;
    rings.update(run, this.time, this.calm);
    const speed = b.vel.length();
    this.engineSound(boost, speed, true, 0);
    if (this.input.touch) this.deck.helm(b.throttle, b.drift, this.cockpit);
    readout.update(run, best, speed, this.energy, boost, this.burner.charging);
    this.hud.draw({
      touch: this.input.touch, cockpit: this.cockpit, calm: this.calm, mouseFlight: this.mouseFlight,
      markers: [{ name: '', pos: run.next.pos, kind: 'nav', selected: true }], leadPoint: null, aiming: false,
    }, this.camera, b.pos, this.input.x, this.input.y);
  }

  private openPhoto() {
    if (this.photo) return;
    const docked = this.mode === 'docked';
    const original = this.camera.clone(), ship = this.player.mesh;
    const trail = this.trails.get(this.player)?.mesh;
    const visible = trail?.visible;
    const lens = this.post.lens.uniforms;
    const effects = [lens.flash.value, lens.hurt.value, lens.wrong.value];
    lens.flash.value = lens.hurt.value = lens.wrong.value = 0;
    this.camera.layers.enable(1);
    if (this.canopy) this.canopy.frame.visible = false;
    this.world.scene.userData.menu = true;
    this.uiRoot.classList.add('framing');
    this.sound.score(this.world.def.id, 'silent');
    this.paused = true;
    this.redraw = true;
    this.photo = new Photo({
      system: this.world.def.name,
      subject: docked ? findStation(this.pilot.lastStation)!.station.name : this.hullDef.name,
      center: docked ? this.orbit : this.player.body.pos,
      distance: docked ? 800 : this.hullDef.camera * 1.48,
      orientation: docked ? new THREE.Quaternion() : this.player.body.quat,
      ship: !docked,
      redraw: () => { this.redraw = true; },
      showShip: enabled => {
        ship.visible = enabled;
        if (trail) trail.visible = enabled && !!visible;
      },
      capture: done => {
        // Read the WebGL buffer in the same tick as the draw. No need to
        // preserve every frame, and DOM controls never appear in the PNG.
        this.drawPhoto();
        this.canvas.toBlob(done, 'image/png');
      },
      close: () => {
        this.photo = null;
        this.uiRoot.classList.remove('framing');
        this.paused = !docked;
        this.world.scene.userData.menu = docked;
        this.camera.copy(original);
        if (this.canopy) this.canopy.frame.visible = !docked && this.cockpit;
        ship.visible = !docked;
        if (trail) trail.visible = !!visible;
        [lens.flash.value, lens.hurt.value, lens.wrong.value] = effects;
        this.resize();
        this.last = performance.now();
        this.world.update(this.time, this.camera.position, docked ? undefined : this.player.body.vel);
      },
    });
  }

  private drawPhoto() {
    this.photo!.compose(this.camera);
    this.world.update(this.time, this.camera.position);
    this.post.draw(this.world.scene);
  }

  private key(k: string): void {
    if (k === 'KeyM') {
      this.ui.mute();
      if (!this.ui.open) this.hud.say(this.options.muted ? 'Sound off' : 'Sound on');
    }
    if (this.trial && k === 'KeyR') return this.retryTrial();
    if (this.trial?.run.finished) return;
    if (this.paused) {
      if (k === 'KeyP' || k === 'Escape' || k === 'KeyH' || k === 'KeyJ' || k === 'KeyL') this.resume();
      return;
    }
    if (this.cutscene && ['KeyF', 'Space', 'Enter', 'Escape'].includes(k)) return this.cutscene.scene.skip();
    if (this.mode !== 'flying' && this.mode !== 'lane') return;
    if (k === 'KeyP' || k === 'Escape' || k === 'KeyH') return this.pause();
    if (this.trial && !['KeyB', 'Space', 'KeyZ'].includes(k)) return;
    if (k === 'KeyJ') return this.openChart();
    if (k === 'KeyL') return this.openNav();
    if (k === 'KeyN') {
      this.disengage();
      // Jobs, routes and the campaign may share a station or gate.
      const stops = this.stops();
      const here = stops.findIndex(n => n.pos.equals(this.navs[this.nav].pos));
      this.nav = this.navs.indexOf(stops[(here + 1) % stops.length]);
      this.sound.click();
    }
    if (k === 'KeyT') this.nextTarget();
    if (k === 'KeyB') {
      this.cockpit = !this.cockpit;
      this.sound.interior(this.cockpit);
      this.hud.say(this.cockpit ? 'Cockpit view' : 'Chase view');
    }
    if (this.mode === 'flying' && (k === 'MouseRight' || k === 'KeyR')) {
      this.disengage();
      this.fireMissile();
    }
    if (this.mode === 'flying' && k === 'KeyX') this.dropFlares();
    if (this.mode === 'lane') {
      if (k === 'KeyF') this.leaveLane();
      return;
    }
    const b = this.player.body;
    if (k === 'KeyF') return this.findUse()?.go();
    if (!this.trial && this.career.key(k, b.pos)) return;
    if (k === 'KeyC') {
      const manual = b.cruise === 'off';
      this.disengage();
      if (manual || b.cruise !== 'off') b.toggleCruise();
    }
    if (k === 'KeyZ') {
      this.disengage();
      b.drift = !b.drift;
      if (b.drift) b.dropCruise();
    }
    if (k === 'KeyG') {
      if (this.autopilot) {
        this.disengage();
        this.hud.say('Autopilot off');
      } else this.engage();
    }
    if (k === 'Space') {
      this.mouseFlight = !this.mouseFlight;
      this.hud.say(this.mouseFlight ? 'Mouse steering on' : 'Mouse steering off');
    }
  }

  // ---------------------------------------------------------------- systems, docking, gates

  private enterSystem(id: string, backdrop = false): void {
    this.disengage();
    this.laneRide = null;
    this.world?.dispose();
    this.canopy = null;
    this.npcs = [];
    // The old system's story ships went with it; a hold or escort sends its waves again.
    this.storyFoes.clear();
    this.foeStep = '';
    for (const t of this.trails.values()) t.dispose();
    this.trails.clear();
    this.copies.clear();
    this.target = null;
    this.shots.clear();
    this.missiles.clear();
    const def = SYSTEMS[id];
    this.world = new World(this.renderer, def, backdrop, HIDDEN_GATES.filter(g => g.host === id).map(gate => ({ gate, awake: gateAwake(this.pilot, gate) })));
    this.world.scene.userData.calm = this.calm;
    this.lockOn = null;
    this.lockT = this.cool = this.missileCool = 0;
    this.inHazard = null;

    this.makePlayer();
    const s = this.player;
    s.hull = this.pilot.hull;
    s.shield = s.shieldMax;
    // World.dispose empties the old scene, so shared effects must be re-created with the new one.
    this.shots = new Shots();
    this.sparks = new Sparks();
    this.missiles = new Missiles();
    this.world.scene.add(s.mesh, this.shots.mesh, this.sparks.group, this.missiles.group);

    if (backdrop) return;
    this.zones = def.pirates.map((z) => ({ pos: v3(z.pos), count: z.count, wait: 0 }));
    for (const z of this.zones) this.fillZone(z);
    // Lane haulers, except in systems nobody trades with.
    if ((def.traffic ?? 0.5) > 0) for (const l of this.world.lanes) {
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
    this.listGates();
    this.baseNavs = [
      ...def.stations.map((o) => ({ name: o.name, pos: v3(o.pos), kind: 'Station' as const })),
      ...def.planets.map(p => ({ name: p.name, pos: v3(p.pos), radius: p.radius, kind: 'Planet' as const })),
      ...(def.landmarks ?? []).map((l) => ({ name: l.name, pos: v3(l.pos), kind: 'Landmark' as const })),
      ...this.world.lanes.flatMap((l) => [
        { name: `${l.def.name}, near end`, pos: l.from, kind: 'Lane' as const },
        { name: `${l.def.name}, far end`, pos: l.to, kind: 'Lane' as const },
      ]),
    ];
    this.career.enterSystem(this.world);
    this.navs = [...this.localNavs(), ...this.career.navs()];
    this.nav = 0;
    this.storyNav = null;
    this.storyKey = '';
    this.syncStory();
    this.markRoute();
  }

  private listGates(): void {
    this.gateNavs = new Map(usableGates(this.pilot, this.world.def.id).map((g) => [{ name: g.name, pos: v3(g.pos), kind: 'Gate' as const }, g]));
  }

  private localNavs(): Nav[] {
    return [...this.baseNavs, ...this.gateNavs.keys()];
  }

  /** A sleeping gate has been scanned: light it, and list it with the others. */
  private gateWoken(gate: HiddenGate): void {
    this.world.wakeGate(gate.id);
    this.listGates();
    this.refreshNavs();
    const at = v3(gate.pos);
    this.nav = Math.max(0, this.navs.findIndex(n => n.pos.equals(at)));
    this.arrivedAt = this.time;
    this.hud.banner('Unlisted gate', gate.name);
    this.sting('knock');
    this.save();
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

  private preferredNav(arrival?: GateDef): Nav | null {
    const pinned = this.navs.find(n => n.job && n.job === this.pilot.career?.tracked);
    // Keep the story accessible on detours without directing pilots straight
    // back through the gate they just chose to cross.
    const back = arrival && this.storyNav?.pos.equals(v3(arrival.pos));
    return this.markRoute() ?? pinned ?? (back ? null : this.storyNav);
  }

  private stops(): Nav[] {
    const stops = new Map<string, Nav>();
    for (const n of this.navs) {
      const key = n.pos.toArray().join(',');
      const current = stops.get(key);
      if (current?.name.startsWith('▸') || (current?.job && current.job === this.pilot.career?.tracked)) continue;
      stops.set(key, n);
    }
    return [...stops.values()];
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
        this.disengage();
        this.plotted = to;
        const nav = this.preferredNav();
        if (this.mode !== 'docked' && nav) this.nav = this.navs.indexOf(nav);
      },
    };
  }

  private openNav(): void {
    if (this.paused) return;
    this.freeze();
    const b = this.player.body, canFly = this.mode === 'flying';
    const options = localRoutes(this.navs, this.nav, this.storyNav, b.pos, this.world.lanes, b.stats.cruise, canFly);
    this.ui.navigation(this.world.def.name, options, canFly, (i, fly) => {
      this.nav = i;
      this.disengage();
      this.sound.click();
      this.resume();
      if (fly) this.key('KeyG');
    }, () => this.resume());
  }

  private freeze(): void {
    this.paused = true;
    this.input.active = false;
    this.input.release();
    this.uiRoot.classList.add('paused');
    this.canvas.classList.remove('flying');
    this.sound.ambience(0, 0);
    this.sound.score(this.world.def.id, 'silent');
    this.sound.gate(0, 0);
  }

  private openChart(): void {
    if (this.paused) return;
    this.freeze();
    this.ui.starchart(starChart(this.chartOptions()), () => this.resume());
  }

  /** Mission targets and scanner signals come and go; keep the selected destination if it is still there. */
  private refreshNavs(): void {
    const was = this.navs[this.nav];
    this.navs = [...this.localNavs(), ...this.career.navs(), ...(this.storyNav ? [this.storyNav] : [])];
    const i = was ? this.navs.findIndex(n => was.job ? n.job === was.job : n.pos.equals(was.pos) && n.name === was.name) : -1;
    if (i >= 0) {
      this.nav = i;
      if (!was.pos.equals(this.navs[i].pos)) this.disengage();
    } else {
      const next = this.preferredNav();
      this.nav = next ? this.navs.indexOf(next) : 0;
      this.disengage();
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
    distantContact(n.mesh, n.radius, n.team === 'pirate');
    n.syncMesh(0);
    this.npcs.push(n);
    this.world.scene.add(n.mesh);
  }

  private fillZone(z: { pos: THREE.Vector3; count: number }): void {
    for (let i = 0; i < z.count; i++) {
      this.addNpc(new Pirate(z.pos, z.pos.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(500))));
    }
  }

  /** The pilot asked to dock. Everything that docking changes waits until the ship is on the pad. */
  private approach(st: StationDef): void {
    this.disengage();
    this.arrivalStart = this.hud.sequence;
    this.clearance(st);
    if (!this.playScene('dock', st, () => this.dock(st, false, undefined, true))) {
      this.sound.clamp();
      this.dock(st, false, undefined, true);
    }
  }

  private clearance(st: StationDef): void {
    const p = this.pilot;
    this.hud.say(takeArmed(p, 'dock') ? wrongClearance(p, st.name) : `${st.name}: ${p.callsign}, cleared for bay ${1 + Math.floor(Math.random() * 12)}.`);
    this.sound.comm();
  }

  /** `landed` when a scene, or the lack of one, has already covered the clearance and the clamps. */
  private dock(st: StationDef, quiet = false, notice?: string, landed = false): void {
    if (!landed) this.arrivalStart = this.hud.sequence;
    if (notice) this.hud.say(notice, 'warn');
    if (this.world.backdrop) this.enterSystem(this.world.def.id);
    const p = this.pilot;
    if (!quiet && !landed) this.clearance(st);
    const rumors = [...rumorsAt(st.id)];
    if (!quiet && takeArmed(p, 'bar')) rumors.unshift(wrongRumor(p));
    const log = quiet ? null : dockLog(p);
    if (log) rumors.push(log);
    p.lastStation = st.id;
    p.hull = this.player.hull;
    notePrices(p, st);
    const story = [...storyEvent(p, { type: 'dock', station: st.id }), ...(quiet ? [] : storyBeat(p, 'dock', st.id))];
    if (!quiet) this.career.docked(st);
    rumors.unshift(...storyTalk(p, st.id));
    this.save();
    if (!quiet && !landed) this.sound.clamp();
    this.setMode('docked');
    this.sound.park(seepOf(p, this.world.def.id));
    this.disengage();
    this.orbit.copy(v3(st.pos));
    this.player.mesh.visible = false;
    for (const trail of this.trails.values()) trail.dispose();
    this.trails.clear();
    this.hud.clear();
    this.openStation(st, rumors, this.tellDocked(story));
  }

  private openStation(st: StationDef, rumors: Rumor[], scenes: { title: string; lines: { who: string; text: string }[] }[]): void {
    const p = this.pilot, m = currentMission(p);
    // A choice waiting here shows what leads up to it, then its buttons.
    const choice = choiceHere(p, st.id);
    const choices = choice?.options ?? [];
    if (choice?.lines.length) scenes = [...scenes, { title: choice.title, lines: choice.lines }];
    this.ui.station(st, p, rumors, {
      changed: () => this.save(), click: cue => this.sound.click(cue), launch: () => this.launch(st),
      chart: () => starChart(this.chartOptions()), quit: () => this.toTitle(), saved: () => this.checkpoints.persisted,
      photo: () => this.openPhoto(),
    }, {
      scenes,
      choices,
      choose: (id) => {
        const notes = storyChoose(p, st.id, id);
        this.save();
        this.sound.comm();
        this.openStation(st, rumors, [...scenes, ...this.tellDocked(notes)]);
      },
      mission: m ? `Act ${m.act}, ${ACTS[m.act]}: ${m.title}` : '',
      notices: this.hud.recent.filter(l => l.id > this.arrivalStart && !l.text.startsWith('Objective:') && !l.text.startsWith('New story mission:')).map(l => l.text),
      deliver: () => {
        const notes = storyEvent(p, { type: 'dock', station: st.id });
        this.save();
        this.openStation(st, rumors, [...scenes, ...this.tellDocked(notes)]);
      },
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
    this.hud.clearComms();
    this.career.launched(st);
    // Explicit routes and tracked work take priority over the campaign.
    const here = v3(st.pos);
    const mouth = this.world.lanes.flatMap((l) => [l.from, l.to]).sort((a, c) => a.distanceTo(here) - c.distanceTo(here))[0];
    this.refreshNavs();
    this.syncStory();
    const selected = this.preferredNav();
    this.nav = selected ? this.navs.indexOf(selected) : Math.max(0, this.navs.findIndex(n => n.pos === mouth));
    const goal = this.navs[this.nav];
    const first = fastestLane(here, goal, this.world.lanes, b.stats.cruise)?.entry ?? goal.pos;
    const dir = (first.equals(here) ? mouth ?? here.clone().add(new THREE.Vector3(0,0,-1)) : first).clone().sub(here).normalize();
    b.pos.copy(here).addScaledVector(dir, 330);
    b.face(dir);
    b.vel.copy(dir).multiplyScalar(40);
    b.throttle = 0.6;
    b.drift = false;
    b.dropCruise();
    s.mesh.visible = true;
    this.camQuat.copy(b.quat);
    this.hud.say(`${st.name}: Clear skies, ${this.pilot.callsign}.`);
    const away = () => {
      this.setMode('flying');
      const beat = storyBeat(this.pilot, 'launch', this.world.def.id);
      if (beat.length) this.tell(beat);
    };
    if (this.playScene('launch', st, away)) return;
    this.sound.clamp(true);
    away();
  }

  // ---------------------------------------------------------------- docking scenes

  /** Starts a docking or launch scene. False when the pilot has them turned off. */
  private playScene(kind: SceneKind, st: StationDef, then: () => void): boolean {
    const berth = this.world.berths.get(st.id), key = `${kind}:${st.id}`;
    const length = sceneLength(this.options.scenes, this.watched.has(key));
    if (!berth || !length) return false;
    if (length === 'full') this.watched.add(key);
    const s = this.player, b = s.body;
    this.setMode('cutscene');
    // Nothing can reach the ship from here on, so clear away whatever was already in the air.
    this.shots.clear();
    this.missiles.clear();
    for (const t of this.trails.values()) t.dispose();
    this.trails.clear();
    this.hud.clear();
    b.drift = false;
    b.dropCruise();
    b.ang.set(0, 0, 0);
    s.mesh.traverse(o => o.layers.set(0));
    let handover;
    if (kind === 'launch') {
      const forward = b.forward(), speed = b.stats.speed * b.throttle;
      b.pos.copy(v3(st.pos)).addScaledVector(forward, LAUNCH_RANGE);
      b.vel.copy(forward).multiplyScalar(speed);
      this.chase();
      handover = {
        pos: b.pos.clone(), quat: b.quat.clone(), speed,
        view: { pos: this.camera.position.clone(), quat: this.camera.quaternion.clone(), fov: this.chaseFov() },
      };
    }
    const scene = new DockingScene(berth, { kind, short: length === 'short', calm: this.calm, aspect: this.camera.aspect, handover, ...stance(s.mesh) });
    this.cutscene = { scene, then };
    this.sceneFrame.show(kind === 'dock' ? 'Docking' : 'Departing', st.name);
    return true;
  }

  private endCutscene(): void {
    if (!this.cutscene) return;
    this.cutscene.scene.close();
    this.cutscene = null;
    this.sceneFrame.lift();
  }

  private frameCutscene(dt: number): void {
    const { scene, then } = this.cutscene!, s = this.player, b = s.body, cam = this.camera;
    this.pilot.playSeconds += dt;
    for (const cue of scene.step(dt)) {
      if (cue === 'clamp') this.sound.clamp();
      if (cue === 'release') this.sound.clamp(true);
      if (cue === 'doors') this.sound.hangarDoors();
      if (cue === 'field') this.sound.whoosh(b.pos, .35);
      if (cue === 'vent') {
        this.sound.vent();
        for (let i = 0; i < 14; i++) {
          const a = i / 14 * Math.PI * 2, out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
          this.sparks.steam(b.pos.clone().addScaledVector(out, s.radius * .5).add(new THREE.Vector3(0, -3.5, 0)), out.multiplyScalar(9), 7);
        }
      }
    }
    const ship = scene.ship(), vel = scene.velocity();
    b.pos.copy(ship.pos);
    b.quat.copy(ship.quat);
    b.vel.copy(vel);
    s.syncMesh(dt);
    // Civilian traffic keeps to its rounds. Anyone with guns waits for the pilot to have the helm.
    for (const n of this.npcs) if (n instanceof Hauler) {
      n.think(dt);
      n.syncMesh(dt);
    }
    const view = scene.view();
    cam.position.copy(view.pos);
    cam.quaternion.copy(view.quat);
    cam.fov = view.fov;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    scene.dress();
    this.engineSound(false, vel.length(), true, seepOf(this.pilot, this.world.def.id));
    this.sceneFrame.curtain(scene.curtain);
    if (!scene.done) return;
    // A skipped launch still ends where the full one does.
    if (scene.kind === 'launch') {
      const end = scene.finish();
      b.pos.copy(end.pos);
      b.quat.copy(end.quat);
      b.vel.copy(b.forward()).multiplyScalar(b.stats.speed * b.throttle);
      cam.fov = this.chaseFov();
      this.chase();
      s.syncMesh(0);
    }
    then();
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
    this.disengage();
    this.hud.clear();
    this.flash = 1;
    const seep = Math.max(seepOf(p, rec.from), seepOf(p, rec.to));
    this.sound.enterGate(seep);
    this.transit = { gate, t: 0, length: wrong === 'long-transit' ? 17 : JUMP_SECONDS, wrong, knocks: 0, seep };
    // Building the next system takes a moment, so do it behind the flash.
    this.card.enter(this.world.def.name, SYSTEMS[gate.to].name);
    const { uniforms } = this.tunnel.mat;
    uniforms.startLight.value.set(this.world.look.nebula.colors[0]);
    this.enterSystem(gate.to);
    uniforms.endLight.value.set(this.world.look.nebula.colors[1]);
    uniforms.sky.value = this.world.skyTexture;
  }

  private arrive(): void {
    const { gate, wrong } = this.transit!;
    this.transit = null;
    this.tunnel.mat.uniforms.sky.value = null;
    const def = gatesFrom(this.world.def.id).find((g) => g.id === gate.toGate)!;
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
    this.sound.arriveGate();
    this.setMode('flying');
    this.hud.say(`${this.world.def.name} system, ${FACTIONS[this.world.def.faction]?.name ?? 'unclaimed'} space. Jump ${this.pilot.jumps.length} logged.`);
    this.career.arrived();
    this.refreshNavs(); // Customs may have seized a delivery.
    const next = this.plotted ? routeGate(this.world.def.id, this.plotted) : null;
    if (next) this.hud.say(`Route to ${SYSTEMS[this.plotted!].name}: take the ${next.name}.`);
    this.card.show(this.world.def, this.visits(this.world.def.id) <= 1 ? 'First visit.' : '');
    const whisper = arrivalWhisper(this.pilot);
    if (whisper) this.hud.say(whisper, 'warn');
    this.arrivedAt = this.time;
    this.tell([...this.storyAfterJump, ...storyBeat(this.pilot, 'jump', this.world.def.id)]);
    this.storyAfterJump = [];
    const selected = this.preferredNav(def);
    this.nav = selected ? this.navs.indexOf(selected) : 0;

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
      if (notes.some(n => n.kind === 'reward')) this.sound.click('reward');
      else this.sound.comm();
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
    if (l.fx) this.sting(l.fx);
    else this.sound.comm();
    this.radioWait = 1.6 + l.text.length * 0.035;
  }

  /** Puts the objective on the nav list, and spawns whatever it wants you to fight. */
  private syncStory(): void {
    const p = this.pilot, def = this.world.def;
    this.storyLine = flightObjective(p, def.id);
    const wasSelected = this.storyNav !== null && this.navs[this.nav] === this.storyNav;
    if (this.storyNav) this.navs = this.navs.filter((n) => n !== this.storyNav);
    this.storyNav = null;
    const spot = objectiveSpot(p);
    const st = def.stations.find((s) => s.id === objectiveStation(p));
    const gate = objectiveGate(p, def.id);
    if (spot && spot.system === def.id) this.storyNav = { name: `\u25C6 ${spot.label}`, pos: v3(spot.pos) };
    else if (st) this.storyNav = { name: `\u25C6 ${st.name}`, pos: v3(st.pos) };
    // Somewhere else: point at the next gate on the way.
    else if (gate) {
      const goal = objectiveSystem(p);
      const via = goal && gate.to !== goal ? ' → ' + SYSTEMS[goal].name : '';
      this.storyNav = { name: '◆ ' + gate.name + via, pos: v3(gate.pos) };
    }
    if (this.storyNav) this.navs.push(this.storyNav);
    if (wasSelected || this.nav >= this.navs.length) this.nav = this.storyNav ? this.navs.length - 1 : 0;

    const o = currentObjective(p), s = storyOf(p);
    // A new step, or the same one starting over: the last one's fight is over.
    const step = `${s.mission}:${s.step}:${s.tries ?? 0}`;
    if (step !== this.foeStep) {
      for (const n of this.storyFoes) if (!n.gone) n.remove();
      this.storyFoes.clear();
      this.foeStep = step;
      this.foeWaves = 0;
      this.storyKey = '';
    }
    this.props.sync(p, def.id, this.world.scene, (n) => this.addNpc(n));
    if ((o?.kind !== 'destroy' && o?.kind !== 'defend') || !spot || spot.system !== def.id) return;
    // A fight in waves spawns the next wave once the last one is down.
    const size = waveSize(o), wave = Math.floor(s.kills / size), key = `${step}:${wave}`;
    if (this.storyKey === key) return;
    this.storyKey = key;
    const at = v3(spot.pos);
    for (let i = s.kills; i < Math.min(o.count, (wave + 1) * size); i++) this.spawnFoe(at, fill(p, o.name), !!o.mirror);
  }

  /** One ship the story sends at you. A mirror flies the ship, paint and guns you had on some earlier jump. */
  private spawnFoe(at: THREE.Vector3, name: string, mirror: boolean): void {
    const p = this.pilot;
    const home = at.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(250));
    const was = mirror && p.jumps.length ? pastSelf(p) : null;
    const n = new Pirate(home, home.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(400)), {
      name,
      kind: mirror ? hullOf(was?.ship ?? p.ship).model : 'raider',
      paint: mirror ? (was?.paint ?? p.paint) : '#3f6fd0',
    });
    if (was) {
      n.shield = n.shieldMax = Math.round(SHIELD_MAX[was.loadout.shield] * hullOf(was.ship).shield);
      n.damage = GUN_DAMAGE[was.loadout.gun] * 0.6;
      // Shooting it closes that jump, as with any returned copy.
      this.copies.set(n, was.n);
    }
    n.bounty = mirror ? 0 : 250;
    this.addNpc(n);
    this.storyFoes.add(n);
  }

  /** Time passing for story steps that take time: holds, escorts, tails, pickups and deadlines. */
  private storyFrame(dt: number): void {
    const p = this.pilot, def = this.world.def, b = this.player.body;
    let hostiles = 0;
    for (const n of this.storyFoes) if (!n.gone) hostiles++;
    const notes = storyEvent(p, { type: 'tick', system: def.id, pos: [b.pos.x, b.pos.y, b.pos.z], dt, hostiles });
    if (notes.length) this.tell(notes);
    const spot = objectiveSpot(p);
    if (!spot || spot.system !== def.id) return;
    // A hold or an escort brings attackers as it goes on.
    const due = attackersDue(p);
    while (due && this.foeWaves < due.due) {
      this.foeWaves++;
      const at = v3(spot.pos).add(new THREE.Vector3().randomDirection().multiplyScalar(1600));
      for (let i = 0; i < due.size; i++) this.spawnFoe(at, due.name, due.mirror);
      this.hud.say(`${due.name}: ${due.size} incoming.`, 'warn');
    }
    this.props.update(p, dt);
    // The nav follows a moving ship, or the nearest piece left to pick up.
    const piece = this.props.nearestPiece(b.pos);
    if (this.storyNav && piece) this.storyNav.pos.copy(piece);
    else if (this.storyNav && spot.moving) this.storyNav.pos.set(spot.pos[0], spot.pos[1], spot.pos[2]);
  }

  // ---------------------------------------------------------------- lanes

  private enterLane(lane: Lane, s: number, automatic = false): void {
    const b = this.player.body;
    const part = s / lane.length;
    const sign = part < 0.15 ? 1 : part > 0.85 ? -1 : b.forward().dot(lane.dir) >= 0 ? 1 : -1;
    // Lane ambushes follow the system's pirates: none in patrolled space, often in lawless space.
    const def = this.world.def, ambushChance = def.pirates.length ? 0.08 + 0.3 * danger(def) : 0;
    const ambush = this.pilot.jumps.length > 0 && Math.random() < ambushChance ? lane.length * (0.35 + Math.random() * 0.3) : -1;
    this.laneRide = { lane, s: THREE.MathUtils.clamp(s, 0, lane.length), sign, speed: b.vel.length(), ambush };
    if (!automatic) this.disengage();
    b.drift = false;
    b.dropCruise();
    this.setMode('lane');
    this.sound.enterLane();
  }

  private leaveLane(completed = false): void {
    const b = this.player.body;
    b.vel.copy(b.forward()).multiplyScalar(140);
    b.throttle = 1;
    this.laneRide = null;
    this.setMode('flying');
    if (completed && this.course) this.engage();
    else this.disengage();
    this.sound.leaveLane();
  }

  private rideLane(dt: number): void {
    const r = this.laneRide!, b = this.player.body;
    const left = r.sign > 0 ? r.lane.length - r.s : r.s;
    r.speed = Math.min(r.speed + 1500 * dt, LANE_SPEED, 160 + left * 1.4);
    const before = r.s;
    r.s += r.sign * r.speed * dt;
    if (crossedRing(before, r.s, r.lane.length, r.lane.def.rings)) this.sound.laneRing(r.speed / LANE_SPEED);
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
    } else if (left <= r.speed * dt) {
      // Release on the exit plane. Leaving before it would also trigger
      // the same hoop in free flight a few frames later.
      b.face(dir);
      this.leaveLane(true);
    }
  }

  // ---------------------------------------------------------------- flight

  /** The selected destination remains marked while the helm takes intermediate
   * rings. Pilots still choose when to dock, jump and scan. */
  private engage(): void {
    const b = this.player.body, target = this.navs[this.nav];
    this.course = plotCourse(b.pos, target, this.world.lanes, [...this.world.solids, ...this.world.rocks], b.stats.cruise);
    b.drift = false;
    this.input.x = this.input.y = 0;
    const via = this.course.passage?.lane.def.name;
    this.hud.say('Autopilot to ' + target.name + (via ? ' via ' + via : ''));
  }

  private disengage(): void {
    if (this.course && this.player) this.player.body.dropCruise();
    this.course = null;
  }

  private autoControls(): Controls {
    const b = this.player.body, course = this.course!, target = this.navs[this.nav];
    if (!course.destination.equals(target.pos)) {
      this.disengage();
      b.throttle = 0;
      return IDLE;
    }
    const action = followCourse(b, course);
    if (action === 'board') {
      const { lane, sign } = course.passage!;
      this.enterLane(lane, sign > 0 ? 0 : lane.length, true);
      return IDLE;
    }
    if (action === 'arrived') {
      this.disengage();
      this.hud.say(`Arrived at ${target.name}`, 'good');
      this.sound.click();
      return IDLE;
    }
    return action;
  }

  private controls(dt: number): Controls {
    const { input } = this, b = this.player.body;
    const thrust = input.axis('KeyS', 'KeyW'), strafe = input.axis('KeyA', 'KeyD');
    const lever = input.throttle;
    const yaw = input.axis('ArrowRight', 'ArrowLeft'), pitch = input.axis('ArrowDown', 'ArrowUp');
    const manual = yaw || pitch || thrust || strafe || input.axis('KeyE', 'KeyQ') || lever !== null || input.firing ||
      input.down('ShiftLeft') || input.down('ShiftRight') ||
      (input.touch ? Math.hypot(input.stickX, input.stickY) > .12 : this.mouseFlight && Math.hypot(input.x, input.y) > .2);
    if (manual) this.disengage();
    if (lever !== null) {
      b.throttle = lever;
      input.throttle = null;
      b.drift = false;
      b.dropCruise();
    }
    if (thrust < 0 && b.cruise !== 'off') b.dropCruise();
    b.throttle = THREE.MathUtils.clamp(b.throttle + thrust * dt * 0.9, 0, 1);
    const boost = this.burner.request((input.down('ShiftLeft') || input.down('ShiftRight')) && b.cruise === 'off' && !b.drift, this.energy);

    if (this.autopilot) return this.autoControls();
    const curve = (v: number) => steeringCurve(v, this.options.sensitivity);
    const steering = input.touch || this.mouseFlight;
    const x = input.touch ? input.stickX : input.x * Math.min(1.5, this.camera.aspect);
    const y = input.touch ? input.stickY : input.y;
    return {
      yaw: yaw || (steering ? -curve(x) : 0),
      pitch: pitch || (steering ? curve(this.options.invert ? -y : y) : 0),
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
        this.disengage();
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
    this.disengage();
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
    this.dock(home.station, true, `Rescue tug recovered you. Cargo lost, ${fee} cr salvage fee.`);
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
        aim = this.options.assist && angle < (this.input.touch ? .16 : .045) ? leadPoint.clone() : this.camera.position.clone().addScaledVector(ray, leadPoint.distanceTo(this.camera.position));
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
    for (const st of def.stations) if (v3(st.pos).distanceTo(at) < 650) return { label: `F  Dock at ${st.name}`, go: () => this.approach(st) };
    if (this.time - this.arrivedAt >= 2) {
      for (const g of this.gateNavs.values()) if (v3(g.pos).distanceTo(at) < 750) return { label: gatePrompt(this.pilot, g.id, SYSTEMS[g.to].name), go: () => this.enterGate(g) };
    }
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
      if (shot.from === this.player) { this.hud.hit(); this.sound.impact(shielded, shot.pos); }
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
      if (r.salvage) {
        this.hud.say(r.salvage, 'good');
        this.storyLine = flightObjective(this.pilot, this.world.def.id);
      }
      this.save();
    }
    this.career.killed(n);
    n.remove();
  }

  // ---------------------------------------------------------------- frame

  private frame(dt: number, held = false): void {
    if (this.photo) return this.drawPhoto();
    if (this.paused) return this.post.draw(this.mode === 'transit' ? this.tunnel.scene : this.world.scene);
    if (held && this.mode === 'title') return this.world.prepareMaps();
    this.time += dt;
    const lens = this.post.lens.uniforms, seep = seepOf(this.pilot, this.world.def.id);
    this.flash = Math.max(0, this.flash - dt * 1.6);
    this.hurt = Math.max(0, this.hurt - dt * 1.8);
    lens.t.value = this.time % 100;
    lens.flash.value = this.flash * (this.calm ? .16 : 1);
    lens.hurt.value = this.hurt;
    this.storyFx = Math.max(0, this.storyFx - dt * 0.7);
    lens.wrong.value = Math.max(seep * 0.6, this.storyFx * 0.8) * (this.calm ? .24 : 1);
    if (this.mode !== 'title' && !this.cutscene) this.playRadio(dt);
    this.world.gateSeep.value = seep;
    this.sound.score(this.world.def.id, this.mode === 'docked' || this.cutscene?.scene.kind === 'dock' ? 'dock' : this.mode === 'lane' ? 'lane'
      : this.mode === 'flying' ? this.time < this.combatUntil ? 'combat' : 'flight' : this.cutscene ? 'flight' : 'silent');
    if (held) return this.world.prepareMaps();

    if (this.mode === 'transit') return this.frameTransit(dt);
    if (this.mode === 'title' || this.mode === 'docked') this.frameOrbit();
    else if (this.cutscene) this.frameCutscene(dt);
    else {
      const steps = Math.ceil(dt / .05);
      for (let i = 0; i < steps; i++) {
        this.frameFlight(dt/steps, i === steps - 1);
        if (this.paused || this.world.scene.userData.menu) break;
      }
    }

    this.sparks.update(dt);
    this.world.update(this.time, this.camera.position, this.mode === 'lane' || this.mode === 'flying' ? this.player.body.vel : undefined);
    this.post.draw(this.world.scene);
  }

  private frameOrbit(): void {
    if (this.mode === 'title') {
      flyby(this.camera, this.player, this.world.def.planets[0], this.calm ? 0 : this.time);
      return;
    }
    const a = (this.calm ? 0 : this.time * .022) - .3;
    // Look to one side of the station so it is not hidden behind the menu.
    const framed = this.wideDock;
    const d = framed ? Math.max(814, 1610 / this.camera.aspect) : 795;
    this.camera.position.set(Math.sin(a) * d, d * .39, Math.cos(a) * d).add(this.orbit);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.orbit);
    this.camera.fov = 58;
    if (framed) {
      const panel = THREE.MathUtils.clamp(innerWidth * .60, 672, 990);
      this.camera.rotateY(-Math.atan((panel / innerWidth + .03) * this.camera.aspect * Math.tan(29 * Math.PI / 180)));
    }
    this.camera.updateProjectionMatrix();
  }

  private frameTransit(dt: number): void {
    const x = this.transit!, u = this.tunnel.mat.uniforms;
    x.t += dt;
    const calm = x.wrong === 'long-transit' ? THREE.MathUtils.smoothstep(x.t, 3.5, 6) * (1 - THREE.MathUtils.smoothstep(x.t, x.length - 1, x.length)) : 0;
    u.calm.value = calm;
    u.still.value = this.calm ? 1 : 0;
    u.progress.value = x.t/x.length;
    this.card.advance(u.progress.value);
    u.t.value += dt * (1 - .94*calm);
    u.seep.value = x.seep;
    // Someone is in the tunnel ahead of you: always when a copy is about to get out, sometimes once it is bad.
    const copy = x.wrong === 'twin' || x.wrong === 'return' || x.wrong === 'phantom' || x.wrong === 'long-transit';
    // Fades in and out over a second or so rather than popping.
    const glimpse = copy ? THREE.MathUtils.smoothstep(x.t, 1.2, 2.2) : x.seep > 0.35 ? tunnelGlimpse(u.t.value, this.calm) : 0;
    u.ghost.value = glimpse * (1 - THREE.MathUtils.smoothstep(x.t, x.length - 0.6, x.length));
    this.sound.transit(x.t, x.length, calm, x.seep);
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

  private frameFlight(dt: number, present = true): void {
    const s = this.player, b = s.body;
    if (!this.trial) this.pilot.playSeconds += dt;
    let boost = false;
    let leadPoint: THREE.Vector3 | null = null;

    if (this.mode === 'lane') this.rideLane(dt);
    else if (this.mode === 'flying') {
      const c = this.controls(dt);
      boost = c.boost;
      if (this.laneRide) this.rideLane(dt);
      else {
        this.flightStart.copy(b.pos);
        b.step(dt, c);
        if (crossedFreeRing(this.flightStart, b.pos, this.world.lanes)) this.sound.laneRing(b.vel.length() / LANE_SPEED);
      }
      this.energy = THREE.MathUtils.clamp(this.energy + dt * (boost ? -this.hullDef.boostDrain : this.hullDef.recharge), 0, 1);
      if (!this.laneRide && !this.trial) this.collide();
    } else if ((this.deadT -= dt) <= 0) return this.respawn();

    const hadShield = s.shield > 0;
    s.regen(dt);
    if (!hadShield && s.shield > 0 && this.mode !== 'dead') this.sound.shieldUp();
    s.syncMesh(dt);
    if (this.mode !== 'dead') this.smoke(s, dt);
    // Bank into turns. Looks only, the flight model does not know about it.
    s.mesh.rotateZ(THREE.MathUtils.clamp(b.ang.y * 0.38, -0.7, 0.7));
    this.updateCamera(dt);
    if (this.trial) return this.flyTrial(dt, boost, present);
    if (this.mode === 'flying') {
      leadPoint = this.shoot(dt);
      this.seek(dt);
    }
    this.updateNpcs(dt);
    this.updateTrails(dt);
    this.career.update(dt, s, this.npcs, this.mode === 'flying');
    if (this.career.navsChanged()) this.refreshNavs();

    const speed = b.vel.length();
    const alive = this.mode !== 'dead';
    const seep = seepOf(this.pilot, this.world.def.id);
    if (present) {
      this.engineSound(boost, speed, alive, seep);
      let nearest = 3500 ** 2;
      for (const n of this.gateNavs.keys()) nearest = Math.min(nearest, n.pos.distanceToSquared(b.pos));
      this.sound.gate(1 - Math.sqrt(nearest) / 3500, seep);
    }
    // updateNpcs may have just killed the player.
    if (!alive) return;

    this.sightLandmarks();
    if (this.mode === 'flying') this.applyHazard(dt);
    // Landmarks have something to say once, when you come close.
    for (const lm of this.world.def.landmarks ?? []) {
      if (this.mode !== 'flying' || b.pos.distanceTo(v3(lm.pos)) > 1800) continue;
      const beat = storyBeat(this.pilot, 'landmark', lm.id);
      if (beat.length) this.tell(beat);
    }
    if (this.mode === 'flying' || this.mode === 'lane') this.storyFrame(dt);
    const spot = this.mode === 'flying' ? objectiveSpot(this.pilot) : null;
    if (spot?.radius && spot.system === this.world.def.id && b.pos.distanceTo(v3(spot.pos)) < spot.radius) {
      this.tell(storyEvent(this.pilot, { type: 'reach', system: spot.system, pos: [b.pos.x, b.pos.y, b.pos.z] }));
    }
    this.counterSlip = Math.max(0, this.counterSlip - dt);
    if (this.mode === 'flying') this.echo(dt);
    // Klaxon while the hull is critical, faster as it gets worse.
    if (s.hull / HULL_MAX < 0.3 && (this.klaxon -= dt) <= 0) {
      this.klaxon = 0.9 + (s.hull / HULL_MAX) * 4;
      this.sound.warning();
    }
    // Slow frames need multiple simulation steps but only one HUD paint.
    if (!present) return;
    const gauge = storyGauge(this.pilot, [b.pos.x, b.pos.y, b.pos.z], this.world.def.id);
    this.hud.objective(this.career.pinned() ?? (gauge ? `${this.storyLine} · ${gauge.warn ? '⚠ ' : ''}${gauge.text}` : this.storyLine));
    this.use = this.mode === 'flying' ? this.findUse() : null;
    const scanPrompt = this.mode === 'flying' ? this.career.prompt(b.pos) : '';
    const action = this.mode === 'lane' ? 'F  Leave the lane' : this.use?.label ?? '';
    const selected = this.navs[this.nav];
    const range = distanceText(remaining(b.pos, selected));
    const incoming = this.missiles.incoming(s).length > 0;
    const ammo = missilesOf(this.pilot);
    if (this.input.touch) {
      this.deck.update({
        destination: selected.name, range, auto: this.autopilot, throttle: b.throttle,
        cruise: b.cruise !== 'off', drift: b.drift, cockpit: this.cockpit, use: action, scan: scanPrompt,
        pulseCooldown: this.career.pulseCooldown,
        missiles: ammo, flares: this.flares, locked: this.lockT >= LOCK_TIME, incoming,
      });
    }
    this.hud.prompt(this.input.touch ? '' : [action, scanPrompt].filter(Boolean).join('     '));
    const slip = this.counterSlip > 0 && this.counterSlip < 6 ? Math.floor((6 - this.counterSlip) * 3) : 0;

    const markers: Marker[] = [];
    for (const n of this.navs) {
      if (n !== selected && (n.pos.equals(selected.pos) || markers.some(m => m.pos.equals(n.pos)))) continue;
      markers.push({ name: n.name, pos: n.pos, kind: 'nav', selected: n === selected });
    }
    // Mission and signal markers replace the plain nav marker at the same spot.
    for (const m of this.career.markers()) {
      const i = markers.findIndex((o) => o.pos.equals(m.pos));
      if (i >= 0) markers[i] = { ...m, name: markers[i].name, selected: markers[i].selected };
      else markers.push(m);
    }
    for (const n of this.npcs) {
      if (!n.name || n.body.pos.distanceTo(b.pos) > 5000) continue;
      if (n.team === 'pirate' && n.body.pos.distanceToSquared(b.pos) < 2200 ** 2) this.combatUntil = this.time + 5;
      markers.push({ name: n.name, pos: n.body.pos, kind: n.team === 'pirate' ? 'hostile' : n.team === 'civil' ? 'civil' : 'unknown', selected: n === this.target });
    }
    const t = this.target;
    this.hud.draw({
      system: this.world.def.name,
      cockpit: this.cockpit,
      touch: this.input.touch,
      calm: this.calm,
      nav: selected.name, range,
      callsign: this.pilot.callsign,
      jumps: this.pilot.jumps.length + slip,
      credits: this.pilot.credits,
      speed,
      lane: this.laneRide ? laneProgress(this.laneRide) : null,
      charging: b.cruise === 'charging' ? CRUISE_CHARGE - b.cruiseT : 0,
      mode: this.mode === 'lane' ? (this.autopilot ? 'Auto · Lane' : 'Lane')
        : this.autopilot ? (b.cruise === 'on' ? 'Auto · Cruise' : 'Autopilot')
        : b.cruise === 'on' ? 'Cruise' : b.cruise === 'charging' ? 'Charging' : b.drift ? 'Drift' : boost ? 'Afterburner'
        : this.burner.charging ? 'Recharge' : '',
      throttle: b.throttle,
      hull: s.hull / HULL_MAX,
      shield: s.shield / s.shieldMax,
      energy: this.energy,
      markers,
      target: t ? { name: t.name, hull: t.hull / t.hullMax, shield: t.shieldMax ? t.shield / t.shieldMax : 0 } : null,
      leadPoint,
      mouseFlight: this.mouseFlight && !this.autopilot,
      aiming: !!leadPoint,
      missiles: { count: ammo, lock: this.lockOn ? Math.min(1, this.lockT / LOCK_TIME) : 0, flares: this.flares, incoming },
      objectives: this.input.touch ? undefined : this.career.objectives(true),
    }, this.camera, b.pos, this.input.x, this.input.y);
  }

  /** Feeds the engine synth, places the ears, and gives nearby ships their engine voices. */
  private engineSound(boost: boolean, speed: number, alive: boolean, seep: number): void {
    const b = this.player.body, cam = this.camera;
    const turn = Math.min(1, (Math.abs(b.ang.x) + Math.abs(b.ang.y)) / b.stats.turn * 0.6 + Math.abs(this.input.axis('KeyA', 'KeyD')) * 0.7);
    if (this.mode === 'lane') this.sound.laneFlight(speed / LANE_SPEED, seep);
    else {
      this.sound.ambience(null, seep);
      this.sound.flight({
        throttle: b.throttle, speed: speed / b.stats.speed, boost, cruise: b.cruise,
        charge: b.cruise === 'charging' ? b.cruiseT / CRUISE_CHARGE : 0,
        turn: this.mode === 'flying' ? turn : 0, drift: b.drift, alive,
      });
    }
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
    const ships: Ship[] = this.mode === 'dead' || this.cockpit ? this.npcs : [this.player, ...this.npcs];
    for (const s of ships) {
      if (!s.mesh.visible || s.body.pos.distanceToSquared(cam) > 4000 ** 2) continue;
      seen.add(s);
      let trail = this.trails.get(s);
      if (!trail) {
        trail = new Trail(s.mesh, s.radius, s === this.player);
        this.trails.set(s, trail);
        this.world.scene.add(trail.mesh);
      }
      const k = s.body.vel.length() / s.body.stats.speed;
      trail.update(dt, cam, THREE.MathUtils.clamp((k - .52) * .57, 0, .82));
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
    if (inside && !this.canopy) {
      this.canopy = new Cockpit();
      this.world.scene.add(this.canopy.frame);
    }
    if (this.canopy) this.canopy.frame.visible = inside;
    if (this.player.mesh.layers.isEnabled(1) !== inside) {
      this.player.mesh.traverse(o => o.layers.set(inside ? 1 : 0));
    }
    if (inside) {
      // Eyes in the pilot's seat: the view follows the ship tightly, with a little head sway under g.
      this.camQuat.slerp(b.quat, 1 - Math.exp(-16 * dt));
      const sway = new THREE.Vector3(-b.ang.y * 0.12, -b.ang.x * 0.08, 0);
      cam.position.set(...this.hullDef.cockpit).add(sway).applyQuaternion(this.camQuat).add(b.pos);
      cam.quaternion.copy(this.camQuat);
      if (!this.calm && this.hurt > 0.05) cam.position.add(new THREE.Vector3().randomDirection().multiplyScalar(this.hurt * 0.12));
      this.kick = Math.max(0, this.kick - dt * 6);
      if (!this.calm && this.kick > 0) cam.position.add(new THREE.Vector3(0, 0, this.kick * 0.15).applyQuaternion(this.camQuat));
      const rush = THREE.MathUtils.clamp(b.vel.length() / 420, 0, 1);
      const fov = this.calm ? 72 : 72 + rush * 6 + (this.mode === 'lane' ? 14 : 0);
      cam.fov += (fov - cam.fov) * (1 - Math.exp(-3 * dt));
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      this.canopy!.align(cam, b.ang, this.player.hull < 35, this.autopilot, this.calm);
      return;
    }
    this.camQuat.slerp(b.quat, 1 - Math.exp(-5.5 * dt));
    this.chase();
    if (!this.calm && this.hurt > 0.05) cam.position.add(new THREE.Vector3().randomDirection().multiplyScalar(this.hurt * 0.35));
    this.kick = Math.max(0, this.kick - dt * 6);
    if (!this.calm && this.kick > 0) cam.position.add(new THREE.Vector3(0, 0, this.kick * 0.6).applyQuaternion(this.camQuat));
    cam.fov += (this.chaseFov() - cam.fov) * (1 - Math.exp(-3 * dt));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  private get rush() { return THREE.MathUtils.clamp(this.player.body.vel.length() / 420, 0, 1); }

  private chaseFov(): number {
    return this.calm ? 65 : 62 + this.rush * 8 + (this.mode === 'lane' ? 16 : 0);
  }

  /** Sits the camera behind the ship. */
  private chase(): void {
    const cam = this.camera, back = this.hullDef.camera * Math.max(1.16, 1.08 / cam.aspect);
    cam.position.set(0, back * (cam.aspect < 1 ? .166 : .215), back + this.rush * 5).applyQuaternion(this.camQuat).add(this.player.body.pos);
    cam.quaternion.copy(this.camQuat);
  }
}
