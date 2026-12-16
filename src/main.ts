import './style.css';
import './story.css';
import { Game } from './game/game';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const ui = document.querySelector<HTMLElement>('#ui')!;

try {
  const game = new Game(canvas, ui);
  game.start();
  // Handy in the browser console while developing. Stripped from builds.
  if (import.meta.env.DEV) Object.assign(window, { triton: game });
} catch (e) {
  console.error(e);
  ui.textContent = 'Project Triton could not start. It needs a browser with WebGL 2 and hardware acceleration turned on.';
}
