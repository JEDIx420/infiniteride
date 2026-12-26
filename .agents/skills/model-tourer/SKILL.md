---
name: model-tourer
description: Build, rig, export and review Infinite Ride’s fully faired sport tourer, loaded luggage, geared human rider, guitar, camera and café work poses in Blender and Three.js. Use for vehicle art, character animation, equipment fit, GLB integration and mobile visual acceptance.
---

# Model the loaded sport tourer

For web code and tests, use a checkout with the [browser study](../../../docs/starting-build.md) or its integrated successor. On main, see the [team brief](../../../docs/CODEX.md) for setup.

## Establish the target

1. Inspect the [vehicle sketch](../../../docs/concepts/tourer-sheet.png) for viewpoints and gear placement, then the [riding illustration](../../../docs/concepts/sport-tourer.png) for lighting and silhouette. Treat the sketches as visual references. Resolve scale against the [vehicle brief](../../../docs/vehicle.md) and verify any third-party material against the [asset register](../../../docs/assets.md).
2. Read the current [model](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/tourer.js), [scene adapter](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/scene.js) and [dynamics](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/dynamics.js). Capture the same parked three-quarter and rear chase views before changing geometry. Agree on attachment names and root transforms with the physics and animation owners. Keep art changes independent of drivetrain tuning.
3. Use the repo root for commands. Check `blender --version` and the bundled Three.js revision. Keep the master scene, bakes and intermediate meshes out of the Pages payload. Record the Blender version, actual source path, export script and build command so another agent can reproduce the GLBs.

## Lock scale before detailing

Work in metres with the root midway between the tyre contacts. In Blender use +Z up, +Y forward and +X rider-right. The glTF +Y-up conversion produces Three.js coordinates `(x, z, -y)`. Apply scale to geometry before rigging. Keep the root at identity and convert axes once.

| Runtime anchor | Placement or test |
| --- | --- |
| Front axle | (0, 0.293, −0.6825) m |
| Rear axle | (0, 0.306, +0.6825) m |
| Saddle | Approximately 0.810 m above ground, with a separate stepped pillion |
| Loaded width | Start below 0.90 m, check against the actual collision envelope |
| Walking rider | Feet on the local ground plane with the bike independently movable |

Build a temporary seated human first. Block the knee pocket, wrists, heel clearance, steering stops, windscreen and backpack. Check at full tuck, foot down, parked lean and both directions of turn. Resolve clashes before UV work.

## Build the bike and kit

1. Draw longitudinal curves through nose, tank, vent, belly and tail. Bridge them into mirrored quad surfaces. Use support loops and subdivision to maintain curvature, then add thickness, edge bevels and inner returns. Move a long rectangular light across the fairing. Repair pinched reflections and broken seams.
2. Revolve tyre, rim and disc profiles. Separate the hub, split spokes, calipers, carrier, inverted forks, steering head and swingarm by moving parent. Keep calipers stationary relative to the fork or swingarm while discs rotate. Model the chain side, silencer side, stand, brake lines, mirrors, screen and original LED signature individually.
3. Set two compressed tank-style packs on the rear seat and a soft saddlebag on each side. Keep the tank free. Build the mounting rails and tensioned straps. Check lamp visibility, exhaust clearance and suspension travel. The laptop belongs inside a padded side sleeve when stored. Fit a shaped guitar case to the rider’s back with two straps.
4. Preserve the silhouette and near-camera hardware. Bake screw heads, stitching, weave and shallow tread into surface maps for the riding mesh. Use clearcoat, satin plastic, rubber, leather, alloy and textile as distinct surfaces. Reserve emission for lights and displays. Inspect under direct sun, open shade and night lighting.

## Rig the person and actions

- Skin a continuous human mesh with shoulder, elbow, wrist, finger, hip, knee, ankle, spine, neck and visor controls. Sculpt corrections for bent knees and shoulders. Fit a full-face helmet, armoured jacket, trousers, gauntlets and riding boots. Position protectors at the joints through the entire movement.
- Make named sockets for both grips, footpegs, pelvis, stand, visor, camera, strap, pillion, panniers, laptop sleeve, keyboard, fretboard and strings. Put hand and boot IK targets on the moving hardware. Blend the left boot to the pavement as the bike stops. Stabilise the head relative to the horizon during lean.
- Author in-place ride, tuck, brake, park, dismount, walk, jog, remount, camera, typing, picking and strumming clips. Bake constraints onto deform bones. On dismount keep the loaded motorcycle at its parked transform. During work, rest the case by the stool, seat the rider and place ungloved fingers over the keys. During a gig place the left hand on the neck and the right hand over the strings. Return the helmet and props correctly on every exit, including interruption.
- Match the geometry of the instrument and case. Check string contact with isolated input events. Let the audio engine own note timing. Keep the screen on the laptop fictional and legible from the work camera.

## Export and integrate

1. Keep separate editable high-resolution, inspection, ride and distant collections. Start with the triangle budgets in the vehicle brief. Preserve joints, UV boundaries, sockets and contact surfaces when decimating. Atlas compatible materials per moving assembly. Bake tangent-space normals and pack occlusion, roughness and metallic into R, G and B. Use sRGB for base colour and emission, linear sampling for data maps.
2. Use Blender’s glTF 2.0 exporter with binary GLB, +Y up, selected collections, skin weights, tangents and named animation clips. Re-import into a blank scene and verify measurements, handedness, pivots, normals, bone bindings and clip durations. Run the Khronos glTF Validator. Resolve errors and document remaining warnings.
3. Use `GLTFLoader` from the same Three.js revision as the web build. Resolve assets relative to the importing module using `new URL(relativePath, import.meta.url)`. Bundle decoders locally if using Meshopt or KTX2. Test a cold load below `/infiniteride/`. Preserve the procedural fallback if a fetch or decoder fails.
4. Preserve the synchronous `createTourer()` return contract `{bike, rider, pose}`. Attach loaded content under the existing roots. Swap after validating the sockets and applying the latest pose. Keep the two root objects stable. Release superseded GPU resources only after checking shared ownership.

The scene supplies translation, yaw and pitch. Internal articulation consumes `time` in seconds, signed `speed` and `stride` in m/s, positive-left `lean` in radians and `steer` normalised by the scene as `bike.steer / 0.53`. Convert the normalised input to radians once at the fork. Roll wheels about local X by negative signed distance divided by rolling radius. Use `braking` to modulate the rear light. Set `walking` with either `playing` or `working` for venue poses. The `pluck` input is a decaying 0–1 accent.

## Verify before handoff

- Sweep both signs of roll through 0.70 radians at 20 m/s with small steering inputs. Check tyre contact against the local road plane within 2 mm on flat ground. Test steering lock separately at walking speed. Check for ground strikes, hand separation, gear clipping and floating feet over slopes, braking and origin shifts.
- Test repeated transitions among all four modes. Verify that only one helmet, laptop and instrument are visible in their intended places. Confirm the bike stays parked while the player walks out of sight and returns. Inspect a clean camera capture for hidden rider geometry.
- Capture matched browser frames from both sides, front, rear, chase, stage and desk at desktop, phone portrait and tablet landscape sizes. Compare the hero shape at 0, 5, 60 and 160 km/h. Record visible triangles, draw calls, transferred bytes, texture memory estimate, p95 frame time, device and browser. Distinguish offline look reviews from actual browser results.
- Hand back the source and runtime paths, build command, asset provenance, socket list, clip names, measured results, images and any unverified device or animation cases. Keep verification evidence separate from concept art.
