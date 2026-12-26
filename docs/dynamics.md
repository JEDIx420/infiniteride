# Riding the loaded sport tourer

*Baseline references and executable tests on this page refer to the optional [pages-study branch](https://github.com/JEDIx420/infiniteride/tree/pages-study). See [setup instructions](starting-build.md).*

**Handling brief.** At walking pace, turn the bars and ease into a parking spot. At the next bend, the rider rolls into the corner and the road starts sweeping across the screen. When the throttle closes, the engine note falls and the bike coasts into the next view. The weight of the rider, luggage and instrument should be legible without forcing a player to balance at a traffic stop.

[Simulation module](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/dynamics.js) · [Automated checks](https://github.com/JEDIx420/infiniteride/blob/pages-study/tests/dynamics.mjs) · [Project](../README.md)

## What the executable model does

The web game uses an assisted single-track model. Each tick takes rider input, surface and road grade, calculates forces and steering, and integrates a new pose. Motion works independently of Three.js, the camera and the interface. The parameters below belong to a game. Actual motorcycle behaviour depends on much more than this model captures.

| Part | Current implementation | Provenance |
| --- | --- | --- |
| Reference dimensions | 1.365 m between axles. An approximately 0.304 m effective rear radius | [TVS RR 310 specifications](https://www.tvsmotor.com/tvs-apache/rr-310) give the wheelbase and a 150/60-ZR17 rear tyre. Effective rolling radius is our approximation. |
| Loaded mass | 265 kg | The same reference lists 174 kg kerb weight. Our assumed 91 kg payload covers a rider, gear, luggage, guitar and laptop together. |
| Power delivery | Six gears, 1,700 rpm idle, a 29 N·m torque peak at 7,900 rpm and about 28 kW near 9,800 rpm | TVS provides those anchors in its [engine specification](https://www.tvsmotor.com/tvs-apache/rr-310). The rest of the curve, overall reductions and 91% driveline efficiency are game tuning. Automatic shift decisions are a player assist. |
| Speed | Hard ceiling of 160 km/h. Reverse is capped at 1.45 m/s. | Design choices. Reverse represents pushing the motorcycle with the rider's feet. |
| Surface | Dry asphalt and loose ground use separate grip and rolling resistance. Power falls away gradually above the loose-ground target. | Grip values 0.98 and 0.56 and the 12 m/s off-road target are tuning parameters, pending playtests. |
| Visual response | Speed-sensitive roll, effective wheel steer, grade and a damped pitch response to acceleration | Pitch gives the renderer a cue for suspension dive and rebound. Front and rear contact patches still need individual suspension travel. |

### A tick in detail

1. **Drivetrain.** Damp the throttle input, infer wheel rpm from signed speed, and select a gear with different thresholds for upshifts and downshifts. Starting from rest allows clutch slip. An assisted shift cuts torque and restores it over 135 ms. The piecewise torque curve drives the rear wheel through the selected ratio. Overrun drag slows the bike off throttle.
2. **Straight-line forces.** Subtract rolling resistance, quadratic aerodynamic drag and gravity along the grade. Hold at zero on slopes. Prioritise braking when inputs overlap. Backing up first brings the bike to a full stop.
3. **Combined grip.** Start with a budget of μg cos(slope). After the longitudinal demand, the remaining side acceleration is the square root of the squared budget less the squared longitudinal demand. This makes the turning arc widen under heavy braking. See Bengt Jacobson et al., [Vehicle Motion Engineering, equation 2.41 and figure 2-55](https://research.chalmers.se/publication/526795/file/526795_Fulltext.pdf#page=165). The simplified circular envelope represents aggregate grip. Separate front and rear tyre slip, camber and load transfer are future work.
4. **Cornering.** Below 2 m/s, the front wheel sets curvature with a steering lock of about 30°. Between 2 and 6 m/s, blend toward roll-controlled steering. At speed, the target lean is arctan(v² × curvature / g). A damped roll response and a rate limit let the player feel the transition before the heading changes substantially. Actual lean feeds back into curvature, limited by both grip and steering lock. See Stanglmayr et al., [Measuring Motorcycle Dynamics with Smartphones, §1.1 equation 1](https://www.ifz.de/IMC/Session8/IMC2020-Session8-IFZ_2020_TUD_Paper_Smartphones_MotorcycleDynamics.pdf#page=2), and the [kinematic bicycle model derivation](https://thomasfermi.github.io/Algorithms-for-Automated-Driving/Control/BicycleModel.html).
5. **Integrate.** Use the midpoint heading, average signed speed and horizontal projection of the travelled distance. Keep x and z in double-precision world metres. Subtract the local rendering origin only when placing the models. This isolates the odometer and vehicle trajectory from tile reloads.

## Implementation contract

Call `createBike()` once. Send the same `stepBike(state, controls, STEP)` inputs on keyboard, gamepad or touch. The module mutates the supplied state. Advance at 120 Hz using accumulated active frame time. See Glenn Fiedler's [Fix Your Timestep!](https://gafferongames.com/post/fix_your_timestep/) for a worked accumulator and interpolation tutorial. Reset the backlog after backgrounding a browser tab or closing a modal. Do not simulate hours of stale input on return.

| Field | Meaning |
| --- | --- |
| `turn` | −1 is full right, +1 is full left. A keyed turn is filtered and a thumb can request a fractional turn. |
| `throttle`, `brake`, `reverse` | Independent values 0–1 for forward drive and brake, plus a boolean walking-back request. The brake wins over both. |
| `grade`, `asphalt` | Rise per metre of forward horizontal run, clamped to ±0.45, and a boolean surface sample. For accurate grade, sample the road at the two wheel positions. |
| `x`, `z`, `yaw`, `speed` | Absolute metres, radians and signed m/s. Zero yaw faces −Z. Left turns increase yaw toward −X. |
| `steer`, `lean`, `pitch` | Radians. Positive values mean front wheel left, body rolled left and nose up respectively. The pitch signal already includes the grade. The current [scene adapter](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/scene.js) passes `steer / 0.53` into the tourer's normalised fork input. Keep the physics state in radians and do this conversion once. |
| `gear`, `rpm`, `throttle`, `shiftTime` | Inputs for engine sound and the instruments. The shift timer counts down in seconds. |
| `acceleration`, `lateral`, `yawRate`, `traction` | Signed longitudinal and lateral acceleration, angular speed and fraction of the available traction budget. Keep these in diagnostics. |

## What is verified

Run the fast suite with `node --test tests/dynamics.mjs`. To include the full-duration, straight-line integration check, run `RIDE_ENDURANCE=1 node --test tests/dynamics.mjs` from the repository root.

| Test | Result or acceptance condition |
| --- | --- |
| Flat asphalt acceleration from rest | Current tuning reaches 60 km/h in about 3.36 s and 100 km/h in 6.95 s. All six gears appear in order. |
| Rest, braking and reverse | No stationary yaw or unattended rolling. Brake and reverse together hold a stop. |
| Corner response | Left and right trajectories mirror. High-speed steering angles become smaller. Steady lean agrees with the ideal relation within 0.0001 radians. |
| Surfaces and combined demand | No instantaneous snap to the dirt speed. Braking consumes cornering capacity. Combined demand stays within the envelope during 12,000 mixed-input ticks. |
| Fixed time and coordinates | The same tick inputs give identical state at 30, 60, 90, 120 and 144 Hz rendering schedules in Node. A 45,000 km coordinate offset changes displacement by less than 0.1 mm over the test arc. |
| Ten-day straight-line run | The accelerated test completed 103,680,000 fixed ticks in Node. From rest on an ideal level straight at full throttle, the motorcycle travelled **38,399.673 km** in 240 simulated hours. The maximum theoretical distance is 38,400 km. |

The ten-day run covers the dynamics module in isolation. It does not load roads, render frames, exercise storage, validate geography or run a browser for ten days. For a bounded world, every uninterrupted end-to-end crossing must exceed 38,400 km at this speed cap. If riding from a central spawn to the nearest edge should also last ten days, allow at least that distance **on each side**. Recheck the distance when changing any speed cap or adding boosts, fast travel or time compression.

## Next engineering passes

1. **Wheel contact and suspension.** Add front and rear surface probes at the measured axle offsets. Use independent sprung travel with compression, rebound damping and bump stops. Animate the telescopic fork and swingarm around their hardware pivots. Verify the tyres stay grounded over a crest, a driveway and an origin shift, including with the bike parked.
2. **Rider and luggage.** Place hand, boot and seat targets on the rig. Blend head and torso slightly ahead of the turn. Keep the helmet horizon more stable than the chassis. Run a clearance sweep from full steering lock to full lean with panniers, rear bags and guitar case fitted. Lower the permitted lean if the loaded envelope intersects the road.
3. **Tyres and weather.** Split the combined budget by axle, include braking load transfer and camber, then model wet asphalt and gravel as separate profiles. Blend grip across transitions to avoid sudden yaw impulses. Record a repeatable straight stop, slalom and decreasing-radius turn for each surface.
4. **Input and camera tuning.** Let riders set steer sensitivity, trigger response, vibration and camera roll independently. Keep bike roll visible with a stable horizon by default. Verify a touch rider can brake while cornering, release a dragged-off control and recover after rotating the phone.
5. **Integrated endurance.** Replay a seeded cross-country trip using a headless route driver, record world and bike state every 100 km, and compare a continuous run with interrupted saves. Track active tile count, route continuity, ground contact, frame times and storage growth. Follow with sustained browser sessions on target desktop, phone and tablet hardware.
