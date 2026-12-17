# Architecture

A short map of the codebase for anyone adding to it. Spoiler-free: the gate design lives in [GATES.md](GATES.md).

## Stack

- **three.js 0.187** for rendering, written in **TypeScript** (strict, `noUnusedLocals`, `noUnusedParameters`).
- **Vite** for the dev server and build. **Vitest** for tests.
- No asset files. Every model, texture, shader and sound is generated in code (procedural geometry, `CanvasTexture`, inline GLSL, Web Audio synthesis).
- Plain DOM for menus and the comms log, a 2D canvas overlay for the HUD.

Commands: `npm run dev`, `npm test`, `npm run typecheck`, `npm run build` (typecheck + bundle).

## Layout

```
index.html          <canvas id="game"> + <div id="ui">, loads src/main.ts
src/main.ts         Creates Game, exposes it as window.triton in dev builds
src/style.css       Menus, comms log, prompt
src/sim/            The rules. No three.js, no DOM. Fully unit-testable.
  types.ts          World data shapes (SystemDef, StationDef, GateDef, LaneDef...) and JumpRecord
  systems.ts        SYSTEMS: every star system as plain data. START_STATION, findStation()
  starmap/          One file per star system (Halden and Verge still live in systems.ts)
  factions.ts       FACTIONS: who holds each system, with a colour and a blurb
  route.ts          jumpRoute(), routeGate(), visitedSystems() for the star chart
  traffic.ts        Clear straight routes for station traffic
  hazards.ts        Hazard zones (radiation, ion, toxic) and what they do per second
  pilot.ts          Pilot (the save file), newPilot(), recordJump(), roll(), stat tables
  trade.ts          Goods, prices, buy/sell/repair/upgrade
  rumors.ts         Bar talk per station
  seepage.ts        Gate horror director (spoilers, see GATES.md)
  save.ts           localStorage save/load with validation
  rng.ts            mulberry32 step(), makeRng(), string hash()
src/game/           Everything you see and hear
  game.ts           Game: the state machine and frame loop (title, docked, flying, lane, transit, dead)
  world.ts          World: builds one system's scene (sky, sun, planets, stations, gates, lanes, rock fields)
  stations.ts       Station shapes other than the classic ring (StationDef.style)
  hazards.ts        The glowing cloud that marks a hazard zone
  landmarks.ts      Landmark meshes (SystemDef.landmarks): wrecks, buoys, mirror arrays, rigs, dead rings
  starchart-ui.ts   The star chart (J in flight, a tab when docked) and route plotting
  system-card.ts    The title card that fades in when you arrive in a system
  ships.ts          Procedural ship meshes, glow sprites, dispose()
  combat.ts         Ship, Shots, Sparks, and the NPCs (Pirate, Hauler, Follower, Passerby)
  flight.ts         FlightBody arcade flight model, steer(), lead()
  post.ts           Post (composer: render, bloom, output, Lens shader) and Tunnel (gate transit shader)
  hud.ts            Canvas HUD, markers, comms log (say())
  ui.ts             Title, station and pause menus
  input.ts          Keyboard and mouse
  comfort.ts        Reduced-motion flag and flash-safe gate effect curves
  audio.ts          Sound: synthesised engine, wind, drone and one-shot effects
tests/              sim.test.ts (world data, trade, jumps, gates, saves), flight.test.ts
```

## How it fits together

**The sim/game split is the main rule.** `src/sim` holds the state that gets saved and the decisions that matter, and never imports three.js or touches the DOM. `src/game` reads and mutates that state and draws it. New rules go in `sim` with a test; new visuals go in `game`.

**Pilot is the save.** Everything that persists lives on the `Pilot` object and is written to `localStorage` under `project-triton.pilot` on dock and on jump. `loadPilot` rejects saves whose `version` is not 1, so bump the version and add a migration if you change the shape incompatibly. Any randomness that has to survive a reload is drawn with `roll(p)`, which advances `p.rng`. Cosmetic randomness uses `Math.random()`.

**One system is loaded at a time.** `Game.enterSystem(id)` disposes the old `World` and builds a new one from `SYSTEMS[id]`, then rebuilds the player ship, NPCs, pirate zones and the nav list. Shared effects (`Shots`, `Sparks`) are recreated with each scene.

**Game modes.** `title → docked ⇄ flying ⇄ lane`, `flying → transit → flying` (gates), `flying → dead → docked`. `Game.frame()` dispatches on the mode. `F` runs whatever `findUse()` found nearby: dock (650 m), gate (750 m) or lane (450 m).

**Gates.** `enterGate()` records a `JumpRecord`, asks `afterJump()` what goes wrong (if anything), saves, then builds the destination behind the white flash while the `Tunnel` shader plays. `arrive()` puts you 420 m in front of the paired gate facing the system's first station, then applies the gate event.

**Rendering.** `WebGLRenderer` with a logarithmic depth buffer (systems are ~40 km across, units are metres) and ACES tone mapping. Each system bakes its nebula sky into a cube render target that doubles as the environment map. `Post` runs RenderPass → UnrealBloom → OutputPass → Lens. The Lens shader's `wrong` uniform is driven by the current system's seepage. Custom shaders include three's `logdepthbuf` chunks, which any new `ShaderMaterial` drawn in the world must also do.

**Audio.** One `AudioContext`, created on the first click. Continuous layers (engine, wind, drone) are set every frame through `Sound.ambience(engine, wind, drone)`; everything else is a short synthesised one-shot.

## Conventions

- Plain data for content. Add a system by adding an entry to `SYSTEMS` and linking it with a pair of gates (`to` / `toGate` on both sides). Tests check that gates pair up and nothing sits inside a planet.
- Vectors in data are `Vec3` tuples; convert with `v3()` from `world.ts`.
- Short files, short names, comments that say why. Prose in game text is British-leaning, plain, understated.
- Keep `three` out of `src/sim`. Keep tests deterministic: seed the pilot, never rely on `Math.random()` in sim code.
- Node 22 or 24. Use `npm ci` if `npm install` errors.
