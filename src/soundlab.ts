/** Audition the game's sounds at sounds.html without flying anywhere. */
import './style.css';
import './soundlab.css';
import { Sound, type GunKind } from './game/audio';
import type { EngineState } from './game/engine-voice';
import { JUMP_SECONDS } from './game/jump-sound';
import { THEMES, type ScoreScene } from './game/score';
import { CRUISE_CHARGE, HULLS, LANE_SPEED, SHIP_IDS, type ShipId } from './sim/hulls';

const sound = new Sound();
const state: EngineState = { throttle: 0.3, speed: 0.3, boost: false, cruise: 'off', charge: 0, turn: 0, drift: false, alive: false };
let ship: ShipId = 'wren';
let charging = 0;

const lab = document.querySelector<HTMLElement>('#lab')!;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', on?: () => void) => {
  const e = document.createElement(tag);
  e.textContent = text;
  if (on) e.addEventListener('click', () => { sound.start(); on(); });
  return e;
};
const row = (...kids: HTMLElement[]) => {
  const r = el('div');
  r.className = 'row';
  r.append(...kids);
  return r;
};

// The travel and weapon demos should end in silence unless the pilot has
// explicitly started a ship's engine.
const power = el('button', 'Start engine', () => engine(!state.alive));
function engine(on = true) {
  state.alive = on;
  if (!on) {
    state.boost = false;
    state.cruise = 'off';
    state.speed = state.throttle;
  }
  power.textContent = on ? 'Stop engine' : 'Start engine';
}

const shipButtons = SHIP_IDS.map((id) => el('button', `${HULLS[id].name} (${HULLS[id].engine})`, () => {
  engine();
  ship = id;
  mount = 0;
  sound.setEngine(HULLS[id].engine);
  pirateButton.classList.remove('main');
  shipButtons.forEach((b, i) => b.classList.toggle('main', SHIP_IDS[i] === id));
}));
shipButtons[0].classList.add('main');
const pirateButton = el('button', 'Pirate raider (snarl)', () => {
  engine();
  sound.setEngine('snarl');
  pirateButton.classList.add('main');
  shipButtons.forEach((b) => b.classList.remove('main'));
});

const throttle = el('input');
throttle.id = 'throttle';
throttle.type = 'range';
throttle.min = '0';
throttle.max = '1';
throttle.step = '0.01';
throttle.value = String(state.throttle);
throttle.oninput = () => {
  sound.start();
  engine();
  state.throttle = +throttle.value;
  if (!state.boost && state.cruise === 'off') state.speed = state.throttle;
};

const hold = (label: string, set: (v: boolean) => void) => {
  const b = el('button', label);
  const on = () => { sound.start(); engine(); set(true); b.classList.add('main'); };
  const off = () => { set(false); b.classList.remove('main'); };
  b.addEventListener('pointerdown', on);
  b.addEventListener('pointerup', off);
  b.addEventListener('pointercancel', off);
  b.addEventListener('pointerleave', off);
  b.addEventListener('keydown', e => { if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) on(); });
  b.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') off(); });
  b.addEventListener('blur', off);
  return b;
};

type Travel = 'gate' | 'lane' | 'cruise';
let preview: { kind: Travel; t: number } | null = null;
const jump = el('button', 'Play gate jump', () => travel('gate'));
const lane = el('button', 'Play trade lane', () => travel('lane'));
const cruise = el('button', 'Cruise through rings', () => travel('cruise'));
const status = el('span');
status.setAttribute('role', 'status');
const demos = { cruise, lane, gate: jump };
const travelRow = row(...Object.values(demos));
travelRow.className = 'travel';
cruise.className = 'main';

function travel(kind: Travel) {
  // A preview owns the drive until its release, then ordinary throttle resumes.
  state.cruise = 'off';
  state.boost = false;
  state.speed = state.throttle;
  last = performance.now();
  preview = { kind, t: 0 };
  for (const b of Object.values(demos)) b.disabled = true;
  demos[kind].ariaBusy = 'true';
  status.textContent = { gate: 'In transit…', lane: 'Riding the lane…', cruise: 'Charging cruise drive…' }[kind];
  if (kind === 'gate') sound.enterGate(0);
  else if (kind === 'lane') sound.enterLane();
}

function playTravel(trip: NonNullable<typeof preview>, dt: number) {
  const before = trip.t;
  trip.t += dt;
  if (trip.kind === 'gate') {
    sound.transit(trip.t, JUMP_SECONDS, 0, 0);
    if (trip.t < JUMP_SECONDS) return;
    sound.arriveGate();
  } else if (trip.kind === 'cruise') {
    const { speed, cruise, accel } = HULLS[ship].flight;
    const on = trip.t >= CRUISE_CHARGE;
    if (on && before < CRUISE_CHARGE) status.textContent = 'Cruising through two rings…';
    const velocity = on ? cruise - (cruise - speed) * Math.exp(-(trip.t - CRUISE_CHARGE) * accel * .5) : speed;
    sound.flight({
      alive: true, throttle: 1, speed: velocity / speed, cruise: on ? 'on' : 'charging',
      charge: Math.min(1, trip.t / CRUISE_CHARGE), boost: false, drift: false, turn: 0,
    });
    for (const ring of [4.1, 7.1]) {
      if (before < ring && trip.t >= ring) sound.laneRing(velocity / LANE_SPEED);
    }
    if (trip.t < 8.5) return;
    sound.flight({ ...state, alive: true, cruise: 'off' });
  } else {
    const speed = Math.min(1, trip.t / 1.6, Math.max(0, 6 - trip.t));
    sound.laneFlight(speed, 0);
    for (const ring of [1.6, 2.55, 3.5, 4.45]) {
      if (before < ring && trip.t >= ring) sound.laneRing(speed);
    }
    if (trip.t < 6) return;
    sound.leaveLane();
  }
  preview = null;
  for (const b of Object.values(demos)) b.disabled = false;
  demos[trip.kind].ariaBusy = 'false';
  status.textContent = '';
}

const guns: [GunKind, string][] = [['tack', 'Tack Driver'], ['longnail', 'Longnail Repeater'], ['sawtooth', 'Sawtooth Cannon'], ['pirate', 'Pirate blaster']];
let mount = 0;
function shoot(kind: GunKind, count: number) {
  const h = HULLS[ship];
  for (let i = 0; i < count; i++) {
    const muzzle = h.guns[mount++ % h.guns.length];
    sound.fire(kind, {
      side: Math.sign(muzzle[0]), pitch: h.gunPitch, vol: h.guns.length === 1 ? 1.3 : 1, delay: i * h.fireGap,
    });
  }
}
const header = el('header');
const back = el('a', 'Project Triton');
back.href = './';
back.prepend(Object.assign(el('img'), { src: './triton.svg', alt: '' }));
header.append(el('h1', 'Sound Lab'), back);

const mounts = el('div');
mounts.className = 'mounts';
const colours = { tack: '#7fe0ff', longnail: '#e4f4ff', sawtooth: '#ffb050', pirate: '#ff6a2a' };
for (const [kind, name] of guns) {
  const label = el('span', name);
  label.style.borderColor = colours[kind];
  const single = el('button', 'Single', () => shoot(kind, 1));
  const burst = el('button', 'Burst ×8', () => shoot(kind, 8));
  single.ariaLabel = name + ', single';
  burst.ariaLabel = name + ', burst';
  mounts.append(label, single, burst);
}
const range = el('label', 'Throttle');
range.className = 'range';
range.append(throttle);

const system = el('select');
system.ariaLabel = 'Star system';
for (const id of Object.keys(THEMES)) system.append(new Option(id[0].toUpperCase() + id.slice(1), id));
const scene = el('select');
scene.ariaLabel = 'Flight situation';
for (const [id, label] of Object.entries({ dock: 'Docked', flight: 'Flight', lane: 'Lane ride', combat: 'Combat' })) {
  scene.append(new Option(label, id));
}
let music = false;
const play = el('button', 'Play music', () => {
  music = !music;
  play.textContent = music ? 'Stop music' : 'Play music';
  play.classList.toggle('main', music);
  play.ariaPressed = String(music);
});
play.ariaPressed = 'false';
const musicRow = row(system, scene, play);
musicRow.classList.add('score-select');
let split = 0;
system.onchange = () => { split = 0; };

lab.append(
  header,
  el('p', 'Compare manual cruise with a guided lane ride or jump to another system.'),
  travelRow, status,
  el('h2', 'System music'), musicRow,
  row(
    el('button', 'Checkpoint', () => sound.checkpoint(system.value, split++, false)),
    el('button', 'Finish line', () => { sound.checkpoint(system.value, split, true); split = 0; }),
  ),
  el('h2', 'Survey signals'),
  row(
    el('button', 'Derelict', () => sound.discovery('derelict', system.value)),
    el('button', 'Cache', () => sound.discovery('cache', system.value)),
    el('button', 'Beacon', () => sound.discovery('beacon', system.value)),
    el('button', 'Anomaly', () => sound.discovery('anomaly', system.value)),
    el('button', 'Ion wake', () => sound.discovery('wake', system.value)),
  ),
  el('h2', 'Docking and instruments'),
  row(
    el('button', 'Dock clamps', () => sound.clamp()),
    el('button', 'Undock', () => sound.clamp(true)),
    el('button', 'Scanner pulse', () => sound.scanPulse(2)),
    el('button', 'Radio', () => sound.comm()),
    el('button', 'Alarm', () => sound.alarm()),
  ),
  row(
    el('button', 'Buy', () => sound.click('buy')),
    el('button', 'Sell', () => sound.click('sell')),
    el('button', 'Take job', () => sound.click('contract')),
    el('button', 'Reward', () => sound.click('reward')),
  ),
  el('h2', 'Weapons'),
  mounts,
  row(
    el('button', 'Missile launch', () => sound.missileLaunch()),
    el('button', 'Shield hit', () => sound.impact(true)),
    el('button', 'Hull hit', () => sound.impact(false)),
  ),
  el('h2', 'Engines'), row(...shipButtons, pirateButton), range,
  row(
    hold('Hold to boost', (v) => {
      if (v && (preview || state.cruise !== 'off')) return;
      state.boost = v;
      if (state.cruise === 'off') state.speed = v ? HULLS[ship].flight.boost / HULLS[ship].flight.speed : state.throttle;
    }),
    hold('Hold to turn', (v) => { state.turn = v ? 1 : 0; }),
    el('button', 'Cruise on / off', () => {
      if (state.cruise === 'off') { engine(); state.boost = false; state.cruise = 'charging'; charging = 0; }
      else { state.cruise = 'off'; state.speed = state.throttle; }
    }),
    power,
  ),
  el('h2', 'Ship systems'),
  row(
    el('button', 'Your shield struck', () => sound.hurt(true)),
    el('button', 'Your hull struck', () => sound.hurt(false)),
    el('button', 'Explosion', () => sound.boom()),
    el('button', 'Out of energy', () => sound.dry()),
    el('button', 'Shield down', () => sound.shieldDown()),
    el('button', 'Shield up', () => sound.shieldUp()),
    el('button', 'Hull klaxon', () => sound.warning()),
    el('button', 'Target lock', () => sound.lock(true)),
    el('button', 'Collision', () => sound.bump(0.8)),
    el('button', 'Missile lock', () => { sound.lockTick(); setTimeout(() => sound.lockTick(), 200); setTimeout(() => sound.lockSolid(), 400); }),
    el('button', 'Missile warning', () => sound.missileWarn()),
    el('button', 'Flares', () => sound.flare()),
    el('button', 'Fly-by', () => sound.whoosh({ x: 0, y: 0, z: -60 }, 0.8)),
  ),
);

let last = performance.now();
document.addEventListener('visibilitychange', () => {
  last = performance.now();
  if (document.hidden) sound.suspend();
  else sound.wake();
});
const tick = (now: number) => {
  const dt = Math.max(0, Math.min(.1, (now - last) / 1000));
  last = now;
  requestAnimationFrame(tick);
  sound.score(system.value, !music || preview?.kind === 'gate' ? 'silent'
    : preview?.kind === 'lane' ? 'lane' : scene.value as ScoreScene);
  if (preview) return playTravel(preview, dt);
  if (state.cruise === 'charging' && (charging += dt) >= CRUISE_CHARGE) {
    state.cruise = 'on';
    state.speed = HULLS[ship].flight.cruise / HULLS[ship].flight.speed;
  }
  state.charge = Math.min(1, charging / CRUISE_CHARGE);
  sound.flight(state);
};
requestAnimationFrame(tick);
