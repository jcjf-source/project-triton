import './style.css';
import './story.css';
import './title.css';
import './touch.css';
import './flight.css';
import './station.css';
import './photo.css';
import './trials.css';
import './docking.css';
import { Game } from './game/game';
import { enableOffline } from './game/offline';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const ui = document.querySelector<HTMLElement>('#ui')!;

try {
  const game = new Game(canvas, ui);
  game.start();
  void enableOffline();
  requestAnimationFrame(() => document.getElementById("boot")?.remove());
  // Handy in the browser console while developing. Stripped from builds.
  if (import.meta.env.DEV) Object.assign(window, { triton: game });
} catch (e) {
  console.error(e);
  const boot = document.getElementById('boot')!;
  boot.className = 'error';
  boot.textContent = 'Project Triton could not start. It needs a browser with WebGL 2 and hardware acceleration turned on.';
}
