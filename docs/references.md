# Visual direction · The road to B-Side

[Production plan](build-plan.md) · [Vehicle dimensions](vehicle.md) · [Production assets](assets.md) · [Player experience](design.md)

These three original illustrations are art direction for a 3D game. Use the sketches to judge proportion, pose, composition and atmosphere. Use the dimensioned table in the vehicle brief for actual modelling measurements. The final review needs interactive, real-time frames.

## 01 · Build the silhouette first

![Design studies for the compact sport tourer, luggage, rider and camera compartment](concepts/tourer-sheet.png)

**Read the upper pair together.** From the side, preserve the low nose, climbing fairing line, dark opening behind the front wheel, knee recess and stepped tail. From the rear, keep the luggage narrow enough that a player can read the lean, tyre contact and tail light. Give the panniers real rails and keep them clear of the exhaust. Use two tank-style soft packs strapped to the **pillion**, leaving the fuel tank clear.

**Use the bottom row for animation.** The camera has a padded divider. Keep the laptop in a sleeve, zipper within reach from the ground. Test whether a gloved hand can release the fastener. The guitar belongs on the rider, with two straps. Model the actual acoustic instrument first and fit the case around it. Allow room behind the helmet in the tucked pose. Select one consistent scale and strap orientation across all cameras. Drawings can compress the case and differ between views.

**Required turnover.** Supply true left, right, front, rear and top orthographic renders from the same authored model, an unhelmeted face study, component breakdown and a turntable under a moving strip light. Include the stand, foot placement and instrument at both steering locks. Consent to a silhouette review does not approve unfinished surfaces.

## 02 · Four frames that should exist in the game

![Riding through tea, working through rain, photographing a lagoon, and performing in a courtyard](concepts/day-sheet.png)

| Frame | Build the shot | Player agency and continuity |
| --- | --- | --- |
| Upper left · The climb | Begin with a chase camera about 4.5 m behind and 1.7 m above the road. Frame the vanishing point over the rider's shoulder. Stagger tea rows, mile stones and silver oaks to show speed. | Bend into a genuine fork. The red roof becomes visible in the gap before the sign. Test the same view on a narrow phone. Keep both pillion packs visible even where this study obscures them. |
| Upper right · The rain | Place the seat facing the lay-by, the parked motorcycle framed between two posts. Warm tile bounce, cool rain beyond the drip line, wet reflections under the eaves. | Park, walk in, unzip the sleeve and take a seat. Orbit enough to see the bike where it was left. Pause or end work instantly. Only one laptop, case and helmet exist throughout. |
| Lower left · Last light | A footpath descends from the turnout to a natural foreground frame. The boat crosses a bright band of water. The headland breaks the horizon. | The boat moves through the world. The player chooses when to fire the shutter. A longer walk changes parallax. Keep the bike in the picture if the player wants it. |
| Lower right · The set | A low pool of warm light on hands and soundboard. An amber bulb and cool sky make the face legible. Seat people at varying heights and orientations. | Let a single picked string move the wrist and sound. Listeners settle, react or leave naturally. Afterwards the player can stand up and ride into the night. |

Keep one character identity, armour, hair, mirror placement, bike trim and luggage configuration throughout. The rider wears the full helmet and gloves whenever moving on the bike. The light and weather may change while the vehicle stays put. No texture depicting a finished landscape can substitute for the walkable location.

## 03 · Finish and light

![Production lighting goal for the loaded bike and rider on a mountain road](concepts/sport-tourer.png)

Use the crimson paint as the most saturated element near the camera. Read separate highlight widths on clearcoat, satin armour, rubber and woven webbing. Let the dark jacket keep sleeve folds in deep shadow. Introduce mist between ridges, with a clear band of sight at the next curve. Rain changes reflectivity, road hiss, spray and braking together. Look for a dry patch beneath the canopy.

### Interface direction

- **In motion** place a 2–3 px tapered rev arc around one large tabular speed numeral with a small gear marker at the end. Use warm white type, an adaptive dark shadow and a single amber warning accent. Test against bright sky, wet asphalt and night. Fade all but speed and gear after the first few seconds. No heavy panel, cash counter, waypoint queue or permanent minimap.
- **At rest** surface one nearby action as a verb and place name. One press expands a short list. Transition from engine sound to the room tone as the rider approaches the counter. Keep the scene visible around it.
- **While playing** use the lower band as a soundboard with six fine strings of visibly different weights. Chord names follow a thumb arc. Show a short highlight where a finger touches, haptic feedback only if available and enabled. Hide speed and travel controls. A one-handed tap layout must allow picking and strumming.
- **In the viewfinder** use quiet corner guides, exposure and focal length. Everything disappears in the saved image. Keep one accessible way back on every device.
- **On phones** keep the road's vanishing point above the hands. Use at least 48 CSS px hit areas, inset from safe areas. Avoid forcing rotation. In portrait pull the chase camera back enough to keep the tyre and the guitar headstock in frame. In landscape let the player swap hand roles.

### Compare with the study

[Parked / opening mesh](previews/start.png) · [Chase mesh](previews/chase.png)

These two comparisons are offline Blender renders of earlier generated geometry under approximate light. Use them for scale and to identify what needs replacing. Do not present either as a production screenshot. For the next review, pair the same in-game viewpoint with the matching reference above. Include device, geometry tier, build ID, camera, weather, seed and coordinates. Flag the three largest visible gaps before adding another region.
