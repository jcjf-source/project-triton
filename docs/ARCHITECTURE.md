# Architecture

A short map of the codebase for anyone adding to it. Spoiler-free: the gate design lives in [GATES.md](GATES.md).

## Stack

- **three.js 0.187** for rendering, written in **TypeScript** (strict, `noUnusedLocals`, `noUnusedParameters`).
- **Vite** for the dev server and build. **Vitest** for tests.
- Procedural geometry, textures, inline GLSL and Web Audio synthesis. The install manifest and icons are the only static art files.
- Plain DOM for menus, instruments, touch controls and comms, plus a 2D canvas for the reticle, radar and projected markers.

Commands: `npm run dev`, `npm test`, `npm run typecheck`, `npm run build` (typecheck + bundle).

## Layout

```
index.html          <canvas id="game"> + <div id="ui">, loads src/main.ts
src/main.ts         Creates Game, exposes it as window.triton in dev builds
src/*.css           Shared theme, title, station, story, flight, touch and photo layouts
src/art/            WebP sheets for ports, contacts, equipment and survey logs
public/             App manifest and icons (PNG sizes exported from triton.svg)
scripts/            Offline worker template and Playwright smoke tests
src/sim/            The rules. No three.js, no DOM. Fully unit-testable.
  types.ts          World data shapes (SystemDef, StationDef, GateDef, LaneDef...) and JumpRecord
  systems.ts        SYSTEMS: every star system as plain data. START_STATION, findStation()
  starmap/          One file per star system (Halden and Verge still live in systems.ts)
  hidden.ts         Gates that are on no chart, and gatesFrom() for routes that may use them (spoilers)
  discovery.ts      Clues, marked and woken gates, and what each pilot's chart shows
  factions.ts       FACTIONS: who holds each system, with a colour and a blurb
  route.ts          jumpRoute(), routeGate(), visitedSystems() for the star chart
  traffic.ts        Clear straight routes for station traffic
  hazards.ts        Hazard zones (radiation, ion, toxic) and what they do per second
  pilot.ts          Pilot (the save file), newPilot(), recordJump(), roll(), stat tables
  trade.ts          Goods, prices, buy/sell/repair/upgrade
  rumors.ts         Bar talk per station
  exploration.ts    Seeded sites and surveys, data sales and the pilot’s log
  field-notes.ts    Site reports and endings keyed by system and site order
  seepage.ts        Gate horror director (spoilers, see GATES.md)
  save.ts           Versioned saves and in-memory fallback
  backup.ts         Extra validation for imported pilot files
  rng.ts            mulberry32 step(), makeRng(), string hash()
src/game/           Everything you see and hear
  game.ts           Game: the state machine and frame loop (title, docked, flying, lane, transit, dead, cutscene)
  world.ts          World: builds one system's scene (sky, sun, planets, stations, gates, lanes, rock fields)
  stations.ts       Station shapes other than the classic ring (StationDef.style)
  berth.ts          The hangar bay hung from every station, its doors, clamps and lights
  docking.ts        Docking and launch scenes: shots, timing, letterbox and skip
  hazards.ts        The glowing cloud that marks a hazard zone
  landmarks.ts      Landmark meshes (SystemDef.landmarks): wrecks, buoys, mirror arrays, rigs, dead rings
  starchart-ui.ts   The star chart (J in flight, a tab when docked) and route plotting
  system-card.ts    The title card that fades in when you arrive in a system
  ships.ts          Procedural ship meshes, glow sprites, dispose()
  combat.ts         Ship, Shots, Sparks, and the NPCs (Pirate, Hauler, Follower, Passerby)
  flight.ts         FlightBody arcade flight model, steer(), lead()
  navigation.ts     Lane routing, clearance waypoints, approach and braking
  destinations.ts   Local nav sorting, duplicate markers and first lane hints
  trials.ts         Time trials, ring crossings, splits, medals and local records
  trial-ui.ts       Illustrated courses, live timer and results
  post.ts           Post (pipeline and lens) and Tunnel (gate transit)
  render/           GPU sky and planet baking, lighting, infrastructure, batching and post effects
  hud.ts            Canvas HUD, markers, comms log (say())
  marker-layout.ts  Label placement and collision avoidance
  instruments.ts    DOM flight gauges, target and objective panels
  cockpit.ts        First-person canopy and instrument housing
  ui.ts             Title, dialogs, pilot files, local Nav and pause menus
  station-ui.ts     Station services, briefing, trading and shipyard
  contacts.ts       Speaker portraits, dialogue and port illustrations
  inventory.ts      Commodity and equipment tiles
  career-ui.ts      Market, contracts, port news and survey panels
  survey-ui.ts      Shared survey reader for stations and the flight pause menu
  photo.ts          Paused orbit camera and HUD-free image export
  input.ts          Keyboard, mouse and held pointers
  touch.ts          Touch deck, pointer capture and gesture cancellation
  preferences.ts    Steering, touch mode, audio and motion settings
  offline.ts        Secure production service worker registration
  comfort.ts        Reduced-motion flag and flash-safe gate effect curves
  audio.ts          Web Audio graph, listener, nearby traffic and mixer
  motor.ts          Stereo resonance loops generated once per player engine
  afterburner-sound.ts  Ignition and release for each engine
  panel-sound.ts    Instruments, switches, scan signatures and checkpoints
  score.ts          System themes and audio-clock scheduling
  weapon-sound.ts   Gunfire and missile launch
  jump-sound.ts     Gate latches, drive, transit field and trade lane pulses
tests/              Simulation, rendering settings, flight controls, navigation and saves
```

## How it fits together

**The sim/game split is the main rule.** `src/sim` holds the state that gets saved and the decisions that matter, and never imports three.js or touches the DOM. `src/game` reads and mutates that state and draws it. New rules go in `sim` with a test; new visuals go in `game`.

**Pilot is the save.** `Checkpoints` stores the pilot in `localStorage` under `project-triton.pilot` at docks, after purchases, at launch and on jumps. If access fails it holds an independent serialised checkpoint for the tab. Preferences and quality are device-specific. Older version 1 pilots can omit ship, career or story fields. Add a migration for incompatible changes. Use `roll(p)` for randomness that must survive a reload.

**Offline builds.** The Vite build hashes the public files, both HTML entry points, bundles and worker template. The scoped worker caches that release on install, serves only the listed files and cleans up older Triton releases within its own scope on activation. Its normal waiting phase lets existing tabs finish using their release. Development uses Vite directly.

**Flight trials** use the normal ship, camera, steering and boost model with a temporary pilot. The trial branch returns before traffic, career and combat updates. Its only records are per-course split times in `triton.trials.v1.*` with an in-memory fallback. The main save guard also skips trials.

**Survey stories** use the existing `career.found` IDs. Keep the order of the random draws in `sitesIn` stable to preserve the positions and rewards pilots already know. The survey log unlocks its ending when all hidden sites in a system are found. The complete-chart bonus also requires planetary and landmark scans.

**Audio** advances on the Web Audio clock. The music scheduler looks half a second ahead and skips notes after stalls. Add a theme and field notes alongside each new system. The browser sound check renders the real mixer at 44.1 and 48 kHz, including stereo effects folded to mono.

**One system is loaded at a time.** `Game.enterSystem(id)` disposes the old `World` and builds a new one from `SYSTEMS[id]`, then rebuilds the player ship, NPCs, pirate zones and the nav list. Shared effects (`Shots`, `Sparks`) are recreated with each scene.

**Game modes.** `title → docked ⇄ flying ⇄ lane`, `flying → transit → flying` (gates), `flying → dead → docked`. Docking and launching pass through `cutscene` unless the pilot turned scenes off. `Game.frame()` dispatches on the mode. `F` runs whatever `findUse()` found nearby: dock (650 m), gate (750 m) or lane (450 m).

**Docking scenes.** `approach()` plays a scene and calls `dock()` when it ends, so deliveries, story events and the save all wait until the ship is on the pad. `launch()` saves and plots the course first, then plays its scene, then hands over the helm and fires the story's launch beat. A `DockingScene` only answers where the ship and camera are at a given time; `Game.frameCutscene()` applies it. Nothing can hit the player meanwhile. Shots are written in bay space (see `berth.ts`), so they work at every station. Give a new station style a `DROP` there that clears its lowest wide parts.

**Gates.** `enterGate()` records a `JumpRecord`, asks `afterJump()` what goes wrong (if anything), saves, then builds the destination behind the white flash while the `Tunnel` shader plays. `arrive()` puts you 420 m in front of the paired gate facing the system's first station, then applies the gate event.

**Rendering.** `WebGLRenderer` uses logarithmic depth for systems tens of kilometres across. Custom materials that interact with depth need three's `logdepthbuf` chunks. `Post` combines the [rendering pipeline](RENDERING.md) with a final lens pass. On context loss, flight pauses and GPU resources are released. On recovery, the sky and planet textures are regenerated around the existing simulation state.

**Navigation.** The chart chooses a gate by jump count. A tracked contract supplies its next local stop, and the campaign supplies a fallback. `fastestLane` considers connected lane segments, including approach costs. `followCourse` advances the ship through obstacle-clearance points, lane entry and braking. The pilot chooses when to dock or jump.

**Audio.** One `AudioContext`, created on the first click. Continuous layers (engine, wind, drone) are set every frame through `Sound.ambience(engine, wind, drone)`; everything else is a short synthesised one-shot.

## Conventions

- Plain data for content. Add a system by adding an entry to `SYSTEMS` and linking it with a pair of gates (`to` / `toGate` on both sides). Tests check that gates pair up and nothing sits inside a planet.
- Vectors in data are `Vec3` tuples; convert with `v3()` from `world.ts`.
- Short files, short names, comments that say why. Prose in game text is British-leaning, plain, understated.
- Keep `three` out of `src/sim`. Keep tests deterministic: seed the pilot, never rely on `Math.random()` in sim code.
- Node 22 or 24. Use `npm ci` if `npm install` errors.
