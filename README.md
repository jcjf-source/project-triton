# Project Triton

A just-for-fun space game in the spirit of Freelancer: haul freight, dodge pirates, take the gates. Built with three.js and TypeScript.

Something is off about the gates. Don't worry about it.

## Play

```sh
npm install
npm run dev
```

Then open the address it prints. You need a desktop browser with WebGL 2, a mouse and a keyboard.

| Control | Action |
|---|---|
| Mouse | Steer toward the cursor |
| Left button | Fire at the cursor |
| W / S, A / D, Q / E | Throttle, strafe, roll |
| Shift / C / Z | Afterburner, cruise, drift |
| F | Dock, enter a lane, or use a gate |
| N / G | Next destination, autopilot to it |
| T | Next target |
| H, P or Esc | Pause and show controls |

**First run:** fill your hold with rations at Low Harbor, take the Yard Spur lane to Cutter's Yard, and bring back alloy.

## Code

- `src/sim/`: the rules, with no three.js. World data, trading, jump records, saves.
- `src/game/`: everything you see and hear. Flight, combat, rendering, HUD, sound.
- `tests/`: run with `npm test`.

Architecture overview: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

**Spoilers:** [docs/GATES.md](docs/GATES.md) and `src/sim/seepage.ts` decide what goes wrong and when. Skip them, and the parts of `src/game/game.ts` that use it, if you want to be surprised.

To add a star system, add an entry to `src/sim/systems.ts` and link it with a pair of gates. The tests check that gates connect and nothing is buried in a planet.

All models, textures and sounds are generated in code, so there are no asset files.

## Node version

Use Node 22 or 24. Node 23 works but shows an engine warning from vitest. If `npm install` fails with `Cannot read properties of null (reading 'edgesOut')`, use `npm ci`, or `npx npm@11 install` when adding packages.
