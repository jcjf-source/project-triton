# Project Triton

A just-for-fun space game in the spirit of Freelancer: haul freight, dodge pirates, take the gates. Built with three.js and TypeScript.

Something is off about the gates. Don't worry about it.

## Play

```sh
npm install
npm run dev
```

Open the address it prints in a browser with WebGL 2 and hardware acceleration. Use a mouse and keyboard, a touchscreen, or choose your control scheme in Settings.

**First flight** — Marta Quell at Low Harbor sends you on your first jump. Launch and tap **Auto** or press **G**. Your ship will ride the Main Lane toward the Verge Gate. At the gate, tap the amber prompt or press **F** to jump, then come back the same way and dock at Low Harbor for your reward and the next job.

### Touch controls

| Control | Action |
|---|---|
| Stick and slider | Steer and set the throttle. Release the stick to fly straight. |
| Nav and Auto | Pick a destination and fly there automatically. Steering by hand takes over. |
| Amber prompt | Dock, ride or leave a lane, or jump through a gate. |
| Fire and Boost | Hold either or both while steering. |
| Target, missile and flare | Cycle contacts, lock a hostile near the nose, fire a missile or evade an incoming one. |
| Scan | Look for signals or scan the nearest discovery. |
| More | Choose cockpit or chase view, cruise, drift, strafe or roll. |
| Chart and Pause | Plan a trip, review the radio log, take photos or adjust controls. |

Both orientations work. In Settings, turn on **Touch stick on the right** to swap the helm and weapons. You can also adjust steering sensitivity, pitch inversion, aim assistance, camera motion, master volume and music. Change graphics quality at the title screen. Try Low if your device runs hot or struggles to keep up.

**Nav** filters the local list by ports, gates, sites and lanes. A blue lane name shows the first shortcut Auto plans to take. A station stays under Ports even when it is also your story destination.

### Keyboard and mouse

| Control | Action |
|---|---|
| Mouse or arrow keys | Steer the ship |
| Left button | Fire at the cursor |
| W / S, A / D, Q / E | Throttle, strafe, roll |
| Shift / C / Z | Afterburner, cruise, drift |
| F | Dock, enter a lane, or use a gate |
| L | Open local navigation and select a destination |
| N / G | Next destination, autopilot to it |
| T | Next target |
| Right button or R | Missile (hold a target near the nose to lock) |
| X | Flares |
| B | Cockpit or chase view |
| Space / M | Toggle mouse steering / mute audio |
| J | Star chart: see every system and plot a route |
| V | Scanner: pulse for signals, or scan whatever is close |
| H, P or Esc | Pause and show controls |

### Flight trials

Choose **Flight trials** on the title screen for a timed run without risking your pilot. Each course lends you a different hull. The first ring starts the clock. Pass through the amber rings in order, boost on straight sections and release before tight turns. You can turn back through a missed ring. Fly too far off course and you return to the last ring with the clock running.

Use **Pause → Retry** or press **R** for a fresh start. Beat the gold, silver or bronze times or race your own splits. Best times are local to the browser and stored separately from career backups.

### Docking scenes

Docking and launching play a short scene through the station's hangar. You see it in full the first time you visit a station each session, then a shorter cut. Press **F**, **Space**, **Enter** or **Esc**, or tap **Skip**, to go straight to the station or the helm. **Settings → Docking scenes** can always play the full or short cut, or turn them off. With camera motion reduced, the camera holds still and shots fade into each other.

### Your pilot

The game saves locally when you dock, launch, trade or jump. Continue returns to your last station. If the browser denies storage, a station warning tells you that your progress lasts only for this tab. Use **Station menu → Download pilot backup** before leaving. To move your pilot between devices, open **Pilot files** on the title screen and choose the JSON file. You can review the pilot and download the previous save before confirming a replacement.

On a secure production site, the first visit caches the game for offline play where supported. The flight manual shows when the game is ready offline. Use your browser's **Install** or **Add to Home Screen** option. An installed app may have separate storage, so keep a pilot backup. Close all game tabs and reopen to pick up a newly installed release.

Open **Photo mode** from Pause or the station menu. Drag or use the arrow keys to orbit. Pinch, scroll or use + and − to zoom. Hide the ship for a landscape shot. **Save** downloads a PNG without controls.

You start in a Wren. Under **Ships** you can inspect four more hulls on a turntable. The Kestrel has four guns and a tiny hold, the Drayhorse carries two and a half times as much cargo as the Wren, the Lantern has the fastest cruise and strongest shields, and the Bastion has heavy armour. Your upgrades carry over and the dealer takes your old hull in part exchange.

Drag a ship to turn it, or focus its preview and use the left and right arrow keys. The shipyard shows how an upgrade changes your hold, shields or sustained damage. The market previews your remaining credits and the profit or loss on a sale. In **Jobs**, choose **Local** for work in this system or sort by pay, jumps, risk or ship fit.

## Making a living

- **Trading.** Ten goods. Every station has an economy (agricultural, refinery, mining, research and so on) that sets what is cheap and what is wanted. Buying a station out pushes its price up and dumping a full hold pushes it down; both recover with time. Shortages and gluts come and go every twenty minutes, and the freight wire in each bar says where. The market shows the best price you have seen elsewhere for each good.
- **Jobs.** The station board posts courier runs, supply contracts, bounties, escorts, recoveries and surveys every fifteen minutes. Use **Track** to pin one job and select the next stop on launch or arrival. An explicit route from the chart takes priority. Finishing work builds standing, which unlocks riskier, better paid work. Failing or abandoning a job costs standing.
- **Exploration.** Press V in flight to pulse the scanner and mark hidden signals nearby. Fly within 600 m and press V again to scan: derelicts, anomalies, caches and old beacons, some with salvage. Planets can be surveyed from close orbit and landmarks from within 1.5 km. Chart everything in a system for a bonus. Sell the data to any cartographer, for a quarter more outside the system it came from. Death loses unsold data and courier freight.
- **Off the chart.** Not every system is on the map. Bar talk, landmarks, finished survey logs and the story can point to a gate nobody lists, and so can a scanner pulse in the right empty place. Fly out to the faint carrier and scan it to wake the gate. Leads appear as a **?** on the star chart.
- **Survey log.** Read recovered clues under **Pause → Survey log** or at a station under **Survey**. Every system has a story told through its hidden signals. Find them all in any order for the ending. Selling the data leaves your log intact.

## Code

- `src/sim/`: the rules, with no three.js. World data, trading, jump records, saves. `trade.ts` is the economy, `missions.ts` the job boards, `exploration.ts` the scanner and its sites, `career.ts` the saved state they share.
- `src/game/`: everything you see and hear. Flight, combat, rendering, HUD, sound.
- `tests/`: run with `npm test`.

Architecture overview: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

**Spoilers:** `src/sim/hidden.ts` and [docs/HIDDEN.md](docs/HIDDEN.md) give away the systems that are not on the map. [docs/GATES.md](docs/GATES.md) and `src/sim/seepage.ts` decide what goes wrong and when, and `src/sim/campaign.ts` (outline in [docs/CAMPAIGN.md](docs/CAMPAIGN.md)) is the story that explains it. Skip them, and the parts of `src/game/game.ts` that use it, if you want to be surprised.

To add a star system, write it as a file in `src/sim/starmap/` (copy one of the others), add it to `SYSTEMS` in `src/sim/systems.ts`, and link it with a pair of gates. Give each station an `economy`; any good it does not price itself is priced from that. Job boards and exploration sites are generated from the system data, so they need nothing extra. Give it a faction from `src/sim/factions.ts`, a `look` from `src/sim/look.ts`, planets from `PLANET_STYLES` in `src/sim/planets.ts`, a `chart` position for the star chart, at least one landmark, a `traffic` level, and optionally `hazards` (radiation, ion or toxic clouds). Stations can pick a `style` (ring, spire, rock, hulk, platform, yard, observatory, beacon, fortress, ship). To hide a system, set `hidden: true`, give it one gate out, and list the gate in to it in `src/sim/hidden.ts` instead of in its host's `gates`. Add a clue for it in `src/sim/discovery.ts`. The tests check that gates connect both ways, every system can be reached, every gate and station sits at the end of a lane, landmarks sit in open space, and nothing is buried in a planet, a ring or a sun.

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

The game generates the 3D world, sound effects and music in code. Original AI-generated interface illustrations are bundled as WebP sheets in `src/art/`. The install manifest and home-screen icons live in `public/`.

Open the [Sound Lab](https://jcjf-source.github.io/project-triton/sounds.html) or run `npm run dev` and visit `/sounds.html`. **Cruise through rings** plays the charge, lock, two manual crossings and release. **Play trade lane** runs a faster guided ride. **Play gate jump** plays the full interstellar jump. In flight, you can hear each hoop by flying through its opening in either direction, even without engaging the lane.

Try a single shot or an eight-shot burst with each weapon. Pick a ship to compare gun mounts, pitch and rate of fire. **Stop engine** lets you hear the weapons on their own.

Choose a system and a flight situation, then **Play music** to hear the local theme. Change the situation while it plays to hear the arrangement respond. Checkpoints and the five survey sounds follow the selected system’s key.

Every push to `main` builds and deploys to GitHub Pages at https://jcjf-source.github.io/project-triton/ (see `.github/workflows/pages.yml`). Production builds use the `/project-triton/` base path set in `vite.config.ts`. Add `?quality=low|medium|high` to the URL to pick a graphics tier. Ship stats live in `src/sim/hulls.ts`, engine voices in `src/game/engine-voice.ts`.

## Running checks

Run `npm test` for the simulation and control tests. `npm run build` typechecks, bundles both HTML entry points and generates the offline asset list. Use `npm run preview` to serve the build at the production base path.

The browser checks use Playwright with software WebGL. Run `npx playwright install chromium` once, or set `CHROMIUM_PATH` to an installed Chromium executable. Start the corresponding server in another terminal before each group.

| Server | Checks |
|---|---|
| `npm run dev -- --port 5199 --strictPort` | `npm run smoke:desktop`, `npm run smoke:mobile`, `npm run smoke:gates`, `npm run smoke:docking`, `npm run smoke:sound`, `npm run smoke:worlds`, `npm run smoke:trials`, `npm run smoke:hidden` |
| `npm run preview -- --port 5198 --strictPort` after building | `npm run smoke:offline` |

Set `TRITON_URL` to override the server address, including a trailing slash. The default build URL for offline checks is `http://localhost:5198/project-triton/`. Set `TRITON_SHOTS` to a directory to capture each system during the worlds check. These tests emulate touch and graphics resets. Frame rates, thermal behaviour and platform-specific gestures still need checking on actual phones.

## Node version

Use Node 22 or 24. Node 23 works but shows an engine warning from vitest. If `npm install` fails with `Cannot read properties of null (reading 'edgesOut')`, use `npm ci`, or `npx npm@11 install` when adding packages.
