# A world worth crossing

*The production checks below run on this branch. The original planning baseline refers to [pages-study](https://github.com/JEDIx420/infiniteride/tree/pages-study). See [setup instructions](starting-build.md).*

[Project](../README.md) · [Build plan](build-plan.md) · [Vehicle dynamics](dynamics.md) · [Art and assets](assets.md) · [World skill](../.agents/skills/stream-world/SKILL.md)

## Riding the mountain pass

New journeys use generator 3. From B-Side, continue north through the fork to the junction at (0, −420) m. The Mountain pass shortcut starts partway up, facing the next bend at (−48.16, −1638.21) m. Saved generator 1 and 2 trips retain their routes, locations and discovery keys.

[The pass](../web/mountain.js) rises from −6.17 m to 918 m over 10.163 km of horizontal roadway. The full crossing to (0, −6180) m measures 20.325 km in plan. It includes 40 half-turns with radii from 19 to 34 m. The centreline grade ranges from −12.07% to +12.11% and eases at the summit and junctions. Both ends connect to east–west roads. The alignment is fixed across seeds.

[The landscape](../web/landscape.js) projects wheel contacts and road cuts onto the same line, including the return legs of hairpins. Terrain samples are 3 m apart in the corridor and 6 m apart beyond it. Shared edges interpolate to the coarser spacing. Warped mineral bands texture steep cuts, with grass and scree below. Planted verges leave the lane clear. Guardrails mark drops and chevrons show the outside of each bend. The approach at (127.88, −496.34) m and summit at (0, −3300) m give contrasting views of the descent. Distant sky silhouettes are atmospheric scenery.

Run `node --test tests/landscape.mjs` and `npm test` from the repository root. The seed 247 checks sample terrain beneath the deck at 98,427 points and verify worker transfers and junctions. A simulated rider followed the wet pass for 193,248 ticks at 120 Hz, covering 20.385 km including slope with a maximum centreline error of 0.551 m. This replay uses a scripted steering and speed controller. Physical phone steering, frame pacing and thermal endurance need separate testing.

## Original production brief

**The first production route should be a place worth returning to.** Keep the red-roofed café near the start. A rising fork should lead through tea gardens to a lookout and a reservoir road should wind back underneath it. A photograph taken on the upper road should show the lower road that the rider can actually reach. Continue either route beyond this region without a loading screen.

This document is a plan for future implementation. The geographic and performance targets below are proposed acceptance criteria unless explicitly identified as existing behavior.

## Browser study baseline

| Component | Current behavior | Limitation to address |
| --- | --- | --- |
| [Road graph and landscape](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/landscape.js) | Seed 247, 288 m cells, offset junctions and 96 segments per link. Every column has a continuous north–south road. East links occur at least once per three rows. | Corner spacing and alignment reveal a grid. All roads share a cross section. |
| Terrain and [vegetation](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/vegetation.js) | Smooth grade underneath 7.6 m of asphalt, 0.75 m shoulders, rolling hills, tea rows, palms, flower verges and climate-dependent cover. | Far mountain silhouettes follow the camera. There is no hydrology, connected coast or destination at a distant peak. |
| [Stops](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/venues.js) and [scene](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/scene.js) | Five building types on flattened clearings. Approaches and basic blocked footprints share the same orientation. | Repeated buildings, no settlement street plan and limited collision. |
| Streaming | Up to 25 plots, queued exterior strips on ordinary crossings, full synchronous build on large jumps. A 512 m render-origin interval keeps nearby transforms small. | Generation still uses main-thread time. The window is symmetric. |
| [Map](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/map.js) and [journal](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/journal.js) | 180 m north-up view, roughly 23 m observation radius, 8 m cells and IndexedDB pages. | Proximity can reveal ground through a ridge. Browser storage can be cleared or exhausted. |
| [Distance tests](https://github.com/JEDIx420/infiniteride/blob/pages-study/tests/landscape.mjs) | One connected chain of 140,000 links, 13,440,000 segments, roughly 40,320 km of north–south displacement. Also tests jumps to signed 42,000 km coordinates, return generation, seams and origin changes. | Neither a ten-day endurance run nor evidence of comparable route quality in every direction. |

At the [current speed cap](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/dynamics.js) of 160 km/h, 240 hours covers **38,400 km**. The checked chain spans roughly 252 hours at that speed. It straddles the start. A player starting at the centre still needs proof of an uninterrupted 240-hour ride **from spawn**. Make the next test traverse at least 40,000 km of net progress separately north, south, east and west, with the minimum recalculated if the speed cap changes. Do not rely on loops, forced stops, slow terrain, teleportation or a moving goalpost to reach this duration.

## Delivery sequence

| Work package | Agent output | Dependency and exit condition |
| --- | --- | --- |
| A. Freeze the reference world | Versioned fixtures and a query-only generator adapter | Capture the original branch, café, junctions and discovery pages before changing them. Old saves resolve their original world. |
| B. Build two adjacent districts | Pure plan data, boundary contracts, terrain field and connected graph | Reversing generation order produces identical crossings on positive and negative coordinates. |
| C. Build roads and a settlement | Rideable road profiles, paths, buildings, parking, collisions and lookouts | Both forks loop back. The viewpoint overlooks the route. The rider can park, walk, take a photograph and return. |
| D. Stream in motion | Priority queue, worker protocol, resource accounting and origin handling | Abrupt reversals, fast travel and slow devices leave a continuous rideable surface. Can start against A while B and C progress. |
| E. Preserve the journey | Discovery tests, stable locations, migration and optional shared-world rules | A second rider can approach the same venue without inheriting its discovery. |
| F. Prove the scale | Graph checks, rendered replays, device traces and saved fixtures | Publish separate results for geographic reach, performance and endurance. |

### A. Protect saved trips before moving a road

Extract the planning parts of `createRoads` into a side-effect-free module. Keep the public `createLandscape(scene, seed)` calls used by the scene, including `update(x, z, originX, originZ)`, `ground(x, z)`, `roadDistance(x, z)`, `stops()`, `nearbyPaths()` and `dispose()`. Keep a compatibility path for saved trips on the current layout.

Introduce a world identity containing seed, generator version and content catalog version. Store the save schema version separately. Include a generator discriminator in every journal, exhibited photo and place key. Treat existing saves without that discriminator as the original generator. For a changed layout, offer a fresh trip or an explicit migration with a backup. Never silently mark unrelated new roads explored.

Use metres, +Y up, −Z north, positive yaw left. Make stable IDs from integer district coordinates, feature type and local index. Derive separate streams for geography, settlements, vegetation, props and signs. Loading a different texture pack cannot change a junction. Keep geometry in absolute double-precision values or integer region IDs plus local metres until subtracting the rendering origin.

### B. Grow districts around relief and water

1. **Plan above the mesh scale.** Start with 16 × 16 existing cells per district, or 4.608 km a side. Keep the current tiles as streaming units. Generate a surrounding band of neighbours for the features that can affect each district. Define the halo from the largest influence radius. A maximum bridge approach, settlement setback or watershed transition may require more than one tile.
2. **Fix shared borders first.** Use a canonical key made from the two adjacent district IDs, sorted numerically. Both districts compute the same road and river crossing locations, elevation, tangent, grade, width, bank and material. Reverse travel changes traversal direction alone. Quantize the agreed values before subdividing curves. Assign each physical crossing to one mesh owner.
3. **Make a continuous landform.** Sample low-frequency absolute coordinates for regional uplift, distance to the coast, rainfall and prevailing slope. Add warped ridge and valley fields. Lay rivers from shared upland drainage points to lower outlets. Route lakes through one outflow or mark a closed basin. Add fine erosion only after reserves for water and roads are known.
4. **Give regions distinct silhouettes.** Start with a tea ridge and a reservoir valley. Later add a forest pass, an inhabited plateau, a palm-lined coast and a dry inland road. Blend elevation, canopy, ground material, roof forms and road furniture through transition bands. A climate boundary must never create a geometric seam.
5. **Connect settlements before scattering details.** Place towns on buildable ground near water and passes. Connect necessary portals and town anchors with a spanning network, then add scenic alternatives and local spurs. Require a through route in both axes and check it globally. Route around forbidden slopes and water with a coarse search that charges for grade, tight turns, excavation, floodplain and stream crossings. Reserve bridge and tunnel approaches explicitly. A failed search should fall back to a verified connector with its endpoint contract intact.

Keep district coordinates out of the visible road layout. One highway can cross many tiles between major decisions. A tea estate may have several narrow paths in one tile. Dead ends are appropriate for lookouts and beaches where the rider has room to turn around.

### C. Build one continuous journey

**Road engineering.** Join waypoints with curves constrained by the agreed border tangents. Resample by arc length, with extra samples where curvature or slope changes quickly. Use a continuous vertical profile and crossfall. Derive road edges, physics contact, paint, verges, shoulder bevels and barriers from the same station data. Run the [handling model](dynamics.md) over proposed curves. For an initial bend-speed estimate use lateral acceleration ≈ speed² / radius, then leave braking reserve. A high-speed approach into a tight hairpin needs visible warnings and sight distance.

Replace overlapping junction strips with one trimmed intersection surface. Match lane markings on all exits. Stamp road cuts and fills into the terrain using the same neighbouring plans on both sides. Compare normals in addition to positions. Bridges need a deck, abutments, rails and clearance for the path underneath. A single height at each horizontal coordinate fails here. Add a surface query with previous surface ID and height hint for the bike, pedestrian and parked-bike placement. Test the bridge deck and the path below independently.

**Stops and settlements.** Use the local +Z entrance convention in the existing scene. Reserve a graded driveway, off-road parking, a safe dismount on either side, a connected walkable path and an unobstructed camera view before adding foliage. Start with one café and a small cluster of houses at the fork. Add power lines, culverts, shade trees, chevrons, retaining walls, distance stones and functional signs where road conditions call for them. Verify that a sign names an actual reachable destination. Do not give the player a distant pin automatically.

**Repetition control.** Make a regional catalog of building shells, roof materials, shelters, shopfronts, signs and props. Select compatible combinations deterministically, with a cooldown defined over neighbouring route IDs in canonical order. A rider's visit order must never change a building. Use a minimum distance between identical frontages and measure it along the road. Vary the intervals between services and leave room for long quiet stretches. Provide free assistance where a rider runs low on fuel. A venue remains optional.

**First review.** Capture the same approach from the saddle, the verge and the viewfinder, in morning light, rain and darkness. Inspect wheel contact at the shoulder, signs at speed, reflected road paint, silhouettes against sky, pedestrian-scale texture detail, foliage clipping and shadows. Art direction passes when the tester can recognize the return junction from another angle without opening the map.

### D. Stream for choices and reversals

Retain a close ring around both the bike and walker while they are together. When far apart, serialize the parked bike's transform, surface and location instead of keeping a second full landscape resident. Preload it on approach. An on-foot player may leave the road entirely.

- Prioritize current road contact, nearby collision, both exits of the next branch, the expected forward corridor, lateral walkable ground and a rear buffer for U-turns. Size lead distance from speed times measured high-percentile queue, generation and upload latency, plus braking distance and margin. At 160 km/h the bike advances about 44.4 m each second.
- Move planning, elevation arrays, road samples and instance transforms to a module worker. Use repository-relative URLs built from `import.meta.url`. Send transferable typed arrays. Keep scene graph mutation and GPU uploads on the render thread. Supply a time-sliced main-thread path when workers are unavailable. Avoid dependence on custom server headers or shared memory.
- Tag requests by world version, tile, detail level and generation revision. Drop stale replies, deduplicate queued work and cap pending bytes. Install physics before detail. Keep a coarse surface visible until its replacement is ready. Preserve the outgoing tile until the new road connects.
- Use a coarse distant terrain mesh, intermediate vegetation clusters and close instanced hero plants. Keep boundary samples consistent across levels. Add hysteresis so a rider parked on a threshold does not repeatedly trigger rebuilds. Dispose unique buffers on eviction and reference-count shared textures and geometry. Preserve the existing software fallback's object-name and material assumptions or migrate its consumers with a regression test.
- Rebase all visible transforms, shadows, effects and audio emitters together. A worker should return tile-local coordinates, so a changed origin cannot misplace a late reply. Compute the final translation only when attaching the tile. Keep the current 512 m origin interval independently of the 288 m terrain and 256 m journal grids.

Prefer the existing Three.js modules, typed arrays, Web Workers and IndexedDB for the first district. Evaluate a spatial index for static road segments only after profiling the query cost. Keep any optional dependency pinned, licensed and locally resolvable from the Pages repository subpath. Do not require a server for offline procedural decisions.

### E. Let the map remember what happened

Continue drawing only previously observed portions within the local viewport. Keep generation and map reading side-effect free with respect to discovery. For occlusion, trace short visibility rays against the terrain, bridge deck and major building footprints. At a fork show only the visible starts of the exits. Split lines across unseen intervals even when both ends of a large segment are known. Looking around, zooming, prefetching and another player's travel must never disclose an entire road.

Keep one discovery page per 256 m square. Merge observations made while a page loads, retry failed writes, handle quota errors explicitly, and evict only successfully stored pages. Keep photo originals separate from frequently written trip state. A shared session should agree on a seed and generator revision, then exchange rider positions and venue changes. Maps, photographs and captions stay private by default. A public Pages site alone cannot run an authoritative multiplayer host.

### F. Evidence for release

| Check | Proposed procedure and evidence |
| --- | --- |
| Repeatability | Generate the same districts in opposite orders, shuffled worker completion order and cold reloads. Compare shared crossing records, stop IDs and positions. Change vegetation density alone and prove the road graph is unchanged. |
| Geometry | Sample seams at two detail levels, near negative cells, around ±42 million metres, at cuttings and under bridges. Require equal border heights, matching tangent directions, valid normals, finite vertices, a reachable parking pad and no vegetation in the lane. |
| Scale | Preserve the legacy test. Add four independent outward routes from spawn per release seed. Record endpoints, actual path length, minimum net displacement, graph gaps, speed ceiling and lower-bound travel time. Include failures rather than restarting with a more convenient seed. |
| Streaming | Replay full-speed fork choices, immediate U-turns, walking away from the bike, a cold load and a delayed worker crossing a rebase. Check every physics step for valid contact and count missing or duplicate road surfaces. |
| Performance | On a laptop, phone and tablet record model, browser, resolution, quality, median and p95/p99 frame times, generation latency, queue bytes, draw calls and memory after warm-up. Start with targets of 16.7 ms desktop and 33.3 ms mobile per frame. Flag recurring spikes, unbounded growth and thermal throttling. |
| Discovery | Compare a fresh journal to one after prefetch only, exploration, a route reversal, a failed save and reload. Test that another rider does not reveal roads. |
| Endurance | Run a fast graph test, an accelerated physics replay, a rendered 100 km loop with repeated evictions, then longer device sessions. Publish actual kilometres, wall-clock duration and interruptions separately. Only a completed 240-hour real-time session demonstrates that duration of continuous runtime. |

Run `node --test tests/landscape.mjs` and `npm test` for the current automated checks. Treat the remaining matrix as implementation work. A new organic generator may use a different number of segments. Preserve the original fixtures and test the new generator against connectivity, geographic reach, surface agreement and stable visits instead of a fixed segment count.
