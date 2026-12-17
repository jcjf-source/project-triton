# Rendering

The 3D world is generated in code in `src/game/render/`. The interface uses original WebP illustration sheets from `src/art/`.

| File | What it does |
|---|---|
| `pipeline.ts` | Half-float scene where supported, hardware MSAA by tier, light shafts, 6-level bloom, depth haze, lens flare, speed blur, eye adaptation, colour grade, ACES tone mapping and dynamic resolution. |
| `planet.ts` | Planets baked on the GPU into PBR maps, ray-marched atmosphere, clouds, rings that cast and catch shadows, night-side city lights. |
| `star.ts` | Boiling, limb-darkened star surface and an animated corona. |
| `sky.ts` | A tileable 3D noise volume for gas and dust, nearby galaxies, sRGB cubemap baking, a screen-space sky, reflections and star clusters. |
| `assembly.ts` | Rigid part batching, bevelled plates and distant ship silhouettes. |
| `infrastructure.ts` | Instanced lane rings, position lamps, gate coils and housings. |
| `materials.ts` | Procedural PBR hull plating (`hullMaterial`), asteroid rock (`rockMaterial`) and `fitUV` for texel density. |
| `glsl.ts` | Shared shader code: simplex noise, fbm, ray-sphere. |

## Performance

- **Quality** controls pixel ratio, shadow resolution, atmosphere steps, texture sizes and MSAA limits. The renderer chooses a sample count supported by both the colour and depth formats. WebGL 2 devices without renderable half floats use 8-bit colour and a hemisphere fill. The lens pass smooths edges when hardware multisampling is unavailable.
- **Dynamic resolution** steps between 0.6 and 1 from frame times, with a lower bound of 0.5 on Low. The title and station cap at 30 Hz. Full-screen stations and title dialogs hold their backdrops while map bakes continue. Paused scenes redraw on demand.
- **Bloom** uses four bilinear samples to reconstruct the separable tent filter at each upsampling step. The weights account for the fractional offset of the source texels, including odd dimensions after a resize.
- **Eye adaptation:** exposure eases toward the scene's log-average brightness, 0.8x to 2.6x (`Pipeline.meter()` reads it in the console).
- **Arrival** uses 256 or 512 pixel planet previews while full maps bake in strips (`pumpBakes`, about 100k pixels per frame). Sky faces are 512, 768 or 1024 pixels. The sky is sampled by view direction so it stays continuous at diagonal camera angles. Bright stars and clusters are drawn separately. Reflections use a small filtered copy. On High, `pumpSkies` prepares connecting systems one face per frame after the planets finish.
- **Geometry** uses full detail near the camera. At a distance each civilian or pirate uses a single silhouette, and lane lights and rings are drawn in batches. Rigid ship and station parts that share a material are merged before rendering.
- **Caches** keep a bounded number of recent planet maps and skies. GPU-only textures, partial bake jobs and reflections must be discarded on WebGL loss and rebuilt on restoration.

`src/game/post.ts` runs the pipeline and then the lens pass. In transit the tunnel samples the destination sky through the opening. Photo mode hides the HUD and captures the rendered buffer in the same tick as the draw.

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
