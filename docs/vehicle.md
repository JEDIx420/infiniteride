# Sport tourer, rider and equipment

*Baseline references and executable tests on this page refer to the optional [pages-study branch](https://github.com/JEDIx420/infiniteride/tree/pages-study). See [setup instructions](starting-build.md).*

[Web model](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/tourer.js) · [Riding dynamics](dynamics.md) · [Project](../README.md)

## What must read on a phone

A fully faired crimson sport tourer carries two compressed bags on the pillion and two soft side panniers. The instrument travels diagonally across the rider's back. Leave the tank clear for a crouch. The full-face helmet, reinforced shoulders, gauntlets, trouser protection and ankle boots stay recognisable from chase distance. The jacket has warm reflective bands. The twin tail lamps must remain visible under the load when braking.

The initial web asset is original procedural geometry. It has sculpted cross sections, curved fairing panels, moving wheels, a separate fork, alloy rotors, trellis rails, an angled silencer, webbing, reflective strips, an instrument case and posed limbs. At an on-foot performance the guitar comes out, the rider removes the helmet and the helmet appears on the parked bike. A café work pose puts the case by a stool and animates ungloved hands over a laptop with a coffee on the table. The model uses vertex colours and standard metallic/roughness materials. It still needs a finished surface pass, a continuous character skin, facial animation, hand detail and authored transitions.

## Scale and reference

Use the [TVS specification sheet](https://www.tvsmotor.com/tvs-apache/rr-310) and the [manufacturer's illustrated brochure, page 24](https://www.tvsmotor.com/tvs-apache/-/media/Brand-Pages/Apache/Brochure/2026/RR_310_Product_Brochure.pdf#page=24) to check the proportions of this sport-touring class. Keep the game's own panel shapes, lighting signature, paint lines and plates. Leave third-party marks, product imagery and CAD outside the distribution.

| Anchor | Production guide | Current handling |
| --- | --- | --- |
| Distance between axles | 1,365 mm | Front at Z −0.6825 m, rear at +0.6825 m |
| Reference length and height | 2,001 mm and 1,135 mm | Fitted bike mesh is approximately 1.98 m long. The loaded upper pack reaches about 1.20 m. |
| Saddle and ground clearance | 810 mm and 180 mm | Target the seat under the pelvis and check the lower fairing under braking |
| Front and rear tyre designations | 110/70 ZR17 and 150/60 ZR17 | Nominal radii of 293 and 306 mm from rim radius plus sidewall height. Effective rolling radius is tuned separately. |
| Front and rear brake disc diameters | 300 and 240 mm | Keep rotors centred on the axles and calipers fixed to the carrier |
| Maximum luggage envelope | Design target of 0.90 m overall width | Current width is roughly 0.886 m including the outer buckles. Use the loaded width when checking obstacles. |

Use metres throughout. The engine faces negative Z, with Y up. Set the parent origin on the road between the tyre contacts. The scene owns each root's translation, yaw and pitch. The model owns internal roll and articulation. The two roots let the player walk away while the motorcycle remains parked.

## Art and modelling pass

| Pass | Authoring instructions | Review gate |
| --- | --- | --- |
| 1. Contact sheet | Build left, right, front, rear and rider-eye orthographic views. Place the rider, tyre contact points, bars, pegs, screen and luggage volumes before sculpting panels. | Check silhouette from the chase camera and in a 390 px portrait viewport. Identify the fairing, rear packs, panniers, guitar and helmet without labels. |
| 2. Surface continuity | Draw longitudinal curves for the tank, nose, side vents, belly and upswept tail. Bridge them into mirrored quad patches. Give panel edges thickness and bevels, leave working clearances at steering lock, then break symmetry for the exhaust, chain, controls and stand. | A long softbox reflection crossing a panel should stay smooth through its length. Inspect its return edge, inner surface and mirror seam. |
| 3. Running gear | Revolve separate profiles for tyre, rim and rotor. Array split spokes around the hub. Bake shallow grooves into normal maps at distance, retain the crown silhouette and sidewall. Put the steering axis through the headstock. Keep handlebars, fork sliders, axle, caliper, disc and wheel mechanically distinct. | Inspect the steering sweep, brake dive, tyre roll, chain alignment and rear compression from beside the motorcycle. Nothing rotates with the wrong parent. |
| 4. Gear | Sculpt sag around the pillion straps and seam tension on the soft panniers. The rear packs need two visible layers. Add a padded laptop sleeve inside a pannier and a separate camera divider. Keep the exhaust outlet and lamps clear. Shape the instrument case to fit the same soundbox and neck used on stage. | Test a full tuck, a left foot down, a right foot down, standing on the pegs, and a loaded dismount. The guitar follows the spine. The rear bags stay on the seat. |
| 5. Rider | Sculpt consistent proportions in an A-pose. Fit the jacket over shoulder and elbow protectors. Bake stitching, creases, sleeve tension and glove panels. Rig shoulders, wrists, fingers, spine, knees, boot soles, neck and visor. Use corrective shapes at bent elbows and hips. | No cylinder gaps at joints, fingers clear clutch and brake levers, boots reach the ground at idle. The player's face remains consistent across photography, laptop and gig shots. |
| 6. Materials | Separate lacquer, painted plastic, metal, rubber, visor, leather, textile and retroreflective piping. Use a soft environment reflection and subtle roughness breakup. Bake occlusion in creases and seams. Keep painted accents sharp and glass highlights legible. | Compare sunrise, direct sun, overcast, rain and night. No crushed gear detail, glowing black rubber, flickering zippers or permanently white mirrors. |
| 7. Close actions | Animate removing helmet and gloves, freeing the guitar straps, unzipping the laptop sleeve, unfolding the display and stowing the equipment. Fit the hands to the actual camera, string plane, neck, keyboard and trackpad. | In a café the player can see the laptop leave the luggage, sit down, finish a work session and stow it. No equipment duplicates on a cancelled action. |

### Candidate materials

These are production candidates. The procedural build downloads no texture from these providers.

| Source | Intended use | Import decision |
| --- | --- | --- |
| [ambientCG Fabric 081 A](https://ambientcg.com/view?id=Fabric081A) | Woven technical jacket | Sample the weave at shoulder scale. Retain the normal and roughness detail and recolour the jacket panels. |
| [ambientCG Fabric 082 A](https://ambientcg.com/view?id=Fabric082A) | Pannier panels and instrument case | Set the weave direction separately on each sewn panel. Use mipmaps to prevent shimmer. |
| [Poly Haven Brown Leather](https://polyhaven.com/a/brown_leather) | Saddle, boot creases and leather case tabs | Use low-amplitude grain and selectively masked edge wear. Avoid repeating a single large wrinkle across the saddle. |

The providers publish [ambientCG assets](https://docs.ambientcg.com/license/) and [Poly Haven assets](https://polyhaven.com/license) under CC0. Record the source, artist, licence, download date, resolution and edits when an asset actually enters the build. Keep high-resolution masters outside the static site. Export only derived local runtime maps. Any commercial model needs explicit distribution terms suitable for a public repository before inclusion.

## Rig contract and export

- Keep the existing `createTourer()` interface while introducing art assets. Use a loader adapter that returns separate bike and rider roots plus `pose`. Keep the lightweight procedural rig available during loading and recovery.
- `time` is in seconds. `speed` and `stride` use signed metres per second. Positive `lean` rolls left in radians. The scene passes `steer` normalised by the steering limit. `braking` brightens the lamps. Set both `walking` and `playing` for the performance pose and send a 0–1 `pluck` impulse to the strumming hand. Set both `walking` and `working` for the laptop pose. The desk extends approximately one metre ahead of the root, so face it into free space.
- Preserve named anchors for both wheel axles, fork, left and right grips, footpegs, sitting point, side stand, helmet seat, guitar strap, string plane, laptop sleeve and camera. Attach rigid parts to moving anchors. Skin the garments and anatomy. A two-bone solver currently tracks the gloves and boots. Blend authored clips with hand and foot constraints on the production skeleton.
- Author separate clips for idle, start, ride, tuck, brake, foot-down, park, mount, dismount, walk, jog, helmet removal, camera raise, seated typing, guitar preparation, individual picking and strumming. Blend by speed and contact. Use instrument events to time string contact. The sustain of a note should never depend on frame rate.
- Retain the high-resolution source in Blender. Bake tangent-space normals, ambient occlusion, roughness and metallic values to a clean retopology. Store base colour and emission as sRGB and other maps as linear data. Compare the exported GLB against the source under the same lighting. Apply mesh compression and KTX2 textures only once matching local decoders and a fallback path exist in the Pages bundle.
- Test initial combined budgets of 100k–140k triangles for close inspection, 45k–70k while riding, and 12k–25k for a parked bike and distant companion. Preserve tyre, helmet, luggage and guitar silhouettes on lower tiers. First save draws by atlasing trim and accessories and merging by material and moving parent. Reduce pore detail and spoke geometry before simplifying visible body panels.

## Quality evidence and next tests

In the current code, traversal of the visible meshes gives **67,152 triangles across 36 meshes** while riding. The parked motorcycle plus the performing player totals **70,956 triangles across 38 visible meshes**. A café session with the parked motorcycle, stool, table, laptop, cup and rider uses **76,300 triangles across 44 visible meshes**. These counts precede shadow passes and environment rendering. They are geometry counts, not frame-rate measurements.

Node checks exercised ride, walk, performance and work transforms over 500 frames. Temporary Blender previews of the generated meshes were used to check the silhouettes and adjust the hand positions. A 141-position flat-ground sweep between −0.70 and +0.70 radians of roll at 20 m/s and a small steering input kept the sampled wheel minima within 0.7 mm of the plane and the boots more than 80 mm clear. The sweep measures mesh alignment under controlled inputs. Grade changes, braking pitch, suspension travel and world collisions require separate tests.

For release review, take matched rear, side, front three-quarter, low front, parked and stage shots in the actual browser. Inspect the bike at 0, 5, 60 and 160 km/h. Compare load cost, p95 frame time, material count and battery impact on laptop, phone and tablet. Repeat at a region boundary and after reloading a save.

## Modelling references for the next team

The video links below identify useful demonstrations from the creators' descriptions and chapter lists. They are references for technique. No video imagery, music, models or rigs are bundled.

- [Kim Sergei_3D, sport bike modelling process, May 2026](https://www.youtube.com/watch?v=rjY7oNvq1QM) covers hard-surface shaping, proportions and reflected light. Use a rotating reflection to review the tank and fairing before painting them.
- [CG Cookie, modelling a complex motorcycle](https://www.youtube.com/watch?v=EnEWjuigTUU) has chapters on checking human scale at 20:35 and mesh density at 30:03. Place the rider during blockout.
- [Reality Fakers, motorcycle tyre tread](https://www.youtube.com/watch?v=oSH-nuPZTeY) shows tread shaping and wrapping. Review the curvature section at 09:52, then bake detail for the touring camera.
- [Vehicle Rig Factory, motorcycle rigging, April 2025](https://www.youtube.com/watch?v=wiDAohGdn6w) demonstrates a commercial rigging workflow. Use its motion as a comparison. The game can use native Blender constraints and exported joint animation.
- [Darrin Lile's modelling course outline](https://mohr.uoregon.edu/classes/modeling-a-motorcycle-in-blender/) describes a curve-led frame, fitted assemblies and UV work. Full course access may require sign-in.
- The [Khronos Blender exporter](https://github.com/KhronosGroup/glTF-Blender-IO) and [glTF Validator](https://github.com/KhronosGroup/glTF-Validator) provide the final interchange and validation path.
