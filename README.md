# Infinite Ride

You have a full tank, enough money, a camera, a laptop and a guitar. Somewhere past the next bend, a café owner is putting out chairs. You can play for the regulars tonight, stay until the rain stops or keep riding.

**[Start here · Codex team prompt](docs/CODEX.md)**  ·  [Production plan](docs/build-plan.md)  ·  [Reference drawings](docs/references.md)  ·  [Agent skills](.agents/skills/)  ·  [Libraries and tutorials](docs/research.md)

![Side and rear views of the loaded crimson 310-class tourer and rider, with luggage study](docs/concepts/tourer-sheet.png)

## What to build

A premium 3D motorcycle travel game that runs as a static site on GitHub Pages. Ride through a changing landscape for ten real days in one direction, turn anywhere, park and keep exploring on foot. Only the places you travel through appear on your map. Photography, busking and café work are choices. There is always enough to keep going.

| What the team needs | Where to find it |
| --- | --- |
| The player's day, six regions, income and guitar inputs | [Game design](docs/design.md) |
| Sketches, camera compositions and specific corrections for the artist | [Visual brief](docs/references.md) |
| How to build the sport tourer, luggage, rider and animations | [Modelling and rigging](docs/vehicle.md) |
| Sources, licences, texture and model budgets, sound effects | [Asset shortlist](docs/assets.md) |
| Procedural geography, roads, scenery and fog of discovery | [World engineering](docs/world.md) |
| Lean, grip, control inputs and a ten-day distance test | [Riding model](docs/dynamics.md) |
| Work assignments, milestones, dependencies and acceptance checks | [Build plan](docs/build-plan.md) and [kickoff](docs/CODEX.md) |

![Four moments from an unhurried ride, from the first hill climb to a courtyard performance](docs/concepts/day-sheet.png)

*The drawings are production references. The finished game is still to be built.*

## Repository state

This branch keeps the production handoff alongside the [original Godot study](project.godot). Its early graphics are superseded. The optional [pages-study branch](https://github.com/JEDIx420/infiniteride/tree/pages-study) contains an earlier browser experiment, static entry point and executable tests. [Inspect or reuse it](docs/starting-build.md) independently. No deployment is required to begin work.
