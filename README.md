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

To add a star system, write it as a file in `src/sim/starmap/` (copy one of the others), add it to `SYSTEMS` in `src/sim/systems.ts`, and link it with a pair of gates. Give it a faction from `src/sim/factions.ts`, a `look` from `src/sim/look.ts` and planets from `PLANET_STYLES` in `src/sim/planets.ts`. The tests check that gates connect both ways, every system can be reached, every gate and station sits at the end of a lane, and nothing is buried in a planet, a ring or a sun.

### The map

| System | Held by | Gates to | What it looks like |
|---|---|---|---|
| Halden | Halden Freight Compact | Verge, Hearth, Corvane | Warm freight hub, the start |
| Verge | Verge Free Stations | Halden, Brackwater, Glasswing | Magenta storm clouds at the edge of the map |
| Hearth | Hearth Cooperative | Halden, Isolde | Gold light over an ocean world |
| Corvane | Corvane Mining Guild | Halden, Brackwater | Red dwarf, a lava world, two thick asteroid belts |
| Brackwater | Brackwater Free Captains | Corvane, Verge | Sick green haze, a swamp world, a field of wrecks |
| Isolde | Isolde Combine | Hearth, Aurelian | Binary star, ringed violet giant, garden world |
| Aurelian | Sol Directorate | Isolde, Sol | Blue giant over the navy yards |
| Sol | Sol Directorate | Aurelian, Hush | Neptune and Triton up close; Earth, Mars, Jupiter and Saturn down the Inner Lane |
| Glasswing | Glasswing Institute | Verge, Hush | White dwarf and ice fields |
| Hush | Unclaimed | Glasswing, Sol | A dim red star and an almost black sky |

All models, textures and sounds are generated in code, so there are no asset files.

## Node version

Use Node 22 or 24. Node 23 works but shows an engine warning from vitest. If `npm install` fails with `Cannot read properties of null (reading 'edgesOut')`, use `npm ci`, or `npx npm@11 install` when adding packages.
