# Riding the loaded sport tourer

**Handling brief.** At walking pace, turn the bars and ease into a parking spot. At the next bend, the rider rolls into the corner and the road starts sweeping across the screen. When the throttle closes, the engine note falls and the bike coasts into the next view. The weight of the rider, luggage and instrument should be legible without forcing a player to balance at a traffic stop.

[Simulation module](../web/dynamics.js) · [Automated checks](../tests/dynamics.mjs) · [Project](../README.md)

## What the executable model does

The web game uses an assisted single-track model. Each tick takes rider input, surface and road grade, calculates forces and steering, and integrates a new pose. Motion works independently of Three.js, the camera and the interface. The parameters below belong to a game. Actual motorcycle behaviour depends on much more than this model captures.

| Part | Current implementation | Provenance |
| --- | --- | --- |
| Reference dimensions | 1.365 m between axles. An approximately 0.304 m effective rear radius | [TVS RR 310 specifications](https://www.tvsmotor.com/tvs-apache/rr-310) give the wheelbase and a 150/60-ZR17 rear tyre. Effective rolling radius is our approximation. |
| Loaded mass | 265 kg | The same reference lists 174 kg kerb weight. Our assumed 91 kg payload covers a rider, gear, luggage, guitar and laptop together. |
| Power delivery | Six gears, 1,700 rpm idle, a 29 N·m torque peak at 7,900 rpm and about 28 kW near 9,800 rpm | TVS provides those anchors in its [engine specification](https://www.tvsmotor.com/tvs-apache/rr-310). The rest of the curve, overall reductions and 91% driveline efficiency are game tuning. Automatic shift decisions are a player assist. |
| Speed | Hard ceiling of 160 km/h. Reverse is capped at 1.45 m/s. | Design choices. Reverse represents pushing the motorcycle with the rider's feet. |
| Surface | Dry asphalt and loose ground use separate grip and rolling resistance. Power falls away gradually above the loose-ground target. | Grip values 0.98 and 0.56 and the 12 m/s off-road target are tuning parameters, pending playtests. |
| Visual response | Speed-sensitive roll, effective wheel steer and separate front and rear suspension travel | The difference in travel adds pitch to the road grade. Changes in contact height excite each spring independently. |

### A tick in detail

1. **Drivetrain.** Damp the throttle input, infer wheel rpm from signed speed, and select a gear with different thresholds for upshifts and downshifts. Starting from rest allows clutch slip. An assisted shift cuts torque and restores it over 135 ms. The piecewise torque curve drives the rear wheel through the selected ratio. Overrun drag slows the bike off throttle.
2. **Straight-line forces.** Subtract rolling resistance, quadratic aerodynamic drag and gravity along the grade. Hold at zero on slopes. Prioritise braking when inputs overlap. Backing up first brings the bike to a full stop.
3. **Combined grip.** Allocate a friction circle to each wheel using its surface grip, share of normal load, grade and camber. Braking shifts load forward and consumes grip at both wheels. Power consumes rear grip. The remaining side acceleration at each contact is the square root of the squared budget less the squared longitudinal demand. See Bengt Jacobson et al., [Vehicle Motion Engineering, equation 2.41 and figure 2-55](https://research.chalmers.se/publication/526795/file/526795_Fulltext.pdf#page=165). Wetness reduces grip by up to 31% on asphalt and 36% on loose ground. The coefficients and response rates are game tuning.
4. **Cornering.** The steering lock is 0.53 radians at walking pace. Between 3 and 7 m/s, blend into roll-controlled steering. Cap requested lateral acceleration at 8.05 m/s² or the lower limit set by grip and steering lock. Target lean is arctan(lateral acceleration / g). A brief countersteer above 5 m/s starts the roll. Releasing pressure returns the bars to centre faster than they turned in, while the damped chassis settles. See Stanglmayr et al., [Measuring Motorcycle Dynamics with Smartphones, §1.1 equation 1](https://www.ifz.de/IMC/Session8/IMC2020-Session8-IFZ_2020_TUD_Paper_Smartphones_MotorcycleDynamics.pdf#page=2), and the [kinematic bicycle model derivation](https://thomasfermi.github.io/Algorithms-for-Automated-Driving/Control/BicycleModel.html).
5. **Integrate.** Use the midpoint heading, average signed speed and horizontal projection of the travelled distance. Keep x and z in double-precision world metres. Subtract the local rendering origin only when placing the models. This isolates the odometer and vehicle trajectory from tile reloads.

## Implementation contract

Call `createBike()` once. Send the same `stepBike(state, controls, STEP)` inputs on keyboard, gamepad or touch. The module mutates the supplied state. Advance at 120 Hz using accumulated active frame time. See Glenn Fiedler's [Fix Your Timestep!](https://gafferongames.com/post/fix_your_timestep/) for a worked accumulator and interpolation tutorial. Reset the backlog after backgrounding a browser tab or closing a modal. Do not simulate hours of stale input on return.

| Field | Meaning |
| --- | --- |
| `turn` | −1 is full right, +1 is full left. Map signed thumb travel through `steeringInput(value, sensitivity)` once. The central 4% of travel on each side is neutral. Sensitivity from 0.4 to 1.5 changes partial turns while preserving full lock. Replays store the mapped value. |
| `assist` | The game enables corner speed assist by default. The solver accepts 0–1 and defaults to 0 for callers that omit it. Above 22% steering pressure the aid reserves rear grip and lets the rider tighten a line while braking. Sustained pressure eases the throttle and can apply light braking on fast entries. At full pressure the entry target is 10.5 m/s. The aid never picks a route or heading. |
| `bend` | An optional mountain road sample with a positive radius and nonnegative approach distance in metres. The advisory speed in m/s is √(radius × (5.1 − 1.1 × wetness)). The game checks up to 160 m ahead and accounts for distance travelled between samples. With assist enabled a braking curve reduces drive and applies the brakes as needed, allowing extra room before turn-in. |
| `throttle`, `brake`, `reverse` | Independent values 0–1 for forward drive and brake, plus a boolean walking-back request. The brake wins over both. |
| `land`, `wetness` | The solver probes `land.surface` at both wheels, carrying forward the height and surface ID at each wheel to distinguish bridge decks. Wetness runs from 0 to 1. |
| `grade`, `camber`, `asphalt` | Fallback samples for tests without a landscape. Grade and camber are rise per metre of horizontal run, clamped to ±0.45 and ±0.18 respectively. Asphalt is a boolean. |
| `x`, `z`, `yaw`, `speed` | Absolute metres, radians and signed m/s. Zero yaw faces −Z. Left turns increase yaw toward −X. |
| `steer`, `lean`, `pitch` | Radians. Positive values mean front wheel left, body rolled left and nose up respectively. The pitch signal already includes the grade. The [scene adapter](../web/scene.js) passes `steer / 0.53` into the tourer's normalised fork input. Keep the physics state in radians and do this conversion once. |
| `gear`, `rpm`, `throttle`, `shiftTime` | Inputs for engine sound and the instruments. The shift timer counts down in seconds. |
| `acceleration`, `lateral`, `yawRate`, `traction` | Signed longitudinal and lateral acceleration, angular speed and fraction of the available traction budget. Keep these in diagnostics. |

## Steering on keyboard, controller and touch

Hold W or ↑ for gas, use A and D or ← and → to steer, and hold Space to brake. S or ↓ stops first and then backs up. R toggles cruise above 20 km/h on asphalt. On touchscreens, slide the steering pad with one thumb and drag between Gas and Brake with the other. Crossing 30% of the pad width from the centre gives full lock. A standard gamepad uses the left stick to steer, right stick to look, RT for gas, LT for braking, B to back up and RB for cruise. Holding a trigger across a pause requires a return to neutral before riding resumes.

The mountain shortcut on the title or pause menu places the rider and motorcycle together on the pass, stationary. Jumping does not change distance, cash, fuel or photographs. Earlier road layouts use a separate journey so the player can return to the original map through Saved journeys.

## Steering measurements

These are automated simulation results at 120 Hz in Node 24.3.0. The baseline is [da0ec96](https://github.com/JEDIx420/infiniteride/commit/da0ec96). The current column uses the solver and tests in this checkout with corner speed assist enabled. These times exclude touchscreen, browser, renderer and display latency.

Start upright at the origin facing −Z, in third gear at 6,300 rpm on level dry asphalt. Set speed to 20 m/s before each tick to isolate the steering response. Hold full left on ticks 1–60 and release on ticks 61–180. Leave throttle and brake at zero. The first positive heading after the countersteer should arrive within 100 ms and the next second should add under 2° of heading after release.

| Metric at 72 km/h | Baseline | Current |
| --- | ---: | ---: |
| First positive heading | 175 ms | 67 ms |
| Lean after 100 ms | 8.79° | 22.36° |
| Heading at release | 5.56° | 8.95° |
| Additional heading in the next second | 5.35° | 0.63° |
| Time after release to fall below 2° lean and 0.35 m/s² lateral acceleration | 475 ms | 200 ms |

Two more checks let speed vary.

- On level asphalt at full wetness, start at 10 m/s in first gear at 6,300 rpm. Hold full throttle and full left for 360 ticks. The baseline turned 28.09° and exited at 21.54 m/s. The assisted setup turned 106.62° and exited at 10.09 m/s.
- On seed 247, version 2, follow the first 2 km north on a wet analytical road surface. The test driver aims 10 m ahead, targets 18 m/s and updates every 16 ticks. With left, neutral and right taps, maximum east–west distance from the centreline fell from 19.35 m to 0.39 m. Analogue control peaked at 0.69 m in the current build.

The version 3 mountain check follows 940 m of the surveyed pass in both directions, in dry and fully wet conditions. A test rider holds full gas and updates steering every 16 ticks, or 133 ms. It uses a 6–13 m lookahead and samples the road height and slope at each wheel. The speed controller receives only the next bend’s radius and distance every nine ticks. The test requires the bike to stay within 1.2 m of the centreline, pass through bends at more than 7 m/s, and respect the grip budget. The route driver is part of the test suite only. These measurements do not establish how a human rider handles the route.

## What is verified

Run the fast suite with `node --test tests/dynamics.mjs`. To include the full-duration, straight-line integration check, run `RIDE_ENDURANCE=1 node --test tests/dynamics.mjs` from the repository root.

| Test | Result or acceptance condition |
| --- | --- |
| Flat asphalt acceleration from rest | Current tuning reaches 60 km/h in about 3.37 s and 100 km/h in 6.96 s. All six gears appear in order. |
| Rest, braking and reverse | No stationary yaw or unattended rolling. Brake and reverse together hold a stop. |
| Corner response | Left and right trajectories mirror. High-speed steering angles become smaller. Steady lean agrees with the ideal relation within 0.0001 radians. |
| Surfaces and combined demand | No instantaneous snap to the dirt speed. Braking consumes cornering capacity. Combined demand stays within the envelope during 12,000 mixed-input ticks. |
| Fixed time and coordinates | The same tick inputs give identical state at 30, 60, 90, 120 and 144 Hz rendering schedules in Node. A 45,000 km coordinate offset changes displacement by less than 0.1 mm over the test arc. |
| Ten-day straight-line run | The accelerated test completed 103,680,000 fixed ticks in Node. From rest on an ideal level straight at full throttle, the motorcycle travelled **38,399.673 km** in 240 simulated hours. The maximum theoretical distance is 38,400 km. |

The ten-day run covers the dynamics module in isolation. It does not load roads, render frames, exercise storage, validate geography or run a browser for ten days. For a bounded world, every uninterrupted end-to-end crossing must exceed 38,400 km at this speed cap. If riding from a central spawn to the nearest edge should also last ten days, allow at least that distance **on each side**. Recheck the distance when changing any speed cap or adding boosts, fast travel or time compression.

## Integrated checks

Run `node tools/traverse.mjs --resume` for a seeded route with saved checkpoints and reloads. The mobile solver completed 11,972.950 km with 119 checkpoints, 39 resumes and a maximum centreline error of 0.284 m.

Run `node tools/mobile.mjs` with Chrome and Puppeteer Core for keyboard, emulated standard gamepad, landscape browser and installed phone checks. Inspect the chase frames under `captures/web-local/`. The first load holds model requests to verify that both title actions remain disabled until the rider is ready. The harness checks a camera image across the shortcut, a separate version 2 save, controller remounting, simultaneous thumb input, braking, cruise, rotation and offline reload. Passing a public project URL as the argument writes separate results to `captures/web-public/`.

Check steering and brake reach, rotation and background recovery on physical phones and tablets too. Device tests should include a sustained ride, thermal behaviour, visible tyre contact and luggage clearance through a tight wet bend.
