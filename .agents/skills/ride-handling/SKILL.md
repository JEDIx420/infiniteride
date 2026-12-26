---
name: ride-handling
description: Tune or diagnose Infinite Ride motorcycle handling, traction, steering, lean, braking, gear shifts and wheel contact. Use for input feel, physics regressions, frame-rate independence or endurance checks.
---

# Tune the loaded tourer

For web code and tests, use a checkout with the [browser study](../../../docs/starting-build.md) or its integrated successor. On main, see the [team brief](../../../docs/CODEX.md) for setup.

Work from the repository root with Node.js 22+. Read [the handling contract](../../../docs/dynamics.md), [the solver](https://github.com/JEDIx420/infiniteride/blob/pages-study/web/dynamics.js) and [the regression suite](https://github.com/JEDIx420/infiniteride/blob/pages-study/tests/dynamics.mjs).

1. Reproduce the symptom on the current revision. Run `node --test tests/dynamics.mjs`. Record initial pose, speed, gear, surface, grade and the exact input changes by tick. Use `createBike()` and `stepBike(state, controls, STEP)` at 120 Hz. For a reported corner, replay both directions.
2. Locate the cause. Trace input and grade sampling in `web/main.js`, forces in `web/dynamics.js`, then the camera and rig in `web/scene.js` and `web/tourer.js`. Preserve metres, seconds and radians. Zero yaw faces −Z. Left increases yaw and lean. Convert steering to the fork's normalized input once in the scene adapter using `steer / 0.53`.
3. Add a failing regression for a bug or set a measurable tuning target. Change one parameter family per comparison. Check low-speed parking, brake before reverse, hill hold, full-throttle gear order, a braking turn and crossing onto dirt. Compare pitch, tyre contact, hand placement and pannier clearance at both lean limits.
4. Run `npm test`. Verify the same inputs under 30–144 Hz render schedules and an origin shift. Check that braking and steering together stay within the traction envelope. Preserve the 160 km/h ceiling and 1.45 m/s reverse limit unless the brief changes them.
5. After changes to speed, time integration or gearing, run `RIDE_ENDURANCE=1 node --test tests/dynamics.mjs`. Report distance after 103,680,000 ticks separately from route continuity in [landscape tests](https://github.com/JEDIx420/infiniteride/blob/pages-study/tests/landscape.mjs). At 160 km/h, the 240-hour upper bound is 38,400 km. Neither test verifies sustained browser performance.

Return a before/after table with the replay inputs, units, target and actual values, command results and remaining device checks. Include a matched chase or side view for visible changes. Update the handling contract if tuning values change.
