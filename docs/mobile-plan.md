# Infinite Ride on a phone

The previous build exposed digital steering on glass and showed a fully posed guitarist the instant the player pressed G. The first acceptance run is a real ride from rest, a controlled bend, a stop, a dismount, a performance and a return to the same motorcycle.

## Order of work

1. Measure response with repeatable fixed-step traces. At 72 km/h the old full input took 175 ms to yaw the right way and drifted another 5.35° on release. Target under 100 ms to begin turning and under 2° of drift. Keep tire saturation, weight transfer, countersteer and wet grip in the simulation. Give the rider progressive speed assistance under sustained steering and an analog thumb surface that reaches both locks. Recheck low speed, opposite turns, brake and throttle together, and off-road recovery.
2. Stage the camera, motorcycle and person in the actual chase view. Check silhouette, elbow and boot contact, body weight in turns, changing suspension travel and luggage. Follow the guitar from its case through removal, play and return. Look at the middle of the transition as well as the endpoints.
3. Use distribution rules for plants, separate the layers of forest and ridge, clear sight lines around the road and vary verge detail. Combine authored road markings with scanned surface detail. Compare clear, wet, moving, stopped and distant views, including the cost of streaming new ground.
4. Recompose the HUD around two thumbs. Show an oriented route preview at the top without revealing undiscovered destinations. Put speed, brake, steering and throttle in consistent positions. Keep walking, lens controls, the instrument, trips, work and saves operable without a keyboard.
5. Gate simulation on a phone or tablet running the installed web app in landscape. Pause and clear held inputs on rotation or backgrounding. Verify the install guide, icon set, manifest, offline shell and update path under /infiniteride/. Retain the storage keys and absolute coordinates of existing journeys.
6. Run automated checks, inspect browser frames, exercise the public URL after deployment and record any remaining device checks separately. Phone emulation cannot establish native install behavior, frame pacing or sustained thermals on a particular handset.

## Research applied

[OpenAI’s game development case study](https://openai.com/index/next-generation-game-development/) and [Playco’s prototyping workflow](https://openai.com/index/playco-game-prototyping-with-astra/) informed the use of small parallel changes, reproducible input traces and in-engine comparisons during iteration. The acceptance test is the ride itself.

[Epic’s procedural generation framework](https://dev.epicgames.com/documentation/en-us/unreal-engine/procedural-content-generation-overview-for-unreal-engine) describes spatial data and point attributes. Here the equivalent controls are deterministic seed, local slope, distance to asphalt and density. [NVIDIA’s asset production notes](https://developer.nvidia.com/blog/how-painkiller-rtx-uses-generative-ai-to-modernize-game-assets-at-scale/) informed separate checks for diffuse color, surface normals and roughness. Source scans come from [Poly Haven](https://polyhaven.com/license).

[Apple’s game control guidance](https://developer.apple.com/videos/play/wwdc2024/10085/) informs thumb reach, touch feedback and uncluttered primary actions. [Installation guidance](https://web.dev/learn/pwa/installation) and [orientation lock support](https://developer.mozilla.org/en-US/docs/Web/API/ScreenOrientation/lock) inform the platform-specific install flow and an independent rotation guard.

## Release record

The [mobile review](release.md) records the two published revisions, simulation and browser results, actual in-game frames and the checks that still need physical hardware.
