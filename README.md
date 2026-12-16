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

**Ships:** you start in a Wren. The Ship dealer tab at any station sells three more: the Kestrel interceptor (fast, four guns, tiny hold), the Drayhorse bulk hauler (slow, armored, two and a half times the hold) and the Lantern explorer (fastest cruise, biggest shield). Your upgrades carry over and your old hull is taken in part exchange.

**First run:** fill your hold with rations at Low Harbor, take the Yard Spur lane to Cutter's Yard, and bring back alloy.

## Code

- `src/sim/`: the rules, with no three.js. World data, trading, jump records, saves.
- `src/game/`: everything you see and hear. Flight, combat, rendering, HUD, sound.
- `tests/`: run with `npm test`.

**Spoilers:** `src/sim/seepage.ts` decides what goes wrong and when. Skip it, and the parts of `src/game/game.ts` that use it, if you want to be surprised.

To add a star system, add an entry to `src/sim/systems.ts` and link it with a pair of gates. The tests check that gates connect and nothing is buried in a planet.

All models, textures and sounds are generated in code, so there are no asset files. To hear every engine and weapon without flying, run `npm run dev` and open `/sounds.html`. Ship stats live in `src/sim/hulls.ts`, engine voices in `src/game/engine-voice.ts`.

## Node version

Use Node 22 or 24. Node 23 works but shows an engine warning from vitest. If `npm install` fails with `Cannot read properties of null (reading 'edgesOut')`, use `npm ci`, or `npx npm@11 install` when adding packages.
