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
| Right button or R | Missile (hold a target near the nose to lock) |
| X | Flares |
| B | Cockpit or chase view |
| J | Star chart: see every system and plot a route |
| V | Scanner: pulse for signals, or scan whatever is close |
| H, P or Esc | Pause and show controls |

**Ships:** you start in a Wren. The Ship dealer tab at any station sells four more: the Kestrel interceptor (fast, four guns, tiny hold), the Drayhorse bulk hauler (slow, armored, two and a half times the hold) the Lantern explorer (fastest cruise, biggest shield) and the Bastion heavy gunship (three guns, heavy armour). The dealer shows each one on a turntable and repaints your ship for a small fee. Your upgrades carry over and your old hull is taken in part exchange.

**First run:** fill your hold with rations at Low Harbor, take the Yard Spur lane to Cutter's Yard, and bring back alloy.

## Making a living

- **Trading.** Ten goods. Every station has an economy (agricultural, refinery, mining, research and so on) that sets what is cheap and what is wanted. Buying a station out pushes its price up and dumping a full hold pushes it down; both recover with time. Shortages and gluts come and go every twenty minutes, and the freight wire in each bar says where. The market shows the best price you have seen elsewhere for each good.
- **Jobs.** Each station's board posts courier runs, supply contracts, bounties, escorts and survey jobs, refreshed every fifteen minutes. Finishing jobs builds standing, which unlocks riskier, better paid work. Failing or abandoning one costs standing.
- **Exploration.** Press V in flight to pulse the scanner and mark hidden signals nearby. Fly within 600 m and press V again to scan: derelicts, anomalies, caches and old beacons, some with salvage. Planets can be surveyed from close orbit and landmarks from within 1.5 km. Chart everything in a system for a bonus. Sell the data to any cartographer, for a quarter more outside the system it came from. Death loses unsold data and courier freight.

## Code

- `src/sim/`: the rules, with no three.js. World data, trading, jump records, saves. `trade.ts` is the economy, `missions.ts` the job boards, `exploration.ts` the scanner and its sites, `career.ts` the saved state they share.
- `src/game/`: everything you see and hear. Flight, combat, rendering, HUD, sound.
- `tests/`: run with `npm test`.

Architecture overview: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

**Spoilers:** [docs/GATES.md](docs/GATES.md) and `src/sim/seepage.ts` decide what goes wrong and when, and `src/sim/campaign.ts` (outline in [docs/CAMPAIGN.md](docs/CAMPAIGN.md)) is the story that explains it. Skip them, and the parts of `src/game/game.ts` that use it, if you want to be surprised.

To add a star system, write it as a file in `src/sim/starmap/` (copy one of the others), add it to `SYSTEMS` in `src/sim/systems.ts`, and link it with a pair of gates. Give each station an `economy`; any good it does not price itself is priced from that. Job boards and exploration sites are generated from the system data, so they need nothing extra. Give it a faction from `src/sim/factions.ts`, a `look` from `src/sim/look.ts`, planets from `PLANET_STYLES` in `src/sim/planets.ts`, a `chart` position for the star chart, at least one landmark, a `traffic` level, and optionally `hazards` (radiation, ion or toxic clouds). Stations can pick a `style` (ring, spire, rock, hulk, platform, yard, observatory, beacon, fortress, ship). The tests check that gates connect both ways, every system can be reached, every gate and station sits at the end of a lane, landmarks sit in open space, and nothing is buried in a planet, a ring or a sun.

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

All models, textures and sounds are generated in code, so there are no asset files. To hear every engine and weapon without flying, run `npm run dev` and open `/sounds.html` (or `sounds.html` on the hosted site).

Every push to `main` builds and deploys to GitHub Pages at https://jcjf-source.github.io/project-triton/ (see `.github/workflows/pages.yml`). Production builds use the `/project-triton/` base path set in `vite.config.ts`. Add `?quality=low|medium|high` to the URL to pick a graphics tier. Ship stats live in `src/sim/hulls.ts`, engine voices in `src/game/engine-voice.ts`.

## Node version

Use Node 22 or 24. Node 23 works but shows an engine warning from vitest. If `npm install` fails with `Cannot read properties of null (reading 'edgesOut')`, use `npm ci`, or `npx npm@11 install` when adding packages.
