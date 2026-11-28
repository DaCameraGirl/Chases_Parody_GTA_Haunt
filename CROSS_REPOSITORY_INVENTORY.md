# Chase game consolidation inventory (2026-11-27)

This audit inspected the available local branches and GitHub trees without changing any source repository. `after-dark-edition` is the integration target; `main` and the original public deployment remain separate. Items marked *candidate* are not part of the playable preview yet.

| Source | Branches inspected | Strongest reusable content | Integration decision |
| --- | --- | --- | --- |
| `Chases_Parody_GTA_Haunt` | `main`, `after-dark-edition`, `drain-clown`, `feature/upgraded-character-body`, local `car-driving-wip` | Current browser city, driving, collision, five-stop No-Face route, Costume Debt dialogue side mission, animated carnival, original car and clown GLBs, four GLB Factory drain creatures, HUD/audio/photo mode | Keep this runtime as the base. Port isolated mechanics only; do not merge older branch code. |
| `Chases_Halloween_Heat_Realism` | `main` | Modular Three.js world/character code, Chase Blender source and GLB, face texture workflow, five-stop mission prototype | Rendering pipeline reference. Its character content duplicates the current preview and Chase's design is frozen, so no character replacement. Local `js/world.js` is modified and was left untouched. |
| `haunt-city-halloween-heat` | GitHub `main`; older local clone `HauntCity-HalloweenHeat/main` | Godot 4.3 3D city; Kenney road, commercial building, vehicle and character GLBs; asphalt/brick/concrete PBR sets; pursuit, convoy, zombie and phased Goliath boss AI; shops, inventory, mission manager, four mission definitions and optional jobs; short OGG effects | Port mission and encounter rules deliberately into the browser runtime. Godot scripts cannot run in Three.js. Select individual Kenney models after checking texture references, fit and load cost. The older local clone has user changes and was left untouched. |
| Local unpublished `Documents/Codex/2026-11-05/...glb-factory-3/outputs/horror-roster` | Local production files, outside the three game repos | Editable Blender sources and GLBs for 26 creatures; original Emperor scorpion and spider with rigs, embedded PBR maps and Idle/locomotion/Attack clips | Original creature source identified. Use a performance budget before deploying any 3.7–5.3 MB replacement. Existing preview scorpion is a smaller `GLB_FACTORY` preset export, not the high-detail Emperor production model. |
| Local `Downloads` | Filesystem only | Duplicate `emperor-scorpion.blend` and `scary-clown.blend` | Same production-source candidates; avoid duplicate copies in the game. |
| Local `AGY'S_HAUNT_CITY` | No commits | Build script and CSS; no game-ready 3D models | No import. |

## Asset catalog and provenance

| Category | Best existing candidate | Status / concern |
| --- | --- | --- |
| Player and human characters | Current After Dark Chase plus Quaternius animated body GLBs; Kenney Godot civilians for background population | Current player remains. Quaternius CC0; Kenney CC0. Do not rework Chase's face. |
| Clowns and monsters | Current carnival clown (260,744 B), evil clown (851,964 B); GLB Factory 26-creature roster | Existing encounter logic works. The production clown GLB is 8.6 MB; requires a lower-cost export before consideration. |
| Scorpion and spider | `horror-roster/models/scorpion.glb` (5,338,388 B; 36,784 triangles, 56 bones, Idle/Walk/Attack), `spider.glb` (3,720,168 B; 34,488 triangles, 42 bones, Idle/Crawl/Attack) | Original Blender sources found with model build scripts and validation reports. Both are **candidates**, not currently loaded by the preview. Current 300 KB scorpion stays as distance/low preset model until a measured optimized version is ready. |
| Vehicles | Current original After Dark muscle car; Kenney Godot sports sedan (177,676 B), police car (195,336 B), taxi (175,608 B) | Keep current driving/collision object. Kenney GLBs are candidates for individually attached visuals; verify external texture references before import. |
| City / buildings | Current procedural browser city and carnival; Godot Kenney eight commercial buildings and nine street props/road pieces | Buildings and street props are small enough for targeted, budgeted trials. Godot scene files are not directly portable. |
| Missions and story | Current five-stop original run and Costume Debt; Godot four JSON missions, jobs, mission-state service; existing `MISSION_DESIGN.md` Halloween Heist outline | Build a browser-native campaign using specific objectives, failure/retry/reward/save rules. The Godot definitions are design inputs, not merged code. |
| NPC and enemy behavior | Current No-Face pursuit and drain encounters; Godot civilian, zombie, pursuit vehicle, convoy and phased Goliath boss AI | Port state machines independently after playable mission hooks. Test each enemy in browser. |
| Audio | Current synthesized music and effects; Godot short egg/bat/chainsaw/heartbeat OGG sounds | Current stable loop remains. Effects are candidates after mix and licensing inspection; no duplicate music sources. |
| Textures and lighting | Current procedural asphalt, rain, neon, fog; Godot asphalt, brick and concrete PBR sets | Godot texture files are several MB per set and provenance is not fully recorded in its repository; **hold** until license is confirmed and texture sizes are reduced. |

## Licensing and compatibility

- The GLB Factory roster's `SOURCE-LICENSES.md` says the creature meshes and maps were authored for Chase's game. Its four face-based creatures use modified MediaPipe canonical topology under Apache-2.0; license text lives in the source production folder. The Emperor scorpion and spider do not need that face topology.
- The Godot repository's own code is copyright Angela Hudson, All Rights Reserved. The user has requested reuse of her own projects. Kenney models are CC0 according to Kenney's asset support page. Retain Kenney attribution in this manifest even though CC0 does not require it.
- Do not assume the Godot PBR texture sets have the same license as the Kenney GLBs. Their provenance needs separate verification.
- Source GLBs may have external texture URIs. Inspect each selected file before copying; keep only required texture dependencies. Blender can decimate geometry and resize/bake textures, but preserve rig, material and motion validation.
- Never copy private Chase reference photos or other personal material into the public preview.

## Performance gate

The hosted Edge Medium preview still has startup frame gaps of roughly 100–200 ms in instrumented runs, and an uninstrumented repeated session recorded a 166.7 ms worst frame with 15.7 FPS 1% low. GPU/WebGL flushes, rather than gameplay JavaScript or GLB requests after Start, aligned with several large gaps. The opening cinematic was **not** the sole cause. Large creature swaps and extra texture uploads must wait for measured improvement; no startup fix is claimed here. See `qa/edge-hosted-cold-intro/`, `qa/edge-hosted-cold-no-intro/`, and `qa/startup-edge-hosted-before/`.

Blender 5.1 generated a local Emperor web LOD with 14,057 triangles, 56 bones, three embedded images and the original Idle/Walk/Attack clips. Its 1,626,248-byte output is a 70% byte reduction from the 5,338,388-byte source. A High preset Edge cold comparison reached controls at 51.5 s with this model versus 26.3 s with the current lightweight scorpion. The model looked correct in an encounter capture, but it was **not added to the deployed scene** because that loading cost is unacceptable. The conversion recipe is `tools/optimize_recovered_creature.py`; the generated candidate remains local and untracked.

## Integrated in this checkpoint

- The Kenney sports sedan GLB (177,676 B) and one shared 8,658-byte colormap are attached to the second existing drivable car. It retains the original vehicle movement, entry/exit and collision object; it is fully loaded before controls activate.
- Two Godot mission concepts, **Midnight Run** and **Getaway**, were adapted into browser-native timed side jobs. The rules include checkpoints, a required car for Getaway, failure, retry, cash rewards and local saved completion. Rook's job board is available with **J** or the Jobs button. The original main route and Costume Debt still run; finishing the original route now offers free roam.
- These are two additional playable jobs, **not** a complete ten-mission campaign. Haunted mansion, street racing with competitors, zombies, boss progression and the finale remain unimplemented. The audit did not blindly merge Godot scripts or duplicate source assets.

### Local Edge checkpoint (20 seconds per run, AMD Radeon D3D11)

| Preset / session | Controls ready | Frame p95 | Worst frame | 1% low |
| --- | ---: | ---: | ---: | ---: |
| Low cold | 14.14 s | 33.4 ms | 216.7 ms | 11.2 FPS |
| Low refresh | 2.79 s | 33.8 ms | 299.9 ms | 11.7 FPS |
| Medium cold | 3.03 s | 33.7 ms | 66.6 ms | 19.3 FPS |
| Medium refresh | 1.23 s | 17.0 ms | 70.8 ms | 27.1 FPS |

These noisy short runs do not show a startup fix. The imported sports car has a small file size, but frame pacing remains below the requested target. Full 60-second hosted runs should be repeated after deployment.

### Hosted Edge checkpoint after preview deployment (60 seconds, AMD Radeon D3D11)

| Preset / session | Controls ready | Frame p95 | Worst frame | 1% low |
| --- | ---: | ---: | ---: | ---: |
| Medium cold | 9.42 s | 17.0 ms | 67.7 ms | 27.5 FPS |
| Medium refresh | 3.65 s | 33.1 ms | 66.6 ms | 23.8 FPS |

The hosted browser job test loaded all 11 required models with no missing resources or page errors, completed Midnight Run, saved the reward through refresh, entered and drove the recovered sedan, then exited it. It used QA waypoint placement for the mission route; it does not establish that the whole route is enjoyable or that the other job can be completed by hand. Startup pacing is still inconsistent and remains open.
