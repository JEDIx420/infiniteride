# Infinite Ride · Codex team kickoff

Copy the entire block below into a Codex session with this repository available. The lead owns integration and can distribute the named assignments immediately. The proposal keeps the original game study on main and isolates the optional browser starting point on [pages-study](https://github.com/JEDIx420/infiniteride/tree/pages-study).

```text
Build Infinite Ride in JEDIx420/infiniteride. Act as engineering lead and game director.
Implement the complete single-player experience and supply a GitHub Pages-ready static
build. Work in the repository, implement and test each milestone, integrate the work,
then continue through release checks. A design document, art mock-up, empty scaffold or
single road alone is insufficient. Preserve unrelated work and report genuine blockers.

FIRST READ
Read AGENTS.md, docs/build-plan.md, docs/references.md and docs/design.md. Open the three
PNGs in docs/concepts named tourer-sheet, day-sheet and sport-tourer. These are the art
targets. docs/starting-build.md describes optional, unfinished reference code.
docs/research.md maps tools to specific production decisions. Use the relevant
.agents/skills/<name>/SKILL.md instructions. Read them directly when auto-discovery is off.

BOOTSTRAP
Inspect Git status, branch, existing entry point and recent changes. Start an integration
branch from current main. If web/main.js already exists, continue from the current code.
Otherwise inspect origin/pages-study first. In a clean implementation branch where the
target paths are absent, import its additive browser files once with these commands.

git fetch origin pages-study
git diff --stat HEAD origin/pages-study -- index.html .nojekyll package.json web tests
git restore --source=origin/pages-study -- index.html .nojekyll package.json web tests/dynamics.mjs tests/landscape.mjs tests/player.mjs
npm test

Never restore over changes or an existing implementation. If a source is unavailable,
build that component to the documented contract, preserving other work. Keep the original
Godot study separate. Use Node 22+ for tests. Keep the client static below /infiniteride/.
Use the local Three.js version as the starting point. No required backend, login or CDN.

CREATIVE DIRECTION
An adult travelling musician, photographer and remote worker can ride for days with
nothing to prove. Open on the Western Ghats after rain. Ground every far ridge in the same
world that the player can explore. Build a smooth, detailed, original fully faired crimson
Apache RR 310-class tourer. Two strapped tank-style packs on the rear seat, two side
saddlebags, a single guitar in a fitted case on the rider's back, camera and laptop in
padded storage. Full-face helmet, armoured jacket and trousers, gauntlets and boots.
No generic low-poly hero, flat billboard scenery at close range or polished still standing
in for gameplay. Keep the horizon, the sound of the road and the next turn visible.

PARALLEL ASSIGNMENTS
Spawn specialists where available. If slots are limited, queue the same work in batches.
Give each one a file boundary, fixture, test and review frame. Make one person responsible
for integrating each shared file. Do not let several agents rewrite the game loop.

1. Lead / integration. Own index.html, web/main.js, web/scene.js and cross-module contracts.
   Establish the seed-247 route, fixed-step clock, state transitions, asset lifecycle,
   quality settings and replay logging. Define input, ground, equipment and save contracts
   before splitting changes. Merge tested modules in small batches. Preserve the ability
   to ride, stop, walk and remount after every merge.

2. Vehicle and character. Use $model-tourer and docs/vehicle.md. Own web/tourer.js and
   the new model and clip directories. Create the fitted Blender assembly, real suspension
   and steering pivots, stitched textiles, clearcoat, visor and skinned character. Export
   GLBs, LODs, sockets, rig and clips. Match side and rear sketches. Preserve createTourer
   and validate mounting, a foot down, a full tuck, both leans, walking, camera, typing,
   helmet removal, picking and strumming. Supply matched turntable and in-game frames.

3. Handling. Use $ride-handling and docs/dynamics.md. Own web/dynamics.js and its tests.
   Implement grade, separate contact, camber, wetness, brake dive, combined grip and
   assisted countersteer with speed-dependent lean. Send rpm, gear, torque, brake,
   suspension and slip signals to the other owners. Compare repeatable inputs across
   frame rates and at extreme coordinates. Leave final camera placement to integration.

4. World. Use $stream-world and docs/world.md. Own landscape, vegetation, generation
   workers, road graph, surface queries and tests/landscape.mjs. Plan actual watersheds,
   ridges, winding passes, bridge decks, exits, settlements and dirt tracks. Generate
   ahead of motion plus fork choices and a rear buffer, preserve stable IDs on U-turns,
   cap resources and rebase all local positions. Replace grid repetition. Expand to tea
   hills, reservoir, rain forest, laterite coast, dry plateau and a lived-in hill town.
   Verify at least 40,000 km net from spawn separately north, south, east and west.
   Recalculate from 240 hours times maximum speed if that goes above 160 km/h.

5. Environment and people. Own web/venues.js and new regional kits, building interiors
   and NPC modules. Follow docs/assets.md. Start with B-Side and a footpath to the
   overlook. Give each fuel stop, coffee stall, lodge, café and viewpoint a different
   spatial use, approach, parking, walkable path, local detail and sound. Make the
   customer's return visit respond to a prior performance or framed photograph.
   Deliver entrance transforms, seats, accessible colliders and persistent location IDs.

6. Travel and saves. Use $travel-life. Own web/journal.js, web/map.js, player tests and
   new activity modules. Keep walking separate from the parked motorcycle. Capture real
   photographs without HUD. Save locally and sell a print once. Provide an actual seated
   laptop session with pro-rata hourly pay. Settle live gigs once. Keep fuel help free
   and avoid forced work. The map can display only the immediate explored area. Preserve
   discovery across restarts, late reads, generator versions and storage failures.

7. Instrument and sound. Use $play-guitar. Own web/instrument.js, web/audio.js, local
   sound effects and instrument tests. Make an expressive, player-driven six-string
   instrument with chord selection, individual notes, directional and partial strums,
   palm muting, keyboard, trackpad and multi-touch. Give tap-only users equivalent access.
   Synchronize wrist and fingertip cues. Add engine load bands, shift transients, wet
   tyres, wind, footsteps, rain, café interiors and stop-specific acoustic transitions.
   Record asset provenance. Keep practice independent of income and free of canned songs.

8. Interface and accessibility. Own web/style.css and new HUD/input modules. Coordinate
   the DOM and action names with the lead. Use the reference brief's fine rev arc,
   typography and contextual prompts. Keep instrument, riding, walking, camera and work
   controls mutually exclusive. Include handedness, reduced motion, portrait and landscape,
   input cancellation, keyboard focus and safe areas. Currency stays out of the ride view.

9. QA and release. Use $release-ride. Own release tooling and integration fixtures.
   Measure actual in-game output on laptop, phone and tablet. Test under the repository
   prefix, with empty cache and external hosts blocked. Record compressed bytes, local
   licensing, load and frame times, heat, memory, corrupted saves, context loss and
   audio recovery. Prepare a reproducible Pages artifact. Publish only if requested.

INTEGRATION ORDER AND EVIDENCE
A. Baseline first. Capture reproducible before/after frames for the opening bend and
   parked bike. Agree on metres, Y up, north -Z, positive-left angles, a 120 Hz physics
   step, absolute save coordinates and stable sockets. Freeze a café and fork fixture.
B. Build the two-kilometre hero route. A player must be able to steer through the bend,
   park on a shoulder, walk into B-Side and look back at the same bike. Test on phone.
C. Complete one continuous day matching all four story frames. In a clean save with
   ₹18,000, work 30 active seconds, sell a photo, attempt the same sale again, play an
   eligible set, buy coffee and stay one night. Expect ₹18,315 when using the planned
   tuning. Reload. Check the exhibited photo, bike and map. Repeat with no paid activity.
D. Continue through all six regions, branching roads, independent discovery, optional
   activities, save recovery and long-distance verification. No hard edge, mandatory
   waypoint, identical repeating loop or automatic revelation of unexplored terrain.
E. Run npm test and RIDE_ENDURANCE=1 npm test after integration. Add tests for new
   behaviour. Follow docs/build-plan.md release gates. Distinguish route traversal,
   simulated riding and real elapsed browser sessions. Do not represent hardware,
   distance, latency or visual targets as passed without recorded evidence.

Every specialist returns the revision, changed paths, contracts, evidence, remaining
defects and next dependency. The lead reviews the branch diff, resolves collisions and
runs checks from a clean checkout. Supply exact launch steps, reference-vs-game images,
test output, measurements, asset rights, any untested hardware and a prioritized list of
real blockers. Keep future co-riding possible through stable IDs and versioned world
state. Deliver the standalone solo game first. Preserve player privacy by default.
```

## Lead's scorecard

- [ ] All owners have the same versioned fixture and one owner per shared file.
- [ ] Model, road and camera match the drawings at realistic player distances.
- [ ] The route can be approached from either direction and revisited after reload.
- [ ] All income paths are optional. The balance check is 18,000 + 375 + 250 + 350 − 60 − 600 = 18,315.
- [ ] A private journal never reveals generated but unexplored cells.
- [ ] The [release matrix](build-plan.md#release-gates) includes results for the complete game and tracks anything unverified.
