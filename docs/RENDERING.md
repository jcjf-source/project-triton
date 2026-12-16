# Rendering

Everything is generated in code. The pieces live in `src/game/render/`.

| File | What it does |
|---|---|
| `pipeline.ts` | HDR post stack: 4x MSAA half-float scene, light shafts, 6-level bloom, haze from depth, lens flare, exposure, colour grade, ACES tone mapping. |
| `planet.ts` | Planets baked on the GPU into PBR maps, ray-marched atmosphere, clouds, rings that cast and catch shadows, night-side city lights. |
| `star.ts` | Boiling, limb-darkened star surface and an animated corona. |
| `sky.ts` | Per-system nebula, dust lanes, galactic band and stars baked into an HDR cubemap, which is also the reflection and fill light for every surface. |
| `materials.ts` | Procedural PBR hull plating (`hullMaterial`), asteroid rock (`rockMaterial`) and `fitUV` for texel density. |
| `glsl.ts` | Shared shader code: simplex noise, fbm, ray-sphere. |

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
