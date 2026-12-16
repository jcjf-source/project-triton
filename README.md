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
| V | Scanner: pulse for signals, or scan whatever is close |
| H, P or Esc | Pause and show controls |

**First run:** fill your hold with rations at Low Harbor, take the Yard Spur lane to Cutter's Yard, and bring back alloy.

## Making a living

- **Trading.** Ten goods. Every station has an economy (agricultural, refinery, mining, research and so on) that sets what is cheap and what is wanted. Buying a station out pushes its price up and dumping a full hold pushes it down; both recover with time. Shortages and gluts come and go every twenty minutes, and the freight wire in each bar says where. The market shows the best price you have seen elsewhere for each good.
- **Jobs.** Each station's board posts courier runs, supply contracts, bounties, escorts and survey jobs, refreshed every fifteen minutes. Finishing jobs builds standing, which unlocks riskier, better paid work. Failing or abandoning one costs standing.
- **Exploration.** Press V in flight to pulse the scanner and mark hidden signals nearby. Fly within 600 m and press V again to scan: derelicts, anomalies, caches and old beacons, some with salvage. Planets can be surveyed from close orbit. Sell the data to any cartographer, for a quarter more outside the system it came from. Death loses unsold data and courier freight.

## Code

- `src/sim/`: the rules, with no three.js. World data, trading, jump records, saves. `trade.ts` is the economy, `missions.ts` the job boards, `exploration.ts` the scanner and its sites, `career.ts` the saved state they share.
- `src/game/`: everything you see and hear. Flight, combat, rendering, HUD, sound.
- `tests/`: run with `npm test`.

**Spoilers:** `src/sim/seepage.ts` decides what goes wrong and when. Skip it, and the parts of `src/game/game.ts` that use it, if you want to be surprised.

To add a star system, add an entry to `src/sim/systems.ts` and link it with a pair of gates. Give each station an `economy`; any good it does not price itself is priced from that. Job boards and exploration sites are generated from the system data, so they need nothing extra. The tests check that gates connect and nothing is buried in a planet.

All models, textures and sounds are generated in code, so there are no asset files.

## Node version

Use Node 22 or 24. Node 23 works but shows an engine warning from vitest. If `npm install` fails with `Cannot read properties of null (reading 'edgesOut')`, use `npm ci`, or `npx npm@11 install` when adding packages.
