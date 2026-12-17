/**
 * Sound lab: open /sounds.html under `npm run dev` (sounds.html on the hosted site) to audition every engine and weapon
 * without flying anywhere. Not part of the game build.
 */
import './style.css';
import { Sound, type GunKind } from './game/audio';
import type { EngineState } from './game/engine-voice';
import { HULLS, SHIP_IDS, type ShipId } from './sim/hulls';

const sound = new Sound();
const state: EngineState = { throttle: 0.3, speed: 0.3, boost: false, cruise: 'off', charge: 0, turn: 0, drift: false, alive: true };
let ship: ShipId = 'wren';
let charging = 0;

const lab = document.querySelector<HTMLElement>('#lab')!;
lab.style.cssText = 'position:fixed;inset:0;overflow:auto;padding:32px;display:grid;gap:20px;align-content:start;max-width:760px';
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

const shipButtons = SHIP_IDS.map((id) => el('button', `${HULLS[id].name} (${HULLS[id].engine})`, () => {
  ship = id;
  sound.setEngine(HULLS[id].engine);
  shipButtons.forEach((b, i) => b.classList.toggle('main', SHIP_IDS[i] === id));
}));
shipButtons[0].classList.add('main');
const pirateButton = el('button', 'Pirate raider (snarl)', () => {
  sound.setEngine('snarl');
  shipButtons.forEach((b) => b.classList.remove('main'));
});

const throttle = el('input');
throttle.type = 'range';
throttle.min = '0';
throttle.max = '1';
throttle.step = '0.01';
throttle.value = String(state.throttle);
throttle.style.width = '100%';
throttle.oninput = () => { sound.start(); state.throttle = state.speed = +throttle.value; };

const hold = (label: string, set: (v: boolean) => void) => {
  const b = el('button', label);
  const on = () => { sound.start(); set(true); b.classList.add('main'); };
  const off = () => { set(false); b.classList.remove('main'); };
  b.addEventListener('pointerdown', on);
  b.addEventListener('pointerup', off);
  b.addEventListener('pointerleave', off);
  return b;
};

const guns: [GunKind, string][] = [['tack', 'Tack Driver'], ['longnail', 'Longnail Repeater'], ['sawtooth', 'Sawtooth Cannon'], ['pirate', 'Pirate blaster']];
let side = 1;
lab.append(
  el('h2', 'Sound lab'),
  el('p', 'Everything here is synthesised live. Pick a ship, drag the throttle, hold the buttons.'),
  el('h3', 'Engines'), row(...shipButtons, pirateButton),
  el('label', 'Throttle'), throttle,
  row(
    hold('Hold: afterburner', (v) => { if (v && !state.boost) sound.ignite(); state.boost = v; state.speed = v ? 2.2 : state.throttle; }),
    hold('Hold: turn', (v) => { state.turn = v ? 1 : 0; }),
    el('button', 'Cruise on / off', () => {
      if (state.cruise === 'off') { state.cruise = 'charging'; charging = 0; sound.surge(); }
      else { state.cruise = 'off'; state.speed = state.throttle; sound.release(); }
    }),
    el('button', 'Engine off / on', () => { state.alive = !state.alive; }),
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
const tick = (now: number) => {
  const dt = (now - last) / 1000;
  last = now;
  if (state.cruise === 'charging' && (charging += dt) >= 2.5) { state.cruise = 'on'; state.speed = 4.5; sound.engage(); }
  state.charge = Math.min(1, charging / 2.5);
  sound.flight(state);
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);
