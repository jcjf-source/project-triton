# Rendering

Everything is generated in code. The pieces live in `src/game/render/`.

| File | What it does |
|---|---|
| `pipeline.ts` | HDR post stack: 4x MSAA half-float scene, light shafts, 6-level bloom, haze from depth, lens flare and dirt, speed blur, eye adaptation, colour grade, ACES tone mapping, dynamic resolution. |
| `planet.ts` | Planets baked on the GPU into PBR maps, ray-marched atmosphere, clouds, rings that cast and catch shadows, night-side city lights. |
| `star.ts` | Boiling, limb-darkened star surface and an animated corona. |
| `sky.ts` | Per-system nebula, dust lanes, galactic band and stars baked into an HDR cubemap, which is also the reflection and fill light for every surface. |
| `materials.ts` | Procedural PBR hull plating (`hullMaterial`), asteroid rock (`rockMaterial`) and `fitUV` for texel density. |
| `glsl.ts` | Shared shader code: simplex noise, fbm, ray-sphere. |

## Performance

- **Dynamic resolution:** the pipeline steps its render scale between 0.6 and 1 from frame times (`Pipeline.scale`).
- **Eye adaptation:** exposure eases toward the scene's log-average brightness, 0.8x to 2.6x (`Pipeline.meter()` reads it in the console).
- **Arrival:** planets show a 256-wide preview and bake full maps in the background (`pumpBakes`, about 100k pixels a frame). Skies bake their expensive nebula at 384 per face; the skies behind a system's gates are baked ahead, one face per frame, once the planets are done (`prewarmSky`, `pumpSkies`). Reflections are built from the small nebula map.
- **Caches:** finished planet maps and skies of recent systems are kept, so going back through a gate or respawning bakes nothing.

`src/game/post.ts` runs the pipeline, then the lens pass (grain, vignette, the gate distortion).

## Making a system look different

Set `look` on a `SystemDef`, using a preset from `LOOKS` in `src/sim/look.ts` (sol, abyssal, emerald, ember, azure, storm, void, gilded, frost, blight) or your own values. It controls the nebula, star count, haze, light shafts, flare, corona, exposure, bloom and colour grade. Leave it out and the look is worked out from `nebula` and `sun`.

Planets take a `kind` and optional `clouds`, `lights`, `ice`, `bands`, `storm`, `streaks`, `rings` and `tilt`. `PLANET_STYLES` in `src/sim/planets.ts` has the solar system (Neptune and Triton included) and a dozen more. Set `air: ''` for no atmosphere. A binary system sets `companion`.

## Using the materials elsewhere

```ts
import { fitUV, hullMaterial } from './render/materials';
const mesh = new THREE.Mesh(fitUV(new THREE.BoxGeometry(4, 2, 8), 6), hullMaterial({ color: '#7d8791' }));
```

Every opaque `MeshStandardMaterial` in a world scene casts and receives sun shadows automatically, within about 800 m of the camera.

## Quality tiers

`src/game/render/quality.ts` picks one of `low`, `medium` or `high` at start-up. Add `?quality=low` (or `medium`, `high`) to the URL to force a tier; the choice is saved in localStorage, and `?quality=auto` clears it. Without a saved choice the tier is guessed from the GPU name: software renderers get `low`, integrated and mobile GPUs `medium`.

Tiers change the pixel-ratio cap, MSAA samples, sun shadow map size, atmosphere ray-march steps, planet map size and sphere density, star cubemap size, and the lowest dynamic render scale. They don't change the look settings, so all tiers should read the same at a glance.
