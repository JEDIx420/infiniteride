# Optional Pages study

The study lives on [pages-study](https://github.com/JEDIx420/infiniteride/tree/pages-study). It contains code developed before the handoff. Use the branch for mechanics, tests and comparison. The [art direction](references.md) sets the production target. The existing Godot experiment remains available in its original location.

To inspect the study beside your main checkout, run this from your local clone.

```sh
git fetch origin pages-study
git worktree add --detach ../infiniteride-study origin/pages-study
cd ../infiniteride-study
npm test
```

Create a feature branch before contributing changes. To start a production branch from current main and import only the web files, use the instructions in the [team brief](CODEX.md).

## Try the study

This is an **early single-player build**. All runtime files are in [index.html](https://github.com/JEDIx420/infiniteride/blob/pages-study/index.html) and [web/](https://github.com/JEDIx420/infiniteride/tree/pages-study/web). Open it through an HTTP server, including a GitHub Pages project URL. A double-clicked file URL may block modules. There is no install, bundling, account, API key, third-party CDN or game server.

**GitHub Pages.** The study has a static entry point. After integrating it into main and when deployment is requested, use the main branch. In [Pages settings](https://github.com/JEDIx420/infiniteride/settings/pages), choose **Deploy from a branch**, **main**, **/ (root)** and **Save** if it is not already configured. Follow GitHub's deployment result to the live URL. The root `.nojekyll` file keeps it static. The runtime uses relative URLs under `/infiniteride/`. [Official setup guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

**Local development.** Run `python3 -m http.server 8080` at the project root and visit [localhost](http://localhost:8080/). Use WebGL 2 for the intended renderer. The software fallback draws the same 3D scene with reduced resolution, shading and speed when acceleration is unavailable.

## First ride

The red roof about 43 metres ahead on the left is **B-Side**. Roll forward, brake before the veranda, park your bike and walk to the entrance. At the café, open the laptop, sell a print or play a live set. The first junction is about 132 metres north of the start. Pick any road. Check the map after each turn.

| Action | Desktop | Phone or tablet |
| --- | --- | --- |
| Ride or walk | WASD or arrows, Shift to jog | Hold Ride or Walk and steer with the other thumb |
| Slow or back up | Space stops, holding S slows then backs up | Hold Brake, release when stopped |
| Look around | Drag the scene | Swipe the view |
| Park or remount | E near a standstill or near your bike | Park or Ride |
| Visit a place | F on foot within 6 m | Tap the venue name |
| Open local map or pause | M or Esc | Map or pause icon |
| Photograph | C on foot, drag or arrows, scroll to zoom, Space to shoot | Camera, swipe, +/− and shutter |
| Play guitar | G on foot, 1–6 chords, Q through Y individual strings, arrows or Space to strum | Choose a chord, pluck or sweep the strings, or use the strum buttons |
| Strum on a trackpad | Two-finger scroll over strings or click-drag across them | Multi-pointer string input is supported |
| View and save pictures | Pause → View photos | Same |

Local browser storage holds the bike, odometer, purse and photo metadata. IndexedDB holds discovery and images. Sessions resume on the parked bike. Opening the game on another device starts a separate journal. Save favourite images to your device before clearing site data.

![Chase camera looking through the tea gardens towards the café](previews/chase.png)

## Evidence and limits

The [tests](https://github.com/JEDIx420/infiniteride/tree/pages-study/tests) use Node.js 22+ with no package installation. Run `npm test` for the normal set or `RIDE_ENDURANCE=1 npm test` to include 103,680,000 physics ticks. The tests check steering, traction, loaded speed, live rig transforms, the first café approach, map paging, paid hours, one-time print sales, connected roads, height seams and rebasing.

At 160 km/h, 240 hours covers at most **38,400 km**. The tested north–south chain spans about **40,320 km** before accounting for bends. The map continues generating beyond it. A separate full-duration dynamics test travels 38,399.67 km from rest on a level straight. Neither exercise is a continuous ten-day browser session.

The build includes original motor and forest sound effects, player-driven strings, five types of stop, assisted handling and day/night lighting. The main art still needs bespoke surface detail, transitions and animation work. One family of hill environments is active. Venues have exterior interactions. There are no network sessions, populated towns, full interiors or verified all-device performance targets yet. See the [acceptance matrix](build-plan.md#release-gates).
