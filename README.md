# Infinite Ride

A motorcycle, a camera and a guitar. Take a side road through the hills, walk down to a lookout, and decide whether to spend the night playing at the café.

**0.1 · Single-player Godot prototype**

[Game design and concepts](docs/design.md) · [Build plan and multiplayer](docs/build-plan.md) · [Try the project](https://github.com/JEDIx420/infiniteride/archive/refs/heads/main.zip)

![Prototype geometry with a motorcycle on a road through terraced tea gardens and a café to the left](docs/opening.png)

*Opening scene geometry from the project, rendered in Blender for review. Lighting is approximate. Godot adds fog, signs and interface elements.*

## Take the first ride

1. Download the ZIP above and unzip it, or clone this repository.
2. Open the standard **Godot 4.8** editor. Import the root `project.godot` file.
3. Press **Play Project** (F5). No add-ons, asset downloads or server are required.

Follow the bend for about 30 metres. Look for the red roof on the left. Brake, park with **E**, walk to the café and turn around to frame the motorcycle. Open the camera with **C**. Back on the bike, continue to the first junction, pick a side and open **M** to see how little of the valley you know.

| Action | Controls |
| --- | --- |
| Ride or walk forward, back up | W / S or up / down |
| Steer or turn | A / D or left / right |
| Brake to a stop | Space |
| Park or remount within 2.8 m | E |
| Jog, turn on foot | Hold Shift, drag with right mouse button |
| Open or close the local map | M |
| Take out or put away the camera on foot | C |
| Frame, zoom, photograph | WASD or right-drag, scroll wheel, Space or left click |
| Close the map or camera | Esc |

The game saves your motorcycle, odometer and discoveries every 15 seconds of active play, on parking and on a normal window close. A resumed trip starts seated on the bike. In the editor, **Project → Open User Data Folder** locates `ride-v1.save` and the `photos/` directory. To start fresh, close the game and move the save aside. Photos stay separate.

## What works today

- A rideable road network with junctions, backtracking, restricted off-road speed, and 25 nearby terrain tiles loaded at once.
- An animated motorcycle and rider, walking, a parked bike that stays put and an on-foot viewfinder with local PNG capture.
- A north-up, 105 m local map. Passing within about 18 m reveals nearby ground, road segments and stops. Generating a tile does not mark it visited.
- Five original roadside models with blocked building footprints. B-Side is a live café, Kaapi a coffee kiosk, Mile 9 a fuel station, Cloud Rest a lodge, and Blue Gap a lookout.

**Scope.** The buildings are exterior landmarks. Buying fuel, selling prints, performing, sleeping, weather, residents and multiplayer are planned. The prototype is silent. The sky is fixed, the roads are level, and the vegetation has no collision. Very long journeys still need origin shifting and incremental saves. See the [build plan](docs/build-plan.md) for the limits and next tests.

## Art direction

These generated illustrations describe the intended experience. The prototype above uses simpler, code-built meshes.

| [Monsoon Miles](docs/design.md#monsoon-miles) | [Salt & Silver](docs/design.md#salt--silver) | [The Last Set](docs/design.md#the-last-set) |
| --- | --- | --- |
| ![The first fork after rain](docs/concepts/monsoon-miles.png) | ![A photographer at a coastal lookout](docs/concepts/salt-and-silver.png) | ![An evening guitar set on a veranda](docs/concepts/the-last-set.png) |
| Ride through the hills | Find a photograph on foot | Make a place feel familiar |

## Local checks

From the repository root, with Godot 4.8 on the path, run

```sh
godot --headless --script res://tests/world.gd
godot --headless --script res://tests/ride.gd
godot --headless --quit-after 10
```

The first two commands exit nonzero for failed checks. The third launches the scene without graphics. The [visual checklist](docs/build-plan.md#first-desktop-playtest) covers controls, rendering, audio expectations and photo output on a desktop.
