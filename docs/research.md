# Tools, libraries and applied research

[Team brief](CODEX.md) · [Architecture](build-plan.md) · [Art and sound sources](assets.md) · [World generation](world.md)

## Decisions for the first implementation

Use a static Three.js client. Keep the current browser study's zero-build entry until a bundler solves a concrete packaging problem. The renderer, editing tools and optional experiments have different delivery requirements. Only ship what the active scene uses. The links below are reading material. The game should have no runtime dependency on these sites.

| Need | Use | What the agent must prove |
| --- | --- | --- |
| Render | [Three.js r180](https://github.com/mrdoob/three.js/tree/r180) is pinned in the optional study with its MIT notice. Use [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html), physically based materials, a prefiltered environment and a local sun shadow. | Ship one Three instance. Inspect sRGB colour, normals and roughness in a controlled test. Keep simulation independent of WebGL. Compare real GPU frames with the reference, including the visor, belly pan and night lamps. |
| Model and animate | Blender, native constraints and Python automation for repeated setup, baking, turntables and export. Use the [Blender glTF exporter](https://github.com/KhronosGroup/glTF-Blender-IO), [validator](https://github.com/KhronosGroup/glTF-Validator) and [glTF Transform CLI](https://gltf-transform.dev/cli) offline. | A repeatable export recipe, socket names and metres survive the round trip. Inspect before reducing, compare after baking animation and check every LOD. |
| Load | Introduce [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html), [KTX2Loader](https://threejs.org/docs/pages/KTX2Loader.html) and [meshoptimizer](https://github.com/zeux/meshoptimizer) only with the first compressed kit. | Match addons and transcoders to the pinned release. Map the bare three import to the local vendor file or bundle it at build time. Use local decoder paths. Validate on a clean nested URL including decoder failure. Benchmark meshopt before adding a second geometry codec. |
| Generate and render plants | Generate deterministic plot data in a [Worker](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers). Transfer typed arrays. Batch by species, material and plot via [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html). | Transfer ownership of buffers once, drop late generations, recompute instance bounds and cull whole clusters. No single global batch that is always visible. |
| Collision | Keep the dedicated bike solver. Start with road height samples, broad-phase cells and capsule sweeps. Profile [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) for complex static meshes. Trial [Rapier JS](https://rapier.rs/docs/user_guides/javascript/getting_started_js/) only if moving rigid props justify WASM. | Compare CPU and bytes on identical streets. A single system owns the bike pose. A general physics engine alone will not provide the intended motorcycle feel. |
| Sound | Web Audio, [context resume](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/resume) on a deliberate gesture, predecoded effects, gain ramps. Trial [AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet) if synthesis blocks input. | Keep a scheduled-buffer path. Test first note, interruption, muted launch, wheel inertia and playback after phone rotation. |
| Controls and saves | DOM, CSS safe areas, [Pointer Events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events), Canvas 2D map, IndexedDB for discoveries, receipts and JPEGs. | One action model handles keyboard, trackpad and touch. Pointer cancellation never leaves throttle open. Branching into an unexplored area reveals only visited cells. |
| Verification | Node test runner for seeded fixtures. [Playwright emulation](https://playwright.dev/docs/emulation) for input and layout smoke tests, then real hardware for heat, audio latency and GPU quality. | Attach a result per tier. Keep any browser test dependencies in dev tooling. The optional study runs Node tests without installing packages. |
| Delivery | [Pages source settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) and [limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). | Use a static branch root initially or a runtime-only Pages artifact. Verify all URLs inside /infiniteride/. Keep the published site below 1 GB and monitor the soft 100 GB/month bandwidth allowance. Never ship secrets or original high-resolution authoring assets. |

### Team skills

Start with the task-specific instructions checked into this repository. A Codex runner can read the named SKILL.md directly if skill discovery is unavailable. No outside agent package is required. See [Codex skills](https://developers.openai.com/codex/skills/) for the general format.

| Select | When to use it |
| --- | --- |
| [model-tourer](../.agents/skills/model-tourer/SKILL.md) | Blockout, hard surfaces, rider rig, baked animation, GLB and material review |
| [stream-world](../.agents/skills/stream-world/SKILL.md) | Road graph, terrain, loading, distant views, scale and deterministic replay |
| [ride-handling](../.agents/skills/ride-handling/SKILL.md) | Bike tuning, steering, tyre grip, hill contact and lean |
| [play-guitar](../.agents/skills/play-guitar/SKILL.md) | Guitar input, Web Audio, trackpad behaviour, touch and accessible performance |
| [travel-life](../.agents/skills/travel-life/SKILL.md) | Stops, on-foot interaction, camera, map, hourly earnings and durable receipts |
| [release-ride](../.agents/skills/release-ride/SKILL.md) | Static paths, hardware testing, delivery budgets and regression evidence |

## What to take from the tutorials

The three video notes below come from available transcripts. The linked time cues are navigation aids. Instagram's public Reel pages did not yield playable material in this research pass. No claims here rely on watching a Reel, and no creator's assets or music are included.

| Source | Concrete application to this game | What to check independently |
| --- | --- | --- |
| [Level Higher · building a browser game with Claude and Codex](https://www.youtube.com/watch?v=BoQ8FteZZ6A) · 24 Dec 2026 | Revisit [road iteration](https://www.youtube.com/watch?v=BoQ8FteZZ6A&t=207s), [model references](https://www.youtube.com/watch?v=BoQ8FteZZ6A&t=388s), [sound](https://www.youtube.com/watch?v=BoQ8FteZZ6A&t=553s) and [first-player testing](https://www.youtube.com/watch?v=BoQ8FteZZ6A&t=579s). Give the model agent a scale sheet and one explicit defect per review. Ask a fresh player to find a café and play a chord without coaching. | Speed impressions need road-scale cues and a replay. Verify dimensions against the vehicle spec, even when drawings look consistent. |
| [Deep Vector · full Three.js game tutorial](https://www.youtube.com/watch?v=oYoi67-O1B8) | Batch visible repeats, reserve solid collision for things that affect movement and drive sound from events. For example, a fern can bend visually while a tree trunk blocks the bike. | Profile draw calls and collision time separately. Verify terrain and props share a coordinate frame after every rebase. |
| [DesignCode · Blender and agent-assisted 3D](https://www.youtube.com/watch?v=lCyQ717DuzQ) | Use repeatable Blender operations for mesh naming, material variations and export. Inspect [the handoff to the browser](https://www.youtube.com/watch?v=lCyQ717DuzQ&t=214s). A local Blender Python script can provide the same review loop without requiring a live bridge. | Retain editable source and test the exported binary with real light. Check rig axes, cloth deformation and thin reflective details at riding distance. |
| [Shane Brumback · procedural grass and wind in Three.js](https://www.shanebrumback.com/tutorials/endless-procedural-grass-field.html) | Move wind into the vertex shader, anchor motion at roots and use world coordinates for field continuity. Reserve the dense band for nearby shoulders and footpaths. | A world-space gust must survive a 512 m origin shift without a phase jump. Compare fill cost with the grass pass disabled. |

The [vehicle sheet](vehicle.md#modelling-references-for-the-next-team) adds specialist motorcycle, tread and rigging demonstrations. The [handling notes](dynamics.md) link to the dynamics and fixed-step sources. Use the [asset list](assets.md) to decide what to make, adapt or source under a documented licence.
