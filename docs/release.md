# Infinite Ride | Browser and mountain release

[Play on desktop or landscape mobile](https://jedix420.github.io/infiniteride/) · [Controls](../README.md) · [Asset credits](../web/CREDITS.md) · [Pass profile and measurements](world.md)

The same build runs in a tab and as an installed app. The visor switches to the rider’s viewpoint, with a working instrument panel and rear camera on the WebGL motorcycle. Adaptive rendering turns off mirror updates when it drops to battery saver. The software path and missing-model fallback keep play available at lower detail.

New journeys include the mountain road. Select **Mountain pass** at the title or pause menu to move to the climb. Old journeys retain their world and start a separate trip when using this shortcut. Browser profiles and devices keep separate saves.

Run `node tools/offline.mjs` after editing any public file. Run `node tools/mobile.mjs` for local desktop, touch, standalone and controller checks. Pass the public URL to repeat against Pages. Run `node tools/review.mjs studio . studio 1152x648`, `node tools/review.mjs mountain . summits 1152x600` or `node tools/review.mjs helmet . cockpit 1152x648` for local in-engine inspection. The deployment uses the root of `gh-pages` and the static file set in [the packaging tool](../tools/package.mjs).

## Verification for 0c01d0bf6a91

[Source](https://github.com/JEDIx420/infiniteride/commit/0c01d0bf6a91da90305cbb1a0942750183341fd5) · [Pages artifact](https://github.com/JEDIx420/infiniteride/commit/6b5ff8e9cc20392ea9e50a99b5fc49486ec1a729) · [Previous deployment](https://github.com/JEDIx420/infiniteride/commit/40734ad776e0b4a966ed694fec3eaddc52099b9b)

The clean package passed 58 tests on Node 24.3.0 and 59 with the ten-day straight-line endurance simulation. These include the scripted wet pass replay, terrain clearance, steering head movement under suspension load, saved-world separation and complete offline file list. The Pages ZIP contains 16,222,353 bytes in a 10,431,528-byte archive.

A [local, cold browser profile](review/pass/local.json) on an Apple M4 Mac used Chrome 160.0.8195.45 with Metal, WebGL 2, the default adaptive setting and a 1280 × 800 window at device scale 1. The start control enabled at 1.34 seconds with 11,344,136 encoded resource bytes recorded. The [180-frame sample](review/pass/frames.json) at the stationary café approach measured 16.7 ms median and p95 intervals between animation callbacks. This is a short render check in headless Chrome. Resource timing totals exclude the service worker’s own requests. They do not establish live cold transfer size, sustained riding frame rates, peak graphics memory or handset performance.

These are local in-engine captures using the packaged assets. The first pair uses a plain inspection background. The second pair shows the playable road and atmospheric ridges above the valley.

| Touring rig | Rider close-up |
| --- | --- |
| ![Three-quarter view](review/pass/quarter.jpg) | ![Unhelmeted face and collar](review/pass/portrait.jpg) |
| **Upper bend at 843 m** | **Summit at 918 m** |
| ![Bend with chevrons](review/pass/bend.jpg) | ![Summit descent](review/pass/summit.jpg) |

### Public site

GitHub reported a successful Pages build. The public HTML, service worker, motorcycle code, tourer rig and compressed bike matched the packaged files byte for byte. The [live Chrome run](review/pass/live.json) captured 33 frames with no page or installation errors, including keyboard steering, gamepad emulation, touch braking, the mountain shortcut, saved journeys from generator 2, photography, guitar play, remount and portrait suspension. The service worker for cache `e6745d28a6781ba3` handled the offline reload. A separate local 568 × 320 check exercised simultaneous gas and steering, braking, packing the guitar and swapping the hand controls.

The public captures below show desktop Chrome at 1280 × 800 and mobile emulation at 844 × 390 on the same M4. Portrait, standalone, the iPhone guide and controller input were simulated in Chrome. Safari, real phones, controller hardware and thermal endurance remain unverified.

| Desktop title | Desktop visor |
| --- | --- |
| ![Browser title and mountain shortcut](review/pass/desktop-title.jpg) | ![Rider's view and instruments](review/pass/desktop-visor.jpg) |
| **Mobile chase** | **Mobile ascent** |
| ![Roadside at 369 m](review/pass/phone-mountain.jpg) | ![Bend advisory and throttle](review/pass/browser-approach.jpg) |

# Archived mobile-only release

[Install the game](https://jedix420.github.io/infiniteride/) · [Changes and research](mobile-plan.md) · [Touch controls](../README.md)

The installed game targets mobile landscape only. The desktop page and mobile browser tabs provide installation and save export. A mobile browser may keep its own storage partition. On a device that cannot lock rotation, the app pauses and hides the scene when turned upright.

The installation page uses a real game frame from the poster exercise. The [texture register](assets.md) identifies two CC0 scans. To rebuild the original icons and installer QR, run `npm install --prefix build/icon --no-audit --no-fund qrcode@1.5.4 sharp@0.34.5` then `node tools/icons.mjs`.

## Published build and evidence

The [source snapshot](https://github.com/JEDIx420/infiniteride/commit/849df0e1eb77) produced the [Pages release](https://github.com/JEDIx420/infiniteride/commit/10068129b0db0850332db0bd7fed8d5174502169). GitHub reported a successful build and the public HTML matched the archive. The 4,187,057-byte ZIP expands to 9,140,432 bytes of game files.

On an Apple M4 Mac with Node 24.3.0 the clean snapshot passed 49 standard tests and 50 with endurance enabled. The [steering fixture](dynamics.md) measures simulation time. At a constant 72 km/h, the first positive heading arrived after 67 ms and heading increased another 0.63° in the second after release. Input device latency is outside that measurement. All three exported GLBs passed glTF validation with zero errors and warnings. The main GLB contains 16 clips.

The [public browser run](review/mobile/report.json) used Chrome 160.0.8195.45 on that Mac with an emulated 844 × 390 phone. Chrome reported zero installation errors. The service worker handled a reload with networking disabled. The run exercised directional changes under throttle, dragging over to the brake, opening the map, portrait suspension, backgrounding, cruise, dismount, guitar and remount without page errors. The [installer](review/mobile/phone-install.jpg) and the following gameplay frames were captured by the browser. The extraction frame is from the same package served locally. The other three are from the public site.

| Left input | Right input |
| --- | --- |
| ![Leaning left](review/mobile/left.jpg) | ![Leaning right](review/mobile/right.jpg) |
| **Lifting the guitar from its case** | **Strumming on the roadside** |
| ![Case open](review/mobile/unpack-0.68.jpg) | ![Playing](review/mobile/strum.jpg) |

The distant ridges use exaggerated relief while the playable terrain retains its graded road heights. Faces, architecture and plants remain stylized in close views. This review does not establish photorealism or sustained frame rates on a handset.

## Verify the mobile build

Use Node 22+, Chrome and Puppeteer Core. Set CHROME and PUPPETEER_PATH if needed. Use a fresh Chrome profile for browser installation checks. Change the cache identifier in sw.js for each public application update. A waiting worker activates after clients of the previous release have closed.

```sh
node tools/mobile.mjs
node tools/review.mjs small . controls 568x320
node tools/review.mjs activity . activities 844x390
node tools/review.mjs ride . day 844x390
node tools/review.mjs scenery . regions 1024x540
node tools/review.mjs install-art . poster 1600x900
node tools/mobile.mjs https://jedix420.github.io/infiniteride/
```

The mobile harness sends Chrome touch events, sets a mobile viewport and emulates standalone mode. It checks the manifest, asset sizes, install diagnostics, service worker reload while offline, left and right lean, brake, cruise, rotation, focus, map, instrument and remount. It never sets a production query flag. Real handset installation, prolonged thermal performance, Safari audio and speaker latency remain hardware checks.

---

# Archive of the earlier desktop and touch release

The measurements, images, controls, commands and remaining work below refer to the earlier release at 2a4ffbb. Its portrait and desktop play modes have been retired.

This branch contains a playable static game. The full art and hardware release gates are still open. The reference images are illustrations. All gameplay captures below come from headless Chrome rendering the actual scene, with seed 247 and standard graphics on the Apple M4 unless specified. The QA server exposes state only to local fixture runs. The packaged client contains no test hook.

## Road to B-Side

Compare the [three concept sheets](references.md) with the opening, the work seat, the viewfinder original and the evening performance. The opening is at the world origin facing north. The work scene looks back towards the same motorcycle near (0, −45.82 m). The reservoir and evening clock use controlled fixture positions and times.

| Opening after rain | Seated work |
| --- | --- |
| ![Opening](review/chase.jpg) | ![Working at B-Side](review/laptop.jpg) |
| **Player JPEG at the reservoir** | **Evening at B-Side** |
| ![Ferry without interface](review/ferry.jpg) | ![Live playing](review/performance.jpg) |

[Portrait](review/mobile.jpg) · [Landscape](review/landscape.jpg) · [Hill town](review/town.jpg) · [Forest pool](review/forest.jpg) · [Headland](review/beacon.jpg) · [Wind farm](review/plateau.jpg) · [Physical walk inside](review/inside.jpg) · [Return visit](review/wall.jpg)

## Model review

The following are inspection renders of the same loaded geometry with an orthographic camera and a separate light rig. The opening above is a gameplay frame. See the [illustrated brief](concepts/tourer-sheet.png) and the [four-second turntable](review/turntable.mp4).

[Left](review/left.jpg) · [Right](review/right.jpg) · [Front](review/front.jpg) · [Rear](review/rear.jpg) · [Top](review/top.jpg) · [Three-quarter](review/quarter.jpg) · [Left lock](review/lock-left.jpg) · [Right lock](review/lock-right.jpg) · [On stand](review/stand.jpg) · [Face](review/portrait.jpg)

The frame owns the painted panels, rails, luggage and stand. The steering group owns the fork and grips. The rear axle and fork take separate suspension displacements. The rider balance pivot carries articulated limbs with hand and boot targets. Armature-bound cloth spans the elbows. The head and helmet switch at a shared neck pivot. The cased and playing guitar, laptop and carried gear have separate transforms. The distance mesh replaces bike geometry beyond 23 m and restores it inside 18 m.

The live rig uses procedural posing for input response. The inspection GLB includes fourteen sampled motions. Blender 5.2.3 exported the assembly and the distant and sleeve files. Khronos glTF Validator reported zero errors and warnings on all three. To regenerate, use the following commands at repository root, setting BLENDER to the Blender executable outside the default macOS path.

```sh
npm install --prefix build --ignore-scripts --no-fund --no-audit three@0.180.0 gltf-validator@2.0.0-dev.3.10
node tools/model.mjs
```

The .blend projects and validator JSON go in ignored build storage. The committed source includes [the modelling code](../web/tourer.js), [Blender assembly script](../tools/model.py), [conversion driver](../tools/model.mjs) and [binary models](../web/model/).

## Measurements and limits

The packaged runtime is [2a4ffbb](https://github.com/JEDIx420/infiniteride/commit/2a4ffbb). The ZIP is 2,193,401 bytes, with 5,921,556 bytes of uncompressed public files. The harness used a local server under `/infiniteride/`, with no third-party hosting. No public deployment was attempted.

* In [the uninstrumented opening](review/report.json), Chrome 160.0.8195.45 on Apple M4 via ANGLE Metal reached the enabled start control at 419.7 ms with 303,858 encoded resource-body bytes recorded by then. These values exclude the document and may exclude outstanding loads. In the [180-interval stationary sample](review/frames.json), 1440 × 900 at device scale 1, median and p95 were both 16.7 ms and p99 was 16.8 ms. Last frame used 119 draws, 802,476 triangles and 25 tiles. Recorded resource bodies reached 2,405,823 bytes. The harness measures requestAnimationFrame intervals. GPU timestamps were unavailable.
* Two out-and-back sweeps over 50 cells returned to exactly 21,687,100 live geometry and instance array bytes each time. The peak was 27,703,700 bytes. All 9,850 tracked landscape allocations were disposed. These Node checks exclude texture, driver, decoder and browser costs.
* Browser activity sequences also used emulated 390 × 844 portrait, 844 × 390 landscape and [1024 × 768 tablet](review/tablet.jpg) viewports. The isolated inspection renders use the identical model assets from ce2b3cf.

* The test runner used Node 24.3 on macOS. All 35 normal tests and all 36 with `RIDE_ENDURANCE=1` passed from a clean Git archive. Handling tests cover schedule independence, wet stopping distance, grade, traction limits, steering transients, suspension and surface identity. The pose suite samples 564 contact states and 484 transitions at both sides of the bike.
* The four outbound graph walks reached 40,000.072 km east, 40,000.038 km west, 40,000.175 km south and 40,000.194 km north from spawn. These are net coordinates along the requested axis. The traversed lengths ranged from 41,190.527 to 41,220.935 km.
* The straight-line solver ran 103,680,000 ticks, covering 38,399.673 km at the 160 km/h limit including acceleration. Separately, the accelerated northbound [replay](../tools/traverse.mjs) ran the same number of ticks with steering, route sampling, grades, weather, automatic fuel help and discovery. It covered 11,972.949 km, saved 119 checkpoints and resumed 39 times. This exercise uses analytical road-centre contact, in-memory storage and no drawing. It omits full mesh collision, browser input timing and actual device persistence.
* The earlier [30-minute streaming trace](review/soak.json) used the renderer from 55fdf9c with the journal and profiling changes in 3dc775a. It sampled 120 windows over 1,801.84 real seconds in Chrome at 1280 × 800, positioning the camera and bike along 32.414 km of northing. The active set varied from 23 to 25 tiles. Window p95 ranged from 16.7 to 16.8 ms, with worst window p99 of 33.3 ms. Reported JS heap varied from 49.4 to 101.7 MB. This preceded the new district meshes. It was a streaming test with controlled motion.
* The [day fixture](review/day.json) uses actual browser controls plus accelerated physics calls to brake at the café. It checks a second print sale is unavailable, a live set pays once, coffee is charged, the trip reloads and the same print appears. The exhibit and guest room are inspected using position fixtures. The deterministic exactly 30-second ledger ends at ₹18,315. In Chrome the clock included the time needed to close the laptop. Work paid ₹376.32 for about 30.106 active seconds, leaving ₹18,316.32 after the day's transactions. A separate route uses only movement inputs to walk from the shoulder through the central entrance, take a picture and remount without earning anything.
* On ce2b3cf, Chrome also restored a zero-balance save near (+41,999,894, −41,999,890) m. Archive testing restored four sparse pages and one JPEG, rejected duplicate pages and a damaged image, kept cross-world data separate and removed newer discoveries. Context loss and restoration, the CPU preview, simultaneous touches, drag transfer, cancellation, rotation and handedness were exercised. The degraded fixture blocked persistent storage, worker creation and GLB detail together and still started and moved. Export originals directly before closing a storage-denied session.

## Reproduce browser checks

Install Puppeteer Core in ignored build storage if needed. Set CHROME to your local Chrome executable and PUPPETEER_PATH to an absolute puppeteer-core package directory if not using the default locations. Supply the printed static directory instead of the dot to check a packaged build.

```sh
npm install --prefix build --no-audit --no-fund puppeteer-core@25.1.0
node tools/review.mjs checked . opening 1440x900
node tools/review.mjs timing . profile 1440x900
node tools/review.mjs trip . day 1280x800
node tools/review.mjs onfoot . hike 1280x800
node tools/review.mjs scenery . landmarks 1280x800
node tools/review.mjs phone . controls 390x844
node tools/review.mjs storage . storage 1280x800
node tools/review.mjs portrait . activities 390x844
node tools/review.mjs horizontal . activities 844x390
node tools/review.mjs pad . activities 1024x768
node tools/review.mjs ortho . turntable 1280x800
node tools/review.mjs distance . soak 1280x800
node tools/evidence.mjs
```

The harness uses a new profile, disables cache and refuses off-origin page requests. Other modes include `activities`, `extreme`, `resilience`, `degraded`, `cpu`, `regions` and `views`. Evidence stays outside the published directory. For rollback, select the previous reviewed commit in a separate worktree and package it again. No Pages settings were changed.

## Source and rights

The models, procedural textures, shaders, rooms, atmospheric effects, instruments and signage derive from original work in this repository, including the imported [browser study](https://github.com/JEDIx420/infiniteride/tree/5fe6437). The two motor and valley loops are the study's original effects. See the [asset register](assets.md). The strings and additional effects are synthesized at runtime. No prerecorded song is included. Three.js r180, GLTFLoader and BufferGeometryUtils retain their [MIT licence](../web/vendor/LICENSE). The examples use local relative imports. No art from the sourcing shortlist is bundled. The review images and video are generated from this project. Blender, Node, validator, Puppeteer and FFmpeg are authoring or review tools only.

## Open release gates, in priority order

1. **Physical devices and uninterrupted play.** Real iPhone, iPad, Safari and Android Chrome runs remain outstanding. Touch emulation on a Mac cannot establish mobile frame cost, thermal behaviour, audio onset, memory pressure or safe-area fit. Battery mode and heat were unrecorded. The end-to-end 240-hour real-time soak, actual GPU memory budget and all interrupted audio/storage cases remain unverified.
2. **Art and animation.** The rider's face and NPCs remain stylized. Only the sleeve layers are continuously skinned. Helmet removal, handling the camera and unpacking equipment need full contact animation. The main materials and nearby foliage need finer detail. Some steep terrain, cutouts, horizon joins and repeating façades are visible, and the portrait work camera can crop the bike.
3. **World variety and fidelity.** The deterministic road graph still uses perturbed cells. Regional basins, falls and headlands do not constitute a connected watershed and continuous coast. Local coach traffic, wildlife and host routines are limited. Full-route reachability of every generated entrance, and comparison of handling against instrumented motorcycle data, remain open.
