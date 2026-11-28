# After Dark Edition handoff

## Branch and deployment

Development branch: `after-dark-edition`. The existing GitHub Pages workflow deploys only `main`, so the public game is not replaced by this branch.

Playable review URL: https://dacameragirl.github.io/Chases_Parody_GTA_Haunt_After_Dark_Preview/ . It is deployed from a separate free GitHub Pages preview repository. The original public game remains at https://dacameragirl.github.io/Chases_Parody_GTA_Haunt/ .

## Implemented milestone

- Connected eastbound road and walkable haunted carnival district with a Ferris wheel, carousel, booths, funhouse, gate, lights, smoke and two additional clown encounters.
- Existing mission map, player controls, vehicles, health, fear, shops and side mission remain in place.
- Procedural skyline with instanced windows, neon signs, wet asphalt materials, puddles, lit props and denser night lighting.
- Original cars have reflective paint, visible seats and trim, functional front and brake lighting, changeable underglow (`U` while driving), and speed-triggered tire smoke on Medium or above.
- Animated title, short opening camera sequence, revised HUD palette, minimap, photo mode (`P`), screenshot (`C`), and Low/Medium/High/Ultra presets.
- Procedural floating-point night environment provides HDR reflections. Bloom is available from Medium upward, dynamic shadows from High upward, and ambient occlusion from Ultra. Low disables all three. Adaptive pixel ratio reacts to measured frame rate.
- Ferris wheel and carousel switch to simpler distant 3D geometry. Creature GLBs now load and replace fallback models progressively after the clown encounters appear.
- Desktop and mobile layouts are both exercised by the browser regression script.

## Run and verify

```powershell
py -3.11 -m http.server 8000
node tests/after-dark-browser.mjs
```

The browser test uses installed Chrome and Playwright. It checks startup, WebGL, walking, car entry and driving, exit, graphics switching, photo capture, carnival interaction and mobile controls. It writes actual screenshots, `gameplay.webm`, and `metrics.json` under `qa/after-dark/`. It uses `?qa=1` to skip the cinematic intro and move to the carnival for repeatable captures. Baseline comparison is made with `baseline-preview.html` generated from the pre-edition commit; this temporary file is not part of the edition.

The same regression also passed against the hosted review URL with zero JavaScript errors and zero missing resources. Set `AFTER_DARK_URL` to that URL and `SKIP_BASELINE=1` to repeat it; the hosted run writes to `qa/hosted-preview/`.

Latest measured local run: startup controls ready in 18,028 ms; first frame after edition setup in 887 ms; 23 MB JavaScript heap; 2 fps on Chrome SwiftShader software WebGL. A separate baseline run in the same browser measured 2 fps. Earlier local and hosted runs loaded in about 9 seconds, so startup time varied substantially. These figures are recorded in [`metrics.json`](qa/after-dark/metrics.json); they do not represent GPU hardware performance. The test reported zero JavaScript errors and zero missing resources.

Evidence: [before](qa/after-dark/before-start.png), [after](qa/after-dark/after-start.png), [carnival](qa/after-dark/carnival-gameplay.png), [mobile](qa/after-dark/mobile-gameplay.png), and [recorded gameplay](qa/after-dark/gameplay.webm). The before and after startup captures use the same 1280 × 720 viewport and the game's initial camera position.

## Known limits and next work

- Wet materials and puddles are glossy, but there are no screen-space planar reflections.
- Cars retain the original geometric silhouettes. They have upgraded material, seat and lighting detail, but do not yet have fully modeled interiors or persistent skid marks.
- Existing clown GLB and procedural rig are reused, with additional attack poses and encounters. A newly sculpted high-detail clown and full navigation AI are not yet present.
- The environment is procedurally generated. Existing GLBs stream progressively, but texture compression and GLB mesh compression are not yet applied.
- The browser test uses Chrome's software WebGL path. Its measured frame rate is a test-environment result, not a claim about device GPU performance. Manual visual review and device-specific performance testing remain necessary before a production replacement.
