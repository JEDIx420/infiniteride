# Infinite Ride · Production plan

**Build for the moments when somebody decides to stop.** The opening route should make a player ease off the throttle because a terrace looks inviting. The motorcycle, the walk to the table and the song played there all need the same standard of finish.

[Copy the agent prompt](CODEX.md) · [Visual references](references.md) · [Experience and tuning](design.md) · [Tools and agent skills](research.md) · [Optional prototype](starting-build.md)

## Scope and baseline

The target is a responsive, single-player, free-roaming 3D travel game served from a GitHub Pages project URL. The player chooses roads, travels off them, leaves the motorcycle, enters places, takes and sells photographs, performs live or earns an hourly fee working at a café. Keep multiplayer as a later addition that can coexist with local play.

**Where to start.** Main holds the design package and the original Godot experiment. The separate [pages-study branch](https://github.com/JEDIx420/infiniteride/tree/pages-study) supplies reusable mechanics and tests. Throughout this package, “current build” and “current implementation” refer to that study. Use it as a baseline for converting the first route into production work. Its generated surfaces, room interactions and motion are unfinished. The new illustrations are the visual standard.

| Area | Reusable work in the study | Production work still needed |
| --- | --- | --- |
| Bike | Fixed-step assisted steering, grip, six gears, animated loaded rig | Custom sculpted and baked model, skinned rider, suspension, wheel contacts, audio under load and tested cornering |
| Landscape | A seeded hill district, 25 nearby plots, linked roads, rebasing | Directional worker streaming, organic districts, hydrology, bridge layers, distinct towns, traffic, wildlife and weather |
| Life | Five stop types, separate walking, camera, guitar, laptop and local income | Walkable interiors, animated equipment, customers, returning hosts, exhibition wall and reliable interrupted saves |
| UI and sound | Speed arc, mode-specific touch and desktop inputs, motor and valley loops, plucked strings | Art-directed motion, alternative layouts, full sound library, device accessibility and performance pass |
| Delivery | Relative ES modules, local assets, Node tests | Real-device runs, production asset build, recovery, public release testing and long-duration evidence |

## What counts as ten days

Use **real riding time**, independent of the simulated sun or the café work clock. The design speed ceiling is 160 km/h. Ten days × 24 hours × 160 km/h equals **38,400 km**. Keep generating beyond that. A player who sets out in any main compass direction should have at least **40,000 km of net outward progress** available from the starting point. A road may bend and fork. A round trip, repeated ring, background fast-forward or forced sleep does not count.

One existing graph check walks approximately 40,320 km of northing across the starting region. A separate accelerated straight-line test covers 38,399.673 km in 103,680,000 physics ticks. These demonstrate two separate capabilities. Four outward routes from spawn, a combined simulation with saves and a real sustained device run remain to be verified. Recompute the threshold if the speed limit increases. See [world engineering](world.md) for the generation and test plan.

## Milestones and dependencies

Treat the sequence below as production work orders. The first route calibrates quality. Release requires the rest of the world and activities.

| Order | Work to integrate | Exit review |
| --- | --- | --- |
| 0 · Establish a baseline | Import the optional web files onto an integration branch. Capture seed 247, checkpoint positions, existing test output and asset sizes. Freeze the world, control, rig and save contracts below. | A clean checkout runs from the project subpath. One test can reproduce each known issue. Existing Godot files and the original save still open independently. |
| 1 · Hero and road | Model the rider, loaded sports tourer and instrument. In parallel build a 2 km tea-road approach with a fork, a climbing hairpin, a café and a short footpath. Rig ride, lean, brake, side stand, helmet, dismount and walk. | The player can identify every item in [drawing 01](references.md) at chase distance. Clean contact in a wet bend, convincing close-ups and a continuous transition from saddle to veranda. |
| 2 · One complete day | Add a reservoir return road, lookout, coffee stall, pump, lodge, café interior, hosts and acoustic courtyard. Carry out all four shots in [drawing 02](references.md). | Start at sunrise, leave the bike, make and display a print, work a partial hour, play live, stay overnight and find the same bike after reload. Repeat without earning money. |
| 3 · Open the world | Replace visible grid rhythm with district planning, multiple road classes, bridges, footpaths and regional kits. Stream ahead through every junction. Add weather, day and night, distant geometry, traffic and local events. | Visit all six [districts](design.md#distinct-regions) without a scene change. Revisit by a different route and recognise the same people, signage, exhibited photo and terrain. |
| 4 · Scale and polish | Run the outward graph checks, accelerated ride with saves, long hardware sessions and accessibility tests. Tune graphics tiers, audio, controls, shader compilation and storage. Package the static release. | Publish all evidence in the [release gates](#release-gates). Report performance and endurance failures honestly. Continue correcting them until each required gate passes. |
| Later · Co-riding | Version a shared world manifest and add an optional session service. Keep solo travel independent. | Two people take different turns, meet at the same café and retain separate maps. A dropped session resumes solo safely. |

The vehicle artist and handling engineer can start together using axle and contact anchors. World generation and the travel team can start together using the fixed café fixture. Sound and UI can work from replayed actions. The integrator merges the first playable journey before duplicating content across districts.

## Technical contracts

1. **Simulation.** Use world metres, seconds and radians. Positive Y is up. Facing north looks down −Z. Positive steering and lean turn left. Sample normalized input at 120 fixed ticks per second. Interpolate visual transforms between ticks. Bound catch-up after stalls and clear held input on visibility changes. Keep acceleration, braking and turning separate from camera motion. See [riding dynamics](dynamics.md).
2. **Geography.** A world ID includes the seed, generator and content catalogue versions. A randomly chosen seed is saved when a trip begins. Keep old routes stable on return. Variation in weather, temporary markets, visitors and light can be keyed by region and day. A new geography starts a separate journal. Keep the original trip available.
3. **Ground.** Define a shared query with absolute X/Z, height hint and last surface ID. Return height, normal, road tangent, grip, shoulder distance and surface ID. Use the same data for both wheels, boot placement, stand, collision and vegetation exclusion. At a bridge, deck and path need separate answers at the same X/Z.
4. **Streaming.** Use 288 m visual plots as an initial unit. Keep a safety ring plus both possible exits and a speed-weighted corridor. At 160 km/h a two-second stall covers 89 m. Add stopping distance and margin before prioritising decoration. Upload geometry within a frame budget. Subtract the 512 m render origin before making GPU floats. Reject stale replies after a route change. See [world engineering](world.md).
5. **Rig.** Maintain separate bike and rider roots. The renderer applies root position, yaw and pitch. The rig applies steering, roll, suspension and animation. A successful export retains grip, seat, axle, foot, pannier, camera, strap, soundboard and laptop sockets. Both roots survive an asset swap. See [model and rig](vehicle.md).
6. **Activity state.** Travel, walking, photography, work, guitar and lodge rest own exclusive input contexts. A transition releases controls and changes the equipment owner at a named animation event. Cancelling restores the previous valid pose. On load, resolve interrupted actions to a safe state. Leave the bike where it was parked.
7. **Persistence.** Save schema version, world ID, vehicle and player transforms, surface, clock, inventory, fuel, wallet, visit events and gallery IDs. Store JPEGs separately. A single IndexedDB transaction settles a receipt, wallet and associated print or work record. Use a unique ID per performance or settlement to tolerate reloads and duplicate callbacks. Offer local export and import, verify schema and preserve a backup before migration.
8. **Discovery.** The map shows the local 180 m radius. Only direct travel or walking marks nearby visible cells. Preserve 8 m cells packed into 256 m, 128-byte pages. A straight 38,400 km line crosses roughly 150,000 pages at one page across, about 18.3 MiB of raw masks. Boundaries, bends, metadata and images increase that. Group writes, retain dirty pages on failure and expose storage use. The generator must never grant discovery.

## Craft and play requirements

### Handling and camera

Tune a walking-speed U-turn, a linked S-bend, downhill braking and a wet gravel exit. Add separate suspension probes, fork dive, load transfer and lean-rate limits. Simulate the initial countersteer and torso lead at speed without imposing a balancing challenge at rest. Associate mass with the luggage. Keep the guitar clear of the helmet and rear packs. Test full-lock parking, the uphill side of a slope, reversing and rear-wheel grip under throttle. The assisted solver is for a game. It is not a physical training model.

Use a chase spring with speed-based look-ahead, limited roll and independent horizon settings. Resolve camera collisions by shortening the boom, then ease out. Support drag orbit, automatic recenter, shoulder switch on foot and an optional visor camera once cockpit detail passes. Respect reduced motion. Cut FOV pumping and shake before sacrificing lean feedback.

### Daily life and the instrument

- **Fuel and rest.** A petrol pump has a pull-through lane, nozzle action and air hose. A coffee stall has standing space and a short wait. A hotel has parking, reception, room and a morning exit. Keep free roadside recovery and enough credit for shelter. Never strand a player.
- **Laptop.** Walk into the café, pick a clear seat, put down the case, open the laptop and start a visible session. Keep a quiet clock and earned amount. One active minute earns one fictional hour at ₹750. Half a minute pays ₹375. Leaving early pays exactly the elapsed amount. Background time earns nothing. Use fictional content on the screen.
- **Photography.** Expose framing, focal length and exposure. Capture the real scene at shutter time without HUD. Review, keep, export or offer a print. A sale credits ₹250 once, preserves the original and places a thumbnail where the buyer can display it. A recognizable scene on a later visit is the reward.
- **Guitar.** Offer free practice anywhere on foot and a paid performance in a listening space. Support picking, both stroke directions, partial sweeps, muted strokes and sustained chords. Schedule against the audio clock. Animate fingers and let listeners react to playing. Keep a one-pointer mode. A set pays ₹350 once after 18 sounding attacks, without grading timing. See [bindings and tactile controls](design.md#guitar-as-an-instrument).
- **People.** Give each venue a host with a small daily routine and a remembered interaction. Seed ambient guests separately. Start with a tea seller, a musician and a lodge keeper. Save a few meaningful events per place. Let visits remain quiet when the rider wants solitude.

### Image and sound

Use smooth, individually authored geometry at arm's length. Detail vents, contact shadows, cable paths, tyre shoulders, fabric, skin and eyes. Pin the exact model and lighting on the first route before scaling production. Use regional vegetation silhouettes, modelled verge transitions and weathered buildings. The lower graphics setting should retain the loaded silhouette and key materials. Simplify distant detail, reflections, shadow radius and pixel density first. See the [asset register](assets.md) and [interface composition](references.md#interface-direction).

Separate engine, tyres, weather, venue, instrument and UI gains. Derive continuous motor layers from rpm and throttle, trigger clutch and shift cues from state and let wind rise with speed. Crossfade between outdoor and sheltered sound. Feed wetness to road shading, traction and hiss together. Silence the motor when parked and let cooling ticks remain. Keep the first guitar note responsive on a phone after audio suspension.

## Static delivery and later co-riding

Serve plain files under `/infiniteride/`. Resolve JavaScript, workers, textures, audio and decoders relative to their modules. Pin dependencies and keep notices. Supply real files with no LFS pointers, secrets, API keys, service runtime, special response headers or third-party hotlinks. For the first release use the reviewed branch root with `.nojekyll` and `index.html`, or package only those files and `web/` in a Pages artifact. Keep authoring masters outside the published output. Verify the deployed commit only if publication is requested. See [deployment references](research.md).

Reserve stable entity IDs and versioned snapshots. Later use a separately hosted session server, matching world version at join, nearby interest cells, timestamped inputs and interpolated remote poses. Start with two non-colliding riders and synchronized weather. Remote updates cannot mark local exploration, duplicate earnings or upload personal photographs. Test packet delay, reconnects and version mismatch. Solo sessions must launch with that service offline.

## Release gates

These are targets. Each result should name a revision, device, seed, route, test method, measured result and unresolved defect.

| Gate | Required evidence |
| --- | --- |
| Visual identity | Matched in-engine images for the six bike views and four story frames. No intersecting gear, sliding feet, floating tyres, visible seams, repetitive foreground cards or HUD in saved photos. |
| World | ≥40,000 km net from spawn along each of four headings at current cap. Stable IDs on reverse visits. No geometric gaps, unreachable working stops or discovery from prefetch. Record a separate integrated 240-hour replay and actual wall-clock soak duration. |
| Life | Reach all stop types on foot. Test both sides of a parked bike, all three income paths, zero balance, interrupted saves, storage denial, gallery export, duplicate receipts and a sunset-to-sunrise round trip. |
| Inputs | Keyboard, trackpad, one-hand touch and simultaneous touch. Include portrait and landscape, safe areas, pointer cancellation, device rotation, mute, reduced motion and audio interruption. No stuck input or accidental payout. |
| Frame cost | Target p95 ≤16.7 ms on an M4-class laptop and ≤33.3 ms on an iPhone 14-class phone and a 10th-generation iPad-class tablet. Profile Safari and Chromium where available, add Android Chrome. Report resolution, battery mode, p99 spikes and thermal state after 30 minutes. |
| Memory and delivery | Aim for ≤3 MB compressed bootstrap and ≤12 MB through mobile first play. Budget 96 MiB of textures within 192 MiB estimated GPU resources. Compare two 50-tile out-and-back runs, reject growing live allocations and log CPU/decoder memory separately. |
| Resilience | Cold load from project subpath with CDNs blocked. Handle lost context, delayed workers, missing detail assets, interrupted audio and corrupted storage. Save, reload and resume near extreme coordinates. Keep the prior deployment recoverable. |

**Acceptance rule.** A content render establishes the art direction. Shipping evidence comes from the actual game, measured on the named devices. An accelerated graph traversal, an isolated solver run and live continuous play must each have their own result.
