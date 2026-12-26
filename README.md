# Infinite Ride

Ride out after the rain in the Western Ghats. Find a place to stop, photograph the valley or get a table facing the road. Pick a song of your own on the veranda. There is no finish line.

[Play Infinite Ride in your browser](https://jedix420.github.io/infiniteride/). Open it on a computer or turn your phone or tablet sideways. Tap **Start riding** for the café road or **Mountain pass** to start at 369 m and climb towards the 918 m summit. The full route from the north fork includes 40 hairpins over 20.4 km.

- **Keyboard** — W for gas, A and D to steer, Space to brake and S to reverse. Use V for the rider’s view, R for cruise, E to park or remount, M for the map, and Esc to pause. Walk with WASD. Use F at a venue, G for guitar and C for photography.
- **Touch** — Hold Gas with your right thumb and use the steering pad with your left. Ride in landscape. Rotating upright pauses play.
- **Optional installation** — Choose Install game or use Safari’s Share → Add to Home Screen. Let the first download finish online. Look for “Ready for offline play” in the install guide.
- **Switching devices** — Use Pause → Saved journeys to export a trip and load the file on another device. Browser and installed app storage can be separate.

![In-engine view on the road to B-Side](web/art/pass.webp)

## Run locally

Use Node 22 or newer. The client and tests have no npm install step.

```sh
git clone --branch production/ghats https://github.com/JEDIx420/infiniteride.git
cd infiniteride
npm start
```

Open [the local game](http://127.0.0.1:8080/infiniteride/). For local play tests, use the Chrome emulation harness below. An installed phone build needs HTTPS. WebGL 2 provides the full scene. The CPU preview shares the simulation and has reduced visual effects. A static server is required for modules and workers.

## A first ride

The first journey uses seed 247. B-Side is on your left about 45 m up the road. Ease off early, brake, and park before the bend. Walk up the steps and look back at your bike. At the junction ahead, turn east toward the reservoir or follow the twisting road north. There is no paid activity required to continue.

| Action | Touch controls |
| --- | --- |
| Ride | Hold Gas. Slide the steering pad or press toward either end. Release to straighten. Drag across the world to look around. |
| View | Tap the visor under Pause to switch between chase and rider’s-eye views. Battery saver disables live mirror rendering. |
| Pace | Tap Cruise above 20 km/h. Brake cancels it. Corner speed assist is enabled by default and can be switched off in settings. |
| Stop | Hold Brake. Tap Park to get off, R to paddle backwards. Pause has a road recovery option. |
| Walk | Hold Walk or Back and steer. Tap Ride beside the bike to remount. |
| Visit | Walk to a door and tap the venue name. |
| Camera | On foot, tap the camera, drag to aim, adjust the lens and exposure, then press the shutter. |
| Guitar | On foot, tap the guitar. Select a chord, then sweep across the strings, pluck or strum. The close button packs the instrument. Visit a café to play a set. |
| Navigation | The minimap faces the direction of travel. Tap it to review the explored area with north up. |


Your browser holds the bike and walking positions, map, wallet, memories and photographs. Use **Pause → Saved journeys** to export before clearing storage, changing origins or switching devices. The JSON includes your photographs. Treat it as private. A new journey keeps the previous one separate. Recovery at the motorcycle and roadside fuel are free.

## Build and verify

```sh
npm test
RIDE_ENDURANCE=1 npm test
node tools/traverse.mjs --resume
node tools/mobile.mjs
npm run package -- --verify
```

The packaging command uses Git, tar and zip. It builds from committed HEAD and prints the location of a clean source snapshot, the static site and a Pages ZIP. Only `index.html`, `.nojekyll`, `sw.js`, `manifest.webmanifest` and `web/` belong at the root of the Pages artifact. No external service, secrets or CDN are needed. Packaging does not publish a site.

Read [the release record](docs/release.md) and [asset credits](web/CREDITS.md) for browser checks, the model turntable, references and asset provenance. The [Godot study](project.godot) remains separate from the browser game.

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
