/** Audition the game's sounds at sounds.html without flying anywhere. */
import './style.css';
import { Sound, type GunKind } from './game/audio';
import type { EngineState } from './game/engine-voice';
import { JUMP_SECONDS } from './game/jump-sound';
import { HULLS, SHIP_IDS, type ShipId } from './sim/hulls';

const sound = new Sound();
const state: EngineState = { throttle: 0.3, speed: 0.3, boost: false, cruise: 'off', charge: 0, turn: 0, drift: false, alive: false };
let ship: ShipId = 'wren';
let charging = 0;

const lab = document.querySelector<HTMLElement>('#lab')!;
lab.style.cssText = 'position:fixed;inset:0;overflow:auto;padding:clamp(16px,5vw,32px);display:grid;gap:16px;align-content:start;max-width:760px;margin:auto';
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', on?: () => void) => {
  const e = document.createElement(tag);
  e.textContent = text;
  if (on) e.addEventListener('click', () => { sound.start(); on(); });
  return e;
};
const row = (...kids: HTMLElement[]) => {
  const r = el('div');
  r.className = 'row';
  r.style.flexWrap = 'wrap';
  r.append(...kids);
  return r;
};

// The travel and weapon demos should end in silence unless the pilot has
// explicitly started a ship's engine.
const power = el('button', 'Start engine', () => engine(!state.alive));
function engine(on = true) {
  state.alive = on;
  if (!on) {
    state.cruise = 'off';
    state.speed = state.throttle;
  }
  power.textContent = on ? 'Stop engine' : 'Start engine';
}

const shipButtons = SHIP_IDS.map((id) => el('button', `${HULLS[id].name} (${HULLS[id].engine})`, () => {
  engine();
  ship = id;
  sound.setEngine(HULLS[id].engine);
  shipButtons.forEach((b, i) => b.classList.toggle('main', SHIP_IDS[i] === id));
}));
shipButtons[0].classList.add('main');
const pirateButton = el('button', 'Pirate raider (snarl)', () => {
  engine();
  sound.setEngine('snarl');
  shipButtons.forEach((b) => b.classList.remove('main'));
});

const throttle = el('input');
throttle.id = 'throttle';
throttle.type = 'range';
throttle.min = '0';
throttle.max = '1';
throttle.step = '0.01';
throttle.value = String(state.throttle);
throttle.style.width = '100%';
throttle.oninput = () => { sound.start(); engine(); state.throttle = state.speed = +throttle.value; };

const hold = (label: string, set: (v: boolean) => void) => {
  const b = el('button', label);
  const on = () => { sound.start(); engine(); set(true); b.classList.add('main'); };
  const off = () => { set(false); b.classList.remove('main'); };
  b.addEventListener('pointerdown', on);
  b.addEventListener('pointerup', off);
  b.addEventListener('pointercancel', off);
  b.addEventListener('pointerleave', off);
  return b;
};

let preview: { kind: 'gate' | 'lane'; t: number } | null = null;
const jump = el('button', 'Play gate jump', () => travel('gate'));
const lane = el('button', 'Play trade lane', () => travel('lane'));
const status = el('span');
status.setAttribute('role', 'status');
status.className = 'note';
status.style.alignSelf = 'center';
jump.className = 'main';

function travel(kind: 'gate' | 'lane') {
  last = performance.now();
  preview = { kind, t: 0 };
  jump.disabled = lane.disabled = true;
  status.textContent = kind === 'gate' ? 'In transit…' : 'Riding the lane…';
  if (kind === 'gate') sound.enterGate(0);
  else sound.enterLane();
}

function playTravel(trip: NonNullable<typeof preview>, dt: number) {
  const before = trip.t;
  trip.t += dt;
  if (trip.kind === 'gate') {
    sound.transit(trip.t, JUMP_SECONDS, 0, 0);
    if (trip.t < JUMP_SECONDS) return;
    sound.arriveGate();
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
  jump.disabled = lane.disabled = false;
  status.textContent = '';
}

const guns: [GunKind, string][] = [['tack', 'Tack Driver'], ['longnail', 'Longnail Repeater'], ['sawtooth', 'Sawtooth Cannon'], ['pirate', 'Pirate blaster']];
let side = 1;
lab.append(
  el('h2', 'Sound lab'),
  el('p', 'Try a jump or ride a lane. Pick a ship to hear its engine alongside the effects.'),
  row(jump, lane, status),
  el('h3', 'Engines'), row(...shipButtons, pirateButton),
  Object.assign(el('label', 'Throttle'), { htmlFor: throttle.id }), throttle,
  row(
    hold('Hold: afterburner', (v) => { if (v && !state.boost) sound.ignite(); state.boost = v; state.speed = v ? 2.2 : state.throttle; }),
    hold('Hold: turn', (v) => { state.turn = v ? 1 : 0; }),
    el('button', 'Cruise on / off', () => {
      if (state.cruise === 'off') { engine(); state.cruise = 'charging'; charging = 0; sound.surge(); }
      else { state.cruise = 'off'; state.speed = state.throttle; sound.release(); }
    }),
    power,
  ),
  el('h3', 'Weapons'),
  row(...guns.map(([k, name]) => el('button', name, () => sound.fire(k, { side: (side *= -1), pitch: HULLS[ship].gunPitch })))),
  row(...guns.slice(0, 3).map(([k, name]) => el('button', `${name}, burst`, () => {
    for (let i = 0; i < 8; i++) setTimeout(() => sound.fire(k, { side: (side *= -1), pitch: HULLS[ship].gunPitch }), i * HULLS[ship].fireGap * 1000);
  }))),
  el('h3', 'Hits and the rest'),
  row(
    el('button', 'Shield hit', () => sound.impact(true)),
    el('button', 'Hull hit', () => sound.impact(false)),
    el('button', 'You: shield', () => sound.hurt(true)),
    el('button', 'You: hull', () => sound.hurt(false)),
    el('button', 'Explosion', () => sound.boom()),
    el('button', 'Out of energy', () => sound.dry()),
    el('button', 'Shield down', () => sound.shieldDown()),
    el('button', 'Shield up', () => sound.shieldUp()),
    el('button', 'Hull klaxon', () => sound.warning()),
    el('button', 'Target lock', () => sound.lock(true)),
    el('button', 'Dock clamps', () => sound.clamp()),
    el('button', 'Undock', () => sound.clamp(true)),
    el('button', 'Collision', () => sound.bump(0.8)),
    el('button', 'Missile lock', () => { sound.lockTick(); setTimeout(() => sound.lockTick(), 200); setTimeout(() => sound.lockSolid(), 400); }),
    el('button', 'Missile launch', () => sound.missileLaunch()),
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
  if (preview) return playTravel(preview, dt);
  if (state.cruise === 'charging' && (charging += dt) >= 2.5) { state.cruise = 'on'; state.speed = 4.5; sound.engage(); }
  state.charge = Math.min(1, charging / 2.5);
  sound.flight(state);
};
requestAnimationFrame(tick);
