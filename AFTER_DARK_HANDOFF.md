# After Dark Edition handoff

## Branch and deployment

Development branch: `after-dark-edition`. The existing GitHub Pages workflow deploys only `main`, so the public game is not replaced by this branch.

Playable review URL: https://dacameragirl.github.io/Chases_Parody_GTA_Haunt_After_Dark_Preview/ . It is deployed from a separate free GitHub Pages preview repository. The original public game remains at https://dacameragirl.github.io/Chases_Parody_GTA_Haunt/ .

## Implemented milestone

- Rebuilt the looping music as a pre-rendered 7.2-second Web Audio buffer with one persistent source, a limiter and separate music/effects gains. The QA buffer has 317,520 samples, a 0.155 peak and a 0.00022 seam jump. Gameplay QA observed one source while walking, driving and entering the carnival; it verified the two gain controls independently.
- Refit Chase's own 3D head to the animated body's neck and corrected the embedded portrait's orientation and frontal UV projection in memory. The source portrait remains inside `chase.glb`; no separate private image is shipped. Review captures are in `qa/chase-review/`.
- Frame profiling separates simulation and renderer work. On the tested GPU, the slow end of the gameplay update is about 1 ms, while rendering and browser frame pacing dominate. Low/Medium now skip postprocessing, dynamic shadows, district point lights, excess rain updates and nonessential smoke. Presets use stable light counts to prevent shader compilation hitches during the drive.
- Connected eastbound road and walkable haunted carnival district with a Ferris wheel, carousel, booths, funhouse, gate, lights, smoke and two additional clown encounters.
- Existing mission map, player controls, vehicles, health, fear, shops and side mission remain in place.
- Procedural skyline with instanced windows, neon signs, wet asphalt materials, puddles, lit props and denser night lighting.
- The first drivable car now uses an original, batched 3D muscle car GLB with bodywork, tinted cabin, seats, rims and exhaust. Its existing driving group, entry radius and collision code remain in place. Other cars retain their existing visuals and lighting. Underglow (`U`) and tire smoke remain available.
- One carnival drain clown now uses an original 3D GLB with modeled face, hair, suit, gloves and shoes. Its existing drain emergence, pursuit, attack and damage logic remain in place.
- Animated title, short opening camera sequence, revised HUD palette, minimap, photo mode (`P`), screenshot (`C`), and Low/Medium/High/Ultra presets.
- Procedural floating-point night environment provides HDR reflections on High and Ultra. Bloom starts at High; dynamic shadows and ambient occlusion are reserved for Ultra. Low and Medium use stable, simpler lighting and no postprocessing. Adaptive pixel ratio reacts to measured frame rate.
- Ferris wheel and carousel switch to simpler distant 3D geometry. Creature GLBs now load and replace fallback models progressively after the clown encounters appear.
- Desktop and mobile layouts are both exercised by the browser regression script.

## Run and verify

```powershell
py -3.11 -m http.server 8000
node tests/after-dark-browser.mjs
```

The browser test uses installed Chrome and Playwright. It checks startup, WebGL, walking, car entry and driving, exit, graphics switching, photo capture, carnival interaction and mobile controls. It writes actual screenshots, `gameplay.webm`, and `metrics.json` under `qa/after-dark/`. It uses `?qa=1` to skip the cinematic intro and move to the carnival for repeatable captures. Baseline comparison is made with `baseline-preview.html` generated from the pre-edition commit; this temporary file is not part of the edition.

The local and hosted desktop/mobile regression passed with zero JavaScript errors and zero missing resources. The hosted run loaded in 16.0 seconds with a cold browser cache; [its metrics](qa/hosted-preview/metrics.json), [startup](qa/hosted-preview/after-start.png), [carnival](qa/hosted-preview/carnival-gameplay.png), and [mobile view](qa/hosted-preview/mobile-gameplay.png) are saved. That regression runner uses SwiftShader, so its 2 fps result is only a software smoke test. To repeat the hosted check, set `AFTER_DARK_URL` to the preview URL and `SKIP_BASELINE=1`.

### Real GPU drive profile

Chrome headless used ANGLE D3D11 on **AMD Radeon(TM) Graphics (0x00001506)** at 1920 × 1080. The seven-second drive starts at `(20, 20)`, holds W for 3 seconds, steers with D and W for 0.75 seconds, then holds W for 3.25 seconds into the carnival. `?qa=1&baseline-models` keeps the old car and clown visuals for the before run. Both runs use the same inputs and final rendering logic. Their endpoints vary with frame pacing, especially on High and Ultra. FPS is `1000 / median frame interval`; p95 is the slow frame interval.

| Preset | Old models median FPS | New models median FPS | New p95 frame | New visual assets ready | JS heap at end |
| --- | ---: | ---: | ---: | ---: | ---: |
| Low | 54 | 55 | 27 ms | 7.0 s | 30 MB |
| Medium | 38 | 31 | 44 ms | 3.3 s | 39 MB |
| High | 24 | 22 | 86 ms | 14.2 s | 34 MB |
| Ultra | 12 | 10 | 212 ms | 19.0 s | 30 MB |

These are individual runs, not a statistically stable benchmark. Loading varies with HTTP cache and shader compilation; only JavaScript heap was measurable, not GPU memory. Low and Medium clear a 30 FPS median on this GPU, but their slower frames remain visible. High and Ultra are not playable settings on this integrated GPU. The 60 FPS hardware target remains unverified.

Raw results: [before Low/Medium](qa/performance-tuned-carnival-before/metrics.json), [before High/Ultra](qa/performance-optimized-before-high/metrics.json), [after all presets](qa/performance-optimized-after/metrics.json). The [recorded Medium drive](qa/performance-optimized-after/medium-drive.webm) is actual browser gameplay. Exact camera pose comparisons: [car before](qa/model-comparison/car-before.png), [car after](qa/model-comparison/car-after.png), [clown before](qa/model-comparison/clown-before.png), [clown after](qa/model-comparison/clown-after.png), [camera coordinates](qa/model-comparison/camera-poses.json). Chase review views: [front](qa/chase-review/front-close.png), [side](qa/chase-review/side-close.png), [full body](qa/chase-review/full-body.png).

### Chase head correction

The prior head mesh measured near the intended size but was sunk into the shoulder geometry, leaving only a small visible portion. The correction raises the attachment, adjusts its width and height against each body variant's full bone hierarchy scale, and restores a neck bridge after removal of the duplicate skinned head. The portrait is now restricted to the front hemisphere; the rear has skin and hair. Costume masks and hats follow the animated head anchor rather than fixed body coordinates. The browser capture test checks head size and neck overlap during idle, walking, disguise, disguised walking, and on both body variants. It also performs the real Costume Crypt interaction.

Review captures: [front](qa/chase-review/front-close.png), [side](qa/chase-review/side-close.png), [rear](qa/chase-review/rear-close.png), [full body](qa/chase-review/full-body.png), [normal gameplay distance](qa/chase-review/gameplay-distance.png), [walking](qa/chase-review/walking.png), [disguised](qa/chase-review/disguise-full-body.png), [disguised walking](qa/chase-review/disguised-walking.png), [alternate body unmasked](qa/chase-review/man-variant-unmasked.png), and [measured checks](qa/chase-review/measurements.json). The facial likeness remains for user visual approval.

The same capture and measurement test passed against the live GitHub Pages preview on an AMD Radeon D3D11 browser session. The [hosted measurements](qa/hosted-chase-review/measurements.json), [full body](qa/hosted-chase-review/full-body.png), [gameplay distance](qa/hosted-chase-review/gameplay-distance.png), and [disguise](qa/hosted-chase-review/disguise-full-body.png) are captured from the deployed build; the remaining angles are in that directory.

## Known limits and next work

- Wet materials and puddles are glossy, but there are no screen-space planar reflections.
- The new car has visible seats but no fully modeled working interior or persistent skid marks. The other cars still use their original geometric silhouettes.
- The new carnival clown is more detailed than the original encounter model but retains the stylized look of the game. Full navigation AI and cinematic skeletal attacks are not yet present.
- The new GLBs are small and use no external textures; the car uses eight material batches and the clown uses 20. Draco mesh compression and compressed textures are not applied.
- Hardware performance varies. Low and Medium are the intended settings for the tested integrated AMD GPU; High and Ultra remain expensive there. Chase's facial likeness awaits the user's visual approval from the front, side and full-body captures.
