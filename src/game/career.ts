import * as THREE from 'three';
import { career, changeRep, repLabel, repWith, type Mission } from '../sim/career';
import {
  completeChart, clearSpot, explored, knownSignals, landmarkSurveys, pulse, SCAN_RANGE, scanSite, scannerOf, sitesIn, surveyPlanet, surveyRange, surveysIn,
  surveyLog, type Site, type Survey,
} from '../sim/exploration';
import { chartedSystems, followClues, gateAwake, gateKey, markedGates, pulseGates, wakeGate } from '../sim/discovery';
import { HIDDEN_GATES, type HiddenGate } from '../sim/hidden';
import { danger } from '../sim/regions';
import { FACTIONS } from '../sim/factions';
import { bountyKill, complete, customs, customsChance, distressReward, pickUp, deliverCourier, expire, fail, jobDestination, MARK_RANGE, missionTarget, onDeath } from '../sim/missions';
import { routeGate } from '../sim/route';
import type { Pilot } from '../sim/pilot';
import { findStation, SYSTEMS } from '../sim/systems';
import type { StationDef, SystemDef } from '../sim/types';
import type { Sound } from './audio';
import { Npc, Pirate, type AiWorld, type Ship } from './combat';
import { IDLE, type FlightStats } from './flight';
import type { Hud, Marker } from './hud';
import { buildShip, dispose, glow } from './ships';
import { v3, type World } from './world';

/*
 * The flying half of missions and exploration: bounty targets, escorted
 * freighters, scanner pulses, and the things out there worth scanning.
 * The rules themselves are in src/sim/missions.ts and src/sim/exploration.ts.
 */

const CONVOY: FlightStats = { speed: 230, boost: 230, cruise: 230, turn: 0.45, accel: 0.5 };
const PULSE_COOLDOWN = 5;
const LEASH_WARN = 7000;
const LEASH_FAIL = 11000;

/** A freighter on an escort job. Slows to a crawl when raiders are close. */
class Convoy extends Npc {
  private dest: THREE.Vector3;
  threatened = false;
  /** Disabled and drifting, for distress calls. */
  parked = false;

  constructor(name: string, from: THREE.Vector3, dest: THREE.Vector3) {
    super(name, 'civil', CONVOY, 'hauler', '#c9a24a');
    this.dest = dest;
    this.body.pos.copy(from);
    this.body.face(dest.clone().sub(from));
    this.hull = this.hullMax = 260;
    this.shield = this.shieldMax = 120;
    this.radius = 16;
    this.mesh.scale.setScalar(2.2);
  }

  think(dt: number): void {
    if (this.parked) {
      this.body.vel.multiplyScalar(Math.exp(-dt));
      this.body.pos.addScaledVector(this.body.vel, dt);
      return;
    }
    const s = this.body.steer(this.dest);
    const left = this.body.pos.distanceTo(this.dest);
    this.body.throttle = this.threatened ? 0.25 : Math.min(1, left / 2500 + 0.2);
    this.body.step(dt, { ...IDLE, yaw: s.yaw, pitch: s.pitch });
  }
}

/** A pirate that goes for its prey (an escorted freighter) unless the player is closer. */
class Raider extends Pirate {
  prey: Ship | null = null;

  think(dt: number, w: AiWorld): void {
    const p = this.prey;
    if (p && p.hull > 0 && !(p as Npc).gone && p.body.pos.distanceTo(this.body.pos) < w.player.body.pos.distanceTo(this.body.pos) * 0.8) {
      super.think(dt, { ...w, player: p, playerReachable: true });
    } else super.think(dt, w);
  }
}

interface Distress { npc: Convoy; raiders: Raider[]; at: THREE.Vector3; t: number; reward: number; sprung: boolean }
const DISTRESS_NAMES = ['Mended Net', 'Brother Ox', 'Late Harvest', 'Saltwife', 'Quiet Anna', 'Fourth Attempt', 'Dray of Hollin'];

interface Escort { mission: Mission; npc: Convoy; from: THREE.Vector3; dest: THREE.Vector3; ambushes: number[]; warned: boolean }
interface Scan { id: string; name: string; at: THREE.Vector3; range: number; t: number; finish: () => void }

export interface CareerHooks {
  hud: Hud;
  sound: Sound;
  pilot: () => Pilot;
  addNpc: (n: Npc) => void;
  salvage: () => void;
  gateWoken: (g: HiddenGate) => void;
}

export class CareerControl {
  private hooks: CareerHooks;
  private world: World | null = null;
  private props = new Map<string, THREE.Object3D>();
  private wrecks = new Map<string, THREE.Object3D>();
  private bounty = new Map<Npc, string>();
  private escort: Escort | null = null;
  /** What things looked like at launch, for the trip report on docking. */
  private trip: { credits: number; t: number; data: number; done: number } | null = null;
  private distress: Distress | null = null;
  /** Seconds of flight until the next distress call may come in. */
  private nextDistress = 200 + Math.random() * 200;
  private scan: Scan | null = null;
  private scanTargets: Omit<Scan, 't'>[] = [];
  private signalCache: { found: number; revealed: number; known: Site[]; share: number } | null = null;
  private wave: { mesh: THREE.Mesh; t: number; range: number } | null = null;
  private cool = 0;
  private time = 0;
  private navKey = '';

  constructor(hooks: CareerHooks) {
    this.hooks = hooks;
  }

  private get p(): Pilot {
    return this.hooks.pilot();
  }

  private get system(): string {
    return this.world?.def.id ?? '';
  }

  private say(text: string, tone: '' | 'warn' | 'good' = ''): void {
    this.hooks.hud.say(text, tone);
  }

  /** Call after the new World is built. */
  enterSystem(world: World): void {
    this.world = world;
    this.props.clear();
    this.bounty.clear();
    this.escort = null;
    this.distress = null;
    this.scan = null;
    this.wave = null;
    this.wrecks.clear();
    this.scanTargets = [];
    this.signalCache = null;
    for (const s of sitesIn(world.def)) {
      const o = buildProp(s);
      world.scene.add(o);
      this.props.set(s.id, o);
      this.scanTargets.push({ id: s.id, name: s.name, at: v3(s.pos), range: SCAN_RANGE, finish: () => this.finishSite(s) });
    }
    for (const s of [...surveysIn(world.def), ...landmarkSurveys(world.def)]) {
      this.scanTargets.push({ id: s.id, name: s.name, at: v3(s.pos), range: surveyRange(s), finish: () => this.finishSurvey(s) });
    }
    for (const g of HIDDEN_GATES) {
      if (g.host !== world.def.id || gateAwake(this.p, g)) continue;
      this.scanTargets.push({ id: gateKey(g), name: 'sleeping gate', at: v3(g.pos), range: SCAN_RANGE, finish: () => this.finishGate(g) });
    }
    // Resolve small contacts before planets whose survey radii contain them.
    this.scanTargets.sort((a, b) => a.range - b.range);
    this.spawnBounties();
  }

  /** Call after arriving through a gate: customs may scan for contraband. */
  arrived(): void {
    if (!this.world) return;
    const def = this.world.def;
    const hot = career(this.p).missions.some((m) => m.contraband);
    const seized = customs(this.p, def, Math.random());
    if (seized) {
      this.say(`${FACTIONS[def.faction]?.name ?? 'Customs'}: Cargo scan positive. Contraband seized, fine ${seized.fine.toLocaleString('en')} cr.`, 'warn');
      this.hooks.sound.alarm();
    } else if (hot && customsChance(def) > 0) this.say('Customs scan: clean. Keep moving.');
    this.tellClues();
  }

  /** Wrecks for recovery jobs, with scavengers on the riskier ones. Called every frame; cheap when nothing changes. */
  private syncWrecks(): void {
    if (!this.world) return;
    const want = career(this.p).missions.filter((m) => m.kind === 'recover' && !m.got && m.system === this.system && m.pos);
    for (const [id, o] of this.wrecks) {
      if (!want.some((m) => m.id === id)) {
        dispose(o);
        this.wrecks.delete(id);
      }
    }
    for (const m of want) {
      if (this.wrecks.has(m.id)) continue;
      const o = buildProp({ id: m.id, system: m.system, kind: 'derelict', name: m.placeName ?? '', pos: m.pos!, value: 0, text: '' });
      this.world.scene.add(o);
      this.wrecks.set(m.id, o);
      for (let i = 1; i < m.risk; i++) {
        const home = v3(m.pos!);
        this.hooks.addNpc(new Pirate(home, home.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(600))));
      }
    }
  }

  /** Leaving through a gate abandons any escort in progress. */
  leaving(): void {
    this.dropEscort('You left the freighter behind.');
  }

  /** Call on launch. Starts any escort that leaves from this station. */
  launched(st: StationDef): void {
    const c = career(this.p);
    this.trip = { credits: this.p.credits, t: this.p.playSeconds, data: c.data.length, done: c.done };
    this.spawnBounties();
    this.tellClues();
    const m = career(this.p).missions.find((o) => o.kind === 'escort' && o.from === st.id);
    if (!m || !this.world) return;
    const def = this.world.def;
    const destDef = def.stations.find((s) => s.id === m.to) ?? def.gates.find((g) => g.id === m.to);
    if (!destDef) return;
    const from = v3(st.pos), dest = v3(destDef.pos);
    const dir = dest.clone().sub(from).normalize();
    const npc = new Convoy(m.leader ?? 'Freighter', from.clone().addScaledVector(dir, 420).add(new THREE.Vector3(0, -60, 0)), dest.clone().addScaledVector(dir, -350));
    npc.body.vel.copy(dir).multiplyScalar(40);
    this.hooks.addNpc(npc);
    const ambushes = m.risk >= 3 ? [0.4, 0.75] : m.risk === 2 ? [0.5] : [0.35 + Math.random() * 0.3];
    this.escort = { mission: m, npc, from, dest, ambushes, warned: false };
    this.say(`${npc.name}: Ready when you are. Stay close, we are slow and we are shiny.`);
  }

  /** Call on docking. Returns nothing; reports through comms. */
  docked(st: StationDef): void {
    this.reportTrip(st);
    if (this.escort) this.dropEscort('You docked and left the freighter on its own.');
    for (const m of expire(this.p)) this.say(`Job failed: ${m.title}. Out of time.`, 'warn');
    for (const m of deliverCourier(this.p, st)) this.say(`Delivered: ${m.title}. Paid ${m.reward.toLocaleString('en')} cr.`, 'good');
  }

  /** A line in the comms log summing up the run that just ended. */
  private reportTrip(st: StationDef): void {
    const t = this.trip;
    this.trip = null;
    if (!t) return;
    // Deliveries pay after this, so count jobs finished here too.
    const due = career(this.p).missions.filter((m) => m.to === st.id && (m.kind === 'courier' || (m.kind === 'recover' && m.got)));
    const c = career(this.p);
    const net = this.p.credits - t.credits + due.reduce((a, m) => a + m.reward, 0);
    const jobs = c.done - t.done + due.length;
    const finds = Math.max(0, c.data.length - t.data);
    const parts = [
      `${net >= 0 ? '+' : ''}${net.toLocaleString('en')} cr`,
      jobs ? `${jobs} job${jobs > 1 ? 's' : ''} done` : '',
      finds ? `${finds} find${finds > 1 ? 's' : ''} logged` : '',
    ].filter(Boolean);
    this.say(`Trip report, ${fmtTime(this.p.playSeconds - t.t)} out: ${parts.join(', ')}.`, net > 0 ? 'good' : '');
  }

  died(): void {
    this.trip = null;
    this.escort = null;
    const lost = onDeath(this.p);
    if (lost.length) this.say(`Jobs failed: ${lost.map((m) => m.title).join(', ')}.`, 'warn');
  }

  /** Call when an NPC is destroyed by anyone. */
  killed(n: Npc): void {
    const id = this.bounty.get(n);
    if (!id) {
      // Clearing pirates out of someone's space earns a little goodwill.
      const f = this.world?.def.faction;
      if (n instanceof Pirate && f && f !== 'free-captains') changeRep(this.p, f, 1);
      return;
    }
    this.bounty.delete(n);
    const m = career(this.p).missions.find((o) => o.id === id);
    if (!m) return;
    if (bountyKill(this.p, m)) this.say(`Bounty complete: ${m.leader}. Paid ${m.reward.toLocaleString('en')} cr.`, 'good');
    else this.say(`${n.name} confirmed. ${(m.targets ?? 1) - (m.killed ?? 0)} left.`, 'good');
  }

  private spawnBounties(): void {
    for (const m of career(this.p).missions) {
      if (m.kind !== 'bounty' || m.system !== this.system || !m.pos) continue;
      if ([...this.bounty.values()].includes(m.id)) continue;
      const home = v3(m.pos);
      const left = (m.targets ?? 1) - (m.killed ?? 0);
      for (let i = 0; i < left; i++) {
        const lead = i === 0 && !m.killed;
        const n = new Pirate(home, home.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(400)),
          lead ? { name: m.leader ?? 'Outlaw', kind: 'raider', paint: '#d8c040' } : undefined);
        n.bounty = 0;
        if (lead) {
          n.hull = n.hullMax = 90;
          n.shield = n.shieldMax = 45;
          n.damage = 7 + m.risk;
        }
        this.bounty.set(n, m.id);
        this.hooks.addNpc(n);
      }
    }
  }

  private dropEscort(why: string): void {
    const e = this.escort;
    if (!e) return;
    this.escort = null;
    if (!career(this.p).missions.includes(e.mission)) return;
    fail(this.p, e.mission);
    this.say(`Job failed: ${e.mission.title}. ${why}`, 'warn');
  }

  /** V: scan whatever is close enough, or pulse for signals. */
  key(code: string, at: THREE.Vector3): boolean {
    if (code !== 'KeyV') return false;
    if (this.scan) {
      this.scan = null;
      this.say('Scan cancelled.');
      return true;
    }
    const near = this.scannable(at);
    if (near) {
      this.scan = near;
      this.hooks.sound.click();
      return true;
    }
    if (this.cool > 0) {
      this.say('Scanner recharging.');
      return true;
    }
    this.cool = PULSE_COOLDOWN;
    this.startWave(at);
    this.hooks.hud.pulse();
    const fresh = pulse(this.p, this.system, [at.x, at.y, at.z]);
    const gates = pulseGates(this.p, this.system, [at.x, at.y, at.z]);
    this.hooks.sound.scanPulse(fresh.length + gates.length);
    const known = this.signals().known.length;
    if (gates.length) this.say('Scanner: a faint carrier wave, right at the edge of range. It is not on any chart. Marked.', 'good');
    if (fresh.length) this.say(`Scanner: ${fresh.length} new signal${fresh.length > 1 ? 's' : ''} marked.`, 'good');
    else if (!gates.length) this.say(known ? `Scanner: nothing new. ${known} signal${known > 1 ? 's' : ''} still unscanned.` : `Scanner: nothing within ${Math.round(scannerOf(this.p).range / 1000)} km.`);
    return true;
  }

  /** The mission list can change in flight. All other targets and ranges
   * are fixed for this visit, even as signals are revealed and collected. */
  private scannable(at: THREE.Vector3): Scan | null {
    const c = career(this.p);
    for (const m of c.missions) {
      if (m.kind !== 'recover' || m.got || m.system !== this.system || !m.pos) continue;
      const pos = v3(m.pos);
      if (pos.distanceToSquared(at) >= MARK_RANGE ** 2) continue;
      return { id: m.id, name: m.placeName ?? 'wreck', at: pos, range: MARK_RANGE, t: 0, finish: () => {
        if (!c.missions.includes(m)) return;
        if (pickUp(this.p, m)) this.say(`Got the ${m.cargoName}. Bring it back to ${findStation(m.to!)?.station.name}.`, 'good');
        else this.say(`No room in the hold for the ${m.cargoName}. Make one unit of space and scan again.`, 'warn');
      } };
    }
    for (const m of c.missions) {
      if (m.kind !== 'survey' || m.system !== this.system || !m.pos) continue;
      const pos = v3(m.pos);
      if (pos.distanceToSquared(at) >= MARK_RANGE ** 2) continue;
      return { id: m.id, name: m.placeName ?? 'survey mark', at: pos, range: MARK_RANGE, t: 0, finish: () => {
        if (!c.missions.includes(m)) return;
        complete(this.p, m);
        this.say(`Survey uploaded: ${m.placeName}. Paid ${m.reward.toLocaleString('en')} cr.`, 'good');
      } };
    }
    for (const target of this.scanTargets) {
      if (target.at.distanceToSquared(at) >= target.range ** 2 || c.found.includes(target.id)) continue;
      return { ...target, t: 0, name: c.revealed.includes(target.id) ? 'signal' : target.name };
    }
    return null;
  }

  /** Discoveries only accumulate. Revealed contacts leave the list upon
   * discovery, so a change in either count invalidates the readout. */
  private signals() {
    const { found, revealed } = career(this.p);
    if (this.signalCache?.found !== found.length || this.signalCache.revealed !== revealed.length) {
      this.signalCache = { found: found.length, revealed: revealed.length,
        known: knownSignals(this.p, this.system), share: explored(this.p, this.system) };
    }
    return this.signalCache;
  }

  get pulseCooldown() { return Math.ceil(this.cool); }

  private finishSite(s: Site): void {
    const res = scanSite(this.p, s);
    if (s.salvage) this.hooks.salvage();
    this.say(`${s.name}: ${res.lines[0]}`);
    for (const l of res.lines.slice(1)) this.say(l, 'good');
    const log = surveyLog(this.p, this.system);
    const progress = log.ending ? 'Ending unlocked' : log.sites.length + '/' + log.count + ' signals';
    this.say(`Survey log · ${progress} · ${s.value} cr locally`, 'good');
    this.hooks.sound.discovery(s.kind, this.system);
    const o = this.props.get(s.id);
    if (o) o.userData.scanned = true;
    this.checkComplete();
    this.tellClues();
  }

  private finishGate(g: HiddenGate): void {
    wakeGate(this.p, g);
    this.say(g.wake);
    this.say(`${g.name} is waking. ${SYSTEMS[g.to].name} added to your chart.`, 'good');
    this.hooks.sound.discovery('anomaly', this.system);
    this.hooks.gateWoken(g);
  }

  /** When the clues to an unlisted gate come together, say so and mark it. */
  private tellClues(): void {
    for (const g of followClues(this.p)) this.say(`${g.lead} Marked in ${SYSTEMS[g.host].name}.`, 'good');
  }

  private checkComplete(): void {
    const bonus = completeChart(this.p, this.system);
    if (bonus) this.say(`${SYSTEMS[this.system].name} fully charted. The cartographers will pay ${bonus.value.toLocaleString('en')} cr extra for the complete chart.`, 'good');
  }

  private finishSurvey(s: Survey): void {
    const d = surveyPlanet(this.p, s);
    this.say(`${s.radius ? 'Planetary survey' : 'Survey'} of ${s.name} complete. Data worth about ${d.value} cr.`, 'good');
    this.hooks.sound.click('reward');
    this.checkComplete();
    this.tellClues();
  }

  private startWave(at: THREE.Vector3): void {
    if (!this.world) return;
    if (this.wave) dispose(this.wave.mesh);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 48, 24),
      new THREE.MeshBasicMaterial({ color: '#4fc3ff', transparent: true, opacity: 0.15, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true }),
    );
    mesh.position.copy(at);
    this.world.scene.add(mesh);
    this.wave = { mesh, t: 0, range: scannerOf(this.p).range };
  }

  /** Call every frame while flying. */
  update(dt: number, player: Ship, npcs: Npc[], flying: boolean): void {
    this.time += dt;
    this.syncWrecks();
    for (const o of this.wrecks.values()) o.userData.update?.(this.time);
    this.cool = Math.max(0, this.cool - dt);
    const at = player.body.pos;

    for (const m of expire(this.p)) {
      this.say(`Job failed: ${m.title}. Out of time.`, 'warn');
      if (this.escort?.mission === m) this.escort = null;
    }
    this.updateDistress(dt, player, flying);

    if (this.wave) {
      const w = this.wave;
      w.t += dt;
      const k = w.t / 1.6;
      w.mesh.scale.setScalar(50 + k * k * w.range);
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = 0.16 * (1 - k);
      if (k >= 1) {
        dispose(w.mesh);
        this.wave = null;
      }
    }

    for (const [id, o] of this.props) {
      o.userData.update?.(this.time);
      o.visible = o.position.distanceTo(at) < 30000 || !!this.scan && this.scan.id === id;
    }

    if (this.scan) {
      const s = this.scan;
      if (!flying || s.at.distanceTo(at) > s.range * 1.3) {
        this.scan = null;
        this.say('Scan lost. Stay in range.', 'warn');
      } else if ((s.t += dt) >= scannerOf(this.p).time) {
        this.scan = null;
        s.finish();
      }
    }

    const e = this.escort;
    if (e) {
      if (e.npc.gone) {
        this.escort = null;
        if (career(this.p).missions.includes(e.mission)) {
          fail(this.p, e.mission);
          this.say(`${e.npc.name} destroyed. Job failed.`, 'warn');
        }
        return;
      }
      const raiders = npcs.filter((n) => n instanceof Raider && !n.gone);
      e.npc.threatened = raiders.some((n) => n.body.pos.distanceTo(e.npc.body.pos) < 2500);
      const total = e.from.distanceTo(e.dest);
      const done = 1 - e.npc.body.pos.distanceTo(e.dest) / total;
      if (e.ambushes.length && done >= e.ambushes[0]) {
        e.ambushes.shift();
        const ahead = e.npc.body.pos.clone().addScaledVector(e.npc.body.forward(), 1400);
        // Lawless systems send more; patrolled ones fewer.
        const count = Math.max(1, e.mission.risk + Math.floor(Math.random() * 2) + Math.round(danger(this.world!.def) * 2) - 1);
        for (let i = 0; i < count; i++) {
          const r = new Raider(ahead, ahead.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(300)));
          r.prey = e.npc;
          this.hooks.addNpc(r);
        }
        this.say(`${e.npc.name}: Contacts ahead! They are coming for us!`, 'warn');
        this.hooks.sound.alarm();
      }
      const gap = at.distanceTo(e.npc.body.pos);
      if (gap > LEASH_FAIL) return this.dropEscort('You strayed too far from the freighter.');
      if (gap > LEASH_WARN && !e.warned) {
        e.warned = true;
        this.say(`${e.npc.name}: Where did you go? We cannot do this alone.`, 'warn');
      } else if (gap < LEASH_WARN * 0.7) e.warned = false;
      if (e.npc.body.pos.distanceTo(e.dest) < 450 && !e.npc.threatened) {
        this.escort = null;
        complete(this.p, e.mission);
        this.say(`${e.npc.name}: Made it. Thanks for the company. Paid ${e.mission.reward.toLocaleString('en')} cr.`, 'good');
        this.hooks.sound.comm();
        e.npc.remove();
      }
    }
  }

  /** Now and then, someone nearby calls for help. Answering pays; ignoring costs nothing but conscience. */
  private updateDistress(dt: number, player: Ship, flying: boolean): void {
    if (!this.world) return;
    const def = this.world.def;
    const d = this.distress;
    if (!d) {
      if (!flying || this.escort || !def.pirates.length) return;
      if ((this.nextDistress -= dt) > 0) return;
      this.nextDistress = 260 + Math.random() * 280;
      const dir = new THREE.Vector3().randomDirection().setY((Math.random() - 0.5) * 0.3).normalize();
      const at = player.body.pos.clone().addScaledVector(dir, 4500 + Math.random() * 3000);
      if (!clearSpot(def, [at.x, at.y, at.z], 400)) return;
      const npc = new Convoy(DISTRESS_NAMES[Math.floor(Math.random() * DISTRESS_NAMES.length)], at, at.clone().add(dir));
      npc.parked = true;
      npc.shield = 0;
      npc.hull = npc.hullMax * 0.7;
      this.hooks.addNpc(npc);
      this.distress = { npc, raiders: [], at, t: 0, reward: distressReward(def, repWith(this.p, def.faction)), sprung: false };
      this.say(`Distress call: the ${npc.name}, drives down, raiders closing. ${(player.body.pos.distanceTo(at) / 1000).toFixed(1)} km. Marked.`, 'warn');
      this.hooks.sound.alarm();
      return;
    }
    d.t += dt;
    const gap = player.body.pos.distanceTo(d.at);
    // The raiders show up as you do, so the freighter is not dead before you can get there.
    if (!d.sprung && gap < 4000) {
      d.sprung = true;
      const count = 2 + Math.round(danger(def) * 2);
      for (let i = 0; i < count; i++) {
        const from = d.at.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(900));
        const r = new Raider(d.at, from);
        r.prey = d.npc;
        d.raiders.push(r);
        this.hooks.addNpc(r);
      }
      this.say(`${d.npc.name}: There they are! Please hurry!`, 'warn');
    }
    if (d.npc.gone) {
      this.distress = null;
      this.say(`The ${d.npc.name} is gone. Too late.`, 'warn');
      return;
    }
    if (!d.sprung && d.t > 150) {
      this.distress = null;
      this.say(`Distress signal from the ${d.npc.name} has stopped.`);
      d.npc.remove();
      return;
    }
    if (d.sprung && d.raiders.every((r) => r.gone)) {
      this.distress = null;
      this.p.credits += d.reward;
      career(this.p).earned.missions += d.reward;
      changeRep(this.p, def.faction, 3);
      this.say(`${d.npc.name}: You saved our lives. It is not much, but take ${d.reward.toLocaleString('en')} cr.`, 'good');
      this.hooks.sound.comm();
      d.npc.remove();
    }
  }

  /** What V would do here, for the on-screen prompt. */
  prompt(at: THREE.Vector3): string {
    if (this.scan) return `Scanning ${this.scan.name}  ${Math.floor((this.scan.t / scannerOf(this.p).time) * 100)}%   (V to cancel)`;
    const near = this.scannable(at);
    return near ? `V  Scan ${near.name}` : '';
  }

  markers(): Marker[] {
    const out: Marker[] = this.signals().known.map((s) => ({ name: 'Unknown signal', pos: v3(s.pos), kind: 'signal' as const, selected: false }));
    for (const g of markedGates(this.p, this.system)) out.push({ name: 'Faint carrier', pos: v3(g.pos), kind: 'signal', selected: false });
    for (const m of career(this.p).missions) {
      const t = missionTarget(m);
      if (t && t.system === this.system && m.pos) out.push({ name: t.name, pos: v3(t.pos), kind: 'mission', selected: false });
    }
    if (this.distress) out.push({ name: `Distress: ${this.distress.npc.name}`, pos: this.distress.at, kind: 'mission', selected: false });
    return out;
  }

  /** Places worth autopiloting to: mission targets here, and signals you have picked up. */
  navs(): { name: string; pos: THREE.Vector3; job?: string }[] {
    const out: { name: string; pos: THREE.Vector3; job?: string }[] = [];
    for (const m of career(this.p).missions) {
      const t = jobDestination(this.p, m, this.escort?.mission === m);
      if (!t) continue;
      const gate = this.system === t.system ? null : routeGate(this.system, t.system);
      if (this.system !== t.system && !gate) continue;
      const dest = gate ? `${gate.name} → ${SYSTEMS[t.system].name}` : t.name;
      out.push({ job: m.id, name: '✦ ' + dest, pos: v3(gate?.pos ?? t.pos) });
    }
    if (this.distress) out.push({ name: `Distress: ${this.distress.npc.name}`, pos: this.distress.at });
    for (const g of markedGates(this.p, this.system)) out.push({ name: 'Faint carrier', pos: v3(g.pos) });
    this.signals().known.forEach((s, i) => out.push({ name: `Signal ${i + 1}`, pos: v3(s.pos) }));
    return out;
  }

  /** Changes whenever the list from navs() would. */
  navsKey(): string {
    const jobs = career(this.p).missions.map(m => m.id + (m.got ? '+' : '')).join(',');
    return `${this.system}|${jobs}|${this.signals().known.map(s => s.id).join(',')}|${markedGates(this.p, this.system).map(g => g.id).join(',')}|${!!this.escort}|${!!this.distress}`;
  }

  /** True once after navs() changes. */
  navsChanged(): boolean {
    const k = this.navsKey();
    if (k === this.navKey) return false;
    this.navKey = k;
    return true;
  }

  /** What the star chart shows about jobs, charting, standing and customs. */
  chartInfo(): { systems: SystemDef[]; leads: Record<string, string>; jobs: Record<string, string[]>; charted: Record<string, number>; standing: Record<string, string>; customs: Record<string, string> } {
    const p = this.p;
    const jobs: Record<string, string[]> = {}, charted: Record<string, number> = {}, standing: Record<string, string> = {}, customs: Record<string, string> = {};
    for (const m of career(p).missions) {
      const t = jobDestination(p, m, this.escort?.mission === m);
      const sys = t?.system ?? m.system;
      (jobs[sys] ??= []).push(m.title);
    }
    const smuggling = career(p).missions.some((m) => m.contraband);
    const systems = chartedSystems(p), leads: Record<string, string> = {};
    for (const g of HIDDEN_GATES) if (markedGates(p, g.host).includes(g)) leads[g.host] = g.lead;
    for (const sys of systems) {
      charted[sys.id] = explored(p, sys.id);
      const r = repWith(p, sys.faction);
      if (r) standing[sys.id] = `${repLabel(r)} (${r})`;
      const c = customsChance(sys);
      customs[sys.id] = c === 0 ? 'No customs.' : c >= 0.3 ? `Strict customs${smuggling ? ': you are carrying contraband' : ''}.` : 'Light customs.';
    }
    return { systems, leads, jobs, charted, standing, customs };
  }

  private objective(m: Mission): string {
    const p = this.p;
    const clock = m.deadline !== undefined ? `  ${fmtTime(m.deadline - p.playSeconds)}` : '';
    const t = missionTarget(m);
    const away = t && t.system !== this.system ? `  (${SYSTEMS[t.system]?.name ?? t.system})` : '';
    let what = m.title;
    if (m.kind === 'bounty') what = `${m.title}  ${m.killed ?? 0}/${m.targets}`;
    if (m.kind === 'supply') what = `${m.title}  ${Math.min(p.cargo[m.good!] ?? 0, m.units!)}/${m.units}  at ${findStation(m.to!)?.station.name}`;
    if (m.kind === 'recover') what = m.got ? `${m.title}  (return to ${findStation(m.to!)?.station.name})` : m.title;
    if (m.kind === 'courier' && m.contraband) what = `${m.title}  (contraband)`;
    if (m.kind === 'escort') what = this.escort?.mission === m ? `${m.title}  hull ${Math.round((this.escort.npc.hull / this.escort.npc.hullMax) * 100)}%` : `${m.title}  (launch from ${findStation(m.from)?.station.name})`;
    return `${what}${away}${clock}`;
  }

  pinned(): string | null {
    const c = career(this.p), job = c.missions.find(m => m.id === c.tracked);
    return job ? '✦ ' + this.objective(job) : null;
  }

  /** Lines for the HUD's job list. */
  objectives(excludePinned = false): string[] {
    const p = this.p, c = career(p);
    const lines = c.missions.filter(m => !excludePinned || m.id !== c.tracked).map(m => this.objective(m));
    if (this.distress) lines.unshift(`Distress: the ${this.distress.npc.name}  hull ${Math.round((this.distress.npc.hull / this.distress.npc.hullMax) * 100)}%  ~${this.distress.reward} cr`);
    if (c.found.length && this.world) {
      const left = this.signals().known.length;
      lines.push(`${this.world.def.name} charted ${Math.round(this.signals().share * 100)}%${left ? `, ${left} signal${left > 1 ? 's' : ''} unscanned` : ''}`);
    }
    if (c.data.length) lines.push(`Survey data: ${c.data.length} finding${c.data.length > 1 ? 's' : ''}, ~${c.data.reduce((a, d) => a + d.value, 0).toLocaleString('en')} cr`);
    return lines;
  }
}

const fmtTime = (s: number) => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/** Something to look at where each site is. */
function buildProp(s: Site): THREE.Object3D {
  const g = new THREE.Group();
  g.position.set(...s.pos);
  const spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.08);
  if (s.kind === 'derelict') {
    const wreck = buildShip('hauler', '#4a4f55');
    wreck.scale.setScalar(2.6);
    wreck.rotation.set(0.6, 1.2, 2.4);
    for (const e of wreck.userData.engines as THREE.Sprite[]) e.visible = false;
    g.add(wreck);
    const blink = glow('#ff5a3a', 26, 2);
    blink.position.set(0, 12, -20);
    g.add(blink);
    g.userData.update = (t: number) => {
      wreck.rotation.x += spin.x * 0.016;
      wreck.rotation.y += spin.y * 0.016;
      blink.visible = !g.userData.scanned && Math.sin(t * 3) > 0.6;
    };
  } else if (s.kind === 'anomaly' || s.kind === 'wake') {
    const color = s.kind === 'anomaly' ? '#9b7bff' : '#5ad2ff';
    const core = glow(color, s.kind === 'anomaly' ? 220 : 120, 1.6);
    const halo = glow(color, 900, 0.35);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(160, 3, 8, 64),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    if (s.kind === 'wake') ring.scale.set(0.5, 0.5, 18);
    g.add(core, halo, ring);
    g.userData.update = (t: number) => {
      const k = 1 + Math.sin(t * 1.3) * 0.15;
      core.scale.setScalar((s.kind === 'anomaly' ? 220 : 120) * k);
      ring.rotation.x = t * 0.21;
      ring.rotation.y = t * 0.13;
    };
  } else if (s.kind === 'cache') {
    const mat = new THREE.MeshStandardMaterial({ color: '#555b4a', roughness: 0.6, metalness: 0.5 });
    for (let i = 0; i < 4; i++) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(9, 6, 14), mat);
      box.position.set((i % 2) * 12 - 6, Math.floor(i / 2) * 8 - 4, (i % 3) * 3);
      box.rotation.set(i * 0.4, i * 0.9, 0);
      g.add(box);
    }
    const blink = glow('#ffb03a', 30, 2);
    g.add(blink);
    g.userData.update = (t: number) => {
      g.rotation.y += spin.y * 0.016;
      blink.visible = !g.userData.scanned && Math.sin(t * 5) > 0.2;
    };
  } else {
    const mat = new THREE.MeshStandardMaterial({ color: '#8d959c', roughness: 0.4, metalness: 0.8 });
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 3, 40, 8), mat);
    const dish = new THREE.Mesh(new THREE.ConeGeometry(12, 6, 16, 1, true), mat);
    dish.position.y = 22;
    const blink = glow('#7fffb0', 40, 2);
    blink.position.y = 26;
    g.add(mast, dish, blink);
    g.userData.update = (t: number) => {
      g.rotation.y = t * 0.2;
      blink.visible = Math.sin(t * 2.2) > 0.85;
    };
  }
  return g;
}
