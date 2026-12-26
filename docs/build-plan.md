# Building Infinite Ride

[Design and art direction](design.md) · [Run the prototype](../README.md)

**First release goal.** One beautiful 10–15 minute journey that people want to repeat. A traveler can ride either branch, leave the motorcycle, follow a path, take a photograph, exhibit it at a café, play a short set, sleep at a lodge and find the same photograph on the wall the next morning. Every stop is optional.

## Working decisions

| Decision | Reason and point to revisit |
| --- | --- |
| Godot 4.8, GDScript, desktop first | Keeps the 3D scene, controller, tools and save code in one project. Start with the compatibility renderer and profile the actual laptop before trading portability for lighting effects. |
| Third-person motorcycle with assisted handling | The camera can show the guitar case and road ahead. Keep the horizon steady. Tune lean and braking before adding a first-person option. |
| A fictional hill district inspired by the Western Ghats | Gives the first road a strong identity with tea gardens, tiled roofs, changing mist and short sightlines. Reuse the photography system on the coast later. |
| Offline first | A road trip can be played without a service. Generate repeatable geography, store personal discoveries separately and prototype invite-only co-op after the local trip works. |
| Authored places on generated routes | Handcraft the approaches and interior layouts that matter. Use repeatable rules for connections, spacing, terrain, small variations and longer journeys. |

These are prototype choices. Keep the design portable by separating the road graph, observations and interactions from rendering.

## What is in the repository

| Source | Responsibility |
| --- | --- |
| [Roads](../game/world/roads.gd) | Pure queries for junctions, curves, connections, location identifiers and roadside placement |
| [Landscape](../game/world/landscape.gd) | A moving window of terrain, road meshes, vegetation, clearings and distant hills |
| [Morning](../game/world/morning.gd) | Fixed sky, sunlight and atmospheric haze |
| [Journal](../game/world/journal.gd) | Discovery, known places, odometer and versioned save file |
| [Ride](../game/ride.gd) | Input, motion, dismount checks, building footprints, camera modes, photo capture and orchestration |
| [Rider](../game/art/rider.gd) and [stops](../game/art/stop.gd) | Original code-built assets, a posed rider, rotating wheels and reusable building models |
| [Dashboard](../game/ui/dashboard.gd) | Local map, speed, place captions and viewfinder marks |
| [World](../tests/world.gd) and [ride](../tests/ride.gd) tests | Generation order, travel and return, switching modes, discovery boundaries and save round trips |

## How the world unfolds

**The landscape and the paper map answer different questions.** The renderer needs the bend ahead before the rider reaches it. The journal should only show where that particular traveler has been.

1. **Pick a world.** Prototype seed 247 starts close to B-Side. Each road cell has integer coordinates. Independent random streams for junctions, links, bends, stops and vegetation prevent a new tree from moving a road.
2. **Build a network.** For each 160 m cell, create a slightly offset junction, a southbound link and selected eastbound links. Adjacent cells reference the same junction. Roads work in both directions. At least one cross-valley link per three rows keeps valleys connected. The first junction is about 80 m ahead.
3. **Load only what is close.** Keep a 5 × 5 window centred on the rider or walker. Crossing one boundary normally replaces a strip of five cells. Flatten the road bed and stop pads, share edge heights, scatter vegetation outside those areas, and reuse meshes. Delete departing tiles. On return, regenerate them from their original inputs.
4. **Reveal a local patch.** Each player owns a 5 m discovery grid and a set of encountered stop IDs. Ground and locations are observed within roughly 18 m. The map clips to a 105 m radius, filters road segments against known samples and never offers a full-world zoom. This is proximity-based discovery. Hills and walls do not yet occlude it.
5. **Remember exceptions.** Save the bike transform, distance and personal discoveries. On load, regenerate the surrounding area and resume on the bike. Future place changes, such as an exhibited print, should be saved by stable place ID alongside those base rules. Store photographs separately from the world state.

### Make long trips practical

The current study generates synchronously and uses ordinary floating-point world positions. It proves repeatable local travel. The following changes are needed for long-haul play.

- **Anticipate the turn.** Queue cells in the direction of travel first, then cover both exits before a fork. Keep a buffer behind for U-turns. Workers produce arrays of geometry and placement data. The main thread installs a limited amount per frame and drops stale jobs. Keep the nearest road surface ready even if far decoration takes longer.
- **Move the origin.** Store each persistent position as a pair of integer region coordinates plus a local offset in metres. Rebase the scene near the player as they travel. Shift the parked bike, camera, loaded scenery and audio together. A distant parked bike becomes stored state until it is near again. Test this on foot too.
- **Reduce visible repetition.** Create regional routes between towns, ridges and passes first. Join their agreed boundary points with curvature- and grade-limited splines. Add overlooks only where sightlines justify them. Mix long climbs, short loops, quiet stretches and rare dead ends. Give each stop a safe entrance and at least one usable parking space.
- **Save only changed pages.** Replace the single growing discovery dictionary with compressed bitsets keyed by region. Cache nearby pages, flush dirty ones and keep a recoverable previous save. Never put full-resolution photo bytes in a frequently written save.
- **Freeze world rules before release.** Version both the generator and save schema. The current hash and random streams are specific to this prototype. Publish fixed test vectors for integer seeds, boundary coordinates, road curves and stop IDs, and verify them across target platforms. Retain a compatible world generator or migrate old trips explicitly.

## Build order and acceptance tests

| Stage | Work | Ready when |
| --- | --- | --- |
| **0 · Current study** | Ride, park, walk, remount, use the viewfinder, save discoveries, stream scenery | Automated checks pass. The on-device visual pass below is still required. |
| **1 · The road** | Author one memorable fork and a loop, grade the road, add roadside collision, improve camera clearance, lean and braking. Add motor, tyre, wind and rain audio, gamepad bindings and reduced motion. | First-time players find the fork, turn around and park comfortably. Test at 1280 × 720 on an M4 MacBook Air. Target 60 fps with a 30 fps fallback. Record frame times and boundary hitches. |
| **2 · The photograph** | Add a walkable lookout, an alternate footpath, a moving subject, photo metadata, a contact sheet and one buyer at B-Side. | Two compositions from one stop feel different. A player can reject an offer, sell once, keep the original and see the print after reopening the game. |
| **3 · The evening** | Add a walkable café, one host, a short original acoustic performance, tips, a coffee ritual, working pumps, a room and a clock. Add wet and dry lighting states. | Ride the full evening in one sitting. The next morning remembers the set and the print. Ignoring all income still allows the journey to continue. |
| **4 · The long ride** | Add directional scheduling, rebasing, paged saves, regional road patterns, varied names and a coast transition. | Soak-test 100 simulated kilometres with repeated reversals and reloads. Track frame-time percentiles, queued work, live tile count and memory. Check for drift, seams, mismatched stops and lost photographs. |
| **5 · A friend joins** | Test two players joining, splitting up and meeting at one known café. Then test four riders, disconnects and host saves. | Each player sees the same bend and parked bikes, keeps an independent map and can rejoin without duplicating a sale or payment. |

**The next build should stop after one good road and a working camera-to-café transaction.** Expanding a weak route into many regions makes the weak parts repeat faster.

## A photograph that matters

Capture the clean viewport locally, plus a small record of the world version, region, facing, time, weather, field of view and visible subjects. For the first buyer, tag a handful of actual objects such as a bridge, bird or motorbike. Project their bounds into the image and test occlusion with a few rays. Use subject size, placement, light and novelty for a buyer's preferences. Let the player keep a picture even when nobody wants to buy it.

Make the player's choice explicit. Selecting **Exhibit at B-Side** previews the wall and the offer. On acceptance, record the photo ID, venue ID and payment together. Reopening the save must preserve that decision. Use a small thumbnail for the wall and a graceful empty frame if the original file was removed.

## A performance that belongs to a place

At first, use one stool, a host and a few guest reactions. Transition from walking to seated playing, duck room ambience, start an original arrangement on a beat, and let the player control intensity or simply listen. Align strumming animation with audio time. End on a clean musical boundary when possible and allow immediate exit. Pay once per completed booking. A listener can later recognise the traveler at another stop. Keep the first performance local and deliberately small.

## Multiplayer without giving the map away

Start with an invitation to a two-person trip. The host owns the clock, weather, venue state and transactions. Clients load geography near their own rider from an agreed world ID, seed and version. No full map is sent.

| Data | Owner and sync rule |
| --- | --- |
| World layout | Agree on seed and generator version at join. Compare a few nearby geometry fingerprints. Refuse incompatible versions cleanly. |
| Riders and parked bikes | Clients send timestamped inputs. The host validates motion and sends nearby snapshots. Predict the local bike and interpolate remote riders. Send region plus local position, never a client's rebased transform. |
| Discovery | Each player updates their own journal. A companion taking a different road cannot fill in your map. A shared invitation or postcard can suggest a meeting place without drawing the route. |
| Venue changes and money | The host validates location, availability and action IDs. Reliably acknowledge a booking or sale once. Reconnect by replaying confirmed changes since the last acknowledged event. |
| Pictures and music | Images remain local unless explicitly shared. Start with a shared frame placeholder or opt-in thumbnail. Sync a performance ID, host start time and cue changes so clients play the same licensed assets locally. |

A session host should simulate the union of active areas, while each client draws only its own area. Separate the prototype's single scene controller into per-player state and commands before adding networking. Opening the map in co-op must no longer pause everybody. Leave public matchmaking, voice chat and persistent servers for a later decision.

## First desktop playtest

- [ ] On a fresh launch, check that the initial café is visible in the world and absent from the map. Approach slowly and check that its name and map marker appear together.
- [ ] Try a fast stop, slow U-turn, reversing, parking on both sides of a building, walking away and remounting. Check the follow camera at walls and on slopes.
- [ ] Walk to the verge and photograph the bike. Verify that the PNG opens, has no interface or rider in front of the lens, and that the viewfinder returns after capture. Check both keyboard and mouse.
- [ ] Choose a branch, cross several boundaries and return. Look for floating vegetation, flashes, broken road lines, hitching and map leakage. Check that silence is expected in this early build.
- [ ] Park, close normally and resume. Verify odometer, bike position and discoveries. Run the headless tests before changing the generator.
