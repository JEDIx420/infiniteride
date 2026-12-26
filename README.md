# Infinite Ride

Ride out after the rain in the Western Ghats. Find a place to stop, photograph the valley or get a table facing the road. Pick a song of your own on the veranda. There is no finish line.

![Browser capture of the road to B-Side](docs/review/chase.jpg)

## Play locally

Use Node 22 or newer. The client and tests have no npm install step.

```sh
git clone --branch production/ghats https://github.com/JEDIx420/infiniteride.git
cd infiniteride
npm start
```

Open [the local game](http://127.0.0.1:8080/infiniteride/). WebGL 2 provides the full scene. The CPU preview shares the simulation and has reduced visual effects. A static server is required for modules and workers.

## A first ride

The first journey uses seed 247. B-Side is on your left about 45 m up the road. Ease off early, brake, and park before the bend. Walk up the steps and look back at your bike. At the junction ahead, turn east toward the reservoir or follow the twisting road north. There is no paid activity required to continue.

| Action | Keyboard or pointer |
| --- | --- |
| Ride and walk | W or ↑ to go, A and D or arrows to turn. Space brakes. S slows and backs up. Shift runs on foot. |
| Look around | Drag the scene. Use the camera settings for shoulder and roll. |
| Park or mount | E at a stop or near the parked motorcycle |
| Visit | F on foot by an entrance |
| Photograph | C on foot, drag to aim, adjust the lens and exposure, then use the shutter |
| Practice | G on foot. For a paid set, enter through the venue menu. |
| Guitar | 1–6 choose a chord. Q W E R T Y pick strings. ↑ and ↓ strum. Shift mutes. Sweep the strings with a pointer, scroll a trackpad, or select Tap. |
| Local map and settings | M opens the explored area. Esc closes the current activity or pauses. |

Your browser holds the bike and walking positions, map, wallet, memories and photographs. Use **Pause → Saved journeys** to export before clearing storage, changing origins or switching devices. The JSON includes your photographs. Treat it as private. A new journey keeps the previous one separate. Recovery at the motorcycle and roadside fuel are free.

## Build and verify

```sh
npm test
RIDE_ENDURANCE=1 npm test
node tools/traverse.mjs --resume
npm run package -- --verify
```

The packaging command uses Git, tar and zip. It builds from committed HEAD and prints the location of a clean source snapshot, the static site and a Pages ZIP. Only `index.html`, `.nojekyll` and `web/` belong at the root of the Pages artifact. No external service, secrets or CDN are needed. Packaging does not publish a site.

Read [the measured results and remaining release gates](docs/release.md) for browser checks, the model turntable, references and asset provenance. The [Godot study](project.godot) remains separate from the browser game.

## Production references

| What the team needs | Where to find it |
| --- | --- |
| The player's day, six regions, income and guitar inputs | [Game design](docs/design.md) |
| Sketches, camera compositions and specific corrections for the artist | [Visual brief](docs/references.md) |
| How to build the sport tourer, luggage, rider and animations | [Modelling and rigging](docs/vehicle.md) |
| Sources, licences, texture and model budgets, sound effects | [Asset shortlist](docs/assets.md) |
| Procedural geography, roads, scenery and fog of discovery | [World engineering](docs/world.md) |
| Lean, grip, control inputs and a ten-day distance test | [Riding model](docs/dynamics.md) |
| Work assignments, milestones, dependencies and acceptance checks | [Build plan](docs/build-plan.md) and [kickoff](docs/CODEX.md) |
